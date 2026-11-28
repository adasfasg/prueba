const { db } = require('../db');
const { logAudit } = require('../middleware/rbac');

const VALID_REVIEW_STATUSES = ['verified', 'rejected'];

function getReferralReports(req, res) {
  const { role, id: userId } = req.user;
  const { campaignId, serverId, status } = req.query;

  let query = `
    SELECT
      rr.id, rr.campaign_id, rr.server_id, rr.creator_id,
      rr.referral_code, rr.referrals_count, rr.evidence_url, rr.evidence_filename,
      rr.notes, rr.status, rr.verified_by_user_id, rr.verified_at, rr.review_notes,
      rr.created_at, rr.updated_at,
      c.name as campaign_name, c.status as campaign_status,
      s.name as server_name, s.game as server_game,
      s.allow_referrals as server_allow_referrals,
      s.referral_upload_day as server_referral_upload_day,
      u.full_name as creator_full_name, u.username as creator_username,
      cp.alias as creator_alias, cp.avatar_url as creator_avatar,
      v.full_name as verified_by_name
    FROM referral_reports rr
    JOIN campaigns c ON rr.campaign_id = c.id
    JOIN servers s ON rr.server_id = s.id
    JOIN users u ON rr.creator_id = u.id
    LEFT JOIN creator_profiles cp ON u.id = cp.user_id
    LEFT JOIN users v ON rr.verified_by_user_id = v.id
    WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL
  `;
  const params = [];

  if (role === 'creator') {
    query += ' AND rr.creator_id = ?';
    params.push(userId);
  } else if (role === 'pm') {
    query += ` AND (
      c.pm_user_id = ?
      OR EXISTS (SELECT 1 FROM campaign_pms cpm WHERE cpm.campaign_id = c.id AND cpm.pm_id = ?)
      OR (
        NOT EXISTS (SELECT 1 FROM campaign_pms cpm2 WHERE cpm2.campaign_id = c.id)
        AND c.pm_user_id IS NULL
        AND (s.pm_user_id = ? OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active'))
      )
    )`;
    params.push(userId, userId, userId, userId);
  } else if (role === 'server_owner') {
    query += ' AND s.owner_user_id = ?';
    params.push(userId);
  }

  if (campaignId && campaignId !== 'all') {
    const parsedCampaignId = parseInt(campaignId, 10);
    if (!Number.isNaN(parsedCampaignId)) {
      query += ' AND rr.campaign_id = ?';
      params.push(parsedCampaignId);
    }
  }

  if (serverId && serverId !== 'all') {
    const parsedServerId = parseInt(serverId, 10);
    if (!Number.isNaN(parsedServerId)) {
      query += ' AND rr.server_id = ?';
      params.push(parsedServerId);
    }
  }

  if (status && status !== 'all') {
    query += ' AND rr.status = ?';
    params.push(String(status).trim());
  }

  query += ' ORDER BY rr.created_at DESC, rr.id DESC';

  const rows = db.prepare(query).all(...params).map(row => ({
    ...row,
    server_allow_referrals: Boolean(row.server_allow_referrals),
    referrals_count: Number(row.referrals_count) || 0
  }));

  return res.json(rows);
}

function submitReferralReport(req, res) {
  const { id: creatorId } = req.user;
  const {
    campaign_id,
    referral_code,
    referrals_count,
    evidence_url,
    evidence_filename,
    notes
  } = req.body;

  const parsedCampaignId = parseInt(campaign_id, 10);
  if (!parsedCampaignId || Number.isNaN(parsedCampaignId)) {
    return res.status(400).json({ error: 'Debes seleccionar una campaña válida.' });
  }

  const trimmedCode = typeof referral_code === 'string' ? referral_code.trim() : '';
  if (!trimmedCode) {
    return res.status(400).json({ error: 'El código o enlace de referido es obligatorio.' });
  }

  const parsedCount = Number(referrals_count);
  if (!Number.isInteger(parsedCount) || parsedCount < 0) {
    return res.status(400).json({ error: 'La cantidad de referidos debe ser un número entero mayor o igual a 0.' });
  }

  const trimmedEvidenceUrl = typeof evidence_url === 'string' ? evidence_url.trim() : '';
  if (!trimmedEvidenceUrl) {
    return res.status(400).json({ error: 'Debes adjuntar una captura de pantalla o archivo de respaldo.' });
  }

  const campaign = db.prepare(`
    SELECT c.id, c.name, c.server_id, c.pm_user_id,
           s.name as server_name, s.allow_referrals, s.referral_upload_day
    FROM campaigns c
    JOIN servers s ON c.server_id = s.id
    WHERE c.id = ? AND c.deleted_at IS NULL AND s.deleted_at IS NULL
  `).get(parsedCampaignId);

  if (!campaign) {
    return res.status(404).json({ error: 'Campaña o servidor no encontrado.' });
  }

  if (!campaign.allow_referrals) {
    return res.status(400).json({ error: 'Este servidor no tiene habilitada la gestión de referidos.' });
  }

  const assigned = db.prepare(
    'SELECT id FROM campaign_creators WHERE campaign_id = ? AND creator_id = ?'
  ).get(parsedCampaignId, creatorId);

  if (!assigned) {
    return res.status(403).json({ error: 'No estás asignado a esta campaña.' });
  }

  const result = db.prepare(`
    INSERT INTO referral_reports (
      campaign_id, server_id, creator_id, referral_code, referrals_count,
      evidence_url, evidence_filename, notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'uploaded')
  `).run(
    parsedCampaignId,
    campaign.server_id,
    creatorId,
    trimmedCode,
    parsedCount,
    trimmedEvidenceUrl,
    evidence_filename ? String(evidence_filename).trim() : null,
    notes ? String(notes).trim() : null
  );

  const reportId = Number(result.lastInsertRowid);

  // Notify campaign PMs
  const pmRows = db.prepare('SELECT pm_id FROM campaign_pms WHERE campaign_id = ?').all(parsedCampaignId);
  const pmIds = pmRows.map(r => r.pm_id);
  if (pmIds.length === 0 && campaign.pm_user_id) {
    pmIds.push(campaign.pm_user_id);
  }
  const insertNotif = db.prepare(
    'INSERT INTO notifications (user_id, title, message, type, link_url) VALUES (?, ?, ?, ?, ?)'
  );
  for (const pmId of pmIds) {
    insertNotif.run(
      pmId,
      'Nuevo Reporte de Referidos',
      `Un streamer subió su reporte de referidos (${parsedCount}) para "${campaign.name}" (${campaign.server_name}).`,
      'info',
      '/dashboard/pm?tab=review'
    );
  }

  logAudit(creatorId, 'REFERRAL_REPORT_UPLOADED', 'referral_reports', reportId, {
    campaign_id: parsedCampaignId,
    server_id: campaign.server_id,
    referral_code: trimmedCode,
    referrals_count: parsedCount
  }, req);

  const created = db.prepare(`
    SELECT rr.*, c.name as campaign_name, s.name as server_name,
           s.allow_referrals as server_allow_referrals,
           s.referral_upload_day as server_referral_upload_day
    FROM referral_reports rr
    JOIN campaigns c ON rr.campaign_id = c.id
    JOIN servers s ON rr.server_id = s.id
    WHERE rr.id = ?
  `).get(reportId);

  return res.status(201).json({
    ...created,
    server_allow_referrals: Boolean(created.server_allow_referrals)
  });
}

function verifyReferralReport(req, res) {
  const { role, id: reviewerId } = req.user;
  const reportId = parseInt(req.params.id, 10);
  const { status, action, review_notes } = req.body;

  let nextStatus = status;
  if (!nextStatus && action) {
    nextStatus = action === 'verify' ? 'verified' : action === 'reject' ? 'rejected' : action;
  }

  if (!VALID_REVIEW_STATUSES.includes(nextStatus)) {
    return res.status(400).json({ error: 'Estado inválido. Usa "verified" o "rejected".' });
  }

  const report = db.prepare(`
    SELECT rr.*, c.name as campaign_name, c.pm_user_id as campaign_pm_id,
           s.name as server_name, s.pm_user_id as server_pm_id
    FROM referral_reports rr
    JOIN campaigns c ON rr.campaign_id = c.id
    JOIN servers s ON rr.server_id = s.id
    WHERE rr.id = ? AND c.deleted_at IS NULL AND s.deleted_at IS NULL
  `).get(reportId);

  if (!report) {
    return res.status(404).json({ error: 'Reporte de referidos no encontrado.' });
  }

  if (role === 'pm') {
    const isCampaignPm = report.campaign_pm_id === reviewerId || Boolean(
      db.prepare('SELECT 1 FROM campaign_pms WHERE campaign_id = ? AND pm_id = ?').get(report.campaign_id, reviewerId)
    );
    const isServerPm = report.server_pm_id === reviewerId || Boolean(
      db.prepare("SELECT 1 FROM server_pms WHERE server_id = ? AND pm_id = ? AND status = 'active'").get(report.server_id, reviewerId)
    );
    if (!isCampaignPm && !isServerPm) {
      return res.status(403).json({ error: 'No tienes autorización para verificar reportes de esta campaña.' });
    }
  }

  db.prepare(`
    UPDATE referral_reports
    SET status = ?,
        verified_by_user_id = ?,
        verified_at = CURRENT_TIMESTAMP,
        review_notes = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    nextStatus,
    reviewerId,
    review_notes ? String(review_notes).trim() : null,
    reportId
  );

  db.prepare(
    'INSERT INTO notifications (user_id, title, message, type, link_url) VALUES (?, ?, ?, ?, ?)'
  ).run(
    report.creator_id,
    nextStatus === 'verified' ? 'Reporte de Referidos Verificado' : 'Reporte de Referidos Rechazado',
    nextStatus === 'verified'
      ? `Tu reporte de referidos (${report.referral_code}) para "${report.campaign_name}" fue verificado.`
      : `Tu reporte de referidos (${report.referral_code}) para "${report.campaign_name}" requiere corrección${review_notes ? ': ' + review_notes : '.'}`,
    nextStatus === 'verified' ? 'success' : 'warning',
    '/dashboard/creator?tab=submit'
  );

  logAudit(
    reviewerId,
    nextStatus === 'verified' ? 'REFERRAL_REPORT_VERIFIED' : 'REFERRAL_REPORT_REJECTED',
    'referral_reports',
    reportId,
    { status: nextStatus, review_notes: review_notes || null },
    req
  );

  const updated = db.prepare('SELECT * FROM referral_reports WHERE id = ?').get(reportId);
  return res.json(updated);
}

function getReferralRanking(req, res) {
  const { serverId = 'all', status = 'uploaded_and_verified', timeRange = 'all' } = req.query;

  const whereClauses = ['c.deleted_at IS NULL', 's.deleted_at IS NULL', 'u.deleted_at IS NULL'];
  const params = [];

  if (serverId && serverId !== 'all') {
    const parsedSrvId = parseInt(serverId, 10);
    if (!Number.isNaN(parsedSrvId)) {
      whereClauses.push('rr.server_id = ?');
      params.push(parsedSrvId);
    }
  }

  if (status === 'verified_only') {
    whereClauses.push("rr.status = 'verified'");
  } else if (status === 'uploaded_and_verified') {
    whereClauses.push("rr.status IN ('uploaded', 'verified')");
  }

  if (timeRange === '7d') {
    whereClauses.push("rr.created_at >= datetime('now', '-7 days')");
  } else if (timeRange === '30d') {
    whereClauses.push("rr.created_at >= datetime('now', '-30 days')");
  }

  const rows = db.prepare(`
    SELECT
      rr.id, rr.campaign_id, rr.server_id, rr.creator_id,
      rr.referral_code, rr.referrals_count, rr.status, rr.created_at,
      s.name as server_name, s.game as server_game, s.referral_upload_day,
      c.name as campaign_name,
      u.full_name as creator_full_name, u.username as creator_username,
      cp.alias as creator_alias, cp.avatar_url as creator_avatar
    FROM referral_reports rr
    JOIN campaigns c ON rr.campaign_id = c.id
    JOIN servers s ON rr.server_id = s.id
    JOIN users u ON rr.creator_id = u.id
    LEFT JOIN creator_profiles cp ON u.id = cp.user_id
    WHERE ${whereClauses.join(' AND ')}
    ORDER BY rr.created_at DESC, rr.id DESC
  `).all(...params);

  let totalReferrals = 0;
  let verifiedReferrals = 0;
  let pendingReferrals = 0;
  let rejectedReportsCount = 0;

  const serverMap = new Map();
  const streamerMap = new Map();
  const matrixMap = new Map();

  for (const row of rows) {
    const count = Number(row.referrals_count) || 0;
    const isVerified = row.status === 'verified';
    const isUploaded = row.status === 'uploaded';
    const isRejected = row.status === 'rejected';

    if (isRejected) {
      rejectedReportsCount++;
    }
    totalReferrals += count;
    if (isVerified) verifiedReferrals += count;
    if (isUploaded) pendingReferrals += count;

    // Aggregate by Server
    if (!serverMap.has(row.server_id)) {
      serverMap.set(row.server_id, {
        server_id: row.server_id,
        server_name: row.server_name,
        server_game: row.server_game,
        referral_upload_day: row.referral_upload_day || null,
        total_referrals: 0,
        verified_referrals: 0,
        pending_referrals: 0,
        reports_count: 0,
        verified_reports_count: 0,
        streamerTotals: new Map(),
        campaignIds: new Set()
      });
    }
    const srv = serverMap.get(row.server_id);
    srv.total_referrals += count;
    if (isVerified) {
      srv.verified_referrals += count;
      srv.verified_reports_count += 1;
    }
    if (isUploaded) srv.pending_referrals += count;
    srv.reports_count += 1;
    srv.campaignIds.add(row.campaign_id);
    const streamerDisplay = row.creator_alias || row.creator_full_name;
    srv.streamerTotals.set(
      streamerDisplay,
      (srv.streamerTotals.get(streamerDisplay) || 0) + count
    );

    // Aggregate by Streamer
    if (!streamerMap.has(row.creator_id)) {
      streamerMap.set(row.creator_id, {
        creator_id: row.creator_id,
        creator_alias: row.creator_alias || row.creator_full_name,
        creator_full_name: row.creator_full_name,
        creator_username: row.creator_username,
        creator_avatar: row.creator_avatar,
        total_referrals: 0,
        verified_referrals: 0,
        pending_referrals: 0,
        reports_count: 0,
        verified_reports_count: 0,
        codesSet: new Set(),
        serverTotals: new Map(),
        campaignIds: new Set()
      });
    }
    const st = streamerMap.get(row.creator_id);
    st.total_referrals += count;
    if (isVerified) {
      st.verified_referrals += count;
      st.verified_reports_count += 1;
    }
    if (isUploaded) st.pending_referrals += count;
    st.reports_count += 1;
    if (row.referral_code) st.codesSet.add(row.referral_code);
    st.campaignIds.add(row.campaign_id);
    st.serverTotals.set(
      row.server_name,
      (st.serverTotals.get(row.server_name) || 0) + count
    );

    // Aggregate Matrix (Server x Streamer)
    const matrixKey = `${row.server_id}:${row.creator_id}`;
    if (!matrixMap.has(matrixKey)) {
      matrixMap.set(matrixKey, {
        server_id: row.server_id,
        server_name: row.server_name,
        server_game: row.server_game,
        creator_id: row.creator_id,
        creator_alias: row.creator_alias || row.creator_full_name,
        creator_full_name: row.creator_full_name,
        creator_username: row.creator_username,
        creator_avatar: row.creator_avatar,
        total_referrals: 0,
        verified_referrals: 0,
        pending_referrals: 0,
        reports_count: 0,
        codesSet: new Set(),
        latest_status: row.status,
        last_upload_at: row.created_at
      });
    }
    const mx = matrixMap.get(matrixKey);
    mx.total_referrals += count;
    if (isVerified) mx.verified_referrals += count;
    if (isUploaded) mx.pending_referrals += count;
    mx.reports_count += 1;
    if (row.referral_code) mx.codesSet.add(row.referral_code);
  }

  const byServer = Array.from(serverMap.values())
    .map(s => {
      let topStreamer = null;
      let topStreamerCount = -1;
      for (const [alias, cnt] of s.streamerTotals.entries()) {
        if (cnt > topStreamerCount) {
          topStreamerCount = cnt;
          topStreamer = alias;
        }
      }
      return {
        server_id: s.server_id,
        server_name: s.server_name,
        server_game: s.server_game,
        referral_upload_day: s.referral_upload_day,
        total_referrals: s.total_referrals,
        verified_referrals: s.verified_referrals,
        pending_referrals: s.pending_referrals,
        reports_count: s.reports_count,
        verified_reports_count: s.verified_reports_count,
        streamers_count: s.streamerTotals.size,
        campaigns_count: s.campaignIds.size,
        avg_referrals_per_report: s.reports_count > 0 ? Number((s.total_referrals / s.reports_count).toFixed(1)) : 0,
        share_percentage: totalReferrals > 0 ? Number(((s.total_referrals / totalReferrals) * 100).toFixed(1)) : 0,
        top_streamer_alias: topStreamer
      };
    })
    .sort((a, b) => b.total_referrals - a.total_referrals || b.verified_referrals - a.verified_referrals)
    .map((s, idx) => ({ rank: idx + 1, ...s }));

  const byStreamer = Array.from(streamerMap.values())
    .map(st => {
      let topServer = null;
      let topServerCount = -1;
      for (const [srvName, cnt] of st.serverTotals.entries()) {
        if (cnt > topServerCount) {
          topServerCount = cnt;
          topServer = srvName;
        }
      }
      return {
        creator_id: st.creator_id,
        creator_alias: st.creator_alias,
        creator_full_name: st.creator_full_name,
        creator_username: st.creator_username,
        creator_avatar: st.creator_avatar,
        total_referrals: st.total_referrals,
        verified_referrals: st.verified_referrals,
        pending_referrals: st.pending_referrals,
        reports_count: st.reports_count,
        verified_reports_count: st.verified_reports_count,
        servers_count: st.serverTotals.size,
        campaigns_count: st.campaignIds.size,
        codes_used: Array.from(st.codesSet),
        avg_referrals_per_report: st.reports_count > 0 ? Number((st.total_referrals / st.reports_count).toFixed(1)) : 0,
        share_percentage: totalReferrals > 0 ? Number(((st.total_referrals / totalReferrals) * 100).toFixed(1)) : 0,
        top_server_name: topServer
      };
    })
    .sort((a, b) => b.total_referrals - a.total_referrals || b.verified_referrals - a.verified_referrals)
    .map((st, idx) => ({ rank: idx + 1, ...st }));

  const byServerAndStreamer = Array.from(matrixMap.values())
    .map(mx => ({
      server_id: mx.server_id,
      server_name: mx.server_name,
      server_game: mx.server_game,
      creator_id: mx.creator_id,
      creator_alias: mx.creator_alias,
      creator_full_name: mx.creator_full_name,
      creator_username: mx.creator_username,
      creator_avatar: mx.creator_avatar,
      referral_codes: Array.from(mx.codesSet),
      total_referrals: mx.total_referrals,
      verified_referrals: mx.verified_referrals,
      pending_referrals: mx.pending_referrals,
      reports_count: mx.reports_count,
      latest_status: mx.latest_status,
      last_upload_at: mx.last_upload_at,
      share_percentage: totalReferrals > 0 ? Number(((mx.total_referrals / totalReferrals) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.total_referrals - a.total_referrals || b.verified_referrals - a.verified_referrals)
    .map((mx, idx) => ({ rank: idx + 1, ...mx }));

  const activeReferralServersCount = db.prepare(
    'SELECT COUNT(*) as c FROM servers WHERE deleted_at IS NULL AND allow_referrals = 1'
  ).get().c;

  return res.json({
    filters: { serverId, status, timeRange },
    summary: {
      total_referrals: totalReferrals,
      verified_referrals: verifiedReferrals,
      pending_referrals: pendingReferrals,
      rejected_reports_count: rejectedReportsCount,
      total_reports: rows.length,
      avg_per_report: rows.length > 0 ? Number((totalReferrals / rows.length).toFixed(1)) : 0,
      active_referral_servers: activeReferralServersCount,
      participating_streamers: byStreamer.length,
      top_server: byServer[0] || null,
      top_streamer: byStreamer[0] || null
    },
    by_server: byServer,
    by_streamer: byStreamer,
    by_server_and_streamer: byServerAndStreamer
  });
}

module.exports = {
  getReferralReports,
  submitReferralReport,
  verifyReferralReport,
  getReferralRanking
};

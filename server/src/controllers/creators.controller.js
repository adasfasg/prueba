const { db } = require('../db');
const { logAudit } = require('../middleware/rbac');

function getPrivateCreators(req, res) {
  const { role, id: userId } = req.user;
  const { scope = 'all', search } = req.query;

  let query = `
    SELECT 
      cp.id,
      cp.user_id,
      u.username,
      u.email,
      u.full_name,
      u.status as account_status,
      u.phone,
      u.notes as user_notes,
      cp.alias,
      cp.avatar_url,
      cp.banner_url,
      cp.bio,
      cp.games,
      cp.platforms,
      cp.social_links,
      cp.is_available,
      cp.total_followers,
      cp.hourly_rate_internal,
      cp.fixed_rate_internal,
      cp.commission_percentage,
      (SELECT COUNT(DISTINCT sc.server_id) FROM server_creators sc JOIN servers s ON sc.server_id = s.id WHERE sc.creator_id = u.id AND sc.status = 'active' AND s.deleted_at IS NULL) as assigned_servers_count,
      (SELECT COUNT(DISTINCT cc.campaign_id) FROM campaign_creators cc JOIN campaigns c ON cc.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE cc.creator_id = u.id AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as assigned_campaigns_count,
      (SELECT COUNT(ae.id) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as total_evidences,
      (SELECT COUNT(ae.id) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status = 'approved' AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as approved_evidences,
      (SELECT COUNT(ae.id) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status = 'paid' AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as paid_evidences,
      (SELECT COUNT(ae.id) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status = 'review' AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as review_evidences,
      (SELECT COUNT(ae.id) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status = 'rejected' AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as rejected_evidences,
      (SELECT COALESCE(SUM(ae.duration_minutes), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as total_minutes_streamed,
      (SELECT COALESCE(SUM(ae.total_views), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as total_views_accumulated,
      (SELECT COALESCE(ROUND(AVG(CASE WHEN ae.type = 'stream' OR ae.avg_viewers > 0 THEN ae.avg_viewers END)), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as avg_viewers,
      (SELECT COALESCE(AVG(NULLIF(ae.duration_minutes, 0)), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as avg_duration_minutes,
      (SELECT COALESCE(MAX(ae.peak_viewers), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as peak_viewers
    FROM creator_profiles cp
    JOIN users u ON cp.user_id = u.id
    WHERE u.deleted_at IS NULL
  `;
  const params = [];

  if (search && search.trim()) {
    const term = `%${search.trim().toLowerCase()}%`;
    query += ` AND (LOWER(cp.alias) LIKE ? OR LOWER(u.full_name) LIKE ? OR LOWER(u.username) LIKE ? OR LOWER(cp.games) LIKE ? OR LOWER(cp.platforms) LIKE ?)`;
    params.push(term, term, term, term, term);
  }

  query += ' ORDER BY cp.alias ASC';

  const creators = db.prepare(query).all(...params);

  // Determinar creadores a cargo del PM (por servidor o por campaña asignada)
  const pmAssignedCreatorIds = new Set();
  const pmCampaignCreatorIds = new Set();
  const pmCampaignNamesMap = new Map();

  if (role === 'pm') {
    const campaignCreatorRows = db.prepare(`
      SELECT DISTINCT cc.creator_id, c.id as campaign_id, c.name as campaign_name
      FROM campaign_creators cc
      JOIN campaigns c ON cc.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL
        AND (
          c.pm_user_id = ?
          OR EXISTS (SELECT 1 FROM campaign_pms cpm WHERE cpm.campaign_id = c.id AND cpm.pm_id = ?)
          OR (
            NOT EXISTS (SELECT 1 FROM campaign_pms cpm2 WHERE cpm2.campaign_id = c.id)
            AND c.pm_user_id IS NULL
            AND (s.pm_user_id = ? OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active'))
          )
        )
    `).all(userId, userId, userId, userId);

    for (const row of campaignCreatorRows) {
      pmCampaignCreatorIds.add(row.creator_id);
      pmAssignedCreatorIds.add(row.creator_id);
      if (!pmCampaignNamesMap.has(row.creator_id)) {
        pmCampaignNamesMap.set(row.creator_id, []);
      }
      if (row.campaign_name && !pmCampaignNamesMap.get(row.creator_id).includes(row.campaign_name)) {
        pmCampaignNamesMap.get(row.creator_id).push(row.campaign_name);
      }
    }

    const serverCreatorRows = db.prepare(`
      SELECT DISTINCT sc.creator_id FROM server_creators sc
      JOIN servers s ON sc.server_id = s.id
      WHERE (s.pm_user_id = ? OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active'))
        AND sc.status = 'active' AND s.deleted_at IS NULL
    `).all(userId, userId);

    serverCreatorRows.forEach(r => pmAssignedCreatorIds.add(r.creator_id));
  }

  const formatted = creators.map(c => {
    let games = [];
    let platforms = [];
    let social_links = {};
    try { games = JSON.parse(c.games || '[]'); } catch (e) {}
    try { platforms = JSON.parse(c.platforms || '[]'); } catch (e) {}
    try { social_links = JSON.parse(c.social_links || '{}'); } catch (e) {}

    const isUnderCharge = (role === 'super_admin' || role === 'director_ops' || role === 'director_pms' || role === 'director_creators')
      ? true 
      : (role === 'pm' ? pmAssignedCreatorIds.has(c.user_id) : false);

    // Servidores donde participa el creador
    const serverDetails = db.prepare(`
      SELECT s.id, s.name, s.game, s.pm_user_id, u_pm.full_name as pm_name
      FROM server_creators sc
      JOIN servers s ON sc.server_id = s.id
      LEFT JOIN users u_pm ON s.pm_user_id = u_pm.id
      WHERE sc.creator_id = ? AND sc.status = 'active' AND s.deleted_at IS NULL
    `).all(c.user_id);

    const totalValidEvidences = c.total_evidences || 0;
    const completedEvidences = (c.approved_evidences || 0) + (c.paid_evidences || 0);
    const successRate = totalValidEvidences > 0 
      ? Math.round((completedEvidences / totalValidEvidences) * 100) 
      : 100;

    const result = {
      ...c,
      games,
      platforms,
      social_links,
      is_under_charge: isUnderCharge,
      in_pm_campaigns: role === 'pm' ? pmCampaignCreatorIds.has(c.user_id) : isUnderCharge,
      pm_campaigns: role === 'pm' ? (pmCampaignNamesMap.get(c.user_id) || []) : [],
      assigned_servers: serverDetails,
      delivery_success_rate: successRate,
      total_hours_streamed: (c.total_minutes_streamed / 60).toFixed(1),
      avg_duration_hours: Number(((c.avg_duration_minutes || 0) / 60).toFixed(1))
    };

    // Strip sensitive financials if user is NOT Super Admin / Directors
    if (role !== 'super_admin' && role !== 'director_creators' && role !== 'director_pms') {
      delete result.hourly_rate_internal;
      delete result.fixed_rate_internal;
      delete result.commission_percentage;
    }

    return result;
  });

  // Filtrar según scope solicitado por el PM
  let results = formatted;
  if (scope === 'my_campaigns') {
    results = results.filter(c => c.in_pm_campaigns);
  } else if (scope === 'my_creators') {
    results = results.filter(c => c.is_under_charge);
  }

  return res.json(results);
}

function getCreatorEvidences(req, res) {
  const { role, id: userId } = req.user;
  const targetId = parseInt(req.params.id, 10);

  const profile = db.prepare('SELECT id, user_id, alias FROM creator_profiles WHERE id = ? OR user_id = ?').get(targetId, targetId);
  if (!profile) {
    return res.status(404).json({ error: 'Perfil de creador no encontrado.' });
  }

  const query = `
    SELECT 
      ae.id,
      ae.campaign_id,
      ae.creator_id,
      ae.type,
      ae.platform,
      ae.content_url,
      ae.activity_date,
      ae.duration_minutes,
      ae.avg_viewers,
      ae.peak_viewers,
      ae.total_views,
      ae.likes_count,
      ae.comments_count,
      ae.shares_count,
      ae.chat_participants,
      ae.evidence_screenshots,
      ae.creator_notes,
      ae.internal_notes,
      ae.status,
      ae.rejection_reason,
      ae.paid_at,
      ae.payment_reference,
      c.name as campaign_name,
      s.id as server_id,
      s.name as server_name,
      s.pm_user_id
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.creator_id = ?
    ORDER BY ae.activity_date DESC, ae.id DESC
  `;

  const evidences = db.prepare(query).all(profile.user_id);

  const formatted = evidences.map(ev => {
    let screenshots = [];
    try {
      screenshots = JSON.parse(ev.evidence_screenshots || '[]');
    } catch (e) {
      if (ev.evidence_screenshots) screenshots = [ev.evidence_screenshots];
    }

    const canSeeInternalNotes = role === 'super_admin' || role === 'director_ops' || role === 'director_pms' || (role === 'pm' && ev.pm_user_id === userId);

    return {
      ...ev,
      evidence_screenshots: screenshots,
      internal_notes: canSeeInternalNotes ? ev.internal_notes : null
    };
  });

  return res.json({
    creator_id: profile.user_id,
    profile_id: profile.id,
    alias: profile.alias,
    evidences: formatted
  });
}

function updateCreatorProfile(req, res) {
  const { role, id: userId } = req.user;
  const targetCreatorId = parseInt(req.params.id, 10);

  const existing = db.prepare('SELECT * FROM creator_profiles WHERE id = ? OR user_id = ?').get(targetCreatorId, targetCreatorId);
  if (!existing) {
    return res.status(404).json({ error: 'Perfil de creador no encontrado.' });
  }

  // 1. RBAC Check
  if (role === 'creator') {
    if (existing.user_id !== userId) {
      return res.status(403).json({ error: 'Solo puedes editar tu propio perfil.' });
    }
  } else if (role === 'pm') {
    // Verificar si el PM tiene a este creador a su cargo
    const underCharge = db.prepare(`
      SELECT 1 FROM server_creators sc
      JOIN servers s ON sc.server_id = s.id
      WHERE sc.creator_id = ? AND (s.pm_user_id = ? OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active')) AND sc.status = 'active' AND s.deleted_at IS NULL
      UNION
      SELECT cc.creator_id FROM campaign_creators cc
      JOIN campaigns c ON cc.campaign_id = c.id
      LEFT JOIN servers s ON c.server_id = s.id
      WHERE cc.creator_id = ?
        AND (
          c.pm_user_id = ?
          OR EXISTS (SELECT 1 FROM campaign_pms cpm WHERE cpm.campaign_id = c.id AND cpm.pm_id = ?)
          OR s.pm_user_id = ?
          OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active')
        )
        AND c.deleted_at IS NULL
    `).get(existing.user_id, userId, userId, existing.user_id, userId, userId, userId, userId);

    if (!underCharge) {
      return res.status(403).json({ 
        error: 'Acceso denegado. Solo puedes modificar la información de creadores asignados a tus servidores o campañas.' 
      });
    }
  } else if (role !== 'super_admin' && role !== 'director_ops' && role !== 'director_creators') {
    return res.status(403).json({ error: 'No tienes permisos para modificar este perfil.' });
  }

  const {
    alias, avatar_url, banner_url, bio, games, platforms, social_links, is_available,
    total_followers, stream_days, stream_start_time, stream_end_time,
    pricing_estimate, stream_style, campaign_preferences,
    phone, notes,
    hourly_rate_internal, fixed_rate_internal, commission_percentage
  } = req.body;

  let updateFields = [];
  let params = [];

  if (alias) { updateFields.push('alias = ?'); params.push(alias.trim()); }
  if (avatar_url !== undefined) { updateFields.push('avatar_url = ?'); params.push(avatar_url ? String(avatar_url).trim() : null); }
  if (banner_url !== undefined) { updateFields.push('banner_url = ?'); params.push(banner_url ? String(banner_url).trim() : null); }
  if (bio !== undefined) { updateFields.push('bio = ?'); params.push(bio); }
  if (total_followers !== undefined) {
    const cleanFollowers = String(total_followers).trim();
    updateFields.push('total_followers = ?');
    params.push(cleanFollowers || '0');
  }
  if (stream_days !== undefined) { updateFields.push('stream_days = ?'); params.push(stream_days); }
  if (stream_start_time !== undefined) { updateFields.push('stream_start_time = ?'); params.push(stream_start_time); }
  if (stream_end_time !== undefined) { updateFields.push('stream_end_time = ?'); params.push(stream_end_time); }
  if (pricing_estimate !== undefined) { updateFields.push('pricing_estimate = ?'); params.push(pricing_estimate); }
  if (stream_style !== undefined) { updateFields.push('stream_style = ?'); params.push(stream_style); }
  if (campaign_preferences !== undefined) { updateFields.push('campaign_preferences = ?'); params.push(campaign_preferences); }
  if (games !== undefined) {
    updateFields.push('games = ?');
    if (Array.isArray(games)) {
      params.push(JSON.stringify(games));
    } else if (typeof games === 'string') {
      const trimmed = games.trim();
      if (trimmed.startsWith('[')) {
        params.push(trimmed);
      } else {
        params.push(JSON.stringify(trimmed.split(',').map(g => g.trim()).filter(Boolean)));
      }
    } else {
      params.push(JSON.stringify([]));
    }
  }
  if (platforms !== undefined) { 
    updateFields.push('platforms = ?'); 
    params.push(typeof platforms === 'string' ? platforms : JSON.stringify(platforms)); 
  }
  if (social_links !== undefined) { 
    updateFields.push('social_links = ?'); 
    params.push(typeof social_links === 'string' ? social_links : JSON.stringify(social_links)); 
  }
  if (is_available !== undefined) { 
    updateFields.push('is_available = ?'); 
    params.push(is_available ? 1 : 0); 
  }

  // Only Super Admin can change internal rates
  if (role === 'super_admin') {
    if (hourly_rate_internal !== undefined) {
      updateFields.push('hourly_rate_internal = ?');
      params.push(parseFloat(hourly_rate_internal));
    }
    if (fixed_rate_internal !== undefined) {
      updateFields.push('fixed_rate_internal = ?');
      params.push(parseFloat(fixed_rate_internal));
    }
    if (commission_percentage !== undefined) {
      updateFields.push('commission_percentage = ?');
      params.push(parseFloat(commission_percentage));
    }
  }

  if (updateFields.length > 0) {
    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    params.push(existing.id);
    db.prepare(`UPDATE creator_profiles SET ${updateFields.join(', ')} WHERE id = ?`).run(...params);
  }

  // Actualizar teléfono y notas en tabla users si fueron enviados
  let userUpdates = [];
  let userParams = [];
  if (phone !== undefined) {
    userUpdates.push('phone = ?');
    userParams.push(phone ? phone.trim() : null);
  }
  if (notes !== undefined && (role === 'super_admin' || role === 'pm')) {
    userUpdates.push('notes = ?');
    userParams.push(notes ? notes.trim() : null);
  }
  if (userUpdates.length > 0) {
    userUpdates.push('updated_at = CURRENT_TIMESTAMP');
    userParams.push(existing.user_id);
    db.prepare(`UPDATE users SET ${userUpdates.join(', ')} WHERE id = ?`).run(...userParams);
  }

  logAudit(userId, 'CREATOR_PROFILE_UPDATED', 'creator_profiles', existing.id, { 
    alias: alias || existing.alias,
    updated_by_role: role
  }, req);

  return res.json({ 
    message: 'Perfil de creador actualizado con éxito.',
    creator_id: existing.user_id,
    profile_id: existing.id
  });
}

module.exports = {
  getPrivateCreators,
  getCreatorEvidences,
  updateCreatorProfile
};

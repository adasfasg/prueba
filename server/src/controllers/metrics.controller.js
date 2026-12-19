const { db } = require('../db');
const { getCreatorDeliveryMetrics } = require('../services/creatorMetrics.service');
const { calculatePayableDuration, buildEffectiveCampaignProjection } = require('../services/payableHours.service');

function getDashboardMetrics(req, res) {
  const { role, id: userId } = req.user;

  if (role === 'super_admin' || role === 'director_pms') {
    const totalUsers = db.prepare('SELECT COUNT(*) as c FROM users WHERE deleted_at IS NULL').get().c;
    const totalPms = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'pm' AND deleted_at IS NULL").get().c;
    const totalCreators = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'creator' AND deleted_at IS NULL").get().c;
    const totalServers = db.prepare('SELECT COUNT(*) as c FROM servers WHERE deleted_at IS NULL').get().c;
    const activeCampaigns = db.prepare(`
      SELECT COUNT(*) as c 
      FROM campaigns c
      JOIN servers s ON c.server_id = s.id
      WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL AND c.status = 'active'
    `).get().c;

    // Critical Alerts:
    // 1. Servers without PM
    const serversWithoutPm = db.prepare(`
      SELECT id, name, game, contact_info FROM servers 
      WHERE pm_user_id IS NULL AND deleted_at IS NULL
    `).all();

    // 2. Creators without server assignment
    const unassignedCreators = db.prepare(`
      SELECT u.id, u.full_name, cp.alias, cp.avatar_url FROM users u
      LEFT JOIN creator_profiles cp ON u.id = cp.user_id
      WHERE u.role = 'creator' AND u.deleted_at IS NULL
      AND u.id NOT IN (
        SELECT sc.creator_id FROM server_creators sc
        JOIN servers s ON sc.server_id = s.id
        WHERE sc.status = 'active' AND s.deleted_at IS NULL
      )
    `).all();

    // 3. Pending reviews
    const pendingReviewsCount = db.prepare(`
      SELECT COUNT(*) as c 
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.status = 'review' AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get().c;

    // Aggregates
    const aggregates = db.prepare(`
      SELECT 
        COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
        COALESCE(SUM(ae.total_views), 0) as total_views,
        COALESCE(MAX(ae.peak_viewers), 0) as max_peak
      FROM activity_evidences ae 
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get();

    return res.json({
      role,
      summary: {
        total_users: totalUsers,
        total_pms: totalPms,
        total_creators: totalCreators,
        total_servers: totalServers,
        active_campaigns: activeCampaigns,
        total_stream_hours: (aggregates.total_minutes / 60).toFixed(1),
        total_views: aggregates.total_views,
        peak_viewers: aggregates.max_peak,
        pending_reviews: pendingReviewsCount
      },
      alerts: {
        servers_without_pm: serversWithoutPm,
        unassigned_creators: unassignedCreators
      }
    });
  }

  if (role === 'director_ops') {
    const totalServers = db.prepare('SELECT COUNT(*) as c FROM servers WHERE deleted_at IS NULL').get().c;
    const activeCampaigns = db.prepare(`
      SELECT COUNT(*) as c 
      FROM campaigns c
      JOIN servers s ON c.server_id = s.id
      WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL AND c.status = 'active'
    `).get().c;
    const pendingReviews = db.prepare(`
      SELECT COUNT(*) as c 
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.status = 'review' AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get().c;
    const aggregates = db.prepare(`
      SELECT 
        COALESCE(SUM(ae.duration_minutes), 0) as m, 
        COALESCE(SUM(ae.total_views), 0) as v 
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get();

    return res.json({
      role,
      summary: {
        total_servers: totalServers,
        active_campaigns: activeCampaigns,
        pending_reviews: pendingReviews,
        total_hours: (aggregates.m / 60).toFixed(1),
        total_views: aggregates.v
      }
    });
  }

  if (role === 'director_pms') {
    const pms = db.prepare(`
      SELECT 
        u.id, u.full_name, u.email,
        (SELECT COUNT(*) FROM servers s WHERE (s.pm_user_id = u.id OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = u.id AND sp.status = 'active')) AND s.deleted_at IS NULL) as servers_count,
        (SELECT COUNT(*) FROM campaigns c JOIN servers s ON c.server_id = s.id WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id)) AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND c.status = 'active') as active_campaigns_count,
        (SELECT COUNT(*) FROM activity_evidences ae 
         JOIN campaigns c ON ae.campaign_id = c.id 
         JOIN servers s ON c.server_id = s.id 
         WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id)) AND ae.status = 'review' AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as pending_reviews_count
      FROM users u
      WHERE u.role = 'pm' AND u.deleted_at IS NULL
    `).all();

    return res.json({
      role,
      pms_workload: pms
    });
  }

  if (role === 'director_creators') {
    const creators = db.prepare(`
      SELECT 
        cp.id, cp.alias, cp.is_available, u.full_name,
        (SELECT COUNT(DISTINCT sc.server_id) FROM server_creators sc JOIN servers s ON sc.server_id = s.id WHERE sc.creator_id = u.id AND sc.status = 'active' AND s.deleted_at IS NULL) as servers_count,
        (SELECT COALESCE(SUM(ae.duration_minutes), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as minutes,
        (SELECT COALESCE(SUM(ae.total_views), 0) FROM activity_evidences ae JOIN campaigns c ON ae.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE ae.creator_id = u.id AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as views
      FROM creator_profiles cp
      JOIN users u ON cp.user_id = u.id
      WHERE u.deleted_at IS NULL
    `).all();

    return res.json({
      role,
      creators: creators.map(c => ({
        ...c,
        hours: (c.minutes / 60).toFixed(1)
      }))
    });
  }

  if (role === 'pm') {
    const myServers = db.prepare(`
      SELECT COUNT(*) as c FROM servers 
      WHERE (pm_user_id = ? OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = servers.id AND sp.pm_id = ? AND sp.status = 'active')) 
        AND deleted_at IS NULL
    `).get(userId, userId).c;

    const myCampaigns = db.prepare(`
      SELECT COUNT(*) as c 
      FROM campaigns c
      JOIN servers s ON c.server_id = s.id
      WHERE (c.pm_user_id = ? OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = ?)) 
        AND c.deleted_at IS NULL 
        AND s.deleted_at IS NULL 
        AND c.status = 'active'
    `).get(userId, userId).c;

    const myPendingReviews = db.prepare(`
      SELECT COUNT(*) as c FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE (s.pm_user_id = ? OR c.pm_user_id = ? OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = ?) OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active')) 
        AND ae.status = 'review'
        AND c.deleted_at IS NULL
        AND s.deleted_at IS NULL
    `).get(userId, userId, userId, userId).c;

    const myImpact = db.prepare(`
      SELECT 
        COALESCE(SUM(ae.duration_minutes), 0) as minutes,
        COALESCE(SUM(ae.total_views), 0) as views
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE (s.pm_user_id = ? OR c.pm_user_id = ? OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = ?) OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = ? AND sp.status = 'active')) 
        AND ae.status IN ('approved', 'paid')
        AND c.deleted_at IS NULL
        AND s.deleted_at IS NULL
    `).get(userId, userId, userId, userId);

    return res.json({
      role,
      summary: {
        my_servers: myServers,
        my_active_campaigns: myCampaigns,
        pending_reviews: myPendingReviews,
        managed_hours: (myImpact.minutes / 60).toFixed(1),
        managed_views: myImpact.views
      }
    });
  }

  if (role === 'creator') {
    const myEvidences = db.prepare(`
      SELECT 
        COUNT(CASE WHEN ae.status IN ('approved', 'paid') THEN 1 END) as approved_count,
        COUNT(CASE WHEN ae.status = 'paid' THEN 1 END) as paid_count,
        COUNT(CASE WHEN ae.status = 'review' THEN 1 END) as review_count,
        COUNT(CASE WHEN ae.status = 'rejected' THEN 1 END) as rejected_count,
        COALESCE(SUM(CASE WHEN ae.status IN ('approved', 'paid') THEN ae.duration_minutes ELSE 0 END), 0) as total_minutes,
        COALESCE(SUM(CASE WHEN ae.status IN ('approved', 'paid') THEN ae.total_views ELSE 0 END), 0) as total_views,
        COALESCE(SUM(CASE WHEN ae.status = 'paid' THEN ae.payout_amount ELSE 0 END), 0) as total_earned
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.creator_id = ? AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get(userId);

    const activeCampaigns = db.prepare(`
      SELECT COUNT(*) as c FROM campaign_creators cc
      JOIN campaigns c ON cc.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE cc.creator_id = ? AND c.status = 'active' AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    `).get(userId).c;

    const deliveryMetrics = getCreatorDeliveryMetrics(userId);

    return res.json({
      role,
      summary: {
        approved_activities: myEvidences.approved_count,
        in_review: myEvidences.review_count,
        rejected: myEvidences.rejected_count,
        total_hours: (myEvidences.total_minutes / 60).toFixed(1),
        total_views: myEvidences.total_views,
        paid_activities: myEvidences.paid_count,
        total_earned: myEvidences.total_earned,
        active_campaigns: activeCampaigns,
        avg_viewers: deliveryMetrics.avg_viewers,
        avg_duration_minutes: deliveryMetrics.avg_duration_minutes,
        avg_duration_hours: deliveryMetrics.avg_duration_hours,
        validated_deliveries_count: deliveryMetrics.validated_deliveries_count
      }
    });
  }

  if (role === 'server_owner') {
    const server = db.prepare(`
      SELECT s.*, pm.full_name as pm_name, pm.email as pm_email, pm.phone as pm_phone
      FROM servers s
      LEFT JOIN users pm ON s.pm_user_id = pm.id
      WHERE s.owner_user_id = ? AND s.deleted_at IS NULL
    `).get(userId);

    if (!server) {
      return res.json({
        role,
        has_server: false,
        message: 'No tienes un servidor registrado aún.'
      });
    }

    const metrics = db.prepare(`
      SELECT 
        COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
        COALESCE(SUM(ae.total_views), 0) as total_views,
        COALESCE(MAX(ae.peak_viewers), 0) as max_peak,
        COUNT(ae.id) as approved_streams_count
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      WHERE c.server_id = ? AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL
    `).get(server.id);

    const creators = db.prepare(`
      SELECT u.id, cp.alias, cp.avatar_url, cp.platforms, sc.assigned_at
      FROM server_creators sc
      JOIN users u ON sc.creator_id = u.id
      LEFT JOIN creator_profiles cp ON u.id = cp.user_id
      WHERE sc.server_id = ? AND sc.status = 'active'
    `).all(server.id);

    return res.json({
      role,
      has_server: true,
      server: {
        id: server.id,
        name: server.name,
        game: server.game,
        status: server.status,
        logo_url: server.logo_url,
        website_url: server.website_url,
        pm: {
          name: server.pm_name || 'Pendiente de asignación',
          email: server.pm_email || null,
          phone: server.pm_phone || null
        }
      },
      summary: {
        total_hours: (metrics.total_minutes / 60).toFixed(1),
        total_views: metrics.total_views,
        peak_viewers: metrics.max_peak,
        approved_streams: metrics.approved_streams_count,
        active_creators: creators.length
      },
      creators: creators.map(c => {
        let platforms = [];
        try { platforms = JSON.parse(c.platforms || '[]'); } catch (e) {}
        return { ...c, platforms };
      })
    });
  }

  return res.json({ role, summary: {} });
}

function getReportsMetrics(req, res) {
  const { role } = req.user;
  if (!['super_admin', 'director_ops', 'director_pms', 'director_creators'].includes(role)) {
    return res.status(403).json({ error: 'Acceso restringido: Se requieren permisos administrativos o directivos.' });
  }

  const { timeRange = 'all', serverId, campaignStatus, platform = 'all' } = req.query;
  const selectedPlatform = String(platform || 'all').trim() || 'all';
  const isPlatformFiltered = selectedPlatform.toLowerCase() !== 'all';
  const streamerPlatformFilterSql = isPlatformFiltered ? ' AND LOWER(ae.platform) = LOWER(?)' : '';
  const streamerPlatformParams = isPlatformFiltered ? [selectedPlatform] : [];

  const campaignWhereClauses = ['c.deleted_at IS NULL', 's.deleted_at IS NULL'];
  const campaignFilterParams = [];
  if (serverId && serverId !== 'all') {
    const parsedServerId = parseInt(serverId, 10);
    if (!Number.isNaN(parsedServerId)) {
      campaignWhereClauses.push('c.server_id = ?');
      campaignFilterParams.push(parsedServerId);
    }
  }
  if (campaignStatus && campaignStatus !== 'all') {
    campaignWhereClauses.push('c.status = ?');
    campaignFilterParams.push(String(campaignStatus).trim());
  }
  const campaignWhereSql = campaignWhereClauses.join(' AND ');
  let dateFilter = '';
  if (timeRange === '7d') {
    dateFilter = " AND ae.activity_date >= date('now', '-7 days')";
  } else if (timeRange === '30d') {
    dateFilter = " AND ae.activity_date >= date('now', '-30 days')";
  }

  // Global totals across all platforms so global KPIs and percentages remain consistent even if top_streamers is filtered by platform
  const globalAuditTotals = db.prepare(`
    SELECT
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.status IN ('approved', 'paid')
      AND c.deleted_at IS NULL
      AND s.deleted_at IS NULL
      ${dateFilter}
  `).get();
  const totalViewsAccumulated = Number(globalAuditTotals?.total_views || 0);
  const totalMinutesAccumulated = Number(globalAuditTotals?.total_minutes || 0);

  // 1. Top Streamers by Views and Stream Hours (strictly excluding deleted campaigns/servers)
  const rawTopStreamers = db.prepare(`
    SELECT 
      u.id as user_id, u.username, u.full_name, u.status, u.phone,
      cp.alias, cp.avatar_url, cp.games, cp.platforms, cp.hourly_rate_internal, cp.commission_percentage,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COALESCE(MAX(ae.peak_viewers), 0) as peak_viewers,
      ROUND(COALESCE(AVG(NULLIF(ae.avg_viewers, 0)), 0), 0) as avg_viewers,
      COUNT(ae.id) as approved_streams_count,
      GROUP_CONCAT(DISTINCT ae.platform) as evidence_platforms,
      (SELECT COUNT(DISTINCT sc.server_id) FROM server_creators sc JOIN servers s ON sc.server_id = s.id WHERE sc.creator_id = u.id AND sc.status = 'active' AND s.deleted_at IS NULL) as servers_count,
      (SELECT COUNT(DISTINCT cc.campaign_id) FROM campaign_creators cc JOIN campaigns c ON cc.campaign_id = c.id JOIN servers s ON c.server_id = s.id WHERE cc.creator_id = u.id AND c.deleted_at IS NULL AND s.deleted_at IS NULL) as campaigns_count
    FROM users u
    JOIN creator_profiles cp ON u.id = cp.user_id
    LEFT JOIN (
      SELECT ae.* 
      FROM activity_evidences ae
      JOIN campaigns c ON ae.campaign_id = c.id
      JOIN servers s ON c.server_id = s.id
      WHERE ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL
    ) ae ON u.id = ae.creator_id ${dateFilter} ${streamerPlatformFilterSql}
    WHERE u.deleted_at IS NULL
    GROUP BY u.id
    ORDER BY total_views DESC, total_minutes DESC, approved_streams_count DESC
  `).all(...streamerPlatformParams);

  const parsedTopStreamers = rawTopStreamers
    .map((s) => {
      let parsedGames = [];
      let parsedPlatforms = [];
      try { parsedGames = typeof s.games === 'string' ? JSON.parse(s.games) : s.games; } catch (e) { parsedGames = s.games ? [s.games] : []; }
      try { parsedPlatforms = typeof s.platforms === 'string' ? JSON.parse(s.platforms) : s.platforms; } catch (e) { parsedPlatforms = s.platforms ? [s.platforms] : []; }
      const profilePlatforms = Array.isArray(parsedPlatforms) ? parsedPlatforms.filter(Boolean) : (parsedPlatforms ? [parsedPlatforms] : []);
      const deliveryPlatforms = typeof s.evidence_platforms === 'string' && s.evidence_platforms
        ? s.evidence_platforms.split(',').map(p => p.trim()).filter(Boolean)
        : [];
      const mergedPlatforms = Array.from(new Set([...deliveryPlatforms, ...profilePlatforms]));

      return {
        ...s,
        games: Array.isArray(parsedGames) ? parsedGames.filter(Boolean) : (parsedGames ? [parsedGames] : []),
        platforms: mergedPlatforms,
        evidence_platforms: deliveryPlatforms,
        total_hours: (s.total_minutes / 60).toFixed(1)
      };
    })
    .filter((s) => {
      if (!isPlatformFiltered) return true;
      return s.approved_streams_count > 0 || s.platforms.some(p => String(p).toLowerCase() === selectedPlatform.toLowerCase());
    })
    .map((s, idx) => ({
      rank: idx + 1,
      ...s
    }));

  const filteredViewsAccumulated = parsedTopStreamers.reduce((acc, s) => acc + s.total_views, 0);
  const topStreamersWithShare = parsedTopStreamers.map(s => ({
    ...s,
    views_share_percentage: filteredViewsAccumulated > 0 ? ((s.total_views / filteredViewsAccumulated) * 100).toFixed(1) : 0
  }));

  // 2. Ecosystem & Game Distribution
  const ecosystemStats = db.prepare(`
    SELECT 
      s.game,
      COUNT(DISTINCT s.id) as servers_count,
      COUNT(DISTINCT c.id) as campaigns_count,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COUNT(ae.id) as approved_streams_count
    FROM servers s
    LEFT JOIN campaigns c ON s.id = c.server_id AND c.deleted_at IS NULL
    LEFT JOIN activity_evidences ae ON c.id = ae.campaign_id AND ae.status IN ('approved', 'paid') ${dateFilter}
    WHERE s.deleted_at IS NULL
    GROUP BY s.game
    ORDER BY total_views DESC, servers_count DESC
  `).all().map(e => ({
    ...e,
    total_hours: (e.total_minutes / 60).toFixed(1),
    views_share_percentage: totalViewsAccumulated > 0 ? ((e.total_views / totalViewsAccumulated) * 100).toFixed(1) : 0
  }));

  // 3. Streaming Platform Distribution across ALL platforms (including zero-activity platforms + Top Streamer per platform)
  const CANONICAL_PLATFORMS = ['Twitch', 'Kick', 'YouTube', 'TikTok'];
  const rawPlatformRows = db.prepare(`
    SELECT 
      ae.platform,
      COUNT(ae.id) as streams_count,
      SUM(CASE WHEN ae.type IN ('stream', 'event') THEN 1 ELSE 0 END) as live_streams_count,
      SUM(CASE WHEN ae.type IN ('video', 'post') THEN 1 ELSE 0 END) as videos_posts_count,
      COUNT(DISTINCT ae.creator_id) as creators_count,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COALESCE(MAX(ae.peak_viewers), 0) as peak_viewers,
      ROUND(COALESCE(AVG(NULLIF(ae.avg_viewers, 0)), 0), 0) as avg_viewers
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.status IN ('approved', 'paid') 
      AND c.deleted_at IS NULL 
      AND s.deleted_at IS NULL 
      ${dateFilter}
    GROUP BY ae.platform
  `).all();

  const rawPlatformLeaders = db.prepare(`
    SELECT
      ae.platform,
      u.id as user_id,
      u.username,
      u.full_name,
      cp.alias,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COALESCE(MAX(ae.peak_viewers), 0) as peak_viewers,
      ROUND(COALESCE(AVG(NULLIF(ae.avg_viewers, 0)), 0), 0) as avg_viewers,
      COUNT(ae.id) as deliveries_count
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    JOIN users u ON ae.creator_id = u.id
    LEFT JOIN creator_profiles cp ON u.id = cp.user_id
    WHERE ae.status IN ('approved', 'paid')
      AND c.deleted_at IS NULL
      AND s.deleted_at IS NULL
      AND u.deleted_at IS NULL
      ${dateFilter}
    GROUP BY ae.platform, u.id
    ORDER BY ae.platform ASC, total_views DESC, total_minutes DESC, deliveries_count DESC
  `).all();

  const platformRowMap = new Map();
  rawPlatformRows.forEach((row) => {
    if (row.platform) {
      platformRowMap.set(String(row.platform).toLowerCase(), row);
    }
  });

  const platformLeadersMap = new Map();
  rawPlatformLeaders.forEach((row) => {
    if (!row.platform) return;
    const key = String(row.platform).toLowerCase();
    if (!platformLeadersMap.has(key)) platformLeadersMap.set(key, []);
    platformLeadersMap.get(key).push({
      user_id: row.user_id,
      username: row.username,
      full_name: row.full_name,
      alias: row.alias || row.full_name,
      total_views: Number(row.total_views || 0),
      total_minutes: Number(row.total_minutes || 0),
      total_hours: ((Number(row.total_minutes || 0)) / 60).toFixed(1),
      peak_viewers: Number(row.peak_viewers || 0),
      avg_viewers: Number(row.avg_viewers || 0),
      deliveries_count: Number(row.deliveries_count || 0)
    });
  });

  const allPlatformNames = [...CANONICAL_PLATFORMS];
  rawPlatformRows.forEach((row) => {
    if (row.platform && !allPlatformNames.some(p => p.toLowerCase() === String(row.platform).toLowerCase())) {
      allPlatformNames.push(row.platform);
    }
  });

  const platformStats = allPlatformNames
    .map((platName, canonicalIdx) => {
      const key = platName.toLowerCase();
      const row = platformRowMap.get(key);
      const leaders = platformLeadersMap.get(key) || [];
      const totalViews = Number(row?.total_views || 0);
      const totalMinutes = Number(row?.total_minutes || 0);
      const streamsCount = Number(row?.streams_count || 0);
      return {
        platform: row?.platform || platName,
        canonical_order: canonicalIdx,
        streams_count: streamsCount,
        live_streams_count: Number(row?.live_streams_count || 0),
        videos_posts_count: Number(row?.videos_posts_count || 0),
        total_deliveries_count: streamsCount,
        creators_count: Number(row?.creators_count || 0),
        total_views: totalViews,
        views_share_percentage: totalViewsAccumulated > 0 ? ((totalViews / totalViewsAccumulated) * 100).toFixed(1) : '0.0',
        total_minutes: totalMinutes,
        total_hours: (totalMinutes / 60).toFixed(1),
        peak_viewers: Number(row?.peak_viewers || 0),
        avg_viewers: Number(row?.avg_viewers || 0),
        top_streamer: leaders[0] || null,
        top_streamers: leaders.slice(0, 5)
      };
    })
    .sort((a, b) => {
      if (b.total_views !== a.total_views) return b.total_views - a.total_views;
      if (b.total_deliveries_count !== a.total_deliveries_count) return b.total_deliveries_count - a.total_deliveries_count;
      if (b.total_minutes !== a.total_minutes) return b.total_minutes - a.total_minutes;
      return a.canonical_order - b.canonical_order;
    })
    .map(({ canonical_order, ...plat }, idx) => ({
      rank: idx + 1,
      ...plat
    }));

  // 4. Server Performance Ranking
  const serverStats = db.prepare(`
    SELECT 
      s.id, s.name, s.game, s.status, s.logo_url,
      pm.full_name as pm_name,
      owner.full_name as owner_name,
      (SELECT COUNT(*) FROM server_creators sc WHERE sc.server_id = s.id AND sc.status = 'active') as creators_count,
      (SELECT COUNT(*) FROM campaigns c WHERE c.server_id = s.id AND c.deleted_at IS NULL AND c.status = 'active') as active_campaigns_count,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COUNT(ae.id) as streams_count
    FROM servers s
    LEFT JOIN users pm ON s.pm_user_id = pm.id
    LEFT JOIN users owner ON s.owner_user_id = owner.id
    LEFT JOIN campaigns c ON s.id = c.server_id AND c.deleted_at IS NULL
    LEFT JOIN activity_evidences ae ON c.id = ae.campaign_id AND ae.status IN ('approved', 'paid') ${dateFilter}
    WHERE s.deleted_at IS NULL
    GROUP BY s.id
    ORDER BY total_views DESC, total_minutes DESC
  `).all().map(srv => ({
    ...srv,
    total_hours: (srv.total_minutes / 60).toFixed(1)
  }));

  // 5. Promoter Managers Performance
  const pmStats = db.prepare(`
    SELECT 
      u.id, u.username, u.full_name, u.email, u.phone, u.status,
      (SELECT COUNT(*) FROM servers s WHERE (s.pm_user_id = u.id OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = u.id AND sp.status = 'active')) AND s.deleted_at IS NULL) as servers_count,
      (SELECT COUNT(*) FROM campaigns c JOIN servers s ON c.server_id = s.id WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id)) AND c.deleted_at IS NULL AND s.deleted_at IS NULL AND c.status = 'active') as active_campaigns_count,
      (SELECT COUNT(*) FROM activity_evidences ae 
       JOIN campaigns c ON ae.campaign_id = c.id 
       JOIN servers s ON c.server_id = s.id 
       WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id) OR (c.pm_user_id IS NULL AND (s.pm_user_id = u.id OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = u.id AND sp.status = 'active')))) AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL ${dateFilter}) as approved_evidences_count,
      COALESCE((
        SELECT SUM(ae.total_views) FROM activity_evidences ae 
        JOIN campaigns c ON ae.campaign_id = c.id 
        JOIN servers s ON c.server_id = s.id 
        WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id) OR (c.pm_user_id IS NULL AND (s.pm_user_id = u.id OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = u.id AND sp.status = 'active')))) AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL ${dateFilter}
      ), 0) as total_views_managed,
      COALESCE((
        SELECT SUM(ae.duration_minutes) FROM activity_evidences ae 
        JOIN campaigns c ON ae.campaign_id = c.id 
        JOIN servers s ON c.server_id = s.id 
        WHERE (c.pm_user_id = u.id OR EXISTS (SELECT 1 FROM campaign_pms cp WHERE cp.campaign_id = c.id AND cp.pm_id = u.id) OR (c.pm_user_id IS NULL AND (s.pm_user_id = u.id OR EXISTS (SELECT 1 FROM server_pms sp WHERE sp.server_id = s.id AND sp.pm_id = u.id AND sp.status = 'active')))) AND ae.status IN ('approved', 'paid') AND c.deleted_at IS NULL AND s.deleted_at IS NULL ${dateFilter}
      ), 0) as total_minutes_managed
    FROM users u
    WHERE u.role = 'pm' AND u.deleted_at IS NULL
    ORDER BY total_views_managed DESC, servers_count DESC
  `).all().map(pm => ({
    ...pm,
    total_hours_managed: (pm.total_minutes_managed / 60).toFixed(1)
  }));

  // 6. Campaign Financial & Budget Execution (strictly non-deleted campaigns & servers)
  const campaignStats = db.prepare(`
    SELECT 
      c.id, c.server_id, c.name, c.status, c.budget_internal, c.target_evidences, c.target_hours, c.pm_fee, c.start_date, c.end_date,
      s.name as server_name, s.game as server_game,
      pm.full_name as pm_name,
      (SELECT COUNT(*) FROM campaign_creators cc WHERE cc.campaign_id = c.id) as creators_count,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COUNT(ae.id) as streams_count
    FROM campaigns c
    JOIN servers s ON c.server_id = s.id
    LEFT JOIN users pm ON c.pm_user_id = pm.id
    LEFT JOIN activity_evidences ae ON c.id = ae.campaign_id AND ae.status IN ('approved', 'paid') ${dateFilter}
    WHERE ${campaignWhereSql}
    GROUP BY c.id
    ORDER BY c.budget_internal DESC, total_views DESC
  `).all(...campaignFilterParams).map(camp => {
    const hours = camp.total_minutes / 60;
    const budgetAssigned = parseFloat(camp.budget_internal) || 0;

    // Gasto real ya pagado (entregas pagadas + pagos a PM)
    const paidEvRow = db.prepare(`
      SELECT COALESCE(SUM(payout_amount), 0) as paid_amount
      FROM activity_evidences
      WHERE campaign_id = ? AND status = 'paid'
    `).get(camp.id);
    const paidStreamersExpense = Number((parseFloat(paidEvRow?.paid_amount) || 0).toFixed(2));

    const paidPmRow = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as paid_pm
      FROM server_financial_transactions
      WHERE campaign_id = ? AND type = 'expense_pm' AND status = 'completed'
    `).get(camp.id);
    const paidPmExpense = Number((parseFloat(paidPmRow?.paid_pm) || 0).toFixed(2));
    const totalSpent = Number((paidStreamersExpense + paidPmExpense).toFixed(2));

    // Entregas aprobadas pendientes de pago (respetando tope de horas pagables por entrega)
    const approvedEvs = db.prepare(`
      SELECT ae.duration_minutes, cp.hourly_rate_internal, cp.fixed_rate_internal
      FROM activity_evidences ae
      JOIN creator_profiles cp ON ae.creator_id = cp.user_id
      WHERE ae.campaign_id = ? AND ae.status = 'approved'
    `).all(camp.id);
    const approvedPendingExpense = Number(
      approvedEvs.reduce((acc, ev) => {
        const hRate = parseFloat(ev.hourly_rate_internal) || 0;
        const fRate = parseFloat(ev.fixed_rate_internal) || 0;
        const durInfo = calculatePayableDuration(ev.duration_minutes, camp.target_hours);
        return acc + ((durInfo.payable_minutes / 60) * hRate) + fRate;
      }, 0).toFixed(2)
    );

    const campPmFee = parseFloat(camp.pm_fee) || 0;
    const pendingPmFee = (camp.status !== 'completed' && campPmFee > paidPmExpense)
      ? Number((campPmFee - paidPmExpense).toFixed(2))
      : 0;
    const totalPending = Number((approvedPendingExpense + pendingPmFee).toFixed(2));

    // Proyección total de entregas planificadas (guardada o calculada)
    const campCreators = db.prepare(`
      SELECT u.id as user_id, u.full_name, cp.alias, cp.avatar_url, cp.hourly_rate_internal, cp.fixed_rate_internal
      FROM campaign_creators cc
      JOIN users u ON cc.creator_id = u.id
      LEFT JOIN creator_profiles cp ON u.id = cp.user_id
      WHERE cc.campaign_id = ?
    `).all(camp.id);
    const savedProjRow = db.prepare('SELECT * FROM campaign_budget_projections WHERE campaign_id = ?').get(camp.id);
    const { projection: effProjection } = buildEffectiveCampaignProjection(camp, campCreators, savedProjRow);

    const projectedFromPlan = effProjection?.total_projected_cost || 0;
    const projectedTotalCost = Number(Math.max(projectedFromPlan, totalSpent + totalPending).toFixed(2));

    const remainingBudget = Number((budgetAssigned - totalSpent).toFixed(2));
    const projectedRemainingBudget = Number((budgetAssigned - projectedTotalCost).toFixed(2));
    const spentPercentage = budgetAssigned > 0 ? Number(((totalSpent / budgetAssigned) * 100).toFixed(1)) : 0;
    const projectedPercentage = budgetAssigned > 0 ? Number(((projectedTotalCost / budgetAssigned) * 100).toFixed(1)) : 0;

    const costPerHour = hours > 0 ? (totalSpent > 0 ? (totalSpent / hours).toFixed(2) : (budgetAssigned / hours).toFixed(2)) : 0;
    const cpm = camp.total_views > 0 ? ((totalSpent > 0 ? totalSpent : budgetAssigned) / camp.total_views * 1000).toFixed(2) : 0;

    return {
      ...camp,
      budget_internal: budgetAssigned,
      total_hours: hours.toFixed(1),
      cost_per_hour: costPerHour,
      cpm,
      has_saved_projection: Boolean(savedProjRow),
      paid_streamers_expense: paidStreamersExpense,
      paid_pm_expense: paidPmExpense,
      total_spent: totalSpent,
      approved_pending_expense: approvedPendingExpense,
      pending_pm_fee: pendingPmFee,
      total_pending: totalPending,
      projected_total_cost: projectedTotalCost,
      remaining_budget: remainingBudget,
      projected_remaining_budget: projectedRemainingBudget,
      spent_percentage: spentPercentage,
      projected_percentage: projectedPercentage
    };
  });

  // 7. Evidence Audit QA Metrics (Funnel)
  const auditEvidenceStats = db.prepare(`
    SELECT 
      COUNT(CASE WHEN ae.status IN ('approved', 'paid') THEN 1 END) as approved_count,
      COUNT(CASE WHEN ae.status = 'paid' THEN 1 END) as paid_count,
      COUNT(CASE WHEN ae.status = 'approved' THEN 1 END) as pending_payout_count,
      COUNT(CASE WHEN ae.status = 'review' THEN 1 END) as review_count,
      COUNT(CASE WHEN ae.status = 'rejected' THEN 1 END) as rejected_count,
      COALESCE(SUM(CASE WHEN ae.status = 'paid' THEN ae.payout_amount ELSE 0 END), 0) as total_payout_liquidated,
      COUNT(ae.id) as total_count
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL ${dateFilter}
  `).get();

  const totalEv = auditEvidenceStats.total_count || 0;
  const approvalRate = totalEv > 0 ? ((auditEvidenceStats.approved_count / totalEv) * 100).toFixed(1) : 100;

  // 8. Overall Summary (only active campaigns and non-deleted servers)
  const totalCampaignBudget = db.prepare(`
    SELECT COALESCE(SUM(c.budget_internal), 0) as b 
    FROM campaigns c 
    JOIN servers s ON c.server_id = s.id 
    WHERE ${campaignWhereSql}
  `).get(...campaignFilterParams).b;

  const peakViewersGlobal = db.prepare(`
    SELECT COALESCE(MAX(ae.peak_viewers), 0) as p 
    FROM activity_evidences ae 
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.status IN ('approved', 'paid') 
      AND c.deleted_at IS NULL 
      AND s.deleted_at IS NULL
  `).get().p;

  const totalApprovedStreams = db.prepare(`
    SELECT COUNT(*) as c 
    FROM activity_evidences ae 
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.status IN ('approved', 'paid') 
      AND c.deleted_at IS NULL 
      AND s.deleted_at IS NULL
  `).get().c;

  const totalBudgetSpent = Number(campaignStats.reduce((sum, c) => sum + (c.total_spent || 0), 0).toFixed(2));
  const totalBudgetPending = Number(campaignStats.reduce((sum, c) => sum + (c.total_pending || 0), 0).toFixed(2));
  const totalBudgetProjected = Number(campaignStats.reduce((sum, c) => sum + (c.projected_total_cost || 0), 0).toFixed(2));
  const totalBudgetRemaining = Number((totalCampaignBudget - totalBudgetSpent).toFixed(2));
  const totalBudgetProjectedRemaining = Number((totalCampaignBudget - totalBudgetProjected).toFixed(2));
  const budgetSpentPercentage = totalCampaignBudget > 0 ? Number(((totalBudgetSpent / totalCampaignBudget) * 100).toFixed(1)) : 0;
  const budgetProjectedPercentage = totalCampaignBudget > 0 ? Number(((totalBudgetProjected / totalCampaignBudget) * 100).toFixed(1)) : 0;

  return res.json({
    timeRange,
    selected_platform: selectedPlatform,
    summary: {
      total_views: totalViewsAccumulated,
      total_stream_hours: (totalMinutesAccumulated / 60).toFixed(1),
      total_approved_streams: totalApprovedStreams,
      total_paid_streams: auditEvidenceStats.paid_count,
      pending_payout_streams: auditEvidenceStats.pending_payout_count,
      total_paid_out: auditEvidenceStats.total_payout_liquidated,
      peak_viewers: peakViewersGlobal,
      total_campaign_budget: totalCampaignBudget,
      total_budget_spent: totalBudgetSpent,
      total_budget_pending: totalBudgetPending,
      total_budget_projected: totalBudgetProjected,
      total_budget_remaining: totalBudgetRemaining,
      total_budget_projected_remaining: totalBudgetProjectedRemaining,
      budget_spent_percentage: budgetSpentPercentage,
      budget_projected_percentage: budgetProjectedPercentage,
      total_creators_active: db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'creator' AND status = 'active' AND deleted_at IS NULL").get().c,
      total_servers_active: db.prepare("SELECT COUNT(*) as c FROM servers WHERE status = 'active' AND deleted_at IS NULL").get().c,
      total_pms: db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'pm' AND status = 'active' AND deleted_at IS NULL").get().c,
      evidence_funnel: {
        ...auditEvidenceStats,
        approval_rate: approvalRate
      }
    },
    top_streamers: topStreamersWithShare,
    ecosystems: ecosystemStats,
    platforms: platformStats,
    top_streamers_by_platform: platformStats.map(p => ({
      rank: p.rank,
      platform: p.platform,
      total_views: p.total_views,
      views_share_percentage: p.views_share_percentage,
      total_hours: p.total_hours,
      streams_count: p.streams_count,
      live_streams_count: p.live_streams_count,
      videos_posts_count: p.videos_posts_count,
      creators_count: p.creators_count,
      top_streamer: p.top_streamer,
      top_streamers: p.top_streamers
    })),
    servers: serverStats,
    pms: pmStats,
    campaigns: campaignStats
  });
}

module.exports = {
  getDashboardMetrics,
  getReportsMetrics
};

module.exports = {
  getDashboardMetrics,
  getReportsMetrics
};

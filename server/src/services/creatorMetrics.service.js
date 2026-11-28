const { db } = require('../db');

/**
 * Calcula las métricas reales de audiencia y duración promedio de un creador
 * a partir de sus entregas validadas (approved / paid) en campañas y servidores activos.
 */
function getCreatorDeliveryMetrics(creatorUserId) {
  const row = db.prepare(`
    SELECT
      COUNT(ae.id) as validated_deliveries_count,
      COALESCE(ROUND(AVG(CASE WHEN ae.type = 'stream' OR ae.avg_viewers > 0 THEN ae.avg_viewers END)), 0) as avg_viewers,
      COALESCE(AVG(NULLIF(ae.duration_minutes, 0)), 0) as avg_duration_minutes,
      COALESCE(SUM(ae.duration_minutes), 0) as total_minutes,
      COALESCE(SUM(ae.total_views), 0) as total_views,
      COALESCE(MAX(ae.peak_viewers), 0) as peak_viewers
    FROM activity_evidences ae
    JOIN campaigns c ON ae.campaign_id = c.id
    JOIN servers s ON c.server_id = s.id
    WHERE ae.creator_id = ?
      AND ae.status IN ('approved', 'paid')
      AND c.deleted_at IS NULL
      AND s.deleted_at IS NULL
  `).get(creatorUserId);

  const avgDurationMinutes = Number(row?.avg_duration_minutes || 0);
  return {
    validated_deliveries_count: Number(row?.validated_deliveries_count || 0),
    avg_viewers: Number(row?.avg_viewers || 0),
    avg_duration_minutes: Math.round(avgDurationMinutes),
    avg_duration_hours: Number((avgDurationMinutes / 60).toFixed(1)),
    total_minutes: Number(row?.total_minutes || 0),
    total_views: Number(row?.total_views || 0),
    peak_viewers: Number(row?.peak_viewers || 0)
  };
}

module.exports = {
  getCreatorDeliveryMetrics
};

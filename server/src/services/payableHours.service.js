/**
 * Calcula los minutos y horas pagables de una entrega aplicando el tope máximo
 * de horas pagables por directo/entrega definido en la campaña (target_hours).
 * Si el tope es <= 0, no hay límite y se computa el 100% de la duración registrada.
 */
function calculatePayableDuration(durationMinutes, maxHoursPerDelivery) {
  const rawMinutes = Math.max(0, Number(durationMinutes) || 0);
  const maxHours = parseFloat(maxHoursPerDelivery) || 0;

  if (maxHours <= 0) {
    return {
      raw_minutes: rawMinutes,
      payable_minutes: rawMinutes,
      payable_hours: Number((rawMinutes / 60).toFixed(2)),
      max_hours_per_delivery: 0,
      is_hours_capped: false
    };
  }

  const maxMinutes = Math.round(maxHours * 60);
  const payableMinutes = Math.min(rawMinutes, maxMinutes);

  return {
    raw_minutes: rawMinutes,
    payable_minutes: payableMinutes,
    payable_hours: Number((payableMinutes / 60).toFixed(2)),
    max_hours_per_delivery: maxHours,
    is_hours_capped: rawMinutes > maxMinutes
  };
}

/**
 * Calcula el total de horas pagables objetivo de una campaña multiplicando:
 * horas pagables por entrega × cantidad de entregas por streamer × número de streamers.
 */
function calculateCampaignTotalPayableHours(maxHoursPerDelivery, deliveriesPerCreator, creatorsCount) {
  const maxHours = parseFloat(maxHoursPerDelivery) || 0;
  const deliveries = parseInt(deliveriesPerCreator, 10) || 0;
  if (maxHours <= 0 || deliveries <= 0) return 0;

  const creators = Math.max(1, parseInt(creatorsCount, 10) || 0);
  return Number((maxHours * deliveries * creators).toFixed(1));
}

/**
 * Calcula la proyección completa de horas y presupuesto de una campaña:
 * - Horas proyectadas = horas_limite_por_entrega * entregas_por_streamer * total_streamers
 * - Costo de cada streamer = (horas_proyectadas_streamer * tarifa_hora) + (entregas * tarifa_fija)
 * - Costo de PM = honorario fijo o porcentaje
 * - Costo total proyectado = costo_streamers + costo_pm
 */
function calculateCampaignBudgetProjection({
  maxHoursPerDelivery = 0,
  deliveriesPerCreator = 0,
  creators = [],
  pmFee = 0,
  pmFeePercentage = 0,
  budgetInternal = 0
}) {
  const maxHours = Math.max(0, parseFloat(maxHoursPerDelivery) || 0);
  const deliveries = Math.max(0, parseInt(deliveriesPerCreator, 10) || 0);
  const creatorsList = Array.isArray(creators) ? creators : [];
  const totalStreamers = creatorsList.length;

  const hoursPerStreamer = Number((maxHours * deliveries).toFixed(2));
  const totalProjectedHours = Number((hoursPerStreamer * totalStreamers).toFixed(1));

  const streamerBreakdown = creatorsList.map(cr => {
    const hourlyRate = Math.max(0, parseFloat(cr.hourly_rate_internal) || 0);
    const fixedRate = Math.max(0, parseFloat(cr.fixed_rate_internal) || 0);
    const hourlyCost = Number((hoursPerStreamer * hourlyRate).toFixed(2));
    const fixedCost = Number((deliveries * fixedRate).toFixed(2));
    const subtotal = Number((hourlyCost + fixedCost).toFixed(2));

    return {
      user_id: cr.user_id || cr.id,
      alias: cr.alias || cr.full_name || 'Streamer',
      avatar_url: cr.avatar_url || null,
      hourly_rate_internal: hourlyRate,
      fixed_rate_internal: fixedRate,
      deliveries_per_streamer: deliveries,
      max_hours_per_delivery: maxHours,
      projected_hours: hoursPerStreamer,
      hourly_cost: hourlyCost,
      fixed_cost: fixedCost,
      subtotal
    };
  });

  const totalStreamersCost = Number(
    streamerBreakdown.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)
  );

  const fixedPmFee = Math.max(0, parseFloat(pmFee) || 0);
  const pctPmFee = Math.max(0, parseFloat(pmFeePercentage) || 0);
  const pmCost = fixedPmFee > 0
    ? Number(fixedPmFee.toFixed(2))
    : (pctPmFee > 0 ? Number(((totalStreamersCost * pctPmFee) / 100).toFixed(2)) : 0);

  const totalProjectedCost = Number((totalStreamersCost + pmCost).toFixed(2));
  const budgetAssigned = Math.max(0, parseFloat(budgetInternal) || 0);
  const projectedBalance = Number((budgetAssigned - totalProjectedCost).toFixed(2));

  return {
    total_streamers: totalStreamers,
    deliveries_per_streamer: deliveries,
    max_hours_per_delivery: maxHours,
    projected_hours_per_streamer: hoursPerStreamer,
    total_projected_hours: totalProjectedHours,
    streamer_breakdown: streamerBreakdown,
    total_streamers_cost: totalStreamersCost,
    pm_cost: pmCost,
    total_projected_cost: totalProjectedCost,
    budget_assigned: budgetAssigned,
    projected_balance: projectedBalance,
    within_budget: budgetAssigned > 0 ? totalProjectedCost <= budgetAssigned : true
  };
}

function formatSavedProjectionRow(row) {
  if (!row) return null;
  let streamerRates = {};
  try {
    streamerRates = JSON.parse(row.streamer_rates_json || '{}') || {};
  } catch (e) {
    streamerRates = {};
  }
  return {
    id: row.id,
    campaign_id: row.campaign_id,
    max_hours_per_delivery: Number(row.max_hours_per_delivery) || 0,
    deliveries_per_streamer: parseInt(row.deliveries_per_streamer, 10) || 0,
    use_custom_simulation: Boolean(row.use_custom_simulation),
    sim_streamers_count: parseInt(row.sim_streamers_count, 10) || 1,
    sim_hourly_rate: Number(row.sim_hourly_rate) || 0,
    streamer_rates: streamerRates,
    pm_mode: row.pm_mode || 'fixed',
    pm_value: Number(row.pm_value) || 0,
    total_projected_hours: Number(row.total_projected_hours) || 0,
    total_streamers_cost: Number(row.total_streamers_cost) || 0,
    pm_cost: Number(row.pm_cost) || 0,
    total_projected_cost: Number(row.total_projected_cost) || 0,
    notes: row.notes || '',
    updated_by_user_id: row.updated_by_user_id,
    updated_by_name: row.updated_by_name || null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

/**
 * Calcula la proyección efectiva de una campaña aplicando la proyección guardada (si existe)
 * o los parámetros base de la campaña.
 */
function buildEffectiveCampaignProjection(camp, creators, savedRow) {
  const saved = formatSavedProjectionRow(savedRow);
  const maxHours = saved ? saved.max_hours_per_delivery : (parseFloat(camp.target_hours) || 0);
  const deliveries = saved ? saved.deliveries_per_streamer : (parseInt(camp.target_evidences, 10) || 0);

  let effectiveCreators = Array.isArray(creators) ? creators : [];
  if (saved && saved.use_custom_simulation) {
    const count = Math.max(1, saved.sim_streamers_count || 1);
    const rate = Math.max(0, saved.sim_hourly_rate || 0);
    effectiveCreators = Array.from({ length: count }, (_, idx) => ({
      user_id: effectiveCreators[idx]?.user_id || `sim-${idx + 1}`,
      alias: effectiveCreators[idx]?.alias || `Streamer #${idx + 1} (Proyectado)`,
      avatar_url: effectiveCreators[idx]?.avatar_url || null,
      hourly_rate_internal: rate,
      fixed_rate_internal: 0
    }));
  } else if (saved && saved.streamer_rates && Object.keys(saved.streamer_rates).length > 0) {
    effectiveCreators = effectiveCreators.map(cr => {
      const uid = String(cr.user_id || cr.id);
      const overrideRate = saved.streamer_rates[uid];
      const profileRate = Math.max(0, parseFloat(cr.hourly_rate_internal) || 0);
      if (overrideRate === undefined) return cr;
      const parsedOverride = Math.max(0, parseFloat(overrideRate) || 0);
      // Si la proyección tenía 0 pero ahora el perfil del streamer ya tiene tarifa configurada, usar la tarifa real
      const effectiveRate = (parsedOverride === 0 && profileRate > 0) ? profileRate : parsedOverride;
      return { ...cr, hourly_rate_internal: effectiveRate };
    });
  }

  const pmFee = saved
    ? (saved.pm_mode === 'fixed' ? saved.pm_value : 0)
    : (parseFloat(camp.pm_fee) || 0);
  const pmFeePct = saved && saved.pm_mode === 'percent' ? saved.pm_value : 0;

  const projection = calculateCampaignBudgetProjection({
    maxHoursPerDelivery: maxHours,
    deliveriesPerCreator: deliveries,
    creators: effectiveCreators,
    pmFee,
    pmFeePercentage: pmFeePct,
    budgetInternal: parseFloat(camp.budget_internal) || 0
  });

  return { saved_projection: saved, projection };
}


/**
 * Evalúa si una campaña ha completado y aprobado todas sus entregas requeridas
 * para habilitar la liquidación de honorarios al PM asignado.
 */
function getCampaignPmDeliveryStatus(db, campaignId) {
  const camp = db.prepare(`
    SELECT id, name, status, target_evidences, server_id
    FROM campaigns
    WHERE id = ? AND deleted_at IS NULL
  `).get(campaignId);

  if (!camp) return null;

  const creatorsCount = db.prepare(
    'SELECT COUNT(DISTINCT creator_id) as cnt FROM campaign_creators WHERE campaign_id = ?'
  ).get(camp.id)?.cnt || 0;

  const evsStats = db.prepare(`
    SELECT
      COUNT(*) as total_evidences,
      SUM(CASE WHEN status IN ('approved', 'paid') THEN 1 ELSE 0 END) as approved_evidences,
      SUM(CASE WHEN status = 'review' THEN 1 ELSE 0 END) as review_evidences,
      COALESCE(SUM(CASE WHEN status IN ('approved', 'paid') THEN duration_minutes ELSE 0 END), 0) as actual_minutes,
      COALESCE(SUM(CASE WHEN status = 'paid' THEN payout_amount ELSE 0 END), 0) as paid_streamers
    FROM activity_evidences
    WHERE campaign_id = ?
  `).get(camp.id);

  const perCreatorTarget = Math.max(0, parseInt(camp.target_evidences, 10) || 0);
  const totalTargetEvidences = perCreatorTarget > 0
    ? perCreatorTarget * Math.max(1, creatorsCount)
    : 0;
  const approvedEvidences = Number(evsStats?.approved_evidences || 0);
  const reviewEvidences = Number(evsStats?.review_evidences || 0);
  const totalEvidences = Number(evsStats?.total_evidences || 0);

  const deliveriesCompleted = totalTargetEvidences > 0
    ? (approvedEvidences >= totalTargetEvidences && reviewEvidences === 0)
    : (approvedEvidences > 0 && reviewEvidences === 0);

  let progressPercentage = 0;
  if (totalTargetEvidences > 0) {
    progressPercentage = Math.min(100, Math.round((approvedEvidences / totalTargetEvidences) * 100));
  } else if (deliveriesCompleted) {
    progressPercentage = 100;
  } else if (approvedEvidences > 0 || reviewEvidences > 0) {
    progressPercentage = 50;
  }

  let blockReason = null;
  if (!deliveriesCompleted) {
    if (reviewEvidences > 0) {
      blockReason = `Hay ${reviewEvidences} entrega(s) aún en revisión pendiente de aprobar.`;
    } else if (approvedEvidences === 0) {
      blockReason = totalTargetEvidences > 0
        ? `Faltan las entregas de los streamers (0/${totalTargetEvidences} aprobadas).`
        : 'Aún no se han realizado ni aprobado entregas en esta campaña.';
    } else {
      blockReason = `Faltan entregas por completar y aprobar (${approvedEvidences}/${totalTargetEvidences}).`;
    }
  }

  return {
    campaign_id: camp.id,
    campaign_name: camp.name,
    status: camp.status,
    creators_count: creatorsCount,
    target_evidences_per_creator: perCreatorTarget,
    total_target_evidences: totalTargetEvidences,
    total_evidences: totalEvidences,
    approved_evidences: approvedEvidences,
    review_evidences: reviewEvidences,
    actual_minutes: Number(evsStats?.actual_minutes || 0),
    paid_streamers: Number(evsStats?.paid_streamers || 0),
    progress_percentage: progressPercentage,
    deliveries_completed: deliveriesCompleted,
    block_reason: blockReason
  };
}

module.exports = {
  calculatePayableDuration,
  calculateCampaignTotalPayableHours,
  calculateCampaignBudgetProjection,
  formatSavedProjectionRow,
  buildEffectiveCampaignProjection,
  getCampaignPmDeliveryStatus
};

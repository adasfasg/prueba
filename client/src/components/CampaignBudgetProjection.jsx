import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Calculator, Users, Clock, Shield, Target,
  Sparkles, RotateCcw, ChevronDown, ChevronUp, AlertTriangle, CheckCircle2, Info, Save, Trash2
} from 'lucide-react';

function fmtUsd(value) {
  const num = Number(value) || 0;
  return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CampaignBudgetProjection({
  campaigns = [],
  initialCampaignId = null,
  compact = false,
  token: propToken = null,
  onSaved = null
}) {
  const { token: authToken } = useAuth();
  const activeToken = propToken || authToken;

  const normalizedCampaigns = useMemo(() => {
    return (Array.isArray(campaigns) ? campaigns : []).map(c => {
      const id = c.campaign_id ?? c.id;
      const totalEvs = c.total_evidences_count || 0;
      const isNew = c.is_newly_created !== undefined
        ? c.is_newly_created
        : (totalEvs === 0 && c.status === 'active');
      const statusBadge = c.status_badge || (
        isNew ? 'Recién creada' : c.status === 'active' ? 'En curso' : c.status === 'paused' ? 'Pausada' : 'Finalizada'
      );
      const rawCreators = Array.isArray(c.creators) && c.creators.length > 0
        ? c.creators
        : (Array.isArray(c.streamer_breakdown) ? c.streamer_breakdown : []);

      return {
        ...c,
        id,
        campaign_id: id,
        is_newly_created: isNew,
        status_badge: statusBadge,
        pm_names: c.pm_names || c.pm_name || 'Sin PM asignado',
        budget_assigned: parseFloat(c.budget_assigned ?? c.budget_internal ?? 0) || 0,
        pm_fee: parseFloat(c.pm_fee ?? 0) || 0,
        target_evidences: parseInt(c.target_evidences ?? c.target_evidences_per_creator ?? 0, 10) || 0,
        target_hours: parseFloat(c.target_hours ?? c.max_hours_per_delivery ?? 0) || 0,
        raw_creators: rawCreators,
        saved_projection: c.saved_projection || null
      };
    });
  }, [campaigns]);

  const [selectedId, setSelectedId] = useState(() => {
    if (initialCampaignId) return String(initialCampaignId);
    const newlyCreated = normalizedCampaigns.find(c => c.is_newly_created);
    return newlyCreated ? String(newlyCreated.id) : (normalizedCampaigns[0] ? String(normalizedCampaigns[0].id) : '');
  });

  useEffect(() => {
    if (initialCampaignId) {
      setSelectedId(String(initialCampaignId));
      return;
    }
    if (normalizedCampaigns.length > 0 && !normalizedCampaigns.some(c => String(c.id) === String(selectedId))) {
      const newlyCreated = normalizedCampaigns.find(c => c.is_newly_created);
      setSelectedId(String((newlyCreated || normalizedCampaigns[0]).id));
    }
  }, [normalizedCampaigns, initialCampaignId]);

  const selectedCampaign = useMemo(
    () => normalizedCampaigns.find(c => String(c.id) === String(selectedId)) || normalizedCampaigns[0] || null,
    [normalizedCampaigns, selectedId]
  );

  const [maxHoursPerDelivery, setMaxHoursPerDelivery] = useState(0);
  const [deliveriesPerStreamer, setDeliveriesPerStreamer] = useState(0);
  const [simStreamersCount, setSimStreamersCount] = useState(1);
  const [simHourlyRate, setSimHourlyRate] = useState(15);
  const [useCustomRates, setUseCustomRates] = useState(false);
  const [customCreatorRates, setCustomCreatorRates] = useState({});
  const [pmMode, setPmMode] = useState('fixed');
  const [pmValue, setPmValue] = useState(0);
  const [notes, setNotes] = useState('');
  const [showStreamerBreakdown, setShowStreamerBreakdown] = useState(true);

  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const [localSavedMeta, setLocalSavedMeta] = useState(null);

  const applyFromCampaign = (camp) => {
    if (!camp) return;
    const saved = camp.saved_projection;
    if (saved) {
      setMaxHoursPerDelivery(saved.max_hours_per_delivery ?? camp.target_hours ?? 0);
      setDeliveriesPerStreamer(saved.deliveries_per_streamer ?? camp.target_evidences ?? 0);
      setUseCustomRates(Boolean(saved.use_custom_simulation));
      setSimStreamersCount(saved.sim_streamers_count || camp.raw_creators.length || 1);
      setSimHourlyRate(saved.sim_hourly_rate ?? 15);
      const mergedRates = { ...(saved.streamer_rates || {}) };
      for (const cr of camp.raw_creators) {
        const uid = String(cr.user_id || cr.id);
        const profRate = Math.max(0, parseFloat(cr.hourly_rate_internal) || 0);
        if ((mergedRates[uid] === undefined || Number(mergedRates[uid]) === 0) && profRate > 0) {
          mergedRates[uid] = profRate;
        }
      }
      setCustomCreatorRates(mergedRates);
      setPmMode(saved.pm_mode || 'fixed');
      setPmValue(saved.pm_value ?? camp.pm_fee ?? 0);
      setNotes(saved.notes || '');
      setLocalSavedMeta(saved);
    } else {
      setMaxHoursPerDelivery(camp.target_hours || 0);
      setDeliveriesPerStreamer(camp.target_evidences || 0);
      setUseCustomRates(false);
      setSimStreamersCount(camp.raw_creators.length || 1);
      setSimHourlyRate(15);
      setCustomCreatorRates({});
      setPmMode('fixed');
      setPmValue(camp.pm_fee || 0);
      setNotes('');
      setLocalSavedMeta(null);
    }
  };

  useEffect(() => {
    applyFromCampaign(selectedCampaign);
    setSaveFeedback(null);
  }, [selectedCampaign?.id, selectedCampaign?.saved_projection?.updated_at]);

  const calc = useMemo(() => {
    if (!selectedCampaign) return null;

    const maxH = Math.max(0, parseFloat(maxHoursPerDelivery) || 0);
    const deliveries = Math.max(0, parseInt(deliveriesPerStreamer, 10) || 0);
    const hasAssignedCreators = selectedCampaign.raw_creators.length > 0 && !useCustomRates;

    const hoursPerStreamer = Number((maxH * deliveries).toFixed(2));

    let streamerRows = [];
    if (hasAssignedCreators) {
      streamerRows = selectedCampaign.raw_creators.map(cr => {
        const uid = String(cr.user_id || cr.id);
        const rate = customCreatorRates[uid] !== undefined
          ? Math.max(0, parseFloat(customCreatorRates[uid]) || 0)
          : Math.max(0, parseFloat(cr.hourly_rate_internal) || 0);
        const fixedRate = Math.max(0, parseFloat(cr.fixed_rate_internal) || 0);
        const hourlyCost = Number((hoursPerStreamer * rate).toFixed(2));
        const fixedCost = Number((deliveries * fixedRate).toFixed(2));
        const subtotal = Number((hourlyCost + fixedCost).toFixed(2));
        return {
          key: uid,
          alias: cr.alias || cr.full_name || 'Streamer',
          avatar_url: cr.avatar_url,
          profile_rate: Math.max(0, parseFloat(cr.hourly_rate_internal) || 0),
          hourly_rate: rate,
          fixed_rate: fixedRate,
          projected_hours: hoursPerStreamer,
          hourly_cost: hourlyCost,
          fixed_cost: fixedCost,
          subtotal,
          editableUid: uid
        };
      });
    } else {
      const count = Math.max(1, parseInt(simStreamersCount, 10) || 1);
      const rate = Math.max(0, parseFloat(simHourlyRate) || 0);
      const hourlyCost = Number((hoursPerStreamer * rate).toFixed(2));
      streamerRows = Array.from({ length: count }, (_, idx) => ({
        key: `sim-${idx}`,
        alias: selectedCampaign.raw_creators[idx]?.alias || `Streamer #${idx + 1} (Proyectado)`,
        avatar_url: selectedCampaign.raw_creators[idx]?.avatar_url || null,
        hourly_rate: rate,
        fixed_rate: 0,
        projected_hours: hoursPerStreamer,
        hourly_cost: hourlyCost,
        fixed_cost: 0,
        subtotal: hourlyCost,
        editableUid: null
      }));
    }

    const totalStreamers = streamerRows.length;
    const totalProjectedHours = Number((hoursPerStreamer * totalStreamers).toFixed(1));
    const totalStreamersCost = Number(streamerRows.reduce((acc, r) => acc + r.subtotal, 0).toFixed(2));

    const rawPmVal = Math.max(0, parseFloat(pmValue) || 0);
    const pmCost = pmMode === 'fixed'
      ? Number(rawPmVal.toFixed(2))
      : Number(((totalStreamersCost * rawPmVal) / 100).toFixed(2));

    const totalProjectedCost = Number((totalStreamersCost + pmCost).toFixed(2));
    const budgetAssigned = selectedCampaign.budget_assigned || 0;
    const projectedBalance = Number((budgetAssigned - totalProjectedCost).toFixed(2));
    const budgetUsagePct = budgetAssigned > 0
      ? Number(((totalProjectedCost / budgetAssigned) * 100).toFixed(1))
      : 0;

    return {
      maxH,
      deliveries,
      totalStreamers,
      hoursPerStreamer,
      totalProjectedHours,
      streamerRows,
      totalStreamersCost,
      pmCost,
      totalProjectedCost,
      budgetAssigned,
      projectedBalance,
      budgetUsagePct,
      withinBudget: budgetAssigned > 0 ? totalProjectedCost <= budgetAssigned : true,
      hasAssignedCreators
    };
  }, [
    selectedCampaign,
    maxHoursPerDelivery,
    deliveriesPerStreamer,
    simStreamersCount,
    simHourlyRate,
    useCustomRates,
    customCreatorRates,
    pmMode,
    pmValue
  ]);

  const handleSaveProjection = async () => {
    if (!selectedCampaign || !activeToken) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const payloadRates = {};
      for (const row of (calc?.streamerRows || [])) {
        if (row.editableUid) {
          payloadRates[row.editableUid] = Number(row.hourly_rate) || 0;
        }
      }

      const res = await fetch(`/api/financials/campaign-projection/${selectedCampaign.campaign_id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`
        },
        body: JSON.stringify({
          max_hours_per_delivery: parseFloat(maxHoursPerDelivery) || 0,
          deliveries_per_streamer: parseInt(deliveriesPerStreamer, 10) || 0,
          use_custom_simulation: useCustomRates,
          sim_streamers_count: parseInt(simStreamersCount, 10) || 1,
          sim_hourly_rate: parseFloat(simHourlyRate) || 0,
          streamer_rates: payloadRates,
          pm_mode: pmMode,
          pm_value: parseFloat(pmValue) || 0,
          notes
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar la proyección.');
      }

      setLocalSavedMeta(data.saved_projection);
      setSaveFeedback({ type: 'success', text: 'Proyección guardada correctamente. Podrás consultarla cuando la revises.' });
      await onSaved?.(data);
      setTimeout(() => setSaveFeedback(null), 4000);
    } catch (err) {
      console.error(err);
      setSaveFeedback({ type: 'error', text: err.message || 'Error al guardar la proyección.' });
    } finally {
      setSaving(false);
    }
  };

  const handleResetSavedProjection = async () => {
    if (!selectedCampaign || !activeToken) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch(`/api/financials/campaign-projection/${selectedCampaign.campaign_id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${activeToken}` }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'No se pudo restablecer.');
      }
      applyFromCampaign({ ...selectedCampaign, saved_projection: null });
      setSaveFeedback({ type: 'success', text: 'Proyección restablecida a los valores base de la campaña.' });
      await onSaved?.();
      setTimeout(() => setSaveFeedback(null), 3500);
    } catch (err) {
      console.error(err);
      setSaveFeedback({ type: 'error', text: err.message || 'Error al restablecer.' });
    } finally {
      setSaving(false);
    }
  };

  if (normalizedCampaigns.length === 0) {
    return (
      <div className="p-10 text-center bg-slate-900 border border-slate-800 rounded-3xl space-y-2">
        <Calculator className="w-9 h-9 text-slate-600 mx-auto" />
        <h4 className="text-sm font-bold text-white">No hay campañas disponibles para proyectar</h4>
        <p className="text-xs text-slate-500">Crea una campaña en Campañas Globales para calcular su presupuesto estimado.</p>
      </div>
    );
  }

  if (!selectedCampaign || !calc) return null;

  return (
    <div className="space-y-5 text-xs">
      {/* Selector & Simulator Controls */}
      {!compact && (
        <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400 shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Seleccionar Campaña para Proyección
              </label>
              <select
                value={selectedCampaign.id}
                onChange={e => setSelectedId(e.target.value)}
                className="w-full max-w-lg px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white font-semibold focus:border-amber-500 focus:outline-none text-xs"
              >
                {normalizedCampaigns.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.server_name} ({c.status_badge}){c.saved_projection ? ' · ★ Guardada' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedCampaign.raw_creators.length > 0 && (
              <button
                type="button"
                onClick={() => setUseCustomRates(v => !v)}
                className={`px-3 py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                  useCustomRates
                    ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {useCustomRates ? 'Usando Simulación Manual' : 'Simular Nº / Tarifa'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. TARJETA DE RESUMEN DE CAMPAÑA */}
      <div className="p-5 bg-slate-900 border border-slate-800 rounded-3xl space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                selectedCampaign.is_newly_created
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : selectedCampaign.status === 'active'
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : 'bg-purple-500/10 text-purple-300 border-purple-500/30'
              }`}>
                <Sparkles className="w-3 h-3 inline mr-1 -mt-0.5" />
                Estado: {selectedCampaign.status_badge}
              </span>
              {localSavedMeta ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-300 border border-blue-500/30">
                  Guardado · {localSavedMeta.updated_at ? new Date(localSavedMeta.updated_at).toLocaleString() : 'En BD'}
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400">
                  Sin guardar aún
                </span>
              )}
              <span className="text-[11px] text-slate-400 font-semibold">
                {selectedCampaign.server_name} ({selectedCampaign.server_game || 'Metin2'})
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-white font-heading">
              {selectedCampaign.name}
            </h3>
            <div className="text-[11px] text-slate-400">
              PM a Cargo: <span className="text-blue-300 font-semibold">{selectedCampaign.pm_names}</span>
            </div>
          </div>

          <div className="text-left sm:text-right bg-slate-950/80 border border-slate-800 rounded-2xl px-4 py-2.5 shrink-0">
            <span className="text-[10px] text-slate-500 uppercase font-bold block">Costo Total Proyectado</span>
            <span className="text-xl font-black text-amber-400 font-mono">{fmtUsd(calc.totalProjectedCost)} USD</span>
          </div>
        </div>

        {/* KPIs de Resumen de Campaña */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
              <span>Total Streamers</span>
              <Users className="w-3.5 h-3.5 text-amber-400" />
            </div>
            {(!calc.hasAssignedCreators || useCustomRates) ? (
              <input
                type="number"
                min="1"
                value={simStreamersCount}
                onChange={e => setSimStreamersCount(e.target.value)}
                className="mt-2 w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-lg font-extrabold text-white focus:border-amber-500 focus:outline-none"
              />
            ) : (
              <div className="text-2xl font-black text-white mt-1.5">{calc.totalStreamers}</div>
            )}
            <span className="text-[10px] text-slate-500 mt-1">
              {calc.hasAssignedCreators ? 'Asignados a campaña' : 'Simulación editable'}
            </span>
          </div>

          <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
              <span>Entregas / Streamer</span>
              <Target className="w-3.5 h-3.5 text-indigo-400" />
            </div>
            <input
              type="number"
              min="0"
              value={deliveriesPerStreamer}
              onChange={e => setDeliveriesPerStreamer(e.target.value)}
              className="mt-2 w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-lg font-extrabold text-indigo-300 focus:border-amber-500 focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 mt-1">
              {calc.deliveries * calc.totalStreamers} entregas totales
            </span>
          </div>

          <div className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold uppercase">
              <span>Límite Horas / Entrega</span>
              <Clock className="w-3.5 h-3.5 text-orange-400" />
            </div>
            <input
              type="number"
              step="0.5"
              min="0"
              value={maxHoursPerDelivery}
              onChange={e => setMaxHoursPerDelivery(e.target.value)}
              className="mt-2 w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-lg font-extrabold text-orange-400 focus:border-amber-500 focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 mt-1">
              Tope pagable por directo
            </span>
          </div>

          <div className="p-3.5 bg-slate-950 rounded-2xl border border-emerald-500/30 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[10px] text-emerald-400 font-bold uppercase">
              <span>Total Horas Pagables</span>
              <Clock className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-400 mt-1.5 font-mono">
              {calc.totalProjectedHours}h
            </div>
            <span className="text-[10px] text-slate-400 mt-1 font-mono">
              {calc.maxH}h × {calc.deliveries} × {calc.totalStreamers} stream.
            </span>
          </div>
        </div>

        {/* Regla de liquidación */}
        <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-start gap-2.5 text-[11px] text-slate-300">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-amber-300">Regla de Tope Máximo:</strong> Si un streamer transmite más tiempo del límite (ej. 3h cuando el límite es {calc.maxH || 2}h), su entrega se registra íntegra sin rechazo ni invalidación, pero el cálculo de pago aplica únicamente hasta <strong className="text-white">{calc.maxH || 0}h</strong> por entrega.
          </span>
        </div>
      </div>

      {/* 2. DESGLOSE TIPO PRESUPUESTO */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white font-heading">Desglose de Presupuesto Estimado</h4>
            <p className="text-[11px] text-slate-400">Partidas de gasto proyectadas al completar el 100% de las entregas planificadas.</p>
          </div>
          {(!calc.hasAssignedCreators || useCustomRates) && (
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl">
              <span className="text-[11px] text-slate-400 font-semibold">Tarifa Simulada ($/h):</span>
              <input
                type="number"
                step="1"
                min="0"
                value={simHourlyRate}
                onChange={e => setSimHourlyRate(e.target.value)}
                className="w-20 px-2 py-1 bg-slate-950 border border-slate-700 rounded-lg text-amber-400 font-bold text-right focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="divide-y divide-slate-800/80">
          {/* PARTIDA 1: PAGO A STREAMERS */}
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
                  <Users className="w-4 h-4" />
                </span>
                <div>
                  <div className="font-bold text-white text-sm">1. Pago a Streamers</div>
                  <div className="text-[11px] text-slate-400">
                    {calc.totalProjectedHours}h proyectadas ({calc.hoursPerStreamer}h/streamer × {calc.totalStreamers} streamer{calc.totalStreamers === 1 ? '' : 's'})
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">Subtotal Streamers</span>
                  <span className="text-base font-extrabold text-purple-300 font-mono">{fmtUsd(calc.totalStreamersCost)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStreamerBreakdown(v => !v)}
                  className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  title="Mostrar/ocultar detalle por streamer"
                >
                  {showStreamerBreakdown ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {showStreamerBreakdown && (
              <div className="mt-2 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/70 text-[10px] uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3.5">Streamer</th>
                        <th className="py-2.5 px-3.5 text-right">Tarifa / Hora</th>
                        <th className="py-2.5 px-3.5 text-center">Entregas</th>
                        <th className="py-2.5 px-3.5 text-center">Horas Proy.</th>
                        <th className="py-2.5 px-3.5 text-right">Bono Fijo</th>
                        <th className="py-2.5 px-3.5 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {calc.streamerRows.map(row => (
                        <tr key={row.key} className="hover:bg-slate-900/40">
                          <td className="py-2.5 px-3.5 font-semibold text-white">{row.alias}</td>
                          <td className="py-2.5 px-3.5 text-right font-mono">
                            {row.editableUid ? (
                              <div className="inline-flex flex-col items-end">
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  value={row.hourly_rate}
                                  onChange={e => setCustomCreatorRates(prev => ({ ...prev, [row.editableUid]: e.target.value }))}
                                  className="w-20 px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-right text-amber-400 font-bold focus:border-amber-500 focus:outline-none"
                                />
                                {row.profile_rate > 0 && Number(row.hourly_rate) !== row.profile_rate && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomCreatorRates(prev => ({ ...prev, [row.editableUid]: row.profile_rate }))}
                                    className="text-[10px] text-emerald-400 hover:underline mt-0.5 cursor-pointer"
                                  >
                                    Usar perfil ({fmtUsd(row.profile_rate)}/h)
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-amber-400 font-bold">{fmtUsd(row.hourly_rate)}/h</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3.5 text-center text-slate-300">{calc.deliveries}</td>
                          <td className="py-2.5 px-3.5 text-center font-mono text-emerald-400 font-semibold">{row.projected_hours}h</td>
                          <td className="py-2.5 px-3.5 text-right font-mono text-slate-400">
                            {row.fixed_cost > 0 ? fmtUsd(row.fixed_cost) : '-'}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-bold text-white">{fmtUsd(row.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* PARTIDA 2: HONORARIOS DE PM */}
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
                <Shield className="w-4 h-4" />
              </span>
              <div>
                <div className="font-bold text-white text-sm">2. Honorarios de Project Manager (PM)</div>
                <div className="text-[11px] text-slate-400">
                  PM(s): <span className="text-slate-200 font-semibold">{selectedCampaign.pm_names}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setPmMode('fixed')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    pmMode === 'fixed' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Fijo ($)
                </button>
                <button
                  type="button"
                  onClick={() => setPmMode('percent')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                    pmMode === 'percent' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Porcentaje (%)
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={pmValue}
                  onChange={e => setPmValue(e.target.value)}
                  className="w-24 px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded-xl text-right font-mono font-bold text-amber-400 focus:border-amber-500 focus:outline-none"
                />
                <span className="text-slate-400 font-bold">{pmMode === 'fixed' ? 'USD' : '%'}</span>
              </div>

              <div className="text-right min-w-[110px]">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Subtotal PM</span>
                <span className="text-base font-extrabold text-amber-300 font-mono">{fmtUsd(calc.pmCost)}</span>
              </div>
            </div>
          </div>

          {/* NOTAS DE PROYECCIÓN Y GUARDADO EN BD */}
          <div className="p-5 bg-slate-900/60 space-y-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Notas de Proyección / Presupuesto (se guardan para futuras revisiones)
              </label>
              <input
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Ej. Tarifa especial acordada por lanzamiento de servidor..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none text-xs"
              />
            </div>

            {saveFeedback && (
              <div className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                saveFeedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{saveFeedback.text}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                {localSavedMeta && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleResetSavedProjection}
                    className="px-3 py-2 bg-slate-950 hover:bg-red-500/10 border border-slate-800 hover:border-red-500/30 text-slate-400 hover:text-red-300 font-bold rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Restablecer a valores base</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={saving || !activeToken}
                onClick={handleSaveProjection}
                className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-2 cursor-pointer transition-all"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Guardando...' : 'Guardar Proyección'}</span>
              </button>
            </div>
          </div>

          {/* PIE DE PRESUPUESTO: TOTAL PROYECTADO */}
          <div className="p-5 bg-slate-950/90 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[10px] uppercase font-extrabold tracking-wider text-slate-400">
                Costo Total Proyectado (Streamers + Honorarios PM)
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 font-mono">
                <span>Streamers: <strong className="text-purple-300">{fmtUsd(calc.totalStreamersCost)}</strong></span>
                <span>+</span>
                <span>PM: <strong className="text-amber-300">{fmtUsd(calc.pmCost)}</strong></span>
                <span>=</span>
                <span className="text-lg sm:text-xl font-black text-white">{fmtUsd(calc.totalProjectedCost)} USD</span>
              </div>
            </div>

            {calc.budgetAssigned > 0 && (
              <div className={`px-4 py-2.5 rounded-2xl border flex items-center gap-3 ${
                calc.withinBudget
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}>
                {calc.withinBudget ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
                <div className="text-right">
                  <div className="text-[10px] uppercase font-bold">
                    Presupuesto: {fmtUsd(calc.budgetAssigned)} ({calc.budgetUsagePct}% usado)
                  </div>
                  <div className="text-sm font-black font-mono">
                    {calc.projectedBalance >= 0 ? `Remanente: +${fmtUsd(calc.projectedBalance)}` : `Déficit: ${fmtUsd(calc.projectedBalance)}`}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

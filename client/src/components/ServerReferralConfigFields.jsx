import React from 'react';
import { Calendar, CheckSquare, Square, Link2 } from 'lucide-react';

const PRESET_SCHEDULE_OPTIONS = [
  'Todos los lunes',
  'Todos los martes',
  'Todos los miércoles',
  'Todos los jueves',
  'Todos los viernes',
  'Todos los sábados',
  'Todos los domingos',
  'Al finalizar cada entrega'
];

const SPECIFIC_PREFIX = 'Día específico: ';

export default function ServerReferralConfigFields({
  allowReferrals = false,
  referralUploadDay = '',
  onChange,
  disabled = false
}) {
  const isEnabled = Boolean(allowReferrals);
  const rawDay = referralUploadDay || '';
  const isPreset = PRESET_SCHEDULE_OPTIONS.includes(rawDay);
  const isSpecific = isEnabled && !isPreset && rawDay !== '';
  const selectValue = !isEnabled
    ? ''
    : isPreset
      ? rawDay
      : rawDay === ''
        ? ''
        : 'Día específico';

  const specificDetail = isSpecific
    ? (rawDay.startsWith(SPECIFIC_PREFIX) ? rawDay.slice(SPECIFIC_PREFIX.length) : rawDay)
    : '';

  const handleToggle = (nextEnabled) => {
    if (disabled) return;
    if (!nextEnabled) {
      onChange({ allow_referrals: false, referral_upload_day: '' });
    } else {
      onChange({
        allow_referrals: true,
        referral_upload_day: rawDay || 'Todos los lunes'
      });
    }
  };

  const handleSelectChange = (val) => {
    if (val === 'Día específico') {
      onChange({
        allow_referrals: true,
        referral_upload_day: SPECIFIC_PREFIX + (specificDetail || '')
      });
    } else {
      onChange({
        allow_referrals: true,
        referral_upload_day: val
      });
    }
  };

  const handleSpecificInput = (val) => {
    onChange({
      allow_referrals: true,
      referral_upload_day: val.trim() ? (SPECIFIC_PREFIX + val) : SPECIFIC_PREFIX
    });
  };

  return (
    <div className={`p-4 rounded-2xl border transition-all ${isEnabled ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-slate-950/70 border-slate-800'}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Link2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span>¿Este servidor permite colocar o visualizar códigos/links de referidos?</span>
          </div>
          <p className="text-[11px] text-slate-400">
            Si lo activas, los streamers vinculados verán el panel para reportar su código y total de referidos.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleToggle(true)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
              isEnabled
                ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            {isEnabled ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
            <span>Sí</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => handleToggle(false)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all cursor-pointer ${
              !isEnabled
                ? 'bg-slate-700 text-white border-slate-500 shadow-sm'
                : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
            }`}
          >
            {!isEnabled ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
            <span>No</span>
          </button>
        </div>
      </div>

      {isEnabled && (
        <div className="mt-4 pt-3.5 border-t border-emerald-500/20 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in">
          <div className={selectValue === 'Día específico' ? '' : 'sm:col-span-2'}>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>Día programado para subir datos de referidos *</span>
            </label>
            <select
              required={isEnabled}
              disabled={disabled}
              value={selectValue}
              onChange={(e) => handleSelectChange(e.target.value)}
              className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-emerald-400 outline-none"
            >
              <option value="" disabled>-- Seleccionar frecuencia o día --</option>
              {PRESET_SCHEDULE_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
              <option value="Día específico">Día específico (fecha o corte personalizado)</option>
            </select>
          </div>

          {selectValue === 'Día específico' && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                Especificar fecha o día de corte *
              </label>
              <input
                type="text"
                required
                disabled={disabled}
                value={specificDetail}
                onChange={(e) => handleSpecificInput(e.target.value)}
                placeholder="Ej: Día 15 de cada mes o 2026-12-05"
                className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-amber-400 outline-none"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

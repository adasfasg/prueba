import React, { useState, useMemo } from 'react';
import { Calendar, Check, X } from 'lucide-react';

export const STREAM_DAYS_LIST = [
  { id: 'Lunes', short: 'Lun' },
  { id: 'Martes', short: 'Mar' },
  { id: 'Miércoles', short: 'Mié' },
  { id: 'Jueves', short: 'Jue' },
  { id: 'Viernes', short: 'Vie' },
  { id: 'Sábado', short: 'Sáb' },
  { id: 'Domingo', short: 'Dom' }
];

const DAY_ALIASES = {
  mon: 'Lunes', monday: 'Lunes', lun: 'Lunes', lunes: 'Lunes',
  tue: 'Martes', tues: 'Martes', tuesday: 'Martes', mar: 'Martes', martes: 'Martes',
  wed: 'Miércoles', wednesday: 'Miércoles', mie: 'Miércoles', 'mié': 'Miércoles', miercoles: 'Miércoles', 'miércoles': 'Miércoles',
  thu: 'Jueves', thur: 'Jueves', thursday: 'Jueves', jue: 'Jueves', jueves: 'Jueves',
  fri: 'Viernes', friday: 'Viernes', vie: 'Viernes', viernes: 'Viernes',
  sat: 'Sábado', saturday: 'Sábado', sab: 'Sábado', 'sáb': 'Sábado', sabado: 'Sábado', 'sábado': 'Sábado',
  sun: 'Domingo', sunday: 'Domingo', dom: 'Domingo', domingo: 'Domingo'
};

const PRESETS = [
  { key: 'weekdays', label: 'Lunes a Viernes', days: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'] },
  { key: 'all', label: 'Todos los días (Lunes a Domingo)', days: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] },
  { key: 'weekend', label: 'Fines de semana (Vie a Dom)', days: ['Viernes', 'Sábado', 'Domingo'] }
];

const OTHER_OPTION = '__other__';

function parseStreamDays(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return { days: [], customText: '', isCustomOnly: false };
  }
  const parts = rawValue.split(',').map(p => p.trim()).filter(Boolean);
  const days = [];
  const customParts = [];

  for (const part of parts) {
    const canonical = DAY_ALIASES[part.toLowerCase()];
    if (canonical) {
      if (!days.includes(canonical)) days.push(canonical);
    } else {
      customParts.push(part);
    }
  }

  return {
    days,
    customText: customParts.join(', '),
    isCustomOnly: days.length === 0 && customParts.length > 0
  };
}

export default function StreamDaysSelector({ value = '', onChange }) {
  const parsed = useMemo(() => parseStreamDays(value), [value]);
  const [otherMode, setOtherMode] = useState(false);

  const showCustomInput = otherMode || parsed.customText.length > 0;

  const emitCombined = (nextDays, nextCustom) => {
    const orderedDays = STREAM_DAYS_LIST.map(d => d.id).filter(id => nextDays.includes(id));
    const parts = [...orderedDays];
    if (nextCustom && nextCustom.trim()) {
      parts.push(nextCustom.trim());
    }
    onChange(parts.join(', '));
  };

  const toggleDay = (dayId) => {
    const exists = parsed.days.includes(dayId);
    const nextDays = exists
      ? parsed.days.filter(d => d !== dayId)
      : [...parsed.days, dayId];
    emitCombined(nextDays, parsed.customText);
  };

  const handleSelectChange = (picked) => {
    if (!picked) return;
    if (picked === OTHER_OPTION) {
      setOtherMode(true);
      return;
    }
    const preset = PRESETS.find(p => p.key === picked);
    if (preset) {
      setOtherMode(false);
      emitCombined(preset.days, '');
      return;
    }
    // Single day picked from dropdown
    if (!parsed.days.includes(picked)) {
      emitCombined([...parsed.days, picked], parsed.customText);
    }
  };

  return (
    <div className="space-y-2.5">
      <select
        value={showCustomInput ? OTHER_OPTION : ''}
        onChange={(e) => handleSelectChange(e.target.value)}
        className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-amber-500 outline-none cursor-pointer"
      >
        <option value="">-- Elegir horario rápido o agregar día --</option>
        <optgroup label="Horarios frecuentes">
          {PRESETS.map(p => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </optgroup>
        <optgroup label="Días individuales">
          {STREAM_DAYS_LIST.map(d => (
            <option key={d.id} value={d.id}>{d.id}</option>
          ))}
        </optgroup>
        <option value={OTHER_OPTION}>Otro (especificar horario personalizado)...</option>
      </select>

      {/* Botones rápidos Lunes a Domingo */}
      <div className="grid grid-cols-7 gap-1.5">
        {STREAM_DAYS_LIST.map(d => {
          const active = parsed.days.includes(d.id);
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => toggleDay(d.id)}
              title={d.id}
              className={`py-1.5 px-1 rounded-lg text-[11px] font-bold border transition-all flex items-center justify-center gap-0.5 cursor-pointer ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-sm'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              {active && <Check className="w-2.5 h-2.5 shrink-0" />}
              <span>{d.short}</span>
            </button>
          );
        })}
      </div>

      {showCustomInput && (
        <div className="flex items-center gap-2 pt-0.5">
          <input
            type="text"
            value={parsed.customText}
            onChange={(e) => emitCombined(parsed.days, e.target.value)}
            placeholder="Ej. Solo eventos especiales / Horario variable..."
            className="flex-1 p-2.5 bg-slate-950 border border-amber-500/40 rounded-xl text-white text-xs focus:border-amber-500 outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setOtherMode(false);
              emitCombined(parsed.days, '');
            }}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Quitar texto personalizado"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
        <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="truncate">
          {value ? value : 'Selecciona uno o más días de transmisión'}
        </span>
      </div>
    </div>
  );
}

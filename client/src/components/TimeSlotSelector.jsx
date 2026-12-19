import React, { useState } from 'react';
import { Clock, X } from 'lucide-react';

function formatTimeLabel(hhmm) {
  const [hStr, mStr] = hhmm.split(':');
  const h24 = parseInt(hStr, 10);
  const period = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${period}`;
}

export const TIME_SLOT_OPTIONS = Array.from({ length: 48 }, (_, idx) => {
  const h = Math.floor(idx / 2);
  const m = idx % 2 === 0 ? '00' : '30';
  const value = `${String(h).padStart(2, '0')}:${m}`;
  return { value, label: formatTimeLabel(value) };
});

const OTHER_TIME_OPTION = '__other__';

export default function TimeSlotSelector({ value = '18:00', onChange }) {
  const [otherSelected, setOtherSelected] = useState(false);

  const normalized = typeof value === 'string' ? value.trim() : '';
  const isListed = TIME_SLOT_OPTIONS.some(opt => opt.value === normalized);
  const showCustom = otherSelected || (normalized !== '' && !isListed);
  const selectVal = showCustom ? OTHER_TIME_OPTION : (normalized || '');

  return (
    <div className="space-y-2">
      <div className="relative">
        <Clock className="w-3.5 h-3.5 text-amber-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <select
          value={selectVal}
          onChange={(e) => {
            const picked = e.target.value;
            if (picked === OTHER_TIME_OPTION) {
              setOtherSelected(true);
            } else {
              setOtherSelected(false);
              onChange(picked);
            }
          }}
          className="w-full pl-8 pr-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-amber-500 outline-none cursor-pointer"
        >
          <option value="" disabled>-- Selecciona hora --</option>
          {TIME_SLOT_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
          <option value={OTHER_TIME_OPTION}>Otro (especificar hora exacta)...</option>
        </select>
      </div>

      {showCustom && (
        <div className="flex items-center gap-1.5">
          <input
            type="time"
            value={normalized}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 p-2 bg-slate-950 border border-amber-500/40 rounded-xl text-white text-xs focus:border-amber-500 outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setOtherSelected(false);
              if (!isListed) onChange('18:00');
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="Volver a la lista"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

import React, { useState, useMemo } from 'react';
import { Gamepad2, Plus, X } from 'lucide-react';

export const PREDEFINED_GAMES = [
  'Metin2',
  'MU Online',
  'Lineage 2',
  'World of Warcraft',
  'Ragnarok Online',
  'Silkroad Online',
  'Aion',
  'Cabal Online',
  'Tibia',
  'League of Legends',
  'Valorant',
  'Counter-Strike 2',
  'GTA V / FiveM',
  'Minecraft',
  'Fortnite',
  'Dota 2',
  'Albion Online',
  'Lost Ark',
  'Black Desert'
];

const OTHER_OPTION_VALUE = '__other__';

function normalizeToArray(val) {
  if (Array.isArray(val)) {
    return val.map(v => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map(v => String(v).trim()).filter(Boolean);
      } catch (e) {}
    }
    return trimmed.split(',').map(v => v.trim()).filter(Boolean);
  }
  return [];
}

export default function GameSelector({
  value,
  onChange,
  multiple = true,
  returnType = 'string', // 'string' | 'array'
  required = false,
  className = ''
}) {
  const [otherSelected, setOtherSelected] = useState(false);
  const [customGameInput, setCustomGameInput] = useState('');

  const selectedList = useMemo(() => normalizeToArray(value), [value]);

  const emitMultiple = (nextArr) => {
    const unique = [];
    const seen = new Set();
    for (const item of nextArr) {
      const clean = item.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(clean);
      }
    }
    onChange(returnType === 'array' ? unique : unique.join(', '));
  };

  // Single-select mode (e.g. Server creation/editing)
  if (!multiple) {
    const currentSingle = typeof value === 'string' ? value : (selectedList[0] || '');
    const isPredefined = PREDEFINED_GAMES.includes(currentSingle);
    const showCustom = otherSelected || (currentSingle !== '' && !isPredefined);
    const selectVal = showCustom ? OTHER_OPTION_VALUE : (currentSingle || '');

    return (
      <div className={`space-y-2 ${className}`}>
        <select
          required={required && !showCustom}
          value={selectVal}
          onChange={(e) => {
            const picked = e.target.value;
            if (picked === OTHER_OPTION_VALUE) {
              setOtherSelected(true);
              if (isPredefined) onChange('');
            } else {
              setOtherSelected(false);
              onChange(picked);
            }
          }}
          className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-amber-500 outline-none cursor-pointer"
        >
          <option value="" disabled>-- Selecciona un juego --</option>
          {PREDEFINED_GAMES.map(g => (
            <option key={g} value={g}>{g}</option>
          ))}
          <option value={OTHER_OPTION_VALUE}>Otro (especificar juego)...</option>
        </select>

        {showCustom && (
          <input
            type="text"
            required={required}
            value={currentSingle}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Escribe el nombre del juego..."
            className="w-full p-2.5 bg-slate-950 border border-amber-500/40 rounded-xl text-white text-xs focus:border-amber-500 outline-none"
          />
        )}
      </div>
    );
  }

  // Multi-select mode (e.g. Creator profile / PM / Admin edit)
  const unselectedGames = PREDEFINED_GAMES.filter(
    g => !selectedList.some(sel => sel.toLowerCase() === g.toLowerCase())
  );

  const handleDropdownSelect = (picked) => {
    if (!picked) return;
    if (picked === OTHER_OPTION_VALUE) {
      setOtherSelected(true);
      return;
    }
    setOtherSelected(false);
    emitMultiple([...selectedList, picked]);
  };

  const handleAddCustom = () => {
    const clean = customGameInput.trim();
    if (!clean) return;
    emitMultiple([...selectedList, clean]);
    setCustomGameInput('');
    setOtherSelected(false);
  };

  const handleRemove = (gameToRemove) => {
    emitMultiple(selectedList.filter(g => g !== gameToRemove));
  };

  return (
    <div className={`space-y-2.5 ${className}`}>
      <select
        value={otherSelected ? OTHER_OPTION_VALUE : ''}
        onChange={(e) => handleDropdownSelect(e.target.value)}
        className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-xs focus:border-amber-500 outline-none cursor-pointer"
      >
        <option value="">-- Seleccionar juego de la lista --</option>
        {unselectedGames.map(g => (
          <option key={g} value={g}>{g}</option>
        ))}
        <option value={OTHER_OPTION_VALUE}>Otro (no está en la lista)...</option>
      </select>

      {otherSelected && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customGameInput}
            onChange={(e) => setCustomGameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustom();
              }
            }}
            placeholder="Escribe el nombre del juego..."
            className="flex-1 p-2.5 bg-slate-950 border border-amber-500/40 rounded-xl text-white text-xs focus:border-amber-500 outline-none"
          />
          <button
            type="button"
            onClick={handleAddCustom}
            className="px-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar</span>
          </button>
          <button
            type="button"
            onClick={() => { setOtherSelected(false); setCustomGameInput(''); }}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs cursor-pointer shrink-0"
            title="Cancelar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {selectedList.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {selectedList.map((g, i) => (
            <span
              key={`${g}-${i}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/10 border border-amber-500/25 text-amber-400 rounded-lg font-semibold text-[11px]"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{g}</span>
              <button
                type="button"
                onClick={() => handleRemove(g)}
                className="text-amber-300/70 hover:text-red-400 transition-colors cursor-pointer ml-0.5"
                title={`Quitar ${g}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <div className="text-[11px] text-slate-500 italic">
          Ningún juego seleccionado. Elige uno de la lista superior.
        </div>
      )}
    </div>
  );
}

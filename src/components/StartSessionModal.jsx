import { useState } from 'react';
import { getTypeIcon } from '../utils/index.jsx';
import { TYPE_STYLES } from '../constants/index.js';

export default function StartSessionModal({ creatures, onStart, onClose }) {
  const players = (creatures || []).filter(c => c.type === 'player');
  const [selected, setSelected] = useState(() => new Set(players.map(c => c.id)));

  const toggle = (id) =>
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const handleStart = () => {
    if (selected.size === 0) return;
    onStart([...selected]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
      onClick={onClose}
    >
      <div
        className="bg-[#1e1208] border border-[#8b6914]/50 rounded-xl p-6 w-full max-w-sm mx-4 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <h3 className="font-cinzel text-[#d4aa70] text-sm font-bold tracking-wide mb-1 flex items-center gap-2">
          <i className="ph-bold ph-wifi-high text-[#3d7a3d] text-base"></i>
          Iniciar Sesión en Línea
        </h3>
        <p className="text-[#8b6914] text-xs mb-4">
          Selecciona los jugadores que participarán. Cada uno recibirá un enlace único a su hoja.
        </p>

        {players.length === 0 ? (
          <p className="text-[#8b6914] text-sm text-center py-4 italic">
            No hay criaturas de tipo Jugador en el combate.
          </p>
        ) : (
          <div className="flex flex-col gap-2 max-h-60 overflow-y-auto custom-scrollbar pr-1 mb-4">
            {players.map(c => {
              const ts = TYPE_STYLES[c.type] || TYPE_STYLES.player;
              const checked = selected.has(c.id);
              return (
                <label
                  key={c.id}
                  className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer border transition-colors ${
                    checked
                      ? 'bg-[#1a3a1a]/60 border-[#3d7a3d]/60'
                      : 'border-transparent hover:bg-[#ffffff08]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(c.id)}
                    className="accent-[#3d7a3d] w-4 h-4 flex-shrink-0"
                  />
                  <span className="flex-shrink-0 text-base leading-none">
                    {getTypeIcon(c.type, c.characterClass)}
                  </span>
                  <span className="text-[#c8a96e] text-sm flex-1 truncate">{c.name}</span>
                  {c.characterClass && (
                    <span className="text-[#8b6914] text-xs">{c.characterClass}</span>
                  )}
                </label>
              );
            })}
          </div>
        )}

        <div className="flex gap-2 justify-end">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-[#8b6914] hover:text-[#d4aa70] rounded transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleStart}
            disabled={selected.size === 0 || players.length === 0}
            className="px-4 py-1.5 text-sm bg-[#3d7a3d] hover:bg-[#4a8f4a] disabled:opacity-40 text-white font-bold rounded transition-colors flex items-center gap-2"
          >
            <i className="ph-bold ph-wifi-high text-sm"></i>
            Iniciar Sesión
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import spellsData from '../data/spells.json';

const ALL_SPELLS = Object.entries(spellsData); // [[name, data], ...]
const CLASSES = ['Artificiero', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Hechicero', 'Mago', 'Paladín'];
const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function toggleSet(set, value, multi) {
  const next = new Set(set);
  if (next.has(value)) {
    next.delete(value);
  } else {
    if (!multi) next.clear();
    next.add(value);
  }
  return next;
}

export default function SpellPickerModal({ addedSpells, onAddMany, onClose }) {
  const [search, setSearch] = useState('');
  const [levelFilters, setLevelFilters] = useState(new Set());   // empty = all
  const [classFilters, setClassFilters] = useState(new Set());   // empty = all
  const [pending, setPending] = useState([]);                    // spells staged to add

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return ALL_SPELLS.filter(([name, data]) => {
      if (addedSpells.includes(name)) return false;
      if (pending.includes(name)) return false;
      if (levelFilters.size > 0 && !levelFilters.has(data.level)) return false;
      if (classFilters.size > 0 && !(data.classes || []).some(c => classFilters.has(c))) return false;
      if (q && !name.toLowerCase().includes(q) && !(data.nameAlt || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [search, levelFilters, classFilters, addedSpells, pending]);

  const handleLevelClick = (e, lv) => {
    setLevelFilters(prev => toggleSet(prev, lv, e.ctrlKey || e.metaKey));
  };

  const handleClassClick = (e, cls) => {
    setClassFilters(prev => toggleSet(prev, cls, e.ctrlKey || e.metaKey));
  };

  const stageSpell = name => setPending(prev => [...prev, name]);
  const unstageSpell = name => setPending(prev => prev.filter(n => n !== name));

  const handleConfirm = () => {
    onAddMany([...pending]);
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded shadow-2xl w-full max-w-lg flex flex-col"
        style={{ maxHeight: '85vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-magic-wand text-[#4a1c6b]"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Añadir Hechizos</span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 pt-3 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/40">
          {/* Search */}
          <input
            type="text"
            placeholder="Buscar por nombre (ES o EN)..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
            className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs px-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#4a1c6b] focus:outline-none transition-colors"
          />
          {/* Level pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Nv.</span>
            <button
              onClick={() => setLevelFilters(new Set())}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${levelFilters.size === 0 ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >
              Todos
            </button>
            {LEVELS.map(lv => (
              <button
                key={lv}
                onClick={e => handleLevelClick(e, lv)}
                title="Ctrl+clic para selección múltiple"
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${levelFilters.has(lv) ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >
                {lv === 0 ? 'Truco' : `${lv}`}
              </button>
            ))}
          </div>
          {/* Class pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Clase</span>
            <button
              onClick={() => setClassFilters(new Set())}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${classFilters.size === 0 ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >
              Todas
            </button>
            {CLASSES.map(cls => (
              <button
                key={cls}
                onClick={e => handleClassClick(e, cls)}
                title="Ctrl+clic para selección múltiple"
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${classFilters.has(cls) ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        {/* Pending (staged) spells */}
        {pending.length > 0 && (
          <div className="px-4 py-2 border-b border-[#8b6914]/30 flex flex-wrap gap-1 bg-[#faf4e8]/60">
            {pending.map(name => (
              <span
                key={name}
                className="inline-flex items-center gap-1 text-[10px] bg-[#4a1c6b]/15 text-[#4a1c6b] border border-[#4a1c6b]/35 px-2 py-0.5 rounded-full"
              >
                {name}
                <button
                  onClick={() => unstageSpell(name)}
                  className="text-[#4a1c6b] hover:text-[#2c1a0e] transition-colors leading-none"
                >
                  <i className="ph-bold ph-x text-[8px]"></i>
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Spell list */}
        <div className="overflow-y-auto custom-scrollbar flex-1 bg-[#faf4e8]/80">
          {filtered.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-8">Sin resultados</div>
          ) : (
            filtered.map(([name, data]) => (
              <button
                key={name}
                onClick={() => stageSpell(name)}
                className="w-full text-left px-4 py-2 hover:bg-[#e8d4a8]/60 transition-colors border-b border-[#8b6914]/15 last:border-0 flex items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#2c1a0e] truncate">{name}</div>
                  {data.nameAlt && (
                    <div className="text-[10px] text-[#6b4c2a] truncate">{data.nameAlt}</div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-[9px] text-[#6b4c2a]">{data.school}</span>
                  <span className="text-[9px] bg-[#4a1c6b]/12 text-[#4a1c6b] px-1.5 py-0.5 rounded-full font-bold border border-[#4a1c6b]/25">
                    {data.level === 0 ? 'Truco' : `Nv.${data.level}`}
                  </span>
                  {data.source && (
                    <span className="text-[9px] bg-[#e8d4a8] text-[#6b4c2a] px-1.5 py-0.5 rounded-full font-mono border border-[#8b6914]/25">
                      {data.source}
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 flex items-center justify-between bg-[#e8d4a8]/50">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} hechizo{filtered.length !== 1 ? 's' : ''} · Ctrl+clic para filtros múltiples
          </span>
          <button
            onClick={handleConfirm}
            disabled={pending.length === 0}
            className={`text-xs font-bold px-3 py-1 rounded transition-colors ${pending.length > 0 ? 'bg-[#4a1c6b] hover:bg-[#6b2e9a] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#a08060] cursor-not-allowed'}`}
          >
            Añadir {pending.length > 0 ? `(${pending.length})` : ''}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

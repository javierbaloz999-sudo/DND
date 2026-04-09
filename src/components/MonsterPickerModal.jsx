import { useState, useMemo } from 'react';
import monstersData from '../data/monsters.json';
import { monsterIcons } from '../icons/index.js';

const CR_BUCKETS = [
  { label: 'Todos',            test: () => true },
  { label: 'Bajo (0–2)',       test: (cr) => ['0','1/8','1/4','1/2','1','2'].includes(cr) },
  { label: 'Medio (3–8)',      test: (cr) => ['3','4','5','6','7','8'].includes(cr) },
  { label: 'Alto (9–16)',      test: (cr) => ['9','10','11','12','13','14','15','16'].includes(cr) },
  { label: 'Legendario (17+)', test: (cr) => parseInt(cr) >= 17 },
];

const TYPE_LABELS = { '': 'Todos', enemy: 'Enemigo', boss: 'Jefe', neutral: 'PNJ' };

const MONSTER_TYPES = [
  { key: '',            label: 'Todos' },
  { key: 'aberration',  label: 'Aberración' },
  { key: 'beast',       label: 'Bestia' },
  { key: 'celestial',   label: 'Celestial' },
  { key: 'construct',   label: 'Constructo' },
  { key: 'dragon',      label: 'Dragón' },
  { key: 'elemental',   label: 'Elemental' },
  { key: 'fae',         label: 'Hada' },
  { key: 'fiend',       label: 'Demonio' },
  { key: 'giant',       label: 'Gigante' },
  { key: 'humanoid',    label: 'Humanoide' },
  { key: 'monstrosity', label: 'Monstruo' },
  { key: 'ooze',        label: 'Cieno' },
  { key: 'plant',       label: 'Planta' },
  { key: 'undead',      label: 'No-muerto' },
];

export default function MonsterPickerModal({ onSelect, onClose }) {
  const [search, setSearch] = useState('');
  const [crBucket, setCrBucket] = useState(0);
  const [typeFilter, setTypeFilter] = useState('');
  const [monsterTypeFilter, setMonsterTypeFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return monstersData.filter(m => {
      if (typeFilter && m.type !== typeFilter) return false;
      if (monsterTypeFilter && m.monsterType !== monsterTypeFilter) return false;
      if (!CR_BUCKETS[crBucket].test(m.cr)) return false;
      if (q && !m.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [search, crBucket, typeFilter, monsterTypeFilter]);

  const TYPE_BADGE = {
    enemy:   'bg-[#7a1c1c]/10 text-[#7a1c1c] border-[#7a1c1c]/25',
    boss:    'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/25',
    neutral: 'bg-[#8b6914]/10 text-[#8b6914] border-[#8b6914]/25',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded shadow-2xl w-full max-w-md flex flex-col"
        style={{ maxHeight: '85vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-book-open-text text-[#7a1c1c]"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Manual de Monstruos</span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 pt-3 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/40">
          <input
            type="text"
            placeholder="Buscar monstruo..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
            className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs px-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#7a1c1c] focus:outline-none transition-colors"
          />
          {/* CR filter */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">CR</span>
            {CR_BUCKETS.map((b, i) => (
              <button
                key={i}
                onClick={() => setCrBucket(i)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                  crBucket === i
                    ? 'bg-[#7a1c1c] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
          {/* Combat type filter */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Rol</span>
            {Object.entries(TYPE_LABELS).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setTypeFilter(val)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                  typeFilter === val
                    ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* Monster type filter with icons */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Criatura</span>
            {MONSTER_TYPES.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setMonsterTypeFilter(key)}
                title={label}
                className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-bold transition-colors ${
                  monsterTypeFilter === key
                    ? 'bg-[#7a1c1c] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
                }`}
              >
                {key && monsterIcons[key] ? (
                  <img
                    src={monsterIcons[key]}
                    alt={label}
                    className={`w-3 h-3 flex-shrink-0 ${monsterTypeFilter === key ? 'brightness-200' : 'opacity-70'}`}
                    style={{ filter: monsterTypeFilter === key ? 'brightness(10)' : 'brightness(0) saturate(0) opacity(0.6)' }}
                  />
                ) : null}
                {key ? null : label}
              </button>
            ))}
          </div>
        </div>

        {/* Monster list */}
        <div className="overflow-y-auto custom-scrollbar flex-1 bg-[#faf4e8]/80">
          {filtered.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-8">Sin resultados</div>
          ) : (
            filtered.map((m, idx) => (
              <button
                key={`${m.name}-${idx}`}
                onClick={() => { onSelect(m); onClose(); }}
                className="w-full text-left px-4 py-2.5 hover:bg-[#e8d4a8]/60 transition-colors border-b border-[#8b6914]/15 last:border-0 flex items-center gap-3"
              >
                {/* Monster type icon */}
                {m.monsterType && monsterIcons[m.monsterType] ? (
                  <img
                    src={monsterIcons[m.monsterType]}
                    alt={m.monsterType}
                    title={MONSTER_TYPES.find(t => t.key === m.monsterType)?.label || m.monsterType}
                    className="w-5 h-5 flex-shrink-0 opacity-60"
                    style={{ filter: 'brightness(0) saturate(0) sepia(1) hue-rotate(330deg) saturate(0.6) brightness(0.5)' }}
                  />
                ) : (
                  <i className="ph-bold ph-skull text-[#7a1c1c] text-sm flex-shrink-0"></i>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#2c1a0e]">{m.name}</div>
                  <div className="text-[10px] text-[#6b4c2a]">
                    {m.hp} PG · CA {m.ac} · {m.weapons?.length || 0} ataques
                  </div>
                </div>
                <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${TYPE_BADGE[m.type] || ''}`}>
                    {TYPE_LABELS[m.type] || m.type}
                  </span>
                  <span className="text-[9px] bg-[#e8d4a8] text-[#8b6914] border border-[#8b6914]/25 px-1.5 py-0.5 rounded-full font-mono font-bold">
                    CR {m.cr}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} monstruo{filtered.length !== 1 ? 's' : ''} · Clic para cargar
          </span>
        </div>
      </div>
    </div>
  );
}

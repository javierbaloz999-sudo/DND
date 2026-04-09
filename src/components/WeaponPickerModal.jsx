import { useState, useMemo } from 'react';
import weaponsData from '../data/weapons.json';

const MASTERIES = ['Partir', 'Rozar', 'Mellar', 'Empujar', 'Debilitar', 'Ralentizar', 'Derribar', 'Hostigar'];

const MASTERY_DESCRIPTIONS = {
  'Partir':     'Al impactar, atacas a otra criatura adyacente con la misma tirada de daño.',
  'Rozar':      'Al fallar, causas daño igual a tu modificador de característica.',
  'Mellar':     'Como parte de la acción de Ataque, realizas un ataque adicional sin bonificador.',
  'Empujar':    'Al impactar, puedes empujar al objetivo 10 pies.',
  'Debilitar':  'Al impactar, el objetivo tiene desventaja en su siguiente tirada de ataque.',
  'Ralentizar': 'Al impactar, la velocidad del objetivo se reduce 10 pies hasta tu próximo turno.',
  'Derribar':   'Al impactar, el objetivo debe superar una salvación de CON o quedar tumbado.',
  'Hostigar':   'Al impactar, tienes ventaja en tu próximo ataque contra ese objetivo.',
};

const MASTERY_COLORS = {
  'Partir':     'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35',
  'Rozar':      'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35',
  'Mellar':     'bg-[#8b6914]/15 text-[#8b6914] border-[#8b6914]/35',
  'Empujar':    'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35',
  'Debilitar':  'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35',
  'Ralentizar': 'bg-[#1a5c6b]/15 text-[#1a5c6b] border-[#1a5c6b]/35',
  'Derribar':   'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35',
  'Hostigar':   'bg-[#5c4a10]/15 text-[#5c4a10] border-[#5c4a10]/35',
};

export default function WeaponPickerModal({ onSelect, onClose }) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [profFilter, setProfFilter] = useState('');
  const [masteryFilter, setMasteryFilter] = useState('');
  const [tooltip, setTooltip] = useState(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return weaponsData.filter(w => {
      if (categoryFilter && w.category !== categoryFilter) return false;
      if (profFilter && w.proficiency !== profFilter) return false;
      if (masteryFilter && w.mastery !== masteryFilter) return false;
      if (q && !w.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [search, categoryFilter, profFilter, masteryFilter]);

  const CATEGORY_LABELS = { '': 'Todos', melee: 'Cuerpo a cuerpo', ranged: 'A distancia' };
  const PROF_LABELS     = { '': 'Todas', simple: 'Simple', martial: 'Marcial' };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded shadow-2xl w-full max-w-sm flex flex-col"
        style={{ maxHeight: '85vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-sword text-[#7a3c10]"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Elegir Arma</span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Filters */}
        <div className="px-4 pt-3 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/40">
          <input
            type="text"
            placeholder="Buscar arma..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
            className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs px-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#7a3c10] focus:outline-none transition-colors"
          />
          {/* Category pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Tipo</span>
            {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
              <button key={val} onClick={() => setCategoryFilter(val)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${categoryFilter === val ? 'bg-[#7a3c10] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >{label}</button>
            ))}
          </div>
          {/* Proficiency pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Prof.</span>
            {Object.entries(PROF_LABELS).map(([val, label]) => (
              <button key={val} onClick={() => setProfFilter(val)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${profFilter === val ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >{label}</button>
            ))}
          </div>
          {/* Mastery pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Maestría</span>
            <button onClick={() => setMasteryFilter('')}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${masteryFilter === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >Todas</button>
            {MASTERIES.map(m => (
              <button
                key={m}
                onClick={() => setMasteryFilter(masteryFilter === m ? '' : m)}
                onMouseEnter={() => setTooltip(m)}
                onMouseLeave={() => setTooltip(null)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors relative ${masteryFilter === m ? MASTERY_COLORS[m] + ' ring-1 ring-current' : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/30 hover:text-[#2c1a0e]'}`}
              >{m}</button>
            ))}
          </div>
          {/* Mastery tooltip */}
          {tooltip && MASTERY_DESCRIPTIONS[tooltip] && (
            <div className="text-[10px] text-[#2c1a0e] bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-1.5 italic">
              <span className="font-bold not-italic">{tooltip}:</span> {MASTERY_DESCRIPTIONS[tooltip]}
            </div>
          )}
        </div>

        {/* Weapon list */}
        <div className="overflow-y-auto custom-scrollbar flex-1 bg-[#faf4e8]/80">
          {filtered.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-8">Sin resultados</div>
          ) : (
            filtered.map(w => (
              <button
                key={w.name}
                onClick={() => { onSelect({ name: w.name, dmg: w.dmg || '' }); onClose(); }}
                className="w-full text-left px-4 py-2.5 hover:bg-[#e8d4a8]/60 transition-colors border-b border-[#8b6914]/15 last:border-0 flex items-center gap-3"
              >
                <i className="ph-bold ph-sword text-[#7a3c10] text-sm flex-shrink-0"></i>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#2c1a0e]">{w.name}</div>
                  <div className="text-[10px] text-[#6b4c2a]">{w.dmg}</div>
                </div>
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <div className="flex gap-1">
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${w.category === 'melee' ? 'bg-[#7a3c10]/10 text-[#7a3c10] border-[#7a3c10]/25' : 'bg-[#1a3a6b]/10 text-[#1a3a6b] border-[#1a3a6b]/25'}`}>
                      {w.category === 'melee' ? 'CaC' : 'Dist.'}
                    </span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${w.proficiency === 'simple' ? 'bg-[#1a5c2a]/10 text-[#1a5c2a] border-[#1a5c2a]/25' : 'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/25'}`}>
                      {w.proficiency === 'simple' ? 'Simple' : 'Marcial'}
                    </span>
                  </div>
                  {w.mastery && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${MASTERY_COLORS[w.mastery] || 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/25'}`}>
                      {w.mastery}
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} arma{filtered.length !== 1 ? 's' : ''} · Clic para seleccionar · Hover en maestría para descripción
          </span>
        </div>
      </div>
    </div>
  );
}

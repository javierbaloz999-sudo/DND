import { useState, useMemo } from 'react';
import weaponsData from '../data/open5e_weapons.json';
import magicData from '../data/open5e_magicitems.json';
import { OPEN5E_DAMAGE_TYPE_ES, OPEN5E_CATEGORY_ES, OPEN5E_PROPERTY_ES } from '../constants/index.js';

const RARITY_STYLES = {
  'common':    { label: 'Común',       cls: 'bg-[#5a6472]/10 text-[#5a6472] border-[#5a6472]/25' },
  'uncommon':  { label: 'Infrecuente', cls: 'bg-[#1a5c2a]/10 text-[#1a5c2a] border-[#1a5c2a]/25' },
  'rare':      { label: 'Raro',        cls: 'bg-[#1a3a6b]/10 text-[#1a3a6b] border-[#1a3a6b]/25' },
  'very rare': { label: 'Muy raro',    cls: 'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/25' },
  'legendary': { label: 'Legendario',  cls: 'bg-[#7a3c10]/10 text-[#7a3c10] border-[#7a3c10]/25' },
  'artifact':  { label: 'Artefacto',   cls: 'bg-[#7a1c1c]/10 text-[#7a1c1c] border-[#7a1c1c]/25' },
};

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];

const TABS = [
  { id: 'magic',   label: 'Objetos mágicos', icon: 'ph-sparkle' },
  { id: 'weapons', label: 'Armas',            icon: 'ph-sword'   },
];

function parseGp(costStr) {
  if (!costStr) return 0;
  const gp = costStr.match(/([\d,]+)\s*gp/);
  if (gp) return parseInt(gp[1].replace(',', '')) || 0;
  const sp = costStr.match(/([\d,]+)\s*sp/);
  if (sp) return Math.round((parseInt(sp[1].replace(',', '')) || 0) / 10);
  return 0;
}

function parseLbs(weightStr) {
  if (!weightStr) return 0;
  const m = weightStr.match(/([\d.]+)/);
  return m ? parseFloat(m[1]) : 0;
}

const PAGE_SIZE = 20;

export default function Open5eItemPickerModal({ onSelect, onClose }) {
  const [activeTab, setActiveTab] = useState('magic');
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [expandedSlug, setExpandedSlug] = useState(null);

  const dataset = activeTab === 'weapons' ? weaponsData : magicData;

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return dataset.filter(item => {
      if (q && !item.name.toLowerCase().includes(q) && !item.desc?.toLowerCase().includes(q)) return false;
      if (rarityFilter && (item.rarity || '').toLowerCase() !== rarityFilter) return false;
      return true;
    });
  }, [dataset, search, rarityFilter]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function switchTab(id) {
    setActiveTab(id);
    setSearch('');
    setRarityFilter('');
    setPage(1);
    setExpandedSlug(null);
  }

  function handleSearch(val) {
    setSearch(val);
    setPage(1);
    setExpandedSlug(null);
  }

  function handleRarity(val) {
    setRarityFilter(val);
    setPage(1);
    setExpandedSlug(null);
  }

  function handleSelect(item) {
    const desc = item.desc || '';
    let description = desc;
    if (activeTab === 'weapons') {
      const parts = [];
      if (item.damage_dice) {
        const dtEs = item.damage_type ? (OPEN5E_DAMAGE_TYPE_ES[item.damage_type.toLowerCase()] || item.damage_type) : '';
        parts.push(`Daño: ${item.damage_dice}${dtEs ? ' ' + dtEs : ''}`);
      }
      if (item.properties?.length) {
        const propsEs = item.properties.map(p => OPEN5E_PROPERTY_ES[p.toLowerCase()] || p);
        parts.push(`Propiedades: ${propsEs.join(', ')}`);
      }
      if (item.category) parts.push(OPEN5E_CATEGORY_ES[item.category] || item.category);
      description = parts.join(' · ');
    }
    onSelect({
      name: item.name,
      description,
      value: parseGp(item.cost),
      weight: parseLbs(item.weight),
    });
    onClose();
  }

  const tab = TABS.find(t => t.id === activeTab);
  const rarities = activeTab === 'magic'
    ? RARITY_ORDER.filter(r => magicData.some(m => (m.rarity || '').toLowerCase() === r))
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded shadow-2xl w-full max-w-md flex flex-col"
        style={{ maxHeight: '88vh' }}
        onClick={e => e.stopPropagation()}
      >

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-database text-[#1a3a6b] text-sm"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Importar de Open5e</span>
            <span className="text-[9px] text-[#a08060] bg-[#e8d4a8] px-1.5 py-0.5 rounded font-bold">Local</span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-4 pt-3 pb-2">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id)}
              className={`flex items-center gap-1.5 text-[10px] font-bold px-3 py-1 rounded-full transition-colors ${
                activeTab === t.id
                  ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                  : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-xs`}></i>
              {t.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="px-4 pb-2 flex flex-col gap-1.5 border-b border-[#8b6914]/20">
          <div className="relative">
            <i className="ph-bold ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[#a08060] text-xs pointer-events-none"></i>
            <input
              autoFocus
              type="text"
              placeholder={`Buscar ${tab.label.toLowerCase()}...`}
              value={search}
              onChange={e => handleSearch(e.target.value)}
              className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs pl-7 pr-7 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#1a3a6b] focus:outline-none transition-colors"
            />
            {search && (
              <button
                onClick={() => handleSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#a08060] hover:text-[#2c1a0e] transition-colors"
              ><i className="ph-bold ph-x text-[10px]"></i></button>
            )}
          </div>

          {/* Rarity filter (magic only) */}
          {activeTab === 'magic' && (
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-0.5">Rareza</span>
              <button
                onClick={() => handleRarity('')}
                className={`text-[9px] px-2 py-0.5 rounded-full font-bold transition-colors ${rarityFilter === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >Todas</button>
              {rarities.map(r => {
                const style = RARITY_STYLES[r];
                return (
                  <button
                    key={r}
                    onClick={() => handleRarity(r)}
                    className={`text-[9px] px-2 py-0.5 rounded-full font-bold border transition-colors ${
                      rarityFilter === r ? style.cls + ' ring-1 ring-current' : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/20 hover:text-[#2c1a0e]'
                    }`}
                  >{style.label}</button>
                );
              })}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#faf4e8]/80 min-h-0">
          {pageItems.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-10">Sin resultados</div>
          ) : pageItems.map(item => {
            const isExpanded = expandedSlug === item.slug;
            const rarity = item.rarity ? RARITY_STYLES[item.rarity.toLowerCase()] : null;
            return (
              <div key={item.slug} className="border-b border-[#8b6914]/15 last:border-0">
                <div className="flex items-start">
                  <button
                    onClick={() => handleSelect(item)}
                    className="flex-1 text-left px-4 py-2.5 hover:bg-[#e8d4a8]/60 transition-colors flex items-start gap-3 min-w-0"
                  >
                    <i className={`ph-bold ${tab.icon} text-[#7a3c10] text-sm flex-shrink-0 mt-0.5`}></i>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#2c1a0e]">{item.name}</span>
                        {rarity && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border flex-shrink-0 ${rarity.cls}`}>
                            {rarity.label}
                          </span>
                        )}
                        {item.requires_attunement && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full font-bold border bg-[#8b6914]/10 text-[#8b6914] border-[#8b6914]/25 flex-shrink-0">
                            Sintonía
                          </span>
                        )}
                      </div>
                      {activeTab === 'weapons' && (
                        <div className="text-[10px] text-[#6b4c2a] mt-0.5">
                          {item.damage_dice && <span>{item.damage_dice} {OPEN5E_DAMAGE_TYPE_ES[item.damage_type?.toLowerCase()] || item.damage_type || ''}</span>}
                          {item.category && <span className="ml-1 text-[9px] opacity-70">· {OPEN5E_CATEGORY_ES[item.category] || item.category}</span>}
                        </div>
                      )}
                      {activeTab === 'magic' && item.type && (
                        <div className="text-[10px] text-[#6b4c2a] mt-0.5">{OPEN5E_CATEGORY_ES[item.type] || item.type}</div>
                      )}
                    </div>
                    {item.cost && <span className="text-[9px] text-[#8b6914] font-bold flex-shrink-0 mt-0.5">{item.cost}</span>}
                  </button>
                  <button
                    onClick={() => setExpandedSlug(isExpanded ? null : item.slug)}
                    className="px-3 py-2.5 text-[#6b4c2a] hover:text-[#1a3a6b] transition-colors flex-shrink-0"
                    title="Ver descripción"
                  >
                    <i className={`ph-bold ph-caret-down text-xs transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}></i>
                  </button>
                </div>
                {isExpanded && (
                  <div className="px-4 pb-3 bg-[#faf4e8] border-t border-[#8b6914]/10">
                    <p className="text-[10px] text-[#4a3520] leading-relaxed pt-2">
                      {item.desc || 'Sin descripción.'}
                    </p>
                    {item.properties?.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.properties.map(p => (
                          <span key={p} className="text-[9px] px-1.5 py-0.5 rounded bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/20">{OPEN5E_PROPERTY_ES[p.toLowerCase()] || p}</span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Pagination + footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} resultado{filtered.length !== 1 ? 's' : ''}
            {totalPages > 1 && ` · Pág. ${page}/${totalPages}`}
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
                className="w-6 h-6 flex items-center justify-center rounded border border-[#8b6914]/30 bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#6b4c2a] text-xs disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              ><i className="ph-bold ph-caret-left"></i></button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
                className="w-6 h-6 flex items-center justify-center rounded border border-[#8b6914]/30 bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#6b4c2a] text-xs disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              ><i className="ph-bold ph-caret-right"></i></button>
            </div>
          )}
          <span className="text-[10px] text-[#a08060] italic">Clic para importar</span>
        </div>
      </div>
    </div>
  );
}

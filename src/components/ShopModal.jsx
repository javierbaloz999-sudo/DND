import { useState, useMemo } from 'react';
import { SHOP_ITEMS, SERVICES } from '../data/shopItems.js';

const ATTITUDE_LABELS     = ['Hostil', 'Desfavorable', 'Neutral', 'Favorable', 'Aliado'];
const ATTITUDE_MULTIPLIERS = [1.5, 1.25, 1.0, 0.85, 0.7];
const ATTITUDE_COLORS      = [
  'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40',
  'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/40',
  'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/40',
  'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40',
  'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/40',
];

function formatPrice(cp) {
  if (cp >= 100) {
    const po = cp / 100;
    return Number.isInteger(po) ? `${po} po` : `${(cp / 10).toFixed(0)} pp`;
  }
  if (cp >= 10) return `${cp / 10} pp`;
  return `${cp} pc`;
}

function adjustedPrice(basePrice, attitude) {
  const mult = ATTITUDE_MULTIPLIERS[attitude];
  return Math.max(1, Math.round(basePrice * mult));
}

const ALL_ITEM_CATEGORIES = [...new Set(SHOP_ITEMS.map(i => i.category))];
const ALL_SERVICE_CATEGORIES = [...new Set(SERVICES.map(s => s.category))];

export default function ShopModal({ onClose }) {
  const [activeTab,  setActiveTab]  = useState('items');
  const [search,     setSearch]     = useState('');
  const [attitude,   setAttitude]   = useState(2);
  const [category,   setCategory]   = useState('');
  const [expanded,   setExpanded]   = useState(null);

  const mult = ATTITUDE_MULTIPLIERS[attitude];

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim();
    return SHOP_ITEMS.filter(it => {
      if (q && !it.name.toLowerCase().includes(q) && !it.desc.toLowerCase().includes(q)) return false;
      if (category && it.category !== category) return false;
      return true;
    });
  }, [search, category]);

  const filteredServices = useMemo(() => {
    const q = search.toLowerCase().trim();
    return SERVICES.filter(s => {
      if (q && !s.name.toLowerCase().includes(q) && !s.desc.toLowerCase().includes(q)) return false;
      if (category && s.category !== category) return false;
      return true;
    });
  }, [search, category]);

  const list = activeTab === 'items' ? filteredItems : filteredServices;
  const categories = activeTab === 'items' ? ALL_ITEM_CATEGORIES : ALL_SERVICE_CATEGORIES;

  function switchTab(id) {
    setActiveTab(id);
    setSearch('');
    setCategory('');
    setExpanded(null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-lg flex flex-col"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60 flex-shrink-0">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-storefront text-[#7a3c10] text-base"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Tienda</span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors p-1">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Attitude slider */}
        <div className="px-4 py-2.5 border-b border-[#8b6914]/20 bg-[#e8d4a8]/30 flex-shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex-shrink-0">Actitud</span>
            <input
              type="range" min="0" max="4" step="1"
              value={attitude}
              onChange={e => setAttitude(+e.target.value)}
              className="flex-1 accent-[#8b6914]"
            />
            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border flex-shrink-0 ${ATTITUDE_COLORS[attitude]}`}>
              {ATTITUDE_LABELS[attitude]}
            </span>
            <span className="text-[9px] font-bold text-[#8b6914] flex-shrink-0">×{mult}</span>
          </div>
          <div className="flex justify-between mt-0.5 px-0.5">
            {ATTITUDE_LABELS.map((l, i) => (
              <span
                key={l}
                className={`text-[7px] ${i === attitude ? 'font-bold text-[#3d2512]' : 'text-[#a08060]'}`}
                style={{ width: '20%', textAlign: 'center' }}
              >{l}</span>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-4 pt-2.5 pb-2 flex-shrink-0">
          {[
            { id: 'items',    label: 'Objetos',   icon: 'ph-bag' },
            { id: 'services', label: 'Servicios', icon: 'ph-bed' },
          ].map(t => (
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

        {/* Search + Category */}
        <div className="px-4 pb-2 flex flex-col gap-1.5 border-b border-[#8b6914]/20 flex-shrink-0">
          <div className="relative">
            <i className="ph-bold ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[#a08060] text-xs pointer-events-none"></i>
            <input
              type="text"
              placeholder="Buscar..."
              value={search}
              onChange={e => { setSearch(e.target.value); setExpanded(null); }}
              className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs pl-7 pr-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#1a3a6b] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setCategory('')}
              className={`text-[9px] px-2 py-0.5 rounded-full font-bold transition-colors ${category === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >Todas</button>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setCategory(cat === category ? '' : cat)}
                className={`text-[9px] px-2 py-0.5 rounded-full font-bold transition-colors border ${
                  category === cat
                    ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/20 hover:text-[#2c1a0e]'
                }`}
              >{cat}</button>
            ))}
          </div>
        </div>

        {/* Item list */}
        <div className="flex-1 overflow-y-auto custom-scrollbar bg-[#faf4e8]/80 min-h-0">
          {list.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-10">Sin resultados</div>
          ) : list.map((item, idx) => {
            const adjusted = adjustedPrice(item.basePrice, attitude);
            const isExpanded = expanded === idx;
            return (
              <div key={item.name + idx} className="border-b border-[#8b6914]/15 last:border-0">
                <button
                  onClick={() => setExpanded(isExpanded ? null : idx)}
                  className="w-full text-left px-4 py-2 hover:bg-[#e8d4a8]/50 transition-colors flex items-center gap-3"
                >
                  <i className="ph-bold ph-tag text-[#7a3c10] text-sm flex-shrink-0"></i>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#2c1a0e]">{item.name}</span>
                      <span className="text-[9px] text-[#8b6914] opacity-70">{item.category}</span>
                    </div>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <div className={`text-xs font-bold ${mult < 1 ? 'text-[#1a5c2a]' : mult > 1 ? 'text-[#7a1c1c]' : 'text-[#8b6914]'}`}>
                      {formatPrice(adjusted)}
                    </div>
                    {mult !== 1 && (
                      <div className="text-[9px] text-[#a08060] line-through">{formatPrice(item.basePrice)}</div>
                    )}
                    <div className="text-[9px] text-[#a08060]">{item.unit}</div>
                  </div>
                  <i className={`ph-bold ph-caret-down text-[#a08060] text-xs transition-transform flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`}></i>
                </button>
                {isExpanded && (
                  <div className="px-4 pb-2.5 bg-[#faf4e8] border-t border-[#8b6914]/10">
                    <p className="text-[10px] text-[#4a3520] leading-relaxed pt-1.5">{item.desc}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50 flex-shrink-0">
          <span className="text-[10px] text-[#6b4c2a]">
            {list.length} elemento{list.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}

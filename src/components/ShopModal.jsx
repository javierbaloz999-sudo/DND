import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SHOP_ITEMS, SERVICES } from '../data/shopItems.js';
import { generateId } from '../utils/index.jsx';
import { deductFromPurse, formatCoinsSummary } from '../hooks/usePartyTreasury.js';

const ATTITUDE_LABELS      = ['Hostil', 'Desfavorable', 'Neutral', 'Favorable', 'Aliado'];
const ATTITUDE_MULTIPLIERS = [1.5, 1.25, 1.0, 0.85, 0.7];
const ATTITUDE_COLORS      = [
  'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40',
  'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/40',
  'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/40',
  'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40',
  'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/40',
];

const PRICE_OVERRIDES_KEY = 'dndTracker_ShopPrices';

function loadPriceOverrides() {
  try { return JSON.parse(localStorage.getItem(PRICE_OVERRIDES_KEY) || '{}'); }
  catch { return {}; }
}

function formatPrice(cp) {
  const total = Math.max(0, Math.round(cp));
  const po = Math.floor(total / 100);
  const pp = Math.floor((total % 100) / 10);
  const pc = total % 10;
  const parts = [];
  if (po > 0) parts.push(`${po} po`);
  if (pp > 0) parts.push(`${pp} pp`);
  if (pc > 0 || parts.length === 0) parts.push(`${pc} pc`);
  return parts.join(' ');
}

// Parses "5po", "5 pp", "30pc", "2.5po" or compound "1 po 2 pp 8 pc" → copper value
function parsePriceInput(raw) {
  const s = raw.trim().toLowerCase().replace(/,/g, '.');
  if (!s) return null;
  const tokens = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(po|pp|pc|pe)?/g)];
  if (tokens.length === 0) return null;
  // Ensure the input didn't contain stray invalid text
  const stripped = s.replace(/(\d+(?:\.\d+)?)\s*(po|pp|pc|pe)?/g, '').trim();
  if (stripped.length > 0) return null;
  let totalCp = 0;
  for (const [, numStr, unit] of tokens) {
    const num = parseFloat(numStr);
    if (Number.isNaN(num) || num < 0) return null;
    switch (unit || 'po') {
      case 'po': totalCp += num * 100; break;
      case 'pe': totalCp += num * 50;  break;
      case 'pp': totalCp += num * 10;  break;
      case 'pc': totalCp += num;       break;
      default:   totalCp += num * 100; break;
    }
  }
  return totalCp > 0 ? Math.max(1, Math.round(totalCp)) : null;
}

function adjustedPrice(basePrice, attitude) {
  const mult = ATTITUDE_MULTIPLIERS[attitude];
  return Math.max(1, Math.round(basePrice * mult));
}

const ALL_ITEM_CATEGORIES    = [...new Set(SHOP_ITEMS.map(i => i.category))];
const ALL_SERVICE_CATEGORIES = [...new Set(SERVICES.map(s => s.category))];

export default function ShopModal({
  onClose,
  players = [],
  initialAttitude = 2,
  merchantName = '',
  partyTreasury = null,
  onSpendPartyCoins = null,
  onAddPartyItem = null,
  onUpdateCreature = null,
  onLogExternalGift = null,
  onGiveItem,
}) {
  const [activeTab,      setActiveTab]      = useState('items');
  const [search,         setSearch]         = useState('');
  const [attitude,       setAttitude]       = useState(initialAttitude);
  const [category,       setCategory]       = useState('');
  const [expanded,       setExpanded]       = useState(null);
  const [editingPrices,  setEditingPrices]  = useState(false);
  const [priceOverrides, setPriceOverrides] = useState(loadPriceOverrides);
  const [giveTarget,     setGiveTarget]     = useState(() => (partyTreasury ? 'party' : (players[0]?.id ?? '')));
  const [giveQty,        setGiveQty]        = useState(1);
  const [gaveItemName,   setGaveItemName]   = useState(null);
  const [shopFeedback,   setShopFeedback]   = useState(null); // { ok, text }
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(feedbackTimerRef.current);
    };
  }, [onClose]);

  const showShopFeedback = (ok, text) => {
    setShopFeedback({ ok, text });
    clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setShopFeedback(null), 2600);
  };

  const mult = ATTITUDE_MULTIPLIERS[attitude];

  function getBasePrice(item) {
    return priceOverrides[item.name] ?? item.basePrice;
  }

  function setItemPrice(name, raw) {
    const cp = parsePriceInput(raw);
    if (!cp) return;
    const next = { ...priceOverrides, [name]: cp };
    setPriceOverrides(next);
    localStorage.setItem(PRICE_OVERRIDES_KEY, JSON.stringify(next));
  }

  function resetItemPrice(name) {
    const next = { ...priceOverrides };
    delete next[name];
    setPriceOverrides(next);
    localStorage.setItem(PRICE_OVERRIDES_KEY, JSON.stringify(next));
  }

  function resetAllPrices() {
    setPriceOverrides({});
    localStorage.removeItem(PRICE_OVERRIDES_KEY);
  }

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

  const list       = activeTab === 'items' ? filteredItems : filteredServices;
  const categories = activeTab === 'items' ? ALL_ITEM_CATEGORIES : ALL_SERVICE_CATEGORIES;
  const customCount = Object.keys(priceOverrides).length;

  function switchTab(id) {
    setActiveTab(id);
    setSearch('');
    setCategory('');
    setExpanded(null);
  }

  function handlePurchaseOrGive(item, { charge = false, isService = false } = {}) {
    const qty = Math.max(1, parseInt(giveQty, 10) || 1);
    const unitCp = adjustedPrice(getBasePrice(item), attitude);
    const totalCp = unitCp * qty;
    const targetIsParty = giveTarget === 'party';
    const targetPlayer = !targetIsParty ? players.find(p => p.id === giveTarget) : null;

    if (!targetIsParty && !targetPlayer) {
      showShopFeedback(false, 'Selecciona un comprador válido.');
      return;
    }

    if (charge) {
      if (targetIsParty) {
        if (!onSpendPartyCoins) return;
        // Deduct using the cleanest exact coin unit so history shows "−5 po" instead of "−500 pc"
        const [coinKey, coinAmt] = totalCp % 100 === 0
          ? ['gold', totalCp / 100]
          : totalCp % 10 === 0
            ? ['silver', totalCp / 10]
            : ['copper', totalCp];
        const res = onSpendPartyCoins(coinKey, coinAmt, `Tienda: ${item.name}${qty > 1 ? ` ×${qty}` : ''}`);
        if (!res.ok) {
          showShopFeedback(false, `Fondos insuficientes en la Bolsa (${formatPrice(totalCp)} necesarios)`);
          return;
        }
      } else {
        const nextPurse = deductFromPurse(targetPlayer, 'copper', totalCp);
        if (!nextPurse) {
          showShopFeedback(false, `${targetPlayer.name} no tiene fondos suficientes (${formatPrice(totalCp)})`);
          return;
        }
        if (onUpdateCreature) onUpdateCreature(targetPlayer.id, nextPurse);
        if (onLogExternalGift) {
          onLogExternalGift(
            `−${formatPrice(totalCp)}`,
            `${targetPlayer.name} pagó ${item.name}${qty > 1 ? ` ×${qty}` : ''}`,
            'out'
          );
        }
      }
    }

    if (!isService) {
      const bundleMatch = item.name.match(/^(.+?)\s*\((\d+)\)\s*$/);
      const cleanName   = bundleMatch ? bundleMatch[1].trim() : item.name;
      const bundle      = bundleMatch ? parseInt(bundleMatch[2], 10) : 1;
      const itemObj = {
        id: generateId(),
        name: cleanName,
        description: item.desc || '',
        quantity: qty * bundle,
        value: parseFloat((unitCp / 100).toFixed(2)),
        weight: 0,
      };
      if (targetIsParty) {
        if (onAddPartyItem) {
          onAddPartyItem(
            { name: cleanName, quantity: qty * bundle, description: item.desc || '' },
            charge ? `Compra en tienda (${formatPrice(totalCp)})` : 'Tienda (gratis)'
          );
        }
      } else if (onGiveItem) {
        onGiveItem(targetPlayer.id, itemObj);
        if (!charge && onLogExternalGift) {
          onLogExternalGift(`×${qty * bundle}`, `Tienda → ${targetPlayer.name}: ${cleanName}`, 'item');
        }
      }
    }

    setGaveItemName(item.name);
    setTimeout(() => setGaveItemName(null), 1500);
    const buyerName = targetIsParty ? 'Bolsa de la Party' : targetPlayer.name;
    showShopFeedback(
      true,
      isService
        ? `${buyerName} pagó ${formatPrice(totalCp)} por ${item.name}`
        : charge
          ? `${buyerName} compró ${item.name} (${formatPrice(totalCp)})`
          : `${item.name} entregado a ${buyerName}`
    );
  }

  const selectedPurseSummary = giveTarget === 'party'
    ? (partyTreasury ? formatCoinsSummary(partyTreasury) : '')
    : (() => {
        const p = players.find(x => x.id === giveTarget);
        return p ? formatCoinsSummary(p) : '';
      })();

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Tienda" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-storefront text-[#7a3c10] text-base"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel truncate">
              Tienda {merchantName ? `— ${merchantName}` : ''}
            </span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors p-1">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {shopFeedback && (
          <div
            className={`px-4 py-1.5 text-[11px] font-bold flex items-center gap-1.5 border-b flex-shrink-0 ${
              shopFeedback.ok
                ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/30'
                : 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/30'
            }`}
          >
            <i className={`ph-bold ${shopFeedback.ok ? 'ph-check-circle' : 'ph-warning-circle'} text-xs`}></i>
            <span>{shopFeedback.text}</span>
          </div>
        )}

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
              onClick={() => { setCategory(''); setExpanded(null); }}
              className={`text-[9px] px-2 py-0.5 rounded-full font-bold transition-colors ${category === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >Todas</button>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => { setCategory(cat === category ? '' : cat); setExpanded(null); }}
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
            const basePrice     = getBasePrice(item);
            const adjusted      = adjustedPrice(basePrice, attitude);
            const isExpanded    = expanded === item.name;
            const hasCustom     = priceOverrides[item.name] !== undefined;

            return (
              <div key={item.name} className="border-b border-[#8b6914]/15 last:border-0">
                <div
                  className="px-4 py-2 hover:bg-[#e8d4a8]/50 transition-colors flex items-center gap-3 cursor-pointer"
                  onClick={() => setExpanded(isExpanded ? null : item.name)}
                >
                  <i className="ph-bold ph-tag text-[#7a3c10] text-sm flex-shrink-0"></i>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#2c1a0e]">{item.name}</span>
                      <span className="text-[9px] text-[#8b6914] opacity-70">{item.category}</span>
                    </div>
                  </div>

                  {/* Price: edit mode or display mode */}
                  {editingPrices ? (
                    <div
                      className="flex items-center gap-1 flex-shrink-0"
                      onClick={e => e.stopPropagation()}
                    >
                      <input
                        key={basePrice}
                        type="text"
                        defaultValue={formatPrice(basePrice)}
                        onBlur={e => setItemPrice(item.name, e.target.value)}
                        placeholder="ej: 5pp"
                        className="w-20 text-xs text-right text-[#2c1a0e] bg-white border border-[#8b6914]/50 rounded px-1 py-0.5 focus:outline-none focus:border-[#1a3a6b] placeholder-[#a08060]"
                      />
                      {hasCustom && (
                        <button
                          onClick={() => resetItemPrice(item.name)}
                          title="Restaurar precio original"
                          className="text-[#a08060] hover:text-[#7a1c1c] transition-colors ml-0.5"
                        >
                          <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="flex-shrink-0 text-right">
                      <div className={`text-xs font-bold flex items-center gap-1 justify-end ${mult < 1 ? 'text-[#1a5c2a]' : mult > 1 ? 'text-[#7a1c1c]' : 'text-[#8b6914]'}`}>
                        {formatPrice(adjusted)}
                        {hasCustom && <i className="ph-bold ph-pencil-simple text-[8px] text-[#1a3a6b] opacity-70"></i>}
                      </div>
                      {mult !== 1 && (
                        <div className="text-[9px] text-[#a08060] line-through">{formatPrice(basePrice)}</div>
                      )}
                      <div className="text-[9px] text-[#a08060]">{item.unit}</div>
                    </div>
                  )}

                  <i className={`ph-bold ph-caret-down text-[#a08060] text-xs transition-transform flex-shrink-0 ${isExpanded ? 'rotate-180' : ''}`}></i>
                </div>
                {isExpanded && (
                  <div className="px-4 pb-3 bg-[#faf4e8] border-t border-[#8b6914]/10">
                    <p className="text-[10px] text-[#4a3520] leading-relaxed pt-1.5 mb-2">{item.desc}</p>
                    {/* Buy / Give / Pay Service bar */}
                    {(partyTreasury || players.length > 0) && (
                      <div
                        className="flex flex-col gap-1.5 pt-1.5 border-t border-[#8b6914]/15"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[8px] uppercase font-bold text-[#6b4c2a] flex-shrink-0">
                            {activeTab === 'services' ? 'Paga' : 'Comprador'}
                          </span>
                          <select
                            value={giveTarget}
                            onChange={e => setGiveTarget(e.target.value)}
                            className="text-[10px] font-semibold bg-white border border-[#8b6914]/35 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] flex-1 min-w-[110px]"
                          >
                            {partyTreasury && (
                              <option value="party">
                                Bolsa de la Party ({formatCoinsSummary(partyTreasury)})
                              </option>
                            )}
                            {players.map(p => (
                              <option key={p.id} value={p.id}>
                                {p.name || 'Sin nombre'} ({formatCoinsSummary(p)})
                              </option>
                            ))}
                          </select>
                          <span className="text-[8px] uppercase font-bold text-[#6b4c2a] flex-shrink-0">×</span>
                          <input
                            type="number"
                            min="1"
                            value={giveQty}
                            onChange={e => setGiveQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                            className="w-11 text-[10px] text-center bg-white border border-[#8b6914]/35 rounded px-1 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[9px] text-[#6b4c2a] font-mono">
                            Saldo: <strong className="text-[#5c3317]">{selectedPurseSummary}</strong> · Total: <strong className="text-[#7a3c10]">{formatPrice(adjusted * Math.max(1, giveQty))}</strong>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handlePurchaseOrGive(item, { charge: true, isService: activeTab === 'services' })}
                              className={`flex items-center gap-1 text-[9px] font-bold px-2.5 py-1 rounded-full transition-colors flex-shrink-0 ${
                                gaveItemName === item.name
                                  ? 'bg-[#1a5c2a] text-[#f2e0b6]'
                                  : 'bg-[#8b6914] text-[#faf4e8] hover:bg-[#6b4f0e]'
                              }`}
                            >
                              <i className={`ph-bold ${gaveItemName === item.name ? 'ph-check' : 'ph-coins'} text-xs`}></i>
                              {gaveItemName === item.name
                                ? '¡Listo!'
                                : activeTab === 'services'
                                  ? 'Cobrar servicio'
                                  : 'Cobrar y dar'}
                            </button>
                            {activeTab === 'items' && (
                              <button
                                type="button"
                                onClick={() => handlePurchaseOrGive(item, { charge: false, isService: false })}
                                className="flex items-center gap-1 text-[9px] font-bold px-2 py-1 rounded-full bg-[#1a3a6b]/15 hover:bg-[#1a3a6b] text-[#1a3a6b] hover:text-[#f2e0b6] border border-[#1a3a6b]/35 transition-colors flex-shrink-0"
                                title="Entregar sin descontar monedas"
                              >
                                <i className="ph-bold ph-gift text-xs"></i>
                                Gratis
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50 flex-shrink-0 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#6b4c2a]">
            {list.length} elemento{list.length !== 1 ? 's' : ''}
            {customCount > 0 && !editingPrices && (
              <span className="ml-1.5 text-[#1a3a6b] font-semibold">· {customCount} precio{customCount !== 1 ? 's' : ''} modificado{customCount !== 1 ? 's' : ''}</span>
            )}
          </span>
          <div className="flex items-center gap-1.5">
            {editingPrices && customCount > 0 && (
              <button
                onClick={resetAllPrices}
                className="text-[9px] font-bold px-2 py-1 rounded-full bg-[#7a1c1c]/10 text-[#7a1c1c] hover:bg-[#7a1c1c]/20 transition-colors flex items-center gap-1"
              >
                <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                Restaurar todo
              </button>
            )}
            <button
              onClick={() => setEditingPrices(p => !p)}
              className={`text-[9px] font-bold px-2.5 py-1 rounded-full transition-colors flex items-center gap-1 ${
                editingPrices
                  ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                  : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e] border border-[#8b6914]/30'
              }`}
            >
              <i className={`ph-bold ${editingPrices ? 'ph-check' : 'ph-pencil-simple'} text-xs`}></i>
              {editingPrices ? 'Listo' : 'Editar precios'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

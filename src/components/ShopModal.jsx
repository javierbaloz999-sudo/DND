import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SHOP_ITEMS, SERVICES } from '../data/shopItems.js';
import { generateId } from '../utils/index.jsx';
import { ItemRpgIcon } from '../utils/itemIcons.jsx';
import { buildCreatureWeaponFromResource } from '../utils/generalResourcesStore.js';
import {
  cpToCoins,
  deductFromPurse,
  formatCoinsSummary,
  formatCpSummary,
} from '../hooks/usePartyTreasury.js';
import {
  loadShopSalesLog,
  recordShopSale,
  removeShopSale,
  clearShopSalesLog,
  getLastSaleForItem,
  formatSaleTime,
} from '../utils/shopSalesLog.js';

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

function purseTotalCp(entity) {
  if (!entity) return 0;
  return (
    Math.max(0, Number(entity.gold) || 0) * 100 +
    Math.max(0, Number(entity.electrum) || 0) * 50 +
    Math.max(0, Number(entity.silver) || 0) * 10 +
    Math.max(0, Number(entity.copper) || 0)
  );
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
  const [activeTab,      setActiveTab]      = useState('items'); // 'items' | 'services' | 'recent'
  const [search,         setSearch]         = useState('');
  const [attitude,       setAttitude]       = useState(initialAttitude);
  const [category,       setCategory]       = useState('');
  const [expanded,       setExpanded]       = useState(null);
  const [editingPrices,  setEditingPrices]  = useState(false);
  const [priceOverrides, setPriceOverrides] = useState(loadPriceOverrides);
  const [giveTarget,     setGiveTarget]     = useState(() => (partyTreasury ? 'party' : (players[0]?.id ?? '')));
  const [giveQty,        setGiveQty]        = useState(1);
  // Custom total price override for the currently expanded item: null = use recommended
  const [customCoins,    setCustomCoins]    = useState(null); // { gold, silver, copper } | null
  const [gaveItemName,   setGaveItemName]   = useState(null);
  const [shopFeedback,   setShopFeedback]   = useState(null); // { ok, text }
  const [salesLog,       setSalesLog]       = useState(loadShopSalesLog);
  const [salesSearch,    setSalesSearch]    = useState('');

  // Quick improvised / custom sale form (in "Ventas recientes" tab)
  const [quickName,      setQuickName]      = useState('');
  const [quickQty,       setQuickQty]       = useState(1);
  const [quickGold,      setQuickGold]      = useState('');
  const [quickSilver,    setQuickSilver]    = useState('');
  const [quickCopper,    setQuickCopper]    = useState('');
  const [quickAddToBag,  setQuickAddToBag]  = useState(true);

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
    feedbackTimerRef.current = setTimeout(() => setShopFeedback(null), 2800);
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

  const filteredSales = useMemo(() => {
    const q = salesSearch.toLowerCase().trim();
    if (!q) return salesLog;
    return salesLog.filter(s =>
      (s.itemName || '').toLowerCase().includes(q) ||
      (s.buyerName || '').toLowerCase().includes(q) ||
      (s.merchantName || '').toLowerCase().includes(q) ||
      (s.category || '').toLowerCase().includes(q)
    );
  }, [salesLog, salesSearch]);

  const list       = activeTab === 'items' ? filteredItems : filteredServices;
  const categories = activeTab === 'items' ? ALL_ITEM_CATEGORIES : ALL_SERVICE_CATEGORIES;
  const customCount = Object.keys(priceOverrides).length;

  const selectedTargetEntity = giveTarget === 'party'
    ? partyTreasury
    : players.find(x => x.id === giveTarget) || null;
  const selectedPurseCp = purseTotalCp(selectedTargetEntity);
  const selectedPurseSummary = selectedTargetEntity ? formatCoinsSummary(selectedTargetEntity) : '—';

  function switchTab(id) {
    setActiveTab(id);
    setSearch('');
    setCategory('');
    setExpanded(null);
    setCustomCoins(null);
  }

  function toggleExpandItem(itemName) {
    if (expanded === itemName) {
      setExpanded(null);
      setCustomCoins(null);
    } else {
      setExpanded(itemName);
      setGiveQty(1);
      setCustomCoins(null);
    }
  }

  function computeCustomTotalCp(coinsObj) {
    if (!coinsObj) return null;
    const g = Math.max(0, parseInt(coinsObj.gold, 10) || 0);
    const s = Math.max(0, parseInt(coinsObj.silver, 10) || 0);
    const c = Math.max(0, parseInt(coinsObj.copper, 10) || 0);
    return g * 100 + s * 10 + c;
  }

  function deductBuyerCoins(totalCp, label) {
    const targetIsParty = giveTarget === 'party';
    const targetPlayer = !targetIsParty ? players.find(p => p.id === giveTarget) : null;

    if (!targetIsParty && !targetPlayer) {
      return { ok: false, error: 'Selecciona un comprador válido.' };
    }
    if (totalCp <= 0) {
      return { ok: true, buyerName: targetIsParty ? 'Fondo Común' : targetPlayer.name, targetIsParty, targetPlayer };
    }

    if (targetIsParty) {
      if (!onSpendPartyCoins) return { ok: false, error: 'Fondo Común no disponible.' };
      const [coinKey, coinAmt] = totalCp % 100 === 0
        ? ['gold', totalCp / 100]
        : totalCp % 10 === 0
          ? ['silver', totalCp / 10]
          : ['copper', totalCp];
      const res = onSpendPartyCoins(coinKey, coinAmt, label);
      if (!res?.ok) {
        return { ok: false, error: `Fondos insuficientes en Fondo Común (${formatPrice(totalCp)} necesarios)` };
      }
      return { ok: true, buyerName: 'Fondo Común', targetIsParty: true, targetPlayer: null };
    }

    const nextPurse = deductFromPurse(targetPlayer, 'copper', totalCp);
    if (!nextPurse) {
      return { ok: false, error: `${targetPlayer.name} no tiene fondos suficientes (${formatPrice(totalCp)})` };
    }
    if (onUpdateCreature) onUpdateCreature(targetPlayer.id, nextPurse);
    if (onLogExternalGift) {
      onLogExternalGift(`−${formatPrice(totalCp)}`, `${targetPlayer.name}: ${label}`, 'out');
    }
    return { ok: true, buyerName: targetPlayer.name, targetIsParty: false, targetPlayer };
  }

  function handlePurchaseOrGive(item, { charge = false, isService = false } = {}) {
    const qty = Math.max(1, parseInt(giveQty, 10) || 1);
    const recUnitCp = adjustedPrice(getBasePrice(item), attitude);
    const recTotalCp = recUnitCp * qty;
    const customTotalCp = computeCustomTotalCp(customCoins);
    const isCustomPrice = charge && customTotalCp !== null && customTotalCp !== recTotalCp;
    const totalCp = charge ? (customTotalCp !== null ? customTotalCp : recTotalCp) : 0;
    const effectiveUnitCp = Math.round(totalCp / qty);

    const chargeRes = deductBuyerCoins(
      totalCp,
      `Tienda: ${item.name}${qty > 1 ? ` ×${qty}` : ''}`
    );
    if (!chargeRes.ok) {
      showShopFeedback(false, chargeRes.error);
      return;
    }

    const { buyerName, targetIsParty, targetPlayer } = chargeRes;

    if (!isService) {
      const bundleMatch = item.name.match(/^(.+?)\s*\((\d+)\)\s*$/);
      const cleanName   = bundleMatch ? bundleMatch[1].trim() : item.name;
      const bundle      = bundleMatch ? parseInt(bundleMatch[2], 10) : 1;
      const itemObj = {
        id: generateId(),
        name: cleanName,
        description: item.desc || '',
        quantity: qty * bundle,
        value: parseFloat(((charge ? effectiveUnitCp : recUnitCp) / 100).toFixed(2)),
        weight: Number(item.weight) || 0,
        category: item.category || '',
        itemCategory: item.category || '',
      };
      if (targetIsParty) {
        if (onAddPartyItem) {
          onAddPartyItem(
            itemObj,
            charge ? `Compra en tienda (${formatPrice(totalCp)})` : 'Tienda (gratis)'
          );
        }
      } else if (onGiveItem && targetPlayer) {
        onGiveItem(targetPlayer.id, itemObj);
        const builtWeapon = buildCreatureWeaponFromResource(itemObj);
        if (builtWeapon && onUpdateCreature) {
          const curWeapons = Array.isArray(targetPlayer.weapons) ? targetPlayer.weapons : [];
          if (!curWeapons.some(w => (w.name || '').toLowerCase() === (builtWeapon.name || '').toLowerCase())) {
            onUpdateCreature(targetPlayer.id, {
              weapons: [...curWeapons, { ...builtWeapon, id: generateId(), sourceItemId: itemObj.id }],
            });
          }
        }
        if (!charge && onLogExternalGift) {
          onLogExternalGift(`×${qty * bundle}`, `Tienda → ${targetPlayer.name}: ${cleanName}`, 'item');
        }
      }
    }

    // Record in persistent recent sales log
    setSalesLog(
      recordShopSale({
        itemName: item.name,
        qty,
        unitCp: effectiveUnitCp,
        totalCp,
        buyerName,
        merchantName: merchantName || 'Tienda',
        category: item.category || (isService ? 'Servicio' : 'Objeto'),
        isFree: !charge || totalCp === 0,
        isCustomPrice,
        source: 'shop',
      })
    );

    setGaveItemName(item.name);
    setCustomCoins(null);
    setTimeout(() => setGaveItemName(null), 1500);
    showShopFeedback(
      true,
      isService
        ? `${buyerName} pagó ${formatPrice(totalCp)} por ${item.name}`
        : charge
          ? `${buyerName} compró ${item.name}${qty > 1 ? ` ×${qty}` : ''} por ${formatPrice(totalCp)}`
          : `${item.name} entregado gratis a ${buyerName}`
    );
  }

  function handleQuickSale(e) {
    e.preventDefault();
    const cleanName = quickName.trim();
    if (!cleanName) {
      showShopFeedback(false, 'Escribe el nombre del objeto o gasto.');
      return;
    }
    const qty = Math.max(1, parseInt(quickQty, 10) || 1);
    const totalCp =
      Math.max(0, parseInt(quickGold, 10) || 0) * 100 +
      Math.max(0, parseInt(quickSilver, 10) || 0) * 10 +
      Math.max(0, parseInt(quickCopper, 10) || 0);

    const chargeRes = deductBuyerCoins(
      totalCp,
      `Venta libre: ${cleanName}${qty > 1 ? ` ×${qty}` : ''}`
    );
    if (!chargeRes.ok) {
      showShopFeedback(false, chargeRes.error);
      return;
    }

    const { buyerName, targetIsParty, targetPlayer } = chargeRes;

    if (quickAddToBag) {
      const unitGold = parseFloat(((totalCp / qty) / 100).toFixed(2));
      if (targetIsParty) {
        onAddPartyItem?.(
          { name: cleanName, quantity: qty, description: 'Compra rápida en tienda' },
          totalCp > 0 ? `Venta libre (${formatPrice(totalCp)})` : 'Entrega libre'
        );
      } else if (onGiveItem && targetPlayer) {
        onGiveItem(targetPlayer.id, {
          id: generateId(),
          name: cleanName,
          description: '',
          quantity: qty,
          value: unitGold,
          weight: 0,
        });
      }
    }

    setSalesLog(
      recordShopSale({
        itemName: cleanName,
        qty,
        unitCp: Math.round(totalCp / qty),
        totalCp,
        buyerName,
        merchantName: merchantName || 'Venta libre',
        category: 'Personalizado',
        isFree: totalCp === 0,
        isCustomPrice: true,
        source: 'shop',
      })
    );

    setQuickName('');
    setQuickQty(1);
    setQuickGold('');
    setQuickSilver('');
    setQuickCopper('');
    showShopFeedback(
      true,
      totalCp > 0
        ? `${buyerName} pagó ${formatPrice(totalCp)} por ${cleanName}${qty > 1 ? ` ×${qty}` : ''}`
        : `${cleanName}${qty > 1 ? ` ×${qty}` : ''} entregado a ${buyerName}`
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Tienda">
      <div className="absolute inset-0 bg-[#2c1a0e]/55 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border-2 border-[#8b6914] rounded-xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/70 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-storefront text-[#7a3c10] text-base"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel truncate">
              Tienda {merchantName ? `— ${merchantName}` : ''}
            </span>
          </div>
          <button onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors p-1" title="Cerrar tienda">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Sticky Buyer & Balance Bar */}
        {(partyTreasury || players.length > 0) && (
          <div className="px-4 py-2 border-b border-[#8b6914]/25 bg-[#e5d1a3]/65 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
              <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex-shrink-0">
                Paga:
              </span>
              <select
                value={giveTarget}
                onChange={e => setGiveTarget(e.target.value)}
                className="flex-1 text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
              >
                {partyTreasury && (
                  <option value="party">
                    Fondo Común ({formatCoinsSummary(partyTreasury)})
                  </option>
                )}
                {players.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name || 'Sin nombre'} ({formatCoinsSummary(p)})
                  </option>
                ))}
              </select>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2c1a0e] text-[#f5d07a] text-[11px] font-bold flex-shrink-0">
              <i className="ph-fill ph-coins text-xs"></i>
              <span>{selectedPurseSummary}</span>
            </div>
          </div>
        )}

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

        {/* Attitude slider (hidden on Ventas recientes tab) */}
        {activeTab !== 'recent' && (
          <div className="px-4 py-2 border-b border-[#8b6914]/20 bg-[#e8d4a8]/30 flex-shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex-shrink-0">Actitud</span>
              <input
                type="range" min="0" max="4" step="1"
                value={attitude}
                onChange={e => { setAttitude(+e.target.value); setCustomCoins(null); }}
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
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 pt-2.5 pb-2 flex-shrink-0 flex-wrap">
          {[
            { id: 'items',    label: 'Objetos',          icon: 'ph-bag' },
            { id: 'services', label: 'Servicios',        icon: 'ph-bed' },
            { id: 'recent',   label: 'Ventas recientes', icon: 'ph-clock-counter-clockwise', badge: salesLog.length || null },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => switchTab(t.id)}
              className={`flex items-center gap-1.5 text-[10.5px] font-bold px-3 py-1 rounded-full transition-colors ${
                activeTab === t.id
                  ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                  : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-xs`}></i>
              <span>{t.label}</span>
              {t.badge != null && (
                <span className={`text-[9px] px-1.5 rounded-full ${
                  activeTab === t.id ? 'bg-white/20 text-white' : 'bg-[#8b6914]/20 text-[#5c3317]'
                }`}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {activeTab === 'recent' ? (
          /* ── Tab 3: Ventas recientes + Venta libre ── */
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#faf4e8]/85">
            {/* Quick improvised sale form */}
            <form
              onSubmit={handleQuickSale}
              className="p-3 border-b border-[#8b6914]/25 bg-[#f2e5c6]/70 space-y-2 flex-shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317] flex items-center gap-1">
                  <i className="ph-bold ph-lightning text-[#8b6914]"></i>
                  Venta rápida / artículo o precio libre
                </span>
                <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6b4c2a] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quickAddToBag}
                    onChange={e => setQuickAddToBag(e.target.checked)}
                    className="accent-[#8b6914]"
                  />
                  Añadir a mochila
                </label>
              </div>

              <div className="grid grid-cols-12 gap-1.5">
                <input
                  type="text"
                  value={quickName}
                  onChange={e => setQuickName(e.target.value)}
                  placeholder="Ej. Aceite de fuego, Flechas plata (×10)..."
                  className="col-span-9 bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#1a3a6b]"
                />
                <div className="col-span-3 flex items-center bg-white border border-[#8b6914]/40 rounded-lg px-1.5">
                  <span className="text-[10px] text-[#8b6914] font-bold">×</span>
                  <input
                    type="number"
                    min="1"
                    value={quickQty}
                    onChange={e => setQuickQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full text-xs text-center font-bold text-[#2c1a0e] py-1 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-1 flex-1 min-w-[180px]">
                  {[
                    { label: 'po', val: quickGold,   set: setQuickGold,   cls: 'text-[#8b6914]' },
                    { label: 'pp', val: quickSilver, set: setQuickSilver, cls: 'text-[#5a6472]' },
                    { label: 'pc', val: quickCopper, set: setQuickCopper, cls: 'text-[#7a3c10]' },
                  ].map(f => (
                    <div key={f.label} className="flex items-center bg-white border border-[#8b6914]/40 rounded-lg px-1.5 py-1 flex-1">
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={f.val}
                        onChange={e => f.set(e.target.value)}
                        className="w-full text-xs text-right font-bold text-[#2c1a0e] focus:outline-none"
                      />
                      <span className={`text-[10px] font-bold ml-1 ${f.cls}`}>{f.label}</span>
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[#8b6914] hover:bg-[#6b4f0e] text-[#faf4e8] text-xs font-bold transition-colors flex items-center gap-1 flex-shrink-0"
                >
                  <i className="ph-bold ph-coins text-xs"></i>
                  <span>Cobrar y registrar</span>
                </button>
              </div>
            </form>

            {/* Sales search & clear */}
            <div className="px-3 py-2 border-b border-[#8b6914]/20 flex items-center gap-2 flex-shrink-0">
              <div className="relative flex-1">
                <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#a08060] text-xs"></i>
                <input
                  type="text"
                  value={salesSearch}
                  onChange={e => setSalesSearch(e.target.value)}
                  placeholder="Filtrar ventas (flechas, aceite, jugador...)"
                  className="w-full bg-white border border-[#8b6914]/35 rounded-lg pl-7 pr-2.5 py-1 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#1a3a6b]"
                />
              </div>
              {salesLog.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('¿Vaciar todo el historial de ventas recientes?')) {
                      setSalesLog(clearShopSalesLog());
                    }
                  }}
                  className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/20 text-[#7a1c1c] transition-colors flex-shrink-0"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Sales list */}
            <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-[#8b6914]/15">
              {filteredSales.length === 0 ? (
                <div className="text-center text-[#6b4c2a] text-xs py-10 px-6 space-y-1">
                  <i className="ph-duotone ph-receipt text-3xl text-[#8b6914]/60 block mx-auto"></i>
                  <p className="font-bold">Sin ventas registradas todavía</p>
                  <p className="text-[11px] text-[#8b6914]">
                    Cada compra de la Tienda o de un Mercader quedará aquí con su precio exacto para mantener consistencia.
                  </p>
                </div>
              ) : (
                filteredSales.map(s => (
                  <div key={s.id} className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-[#e8d4a8]/40 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#2c1a0e] truncate">{s.itemName}</span>
                        {s.qty > 1 && (
                          <span className="text-[10px] font-bold px-1.5 rounded bg-[#3d2512]/10 text-[#5c3317]">×{s.qty}</span>
                        )}
                        {s.isCustomPrice && !s.isFree && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-[#1a3a6b]/15 text-[#1a3a6b] border border-[#1a3a6b]/25">
                            Precio libre
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#6b4c2a] flex items-center gap-1.5 flex-wrap mt-0.5">
                        {s.buyerName && <span className="font-semibold">{s.buyerName}</span>}
                        {s.merchantName && <span>· {s.merchantName}</span>}
                        {s.ts && <span className="text-[#a08060]">· {formatSaleTime(s.ts)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div className="text-right">
                        <div className={`text-xs font-extrabold ${s.isFree ? 'text-[#1a5c2a]' : 'text-[#7a3c10]'}`}>
                          {s.isFree ? 'Gratis' : formatPrice(s.totalCp)}
                        </div>
                        {!s.isFree && s.qty > 1 && (
                          <div className="text-[9.5px] text-[#8b6914]">
                            {formatPrice(s.unitCp)} /u
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSalesLog(removeShopSale(s.id))}
                        title="Eliminar registro"
                        className="p-1 text-[#a08060] hover:text-[#7a1c1c] transition-colors"
                      >
                        <i className="ph-bold ph-x text-xs"></i>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Search + Category */}
            <div className="px-4 pb-2 flex flex-col gap-1.5 border-b border-[#8b6914]/20 flex-shrink-0">
              <div className="relative">
                <i className="ph-bold ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[#a08060] text-xs pointer-events-none"></i>
                <input
                  type="text"
                  placeholder="Buscar..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setExpanded(null); setCustomCoins(null); }}
                  className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs pl-7 pr-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#1a3a6b] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  onClick={() => { setCategory(''); setExpanded(null); setCustomCoins(null); }}
                  className={`text-[9px] px-2 py-0.5 rounded-full font-bold transition-colors ${category === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
                >Todas</button>
                {categories.map(cat => (
                  <button
                    key={cat}
                    onClick={() => { setCategory(cat === category ? '' : cat); setExpanded(null); setCustomCoins(null); }}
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
              ) : list.map((item) => {
                const basePrice     = getBasePrice(item);
                const adjusted      = adjustedPrice(basePrice, attitude);
                const isExpanded    = expanded === item.name;
                const hasCustom     = priceOverrides[item.name] !== undefined;
                const lastSale      = getLastSaleForItem(salesLog, item.name);

                const qty           = Math.max(1, parseInt(giveQty, 10) || 1);
                const recTotalCp    = adjusted * qty;
                const recCoins      = cpToCoins(recTotalCp);
                const activeCoins   = isExpanded && customCoins ? customCoins : recCoins;
                const finalTotalCp  = isExpanded && customCoins ? (computeCustomTotalCp(customCoins) ?? recTotalCp) : recTotalCp;
                const isCustomTotal = isExpanded && customCoins !== null && finalTotalCp !== recTotalCp;
                const canAfford     = selectedPurseCp >= finalTotalCp;
                const remainingCp   = Math.max(0, selectedPurseCp - finalTotalCp);

                return (
                  <div key={item.name} className="border-b border-[#8b6914]/15 last:border-0">
                    <div
                      className="px-4 py-2 hover:bg-[#e8d4a8]/50 transition-colors flex items-center gap-3 cursor-pointer"
                      onClick={() => toggleExpandItem(item.name)}
                    >
                      <div className="w-7 h-7 rounded-md bg-[#1a1109] border border-[#8b6914]/50 flex items-center justify-center flex-shrink-0">
                        <ItemRpgIcon item={item} size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[#2c1a0e]">{item.name}</span>
                          <span className="text-[9px] text-[#8b6914] opacity-75">{item.category}</span>
                          {lastSale && (
                            <span
                              className="text-[8.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#1a3a6b]/12 text-[#1a3a6b] border border-[#1a3a6b]/25"
                              title={`Vendido recientemente a ${formatPrice(lastSale.unitCp)}/u (${lastSale.buyerName || 'PJ'})`}
                            >
                              Últ: {formatPrice(lastSale.unitCp)}/u
                            </span>
                          )}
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
                      <div className="px-4 pb-3 bg-[#f5ebd6] border-t border-[#8b6914]/15 space-y-2.5">
                        <p className="text-[10.5px] text-[#4a3520] leading-relaxed pt-2">{item.desc}</p>

                        {/* Consistency reminder if previously sold */}
                        {lastSale && (
                          <div className="rounded-lg bg-[#1a3a6b]/10 border border-[#1a3a6b]/25 px-2.5 py-1.5 flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[10px] text-[#1a3a6b] font-semibold">
                              <i className="ph-bold ph-clock-counter-clockwise mr-1"></i>
                              Última venta: <strong>{formatPrice(lastSale.unitCp)}/u</strong>
                              {lastSale.buyerName ? ` (${lastSale.buyerName})` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setCustomCoins(cpToCoins(lastSale.unitCp * qty))}
                              className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#142d54] text-[#f2e0b6] transition-colors"
                            >
                              Usar ese precio
                            </button>
                          </div>
                        )}

                        {/* Intuitive Checkout Box */}
                        {(partyTreasury || players.length > 0) && (
                          <div
                            className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-2.5 space-y-2"
                            onClick={e => e.stopPropagation()}
                          >
                            {/* Row 1: Quantity stepper + Recommended */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] uppercase font-bold text-[#6b4c2a]">Cantidad:</span>
                                <button
                                  type="button"
                                  onClick={() => { setGiveQty(q => Math.max(1, q - 1)); setCustomCoins(null); }}
                                  className="w-6 h-6 rounded bg-[#e8d4a8] hover:bg-[#d8be85] text-[#2c1a0e] font-bold text-xs flex items-center justify-center"
                                >−</button>
                                <input
                                  type="number"
                                  min="1"
                                  value={giveQty}
                                  onChange={e => { setGiveQty(Math.max(1, parseInt(e.target.value, 10) || 1)); setCustomCoins(null); }}
                                  className="w-11 text-xs text-center font-bold bg-white border border-[#8b6914]/40 rounded py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                                />
                                <button
                                  type="button"
                                  onClick={() => { setGiveQty(q => q + 1); setCustomCoins(null); }}
                                  className="w-6 h-6 rounded bg-[#e8d4a8] hover:bg-[#d8be85] text-[#2c1a0e] font-bold text-xs flex items-center justify-center"
                                >+</button>
                              </div>
                              <span className="text-[10px] text-[#6b4c2a]">
                                Recomendado: <strong className="text-[#5c3317]">{formatPrice(recTotalCp)}</strong>
                              </span>
                            </div>

                            {/* Row 2: Editable total price (po / pp / pc) */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] uppercase font-bold text-[#6b4c2a]">
                                  Total a cobrar {isCustomTotal && <span className="text-[#1a3a6b]">(personalizado)</span>}
                                </span>
                                {isCustomTotal && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomCoins(null)}
                                    className="text-[9.5px] font-bold text-[#1a3a6b] hover:underline"
                                  >
                                    Restaurar ({formatPrice(recTotalCp)})
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                {[
                                  { key: 'gold',   label: 'po', cls: 'text-[#8b6914]' },
                                  { key: 'silver', label: 'pp', cls: 'text-[#5a6472]' },
                                  { key: 'copper', label: 'pc', cls: 'text-[#7a3c10]' },
                                ].map(f => (
                                  <div
                                    key={f.key}
                                    className={`flex items-center bg-white border rounded-lg px-2 py-1 ${
                                      isCustomTotal ? 'border-[#1a3a6b]/60 ring-1 ring-[#1a3a6b]/20' : 'border-[#8b6914]/40'
                                    }`}
                                  >
                                    <input
                                      type="number"
                                      min="0"
                                      value={activeCoins[f.key] ?? 0}
                                      onChange={e => {
                                        const val = e.target.value;
                                        setCustomCoins(prev => ({
                                          ...(prev || recCoins),
                                          [f.key]: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0),
                                        }));
                                      }}
                                      className="w-full text-xs text-right font-bold text-[#2c1a0e] focus:outline-none"
                                    />
                                    <span className={`text-[10px] font-bold ml-1 ${f.cls}`}>{f.label}</span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Row 3: Live Balance -> Remaining + CTAs */}
                            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#8b6914]/20 flex-wrap">
                              <div className="text-[10px] font-semibold">
                                {canAfford ? (
                                  <span className="text-[#1a5c2a]">
                                    Quedará: <strong>{formatCpSummary(remainingCp)}</strong>
                                  </span>
                                ) : (
                                  <span className="text-[#7a1c1c] font-bold">
                                    Fondos insuficientes (faltan {formatPrice(finalTotalCp - selectedPurseCp)})
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => handlePurchaseOrGive(item, { charge: true, isService: activeTab === 'services' })}
                                  className={`flex items-center gap-1 text-[10.5px] font-bold px-3 py-1 rounded-lg transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                                    gaveItemName === item.name
                                      ? 'bg-[#1a5c2a] text-[#f2e0b6]'
                                      : 'bg-[#8b6914] text-[#faf4e8] hover:bg-[#6b4f0e]'
                                  }`}
                                >
                                  <i className={`ph-bold ${gaveItemName === item.name ? 'ph-check' : 'ph-coins'} text-xs`}></i>
                                  {gaveItemName === item.name
                                    ? '¡Listo!'
                                    : activeTab === 'services'
                                      ? `Cobrar (${formatPrice(finalTotalCp)})`
                                      : `Cobrar ${formatPrice(finalTotalCp)}`}
                                </button>
                                {activeTab === 'items' && (
                                  <button
                                    type="button"
                                    onClick={() => handlePurchaseOrGive(item, { charge: false, isService: false })}
                                    className="flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b]/15 hover:bg-[#1a3a6b] text-[#1a3a6b] hover:text-[#f2e0b6] border border-[#1a3a6b]/35 transition-colors"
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
          </>
        )}

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/55 flex-shrink-0 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#6b4c2a]">
            {activeTab === 'recent'
              ? `${filteredSales.length} venta${filteredSales.length !== 1 ? 's' : ''} registrada${filteredSales.length !== 1 ? 's' : ''}`
              : (
                <>
                  {list.length} elemento{list.length !== 1 ? 's' : ''}
                  {customCount > 0 && !editingPrices && (
                    <span className="ml-1.5 text-[#1a3a6b] font-semibold">· {customCount} precio{customCount !== 1 ? 's' : ''} base modificado{customCount !== 1 ? 's' : ''}</span>
                  )}
                </>
              )}
          </span>
          {activeTab !== 'recent' && (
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
                {editingPrices ? 'Listo' : 'Editar precios base'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

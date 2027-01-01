import { useState, useMemo, useEffect } from 'react';
import TokenAvatar from './TokenAvatar.jsx';
import { generateId } from '../utils/index.jsx';
import {
  cpToCoins,
  deductFromPurse,
  formatCoinsSummary,
  formatCpSummary,
} from '../hooks/usePartyTreasury.js';
import { parseCopperPrice, formatCopperReadable } from '../utils/haggleUtils.js';
import {
  loadShopSalesLog,
  recordShopSale,
  removeShopSale,
  clearShopSalesLog,
  getLastSaleForItem,
  formatSaleTime,
} from '../utils/shopSalesLog.js';
import { buildCreatureWeaponFromResource } from '../utils/generalResourcesStore.js';
import {
  ITEM_FILTER_BUCKETS,
  ItemRpgIcon,
  getItemRarityStyle,
  normalizeItemRarity,
  resolveItemBucket,
  resolveItemIconEntry,
} from '../utils/itemIcons.jsx';
import { priceStringToGold, formatItemPrice } from '../utils/merchantInventory.js';

/**
 * BG3-style visual Merchant Shop modal.
 * Works seamlessly in two modes:
 *  - mode="dm": DM views merchant stock, optionally projects to live players, and can sell directly to any PJ.
 *  - mode="player": Player sees DM-projected merchant stock and buys directly (deducting own coins & live stock).
 */
export default function MerchantShopModal({
  mode = 'player', // 'dm' | 'player'
  merchant = null, // { id, name, token, tokenFrame, tokenMode, haggleNote, items: [...] }
  buyer = null, // player creature (used in mode='player')
  players = [], // all PJ creatures (used in mode='dm')
  sessionActive = false,
  isProjectedLive = false,
  canEdit = true,
  onToggleProjectLive = null,
  onExecutePurchase = null, // async ({ buyer, item, qty, totalCp, priceStr, isFree }) => { ok, text }
  onClose,
}) {
  const [activeBucket, setActiveBucket] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [buyQty, setBuyQty] = useState(1);
  const [discountPct, setDiscountPct] = useState(0);
  const [customCoins, setCustomCoins] = useState(null); // { gold, silver, copper } | null (DM arbitrary price)
  const [selectedBuyerId, setSelectedBuyerId] = useState(() => players[0]?.id || '');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showSalesLog, setShowSalesLog] = useState(false);
  const [salesLog, setSalesLog] = useState(loadShopSalesLog);
  const [salesSearch, setSalesSearch] = useState('');

  const items = useMemo(
    () => (Array.isArray(merchant?.items) ? merchant.items.filter(it => it && (Number(it.quantity ?? 1) || 0) > 0) : []),
    [merchant]
  );

  // Keep selectedBuyerId valid in DM mode
  useEffect(() => {
    if (mode !== 'dm') return;
    if (!selectedBuyerId && players.length > 0) {
      setSelectedBuyerId(players[0].id);
    } else if (selectedBuyerId && !players.some(p => p.id === selectedBuyerId)) {
      setSelectedBuyerId(players[0]?.id || '');
    }
  }, [mode, players, selectedBuyerId]);

  const activeBuyer = mode === 'player'
    ? buyer
    : (players.find(p => p.id === selectedBuyerId) || players[0] || null);

  const bucketCounts = useMemo(() => {
    const counts = { all: items.length };
    for (const it of items) {
      const b = resolveItemBucket(it);
      counts[b] = (counts[b] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(it => {
      if (activeBucket !== 'all' && resolveItemBucket(it) !== activeBucket) return false;
      if (!q) return true;
      const hay = `${it.name || it.title || ''} ${it.description || it.content || ''} ${it.itemCategory || it.category || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, activeBucket, search]);

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return filteredItems[0] || null;
    return items.find(it => it.id === selectedItemId) || filteredItems[0] || null;
  }, [items, filteredItems, selectedItemId]);

  // Clamp buyQty when selected item or stock changes
  const maxStock = Math.max(1, Number(selectedItem?.quantity ?? 1) || 1);
  useEffect(() => {
    setBuyQty(prev => Math.min(Math.max(1, prev), maxStock));
    setCustomCoins(null);
  }, [selectedItem?.id, maxStock]);

  const filteredSales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    if (!q) return salesLog;
    return salesLog.filter(s =>
      (s.itemName || '').toLowerCase().includes(q) ||
      (s.buyerName || '').toLowerCase().includes(q) ||
      (s.merchantName || '').toLowerCase().includes(q)
    );
  }, [salesLog, salesSearch]);

  if (!merchant) return null;

  const selectedItemName = selectedItem ? (selectedItem.name || selectedItem.title || 'Objeto') : '';
  const lastSaleForSelected = mode === 'dm' && selectedItemName
    ? getLastSaleForItem(salesLog, selectedItemName)
    : null;

  const unitPriceStr = selectedItem ? (formatItemPrice(selectedItem) || '1 po') : '0 po';
  const unitCp = parseCopperPrice(unitPriceStr);
  const effectiveQty = Math.max(1, Number(buyQty) || 1);
  const rawTotalCp = unitCp * effectiveQty;
  const recommendedTotalCp = discountPct > 0
    ? Math.max(1, Math.round(rawTotalCp * (1 - discountPct / 100)))
    : rawTotalCp;
  const recCoins = cpToCoins(recommendedTotalCp);
  const customTotalCp = customCoins
    ? Math.max(0, parseInt(customCoins.gold, 10) || 0) * 100 +
      Math.max(0, parseInt(customCoins.silver, 10) || 0) * 10 +
      Math.max(0, parseInt(customCoins.copper, 10) || 0)
    : null;
  const isCustomPrice = mode === 'dm' && customTotalCp !== null && customTotalCp !== recommendedTotalCp;
  const finalTotalCp = mode === 'dm' && customTotalCp !== null ? customTotalCp : recommendedTotalCp;
  const finalPriceStr = finalTotalCp > 0 ? formatCopperReadable(finalTotalCp) : 'Gratis';

  const buyerTotalCp = activeBuyer
    ? (Math.max(0, Number(activeBuyer.gold) || 0) * 100 +
       Math.max(0, Number(activeBuyer.electrum) || 0) * 50 +
       Math.max(0, Number(activeBuyer.silver) || 0) * 10 +
       Math.max(0, Number(activeBuyer.copper) || 0))
    : 0;
  const remainingCp = Math.max(0, buyerTotalCp - finalTotalCp);

  const canAfford = Boolean(
    activeBuyer && (finalTotalCp <= 0 || deductFromPurse(activeBuyer, 'copper', finalTotalCp))
  );

  const handleBuy = async (isFree = false) => {
    if (!selectedItem || !activeBuyer || busy) return;
    if (mode === 'player' && !canEdit) {
      setFeedback({ ok: false, text: 'Tu ficha está en modo solo lectura. Pide al DM permiso de edición.' });
      return;
    }
    const costCp = isFree ? 0 : finalTotalCp;
    if (costCp > 0 && !deductFromPurse(activeBuyer, 'copper', costCp)) {
      setFeedback({
        ok: false,
        text: `${activeBuyer.name} no tiene suficientes monedas (${formatCoinsSummary(activeBuyer)}).`,
      });
      return;
    }

    const qtyToBuy = Math.min(effectiveQty, maxStock);
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onExecutePurchase?.({
        buyer: activeBuyer,
        item: selectedItem,
        qty: qtyToBuy,
        totalCp: costCp,
        priceStr: isFree ? 'Gratis' : finalPriceStr,
        isFree,
      });
      if (res?.ok) {
        if (mode === 'dm') {
          setSalesLog(
            recordShopSale({
              itemName: selectedItemName,
              qty: qtyToBuy,
              unitCp: Math.round(costCp / qtyToBuy),
              totalCp: costCp,
              buyerName: activeBuyer.name || 'PJ',
              merchantName: merchant.name || 'Mercader',
              category: selectedItem.itemCategory || selectedItem.category || '',
              isFree: isFree || costCp === 0,
              isCustomPrice: !isFree && isCustomPrice,
              source: 'merchant',
            })
          );
        }
        setFeedback({ ok: true, text: res.text || 'Compra realizada.' });
        setBuyQty(1);
        setCustomCoins(null);
      } else {
        setFeedback({ ok: false, text: res?.text || 'No se pudo completar la compra.' });
      }
    } catch (e) {
      console.error('[MerchantShopModal] purchase error', e);
      setFeedback({ ok: false, text: 'Error al procesar la compra.' });
    } finally {
      setBusy(false);
    }
  };

  const minSlots = 12;
  const emptyFillers = Math.max(0, minSlots - filteredItems.length);
  const selRarity = selectedItem ? getItemRarityStyle(selectedItem) : null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-[#18110c] border-2 border-[#c9a227]/70 shadow-2xl flex flex-col overflow-hidden text-[#f3ead8]"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Merchant Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#26190f] via-[#1f150d] to-[#26190f] border-b border-[#8b6914]/45 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            {merchant.token ? (
              <TokenAvatar
                token={merchant.token}
                tokenFrame={merchant.tokenFrame || 'auto'}
                tokenMode={merchant.tokenMode || 'circle'}
                creatureType="neutral"
                name={merchant.name}
                size="sm"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#3d2512] border-2 border-[#c9a227]/70 flex items-center justify-center text-[#f5d07a] font-cinzel font-bold text-sm flex-shrink-0">
                <i className="ph-bold ph-storefront text-lg"></i>
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-cinzel font-bold text-base sm:text-lg text-[#f5d07a] truncate">
                  {merchant.name || 'Mercader'}
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#2a1d0c] border border-[#c9a227]/45 text-[#fde68a]">
                  {items.length} en stock
                </span>
                {mode === 'dm' && isProjectedLive && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1a5c2a]/80 border border-[#4ade80]/60 text-[#dcfce7] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse"></span>
                    En vivo para PJs
                  </span>
                )}
              </div>
              {merchant.haggleNote && (
                <p className="text-[11px] italic text-[#c9a96e] truncate max-w-md">
                  “{merchant.haggleNote}”
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* DM: Toggle Recent Sales History */}
            {mode === 'dm' && (
              <button
                type="button"
                onClick={() => setShowSalesLog(v => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                  showSalesLog
                    ? 'bg-[#c9a227] text-[#1a0e05] border-[#f5d07a]'
                    : 'bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] border-[#8b6914]/45'
                }`}
                title="Ver qué objetos vendiste recientemente y a qué precio"
              >
                <i className="ph-bold ph-clock-counter-clockwise text-sm"></i>
                <span>Ventas</span>
                {salesLog.length > 0 && (
                  <span className={`text-[10px] px-1.5 rounded-full ${
                    showSalesLog ? 'bg-[#1a0e05]/20 text-[#1a0e05]' : 'bg-[#8b6914]/30 text-[#f5d07a]'
                  }`}>
                    {salesLog.length}
                  </span>
                )}
              </button>
            )}

            {/* DM: Project / Hide from online players */}
            {mode === 'dm' && sessionActive && typeof onToggleProjectLive === 'function' && (
              <button
                type="button"
                onClick={onToggleProjectLive}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                  isProjectedLive
                    ? 'bg-[#7a1c1c]/80 hover:bg-[#992424] text-[#fecaca] border-[#ef4444]/50'
                    : 'bg-[#1a5c2a] hover:bg-[#237a38] text-white border-[#4ade80]/45'
                }`}
              >
                <i className={`ph-bold ${isProjectedLive ? 'ph-broadcast' : 'ph-storefront'} text-sm`}></i>
                <span>{isProjectedLive ? 'Cerrar tienda a PJs' : 'Abrir tienda a PJs'}</span>
              </button>
            )}

            {/* Player purse summary */}
            {activeBuyer && (
              <div className="px-2.5 py-1 rounded-lg bg-[#120c08] border border-[#c9a227]/40 flex items-center gap-1.5 text-xs">
                <i className="ph-fill ph-coins text-[#f5d07a]"></i>
                <span className="text-[#c9a96e] hidden sm:inline">{activeBuyer.name}:</span>
                <span className="font-bold text-[#fde68a]">{formatCoinsSummary(activeBuyer)}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/40 text-[#e8d4a8] flex items-center justify-center transition-colors"
              title="Cerrar tienda"
            >
              <i className="ph-bold ph-x text-sm"></i>
            </button>
          </div>
        </div>

        {/* Body: Left BG3 Slot Grid + Right Inspector/Checkout */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Left: Merchant Inventory Grid OR Recent Sales Log (DM) */}
          <div className="md:col-span-7 p-3 sm:p-4 flex flex-col gap-2.5 overflow-y-auto custom-scrollbar border-b md:border-b-0 md:border-r border-[#8b6914]/35">
            {mode === 'dm' && showSalesLog ? (
              <div className="flex flex-col gap-2.5 h-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-cinzel font-bold text-sm text-[#f5d07a] flex items-center gap-1.5">
                    <i className="ph-bold ph-clock-counter-clockwise"></i>
                    Ventas recientes ({salesLog.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {salesLog.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('¿Vaciar todo el historial de ventas recientes?')) {
                            setSalesLog(clearShopSalesLog());
                          }
                        }}
                        className="px-2 py-1 rounded-md bg-[#3a1515] hover:bg-[#521e1e] text-[#fecaca] text-[10px] font-bold border border-[#ef4444]/35"
                      >
                        Limpiar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowSalesLog(false)}
                      className="px-2 py-1 rounded-md bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] text-[10px] font-bold border border-[#8b6914]/40"
                    >
                      Volver al stock
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#c9a227]"></i>
                  <input
                    type="text"
                    value={salesSearch}
                    onChange={e => setSalesSearch(e.target.value)}
                    placeholder="Buscar objeto, jugador o mercader..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#120c08] border border-[#8b6914]/40 text-xs text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none focus:border-[#f5d07a]"
                  />
                </div>

                <div className="flex-1 overflow-y-auto custom-scrollbar rounded-xl bg-[#100b07] border border-[#8b6914]/35 divide-y divide-[#8b6914]/20">
                  {filteredSales.length === 0 ? (
                    <div className="text-center py-10 px-4 text-xs text-[#8a6d50] space-y-1">
                      <i className="ph-duotone ph-receipt text-3xl text-[#8b6914]/50 block mx-auto"></i>
                      <p>Sin ventas registradas todavía.</p>
                    </div>
                  ) : (
                    filteredSales.map(s => (
                      <div key={s.id} className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#1e150e]/70 transition-colors">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-[#f5e6c8] truncate">{s.itemName}</span>
                            {s.qty > 1 && (
                              <span className="text-[10px] font-bold px-1.5 rounded bg-[#2a1d13] text-[#f5d07a]">×{s.qty}</span>
                            )}
                            {s.isCustomPrice && !s.isFree && (
                              <span className="text-[9px] font-bold px-1.5 rounded-full bg-[#0c4a6e]/60 text-[#bae6fd] border border-[#38bdf8]/40">
                                Precio libre
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#b89b72] flex items-center gap-1.5 flex-wrap mt-0.5">
                            {s.buyerName && <span className="font-semibold text-[#e8d4a8]">{s.buyerName}</span>}
                            {s.merchantName && <span>· {s.merchantName}</span>}
                            {s.ts && <span className="text-[#8a6d50]">· {formatSaleTime(s.ts)}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div className="text-right">
                            <div className={`text-xs font-extrabold ${s.isFree ? 'text-[#4ade80]' : 'text-[#fde68a]'}`}>
                              {s.isFree ? 'Gratis' : formatCopperReadable(s.totalCp)}
                            </div>
                            {!s.isFree && s.qty > 1 && (
                              <div className="text-[9.5px] text-[#b89b72]">
                                {formatCopperReadable(s.unitCp)} /u
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSalesLog(removeShopSale(s.id))}
                            title="Eliminar registro"
                            className="p-1 text-[#8a6d50] hover:text-[#fca5a5] transition-colors"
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
            {/* Filters + Search */}
            <div className="flex items-center gap-1 flex-wrap">
              {ITEM_FILTER_BUCKETS.map(b => {
                const count = bucketCounts[b.id] || 0;
                if (b.id !== 'all' && count === 0) return null;
                const active = activeBucket === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBucket(b.id)}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-bold border transition-all flex items-center gap-1 ${
                      active
                        ? 'bg-[#c9a227]/20 text-[#f5d07a] border-[#c9a227]/75'
                        : 'bg-[#221710] hover:bg-[#2d1f15] text-[#c9a96e] border-[#8b6914]/30'
                    }`}
                  >
                    <span>{b.label}</span>
                    <span className="text-[9.5px] opacity-75">{count}</span>
                  </button>
                );
              })}

              <div className="relative ml-auto min-w-[120px] flex-1 max-w-[180px]">
                <i className="ph-bold ph-magnifying-glass absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[#c9a227]"></i>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar mercancía..."
                  className="w-full pl-7 pr-2 py-1 rounded-md bg-[#120c08] border border-[#8b6914]/40 text-xs text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none focus:border-[#f5d07a]"
                />
              </div>
            </div>

            {/* BG3 Slot Grid */}
            <div className="rounded-xl p-2.5 bg-[#100b07] border border-[#8b6914]/40 grid grid-cols-3 sm:grid-cols-4 gap-2">
              {filteredItems.map(item => {
                const rarity = getItemRarityStyle(item);
                const isSelected = selectedItem?.id === item.id;
                const qty = Math.max(1, Number(item.quantity ?? 1) || 1);
                const pLabel = formatItemPrice(item) || '1 po';
                const name = item.name || item.title || 'Objeto';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedItemId(item.id);
                      setBuyQty(1);
                      setFeedback(null);
                    }}
                    className={`group relative aspect-square rounded-xl flex flex-col items-center justify-center p-1.5 transition-all select-none overflow-hidden ${
                      isSelected
                        ? 'ring-2 ring-[#f5d07a] scale-[1.03] z-10'
                        : 'hover:scale-[1.03] hover:brightness-110'
                    }`}
                    style={{
                      background: rarity.bg,
                      border: `1.5px solid ${isSelected ? '#f5d07a' : rarity.border}`,
                      boxShadow: isSelected ? '0 0 16px rgba(245,208,122,0.45)' : rarity.glow,
                    }}
                  >
                    <ItemRpgIcon
                      item={item}
                      size={item.cardImage || item.imageUrl ? 56 : 34}
                      showRarityTint={rarity.key !== 'common'}
                      className={item.cardImage || item.imageUrl ? 'w-full h-full rounded-lg' : 'transition-transform group-hover:scale-110'}
                    />

                    {/* Price badge top-left */}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 border border-[#d4af37]/55 text-[9px] font-bold text-[#fde68a] leading-none">
                      {pLabel}
                    </span>

                    {/* Quantity badge top-right */}
                    {qty > 1 && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 border border-[#8b6914]/55 text-[9px] font-extrabold text-[#f3ead8] leading-none">
                        ×{qty}
                      </span>
                    )}

                    {/* Bottom name strip */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-1.5 pt-3 pb-1 pointer-events-none">
                      <div className="text-[9.5px] leading-tight font-semibold text-[#f3ead8] truncate text-center">
                        {name}
                      </div>
                    </div>
                  </button>
                );
              })}

              {Array.from({ length: emptyFillers }).map((_, idx) => (
                <div
                  key={`slot-empty-${idx}`}
                  className="aspect-square rounded-xl border border-[#8b6914]/15 bg-[#0a0705]/70 flex items-center justify-center pointer-events-none"
                >
                  {filteredItems.length === 0 && idx === 0 && (
                    <span className="text-[10px] text-[#8b6914]/60 text-center px-2">
                      Sin mercancía
                    </span>
                  )}
                </div>
              ))}
            </div>
            </>
            )}
          </div>

          {/* Right: Selected Item Detail & Direct Purchase */}
          <div className="md:col-span-5 p-4 flex flex-col gap-3 bg-[#140e0a] overflow-y-auto custom-scrollbar">
            {/* DM Buyer selector */}
            {mode === 'dm' && players.length > 0 && (
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#8b6914]/25">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#c9a96e]">
                  Comprador:
                </span>
                <select
                  value={selectedBuyerId}
                  onChange={e => { setSelectedBuyerId(e.target.value); setFeedback(null); }}
                  className="flex-1 max-w-[200px] bg-[#1e150e] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs font-bold text-[#f3ead8] focus:outline-none focus:border-[#f5d07a]"
                >
                  {players.map(p => (
                    <option key={p.id} value={p.id} className="bg-[#18110c]">
                      {p.name} ({formatCoinsSummary(p)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedItem ? (
              <>
                {/* Item Header Card */}
                <div className="flex items-start gap-3">
                  <div
                    className="w-16 h-16 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden"
                    style={{
                      background: selRarity.bg,
                      border: `2px solid ${selRarity.border}`,
                      boxShadow: selRarity.glow,
                    }}
                  >
                    <ItemRpgIcon
                      item={selectedItem}
                      size={selectedItem.cardImage || selectedItem.imageUrl ? 64 : 38}
                      showRarityTint={normalizeItemRarity(selectedItem.rarity) !== 'common'}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-cinzel font-bold text-base text-[#f5e6c8] leading-snug">
                      {selectedItem.name || selectedItem.title}
                    </h3>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-bold border"
                        style={{
                          background: selRarity.badgeBg,
                          borderColor: selRarity.border,
                          color: selRarity.text,
                        }}
                      >
                        {selRarity.label}
                      </span>
                      <span className="text-[10px] text-[#b89b72]">
                        {selectedItem.itemCategory || selectedItem.category || resolveItemIconEntry(selectedItem).label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div className="rounded-xl bg-[#0e0a07] border border-[#8b6914]/25 p-2.5 text-xs text-[#d6c7b2] leading-relaxed max-h-36 overflow-y-auto custom-scrollbar whitespace-pre-wrap">
                  {selectedItem.description || selectedItem.content || (
                    <span className="italic text-[#8a6d50]">Sin descripción adicional.</span>
                  )}
                </div>

                {/* Stock, Qty & Price summary */}
                <div className="rounded-xl bg-[#1e150e] border border-[#8b6914]/35 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#c9a96e]">Precio unitario</span>
                    <span className="font-bold text-[#fde68a]">{unitPriceStr}</span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#c9a96e]">Cantidad (disp. {maxStock})</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => { setBuyQty(q => Math.max(1, q - 1)); setCustomCoins(null); }}
                        disabled={buyQty <= 1}
                        className="w-6 h-6 rounded bg-[#2a1d13] hover:bg-[#3d2a1b] disabled:opacity-40 border border-[#8b6914]/40 font-bold text-sm flex items-center justify-center"
                      >
                        −
                      </button>
                      <span className="min-w-[1.75rem] text-center font-bold text-[#f5d07a]">
                        {buyQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setBuyQty(q => Math.min(maxStock, q + 1)); setCustomCoins(null); }}
                        disabled={buyQty >= maxStock}
                        className="w-6 h-6 rounded bg-[#2a1d13] hover:bg-[#3d2a1b] disabled:opacity-40 border border-[#8b6914]/40 font-bold text-sm flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* DM: Last sale consistency reminder */}
                  {lastSaleForSelected && (
                    <div className="rounded-lg bg-[#0c4a6e]/35 border border-[#38bdf8]/35 px-2 py-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-[#bae6fd] leading-tight">
                        Última venta: <strong>{formatCopperReadable(lastSaleForSelected.unitCp)}/u</strong>
                        {lastSaleForSelected.buyerName ? ` (${lastSaleForSelected.buyerName})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomCoins(cpToCoins(lastSaleForSelected.unitCp * effectiveQty))}
                        className="px-2 py-0.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white text-[9.5px] font-bold flex-shrink-0"
                      >
                        Usar
                      </button>
                    </div>
                  )}

                  {/* DM quick haggle discount buttons */}
                  {mode === 'dm' && (
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#8b6914]/20">
                      <span className="text-[10px] text-[#c9a96e] font-bold">Descuento:</span>
                      <div className="flex items-center gap-1">
                        {[0, 10, 20, 30].map(pct => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => { setDiscountPct(pct); setCustomCoins(null); }}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                              discountPct === pct && !isCustomPrice
                                ? 'bg-[#1a5c2a] text-white border-[#4ade80]/60'
                                : 'bg-[#120c08] text-[#c9a96e] border-[#8b6914]/30 hover:text-white'
                            }`}
                          >
                            {pct === 0 ? '0%' : `-${pct}%`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* DM arbitrary / custom total price override */}
                  {mode === 'dm' && (
                    <div className="pt-1.5 border-t border-[#8b6914]/20 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-[#c9a96e] font-bold">
                          Precio a cobrar {isCustomPrice && <span className="text-[#38bdf8]">(libre)</span>}
                        </span>
                        {isCustomPrice && (
                          <button
                            type="button"
                            onClick={() => setCustomCoins(null)}
                            className="text-[9.5px] font-bold text-[#38bdf8] hover:underline"
                          >
                            Restaurar ({formatCopperReadable(recommendedTotalCp)})
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { key: 'gold',   label: 'po', cls: 'text-[#f5d07a]' },
                          { key: 'silver', label: 'pp', cls: 'text-[#cbd5e1]' },
                          { key: 'copper', label: 'pc', cls: 'text-[#fdba74]' },
                        ].map(f => {
                          const shown = customCoins ? customCoins[f.key] : recCoins[f.key];
                          return (
                            <div
                              key={f.key}
                              className={`flex items-center bg-[#120c08] border rounded-lg px-2 py-1 ${
                                isCustomPrice ? 'border-[#38bdf8]/65' : 'border-[#8b6914]/35'
                              }`}
                            >
                              <input
                                type="number"
                                min="0"
                                value={shown ?? 0}
                                onChange={e => {
                                  const val = e.target.value;
                                  setCustomCoins(prev => ({
                                    ...(prev || recCoins),
                                    [f.key]: val === '' ? '' : Math.max(0, parseInt(val, 10) || 0),
                                  }));
                                }}
                                className="w-full bg-transparent text-xs text-right font-bold text-[#f3ead8] focus:outline-none"
                              />
                              <span className={`text-[10px] font-bold ml-1 ${f.cls}`}>{f.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-[#8b6914]/30">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#f3ead8] block">Total</span>
                      {activeBuyer && canAfford && (
                        <span className="text-[10px] text-[#86efac]">
                          Quedará: {formatCpSummary(remainingCp)}
                        </span>
                      )}
                    </div>
                    <span className={`text-base font-extrabold ${canAfford ? 'text-[#f5d07a]' : 'text-[#fca5a5]'}`}>
                      {finalPriceStr}
                    </span>
                  </div>
                </div>

                {/* Feedback banner */}
                {feedback && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-semibold border ${
                      feedback.ok
                        ? 'bg-[#14331d] border-[#4ade80]/50 text-[#bbf7d0]'
                        : 'bg-[#3a1515] border-[#ef4444]/50 text-[#fecaca]'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                {/* Purchase CTA */}
                <div className="flex flex-col gap-1.5 mt-auto">
                  <button
                    type="button"
                    disabled={busy || !activeBuyer || !canAfford || (mode === 'player' && !canEdit)}
                    onClick={() => handleBuy(false)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#1a5c2a] to-[#237a38] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-sm shadow-lg border border-[#4ade80]/40 flex items-center justify-center gap-2 transition-all"
                  >
                    <i className="ph-bold ph-shopping-cart text-base"></i>
                    <span>
                      {busy
                        ? 'Procesando...'
                        : mode === 'dm'
                          ? `Vender a ${activeBuyer?.name || 'PJ'} (${finalPriceStr})`
                          : `Comprar (${finalPriceStr})`}
                    </span>
                  </button>

                  {!canAfford && activeBuyer && (
                    <div className="text-[10.5px] text-center text-[#fca5a5]">
                      Monedas insuficientes ({formatCoinsSummary(activeBuyer)})
                    </div>
                  )}

                  {mode === 'dm' && activeBuyer && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleBuy(true)}
                      className="w-full py-1.5 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] border border-[#8b6914]/40 text-xs font-bold transition-colors"
                    >
                      Entregar gratis a {activeBuyer.name}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#8a6d50] gap-2 py-8">
                <i className="ph-duotone ph-storefront text-4xl text-[#8b6914]/50"></i>
                <p className="text-xs">
                  {items.length === 0
                    ? 'Este mercader no tiene más objetos a la venta.'
                    : 'Selecciona un objeto de la grilla para ver sus detalles y comprarlo.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Helper to build the updated buyer creature fields (coins + items + auto-equipped weapon)
 * when purchasing from MerchantShopModal.
 */
export function buildBuyerPurchasePatch(buyer, item, qty, totalCp) {
  const nextPurse = totalCp > 0 ? deductFromPurse(buyer, 'copper', totalCp) : {};
  if (totalCp > 0 && !nextPurse) return null;

  const itemName = item.name || item.title || 'Objeto';
  const existingItems = Array.isArray(buyer.items) ? buyer.items : [];
  const existingMatch = existingItems.find(
    it => (it.name || '').toLowerCase() === itemName.toLowerCase() && (it.rarity || '') === (item.rarity || '')
  );
  const newItemId = existingMatch ? existingMatch.id : generateId();

  const preservedMeta = {
    ...(item.isWeapon ? {
      isWeapon: true,
      weaponDmg: item.weaponDmg || '',
      weaponExtraDmg: item.weaponExtraDmg || '',
      weaponCategory: item.weaponCategory || 'melee',
      weaponProficiency: item.weaponProficiency || 'martial',
      weaponHitStat: item.weaponHitStat || '',
      weaponMastery: item.weaponMastery || null,
      weaponRange: item.weaponRange || '',
      weaponMagicBonus: Number(item.weaponMagicBonus) || 0,
    } : {}),
    ...(item.isContainer ? {
      isContainer: true,
      containerMaxSlots: item.containerMaxSlots ?? '',
      containerMaxWeight: item.containerMaxWeight ?? '',
    } : {}),
  };

  const nextItems = existingMatch
    ? existingItems.map(it =>
        it.id === existingMatch.id
          ? { ...it, quantity: (Number(it.quantity) || 1) + qty }
          : it
      )
    : [
        ...existingItems,
        {
          id: newItemId,
          name: itemName,
          quantity: qty,
          value: priceStringToGold(item.price || item.value),
          weight: Number(item.weight) || 0,
          description: item.description || item.content || '',
          category: item.itemCategory || item.category || '',
          itemCategory: item.itemCategory || item.category || '',
          rarity: item.rarity || '',
          icon: item.icon || '',
          ...preservedMeta,
        },
      ];

  const patch = {
    ...nextPurse,
    items: nextItems,
  };

  const weaponEntry = buildCreatureWeaponFromResource(item);
  let equippedWeapon = false;
  if (weaponEntry) {
    const existingWeapons = Array.isArray(buyer.weapons) ? buyer.weapons : [];
    if (!existingWeapons.some(w => (w.name || '').toLowerCase() === (weaponEntry.name || '').toLowerCase())) {
      patch.weapons = [...existingWeapons, { ...weaponEntry, id: generateId(), sourceItemId: newItemId }];
      equippedWeapon = true;
    }
  }

  return { patch, equippedWeapon };
}

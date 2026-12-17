import { useState, useMemo } from 'react';
import {
  ITEM_ICON_CATALOG,
  ITEM_FILTER_BUCKETS,
  ITEM_RARITY_STYLES,
  ItemRpgIcon,
  getItemRarityStyle,
  normalizeItemRarity,
  resolveItemBucket,
  resolveItemIconEntry,
} from '../utils/itemIcons.jsx';

const RARITY_OPTIONS = [
  { value: '', label: 'Común' },
  { value: 'Poco común', label: 'Poco común' },
  { value: 'Raro', label: 'Raro' },
  { value: 'Muy raro', label: 'Muy raro' },
  { value: 'Legendario', label: 'Legendario' },
  { value: 'Artefacto', label: 'Artefacto' },
];

/**
 * BG3-style visual container / inventory slot grid.
 * Reusable across DM sheets, Player sheets, Merchant shops, and VTT containers.
 */
export default function ItemSlotGrid({
  items = [],
  narrow = false,
  isPlayerView = false,
  readOnly = false,
  showPrice = false,
  canToggleForSale = false,
  emptyLabel = 'Contenedor vacío',
  isConsumable,
  isQuickCombatItem,
  hasRichCardData,
  isWeaponEquipped,
  onToggleEquipWeapon,
  onUpdateItem,
  onRemoveItem,
  onOpenCard,
  onSlotAction,
  slotActionLabel,
}) {
  const [activeBucket, setActiveBucket] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [discardConfirmId, setDiscardConfirmId] = useState(null);

  const canEdit = !isPlayerView && !readOnly && typeof onUpdateItem === 'function';

  // Count per bucket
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
    return items.filter((it) => {
      if (activeBucket !== 'all' && resolveItemBucket(it) !== activeBucket) return false;
      if (!q) return true;
      const hay = `${it.name || it.title || ''} ${it.description || it.content || ''} ${it.itemCategory || it.category || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, activeBucket, search]);

  const selectedItem = useMemo(() => {
    if (!selectedId) return null;
    return items.find((it) => it.id === selectedId) || null;
  }, [items, selectedId]);

  const colsCount = narrow ? 4 : 6;
  const minSlots = colsCount;
  const emptyFillerCount = Math.max(0, minSlots - filteredItems.length);

  const isEquipableWeapon = (it) => {
    if (!it) return false;
    if (it.isWeapon || (it.weaponDmg && String(it.weaponDmg).trim())) return true;
    const entry = resolveItemIconEntry(it);
    if (entry?.id === 'quiver') return false;
    return resolveItemBucket(it) === 'weapon';
  };

  const formatPriceBadge = (it) => {
    if (it.price && String(it.price).trim()) return String(it.price).trim();
    const val = Number(it.value);
    if (val > 0) return `${val} po`;
    return '';
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Category filter bar */}
      <div className="flex items-center gap-1 flex-wrap">
        {ITEM_FILTER_BUCKETS.map((b) => {
          const count = bucketCounts[b.id] || 0;
          if (b.id !== 'all' && count === 0) return null;
          const active = activeBucket === b.id;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setActiveBucket(b.id)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all flex items-center gap-1 ${
                active
                  ? 'bg-[#2c1a0e] text-[#f5d07a] border-[#c9a227]/70 shadow-sm'
                  : 'bg-[#e8d4a8]/55 hover:bg-[#e8d4a8] text-[#5a3d1e] border-[#8b6914]/30'
              }`}
            >
              <span>{b.label}</span>
              <span className={`text-[9px] ${active ? 'text-[#c9a227]' : 'text-[#8b6914]/80'}`}>
                {count}
              </span>
            </button>
          );
        })}

        {items.length >= 6 && (
          <div className="relative ml-auto min-w-[110px] flex-1 max-w-[170px]">
            <i className="ph-bold ph-magnifying-glass absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[#8b6914]"></i>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar objeto..."
              className="w-full pl-6 pr-2 py-0.5 rounded-md bg-[#faf4e8] border border-[#8b6914]/35 text-[10px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#c9a227]"
            />
          </div>
        )}
      </div>

      {/* BG3 Slot Grid */}
      <div
        className={`rounded-xl p-2 bg-[#16100b] border border-[#8b6914]/45 shadow-inner grid gap-1.5 ${
          narrow ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-5 md:grid-cols-6'
        }`}
      >
        {filteredItems.map((item) => {
          const rarity = getItemRarityStyle(item);
          const isSelected = selectedItem?.id === item.id;
          const qty = Number(item.quantity ?? item.qty ?? 1) || 1;
          const priceLabel = showPrice ? formatPriceBadge(item) : '';
          const inCombat = typeof isQuickCombatItem === 'function' && isQuickCombatItem(item);
          const equipped = typeof isWeaponEquipped === 'function' && isWeaponEquipped(item);
          const name = item.name || item.title || 'Sin nombre';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedId(isSelected ? null : item.id);
                setIconPickerOpen(false);
                setDiscardConfirmId(null);
              }}
              title={`${name}${qty > 1 ? ` (×${qty})` : ''}${rarity.key !== 'common' ? ` · ${rarity.label}` : ''}`}
              className={`group relative aspect-square rounded-lg flex flex-col items-center justify-center p-1 transition-all select-none overflow-hidden ${
                isSelected
                  ? 'ring-2 ring-[#f5d07a] scale-[1.03] z-10'
                  : 'hover:scale-[1.04] hover:brightness-110'
              }`}
              style={{
                background: rarity.bg,
                border: `1.5px solid ${isSelected ? '#f5d07a' : rarity.border}`,
                boxShadow: isSelected ? '0 0 14px rgba(245,208,122,0.45)' : rarity.glow,
              }}
            >
              {/* Icon or custom art */}
              <ItemRpgIcon
                item={item}
                size={item.cardImage || item.imageUrl ? 44 : 28}
                showRarityTint={rarity.key !== 'common'}
                className={item.cardImage || item.imageUrl ? 'w-full h-full rounded-md' : 'transition-transform group-hover:scale-110'}
              />

              {/* Bottom subtle name strip */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-1 pt-2 pb-0.5 pointer-events-none">
                <div className="text-[8.5px] leading-tight font-semibold text-[#f3ead8] truncate text-center">
                  {name}
                </div>
              </div>

              {/* Quantity badge (top-right or bottom-right above name) */}
              {qty > 1 && (
                <span className="absolute top-1 right-1 px-1 py-px rounded bg-black/80 border border-[#c9a227]/50 text-[9px] font-extrabold text-[#f5d07a] leading-none shadow">
                  ×{qty}
                </span>
              )}

              {/* Combat quick-access indicator */}
              {inCombat && qty <= 1 && (
                <span
                  className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-[#7a3c10]/90 border border-[#f5d07a]/50 flex items-center justify-center text-[8px] text-[#fde68a]"
                  title="Visible en Combate"
                >
                  <i className="ph-bold ph-crosshair"></i>
                </span>
              )}

              {/* Equipped weapon indicator */}
              {equipped && (
                <span
                  className="absolute top-1 left-1 px-1 py-px rounded bg-[#1a5c2a]/95 border border-[#4ade80]/70 text-[8px] font-extrabold text-[#dcfce7] leading-none flex items-center gap-0.5 shadow"
                  title="Equipada en Combate"
                >
                  <i className="ph-bold ph-sword text-[8.5px]"></i>
                </span>
              )}

              {/* Price badge (for shops / containers) */}
              {priceLabel && !equipped && (
                <span className="absolute top-1 left-1 px-1 py-px rounded bg-[#2a1b08]/90 border border-[#d4af37]/50 text-[8px] font-bold text-[#fde68a] leading-none">
                  {priceLabel}
                </span>
              )}

              {/* For sale badge */}
              {item.forSale && !priceLabel && (
                <span
                  className="absolute top-1 left-1 w-3.5 h-3.5 rounded-full bg-[#1a5c2a]/90 border border-[#86efac]/50 flex items-center justify-center text-[8px] text-[#dcfce7]"
                  title="En venta"
                >
                  <i className="ph-bold ph-coins"></i>
                </span>
              )}
            </button>
          );
        })}

        {/* Subtle empty RPG container slots */}
        {Array.from({ length: emptyFillerCount }).map((_, idx) => (
          <div
            key={`empty-${idx}`}
            className="aspect-square rounded-lg border border-[#8b6914]/15 bg-[#0e0a07]/70 flex items-center justify-center pointer-events-none"
          >
            {filteredItems.length === 0 && idx === 0 && (
              <span className="text-[8px] text-[#8b6914]/45 text-center px-1 leading-tight">
                {emptyLabel}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Selected item inspector / quick editor */}
      {selectedItem && (
        <div
          className="rounded-xl p-2.5 bg-[#1d140e] text-[#f3ead8] border shadow-lg flex flex-col gap-2"
          style={{ borderColor: getItemRarityStyle(selectedItem).border }}
        >
          <div className="flex items-start gap-2.5">
            {/* Large icon preview (clickable in DM mode to pick custom icon) */}
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => canEdit && setIconPickerOpen((v) => !v)}
              title={canEdit ? 'Cambiar icono del objeto' : resolveItemIconEntry(selectedItem).label}
              className={`relative w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden transition-transform ${
                canEdit ? 'cursor-pointer hover:scale-105' : 'cursor-default'
              }`}
              style={{
                background: getItemRarityStyle(selectedItem).bg,
                border: `1.5px solid ${getItemRarityStyle(selectedItem).border}`,
              }}
            >
              <ItemRpgIcon
                item={selectedItem}
                size={selectedItem.cardImage || selectedItem.imageUrl ? 48 : 30}
                showRarityTint={normalizeItemRarity(selectedItem.rarity) !== 'common'}
              />
              {canEdit && (
                <span className="absolute bottom-0 right-0 px-1 bg-black/75 text-[7px] text-[#f5d07a] rounded-tl font-bold">
                  <i className="ph-bold ph-pencil-simple"></i>
                </span>
              )}
            </button>

            {/* Title + rarity + quick actions */}
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="flex items-center gap-1.5">
                {canEdit ? (
                  <input
                    value={selectedItem.name || ''}
                    onChange={(e) => onUpdateItem(selectedItem.id, 'name', e.target.value)}
                    placeholder="Nombre del objeto..."
                    className="flex-1 min-w-0 bg-[#120c08] border border-[#8b6914]/45 focus:border-[#f5d07a] rounded px-2 py-0.5 text-xs font-bold text-[#f3ead8] focus:outline-none"
                  />
                ) : (
                  <div className="flex-1 min-w-0 text-xs font-bold text-[#f5e6c8] truncate">
                    {selectedItem.name || selectedItem.title || 'Sin nombre'}
                  </div>
                )}

                {typeof onOpenCard === 'function' && (
                  <button
                    type="button"
                    onClick={() => onOpenCard(selectedItem)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                      typeof hasRichCardData === 'function' && hasRichCardData(selectedItem)
                        ? 'bg-[#4a1c6b]/40 text-[#e9d5ff] border-[#a855f7]/60 hover:bg-[#4a1c6b]/65'
                        : 'bg-[#2a1d13] text-[#c0a87a] border-[#8b6914]/40 hover:text-[#f5d07a]'
                    }`}
                    title={
                      typeof hasRichCardData === 'function' && hasRichCardData(selectedItem)
                        ? 'Ver carta del objeto'
                        : 'Crear carta imprimible'
                    }
                  >
                    <i className={`ph-${typeof hasRichCardData === 'function' && hasRichCardData(selectedItem) ? 'fill' : 'bold'} ph-cards text-xs`}></i>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setIconPickerOpen(false);
                  }}
                  className="text-[#a08060] hover:text-[#f3ead8] px-1 text-xs"
                  title="Cerrar detalle"
                >
                  ✕
                </button>
              </div>

              {/* Meta badges / editors */}
              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                {canEdit ? (
                  <select
                    value={selectedItem.rarity || ''}
                    onChange={(e) => onUpdateItem(selectedItem.id, 'rarity', e.target.value)}
                    className="bg-[#120c08] border border-[#8b6914]/45 rounded px-1.5 py-0.5 text-[10px] font-bold focus:outline-none focus:border-[#f5d07a]"
                    style={{ color: getItemRarityStyle(selectedItem).text }}
                  >
                    {RARITY_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.value} className="bg-[#1d140e] text-[#f3ead8]">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold border"
                    style={{
                      background: getItemRarityStyle(selectedItem).badgeBg,
                      borderColor: getItemRarityStyle(selectedItem).border,
                      color: getItemRarityStyle(selectedItem).text,
                    }}
                  >
                    {getItemRarityStyle(selectedItem).label}
                  </span>
                )}

                <span className="text-[9px] text-[#b89b72]">
                  {resolveItemIconEntry(selectedItem).label}
                </span>

                {/* Quantity */}
                <div className="flex items-center gap-1 ml-auto">
                  <span className="text-[9px] text-[#a08060] font-bold">Cant.</span>
                  {canEdit ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateItem(
                            selectedItem.id,
                            'quantity',
                            Math.max(1, (Number(selectedItem.quantity) || 1) - 1)
                          )
                        }
                        className="w-4 h-4 rounded bg-[#3a1a1a] hover:bg-[#5a2424] text-[#fca5a5] font-bold leading-none flex items-center justify-center"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={selectedItem.quantity ?? 1}
                        onChange={(e) =>
                          onUpdateItem(selectedItem.id, 'quantity', Math.max(1, parseInt(e.target.value, 10) || 1))
                        }
                        className="w-8 text-center bg-[#120c08] border border-[#8b6914]/45 rounded text-[10px] text-[#f3ead8] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateItem(selectedItem.id, 'quantity', (Number(selectedItem.quantity) || 1) + 1)
                        }
                        className="w-4 h-4 rounded bg-[#163a20] hover:bg-[#1f552e] text-[#86efac] font-bold leading-none flex items-center justify-center"
                      >
                        +
                      </button>
                    </>
                  ) : (
                    <span className="font-bold text-[#f5d07a]">×{selectedItem.quantity ?? selectedItem.qty ?? 1}</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Manual RPG icon picker (DM mode) */}
          {canEdit && iconPickerOpen && (
            <div className="rounded-lg bg-[#120c08] border border-[#c9a227]/40 p-2 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] uppercase font-bold tracking-wider text-[#f5d07a]">
                  Elegir icono RPG
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateItem(selectedItem.id, 'icon', '');
                    setIconPickerOpen(false);
                  }}
                  className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] border border-[#8b6914]/40"
                >
                  Automático
                </button>
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 max-h-36 overflow-y-auto custom-scrollbar pr-0.5">
                {ITEM_ICON_CATALOG.map((entry) => {
                  const IconComp = entry.Icon;
                  const active = selectedItem.icon === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      title={entry.label}
                      onClick={() => {
                        onUpdateItem(selectedItem.id, 'icon', entry.id);
                        setIconPickerOpen(false);
                      }}
                      className={`aspect-square rounded flex items-center justify-center border transition-all ${
                        active
                          ? 'bg-[#3d2a14] border-[#f5d07a] scale-105'
                          : 'bg-[#1d140e] border-[#8b6914]/25 hover:border-[#c9a227]/70 hover:bg-[#2a1d13]'
                      }`}
                    >
                      <IconComp size={17} style={{ color: entry.color }} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Value, weight & action buttons */}
          <div className="flex items-center gap-2 flex-wrap text-[10px] border-t border-[#8b6914]/25 pt-1.5">
            <div className="flex items-center gap-1">
              <span className="text-[#c9a227] font-bold">Valor:</span>
              {canEdit ? (
                <input
                  type="number"
                  min="0"
                  value={selectedItem.value ?? 0}
                  onChange={(e) =>
                    onUpdateItem(selectedItem.id, 'value', Math.max(0, parseInt(e.target.value, 10) || 0))
                  }
                  className="w-12 text-center bg-[#120c08] border border-[#8b6914]/45 rounded px-1 py-0.5 text-[10px] text-[#f3ead8] focus:outline-none"
                />
              ) : (
                <span className="font-bold text-[#fde68a]">
                  {selectedItem.price || `${selectedItem.value ?? 0} po`}
                </span>
              )}
              {canEdit && <span className="text-[#a08060] font-bold">po</span>}
            </div>

            {selectedItem.weight !== undefined && (
              <div className="flex items-center gap-1">
                <span className="text-[#b89b72] font-bold">Peso:</span>
                {canEdit ? (
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={selectedItem.weight ?? 0}
                    onChange={(e) =>
                      onUpdateItem(selectedItem.id, 'weight', Math.max(0, parseFloat(e.target.value) || 0))
                    }
                    className="w-12 text-center bg-[#120c08] border border-[#8b6914]/45 rounded px-1 py-0.5 text-[10px] text-[#f3ead8] focus:outline-none"
                  />
                ) : (
                  <span className="font-semibold text-[#e8d4a8]">{selectedItem.weight} lb</span>
                )}
                {canEdit && <span className="text-[#a08060] font-bold">lb</span>}
              </div>
            )}

            <div className="flex items-center gap-1.5 ml-auto flex-wrap">
              {/* Equip / Unequip weapon to Combat tab (available for DM and editable Players) */}
              {!readOnly && typeof onToggleEquipWeapon === 'function' && isEquipableWeapon(selectedItem) && (() => {
                const equippedNow = typeof isWeaponEquipped === 'function' && isWeaponEquipped(selectedItem);
                return (
                  <button
                    type="button"
                    onClick={() => onToggleEquipWeapon(selectedItem)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                      equippedNow
                        ? 'bg-[#7a1c1c]/80 hover:bg-[#992424] text-[#fecaca] border-[#ef4444]/60'
                        : 'bg-[#1a5c2a] hover:bg-[#237a38] text-white border-[#4ade80]/60'
                    }`}
                    title={equippedNow ? 'Quitar esta arma de la pestaña Combate' : 'Equipar esta arma en la pestaña Combate'}
                  >
                    <i className={`ph-bold ${equippedNow ? 'ph-x-circle' : 'ph-sword'} text-[11px]`}></i>
                    <span>{equippedNow ? 'Desequipar' : 'Equipar en Combate'}</span>
                  </button>
                );
              })()}

              {/* Optional external slot action (e.g., Buy / Loot in future phases) */}
              {typeof onSlotAction === 'function' && (
                <button
                  type="button"
                  onClick={() => onSlotAction(selectedItem)}
                  className="px-2 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#237a38] text-white font-bold text-[10px] transition-colors"
                >
                  {slotActionLabel || 'Acción'}
                </button>
              )}

              {/* Player: Use consumable */}
              {isPlayerView && typeof isConsumable === 'function' && isConsumable(selectedItem.name) && (
                <button
                  type="button"
                  onClick={() => {
                    const q = Number(selectedItem.quantity) || 1;
                    if (q <= 1) {
                      onRemoveItem?.(selectedItem.id);
                      setSelectedId(null);
                    } else {
                      onUpdateItem?.(selectedItem.id, 'quantity', q - 1);
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#992424] text-white font-bold text-[10px] transition-colors"
                >
                  Usar uno
                </button>
              )}

              {/* DM: For sale toggle (unified NPC/merchant inventory) */}
              {canEdit && canToggleForSale && (
                <button
                  type="button"
                  onClick={() => onUpdateItem(selectedItem.id, 'forSale', !selectedItem.forSale)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                    selectedItem.forSale
                      ? 'bg-[#1a5c2a]/70 text-[#dcfce7] border-[#4ade80]/60'
                      : 'bg-[#2a1d13] text-[#a08060] border-[#8b6914]/35 hover:text-[#f3ead8]'
                  }`}
                  title={selectedItem.forSale ? 'A la venta en la tienda de este PNJ (clic para pasar a personal)' : 'Poner a la venta en la tienda de este PNJ'}
                >
                  <i className="ph-bold ph-storefront text-[10px]"></i>
                  <span>{selectedItem.forSale ? 'En venta' : 'Vender'}</span>
                </button>
              )}

              {/* DM: Show in combat toggle */}
              {canEdit && typeof isQuickCombatItem === 'function' && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItem(selectedItem.id, 'showInCombat', !isQuickCombatItem(selectedItem))
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                    isQuickCombatItem(selectedItem)
                      ? 'bg-[#7a3c10]/60 text-[#fde68a] border-[#f59e0b]/60'
                      : 'bg-[#2a1d13] text-[#a08060] border-[#8b6914]/35 hover:text-[#f3ead8]'
                  }`}
                  title="Mostrar en acceso rápido de Combate"
                >
                  <i className="ph-bold ph-crosshair text-[10px]"></i>
                  <span>Combate</span>
                </button>
              )}

              {/* Remove / Discard */}
              {typeof onRemoveItem === 'function' && !readOnly && (
                isPlayerView ? (
                  discardConfirmId === selectedItem.id ? (
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-[#fca5a5] font-bold">¿Descartar?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveItem(selectedItem.id);
                          setDiscardConfirmId(null);
                          setSelectedId(null);
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#7a1c1c] text-white text-[9px] font-bold"
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscardConfirmId(null)}
                        className="px-1.5 py-0.5 rounded bg-[#2a1d13] text-[#e8d4a8] text-[9px] font-bold"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDiscardConfirmId(selectedItem.id)}
                      className="px-1.5 py-0.5 rounded bg-[#3a1a1a]/80 hover:bg-[#5a2424] text-[#fca5a5] text-[10px] font-bold"
                      title="Descartar objeto"
                    >
                      Descartar
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveItem(selectedItem.id);
                      setSelectedId(null);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#3a1a1a]/80 hover:bg-[#5a2424] text-[#fca5a5] text-[10px] font-bold"
                    title="Eliminar objeto"
                  >
                    <i className="ph-bold ph-trash"></i>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Description */}
          {canEdit ? (
            <textarea
              value={selectedItem.description || ''}
              onChange={(e) => onUpdateItem(selectedItem.id, 'description', e.target.value)}
              placeholder="Descripción, propiedades o notas del objeto..."
              className="w-full h-16 bg-[#120c08] border border-[#8b6914]/35 focus:border-[#f5d07a] rounded-lg px-2 py-1 text-[10px] text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none resize-none custom-scrollbar"
            />
          ) : (
            <p className="text-[10px] text-[#d6c7b2] bg-[#120c08]/70 border border-[#8b6914]/25 rounded-lg px-2 py-1.5 max-h-24 overflow-y-auto custom-scrollbar whitespace-pre-wrap">
              {selectedItem.description || selectedItem.content || (
                <span className="italic text-[#8a6d50]">Sin descripción</span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import { useState, useMemo, useEffect } from 'react';
import {
  ITEM_ICON_CATALOG,
  ITEM_FILTER_BUCKETS,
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
 * Baldur's Gate 3-style dense carved inventory slot grid with optional permanent
 * side inspector panel and carry-weight bar.
 */
export default function ItemSlotGrid({
  items = [],
  narrow = false,
  splitLayout = false,
  maxWeightLb = null,
  isPlayerView = false,
  readOnly = false,
  showPrice = false,
  canToggleForSale = false,
  emptyLabel = 'Mochila vacía',
  isConsumable,
  isQuickCombatItem,
  hasRichCardData,
  isWeaponEquipped,
  onToggleEquipWeapon,
  onUpdateItem,
  onRemoveItem,
  onConsumeItem = null,
  onOpenCard,
  onSlotAction,
  slotActionLabel,
  transferTargets = [],
  onTransferItem = null,
}) {
  const [activeBucket, setActiveBucket] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [discardConfirmId, setDiscardConfirmId] = useState(null);
  const [giveOpenId, setGiveOpenId] = useState(null);
  const [giveTargetId, setGiveTargetId] = useState('');
  const [giveQty, setGiveQty] = useState(1);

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

  const totalWeightLb = useMemo(() => {
    return items.reduce((sum, it) => {
      const w = Number(it?.weight) || 0;
      const q = Math.max(1, Number(it?.quantity ?? it?.qty ?? 1) || 1);
      return sum + w * q;
    }, 0);
  }, [items]);

  const selectedItem = useMemo(() => {
    if (!selectedId) return null;
    return items.find((it) => it.id === selectedId) || null;
  }, [items, selectedId]);

  // Delete (Supr) key removes the currently selected item (when not typing in a field)
  useEffect(() => {
    if (!selectedItem || readOnly || typeof onRemoveItem !== 'function') return undefined;
    const onKeyDown = (e) => {
      if (e.key !== 'Delete') return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      e.preventDefault();
      if (isPlayerView) {
        if (discardConfirmId === selectedItem.id) {
          onRemoveItem(selectedItem.id);
          setDiscardConfirmId(null);
          setSelectedId(null);
        } else {
          setDiscardConfirmId(selectedItem.id);
        }
      } else {
        onRemoveItem(selectedItem.id);
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem, readOnly, onRemoveItem, isPlayerView, discardConfirmId]);

  const inspectedItem = useMemo(() => {
    if (selectedItem) return selectedItem;
    if (splitLayout && hoveredId) {
      return items.find((it) => it.id === hoveredId) || null;
    }
    return null;
  }, [selectedItem, splitLayout, hoveredId, items]);

  const isHoverPreviewOnly = Boolean(splitLayout && !selectedItem && inspectedItem);

  // Dense BG3 slot matrix: 8×4 (32 slots) in full mode, 5×3 (15 slots) in narrow mode
  const colsCount = narrow ? 5 : 8;
  const minRows = narrow ? 3 : 4;
  const minSlots = colsCount * minRows;
  const totalSlots = Math.max(minSlots, Math.ceil(filteredItems.length / colsCount) * colsCount);
  const emptyFillerCount = Math.max(0, totalSlots - filteredItems.length);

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

  const weightPct = maxWeightLb && maxWeightLb > 0
    ? Math.min(100, Math.round((totalWeightLb / maxWeightLb) * 100))
    : 0;
  const weightBarColor = weightPct >= 100 ? '#ef4444' : weightPct >= 75 ? '#f59e0b' : '#4ade80';

  const renderInspector = (item, hoverOnly = false) => {
    if (!item) {
      return (
        <div className="h-full min-h-[220px] rounded-xl bg-[#120b07]/90 border border-[#8b6914]/35 p-4 flex flex-col items-center justify-center text-center gap-2">
          <div className="w-11 h-11 rounded-xl bg-[#1a110a] border border-[#8b6914]/35 flex items-center justify-center text-[#8b6914]/70">
            <i className="ph-duotone ph-backpack text-2xl"></i>
          </div>
          <div className="font-cinzel font-bold text-xs text-[#c9a96e]">
            Inspector de Objeto
          </div>
          <p className="text-[10.5px] text-[#8a7052] leading-relaxed max-w-[190px]">
            Pasa el cursor para previsualizar o haz clic en una casilla para editar, equipar o ajustar cantidad.
          </p>
        </div>
      );
    }

    const rarity = getItemRarityStyle(item);
    const editableNow = canEdit && !hoverOnly;

    return (
      <div
        className="rounded-xl p-3 bg-gradient-to-b from-[#1e140d] to-[#130c08] text-[#f3ead8] border shadow-xl flex flex-col gap-2.5 h-full"
        style={{
          borderColor: rarity.border,
          boxShadow: `0 10px 28px rgba(0,0,0,0.55), inset 0 1px 0 rgba(245,208,122,0.12)`,
        }}
      >
        {/* Top ornamental header: icon + name */}
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            disabled={!editableNow}
            onClick={() => editableNow && setIconPickerOpen((v) => !v)}
            title={editableNow ? 'Cambiar icono RPG del objeto' : resolveItemIconEntry(item).label}
            className={`relative w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden transition-transform ${
              editableNow ? 'cursor-pointer hover:scale-105' : 'cursor-default'
            }`}
            style={{
              background: rarity.bg,
              border: `1.5px solid ${rarity.border}`,
              boxShadow: rarity.glow,
            }}
          >
            <ItemRpgIcon
              item={item}
              size={item.cardImage || item.imageUrl ? 48 : 28}
              showRarityTint={normalizeItemRarity(item.rarity) !== 'common'}
            />
            {editableNow && (
              <span className="absolute bottom-0 right-0 px-1 bg-black/80 text-[7px] text-[#f5d07a] rounded-tl font-bold">
                <i className="ph-bold ph-pencil-simple"></i>
              </span>
            )}
          </button>

          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <div className="flex items-center gap-1">
              {editableNow ? (
                <input
                  value={item.name || ''}
                  onChange={(e) => onUpdateItem(item.id, 'name', e.target.value)}
                  placeholder="Nombre del objeto..."
                  className="flex-1 min-w-0 bg-[#100a06] border border-[#8b6914]/45 focus:border-[#f5d07a] rounded px-1.5 py-0.5 font-cinzel text-xs font-bold text-[#f5e6c8] focus:outline-none"
                />
              ) : (
                <div className="flex-1 min-w-0 font-cinzel text-xs font-bold text-[#f5d07a] truncate">
                  {item.name || item.title || 'Sin nombre'}
                </div>
              )}

              {!hoverOnly && typeof onOpenCard === 'function' && (
                <button
                  type="button"
                  onClick={() => onOpenCard(item)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                    typeof hasRichCardData === 'function' && hasRichCardData(item)
                      ? 'bg-[#4a1c6b]/40 text-[#e9d5ff] border-[#a855f7]/60 hover:bg-[#4a1c6b]/65'
                      : 'bg-[#2a1d13] text-[#c0a87a] border-[#8b6914]/40 hover:text-[#f5d07a]'
                  }`}
                  title={
                    typeof hasRichCardData === 'function' && hasRichCardData(item)
                      ? 'Ver carta del objeto'
                      : 'Crear carta imprimible'
                  }
                >
                  <i className={`ph-${typeof hasRichCardData === 'function' && hasRichCardData(item) ? 'fill' : 'bold'} ph-cards text-xs`}></i>
                </button>
              )}

              {!hoverOnly && !splitLayout && (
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
              )}
            </div>

            {/* Rarity + category */}
            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
              {editableNow ? (
                <select
                  value={item.rarity || ''}
                  onChange={(e) => onUpdateItem(item.id, 'rarity', e.target.value)}
                  className="bg-[#100a06] border border-[#8b6914]/45 rounded px-1.5 py-0.5 text-[10px] font-bold focus:outline-none focus:border-[#f5d07a]"
                  style={{ color: rarity.text }}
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
                    background: rarity.badgeBg,
                    borderColor: rarity.border,
                    color: rarity.text,
                  }}
                >
                  {rarity.label}
                </span>
              )}

              <span className="text-[9.5px] text-[#b89b72] truncate">
                {resolveItemIconEntry(item).label}
              </span>
            </div>
          </div>
        </div>

        {/* Manual RPG icon picker (DM mode) */}
        {editableNow && iconPickerOpen && (
          <div className="rounded-lg bg-[#0f0906] border border-[#c9a227]/40 p-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] uppercase font-bold tracking-wider text-[#f5d07a]">
                Elegir icono RPG
              </span>
              <button
                type="button"
                onClick={() => {
                  onUpdateItem(item.id, 'icon', '');
                  setIconPickerOpen(false);
                }}
                className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] border border-[#8b6914]/40"
              >
                Automático
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 max-h-32 overflow-y-auto custom-scrollbar pr-0.5">
              {ITEM_ICON_CATALOG.map((entry) => {
                const IconComp = entry.Icon;
                const active = item.icon === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    title={entry.label}
                    onClick={() => {
                      onUpdateItem(item.id, 'icon', entry.id);
                      setIconPickerOpen(false);
                    }}
                    className={`aspect-square rounded flex items-center justify-center border transition-all ${
                      active
                        ? 'bg-[#3d2a14] border-[#f5d07a] scale-105'
                        : 'bg-[#1d140e] border-[#8b6914]/25 hover:border-[#c9a227]/70 hover:bg-[#2a1d13]'
                    }`}
                  >
                    <IconComp size={16} style={{ color: entry.color }} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Quantity + Value + Weight stats strip */}
        <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-[#0f0906]/80 border border-[#8b6914]/30 rounded-lg p-1.5">
          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[8.5px] uppercase font-bold text-[#a08060]">Cant.</span>
            {editableNow ? (
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItem(item.id, 'quantity', Math.max(1, (Number(item.quantity) || 1) - 1))
                  }
                  className="w-4 h-4 rounded bg-[#3a1a1a] hover:bg-[#5a2424] text-[#fca5a5] font-bold leading-none flex items-center justify-center"
                >
                  −
                </button>
                <input
                  type="number"
                  min="1"
                  value={item.quantity ?? 1}
                  onChange={(e) =>
                    onUpdateItem(item.id, 'quantity', Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="w-7 text-center bg-[#18100a] border border-[#8b6914]/45 rounded text-[10px] font-mono text-[#f3ead8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateItem(item.id, 'quantity', (Number(item.quantity) || 1) + 1)
                  }
                  className="w-4 h-4 rounded bg-[#163a20] hover:bg-[#1f552e] text-[#86efac] font-bold leading-none flex items-center justify-center"
                >
                  +
                </button>
              </div>
            ) : (
              <span className="font-mono font-bold text-[#f5d07a]">×{item.quantity ?? item.qty ?? 1}</span>
            )}
          </div>

          <div className="flex flex-col items-center gap-0.5 border-x border-[#8b6914]/25">
            <span className="text-[8.5px] uppercase font-bold text-[#c9a227]">Valor</span>
            {editableNow ? (
              <div className="flex items-center gap-0.5">
                <input
                  type="number"
                  min="0"
                  value={item.value ?? 0}
                  onChange={(e) =>
                    onUpdateItem(item.id, 'value', Math.max(0, parseInt(e.target.value, 10) || 0))
                  }
                  className="w-10 text-center bg-[#18100a] border border-[#8b6914]/45 rounded text-[10px] font-mono text-[#fde68a] focus:outline-none"
                />
                <span className="text-[8.5px] text-[#a08060]">po</span>
              </div>
            ) : (
              <span className="font-mono font-bold text-[#fde68a]">
                {item.price || `${item.value ?? 0} po`}
              </span>
            )}
          </div>

          <div className="flex flex-col items-center gap-0.5">
            <span className="text-[8.5px] uppercase font-bold text-[#b89b72]">Peso</span>
            {editableNow ? (
              <div className="flex items-center gap-0.5">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={item.weight ?? 0}
                  onChange={(e) =>
                    onUpdateItem(item.id, 'weight', Math.max(0, parseFloat(e.target.value) || 0))
                  }
                  className="w-10 text-center bg-[#18100a] border border-[#8b6914]/45 rounded text-[10px] font-mono text-[#e8d4a8] focus:outline-none"
                />
                <span className="text-[8.5px] text-[#a08060]">lb</span>
              </div>
            ) : (
              <span className="font-mono font-semibold text-[#e8d4a8]">{item.weight ?? 0} lb</span>
            )}
          </div>
        </div>

        {/* Description */}
        {editableNow ? (
          <textarea
            value={item.description || ''}
            onChange={(e) => onUpdateItem(item.id, 'description', e.target.value)}
            placeholder="Descripción, propiedades o notas del objeto..."
            className="w-full flex-1 min-h-[64px] bg-[#0f0906] border border-[#8b6914]/35 focus:border-[#f5d07a] rounded-lg px-2 py-1.5 text-[10.5px] text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none resize-none custom-scrollbar"
          />
        ) : (
          <p className="text-[10.5px] text-[#d6c7b2] bg-[#0f0906]/75 border border-[#8b6914]/25 rounded-lg px-2.5 py-2 flex-1 min-h-[54px] max-h-32 overflow-y-auto custom-scrollbar whitespace-pre-wrap leading-relaxed">
            {item.description || item.content || (
              <span className="italic text-[#8a6d50]">Sin descripción</span>
            )}
          </p>
        )}

        {/* Action buttons */}
        {!hoverOnly && (
          <div className="flex flex-col gap-1.5 pt-1 border-t border-[#8b6914]/25">
            <div className="flex items-center gap-1.5 flex-wrap">
            {!readOnly && typeof onTransferItem === 'function' && transferTargets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (giveOpenId === item.id) {
                    setGiveOpenId(null);
                  } else {
                    setGiveOpenId(item.id);
                    setGiveTargetId(transferTargets[0]?.id || '');
                    setGiveQty(1);
                  }
                }}
                className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                  giveOpenId === item.id
                    ? 'bg-[#0284c7] text-white border-[#7dd3fc]'
                    : 'bg-[#0c4a6e]/65 hover:bg-[#0369a1] text-[#e0f2fe] border-[#38bdf8]/55'
                }`}
                title="Traspasar este objeto a otro personaje jugador"
              >
                <i className="ph-bold ph-gift text-[11px]"></i>
                <span>Dar</span>
              </button>
            )}

            {!readOnly && typeof onToggleEquipWeapon === 'function' && isEquipableWeapon(item) && (() => {
              const equippedNow = typeof isWeaponEquipped === 'function' && isWeaponEquipped(item);
              return (
                <button
                  type="button"
                  onClick={() => onToggleEquipWeapon(item)}
                  className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                    equippedNow
                      ? 'bg-[#7a1c1c]/80 hover:bg-[#992424] text-[#fecaca] border-[#ef4444]/60'
                      : 'bg-[#1a5c2a] hover:bg-[#237a38] text-white border-[#4ade80]/60'
                  }`}
                  title={equippedNow ? 'Quitar esta arma de la pestaña Combate' : 'Equipar esta arma en la pestaña Combate'}
                >
                  <i className={`ph-bold ${equippedNow ? 'ph-x-circle' : 'ph-sword'} text-[11px]`}></i>
                  <span>{equippedNow ? 'Desequipar' : 'Equipar'}</span>
                </button>
              );
            })()}

            {typeof onSlotAction === 'function' && (
              <button
                type="button"
                onClick={() => onSlotAction(item)}
                className="px-2 py-1 rounded bg-[#1a5c2a] hover:bg-[#237a38] text-white font-bold text-[10px] transition-colors"
              >
                {slotActionLabel || 'Acción'}
              </button>
            )}

            {!readOnly && (isPlayerView || typeof onConsumeItem === 'function') && typeof isConsumable === 'function' && isConsumable(item.name) && (
              <button
                type="button"
                onClick={() => {
                  if (typeof onConsumeItem === 'function') {
                    onConsumeItem(item);
                    const q = Number(item.quantity) || 1;
                    if (q <= 1) setSelectedId(null);
                    return;
                  }
                  const q = Number(item.quantity) || 1;
                  if (q <= 1) {
                    onRemoveItem?.(item.id);
                    setSelectedId(null);
                  } else {
                    onUpdateItem?.(item.id, 'quantity', q - 1);
                  }
                }}
                className="px-2 py-1 rounded bg-[#7a1c1c] hover:bg-[#992424] text-white font-bold text-[10px] transition-colors"
              >
                {typeof onConsumeItem === 'function' && /poci[oó]n.*cur|healing\s*potion|elixir.*cur|b[aá]lsamo.*cur/i.test(`${item.name || ''} ${item.description || ''}`) ? 'Beber' : 'Usar uno'}
              </button>
            )}

            {editableNow && canToggleForSale && (
              <button
                type="button"
                onClick={() => onUpdateItem(item.id, 'forSale', !item.forSale)}
                className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                  item.forSale
                    ? 'bg-[#1a5c2a]/70 text-[#dcfce7] border-[#4ade80]/60'
                    : 'bg-[#2a1d13] text-[#a08060] border-[#8b6914]/35 hover:text-[#f3ead8]'
                }`}
              >
                <i className="ph-bold ph-storefront text-[10px]"></i>
                <span>{item.forSale ? 'En venta' : 'Vender'}</span>
              </button>
            )}

            {editableNow && typeof isQuickCombatItem === 'function' && (
              <button
                type="button"
                onClick={() => onUpdateItem(item.id, 'showInCombat', !isQuickCombatItem(item))}
                className={`px-2 py-1 rounded text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                  isQuickCombatItem(item)
                    ? 'bg-[#7a3c10]/60 text-[#fde68a] border-[#f59e0b]/60'
                    : 'bg-[#2a1d13] text-[#a08060] border-[#8b6914]/35 hover:text-[#f3ead8]'
                }`}
                title="Mostrar en acceso rápido de Combate"
              >
                <i className="ph-bold ph-crosshair text-[10px]"></i>
                <span>Combate</span>
              </button>
            )}

            {typeof onRemoveItem === 'function' && !readOnly && (
              <div className="ml-auto">
                {isPlayerView ? (
                  discardConfirmId === item.id ? (
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-[#fca5a5] font-bold">¿Descartar?</span>
                      <button
                        type="button"
                        onClick={() => {
                          onRemoveItem(item.id);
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
                      onClick={() => setDiscardConfirmId(item.id)}
                      className="px-2 py-1 rounded bg-[#3a1a1a]/80 hover:bg-[#5a2424] text-[#fca5a5] text-[10px] font-bold"
                    >
                      Descartar
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveItem(item.id);
                      setSelectedId(null);
                    }}
                    className="px-2 py-1 rounded bg-[#3a1a1a]/80 hover:bg-[#5a2424] text-[#fca5a5] text-[10px] font-bold"
                    title="Eliminar objeto"
                  >
                    <i className="ph-bold ph-trash"></i>
                  </button>
                )}
              </div>
            )}
            </div>

            {/* Inline Transfer-to-PJ Panel */}
            {giveOpenId === item.id && transferTargets.length > 0 && typeof onTransferItem === 'function' && (() => {
              const maxQty = Math.max(1, Number(item.quantity ?? item.qty ?? 1) || 1);
              const safeQty = Math.max(1, Math.min(maxQty, Number(giveQty) || 1));
              const chosenId = transferTargets.some(t => t.id === giveTargetId) ? giveTargetId : transferTargets[0].id;
              return (
                <div className="rounded-lg bg-[#0c1622] border border-[#38bdf8]/45 p-2 space-y-1.5">
                  <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#7dd3fc]">
                    Entregar a PJ
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={chosenId}
                      onChange={(e) => setGiveTargetId(e.target.value)}
                      className="flex-1 min-w-0 bg-[#110b07] border border-[#38bdf8]/45 rounded px-1.5 py-1 text-[10.5px] font-bold text-[#e0f2fe] focus:outline-none"
                    >
                      {transferTargets.map(t => (
                        <option key={t.id} value={t.id} className="bg-[#18110c] text-[#f3ead8]">
                          {t.name}
                        </option>
                      ))}
                    </select>
                    {maxQty > 1 && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <input
                          type="number"
                          min="1"
                          max={maxQty}
                          value={safeQty}
                          onChange={(e) => setGiveQty(Math.max(1, Math.min(maxQty, parseInt(e.target.value, 10) || 1)))}
                          title={`Cantidad (máx. ${maxQty})`}
                          className="w-11 text-center bg-[#110b07] border border-[#38bdf8]/45 rounded py-1 text-[10.5px] font-mono font-bold text-[#f5d07a] focus:outline-none"
                        />
                        {safeQty < maxQty && (
                          <button
                            type="button"
                            onClick={() => setGiveQty(maxQty)}
                            className="px-1.5 py-1 rounded bg-[#1e293b] hover:bg-[#334155] text-[9.5px] font-bold text-[#bae6fd]"
                          >
                            Todo
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGiveOpenId(null)}
                      className="px-2 py-0.5 rounded bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#c9a96e] text-[10px] font-bold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTransferItem(item, chosenId, safeQty);
                        setGiveOpenId(null);
                        if (safeQty >= maxQty) setSelectedId(null);
                      }}
                      className="px-2.5 py-0.5 rounded bg-[#0284c7] hover:bg-[#0369a1] text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow"
                    >
                      <i className="ph-bold ph-paper-plane-tilt text-[10px]"></i>
                      <span>Entregar{maxQty > 1 ? ` (×${safeQty})` : ''}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {hoverOnly && (
          <div className="text-[9.5px] text-[#8a7052] italic text-center pt-0.5 border-t border-[#8b6914]/20">
            Haz clic en la casilla para fijar y editar
          </div>
        )}
      </div>
    );
  };

  const gridColumn = (
    <div className="flex-1 min-w-0 flex flex-col gap-2">
      {/* BG3 Category Filter Strip + Search */}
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
                  ? 'bg-gradient-to-b from-[#3b2511] to-[#24160a] text-[#f5d07a] border-[#d4a84b]/80 shadow-sm'
                  : 'bg-[#1b120b]/85 hover:bg-[#2a1c10] text-[#b89b72] hover:text-[#f2e0b6] border-[#8b6914]/35'
              }`}
            >
              <span>{b.label}</span>
              <span className={`text-[9px] font-mono ${active ? 'text-[#fde68a]' : 'text-[#8a7052]'}`}>
                {count}
              </span>
            </button>
          );
        })}

        {items.length >= 4 && (
          <div className="relative ml-auto min-w-[110px] flex-1 max-w-[175px]">
            <i className="ph-bold ph-magnifying-glass absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[#c9a227]/80"></i>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar mochila..."
              className="w-full pl-6 pr-2 py-0.5 rounded-md bg-[#120b07] border border-[#8b6914]/45 text-[10px] text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>
        )}
      </div>

      {/* Dense Carved BG3 Slot Matrix (8×4 = 32 compact slots) */}
      <div
        className={`rounded-xl p-2 bg-gradient-to-b from-[#110b07] to-[#0b0704] border border-[#8b6914]/50 shadow-[inset_0_3px_14px_rgba(0,0,0,0.85)] grid gap-1.5 ${
          narrow ? 'grid-cols-5' : 'grid-cols-6 sm:grid-cols-8'
        }`}
      >
        {filteredItems.map((item) => {
          const rarity = getItemRarityStyle(item);
          const isSelected = selectedItem?.id === item.id;
          const isHovered = hoveredId === item.id;
          const qty = Number(item.quantity ?? item.qty ?? 1) || 1;
          const priceLabel = showPrice ? formatPriceBadge(item) : '';
          const inCombat = typeof isQuickCombatItem === 'function' && isQuickCombatItem(item);
          const equipped = typeof isWeaponEquipped === 'function' && isWeaponEquipped(item);
          const name = item.name || item.title || 'Sin nombre';
          const hasArt = Boolean(item.cardImage || item.imageUrl);

          return (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(prev => (prev === item.id ? null : prev))}
              onClick={() => {
                setSelectedId(isSelected ? null : item.id);
                setIconPickerOpen(false);
                setDiscardConfirmId(null);
                setGiveOpenId(null);
              }}
              title={`${name}${qty > 1 ? ` (×${qty})` : ''}${rarity.key !== 'common' ? ` · ${rarity.label}` : ''}`}
              className={`group relative aspect-square rounded-[7px] flex items-center justify-center p-1 transition-all select-none overflow-hidden ${
                isSelected
                  ? 'ring-2 ring-[#f5d07a] scale-[1.05] z-10'
                  : isHovered
                    ? 'scale-[1.04] brightness-110 z-[5]'
                    : 'hover:brightness-110'
              }`}
              style={{
                background: rarity.bg,
                border: `1px solid ${isSelected ? '#f5d07a' : rarity.border}`,
                boxShadow: isSelected
                  ? '0 0 14px rgba(245,208,122,0.5), inset 0 1px 0 rgba(255,255,255,0.18)'
                  : `${rarity.glow || 'inset 0 2px 6px rgba(0,0,0,0.65)'}`,
              }}
            >
              {/* Subtle Expedition 33 top-left gold corner tick */}
              <span
                className="absolute top-0 left-0 w-2 h-2 border-t border-l pointer-events-none opacity-65"
                style={{ borderColor: isSelected ? '#fef08a' : rarity.border }}
              />

              {/* Crisp Compact RPG Icon or Art */}
              <ItemRpgIcon
                item={item}
                size={hasArt ? 46 : 24}
                showRarityTint={rarity.key !== 'common'}
                className={hasArt ? 'w-full h-full object-cover rounded-[5px]' : 'transition-transform group-hover:scale-110 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]'}
              />

              {/* Subtle bottom rarity bar */}
              <span
                className="absolute inset-x-0 bottom-0 h-[2px] pointer-events-none"
                style={{ backgroundColor: isSelected ? '#f5d07a' : rarity.border }}
              />

              {/* Compact quantity badge bottom-right */}
              {qty > 1 && (
                <span className="absolute bottom-0.5 right-0.5 px-1 py-px rounded-[3px] bg-black/85 border border-[#c9a227]/45 text-[8.5px] font-mono font-black text-[#f5d07a] leading-none shadow">
                  {qty}
                </span>
              )}

              {/* Equipped sword indicator top-left */}
              {equipped && (
                <span
                  className="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[3px] bg-[#14532d]/95 border border-[#4ade80]/80 text-[#dcfce7] flex items-center justify-center shadow"
                  title="Equipada en Combate"
                >
                  <i className="ph-bold ph-sword text-[8px]"></i>
                </span>
              )}

              {/* Combat quick-access indicator */}
              {inCombat && !equipped && (
                <span
                  className="absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[3px] bg-[#7a3c10]/90 border border-[#f5d07a]/55 flex items-center justify-center text-[7.5px] text-[#fde68a]"
                  title="Visible en Combate"
                >
                  <i className="ph-bold ph-crosshair"></i>
                </span>
              )}

              {/* Price badge (shops) */}
              {priceLabel && !equipped && (
                <span className="absolute top-0.5 right-0.5 px-1 py-px rounded bg-[#2a1b08]/90 border border-[#d4af37]/50 text-[7.5px] font-mono font-bold text-[#fde68a] leading-none">
                  {priceLabel}
                </span>
              )}

              {/* For sale badge */}
              {item.forSale && !priceLabel && (
                <span
                  className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#1a5c2a]/90 border border-[#86efac]/50 flex items-center justify-center text-[7.5px] text-[#dcfce7]"
                  title="En venta"
                >
                  <i className="ph-bold ph-coins"></i>
                </span>
              )}
            </button>
          );
        })}

        {/* Recessed Empty BG3 Sockets */}
        {Array.from({ length: emptyFillerCount }).map((_, idx) => (
          <div
            key={`empty-${idx}`}
            style={{ boxShadow: 'inset 0 2px 7px rgba(0,0,0,0.85)' }}
            className="relative aspect-square rounded-[7px] border border-[#8b6914]/18 bg-[#0a0705]/90 flex items-center justify-center pointer-events-none"
          >
            <span className="absolute top-0.5 left-0.5 w-1.5 h-1.5 border-t border-l border-[#8b6914]/20" />
            <span className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 border-b border-r border-[#8b6914]/20" />
            {filteredItems.length === 0 && idx === 0 && (
              <span className="text-[7.5px] text-[#8b6914]/45 text-center px-0.5 leading-tight">
                {emptyLabel}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* BG3 Carry Weight Bar */}
      {maxWeightLb != null && maxWeightLb > 0 && (
        <div className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-[#120b07] border border-[#8b6914]/35">
          <i className="ph-bold ph-barbell text-xs text-[#c9a96e]"></i>
          <div className="flex-1 h-1.5 rounded-full bg-black/80 border border-[#8b6914]/30 overflow-hidden">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${weightPct}%`, backgroundColor: weightBarColor }}
            />
          </div>
          <span className="text-[10px] font-mono font-bold text-[#d8c39e] flex-shrink-0">
            {totalWeightLb.toFixed(totalWeightLb % 1 === 0 ? 0 : 1)} / {maxWeightLb} lb
          </span>
        </div>
      )}
    </div>
  );

  if (splitLayout) {
    return (
      <div className="flex flex-col md:flex-row gap-3 items-stretch">
        {gridColumn}
        <div className="w-full md:w-[270px] flex-shrink-0">
          {renderInspector(inspectedItem, isHoverPreviewOnly)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {gridColumn}
      {selectedItem && renderInspector(selectedItem, false)}
    </div>
  );
}

import { useState, useMemo, lazy, Suspense } from 'react';
import { generateId } from '../utils/index.jsx';
import { SHOP_ITEMS, SERVICES } from '../data/shopItems.js';
import { formatCopperPrice } from '../utils/generalResourcesStore.js';
import { DEFAULT_HAGGLE_TIERS, MERCHANT_PRESETS } from '../utils/haggleUtils.js';
import { ItemRpgIcon } from '../utils/itemIcons.jsx';
import {
  getUnifiedCreatureItems,
  buildUnifiedItemsPatch,
  priceStringToGold,
  formatItemPrice,
} from '../utils/merchantInventory.js';

const Open5eItemPickerModal = lazy(() => import('./Open5eItemPickerModal.jsx'));

export default function MerchantProfileSection({ creature, onUpdate }) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [fullCatalogOpen, setFullCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newQty, setNewQty] = useState(1);

  const isMerchant = Boolean(creature.isMerchant);
  const tiers = Array.isArray(creature.haggleTiers) && creature.haggleTiers.length === 3
    ? creature.haggleTiers
    : DEFAULT_HAGGLE_TIERS;

  const unifiedItems = useMemo(() => getUnifiedCreatureItems(creature), [creature]);
  const forSaleItems = useMemo(
    () => unifiedItems.filter((it) => it && it.forSale),
    [unifiedItems]
  );
  const personalItems = useMemo(
    () => unifiedItems.filter((it) => it && !it.forSale),
    [unifiedItems]
  );

  const catalogMatches = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    const all = [...SHOP_ITEMS, ...SERVICES];
    return all
      .filter(it => !q || (it.name || '').toLowerCase().includes(q) || (it.category || '').toLowerCase().includes(q))
      .slice(0, 25);
  }, [catalogSearch]);

  const updateTier = (idx, field, value) => {
    const num = parseInt(value, 10);
    const next = tiers.map((t, i) =>
      i !== idx ? t : { ...t, [field]: Number.isNaN(num) ? 0 : Math.max(0, num) }
    );
    onUpdate(creature.id, { haggleTiers: next });
  };

  const applyPreset = (preset) => {
    onUpdate(creature.id, {
      isMerchant: true,
      haggleTiers: preset.tiers.map(t => ({ ...t })),
      haggleNote: preset.note,
    });
  };

  const addCustomItem = () => {
    if (!newName.trim()) return;
    const priceStr = newPrice.trim() || '1 po';
    const qty = Math.max(1, parseInt(newQty, 10) || 1);
    const item = {
      id: generateId(),
      name: newName.trim(),
      quantity: qty,
      value: priceStringToGold(priceStr),
      price: priceStr,
      weight: 0,
      category: 'Equipo',
      itemCategory: 'Equipo',
      description: '',
      rarity: '',
      forSale: true,
    };
    const patch = buildUnifiedItemsPatch(creature, (list) => [...list, item]);
    onUpdate(creature.id, { ...patch, isMerchant: true });
    setNewName('');
    setNewPrice('');
    setNewQty(1);
  };

  const addCatalogItem = (it) => {
    const priceStr = formatCopperPrice(it.basePrice) || '1 po';
    const patch = buildUnifiedItemsPatch(creature, (list) => {
      const existing = list.find(
        (x) => x.forSale && (x.name || '').toLowerCase() === (it.name || '').toLowerCase()
      );
      if (existing) {
        return list.map((x) =>
          x.id === existing.id ? { ...x, quantity: (Number(x.quantity) || 1) + 1 } : x
        );
      }
      return [
        ...list,
        {
          id: generateId(),
          name: it.name,
          quantity: 1,
          value: priceStringToGold(priceStr),
          price: priceStr,
          weight: Number(it.weight) || 0,
          category: it.category || 'Equipo',
          itemCategory: it.category || 'Equipo',
          description: it.desc || '',
          rarity: it.rarity || '',
          forSale: true,
        },
      ];
    });
    onUpdate(creature.id, { ...patch, isMerchant: true });
  };

  const toggleItemForSale = (itemId, nextForSale) => {
    const patch = buildUnifiedItemsPatch(creature, (list) =>
      list.map((it) => {
        if (it.id !== itemId) return it;
        const price = formatItemPrice(it) || '1 po';
        return {
          ...it,
          forSale: nextForSale,
          price: it.price || price,
          value: it.value || priceStringToGold(price),
        };
      })
    );
    onUpdate(creature.id, patch);
  };

  const updateItemPrice = (itemId, priceStr) => {
    const patch = buildUnifiedItemsPatch(creature, (list) =>
      list.map((it) =>
        it.id === itemId
          ? { ...it, price: priceStr, value: priceStringToGold(priceStr) }
          : it
      )
    );
    onUpdate(creature.id, patch);
  };

  const updateItemQty = (itemId, nextQty) => {
    const qty = Math.max(1, parseInt(nextQty, 10) || 1);
    const patch = buildUnifiedItemsPatch(creature, (list) =>
      list.map((it) => (it.id === itemId ? { ...it, quantity: qty } : it))
    );
    onUpdate(creature.id, patch);
  };

  const removeItem = (itemId) => {
    const patch = buildUnifiedItemsPatch(creature, (list) =>
      list.filter((it) => it.id !== itemId)
    );
    onUpdate(creature.id, patch);
  };

  return (
    <div className="rounded-xl bg-[#f0e6cc]/70 border border-[#8b6914]/35 p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isMerchant}
            onChange={e => onUpdate(creature.id, {
              isMerchant: e.target.checked,
              haggleTiers: creature.haggleTiers || DEFAULT_HAGGLE_TIERS,
            })}
            className="accent-[#1a5c2a] w-4 h-4 cursor-pointer"
          />
          <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
            <i className="ph-bold ph-storefront text-[#8b6914] text-sm"></i>
            Mercader / Vende desde su inventario ({forSaleItems.length})
          </span>
        </label>
        {isMerchant && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: creature.id } }))}
            className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#c9a227]/60 flex items-center gap-1 transition-colors"
            title="Abrir vista gráfica de tienda estilo BG3 (y proyectarla a jugadores)"
          >
            <i className="ph-fill ph-storefront text-xs"></i>
            <span>Abrir tienda</span>
          </button>
        )}
      </div>

      {isMerchant && (
        <>
          {/* Haggling personality presets */}
          <div className="space-y-1.5">
            <div className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
              Personalidad de regateo (CD Carisma → % rebaja)
            </div>
            <div className="flex flex-wrap gap-1">
              {MERCHANT_PRESETS.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/35 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {tiers.map((t, i) => (
                <div
                  key={i}
                  className="rounded-lg bg-[#faf4e8] border border-[#8b6914]/30 p-1.5 flex flex-col gap-1"
                >
                  <div className="text-[9px] uppercase font-bold text-[#8b6914] text-center">
                    Nivel {i + 1}
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="text-[#6b4c2a] font-bold">CD</span>
                    <input
                      type="number"
                      min="1"
                      max="35"
                      value={t.dc}
                      onChange={e => updateTier(i, 'dc', e.target.value)}
                      className="w-12 text-center font-bold bg-white/80 border border-[#8b6914]/30 rounded px-1 py-0.5 text-[#2c1a0e]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="text-[#6b4c2a] font-bold">-%</span>
                    <input
                      type="number"
                      min="0"
                      max="90"
                      value={t.discount}
                      onChange={e => updateTier(i, 'discount', e.target.value)}
                      className="w-12 text-center font-bold bg-white/80 border border-[#8b6914]/30 rounded px-1 py-0.5 text-[#1a5c2a]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <input
              type="text"
              value={creature.haggleNote || ''}
              onChange={e => onUpdate(creature.id, { haggleNote: e.target.value })}
              placeholder="Nota de actitud (ej. Aprecia a los bardos, odia a los ladrones...)"
              className="w-full text-[11px] bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg px-2.5 py-1 text-[#2c1a0e] placeholder-[#a08060]"
            />
          </div>

          {/* Unified merchant inventory */}
          <div className="space-y-1.5 pt-1 border-t border-[#8b6914]/25">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                En venta en su mochila ({forSaleItems.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFullCatalogOpen(true)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#c9a227]/60 transition-colors flex items-center gap-1"
                  title="Abrir catálogo visual con iconos RPG, importación múltiple y Packs de mercader"
                >
                  <i className="ph-fill ph-treasure-chest text-xs"></i>
                  <span>Catálogo / Packs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogOpen(v => !v)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#1a3a6b] hover:bg-[#122b52] text-white transition-colors"
                >
                  {catalogOpen ? 'Cerrar' : '+ Rápido'}
                </button>
              </div>
            </div>

            {catalogOpen && (
              <div className="rounded-lg bg-[#faf4e8] border border-[#8b6914]/35 p-2 space-y-1.5">
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={e => setCatalogSearch(e.target.value)}
                  placeholder="Buscar poción, espada, cuerda, ración..."
                  className="w-full text-[11px] bg-white border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                />
                <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar">
                  {catalogMatches.map((it, idx) => (
                    <button
                      key={`${it.name}_${idx}`}
                      type="button"
                      onClick={() => addCatalogItem(it)}
                      className="w-full text-left flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#e8d4a8]/60 text-[11px] text-[#2c1a0e]"
                    >
                      <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 flex items-center justify-center flex-shrink-0">
                        <ItemRpgIcon item={it} size={13} />
                      </span>
                      <span className="truncate font-semibold flex-1">{it.name}</span>
                      <span className="text-[10px] font-bold text-[#8b6914] flex-shrink-0">
                        {formatCopperPrice(it.basePrice) || '—'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick custom item */}
            <div className="flex gap-1.5 flex-wrap sm:flex-nowrap">
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomItem(); } }}
                placeholder="Añadir objeto al stock..."
                className="flex-1 min-w-[120px] text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
              />
              <input
                type="number"
                min="1"
                value={newQty}
                onChange={e => setNewQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                title="Cantidad en stock"
                className="w-12 text-center text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-1 py-1 text-[#2c1a0e]"
              />
              <input
                type="text"
                value={newPrice}
                onChange={e => setNewPrice(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomItem(); } }}
                placeholder="Precio (5 po)"
                className="w-24 text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
              />
              <button
                type="button"
                onClick={addCustomItem}
                className="text-[10px] font-bold px-2.5 py-1 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8]"
              >
                + Añadir
              </button>
            </div>

            {forSaleItems.length > 0 && (
              <div className="flex flex-col gap-1 max-h-44 overflow-y-auto custom-scrollbar">
                {forSaleItems.map(it => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-1.5 bg-[#faf4e8] border border-[#8b6914]/25 rounded-lg px-2 py-1 text-[11px]"
                  >
                    <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 flex items-center justify-center flex-shrink-0">
                      <ItemRpgIcon item={it} size={13} />
                    </span>
                    <span className="font-semibold text-[#2c1a0e] truncate flex-1">{it.name || it.title}</span>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => updateItemQty(it.id, (Number(it.quantity) || 1) - 1)}
                        className="w-4 h-4 rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] font-bold text-[10px] leading-none flex items-center justify-center"
                      >
                        −
                      </button>
                      <span className="min-w-[1.25rem] text-center text-[10px] font-bold text-[#2c1a0e]">
                        ×{it.quantity ?? 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(it.id, (Number(it.quantity) || 1) + 1)}
                        className="w-4 h-4 rounded bg-[#1a5c2a]/10 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] font-bold text-[10px] leading-none flex items-center justify-center"
                      >
                        +
                      </button>
                    </div>
                    <input
                      type="text"
                      value={it.price || formatItemPrice(it) || ''}
                      onChange={e => updateItemPrice(it.id, e.target.value)}
                      className="w-20 text-center text-[10.5px] font-bold bg-white/80 border border-[#8b6914]/30 rounded px-1 py-0.5 text-[#8b6914]"
                    />
                    <button
                      type="button"
                      onClick={() => toggleItemForSale(it.id, false)}
                      className="text-[#8b6914] hover:text-[#2c1a0e] px-1 text-[10px]"
                      title="Quitar de la venta (dejar en su mochila personal)"
                    >
                      <i className="ph-bold ph-eye-slash text-xs"></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c]"
                      title="Eliminar del inventario"
                    >
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Personal backpack items that can be put on sale with 1 click */}
            {personalItems.length > 0 && (
              <div className="pt-1.5 border-t border-[#8b6914]/20 space-y-1">
                <div className="text-[9px] uppercase font-bold text-[#8b6914] tracking-wider">
                  En su mochila (personal / no en venta · {personalItems.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {personalItems.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => toggleItemForSale(it.id, true)}
                      title="Poner este objeto a la venta"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#faf4e8]/75 hover:bg-[#d4a84b]/30 border border-[#8b6914]/30 text-[10px] text-[#2c1a0e] transition-colors"
                    >
                      <ItemRpgIcon item={it} size={12} />
                      <span className="font-semibold truncate max-w-[120px]">{it.name || it.title}</span>
                      {(Number(it.quantity) || 1) > 1 && (
                        <span className="text-[9px] text-[#8b6914] font-bold">×{it.quantity}</span>
                      )}
                      <span className="text-[9px] font-bold text-[#1a5c2a]">+ Vender</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {fullCatalogOpen && (
        <Suspense fallback={null}>
          <Open5eItemPickerModal
            title={`Añadir stock a ${creature.name}`}
            showForSaleOption={true}
            defaultForSale={true}
            onSelectMany={(importedItems) => {
              const patch = buildUnifiedItemsPatch(creature, (list) => {
                const next = [...list];
                for (const item of importedItems) {
                  const qty = Math.max(1, Number(item.quantity) || 1);
                  const forSale = item.forSale !== false;
                  const idx = next.findIndex(
                    x => (x.name || '').toLowerCase() === (item.name || '').toLowerCase()
                      && (x.rarity || '') === (item.rarity || '')
                      && Boolean(x.forSale) === forSale
                  );
                  if (idx >= 0) {
                    next[idx] = { ...next[idx], quantity: (Number(next[idx].quantity) || 1) + qty };
                  } else {
                    next.push({
                      id: generateId(),
                      name: item.name,
                      quantity: qty,
                      value: item.value || 0,
                      price: item.price || '',
                      weight: item.weight || 0,
                      category: item.category || 'Equipo',
                      itemCategory: item.itemCategory || item.category || 'Equipo',
                      description: item.description || '',
                      rarity: item.rarity || '',
                      icon: item.icon || '',
                      forSale,
                    });
                  }
                }
                return next;
              });
              onUpdate(creature.id, { ...patch, isMerchant: true });
            }}
            onClose={() => setFullCatalogOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

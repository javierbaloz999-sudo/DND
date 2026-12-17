import { useState, useMemo } from 'react';
import { generateId } from '../utils/index.jsx';
import { SHOP_ITEMS, SERVICES } from '../data/shopItems.js';
import { formatCopperPrice } from '../utils/generalResourcesStore.js';
import { DEFAULT_HAGGLE_TIERS, MERCHANT_PRESETS } from '../utils/haggleUtils.js';

export default function MerchantProfileSection({ creature, onUpdate }) {
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');

  const isMerchant = Boolean(creature.isMerchant);
  const tiers = Array.isArray(creature.haggleTiers) && creature.haggleTiers.length === 3
    ? creature.haggleTiers
    : DEFAULT_HAGGLE_TIERS;
  const merchantItems = Array.isArray(creature.merchantItems) ? creature.merchantItems : [];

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
    const item = {
      id: generateId(),
      title: newName.trim(),
      price: newPrice.trim() || '1 po',
      itemCategory: 'Mercader',
      content: '',
    };
    onUpdate(creature.id, { merchantItems: [...merchantItems, item] });
    setNewName('');
    setNewPrice('');
  };

  const addCatalogItem = (it) => {
    const item = {
      id: generateId(),
      title: it.name,
      price: formatCopperPrice(it.basePrice) || '1 po',
      itemCategory: it.category || 'Equipo',
      content: it.desc || '',
    };
    onUpdate(creature.id, { merchantItems: [...merchantItems, item] });
  };

  const removeItem = (itemId) => {
    onUpdate(creature.id, {
      merchantItems: merchantItems.filter(it => it.id !== itemId),
    });
  };

  const updateItemPrice = (itemId, price) => {
    onUpdate(creature.id, {
      merchantItems: merchantItems.map(it => (it.id === itemId ? { ...it, price } : it)),
    });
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
            Mercader / Vende ítems ({merchantItems.length})
          </span>
        </label>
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
              {tiers.map((t, idx) => (
                <div
                  key={idx}
                  className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg p-1.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="font-bold text-[#6b4c2a]">CD</span>
                    <input
                      type="number"
                      min="1"
                      max="35"
                      value={t.dc}
                      onChange={e => updateTier(idx, 'dc', e.target.value)}
                      className="w-11 text-center font-bold bg-white/80 border border-[#8b6914]/30 rounded py-0.5 text-[#2c1a0e]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span className="font-bold text-[#1a5c2a]">-%</span>
                    <input
                      type="number"
                      min="0"
                      max="95"
                      value={t.pct}
                      onChange={e => updateTier(idx, 'pct', e.target.value)}
                      className="w-11 text-center font-bold bg-white/80 border border-[#1a5c2a]/35 rounded py-0.5 text-[#1a5c2a]"
                    />
                  </div>
                </div>
              ))}
            </div>

            <input
              type="text"
              value={creature.haggleNote || ''}
              onChange={e => onUpdate(creature.id, { haggleNote: e.target.value })}
              placeholder="Actitud al rebajar (ej. 'a regañadientes', 'con una sonrisa')..."
              className="w-full text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
            />
          </div>

          {/* Merchant inventory for sale */}
          <div className="space-y-1.5 pt-2 border-t border-[#8b6914]/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                Ítems en venta ({merchantItems.length})
              </span>
              <button
                type="button"
                onClick={() => setCatalogOpen(o => !o)}
                className="text-[10px] font-bold text-[#1a3a6b] hover:underline flex items-center gap-1"
              >
                <i className={`ph-bold ${catalogOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                <span>{catalogOpen ? 'Cerrar catálogo' : 'Del catálogo Tienda'}</span>
              </button>
            </div>

            {catalogOpen && (
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg p-2 space-y-1.5">
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={e => setCatalogSearch(e.target.value)}
                  placeholder="Buscar objeto o servicio (ej. Cerveza, Espada, Poción)..."
                  className="w-full text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                />
                <div className="max-h-32 overflow-y-auto custom-scrollbar flex flex-wrap gap-1">
                  {catalogMatches.map((it, i) => (
                    <button
                      key={`${it.name}-${i}`}
                      type="button"
                      onClick={() => addCatalogItem(it)}
                      className="text-[10px] px-2 py-0.5 rounded bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/30 inline-flex items-center gap-1"
                    >
                      <i className="ph-bold ph-plus text-[9px] text-[#1a5c2a]"></i>
                      <span>{it.name}</span>
                      <span className="text-[#8b6914] font-bold">{formatCopperPrice(it.basePrice)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick custom item add */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomItem(); } }}
                placeholder="Nuevo ítem a la venta..."
                className="flex-1 text-[11px] bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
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

            {merchantItems.length > 0 && (
              <div className="flex flex-col gap-1 max-h-40 overflow-y-auto custom-scrollbar">
                {merchantItems.map(it => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 bg-[#faf4e8] border border-[#8b6914]/25 rounded-lg px-2 py-1 text-[11px]"
                  >
                    <span className="font-semibold text-[#2c1a0e] truncate flex-1">{it.title}</span>
                    <input
                      type="text"
                      value={it.price || ''}
                      onChange={e => updateItemPrice(it.id, e.target.value)}
                      className="w-20 text-center text-[10.5px] font-bold bg-white/80 border border-[#8b6914]/30 rounded px-1 py-0.5 text-[#8b6914]"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c]"
                      title="Quitar ítem"
                    >
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

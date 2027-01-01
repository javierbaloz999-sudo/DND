import { useState, lazy, Suspense } from 'react';
import { generateId } from '../../utils/index.jsx';
import { cpToCoins, formatCpSummary } from '../../hooks/usePartyTreasury.js';
import { ItemRpgIcon, getItemRarityStyle } from '../../utils/itemIcons.jsx';
import { buildCreatureWeaponFromResource } from '../../utils/generalResourcesStore.js';

const Open5eItemPickerModal = lazy(() => import('../Open5eItemPickerModal.jsx'));

const getItemQty = (it) => Math.max(1, Number(it?.quantity ?? it?.qty) || 1);

const normalizeItemForContainer = (raw) => ({
  id: generateId(),
  name: raw.name,
  quantity: getItemQty(raw),
  qty: getItemQty(raw),
  value: raw.value || 0,
  price: raw.price || '',
  weight: raw.weight || 0,
  category: raw.category || 'Equipo',
  itemCategory: raw.itemCategory || raw.category || 'Equipo',
  description: raw.description || '',
  rarity: raw.rarity || '',
  icon: raw.icon || '',
  ...(raw.isWeapon
    ? {
        isWeapon: true,
        weaponDmg: raw.weaponDmg || '',
        weaponExtraDmg: raw.weaponExtraDmg || '',
        weaponCategory: raw.weaponCategory || 'melee',
        weaponProficiency: raw.weaponProficiency || 'martial',
        weaponHitStat: raw.weaponHitStat || 'str',
        weaponMastery: raw.weaponMastery || '',
        weaponRange: raw.weaponRange || '',
        weaponMagicBonus: raw.weaponMagicBonus || 0,
      }
    : {}),
});

/**
 * Compact BG3-style mini-backpack modal for Chests, Crates, and Loot Sacks.
 * Supports:
 * - DM adding free-text items OR picking from the full item catalog (Open5e / PHB / custom).
 * - Bidirectional transfer between a PJ's backpack and the container (both in DM mode and Player mode).
 * - Coins strip (ORO / PLATA / COBRE) with one-click take for players.
 */
export default function VttContainerModal({
  prop,
  meta,
  isDm = true,
  activeCreature = null,
  playerCreatures = [],
  canEditCreature = true,
  onSaveContents,
  onUpdateCreature = null,
  onAddPartyCoins = null,
  onClose,
}) {
  const contents = prop.contents && typeof prop.contents === 'object' ? prop.contents : {};
  const items = Array.isArray(contents.items) ? contents.items : [];
  const gp = Number(contents.gold) || 0;
  const sp = Number(contents.silver) || 0;
  const cp = Number(contents.copper) || 0;
  const lockDc = Number(prop.lockedDc ?? meta.lockedDc) || 0;
  const isLocked = Boolean(!prop.unlocked && (prop.isLocked || lockDc > 0));

  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState(1);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [selectedPjId, setSelectedPjId] = useState(() => activeCreature?.id || playerCreatures[0]?.id || '');
  const [showBackpack, setShowBackpack] = useState(!isDm);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(prev => (prev === msg ? '' : prev)), 2400);
  };

  const targetCreature = isDm
    ? (playerCreatures.find(c => c.id === selectedPjId) || activeCreature || null)
    : activeCreature;

  const pjItems = Array.isArray(targetCreature?.items) ? targetCreature.items : [];
  const canTransfer = Boolean(targetCreature && onUpdateCreature && canEditCreature);

  const patchContents = (patch) => {
    const nextContents = {
      items,
      gold: gp,
      silver: sp,
      copper: cp,
      ...patch,
    };
    const nowEmpty = (nextContents.items?.length || 0) === 0 && !nextContents.gold && !nextContents.silver && !nextContents.copper;
    onSaveContents?.({
      contents: nextContents,
      opened: nowEmpty,
    });
  };

  const handleAddItem = (e) => {
    e?.preventDefault();
    const trimmed = newItemName.trim();
    if (!trimmed) return;
    const qty = Math.max(1, parseInt(newItemQty, 10) || 1);
    patchContents({
      items: [
        ...items,
        normalizeItemForContainer({ name: trimmed, quantity: qty }),
      ],
    });
    setNewItemName('');
    setNewItemQty(1);
  };

  const handleAddFromCatalog = (importedItems) => {
    const next = [...items];
    for (const raw of importedItems) {
      const qty = Math.max(1, Number(raw.quantity) || 1);
      const idx = next.findIndex(
        x => (x.name || '').toLowerCase() === (raw.name || '').toLowerCase()
          && (x.rarity || '') === (raw.rarity || '')
      );
      if (idx >= 0) {
        const nextQty = getItemQty(next[idx]) + qty;
        next[idx] = { ...next[idx], quantity: nextQty, qty: nextQty };
      } else {
        next.push(normalizeItemForContainer({ ...raw, quantity: qty }));
      }
    }
    patchContents({ items: next });
    showToast(`+${importedItems.length} ${importedItems.length === 1 ? 'objeto añadido' : 'objetos añadidos'} del catálogo.`);
  };

  const handleRemoveItem = (id) => {
    patchContents({ items: items.filter(it => it.id !== id) });
  };

  // Move 1 stack from container -> PJ backpack (and auto-equip weapons into Combat tab)
  const handleTakeToBackpack = (item) => {
    if (!canTransfer) return;
    const qty = getItemQty(item);
    const nextPjItems = [...pjItems];
    const matchIdx = nextPjItems.findIndex(
      x => (x.name || '').toLowerCase() === (item.name || '').toLowerCase()
        && (x.rarity || '') === (item.rarity || '')
    );
    let takenItemId;
    if (matchIdx >= 0) {
      takenItemId = nextPjItems[matchIdx].id;
      const nextQty = getItemQty(nextPjItems[matchIdx]) + qty;
      nextPjItems[matchIdx] = { ...nextPjItems[matchIdx], quantity: nextQty, qty: nextQty };
    } else {
      const normalized = normalizeItemForContainer(item);
      takenItemId = normalized.id;
      nextPjItems.push(normalized);
    }
    const creaturePatch = { items: nextPjItems };
    const builtWeapon = buildCreatureWeaponFromResource(item);
    if (builtWeapon) {
      const curWeapons = Array.isArray(targetCreature.weapons) ? targetCreature.weapons : [];
      if (!curWeapons.some(w => (w.name || '').toLowerCase() === (builtWeapon.name || '').toLowerCase())) {
        creaturePatch.weapons = [...curWeapons, { ...builtWeapon, id: generateId(), sourceItemId: takenItemId }];
      }
    }
    onUpdateCreature(targetCreature.id, creaturePatch);
    patchContents({ items: items.filter(it => it.id !== item.id) });
    showToast(`${targetCreature.name} tomó "${item.name}".`);
  };

  // Move 1 stack from PJ backpack -> container (enforcing optional slots/weight limits & clearing ghost weapon)
  const handleDepositFromBackpack = (item, idx) => {
    if (!canTransfer) return;
    const qty = getItemQty(item);
    const maxSlots = Number(prop.containerMaxSlots) || 0;
    const maxWeight = Number(prop.containerMaxWeight) || 0;
    const curWeight = items.reduce((sum, it) => sum + (Number(it.weight) || 0) * getItemQty(it), 0);
    const nextContainer = [...items];
    const matchIdx = nextContainer.findIndex(
      x => (x.name || '').toLowerCase() === (item.name || '').toLowerCase()
        && (x.rarity || '') === (item.rarity || '')
    );
    if (maxSlots > 0 && matchIdx < 0 && items.length >= maxSlots) {
      showToast(`Contenedor lleno (${items.length}/${maxSlots} espacios).`);
      return;
    }
    const addedWeight = (Number(item.weight) || 0) * qty;
    if (maxWeight > 0 && curWeight + addedWeight > maxWeight) {
      showToast(`Excede el peso máximo del contenedor (${maxWeight} lb).`);
      return;
    }
    if (matchIdx >= 0) {
      const nextQty = getItemQty(nextContainer[matchIdx]) + qty;
      nextContainer[matchIdx] = { ...nextContainer[matchIdx], quantity: nextQty, qty: nextQty };
    } else {
      nextContainer.push(normalizeItemForContainer(item));
    }
    const nextPjItems = pjItems.filter((_, i) => i !== idx);
    const creaturePatch = { items: nextPjItems };
    if (Array.isArray(targetCreature.weapons) && item.id) {
      const filteredWeapons = targetCreature.weapons.filter(w => w?.sourceItemId !== item.id);
      if (filteredWeapons.length !== targetCreature.weapons.length) {
        creaturePatch.weapons = filteredWeapons;
      }
    }
    onUpdateCreature(targetCreature.id, creaturePatch);
    patchContents({ items: nextContainer });
    showToast(`Guardaste "${item.name}" en el contenedor.`);
  };

  const handleTakeCoins = () => {
    if (!canTransfer || (!gp && !sp && !cp)) return;
    onUpdateCreature(targetCreature.id, {
      gold: (Number(targetCreature.gold) || 0) + gp,
      silver: (Number(targetCreature.silver) || 0) + sp,
      copper: (Number(targetCreature.copper) || 0) + cp,
    });
    patchContents({ gold: 0, silver: 0, copper: 0 });
    const parts = [];
    if (gp) parts.push(`${gp} po`);
    if (sp) parts.push(`${sp} pp`);
    if (cp) parts.push(`${cp} pc`);
    showToast(`${targetCreature.name} tomó ${parts.join(', ')}.`);
  };

  const handleSendCoinsToParty = () => {
    if (!onAddPartyCoins || !hasCoins) return;
    const note = `Contenedor: ${displayTitle}`;
    if (gp > 0) onAddPartyCoins('gold', gp, note);
    if (sp > 0) onAddPartyCoins('silver', sp, note);
    if (cp > 0) onAddPartyCoins('copper', cp, note);
    patchContents({ gold: 0, silver: 0, copper: 0 });
    const parts = [];
    if (gp) parts.push(`${gp} po`);
    if (sp) parts.push(`${sp} pp`);
    if (cp) parts.push(`${cp} pc`);
    showToast(`Enviado ${parts.join(', ')} a la Bolsa de la Party.`);
  };

  const handleSplitCoins = () => {
    if (!onUpdateCreature || playerCreatures.length === 0 || !hasCoins) return;
    const totalCp = gp * 100 + sp * 10 + cp;
    const count = playerCreatures.length;
    const perCp = Math.floor(totalCp / count);
    if (perCp <= 0) {
      showToast('No alcanza para repartir entre todos los PJ.');
      return;
    }
    const share = cpToCoins(perCp);
    const remCp = totalCp - perCp * count;
    for (const pj of playerCreatures) {
      onUpdateCreature(pj.id, {
        gold: (Number(pj.gold) || 0) + share.gold,
        silver: (Number(pj.silver) || 0) + share.silver,
        copper: (Number(pj.copper) || 0) + share.copper,
      });
    }
    patchContents({ gold: 0, silver: 0, copper: remCp });
    showToast(
      `Repartido ${formatCpSummary(perCp)} a cada PJ (${count})${remCp > 0 ? ` · Sobran ${remCp} pc` : ''}.`
    );
  };

  const totalSlots = Math.max(8, Math.ceil((items.length + 1) / 4) * 4);
  const displayTitle = prop.title || meta.name;
  const hasCoins = gp > 0 || sp > 0 || cp > 0;
  const containerMaxSlots = Number(prop.containerMaxSlots) || 0;
  const containerMaxWeight = Number(prop.containerMaxWeight) || 0;
  const containerCurWeight = Math.round(items.reduce((sum, it) => sum + (Number(it.weight) || 0) * getItemQty(it), 0) * 10) / 10;

  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="fixed inset-0 z-[96] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-gradient-to-b from-[#23170e] via-[#1a110a] to-[#130c07] border-2 border-[#d4a84b]/65 shadow-[0_18px_48px_rgba(0,0,0,0.85)] overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#2a1a0e]/95 border-b border-[#8b6914]/45 flex items-center gap-3 flex-shrink-0">
          <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-9 h-9 flex-shrink-0 drop-shadow" />
          <div className="min-w-0 flex-1">
            <div className="font-cinzel font-bold text-sm truncate">{displayTitle}</div>
            <div className="text-[10px] text-[#c9a96e] flex items-center gap-2 flex-wrap">
              <span>{items.length}{containerMaxSlots > 0 ? `/${containerMaxSlots}` : ''} {items.length === 1 && !containerMaxSlots ? 'objeto' : (containerMaxSlots > 0 ? 'esp.' : 'objetos')}</span>
              {containerMaxWeight > 0 && <span className="font-mono text-[#d4a84b]">· {containerCurWeight}/{containerMaxWeight} lb</span>}
              {isLocked && <span className="text-[#fbbf24] font-mono">· 🔒{lockDc > 0 && isDm ? ` CD ${lockDc}` : ' Cerrado'}</span>}
              {prop.opened && <span className="text-[#a08060]">· Vacío</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#c9a96e] hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        {/* Locked state for players */}
        {isLocked && !isDm ? (
          <div className="p-6 text-center space-y-2">
            <i className="ph-bold ph-lock text-3xl text-[#fbbf24]"></i>
            <div className="font-cinzel font-bold text-sm">Cerrado con llave</div>
            <div className="text-xs text-[#c9a96e]">Requiere prueba de Herramientas de ladrón (o la llave correspondiente) para abrirse.</div>
          </div>
        ) : (
          <div className="p-3.5 space-y-3 overflow-y-auto custom-scrollbar flex-1 min-h-0">
            {/* DM unlock bar */}
            {isLocked && isDm && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#451a03]/70 border border-[#f59e0b]/45 text-[11px]">
                <span className="text-[#fde68a] font-bold">🔒 Cerrado (CD {lockDc})</span>
                <button
                  type="button"
                  onClick={() => onSaveContents?.({ unlocked: true })}
                  className="px-2 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e8c36c] text-[#1a0e05] font-bold text-[10px]"
                >
                  Desbloquear
                </button>
              </div>
            )}

            {/* Coins strip */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'gold',   lbl: 'ORO',   val: gp, color: 'text-[#fbbf24]', dot: '#fbbf24' },
                  { key: 'silver', lbl: 'PLATA', val: sp, color: 'text-[#cbd5e1]', dot: '#cbd5e1' },
                  { key: 'copper', lbl: 'COBRE', val: cp, color: 'text-[#fb923c]', dot: '#c26d3c' },
                ].map(c => (
                  <div key={c.key} className="rounded-lg bg-black/35 border border-[#8b6914]/35 px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                    <span className="flex items-center gap-1.5 text-[9.5px] font-cinzel font-bold text-[#c9a96e]">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.dot }} />
                      {c.lbl}
                    </span>
                    {isDm ? (
                      <input
                        type="number"
                        min="0"
                        value={c.val}
                        onChange={e => patchContents({ [c.key]: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                        className={`w-12 text-right bg-transparent font-mono font-black text-xs focus:outline-none ${c.color}`}
                      />
                    ) : (
                      <span className={`font-mono font-black text-xs ${c.color}`}>{c.val}</span>
                    )}
                  </div>
                ))}
              </div>
              {hasCoins && (isDm ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleSendCoinsToParty}
                    disabled={!onAddPartyCoins}
                    className="py-1.5 px-2 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] disabled:opacity-45 border border-[#d4a84b]/60 text-[#fde68a] text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    title="Enviar todas las monedas a la Bolsa Común de la Party"
                  >
                    <i className="ph-bold ph-users-three"></i>
                    Mandar a party
                  </button>
                  <button
                    type="button"
                    onClick={handleSplitCoins}
                    disabled={!onUpdateCreature || playerCreatures.length === 0}
                    className="py-1.5 px-2 rounded-lg bg-[#3b2814] hover:bg-[#52381c] disabled:opacity-45 border border-[#d4a84b]/55 text-[#f5d07a] text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    title={`Repartir equitativamente entre ${playerCreatures.length} PJ`}
                  >
                    <i className="ph-bold ph-coins"></i>
                    Repartir ({playerCreatures.length})
                  </button>
                </div>
              ) : (canTransfer && (
                <button
                  type="button"
                  onClick={handleTakeCoins}
                  className="w-full py-1 rounded-lg bg-[#3b2814] hover:bg-[#52381c] border border-[#d4a84b]/50 text-[#fde68a] text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <i className="ph-bold ph-coins"></i>
                  Tomar monedas para {targetCreature.name}
                </button>
              )))}
            </div>

            {/* Mini-backpack slot grid */}
            <div className="grid grid-cols-4 gap-1.5">
              {Array.from({ length: totalSlots }).map((_, idx) => {
                const it = items[idx];
                if (!it) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="h-16 rounded-xl bg-black/28 border border-dashed border-[#8b6914]/22 flex items-center justify-center"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#8b6914]/20" />
                    </div>
                  );
                }
                const qty = getItemQty(it);
                const rarityStyle = getItemRarityStyle(it.rarity);
                return (
                  <div
                    key={it.id}
                    title={`${it.name}${qty > 1 ? ` ×${qty}` : ''}${it.rarity ? ` (${it.rarity})` : ''}${it.description ? `\n${it.description}` : ''}`}
                    className="relative h-[74px] rounded-xl bg-gradient-to-b from-[#2f2014] to-[#1a110a] border p-1.5 flex flex-col items-center justify-center text-center shadow-inner group transition-transform hover:scale-[1.03]"
                    style={{
                      borderColor: rarityStyle?.border || 'rgba(212, 168, 75, 0.45)',
                      boxShadow: rarityStyle?.glow ? `inset 0 0 12px ${rarityStyle.glow}, 0 2px 6px rgba(0,0,0,0.45)` : undefined,
                    }}
                  >
                    <div className="mb-0.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                      <ItemRpgIcon item={it} size={24} />
                    </div>
                    <span
                      className="text-[9px] font-bold leading-tight line-clamp-2 w-full"
                      style={{ color: rarityStyle?.text || '#f2e0b6' }}
                    >
                      {it.name}
                    </span>
                    {qty > 1 && (
                      <span className="absolute top-1 left-1 px-1 rounded bg-black/75 border border-[#8b6914]/50 text-[8.5px] font-mono font-black text-[#fde68a]">
                        ×{qty}
                      </span>
                    )}
                    {isDm && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(it.id)}
                        title="Eliminar del contenedor"
                        className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-4 h-4 rounded bg-[#7f1d1d]/90 text-white text-[9px] flex items-center justify-center transition-opacity"
                      >
                        <i className="ph-bold ph-x"></i>
                      </button>
                    )}
                    {canTransfer && (
                      <button
                        type="button"
                        onClick={() => handleTakeToBackpack(it)}
                        title={`Mover a la mochila de ${targetCreature.name}`}
                        className="opacity-0 group-hover:opacity-100 absolute inset-x-1 bottom-1 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5be66] text-[#1a0e05] text-[8.5px] font-black leading-none transition-opacity"
                      >
                        Tomar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Description / flavor note if set */}
            {(prop.message || meta.defaultMessage) && (
              <div className="text-[10.5px] italic text-[#cbb38c] bg-black/25 border border-[#8b6914]/20 rounded-lg px-2.5 py-1.5 leading-snug">
                {prop.message ?? meta.defaultMessage}
              </div>
            )}

            {toast && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#14532d]/80 border border-[#4ade80]/40 text-[#dcfce7] text-[10.5px] font-bold text-center">
                {toast}
              </div>
            )}

            {/* DM: Add from Catalog + Quick free-text add */}
            {isDm && (
              <div className="space-y-2 pt-2 border-t border-[#8b6914]/30">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] border border-[#c9a227]/60 text-[#f5d07a] text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    title="Añadir objetos creados, del PHB o de Open5e"
                  >
                    <i className="ph-fill ph-treasure-chest text-xs"></i>
                    Añadir del catálogo
                  </button>
                  {canTransfer && (
                    <button
                      type="button"
                      onClick={() => setShowBackpack(v => !v)}
                      className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                        showBackpack
                          ? 'bg-[#d4a84b]/20 border-[#d4a84b]/70 text-[#fde68a]'
                          : 'bg-[#1a1109] hover:bg-[#2c1c0f] border-[#8b6914]/45 text-[#c9a96e]'
                      }`}
                      title="Intercambiar objetos con la mochila de un PJ"
                    >
                      <i className="ph-bold ph-backpack text-xs"></i>
                      Mochila PJ
                    </button>
                  )}
                </div>

                <form onSubmit={handleAddItem} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newItemName}
                    onChange={e => setNewItemName(e.target.value)}
                    placeholder="Añadir objeto rápido (ej. Llave oxidada)…"
                    className="flex-1 min-w-0 rounded-lg bg-[#120b06] border border-[#8b6914]/45 px-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none focus:border-[#d4a84b]"
                  />
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={newItemQty}
                    onChange={e => setNewItemQty(e.target.value)}
                    className="w-12 text-center rounded-lg bg-[#120b06] border border-[#8b6914]/45 px-1 py-1.5 text-xs font-mono text-[#f2e0b6]"
                    title="Cantidad"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be66] text-[#1a0e05] font-bold text-xs flex-shrink-0"
                  >
                    + Añadir
                  </button>
                </form>
              </div>
            )}

            {/* Bidirectional Backpack section (PJ mode always, DM mode toggleable) */}
            {canTransfer && showBackpack && (
              <div className="space-y-2 pt-2 border-t border-[#8b6914]/30">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-cinzel font-bold text-[#e5be66]">
                    <i className="ph-bold ph-backpack text-sm"></i>
                    <span>Mochila</span>
                  </div>
                  {isDm && playerCreatures.length > 1 ? (
                    <select
                      value={targetCreature?.id || ''}
                      onChange={e => setSelectedPjId(e.target.value)}
                      className="rounded-md bg-[#120b06] border border-[#8b6914]/50 px-2 py-0.5 text-[10.5px] text-[#f2e0b6] focus:outline-none"
                    >
                      {playerCreatures.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[10px] text-[#c9a96e] font-bold truncate max-w-[180px]">
                      {targetCreature?.name}
                    </span>
                  )}
                </div>

                {pjItems.length === 0 ? (
                  <div className="text-[10.5px] text-[#8b7355] italic bg-black/25 rounded-lg px-2.5 py-2 text-center">
                    La mochila está vacía.
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                    {pjItems.map((it, idx) => {
                      const qty = getItemQty(it);
                      return (
                        <div
                          key={it.id || `${it.name}-${idx}`}
                          className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#140d07] border border-[#8b6914]/30 hover:border-[#d4a84b]/55 transition-colors"
                        >
                          <div className="flex-shrink-0">
                            <ItemRpgIcon item={it} size={18} />
                          </div>
                          <span className="text-[11px] text-[#f2e0b6] truncate flex-1">
                            {it.name}
                            {qty > 1 && <span className="ml-1 text-[9.5px] text-[#fde68a] font-mono">×{qty}</span>}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDepositFromBackpack(it, idx)}
                            className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#4a2e16] border border-[#8b6914]/55 text-[#f5d07a] text-[9.5px] font-bold inline-flex items-center gap-1 flex-shrink-0"
                            title="Guardar este objeto en el contenedor"
                          >
                            <i className="ph-bold ph-arrow-up"></i> Guardar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {catalogOpen && (
        <Suspense fallback={null}>
          <Open5eItemPickerModal
            title={`Añadir objetos a ${displayTitle}`}
            showForSaleOption={false}
            onSelectMany={handleAddFromCatalog}
            onClose={() => setCatalogOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

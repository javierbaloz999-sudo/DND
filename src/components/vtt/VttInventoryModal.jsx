import { useState, useEffect, lazy, Suspense } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import ItemSlotGrid from '../ItemSlotGrid.jsx';
import { generateId } from '../../utils/index.jsx';
import { rollDice } from '../../utils/dice.js';
import { emitVttVfx } from './VttEffectsOverlay.jsx';
import { formatCoinsSummary } from '../../hooks/usePartyTreasury.js';
import { NPC_BACKPACK_PRESETS } from '../../data/npcBackpackPresets.js';
import {
  getUnifiedCreatureItems,
  priceStringToGold,
  isItemEquippedAsWeapon,
  buildToggleWeaponEquipPatch,
} from '../../utils/merchantInventory.js';

function parsePotionHealDice(item) {
  const txt = `${item?.name || ''} ${item?.description || ''}`;
  const m = txt.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)/i);
  if (m) return m[1].replace(/\s+/g, '');
  const low = txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/suprem/.test(low)) return '10d4+20';
  if (/superior/.test(low)) return '8d4+8';
  if (/mayor|greater/.test(low)) return '4d4+4';
  return '2d4+2';
}

const Open5eItemPickerModal = lazy(() => import('../Open5eItemPickerModal.jsx'));

const COIN_FIELDS = [
  { key: 'gold', label: 'Oro', abbr: 'po', color: '#f5d07a', border: '#c9a227' },
  { key: 'silver', label: 'Plata', abbr: 'pp', color: '#e2e8f0', border: '#94a3b8' },
  { key: 'copper', label: 'Cobre', abbr: 'pc', color: '#fdba74', border: '#c2410c' },
];

/**
 * Quick VTT modal for DM access to any PJ's Purse + Backpack or any NPC's Backpack
 * without leaving the tactical map.
 */
export default function VttInventoryModal({
  creature,
  initialTab = 'bag', // 'bag' | 'purse'
  isPlayerView = false,
  transferTargets = [],
  onTransferItem = null,
  onApplyHpChange = null,
  onSendLogEntry = null,
  onUpdateCreature,
  onClose,
}) {
  const isPlayer = creature?.type === 'player';
  const [tab, setTab] = useState(() => (isPlayer && initialTab === 'purse' ? 'purse' : 'bag'));
  const [addingItem, setAddingItem] = useState(false);
  const [kitsOpen, setKitsOpen] = useState(false);
  const [kitFilter, setKitFilter] = useState('all'); // 'all' | 'loot' | 'shop'
  const [kitReplaceMode, setKitReplaceMode] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [transferToast, setTransferToast] = useState('');
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState(1);
  const [newValue, setNewValue] = useState('');
  const [newRarity, setNewRarity] = useState('');
  const [newForSale, setNewForSale] = useState(() => Boolean(creature?.isMerchant));

  // Quick coin +/- delta helper
  const [deltaAmount, setDeltaAmount] = useState('');
  const [deltaCoin, setDeltaCoin] = useState('gold');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!creature) return null;

  const unifiedItems = getUnifiedCreatureItems(creature);
  const forSaleCount = unifiedItems.filter(it => it?.forSale).length;

  const handleUpdateItem = (itemId, field, value) => {
    const nextItems = unifiedItems.map(it =>
      it.id !== itemId ? it : { ...it, [field]: value }
    );
    const patch = { items: nextItems, merchantItems: [] };
    if (field === 'forSale' && value && !creature.isMerchant) {
      patch.isMerchant = true;
    }
    onUpdateCreature(creature.id, patch);
  };

  const handleRemoveItem = (itemId) => {
    const nextItems = unifiedItems.filter(it => it.id !== itemId);
    onUpdateCreature(creature.id, { items: nextItems, merchantItems: [] });
  };

  const handleConsumeItem = (item) => {
    if (!item) return;
    const curQty = Math.max(1, Number(item.quantity ?? item.qty ?? 1) || 1);
    const nextItems = curQty <= 1
      ? unifiedItems.filter(it => it.id !== item.id)
      : unifiedItems.map(it => (it.id !== item.id ? it : { ...it, quantity: curQty - 1 }));
    onUpdateCreature(creature.id, { items: nextItems, merchantItems: [] });

    const isHealingPotion = /poci[oó]n.*cur|healing\s*potion|elixir.*cur|b[aá]lsamo.*cur/i.test(`${item.name || ''} ${item.description || ''}`);
    if (isHealingPotion) {
      const diceExpr = parsePotionHealDice(item);
      rollDice(
        diceExpr,
        `Beber ${item.name} — ${creature.name}`,
        (total) => {
          const healAmt = Math.max(1, Number(total) || 1);
          if (typeof onApplyHpChange === 'function') {
            onApplyHpChange(creature.id, false, healAmt);
          } else {
            const nextHp = Math.min(creature.maxHp || 0, (creature.currentHp || 0) + healAmt);
            onUpdateCreature(creature.id, { currentHp: nextHp });
          }
          window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
            detail: { creatureId: creature.id, kind: 'bonus' },
          }));
          emitVttVfx({ kind: 'heal', targetId: creature.id });
          window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
            detail: { creatureId: creature.id, text: `+${healAmt} PG`, tone: 'heal' },
          }));
          onSendLogEntry?.({
            id: `pot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'chat',
            name: creature.name || 'PJ',
            text: `🧪 ${creature.name} bebe **${item.name}** (${diceExpr}) → **+${healAmt} PG** (Acción Adicional).`,
            ts: Date.now(),
          });
          setTransferToast(`${creature.name} bebe ${item.name} (+${healAmt} PG)`);
          setTimeout(() => setTransferToast(''), 3000);
        },
        null,
        { force: true, skipLog: true }
      );
      return;
    }

    onSendLogEntry?.({
      id: `use_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: creature.name || 'PJ',
      text: `🎒 ${creature.name} usa **${item.name}**.`,
      ts: Date.now(),
    });
    setTransferToast(`Consumido: ${item.name}`);
    setTimeout(() => setTransferToast(''), 2500);
  };

  const handleAddItem = (e) => {
    e?.preventDefault();
    if (!newName.trim()) return;
    const valGold = priceStringToGold(newValue);
    const priceStr = newValue.trim()
      ? (/[a-z]/i.test(newValue) ? newValue.trim() : `${valGold} po`)
      : '';
    const item = {
      id: generateId(),
      name: newName.trim(),
      quantity: Math.max(1, parseInt(newQty, 10) || 1),
      value: valGold,
      price: priceStr,
      weight: 0,
      description: '',
      rarity: newRarity,
      forSale: !isPlayer && Boolean(newForSale),
    };
    const patch = {
      items: [...unifiedItems, item],
      merchantItems: [],
    };
    if (!isPlayer && newForSale && !creature.isMerchant) {
      patch.isMerchant = true;
    }
    onUpdateCreature(creature.id, patch);
    setNewName('');
    setNewQty(1);
    setNewValue('');
    setNewRarity('');
    setAddingItem(false);
  };

  const handleApplyPresetKit = (preset) => {
    if (!preset) return;
    const markForSale = !isPlayer && Boolean(preset.defaultForSale);
    const baseList = kitReplaceMode ? [] : [...unifiedItems];

    for (const raw of preset.items) {
      const qty = Math.max(1, Number(raw.quantity) || 1);
      const matchIdx = baseList.findIndex(
        x => (x.name || '').toLowerCase() === (raw.name || '').toLowerCase()
          && (x.rarity || '') === (raw.rarity || '')
          && Boolean(x.forSale) === markForSale
      );
      if (matchIdx >= 0) {
        baseList[matchIdx] = {
          ...baseList[matchIdx],
          quantity: (Number(baseList[matchIdx].quantity) || 1) + qty,
        };
      } else {
        baseList.push({
          ...raw,
          id: generateId(),
          quantity: qty,
          itemCategory: raw.category || 'Equipo',
          rarity: raw.rarity || '',
          ...(markForSale ? { forSale: true } : {}),
        });
      }
    }

    const patch = { items: baseList, merchantItems: [] };
    if (markForSale && !creature.isMerchant) {
      patch.isMerchant = true;
    }
    onUpdateCreature(creature.id, patch);
    setKitsOpen(false);
    setTransferToast(
      `${kitReplaceMode ? 'Mochila reemplazada' : 'Kit añadido'}: ${preset.name} (${preset.items.length} tipos${markForSale ? ' · En venta' : ''})`
    );
    setTimeout(() => setTransferToast(''), 3000);
  };

  const handleCoinChange = (coinKey, nextVal) => {
    const num = Math.max(0, parseInt(nextVal, 10) || 0);
    onUpdateCreature(creature.id, { [coinKey]: num });
  };

  const handleCoinDelta = (sign) => {
    const amt = Math.max(0, parseInt(deltaAmount, 10) || 0);
    if (!amt) return;
    const current = Math.max(0, parseInt(creature[deltaCoin], 10) || 0);
    const next = Math.max(0, current + sign * amt);
    onUpdateCreature(creature.id, { [deltaCoin]: next });
    setDeltaAmount('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mochila de ${creature.name}`}
      className="fixed inset-0 z-[74] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-[#18110c] border-2 border-[#c9a227]/65 shadow-2xl flex flex-col overflow-hidden text-[#f3ead8]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#26190f] via-[#1d140c] to-[#26190f] border-b border-[#8b6914]/45 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {creature.token ? (
              <TokenAvatar
                token={creature.token}
                tokenFrame={creature.tokenFrame || 'auto'}
                tokenMode={creature.tokenMode || 'circle'}
                creatureType={creature.type}
                name={creature.name}
                size="sm"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#3d2512] border-2 border-[#c9a227]/60 flex items-center justify-center text-[#f5d07a] font-cinzel font-bold text-xs flex-shrink-0">
                {(creature.name || '?').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-cinzel font-bold text-base text-[#f5d07a] truncate">
                {creature.name}
              </h3>
              <div className="text-[10.5px] text-[#c9a96e] flex items-center gap-2">
                <span>{isPlayer ? 'Personaje Jugador' : 'PNJ / Criatura'}</span>
                <span>·</span>
                <span>{unifiedItems.length} objetos</span>
                {isPlayer && (
                  <>
                    <span>·</span>
                    <span className="text-[#fde68a] font-semibold">{formatCoinsSummary(creature)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {!isPlayer && (creature.isMerchant || forSaleCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: creature.id } }));
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#2a1d0c] hover:bg-[#3d2910] border border-[#c9a227]/60 text-[#f5d07a] text-[11px] font-bold flex items-center gap-1 transition-colors"
                title="Abrir tienda visual estilo BG3"
              >
                <i className="ph-fill ph-storefront text-xs"></i>
                <span>Tienda ({forSaleCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/40 text-[#e8d4a8] flex items-center justify-center transition-colors"
              title="Cerrar"
            >
              <i className="ph-bold ph-x text-sm"></i>
            </button>
          </div>
        </div>

        {/* Tabs (for PJs: Mochila + Monedero) */}
        {isPlayer && (
          <div className="px-4 pt-2.5 pb-1.5 bg-[#140e0a] border-b border-[#8b6914]/25 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('bag')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                tab === 'bag'
                  ? 'bg-[#c9a227]/20 text-[#f5d07a] border-[#c9a227]/70'
                  : 'bg-[#1e150e] text-[#c9a96e] border-[#8b6914]/30 hover:text-white'
              }`}
            >
              <i className="ph-fill ph-backpack text-sm"></i>
              <span>Mochila ({unifiedItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('purse')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                tab === 'purse'
                  ? 'bg-[#c9a227]/20 text-[#f5d07a] border-[#c9a227]/70'
                  : 'bg-[#1e150e] text-[#c9a96e] border-[#8b6914]/30 hover:text-white'
              }`}
            >
              <i className="ph-fill ph-coins text-sm"></i>
              <span>Monedero</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 custom-scrollbar">
          {tab === 'purse' && isPlayer ? (
            <div className="space-y-4">
              {/* 3 Coin Cards (po / pp / pc) */}
              <div className="grid grid-cols-3 gap-2.5">
                {COIN_FIELDS.map(c => {
                  const val = Math.max(0, parseInt(creature[c.key], 10) || 0);
                  return (
                    <div
                      key={c.key}
                      className="rounded-xl p-3 bg-[#120c08] border flex flex-col items-center gap-2"
                      style={{ borderColor: `${c.border}66` }}
                    >
                      <div className="text-[10px] uppercase font-bold tracking-wider" style={{ color: c.color }}>
                        {c.label} ({c.abbr})
                      </div>
                      {isPlayerView ? (
                        <div className="py-1 text-xl font-extrabold" style={{ color: c.color }}>
                          {val}
                        </div>
                      ) : (
                        <>
                          <input
                            type="number"
                            min="0"
                            value={val}
                            onChange={e => handleCoinChange(c.key, e.target.value)}
                            className="w-20 text-center bg-[#1e150e] border border-[#8b6914]/45 focus:border-[#f5d07a] rounded-lg py-1 text-lg font-extrabold focus:outline-none"
                            style={{ color: c.color }}
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCoinChange(c.key, Math.max(0, val - 1))}
                              className="w-6 h-6 rounded bg-[#3a1a1a] hover:bg-[#5a2424] text-[#fca5a5] font-bold text-xs"
                            >
                              −1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCoinChange(c.key, val + 1)}
                              className="w-6 h-6 rounded bg-[#163a20] hover:bg-[#1f552e] text-[#86efac] font-bold text-xs"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCoinChange(c.key, val + 10)}
                              className="px-1.5 h-6 rounded bg-[#163a20] hover:bg-[#1f552e] text-[#86efac] font-bold text-[10px]"
                            >
                              +10
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick Add / Subtract coins calculator (DM only) */}
              {!isPlayerView && (
              <div className="rounded-xl p-3 bg-[#1e150e] border border-[#8b6914]/35 flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] uppercase font-bold tracking-wider text-[#c9a96e]">
                  Ajuste rápido:
                </span>
                <input
                  type="number"
                  min="1"
                  value={deltaAmount}
                  onChange={e => setDeltaAmount(e.target.value)}
                  placeholder="Cantidad"
                  className="w-24 bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs font-bold text-[#f3ead8] focus:outline-none focus:border-[#f5d07a]"
                />
                <select
                  value={deltaCoin}
                  onChange={e => setDeltaCoin(e.target.value)}
                  className="bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs font-bold text-[#f3ead8] focus:outline-none"
                >
                  {COIN_FIELDS.map(c => (
                    <option key={c.key} value={c.key} className="bg-[#18110c]">
                      {c.label} ({c.abbr})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    disabled={!deltaAmount}
                    onClick={() => handleCoinDelta(1)}
                    className="px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#237a38] disabled:opacity-40 text-white text-xs font-bold"
                  >
                    + Sumar
                  </button>
                  <button
                    type="button"
                    disabled={!deltaAmount}
                    onClick={() => handleCoinDelta(-1)}
                    className="px-3 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#992424] disabled:opacity-40 text-white text-xs font-bold"
                  >
                    − Restar
                  </button>
                </div>
              </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Quick Add Item bar */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] uppercase font-bold tracking-wider text-[#c9a96e]">
                  {isPlayerView
                    ? 'Mochila del personaje (Vista PJ)'
                    : isPlayer
                      ? 'Mochila del personaje'
                      : 'Inventario del PNJ (clic en un slot para editar o marcar En venta)'}
                </span>
                {!isPlayerView && (
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => { setKitsOpen(v => !v); setAddingItem(false); }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                      kitsOpen
                        ? 'bg-[#d4a84b] border-[#f5d07a] text-[#1a0e05]'
                        : 'bg-[#2a1a0e] hover:bg-[#3d2512] border-[#c9a227]/60 text-[#f5d07a]'
                    }`}
                    title="Cargar una mochila preestablecida (Guardia, Herrero, Alquimista, Herbolario, Arcanista...)"
                  >
                    <i className="ph-fill ph-package text-xs"></i>
                    <span>Kits</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogOpen(true)}
                    className="px-2.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] border border-[#c9a227]/60 text-[#f5d07a] text-[11px] font-bold flex items-center gap-1 transition-colors"
                    title="Importar objetos desde el Catálogo Visual (PHB, Open5e o Packs)"
                  >
                    <i className="ph-fill ph-treasure-chest text-xs"></i>
                    <span>Catálogo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddingItem(v => !v); setKitsOpen(false); }}
                    className="px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#237a38] text-white text-[11px] font-bold flex items-center gap-1 transition-colors"
                  >
                    <i className={`ph-bold ${addingItem ? 'ph-x' : 'ph-plus'} text-xs`}></i>
                    <span>{addingItem ? 'Cancelar' : 'Manual'}</span>
                  </button>
                </div>
                )}
              </div>

              {/* Preset NPC Backpack Kits Picker */}
              {!isPlayerView && kitsOpen && (
                <div className="rounded-xl p-3 bg-[#140d08] border border-[#d4a84b]/55 space-y-2.5 shadow-xl">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-cinzel font-bold text-xs text-[#f5d07a]">
                        Mochilas Preestablecidas
                      </span>
                      <div className="inline-flex rounded-md bg-[#0d0805] border border-[#8b6914]/40 p-0.5 ml-1">
                        {[
                          { id: 'all', label: 'Todos' },
                          { id: 'loot', label: 'PNJ / Botín' },
                          { id: 'shop', label: 'Vendedores' },
                        ].map(f => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setKitFilter(f.id)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                              kitFilter === f.id
                                ? 'bg-[#d4a84b] text-[#1a0e05]'
                                : 'text-[#c9a96e] hover:text-white'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-md bg-[#0d0805] border border-[#8b6914]/40 p-0.5">
                        <button
                          type="button"
                          onClick={() => setKitReplaceMode(false)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${!kitReplaceMode ? 'bg-[#1a5c2a] text-white' : 'text-[#c9a96e]'}`}
                        >
                          Añadir
                        </button>
                        <button
                          type="button"
                          onClick={() => setKitReplaceMode(true)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${kitReplaceMode ? 'bg-[#7a1c1c] text-white' : 'text-[#c9a96e]'}`}
                        >
                          Reemplazar
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setKitsOpen(false)}
                        className="text-[#a08060] hover:text-white text-xs px-1"
                        title="Cerrar kits"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[250px] overflow-y-auto custom-scrollbar pr-0.5">
                    {NPC_BACKPACK_PRESETS.filter(p => kitFilter === 'all' || p.kind === kitFilter).map(preset => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPresetKit(preset)}
                        className="group text-left rounded-xl p-2.5 bg-gradient-to-b from-[#1e140c] to-[#120b07] hover:from-[#2c1c0f] hover:to-[#1a1008] border border-[#8b6914]/40 hover:border-[#f5d07a]/80 transition-all flex flex-col gap-1.5 shadow"
                      >
                        <div className="flex items-center gap-2">
                          <div
                            className="w-8 h-8 rounded-lg bg-[#0e0906] border border-[#8b6914]/50 flex items-center justify-center flex-shrink-0"
                          >
                            <i className={`ph-bold ${preset.icon} text-base`} style={{ color: preset.color }}></i>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-cinzel font-bold text-[11.5px] text-[#f5d07a] truncate group-hover:text-white">
                              {preset.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[9.5px] text-[#c9a96e]">
                              <span>{preset.items.length} objetos</span>
                              {preset.kind === 'shop' && !isPlayer && (
                                <span className="px-1.5 py-px rounded-full bg-[#1a5c2a]/50 border border-[#4ade80]/40 text-[#86efac] font-bold text-[8.5px]">
                                  Tienda
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <p className="text-[10px] text-[#b89b72] line-clamp-2 leading-snug">
                          {preset.summary}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!isPlayerView && addingItem && (
                <form
                  onSubmit={handleAddItem}
                  className="rounded-xl p-2.5 bg-[#1e150e] border border-[#c9a227]/45 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="Nombre (ej. Arco largo, Poción de curación...)"
                    className="flex-1 min-w-[160px] bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-2.5 py-1 text-xs text-[#f3ead8] focus:outline-none focus:border-[#f5d07a]"
                  />
                  <input
                    type="number"
                    min="1"
                    value={newQty}
                    onChange={e => setNewQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    title="Cantidad"
                    className="w-14 text-center bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-1.5 py-1 text-xs text-[#f3ead8]"
                  />
                  <input
                    type="text"
                    value={newValue}
                    onChange={e => setNewValue(e.target.value)}
                    placeholder="Precio (10 po)"
                    className="w-24 bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs text-[#f3ead8]"
                  />
                  <select
                    value={newRarity}
                    onChange={e => setNewRarity(e.target.value)}
                    className="bg-[#120c08] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs text-[#f3ead8]"
                  >
                    <option value="">Común</option>
                    <option value="Poco común">Poco común</option>
                    <option value="Raro">Raro</option>
                    <option value="Muy raro">Muy raro</option>
                    <option value="Legendario">Legendario</option>
                  </select>
                  {!isPlayer && (
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[#86efac] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newForSale}
                        onChange={e => setNewForSale(e.target.checked)}
                        className="accent-[#1a5c2a]"
                      />
                      <span>En venta</span>
                    </label>
                  )}
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-[#c9a227] hover:bg-[#dfb93a] text-[#1a0e05] text-xs font-bold"
                  >
                    Guardar
                  </button>
                </form>
              )}

              {transferToast && (
                <div className="px-3 py-1.5 rounded-lg bg-[#0c4a6e]/70 border border-[#38bdf8]/55 text-[#e0f2fe] text-xs font-bold flex items-center gap-2">
                  <i className="ph-bold ph-gift text-[#7dd3fc]"></i>
                  <span>{transferToast}</span>
                </div>
              )}

              {/* BG3 Slot Grid (8×4 dense carved sockets + side Inspector + Carry Weight) */}
              <ItemSlotGrid
                items={unifiedItems}
                splitLayout={true}
                maxWeightLb={isPlayer ? Math.max(15, (parseInt(creature.stats?.str, 10) || 10) * 15) : null}
                isPlayerView={isPlayerView}
                showPrice={!isPlayer && Boolean(creature.isMerchant)}
                canToggleForSale={!isPlayerView && !isPlayer}
                emptyLabel="Mochila vacía"
                isConsumable={(name) => /poci|potion|aceite|oil|venen|poison|pergamino|scroll|raci[oó]n|ant[ií]doto|bomba|vial/i.test(String(name || ''))}
                isWeaponEquipped={(item) => isItemEquippedAsWeapon(creature, item)}
                onToggleEquipWeapon={(item) => {
                  const patch = buildToggleWeaponEquipPatch(creature, item);
                  if (patch) onUpdateCreature(creature.id, patch);
                }}
                transferTargets={transferTargets}
                onTransferItem={onTransferItem ? ((item, toId, qty) => {
                  onTransferItem(creature.id, toId, item, qty);
                  const dest = transferTargets.find(t => t.id === toId);
                  setTransferToast(`Entregado: ${item.name}${qty > 1 ? ` ×${qty}` : ''} → ${dest?.name || 'PJ'}`);
                  setTimeout(() => setTransferToast(''), 2600);
                }) : null}
                onConsumeItem={handleConsumeItem}
                onUpdateItem={handleUpdateItem}
                onRemoveItem={handleRemoveItem}
              />
            </div>
          )}
        </div>
      </div>

      {catalogOpen && (
        <Suspense fallback={null}>
          <Open5eItemPickerModal
            title={`Importar objetos para ${creature.name}`}
            showForSaleOption={!isPlayer}
            defaultForSale={!isPlayer && Boolean(creature.isMerchant)}
            onSelectMany={(importedItems) => {
              const next = [...unifiedItems];
              let anyForSale = false;
              for (const item of importedItems) {
                const qty = Math.max(1, Number(item.quantity) || 1);
                const forSale = !isPlayer && Boolean(item.forSale);
                if (forSale) anyForSale = true;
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
                    ...(item.isWeapon
                      ? {
                          isWeapon: true,
                          weaponDmg: item.weaponDmg || '',
                          weaponExtraDmg: item.weaponExtraDmg || '',
                          weaponCategory: item.weaponCategory || 'melee',
                          weaponProficiency: item.weaponProficiency || 'martial',
                          weaponHitStat: item.weaponHitStat || 'str',
                          weaponMastery: item.weaponMastery || '',
                          weaponRange: item.weaponRange || '',
                          weaponMagicBonus: item.weaponMagicBonus || 0,
                        }
                      : {}),
                    ...(forSale ? { forSale: true } : {}),
                  });
                }
              }
              const patch = { items: next, merchantItems: [] };
              if (anyForSale && !creature.isMerchant) patch.isMerchant = true;
              onUpdateCreature(creature.id, patch);
            }}
            onClose={() => setCatalogOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

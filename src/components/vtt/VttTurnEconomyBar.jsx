import { useState, useMemo, useEffect, useCallback } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import Bg3HotbarIcon from './Bg3HotbarIcon.jsx';
import spellsData from '../../data/spells.json';
import {
  parseCreatureSpeedFt,
  parseWeaponRangeFt,
} from '../../utils/vttWeaponAttack.js';
import {
  computeSpellAction,
  parseSpellAreaOfEffect,
  parseSpellRangeFt,
  parseSpellTargeting,
} from '../../utils/spellMath.js';

const HOTBAR_STORAGE_KEY = 'dndTracker_HotbarSlots_v1';

const SPELL_BY_NAME = new Map(
  (Array.isArray(spellsData) ? spellsData : []).map(s => [String(s.name || '').toLowerCase(), s])
);

function loadAllHotbarConfigs() {
  try {
    const raw = localStorage.getItem(HOTBAR_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCreatureHotbarIds(creatureId, idsOrNull) {
  try {
    const all = loadAllHotbarConfigs();
    if (!idsOrNull) delete all[creatureId];
    else all[creatureId] = idsOrNull;
    localStorage.setItem(HOTBAR_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

function parsePotionHealDice(item) {
  const txt = `${item?.name || ''} ${item?.description || ''}`;
  const m = txt.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)/i);
  if (m) return m[1].replace(/\s+/g, '');
  const low = txt.toLowerCase();
  if (low.includes('suprema') || low.includes('supreme')) return '10d4+20';
  if (low.includes('superior')) return '8d4+8';
  if (low.includes('mayor') || low.includes('greater')) return '4d4+4';
  return '2d4+2';
}

function getJumpDistanceFt(creature) {
  const strScore = Number(creature?.stats?.str) || 10;
  return Math.max(10, Math.floor(strScore / 5) * 5);
}

/**
 * Baldur's Gate 3-style customizable Hotbar + Turn Economy HUD:
 *  - Per-character customizable slots (works in DM mode & Vista PJ), persisted in localStorage
 *  - 1-9 keyboard shortcuts + BG3-inspired multi-tone emblems
 *  - Action Economy gems (Acción, Adic., Reacc.), Movement gauge & Finalizar turno
 */
export default function VttTurnEconomyBar({
  creature,
  economy,
  isActiveTurn = false,
  combatActive = false,
  onToggleResource,
  onResetEconomy,
  onEndTurn = null,
  onUpdateClassResource = null,
  onOpenActionMenu = null,
}) {
  const [hotbarOpen, setHotbarOpen] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [customIdsByCreature, setCustomIdsByCreature] = useState(() => loadAllHotbarConfigs());

  // Close editor when switching creature
  useEffect(() => {
    setEditOpen(false);
  }, [creature?.id]);

  if (!creature) return null;

  const baseSpeed = parseCreatureSpeedFt(creature);
  const maxMove = economy?.dashed ? baseSpeed * 2 : baseSpeed;
  const usedMove = Math.max(0, Math.round(Number(economy?.moveUsedFt) || 0));
  const remainingMove = Math.max(0, maxMove - usedMove);
  const movePct = maxMove > 0 ? Math.max(0, Math.min(100, Math.round((remainingMove / maxMove) * 100))) : 0;

  const hasAction = economy?.action !== false;
  const hasBonus = economy?.bonus !== false;
  const hasReaction = economy?.reaction !== false;
  const jumpFt = getJumpDistanceFt(creature);

  const allWeapons = useMemo(
    () => (Array.isArray(creature.weapons) ? creature.weapons.filter(w => w && w.name) : []),
    [creature.weapons]
  );

  const allSpells = useMemo(() => {
    const raw = Array.isArray(creature.spells) ? creature.spells : [];
    return raw
      .map(entry => {
        const name = typeof entry === 'string' ? entry : entry?.name;
        if (!name) return null;
        const db = SPELL_BY_NAME.get(String(name).toLowerCase()) || null;
        return { name, db };
      })
      .filter(Boolean);
  }, [creature.spells]);

  const allPotions = useMemo(() => {
    const items = Array.isArray(creature.items) ? creature.items : [];
    return items.filter(
      it => it && (Number(it.quantity) || 0) > 0 && /poci[oó]n|potion|elixir|frasco|aceite|bomba|curar/i.test(`${it.name || ''} ${it.description || ''}`)
    );
  }, [creature.items]);

  const triggerWeapon = useCallback((weapon) => {
    window.dispatchEvent(new CustomEvent('dnd-attack-weapon-target', {
      detail: { attackerId: creature.id, weapon, handled: false },
    }));
  }, [creature.id]);

  const triggerSpell = useCallback((sp) => {
    const db = sp.db || {};
    const spellLevel = Number(db.level) || 0;
    const castingTime = String(db.castingTime || '1 Acción').toLowerCase();
    const ecoKind = /adicional|bonus|bono/.test(castingTime)
      ? 'bonus'
      : /reacci|reaction/.test(castingTime)
        ? 'reaction'
        : 'action';

    const spendSlotAndEco = () => {
      if (spellLevel > 0 && onUpdateClassResource && Array.isArray(creature.classResources)) {
        const slot = creature.classResources.find(r => {
          const k = String(r.key || r.name || '').toLowerCase();
          return (k.includes(`nv.${spellLevel}`) || k.includes(`nv ${spellLevel}`) || k.includes(`nivel ${spellLevel}`)) && (Number(r.current) || 0) > 0;
        });
        if (slot) {
          onUpdateClassResource(creature.id, slot.key || slot.name, Math.max(0, (Number(slot.current) || 0) - 1));
        }
      }
      window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
        detail: { creatureId: creature.id, kind: ecoKind },
      }));
    };

    const actionInfo = computeSpellAction(sp.name, db, creature, spellLevel || null);
    const aoe = parseSpellAreaOfEffect(db.area || db.range || '');
    const rangeFt = parseSpellRangeFt(db.range);

    if (aoe) {
      const detail = {
        casterId: creature.id,
        casterName: creature.name,
        spellName: sp.name,
        spellLevel,
        aoe,
        rangeFt,
        dc: actionInfo?.saveDc || 13,
        saveAbility: actionInfo?.saveAbilityKey || 'dex',
        dice: actionInfo?.damageDice || db.damageDice || '',
        damageType: actionInfo?.damageType || db.damageType || '',
        onConfirm: spendSlotAndEco,
        handled: false,
      };
      window.dispatchEvent(new CustomEvent('dnd-cast-spell-aoe', { detail }));
      if (detail.handled) return;
    }

    const targeting = parseSpellTargeting(sp.name, db, creature, spellLevel || null);
    window.dispatchEvent(new CustomEvent('dnd-cast-spell-target', {
      detail: {
        casterId: creature.id,
        casterName: creature.name,
        spellName: sp.name,
        spellLevel,
        rangeFt,
        attackBonus: actionInfo?.attackBonus ?? 5,
        dc: actionInfo?.saveDc || 13,
        perHitDice: actionInfo?.damageDice || db.damageDice || '',
        damageType: actionInfo?.damageType || db.damageType || (targeting.isHealing ? 'Curación' : ''),
        ...targeting,
        onConfirm: spendSlotAndEco,
        handled: false,
      },
    }));
  }, [creature, onUpdateClassResource]);

  const triggerPhysical = useCallback((kind, extra = {}) => {
    window.dispatchEvent(new CustomEvent('dnd-physical-action', {
      detail: { kind, actorId: creature.id, ...extra },
    }));
  }, [creature.id]);

  const triggerTactical = useCallback((id) => {
    if (!hasAction) {
      window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
        detail: { creatureId: creature.id, text: 'SIN ACCIÓN', tone: 'miss' },
      }));
      return;
    }
    if (id === 'dash' && economy?.dashed) return;
    window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
      detail: {
        creatureId: creature.id,
        kind: 'action',
        dash: id === 'dash',
        disengage: id === 'disengage',
      },
    }));
  }, [creature.id, hasAction, economy?.dashed]);

  // Complete catalog of available slots for this creature
  const catalog = useMemo(() => {
    const map = new Map();

    allWeapons.forEach(w => {
      const rInfo = parseWeaponRangeFt(w);
      const id = `wpn:${w.name}`;
      map.set(id, {
        id,
        group: 'weapons',
        label: w.name,
        short: w.name.length > 9 ? `${w.name.slice(0, 8)}…` : w.name,
        iconKind: 'weapon',
        iconSubkind: rInfo.isRanged ? 'ranged' : w.name,
        bg: 'from-[#2e1b0c] to-[#170d06]',
        cost: 'action',
        spent: !hasAction,
        title: `Atacar con ${w.name} (${rInfo.normalFt} ft)`,
        onRun: () => triggerWeapon(w),
      });
    });

    allSpells.forEach(sp => {
      const lv = Number(sp.db?.level) || 0;
      const ct = String(sp.db?.castingTime || '').toLowerCase();
      const cost = /adicional|bonus|bono/.test(ct) ? 'bonus' : /reacci|reaction/.test(ct) ? 'reaction' : 'action';
      const isHeal = /curar|sanar|heal|restaurar|palabra de curaci/i.test(sp.name);
      const id = `sp:${sp.name}`;
      map.set(id, {
        id,
        group: 'spells',
        label: sp.name,
        short: sp.name.length > 9 ? `${sp.name.slice(0, 8)}…` : sp.name,
        iconKind: 'spell',
        damageType: sp.db?.damageType || '',
        spellName: sp.name,
        badge: lv === 0 ? 'T' : `N${lv}`,
        bg: isHeal ? 'from-[#0f2b1c] to-[#08170f]' : 'from-[#261238] to-[#13081e]',
        cost,
        spent: cost === 'bonus' ? !hasBonus : cost === 'reaction' ? !hasReaction : !hasAction,
        title: `Castear ${sp.name} (${lv === 0 ? 'Truco' : `Nv.${lv}`})`,
        onRun: () => triggerSpell(sp),
      });
    });

    allPotions.forEach(it => {
      const id = `item:${it.id || it.name}`;
      map.set(id, {
        id,
        group: 'items',
        label: it.name,
        short: it.name.length > 9 ? `${it.name.slice(0, 8)}…` : it.name,
        iconKind: 'potion',
        item: it,
        badge: `×${it.quantity}`,
        bg: 'from-[#0f2c1d] to-[#08170f]',
        cost: 'action',
        spent: !hasAction,
        title: `Lanzar ${it.name} (${parsePotionHealDice(it)})`,
        onRun: () => triggerPhysical('throw_potion', {
          potionItem: it,
          diceExpr: parsePotionHealDice(it),
        }),
      });
    });

    const tacticals = [
      {
        id: 'act:shove',
        label: 'Empujar',
        short: 'Empujar',
        iconSubkind: 'shove',
        bg: 'from-[#31180a] to-[#190c05]',
        cost: 'action',
        spent: !hasAction,
        title: 'Empujar / Derribar (5 ft · Atletismo enfrentado)',
        onRun: () => triggerPhysical('shove'),
      },
      {
        id: 'act:jump',
        label: 'Saltar',
        short: 'Saltar',
        iconSubkind: 'jump',
        badge: `${jumpFt}ft`,
        bg: 'from-[#0d263b] to-[#071522]',
        cost: 'bonus',
        spent: !hasBonus,
        title: `Saltar hasta ${jumpFt} ft (Acción Adicional · ignora terreno difícil)`,
        onRun: () => triggerPhysical('jump', { rangeFt: jumpFt }),
      },
      {
        id: 'act:help',
        label: 'Ayudar',
        short: 'Ayudar',
        iconSubkind: 'help',
        bg: 'from-[#102d1d] to-[#091a11]',
        cost: 'action',
        spent: !hasAction,
        title: 'Ayudar (5 ft · Reanima aliado a 0 PV o da Ventaja)',
        onRun: () => triggerPhysical('help', { rangeFt: 5 }),
      },
      {
        id: 'act:dash',
        label: 'Correr',
        short: 'Correr',
        iconSubkind: 'dash',
        bg: 'from-[#0d2236] to-[#071420]',
        cost: 'action',
        spent: !hasAction || Boolean(economy?.dashed),
        title: !hasAction
          ? 'Correr (requiere Acción disponible)'
          : economy?.dashed
            ? 'Ya usaste Correr este turno'
            : 'Correr (gasta Acción y duplica tu movimiento este turno)',
        onRun: () => triggerTactical('dash'),
      },
      {
        id: 'act:hide',
        label: 'Esconderse',
        short: 'Sigilo',
        iconSubkind: 'hide',
        bg: 'from-[#1e293b] to-[#0f172a]',
        cost: (/picaro|rogue/i.test(String(creature.characterClass || '')) && (Number(creature.characterLevel) || 1) >= 2) ? 'bonus' : 'action',
        spent: (/picaro|rogue/i.test(String(creature.characterClass || '')) && (Number(creature.characterLevel) || 1) >= 2) ? !hasBonus : !hasAction,
        title: 'Esconderse (tira Sigilo vs Percepción Pasiva; mantén Shift para ver zonas rojas enemigas)',
        onRun: () => triggerPhysical('hide'),
      },
      {
        id: 'act:disengage',
        label: 'Destrabarse',
        short: 'Destrab.',
        iconSubkind: 'disengage',
        bg: 'from-[#201638] to-[#110b20]',
        cost: 'action',
        spent: !hasAction,
        title: 'Destrabarse (no provocas Ataques de Oportunidad este turno)',
        onRun: () => triggerTactical('disengage'),
      },
    ];

    tacticals.forEach(t => map.set(t.id, { ...t, group: 'tactical', iconKind: 'tactical' }));
    return map;
  }, [
    allWeapons, allSpells, allPotions, hasAction, hasBonus, hasReaction, jumpFt,
    triggerWeapon, triggerSpell, triggerPhysical, triggerTactical,
  ]);

  // Default smart order when no custom layout is saved for this creature
  const defaultSlotIds = useMemo(() => {
    const ids = [];
    allWeapons.slice(0, 2).forEach(w => ids.push(`wpn:${w.name}`));
    allSpells.slice(0, 4).forEach(sp => ids.push(`sp:${sp.name}`));
    if (allPotions[0]) ids.push(`item:${allPotions[0].id || allPotions[0].name}`);
    ids.push('act:shove', 'act:jump', 'act:help', 'act:hide', 'act:dash', 'act:disengage');
    return ids.filter(id => catalog.has(id));
  }, [allWeapons, allSpells, allPotions, catalog]);

  const savedIds = customIdsByCreature[creature.id];
  const activeSlotIds = useMemo(() => {
    if (Array.isArray(savedIds) && savedIds.length > 0) {
      const valid = savedIds.filter(id => catalog.has(id));
      if (valid.length > 0) return valid;
    }
    return defaultSlotIds;
  }, [savedIds, defaultSlotIds, catalog]);

  const slots = useMemo(
    () => activeSlotIds.map(id => catalog.get(id)).filter(Boolean),
    [activeSlotIds, catalog]
  );

  const updateCustomOrder = (nextIds) => {
    saveCreatureHotbarIds(creature.id, nextIds);
    setCustomIdsByCreature(prev => {
      const copy = { ...prev };
      if (!nextIds) delete copy[creature.id];
      else copy[creature.id] = nextIds;
      return copy;
    });
  };

  const toggleSlotInBar = (slotId) => {
    const cur = [...activeSlotIds];
    const idx = cur.indexOf(slotId);
    if (idx >= 0) {
      if (cur.length <= 1) return;
      cur.splice(idx, 1);
    } else {
      cur.push(slotId);
    }
    updateCustomOrder(cur);
  };

  const moveSlot = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= activeSlotIds.length) return;
    const next = [...activeSlotIds];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateCustomOrder(next);
  };

  // Keyboard shortcuts 1..9 for BG3 hotbar slots
  useEffect(() => {
    if (!hotbarOpen || editOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 9) {
        const slot = slots[num - 1];
        if (slot) {
          e.preventDefault();
          slot.onRun();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hotbarOpen, editOpen, slots]);

  return (
    <>
      {/* 1. Top-Right Floating Turn & Action Economy HUD (balances Top-Left Initiative Bar) */}
      <div
        onPointerDown={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
        className="absolute top-2.5 right-3 z-[43] flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#120b06]/88 border border-[#d4a84b]/55 shadow-[0_10px_28px_rgba(0,0,0,0.72)] backdrop-blur-md select-none max-w-[calc(100%-240px)] flex-wrap justify-end"
      >
        {/* Creature identity */}
        <div className="flex items-center gap-1.5 pr-2 border-r border-[#8b6914]/35">
          {creature.token ? (
            <TokenAvatar
              token={creature.token}
              tokenFrame={creature.tokenFrame}
              tokenMode={creature.tokenMode}
              creatureType={creature.type}
              name={creature.name}
              size="sm"
              isTurn={isActiveTurn}
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-[#2c1a0e] border border-[#d4a84b]/60 flex items-center justify-center font-cinzel font-bold text-[9px] text-[#f5d07a]">
              {(creature.name || '?').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="leading-tight hidden md:block">
            <div className="font-cinzel font-bold text-[10.5px] text-[#f5d07a] max-w-[100px] truncate">
              {creature.name}
            </div>
            <div className="text-[8.5px] text-[#a08060] font-semibold">
              {isActiveTurn ? 'Turno activo' : 'Seleccionado'}
            </div>
          </div>
        </div>

        {/* 3 BG3 Action Economy Gems */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleResource?.(creature.id, 'action')}
            title={`Acción: ${hasAction ? 'Disponible' : 'Gastada'} (clic para alternar)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasAction
                ? 'bg-[#14532d]/85 border-[#4ade80]/80 text-[#dcfce7] shadow-[0_0_8px_rgba(74,222,128,0.3)]'
                : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 transition-all ${
                hasAction
                  ? 'bg-[#4ade80] shadow-[0_0_6px_#4ade80]'
                  : 'bg-transparent border border-[#78716c]'
              }`}
            />
            <span className="hidden lg:inline">Acción</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleResource?.(creature.id, 'bonus')}
            title={`Acción Adicional: ${hasBonus ? 'Disponible' : 'Gastada'} (clic para alternar)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasBonus
                ? 'bg-[#78350f]/85 border-[#fb923c]/80 text-[#ffedd5] shadow-[0_0_8px_rgba(251,146,60,0.3)]'
                : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            }`}
          >
            <span
              className={`w-2 h-2 rotate-45 rounded-[2px] flex-shrink-0 transition-all ${
                hasBonus
                  ? 'bg-[#fb923c] shadow-[0_0_6px_#fb923c]'
                  : 'bg-transparent border border-[#78716c]'
              }`}
            />
            <span className="hidden lg:inline">Adic.</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleResource?.(creature.id, 'reaction')}
            title={`Reacción: ${hasReaction ? 'Disponible' : 'Gastada'} (clic para alternar)`}
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasReaction
                ? 'bg-[#4c1d95]/85 border-[#c084fc]/80 text-[#f3e8ff] shadow-[0_0_8px_rgba(192,132,252,0.3)]'
                : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            }`}
          >
            <i className={`ph-fill ph-sparkle text-[9.5px] ${hasReaction ? 'text-[#e879f9]' : 'text-[#57534e]'}`}></i>
            <span className="hidden lg:inline">Reacc.</span>
          </button>
        </div>

        {/* Movement Gauge */}
        <div className="flex items-center gap-1.5 pl-1.5 border-l border-[#8b6914]/35">
          <i className="ph-bold ph-footprints text-xs text-[#7dd3fc]"></i>
          <div className="flex flex-col gap-0.5 w-16">
            <div className="flex items-center justify-between text-[8.5px] font-mono font-bold leading-none">
              <span className={remainingMove > 0 ? 'text-[#bae6fd]' : 'text-[#f87171]'}>
                {remainingMove} ft
              </span>
              <span className="text-[#8a7052]">/{maxMove}</span>
            </div>
            <div className="h-1.5 rounded-full bg-black/80 border border-[#38bdf8]/30 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${movePct}%`,
                  backgroundColor: remainingMove > 0 ? '#38bdf8' : '#ef4444',
                }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onResetEconomy?.(creature.id)}
            title="Recargar recursos y movimiento de este turno"
            className="w-5 h-5 rounded-full bg-[#1d140c] hover:bg-[#332214] border border-[#8b6914]/45 text-[#c9a96e] hover:text-[#f5d07a] flex items-center justify-center transition-colors"
          >
            <i className="ph-bold ph-arrow-counter-clockwise text-[9.5px]"></i>
          </button>
        </div>

        {/* BG3 End Turn Button */}
        {combatActive && onEndTurn && (
          <button
            type="button"
            onClick={onEndTurn}
            title="Finalizar turno y pasar al siguiente en iniciativa"
            className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#9a1c1c] to-[#b91c1c] hover:brightness-110 border border-[#f5d07a]/75 text-[#fef3c7] text-[10px] font-cinzel font-extrabold tracking-wide inline-flex items-center gap-1 shadow-[0_0_12px_rgba(185,28,28,0.45)] transition-all flex-shrink-0"
          >
            <span>Finalizar turno</span>
            <i className="ph-bold ph-caret-right text-xs text-[#f5d07a]"></i>
          </button>
        )}
      </div>

      {/* 2. Bottom-Center Slim Customizable Hotbar ONLY (maximizes map space) */}
      <div
        onPointerDown={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-[43] flex flex-col items-center gap-1.5 select-none max-w-[94%]"
      >
        {/* Customizable Hotbar Editor Popover (works in DM mode & Vista PJ) */}
        {editOpen && (
          <div className="vtt-pop-in w-[460px] max-w-[92vw] max-h-[52vh] rounded-2xl bg-[#140c06]/96 border-2 border-[#d4a84b]/65 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-md flex flex-col overflow-hidden text-[#f2e0b6]">
            <div className="px-3.5 py-2 bg-[#1e1208] border-b border-[#8b6914]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <i className="ph-bold ph-sliders-horizontal text-[#f5d07a] text-sm"></i>
                <span className="font-cinzel font-bold text-xs text-[#f5d07a] truncate">
                  Personalizar Barra · {creature.name}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {Array.isArray(savedIds) && (
                  <button
                    type="button"
                    onClick={() => updateCustomOrder(null)}
                    className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[10px] font-bold text-[#c9a96e]"
                    title="Volver a la configuración automática"
                  >
                    Auto
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-2.5 py-0.5 rounded bg-[#d97706] hover:bg-[#b45309] text-white text-[10px] font-bold"
                >
                  Listo
                </button>
              </div>
            </div>

            <div className="p-3 overflow-y-auto space-y-3 custom-scrollbar">
              <div>
                <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#a08060] mb-1.5">
                  Orden actual (teclas 1–9)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {slots.map((s, idx) => (
                    <div
                      key={s.id}
                      className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-lg bg-[#24160b] border border-[#d4a84b]/45 text-[10px] font-bold"
                    >
                      <span className="font-mono text-[9px] text-[#f5d07a]">{idx + 1}.</span>
                      <span className="truncate max-w-[88px]">{s.label}</span>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSlot(idx, -1)}
                        className="px-0.5 text-[#c9a96e] hover:text-white disabled:opacity-25"
                        title="Mover a la izquierda"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        disabled={idx === slots.length - 1}
                        onClick={() => moveSlot(idx, 1)}
                        className="px-0.5 text-[#c9a96e] hover:text-white disabled:opacity-25"
                        title="Mover a la derecha"
                      >
                        ›
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSlotInBar(s.id)}
                        className="px-0.5 text-[#f87171] hover:text-[#fecaca]"
                        title="Quitar de la barra"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {[
                { key: 'weapons', title: 'Armas' },
                { key: 'spells', title: 'Conjuros y Trucos' },
                { key: 'items', title: 'Pociones y Consumibles' },
                { key: 'tactical', title: 'Acciones Tácticas' },
              ].map(cat => {
                const items = Array.from(catalog.values()).filter(it => it.group === cat.key);
                if (items.length === 0) return null;
                return (
                  <div key={cat.key}>
                    <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#a08060] mb-1">
                      {cat.title}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map(it => {
                        const active = activeSlotIds.includes(it.id);
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => toggleSlotInBar(it.id)}
                            className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                              active
                                ? 'bg-[#3d2512] border-[#f5d07a] text-[#fde68a]'
                                : 'bg-[#1a1008] border-[#8b6914]/30 text-[#a08060] hover:text-[#f2e0b6] hover:border-[#8b6914]/65'
                            }`}
                          >
                            <i className={`ph-bold ${active ? 'ph-check text-[#4ade80]' : 'ph-plus'} text-[10px]`}></i>
                            <span>{it.label}</span>
                            {it.badge && <span className="text-[9px] font-mono opacity-75">({it.badge})</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Slim Bottom Hotbar or Compact Collapsed Pill */}
        {hotbarOpen ? (
          <div className="vtt-pop-in flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-[#110a05]/90 border border-[#d4a84b]/50 shadow-[0_10px_28px_rgba(0,0,0,0.8)] backdrop-blur-md overflow-x-auto max-w-full custom-scrollbar">
            <button
              type="button"
              onClick={() => { setHotbarOpen(false); setEditOpen(false); }}
              title="Ocultar barra de acciones rápidas"
              className="w-6 h-[52px] rounded-lg bg-[#1a1008] hover:bg-[#2c1a0e] border border-[#8b6914]/35 text-[#a08060] hover:text-[#f5d07a] flex items-center justify-center flex-shrink-0 transition-colors"
            >
              <i className="ph-bold ph-caret-down text-[11px]"></i>
            </button>

            {slots.map((slot, idx) => {
              const hotkey = idx < 9 ? idx + 1 : null;
              const costDot = slot.cost === 'bonus' ? '#fb923c' : slot.cost === 'reaction' ? '#c084fc' : '#4ade80';
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={slot.onRun}
                  title={`${slot.title}${hotkey ? ` [Tecla ${hotkey}]` : ''}`}
                  className={`group relative w-[52px] h-[52px] rounded-xl bg-gradient-to-b ${slot.bg} border-2 flex flex-col items-center justify-center gap-0.5 px-1 transition-all flex-shrink-0 hover:-translate-y-0.5 hover:brightness-115 active:scale-95 shadow-inner ${
                    slot.spent ? 'opacity-45 grayscale-[45%] border-[#57534e]/40' : 'border-[#8b6914]/70 hover:border-[#f5d07a]'
                  }`}
                >
                  {hotkey && (
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono font-bold text-[#a08060] group-hover:text-[#f5d07a]">
                      {hotkey}
                    </span>
                  )}
                  <span
                    className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: costDot }}
                  />
                  <Bg3HotbarIcon
                    kind={slot.iconKind}
                    subkind={slot.iconSubkind}
                    item={slot.item}
                    damageType={slot.damageType}
                    spellName={slot.spellName}
                  />
                  <span className="text-[8px] font-bold text-[#f2e0b6] leading-none truncate w-full text-center">
                    {slot.short}
                  </span>
                  {slot.badge && (
                    <span className="absolute -top-1.5 right-1 px-1 rounded-full bg-[#1a0f08] border border-[#d4a84b]/70 text-[7.5px] font-mono font-black text-[#fde68a]">
                      {slot.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setEditOpen(v => !v)}
              title="Personalizar los accesos rápidos de este personaje"
              className={`w-7 h-[52px] rounded-xl border flex items-center justify-center flex-shrink-0 transition-colors ${
                editOpen
                  ? 'bg-[#d97706] border-[#fde68a] text-white'
                  : 'bg-[#1c120a] hover:bg-[#2c1a0e] border-[#8b6914]/45 text-[#d4a84b]'
              }`}
            >
              <i className="ph-bold ph-pencil-simple text-xs"></i>
            </button>

            {onOpenActionMenu && (
              <button
                type="button"
                onClick={() => onOpenActionMenu(creature.id)}
                title="Abrir menú completo de Magia, Mochila y Ficha"
                className="w-7 h-[52px] rounded-xl bg-[#1c120a] hover:bg-[#2c1a0e] border border-[#8b6914]/45 text-[#c9a96e] hover:text-[#f5d07a] flex items-center justify-center flex-shrink-0 transition-colors"
              >
                <i className="ph-bold ph-dots-three-vertical text-sm"></i>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setHotbarOpen(true)}
            className="px-3 py-1 rounded-full bg-[#120b06]/85 hover:bg-[#1e1208] border border-[#d4a84b]/50 text-[#f5d07a] text-[10px] font-bold inline-flex items-center gap-1.5 shadow-lg backdrop-blur-md transition-colors"
          >
            <i className="ph-bold ph-caret-up text-xs"></i>
            <span>Barra rápida (1–9)</span>
          </button>
        )}
      </div>
    </>
  );
}

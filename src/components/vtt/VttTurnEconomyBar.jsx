import { Fragment, useState, useMemo, useEffect, useCallback } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import Bg3HotbarIcon, { resolveSpellRole, SPELL_ROLE_ACCENTS } from './Bg3HotbarIcon.jsx';
import { WARLOCK_SLOTS } from '../../constants/index.js';
import { getAllSpellsMap } from '../../utils/customSpells.js';
import {
  parseCreatureSpeedFt,
  parseWeaponRangeFt,
  getMaxAttacksPerAction,
  hasConfiguredSpellSlots,
} from '../../utils/vttWeaponAttack.js';
import {
  parseSpellRangeFt,
  parseSpellTargeting,
  normalizeSaveAbilityKey,
} from '../../utils/spellMath.js';
import { detectEmanationRadiusFt } from '../../utils/combatHelpers.js';

const HOTBAR_STORAGE_KEY = 'dndTracker_HotbarSlots_v1';

function resolveBestSpellSlot(creature, spellLevel) {
  if (spellLevel <= 0 || !creature) return null;
  if (creature.classResources && typeof creature.classResources === 'object') {
    for (let lv = spellLevel; lv <= 9; lv++) {
      const k = `slot${lv}`;
      const r = creature.classResources[k];
      if (r && r.max > 0 && r.current > 0) {
        return { key: k, slotLevel: lv, current: r.current, max: r.max };
      }
    }
    const pact = creature.classResources.pactSlots;
    if (pact && pact.max > 0 && pact.current > 0) {
      const charLv = Number(creature.characterLevel) || 1;
      const pactLv = WARLOCK_SLOTS[Math.max(0, Math.min(19, charLv - 1))]?.[1] ?? 1;
      if (pactLv >= spellLevel) {
        return { key: 'pactSlots', slotLevel: pactLv, current: pact.current, max: pact.max };
      }
    }
    for (let lv = spellLevel; lv <= 9; lv++) {
      const k = `slot${lv}`;
      const r = creature.classResources[k];
      if (r && r.max > 0) {
        return { key: k, slotLevel: lv, current: 0, max: r.max };
      }
    }
  }
  if (creature.type !== 'player' && !hasConfiguredSpellSlots(creature)) {
    return { key: '__npc_free__', slotLevel: spellLevel, current: 1, max: 1, freeNpc: true };
  }
  return null;
}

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
  isPlayerView = false,
  onToggleResource,
  onResetEconomy,
  onGrantMoveFeet = null,
  onEndTurn = null,
  onUpdateClassResource = null,
  onOpenActionMenu = null,
  helpBuff = null,
  creaturesList = [],
  allEconomies = null,
}) {
  const [hotbarOpen, setHotbarOpen] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [grantMoveOpen, setGrantMoveOpen] = useState(false);
  const [grantTargetId, setGrantTargetId] = useState(creature?.id || '');
  const [customMoveFt, setCustomMoveFt] = useState('10');
  const [hoveredSlot, setHoveredSlot] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const [customIdsByCreature, setCustomIdsByCreature] = useState(() => loadAllHotbarConfigs());

  // Close editor and grant-move popover when switching creature or combat state
  useEffect(() => {
    setEditOpen(false);
    setGrantMoveOpen(false);
    setGrantTargetId(creature?.id || '');
  }, [creature?.id, combatActive]);

  // Clear floating tooltip when context changes
  useEffect(() => {
    setHoveredSlot(null);
  }, [creature?.id, editOpen, hotbarOpen]);

  if (!creature) return null;

  const baseSpeed = parseCreatureSpeedFt(creature);
  const bonusMoveFt = Math.max(0, Math.round(Number(economy?.bonusMoveFt) || 0));
  const maxMove = (economy?.dashed ? baseSpeed * 2 : baseSpeed) + bonusMoveFt;
  const usedMove = Math.max(0, Math.round(Number(economy?.moveUsedFt) || 0));
  const remainingMove = Math.max(0, maxMove - usedMove);
  const movePct = maxMove > 0 ? Math.max(0, Math.min(100, Math.round((remainingMove / maxMove) * 100))) : 0;

  const hasAction = !combatActive || economy?.action !== false;
  const hasBonus = !combatActive || economy?.bonus !== false;
  const hasReaction = !combatActive || economy?.reaction !== false;
  const attacksRemaining = combatActive ? (Number(economy?.attacksRemaining) || 0) : 0;
  const maxAttacksAuto = useMemo(() => getMaxAttacksPerAction(creature), [creature]);
  const attacksMax = Math.max(Number(economy?.attacksMax) || 0, maxAttacksAuto);
  const canAttackWeapon = hasAction || attacksRemaining > 0;
  const lockedOutOfTurn = Boolean(isPlayerView && combatActive && !isActiveTurn);
  const jumpFt = getJumpDistanceFt(creature);

  const allWeapons = useMemo(
    () => (Array.isArray(creature.weapons) ? creature.weapons.filter(w => w && w.name) : []),
    [creature.weapons]
  );

  const spellsMap = useMemo(() => getAllSpellsMap(), []);

  const allSpells = useMemo(() => {
    const raw = Array.isArray(creature.spells) ? creature.spells : [];
    const seen = new Set();
    return raw
      .map(entry => {
        const name = typeof entry === 'string' ? entry : entry?.name;
        if (!name || seen.has(name)) return null;
        seen.add(name);
        const lower = String(name).toLowerCase();
        const db = spellsMap[name]
          || Object.values(spellsMap).find(s => String(s?.name || '').toLowerCase() === lower)
          || null;
        return { name, db };
      })
      .filter(Boolean);
  }, [creature.spells, spellsMap]);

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
    const db = sp.db || { name: sp.name, level: 0 };
    const spellLevel = Number(db.level) || 0;
    const slot = spellLevel > 0 ? resolveBestSpellSlot(creature, spellLevel) : null;
    if (spellLevel > 0 && (!slot || slot.current <= 0)) {
      window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
        detail: { creatureId: creature.id, text: 'SIN RANURAS', tone: 'miss' },
      }));
      return;
    }

    const castLevel = slot ? slot.slotLevel : spellLevel;
    const targeting = parseSpellTargeting(sp.name, db, creature, castLevel);
    const action = targeting.action;

    const commitCast = () => {
      if (slot && !slot.freeNpc && slot.current > 0 && onUpdateClassResource) {
        onUpdateClassResource(creature.id, slot.key, Math.max(0, slot.current - 1));
      }
      if (db.concentration && creature.id) {
        window.dispatchEvent(new CustomEvent('dnd-set-concentration', {
          detail: { creatureId: creature.id, spellName: db.name || sp.name },
        }));
      }
      const emRadius = detectEmanationRadiusFt(db.name || sp.name, db);
      if (emRadius > 0 && creature.id) {
        window.dispatchEvent(new CustomEvent('dnd-set-token-aura', {
          detail: { creatureId: creature.id, radiusFt: emRadius, label: db.name || sp.name, color: '#f5d07a' },
        }));
      }
      const ct = String(db.castingTime || db.casting_time || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const ecoKind = /adicional|bonus|bono/.test(ct)
        ? 'bonus'
        : /reaccion|reaction/.test(ct)
          ? 'reaction'
          : 'action';
      window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
        detail: {
          creatureId: creature.id,
          kind: ecoKind,
          spentSpellSlot: Boolean(slot && spellLevel > 0),
        },
      }));
    };

    if (targeting.parsedArea) {
      const detail = {
        casterId: creature.id,
        spellName: db.name || sp.name,
        spellLevel: castLevel,
        areaKind: targeting.parsedArea.kind,
        sizeFt: targeting.parsedArea.sizeFt,
        areaLabel: action.area,
        rangeFt: parseSpellRangeFt(db.range),
        rangeLabel: db.range || '',
        saveAbility: action.isSave ? normalizeSaveAbilityKey(action.saveStat) : 'none',
        dc: Number(action.profile?.spellDC) || 14,
        dice: action.rollNotation || '',
        damageType: action.damageType || '',
        onConfirmCast: commitCast,
        handled: false,
      };
      window.dispatchEvent(new CustomEvent('dnd-cast-spell-aoe', { detail }));
      if (detail.handled) return;
    }

    window.dispatchEvent(new CustomEvent('dnd-cast-spell-target', {
      detail: {
        casterId: creature.id,
        casterName: creature.name || '',
        spellName: db.name || sp.name,
        spellLevel: castLevel,
        mode: targeting.mode,
        maxTargets: targeting.maxTargets,
        repeatable: targeting.repeatable,
        autoHit: targeting.autoHit,
        ignoreWalls: targeting.ignoreWalls,
        isHealing: targeting.isHealing,
        isAttack: targeting.isAttack,
        isSave: targeting.isSave,
        isBuff: targeting.isBuff,
        attackBonus: Number(action.profile?.spellAtk) || 0,
        saveAbility: action.isSave ? normalizeSaveAbilityKey(action.saveStat) : 'none',
        dc: Number(action.profile?.spellDC) || 14,
        perHitDice: targeting.perHitDice || '',
        damageType: targeting.damageType || '',
        projectileLabel: targeting.projectileLabel || 'rayo',
        rangeFt: targeting.rangeFt,
        rangeLabel: db.range || '',
        scaledNote: action.scaledNote || '',
        onConfirmCast: commitCast,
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
      const hitRaw = w.hit != null && String(w.hit).trim() !== '' ? String(w.hit).trim() : '';
      const hitFmt = hitRaw && !/^[+-]/.test(hitRaw) ? `+${hitRaw}` : hitRaw;
      const dmgFmt = String(w.dmg || w.damage || '').trim();
      const wMax = getMaxAttacksPerAction(creature, w);
      const id = `wpn:${w.name}`;
      map.set(id, {
        id,
        group: 'weapons',
        groupLabel: 'Arma',
        label: w.name,
        short: w.name.length > 9 ? `${w.name.slice(0, 8)}…` : w.name,
        iconKind: 'weapon',
        iconSubkind: rInfo.isRanged ? 'ranged' : w.name,
        bg: 'from-[#22170e] to-[#130c07]',
        cost: 'action',
        spent: !canAttackWeapon,
        badge: attacksRemaining > 0 ? `×${attacksRemaining}` : (wMax > 1 ? `×${wMax}` : undefined),
        title: `Atacar con ${w.name} (${rInfo.normalFt} ft)`,
        detail: [
          hitFmt && `Ataque ${hitFmt}`,
          dmgFmt,
          `${rInfo.normalFt} ft · ${rInfo.isRanged ? 'A distancia' : 'Cuerpo a cuerpo'}`,
        ].filter(Boolean).join(' · '),
        subdetail: attacksRemaining > 0
          ? `Ataque extra disponible (${attacksRemaining} ${attacksRemaining === 1 ? 'golpe restante' : 'golpes restantes'} · puedes moverte antes de atacar)`
          : (wMax > 1 ? `Incluye ${wMax} ataques por Acción (Atacar → Moverse → Atacar)` : ''),
        onRun: () => triggerWeapon(w),
      });
    });

    allSpells.forEach(sp => {
      const lv = Number(sp.db?.level) || 0;
      const ct = String(sp.db?.castingTime || '').toLowerCase();
      const cost = /adicional|bonus|bono/.test(ct) ? 'bonus' : /reacci|reaction/.test(ct) ? 'reaction' : 'action';
      const role = resolveSpellRole(sp.name, sp.db?.damageType || '', sp.db?.school || '', sp.db?.description || '');
      const id = `sp:${sp.name}`;
      map.set(id, {
        id,
        group: 'spells',
        groupLabel: 'Conjuro',
        label: sp.name,
        short: sp.name.length > 9 ? `${sp.name.slice(0, 8)}…` : sp.name,
        iconKind: 'spell',
        damageType: sp.db?.damageType || '',
        school: sp.db?.school || '',
        description: sp.db?.description || '',
        spellName: sp.name,
        spellRole: role,
        badge: lv === 0 ? 'T' : `N${lv}`,
        bg: 'from-[#20150d] to-[#120b06]',
        cost,
        spent: cost === 'bonus' ? !hasBonus : cost === 'reaction' ? !hasReaction : !hasAction,
        title: `Castear ${sp.name} (${lv === 0 ? 'Truco' : `Nv.${lv}`})`,
        detail: [lv === 0 ? 'Truco' : `Nivel ${lv}`, sp.db?.range && `Alcance ${sp.db.range}`, sp.db?.damageType && `Tipo: ${sp.db.damageType}`].filter(Boolean).join(' · '),
        subdetail: sp.db?.castingTime ? `Tiempo: ${sp.db.castingTime}` : '',
        onRun: () => triggerSpell(sp),
      });
    });

    allPotions.forEach(it => {
      const id = `item:${it.id || it.name}`;
      map.set(id, {
        id,
        group: 'items',
        groupLabel: 'Objeto',
        label: it.name,
        short: it.name.length > 9 ? `${it.name.slice(0, 8)}…` : it.name,
        iconKind: 'potion',
        item: it,
        badge: `×${it.quantity}`,
        bg: 'from-[#0f2c1d] to-[#08170f]',
        cost: 'bonus',
        spent: !hasBonus,
        title: `Beber / Lanzar ${it.name} (${parsePotionHealDice(it)} · Acción Adicional 2024)`,
        detail: `Acción Adicional (2024) · Curación ${parsePotionHealDice(it)} · Quedan ${it.quantity}`,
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
        title: 'Empujar / Agarrar (D&D 2024 · CD 8+FUE+Comp.)',
        detail: 'D&D 2024 · Salvación FUE/DES vs CD 8+FUE+Comp. (o modo 2014).',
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
        detail: `Hasta ${jumpFt} ft · Ignora terreno difícil (consume movimiento).`,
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
        detail: '5 ft · Reanima a un aliado en 0 PV o concede Ventaja al próximo ataque.',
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
        detail: 'Duplica tu velocidad disponible durante este turno.',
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
        detail: 'Sigilo vs Percepción Pasiva · Mantén Shift para ver conos de visión.',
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
        detail: 'Tu movimiento no provoca Ataques de Oportunidad este turno.',
        onRun: () => triggerTactical('disengage'),
      },
    ];

    tacticals.forEach(t => map.set(t.id, { ...t, group: 'tactical', groupLabel: 'Táctica', iconKind: 'tactical' }));
    return map;
  }, [
    allWeapons, allSpells, allPotions, hasAction, hasBonus, hasReaction, canAttackWeapon, attacksRemaining, creature, jumpFt,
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

  const reorderSlot = (fromIdx, toIdx) => {
    if (fromIdx === null || toIdx === null || fromIdx === toIdx) return;
    if (fromIdx < 0 || fromIdx >= activeSlotIds.length || toIdx < 0 || toIdx >= activeSlotIds.length) return;
    const next = [...activeSlotIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateCustomOrder(next);
  };

  const handleSlotDragStart = (e, idx) => {
    setDragIdx(idx);
    setDragOverIdx(idx);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(idx)); } catch { /* noop */ }
    }
  };

  const handleSlotDragOver = (e, idx) => {
    if (dragIdx === null) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  };

  const handleSlotDrop = (e, toIdx) => {
    e.preventDefault();
    const fromIdx = dragIdx !== null ? dragIdx : parseInt(e.dataTransfer?.getData('text/plain'), 10);
    if (Number.isFinite(fromIdx)) reorderSlot(fromIdx, toIdx);
    setDragIdx(null);
    setDragOverIdx(null);
  };

  const handleSlotDragEnd = () => {
    setDragIdx(null);
    setDragOverIdx(null);
  };

  // Keyboard shortcuts 1..9 for BG3 hotbar slots
  useEffect(() => {
    if (!hotbarOpen || editOpen || lockedOutOfTurn) return undefined;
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
  }, [hotbarOpen, editOpen, lockedOutOfTurn, slots]);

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
              {!combatActive ? 'Exploración · Libre' : (isActiveTurn ? 'Turno activo' : 'Seleccionado')}
            </div>
          </div>
          {helpBuff && (
            <span
              className="px-1.5 py-0.5 rounded-full bg-[#14532d]/85 border border-[#4ade80]/65 text-[#bbf7d0] text-[9px] font-bold whitespace-nowrap"
              title={`Ayuda activa de ${helpBuff.helperName}: tu próximo ataque tira 2d20 y elige el mejor resultado`}
            >
              🤝 Ayudado (Ventaja)
            </span>
          )}
        </div>

        {/* 3 BG3 Action Economy Gems + Movement Gauge (hidden in free Exploration mode) */}
        {combatActive ? (
          <>
            <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isPlayerView}
            onClick={() => !isPlayerView && onToggleResource?.(creature.id, 'action')}
            title={
              attacksRemaining > 0
                ? `Ataque Extra activo: quedan ${attacksRemaining}/${attacksMax} golpes (puedes moverte, usar Bonus o atacar otra vez)`
                : `Acción: ${hasAction ? 'Disponible' : 'Gastada'}${isPlayerView ? '' : ' (clic para alternar)'}`
            }
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasAction
                ? 'bg-[#14532d]/85 border-[#4ade80]/80 text-[#dcfce7] shadow-[0_0_8px_rgba(74,222,128,0.3)]'
                : attacksRemaining > 0
                  ? 'bg-[#78350f]/85 border-[#fbbf24]/80 text-[#fef3c7] shadow-[0_0_8px_rgba(251,191,36,0.35)]'
                  : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            } ${isPlayerView ? 'cursor-default' : ''}`}
          >
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 transition-all ${
                hasAction
                  ? 'bg-[#4ade80] shadow-[0_0_6px_#4ade80]'
                  : attacksRemaining > 0
                    ? 'bg-[#fbbf24] shadow-[0_0_6px_#fbbf24]'
                    : 'bg-transparent border border-[#78716c]'
              }`}
            />
            <span className="hidden lg:inline">
              {attacksRemaining > 0 ? `⚔ ${attacksRemaining}/${attacksMax}` : 'Acción'}
            </span>
          </button>

          <button
            type="button"
            disabled={isPlayerView}
            onClick={() => !isPlayerView && onToggleResource?.(creature.id, 'bonus')}
            title={`Acción Adicional: ${hasBonus ? 'Disponible' : 'Gastada'}${isPlayerView ? '' : ' (clic para alternar)'}`}
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasBonus
                ? 'bg-[#78350f]/85 border-[#fb923c]/80 text-[#ffedd5] shadow-[0_0_8px_rgba(251,146,60,0.3)]'
                : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            } ${isPlayerView ? 'cursor-default' : ''}`}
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
            disabled={isPlayerView}
            onClick={() => !isPlayerView && onToggleResource?.(creature.id, 'reaction')}
            title={`Reacción: ${hasReaction ? 'Disponible' : 'Gastada'}${isPlayerView ? '' : ' (clic para alternar)'}`}
            className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[9.5px] font-extrabold transition-all ${
              hasReaction
                ? 'bg-[#4c1d95]/85 border-[#c084fc]/80 text-[#f3e8ff] shadow-[0_0_8px_rgba(192,132,252,0.3)]'
                : 'bg-[#0c0805]/90 border-[#57534e]/35 text-[#78716c] opacity-40 line-through'
            } ${isPlayerView ? 'cursor-default' : ''}`}
          >
            <i className={`ph-fill ph-sparkle text-[9.5px] ${hasReaction ? 'text-[#e879f9]' : 'text-[#57534e]'}`}></i>
            <span className="hidden lg:inline">Reacc.</span>
          </button>
          {economy?.spellSlotSpent && (
            <span
              className="px-1.5 py-0.5 rounded-full bg-[#4c1d95]/85 border border-[#c084fc]/60 text-[#e9d5ff] text-[8.5px] font-bold leading-none whitespace-nowrap"
              title="Regla 2024: ya gastaste 1 espacio de conjuro este turno (trucos y conjuros sin ranura siguen libres)"
            >
              1 Ranura
            </span>
          )}
          {economy?.readied && (
            <span
              className="px-1.5 py-0.5 rounded-full bg-[#78350f]/85 border border-[#fbbf24]/60 text-[#fde68a] text-[8.5px] font-bold leading-none whitespace-nowrap"
              title="Acción preparada: lista para disparar como Reacción"
            >
              Preparado
            </span>
          )}
        </div>

        {/* Movement Gauge */}
        <div
          className="relative flex items-center gap-1.5 pl-1.5 border-l border-[#8b6914]/35"
          title={`Base ${baseSpeed} ft${economy?.dashed ? ' (Correr ×2)' : ''}${bonusMoveFt > 0 ? ` + ${bonusMoveFt} ft del DM` : ''}`}
        >
          <i className="ph-bold ph-footprints text-xs text-[#7dd3fc]"></i>
          <div className="flex flex-col gap-1 w-16">
            <div className="flex items-center justify-between text-[8.5px] font-mono font-bold tabular-nums leading-none whitespace-nowrap">
              <span className={remainingMove > 0 ? 'text-[#bae6fd]' : 'text-[#f87171]'}>
                {remainingMove} ft
              </span>
              <span className="text-[#b89f7d]">/{maxMove}</span>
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
          {bonusMoveFt > 0 && (
            <span
              className="px-1 py-0.5 rounded bg-[#14532d]/85 border border-[#4ade80]/55 text-[#86efac] text-[8.5px] font-mono font-bold leading-none whitespace-nowrap"
              title={`+${bonusMoveFt} ft otorgados por el DM en este turno`}
            >
              +{bonusMoveFt}
            </span>
          )}
          {!isPlayerView && combatActive && onGrantMoveFeet && (
            <button
              type="button"
              onClick={() => {
                setGrantTargetId(creature.id);
                setGrantMoveOpen(v => !v);
              }}
              title="Otorgar pies extra de movimiento a cualquier PJ o PNJ en este turno"
              className={`px-2 h-5 rounded-full border text-[9.5px] font-bold flex items-center justify-center gap-0.5 whitespace-nowrap transition-colors ${
                grantMoveOpen
                  ? 'bg-[#166534] border-[#4ade80] text-[#dcfce7]'
                  : 'bg-[#14532d]/85 hover:bg-[#166534] border-[#4ade80]/60 text-[#bbf7d0] hover:text-white'
              }`}
            >
              <i className="ph-bold ph-plus text-[9px]"></i>
              <span>Mov.</span>
            </button>
          )}
          {!isPlayerView && (
            <button
              type="button"
              onClick={() => onResetEconomy?.(creature.id)}
              title="Recargar recursos y movimiento de este turno"
              className="w-5 h-5 rounded-full bg-[#1d140c] hover:bg-[#332214] border border-[#8b6914]/45 text-[#c9a96e] hover:text-[#f5d07a] flex items-center justify-center transition-colors"
            >
              <i className="ph-bold ph-arrow-counter-clockwise text-[9.5px]"></i>
            </button>
          )}
          {!isPlayerView && combatActive && onGrantMoveFeet && grantMoveOpen && (() => {
            const safeList = Array.isArray(creaturesList) && creaturesList.length > 0 ? creaturesList : [creature];
            const targetObj = safeList.find(c => c.id === grantTargetId) || creature;
            const targetEco = allEconomies ? (allEconomies[targetObj.id] || {}) : (targetObj.id === creature.id ? (economy || {}) : {});
            const tBase = parseCreatureSpeedFt(targetObj);
            const tBonus = Math.max(0, Math.round(Number(targetEco?.bonusMoveFt) || 0));
            const tMax = (targetEco?.dashed ? tBase * 2 : tBase) + tBonus;
            const tUsed = Math.max(0, Math.round(Number(targetEco?.moveUsedFt) || 0));
            const tRem = Math.max(0, tMax - tUsed);
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className="vtt-pop-in absolute top-full right-0 mt-2 z-[60] w-60 rounded-xl bg-[#140c06]/96 border border-[#d4a84b]/65 shadow-2xl p-2.5 space-y-2 text-[#f2e0b6]"
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#8b6914]/35">
                  <span className="font-cinzel font-bold text-[10.5px] text-[#f5d07a] truncate">
                    Movimiento extra
                  </span>
                  <span className="text-[9.5px] font-mono font-bold text-[#bae6fd] whitespace-nowrap">
                    {tRem}/{tMax} ft
                  </span>
                </div>
                {safeList.length > 1 ? (
                  <select
                    value={targetObj.id}
                    onChange={e => setGrantTargetId(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg bg-[#0c0704] border border-[#8b6914]/50 text-[#f2e0b6] text-[10.5px] font-bold focus:outline-none focus:border-[#4ade80]"
                  >
                    {safeList.map(c => {
                      const roleTag = c.type === 'player' ? 'PJ' : c.type === 'enemy' ? 'Enem.' : 'PNJ';
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({roleTag})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="text-[10.5px] font-bold text-[#f2e0b6] truncate">
                    {targetObj.name}
                  </div>
                )}
                <div className="grid grid-cols-4 gap-1">
                  {[5, 10, 15, 30].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        onGrantMoveFeet(targetObj.id, val);
                        setGrantMoveOpen(false);
                      }}
                      className="py-1 rounded-lg bg-[#14532d]/80 hover:bg-[#166534] border border-[#4ade80]/50 text-[#dcfce7] text-[10px] font-mono font-bold transition-colors"
                    >
                      +{val}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="5"
                    step="5"
                    value={customMoveFt}
                    onChange={e => setCustomMoveFt(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        const val = parseInt(customMoveFt, 10);
                        if (val > 0) {
                          onGrantMoveFeet(targetObj.id, val);
                          setGrantMoveOpen(false);
                        }
                      }
                    }}
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#0c0704] border border-[#8b6914]/50 text-[#f2e0b6] text-[11px] font-mono focus:outline-none focus:border-[#4ade80]"
                    placeholder="Pies..."
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = parseInt(customMoveFt, 10);
                      if (val > 0) {
                        onGrantMoveFeet(targetObj.id, val);
                        setGrantMoveOpen(false);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#166534] hover:bg-[#15803d] border border-[#4ade80]/60 text-[#dcfce7] text-[10.5px] font-bold transition-colors"
                  >
                    Dar
                  </button>
                </div>
                {tBonus > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onGrantMoveFeet(targetObj.id, 'clear');
                      setGrantMoveOpen(false);
                    }}
                    className="w-full py-1 rounded-lg bg-[#3a1212]/90 hover:bg-[#5c1616] border border-[#ef4444]/45 text-[#fecaca] text-[10px] font-bold transition-colors"
                  >
                    Quitar extra (-{tBonus} ft)
                  </button>
                )}
              </div>
            );
          })()}
        </div>
          </>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0c4a6e]/65 border border-[#38bdf8]/45 text-[#bae6fd] text-[9.5px] font-bold">
            <i className="ph-bold ph-compass text-xs text-[#7dd3fc]"></i>
            <span>Sin turnos</span>
          </span>
        )}

        {/* BG3 End Turn Button */}
        {combatActive && onEndTurn && (
          isPlayerView && !isActiveTurn ? (
            <span className="px-2.5 py-1 rounded-full bg-[#1c130b]/90 border border-[#8b6914]/40 text-[#c9a96e] text-[10px] font-cinzel font-bold tracking-wide inline-flex items-center gap-1 flex-shrink-0">
              <i className="ph-bold ph-hourglass-medium text-xs text-[#d4a84b]"></i>
              <span>Esperando turno</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onEndTurn}
              title="Finalizar turno y pasar al siguiente en iniciativa"
              className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#9a1c1c] to-[#b91c1c] hover:brightness-110 border border-[#f5d07a]/75 text-[#fef3c7] text-[10px] font-cinzel font-extrabold tracking-wide inline-flex items-center gap-1 shadow-[0_0_12px_rgba(185,28,28,0.45)] transition-all flex-shrink-0"
            >
              <span>Finalizar turno</span>
              <i className="ph-bold ph-caret-right text-xs text-[#f5d07a]"></i>
            </button>
          )
        )}
      </div>

      {/* 2. Bottom-Center Slim Customizable Hotbar ONLY (maximizes map space) */}
      <div
        onPointerDown={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-[43] flex flex-col items-center gap-1.5 select-none max-w-[calc(100%-240px)]"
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
                <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#a08060] mb-1.5 flex items-center justify-between gap-2">
                  <span>Orden actual (teclas 1–9)</span>
                  <span className="text-[8.5px] font-semibold normal-case text-[#c9a96e]/85">Arrastra para reordenar</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {slots.map((s, idx) => {
                    const isDragging = dragIdx === idx;
                    const isDropTarget = dragOverIdx === idx && dragIdx !== null && dragIdx !== idx;
                    return (
                      <div
                        key={s.id}
                        draggable
                        onDragStart={e => handleSlotDragStart(e, idx)}
                        onDragOver={e => handleSlotDragOver(e, idx)}
                        onDrop={e => handleSlotDrop(e, idx)}
                        onDragEnd={handleSlotDragEnd}
                        className={`inline-flex items-center gap-1 pl-1 pr-1 py-0.5 rounded-lg border text-[10px] font-bold cursor-grab active:cursor-grabbing transition-all ${
                          isDragging
                            ? 'opacity-40 scale-95 bg-[#1b1109] border-[#8b6914]/50'
                            : isDropTarget
                              ? 'bg-[#3d2512] border-[#facc15] ring-2 ring-[#facc15]/60 scale-[1.03]'
                              : 'bg-[#24160b] border-[#d4a84b]/45 hover:border-[#f5d07a]'
                        }`}
                      >
                        <i className="ph-bold ph-dots-six-vertical text-[10px] text-[#8b6914] flex-shrink-0" aria-hidden="true"></i>
                        <span className="font-mono text-[9px] text-[#f5d07a]">{idx + 1}.</span>
                        <span className="truncate max-w-[84px]">{s.label}</span>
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
                    );
                  })}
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

        {/* BG3 Rich Floating Hover Tooltip (outside overflow-x-auto so it never clips) */}
        {hotbarOpen && !editOpen && hoveredSlot?.slot && (
          <div
            role="tooltip"
            className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 pointer-events-none z-50 w-max max-w-[300px] min-w-[210px] rounded-xl bg-[#140c06]/96 border border-[#d4a84b]/70 shadow-[0_14px_34px_rgba(0,0,0,0.88)] backdrop-blur-md px-3 py-2 text-left space-y-1"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-cinzel font-bold text-xs text-[#fde68a] leading-tight">
                {hoveredSlot.slot.label}
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold border leading-none ${
                    hoveredSlot.slot.cost === 'bonus'
                      ? 'bg-[#78350f]/80 border-[#fb923c]/70 text-[#ffedd5]'
                      : hoveredSlot.slot.cost === 'reaction'
                      ? 'bg-[#4c1d95]/80 border-[#c084fc]/70 text-[#f3e8ff]'
                      : 'bg-[#14532d]/80 border-[#4ade80]/70 text-[#dcfce7]'
                  }`}
                >
                  {hoveredSlot.slot.cost === 'bonus'
                    ? 'Adicional'
                    : hoveredSlot.slot.cost === 'reaction'
                    ? 'Reacción'
                    : 'Acción'}
                </span>
                {hoveredSlot.hotkey && (
                  <kbd className="px-1 py-0.5 rounded bg-[#2c1a0e] border border-[#d4a84b]/50 text-[8.5px] font-mono font-bold text-[#f2d08b] leading-none">
                    [{hoveredSlot.hotkey}]
                  </kbd>
                )}
              </div>
            </div>
            <div className="text-[9.5px] uppercase tracking-wider text-[#b59a74] font-bold">
              {hoveredSlot.slot.groupLabel || 'Acción'}
              {hoveredSlot.slot.badge ? ` · ${hoveredSlot.slot.badge}` : ''}
            </div>
            {(hoveredSlot.slot.detail || hoveredSlot.slot.title) && (
              <div className="text-[11px] text-[#f2e0b6] leading-snug">
                {hoveredSlot.slot.detail || hoveredSlot.slot.title}
              </div>
            )}
            {hoveredSlot.slot.subdetail && (
              <div className="text-[10px] text-[#c2a882] leading-snug">
                {hoveredSlot.slot.subdetail}
              </div>
            )}
            {hoveredSlot.slot.spent && !lockedOutOfTurn && (
              <div className="text-[10px] font-bold text-[#f87171] pt-0.5 border-t border-[#8b6914]/25">
                Recurso agotado en este turno
              </div>
            )}
            {lockedOutOfTurn && (
              <div className="text-[10px] font-bold text-[#fbbf24] pt-0.5 border-t border-[#8b6914]/25">
                Esperando tu turno en iniciativa
              </div>
            )}
          </div>
        )}

        {/* Slim Bottom Hotbar or Compact Collapsed Pill */}
        {hotbarOpen ? (
          <div className="vtt-pop-in flex items-center gap-1 px-2 pt-2.5 pb-1.5 rounded-2xl bg-[#110a05]/90 border border-[#d4a84b]/50 shadow-[0_10px_28px_rgba(0,0,0,0.8)] backdrop-blur-md overflow-x-auto max-w-full custom-scrollbar">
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
              const showDivider = idx > 0 && slots[idx - 1].group !== slot.group;
              const isSpellSlot = slot.group === 'spells';
              return (
                <Fragment key={slot.id}>
                  {showDivider && (
                    <div
                      aria-hidden="true"
                      className="w-px h-8 mx-1 flex-shrink-0 bg-gradient-to-b from-transparent via-[#d4a84b]/60 to-transparent"
                    />
                  )}
                  <button
                    type="button"
                    draggable={editOpen}
                    onDragStart={editOpen ? (e => handleSlotDragStart(e, idx)) : undefined}
                    onDragOver={editOpen ? (e => handleSlotDragOver(e, idx)) : undefined}
                    onDrop={editOpen ? (e => handleSlotDrop(e, idx)) : undefined}
                    onDragEnd={editOpen ? handleSlotDragEnd : undefined}
                    onClick={
                      editOpen
                        ? undefined
                        : lockedOutOfTurn
                          ? () => {
                              window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
                                detail: { creatureId: creature.id, text: 'ESPERA TU TURNO', tone: 'miss' },
                              }));
                            }
                          : slot.onRun
                    }
                    aria-label={`${slot.title}${hotkey ? ` [Tecla ${hotkey}]` : ''}`}
                    onMouseEnter={() => setHoveredSlot({ slot, hotkey })}
                    onMouseLeave={() => setHoveredSlot(prev => (prev?.slot?.id === slot.id ? null : prev))}
                    onFocus={() => setHoveredSlot({ slot, hotkey })}
                    onBlur={() => setHoveredSlot(prev => (prev?.slot?.id === slot.id ? null : prev))}
                    className={`group relative w-[52px] h-[52px] rounded-xl bg-gradient-to-b ${slot.bg} border flex flex-col items-center justify-center gap-0.5 px-1 transition-all flex-shrink-0 shadow-inner ${
                      editOpen
                        ? dragIdx === idx
                          ? 'opacity-40 scale-95 cursor-grabbing border-[#d4a84b]/60'
                          : dragOverIdx === idx && dragIdx !== null
                            ? 'cursor-grab border-[#facc15] ring-2 ring-[#facc15]/75 scale-105'
                            : 'cursor-grab active:cursor-grabbing border-[#d4a84b]/80 border-dashed hover:border-[#f5d07a]'
                        : lockedOutOfTurn
                          ? 'opacity-45 grayscale-[40%] cursor-not-allowed border-[#57534e]/45'
                          : slot.spent
                            ? 'opacity-45 grayscale-[45%] border-[#57534e]/40 hover:-translate-y-0.5 hover:brightness-115 active:scale-95'
                            : isSpellSlot
                              ? 'border-[#d4a84b]/55 shadow-[inset_0_1px_0_rgba(242,208,139,0.14)] hover:border-[#f5d07a] hover:-translate-y-0.5 hover:brightness-115 active:scale-95'
                              : 'border-[#8b6914]/65 hover:border-[#f5d07a] hover:-translate-y-0.5 hover:brightness-115 active:scale-95'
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
                      label={slot.label}
                      item={slot.item}
                      damageType={slot.damageType}
                      spellName={slot.spellName}
                      school={slot.school}
                      description={slot.description}
                    />
                    <span className="text-[8px] font-bold text-[#f2e0b6] leading-none truncate w-full text-center">
                      {slot.short}
                    </span>
                    {slot.badge && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 px-1.5 py-px rounded-full bg-[#1a0f08] border border-[#d4a84b]/65 text-[7px] font-mono font-black text-[#fde68a] leading-[11px] whitespace-nowrap">
                        {slot.badge}
                      </span>
                    )}
                  </button>
                </Fragment>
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

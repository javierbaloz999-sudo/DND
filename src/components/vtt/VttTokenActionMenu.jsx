import { useState, useMemo, useEffect } from 'react';
import Bg3HotbarIcon, { resolveSpellIconSpec } from './Bg3HotbarIcon.jsx';
import { SCHOOL_COLORS, WARLOCK_SLOTS } from '../../constants/index.js';
import { getAllSpellsMap } from '../../utils/customSpells.js';
import {
  parseSpellTargeting,
  parseSpellRangeFt,
  normalizeSaveAbilityKey,
} from '../../utils/spellMath.js';
import { rollDice } from '../../utils/dice.js';
import { computeWeaponRolls } from '../../utils/weaponMath.js';
import { hasConfiguredSpellSlots } from '../../utils/vttWeaponAttack.js';
import { detectEmanationRadiusFt } from '../../utils/combatHelpers.js';

const TACTICAL_ACTIONS = [
  { id: 'dash', label: 'Correr (Dash)', icon: 'ph-person-simple-run', note: 'Duplica su velocidad este turno' },
  { id: 'dodge', label: 'Esquivar', icon: 'ph-shield', note: 'Ataques contra él con desventaja; ventaja en salv. DES' },
  { id: 'disengage', label: 'Destrabarse', icon: 'ph-footprints', note: 'Su movimiento no provoca ataques de oportunidad' },
  { id: 'help', label: 'Ayudar', icon: 'ph-handshake', note: '5 ft · Elige un aliado para reanimar (0 PV) o darle Ventaja' },
  { id: 'hide', label: 'Esconderse', icon: 'ph-eye-slash', note: 'Sigilo CD 15 (2024) para quedar Invisible' },
  { id: 'search', label: 'Buscar (Search)', icon: 'ph-magnifying-glass', note: 'Prueba de Percepción o Investigación (ocultos/trampas)' },
  { id: 'study', label: 'Estudiar (Study)', icon: 'ph-book-open-text', note: 'Prueba de Arcano, Historia, Investigación, Nat. o Religión' },
  { id: 'influence', label: 'Influenciar', icon: 'ph-chats-circle', note: 'Persuasión, Engaño, Intimidación, Interpr. o Trato Animal' },
  { id: 'utilize', label: 'Utilizar (Utilize)', icon: 'ph-wrench', note: 'Usar un objeto no mágico o activar un mecanismo' },
  { id: 'ready', label: 'Preparar (Ready)', icon: 'ph-hourglass-medium', note: 'Prepara una acción con disparador para usar como Reacción' },
];

const LEVEL_SHORT = ['Truco', 'Nv.1', 'Nv.2', 'Nv.3', 'Nv.4', 'Nv.5', 'Nv.6', 'Nv.7', 'Nv.8', 'Nv.9'];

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
    // Check if creature has slots of that level at all (even at 0)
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

/**
 * Expedition 33-inspired floating tactical ribbon menu anchored beside a clicked VTT token.
 */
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

export default function VttTokenActionMenu({
  creature,
  economy = null,
  isPlayerView = false,
  anchorX = 0,
  anchorY = 0,
  flipLeft = false,
  onOpenFullSheet,
  onUpdateClassResource = null,
  onSendLogEntry = null,
  onClose,
}) {
  const [activeSub, setActiveSub] = useState(null); // null | 'attack' | 'magic' | 'actions' | 'items'

  const spellsMap = useMemo(() => getAllSpellsMap(), []);

  const weapons = useMemo(
    () => (Array.isArray(creature?.weapons) ? creature.weapons.filter(w => w && w.name) : []),
    [creature]
  );

  const spellEntries = useMemo(() => {
    const rawNames = Array.isArray(creature?.spells) ? creature.spells : [];
    const unique = [...new Set(rawNames.filter(Boolean))];
    return unique
      .map(name => {
        const data = spellsMap[name] || { name, level: 0, school: '' };
        const level = Number(data.level) || 0;
        const slot = resolveBestSpellSlot(creature, level);
        return { name, data, level, slot };
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  }, [creature, spellsMap]);

  const nonSlotResources = useMemo(() => {
    const res = creature?.classResources;
    if (!res || typeof res !== 'object') return [];
    return Object.entries(res)
      .filter(([key, val]) => !/^slot\d+$/.test(key) && key !== 'pactSlots' && val && Number(val.max) > 0)
      .map(([key, val]) => ({ key, ...val }));
  }, [creature]);

  const consumables = useMemo(() => {
    const items = Array.isArray(creature?.items) ? creature.items : [];
    return items.filter(it => {
      const name = typeof it === 'string' ? it : (it?.name || '');
      return /poci[oó]n|elixir|pergamino|ant[ií]doto|bomba|frasco|aceite|agua bendita|veneno|scroll|potion/i.test(name);
    });
  }, [creature]);

  const healingPotions = useMemo(() => {
    const items = Array.isArray(creature?.items) ? creature.items : [];
    return items.filter(it => {
      const name = typeof it === 'string' ? it : (it?.name || '');
      const qty = typeof it === 'object' ? (Number(it?.quantity ?? 1) || 0) : 1;
      if (qty <= 0) return false;
      return /poci[oó]n.*cur|healing\s*potion|elixir.*cur|b[aá]lsamo.*cur/i.test(name);
    });
  }, [creature]);

  const totalItemsCount = useMemo(
    () => (Array.isArray(creature?.items) ? creature.items.length : 0),
    [creature]
  );

  const hasSpells = spellEntries.length > 0;

  const openBackpack = () => {
    window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', {
      detail: { creatureId: creature.id, tab: 'bag', isPlayerView: Boolean(isPlayerView) },
    }));
    onClose?.();
  };

  // Keyboard shortcuts while the Expedition 33 menu is open
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        e.preventDefault();
        e.stopPropagation();
        if (activeSub) setActiveSub(null);
        else onClose?.();
      } else if (k === 'f') {
        e.preventDefault();
        e.stopPropagation();
        setActiveSub(prev => (prev === 'attack' ? null : 'attack'));
      } else if (k === 'e' && hasSpells) {
        e.preventDefault();
        e.stopPropagation();
        setActiveSub(prev => (prev === 'magic' ? null : 'magic'));
      } else if (k === 'w') {
        e.preventDefault();
        e.stopPropagation();
        setActiveSub(prev => (prev === 'actions' ? null : 'actions'));
      } else if (k === 'q') {
        e.preventDefault();
        e.stopPropagation();
        window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', {
          detail: { creatureId: creature?.id, tab: 'bag', isPlayerView: Boolean(isPlayerView) },
        }));
        onClose?.();
      } else if (k === 'c') {
        e.preventDefault();
        e.stopPropagation();
        onOpenFullSheet?.('combate');
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeSub, hasSpells, creature?.id, isPlayerView, onOpenFullSheet, onClose]);

  if (!creature) return null;

  const handleCastSpell = (entry) => {
    const { name, data, level, slot } = entry;
    const canSpend = level === 0 || (Boolean(slot) && slot.current > 0);
    if (!canSpend) return;

    const castLevel = slot ? slot.slotLevel : level;
    const targeting = parseSpellTargeting(name, data, creature, castLevel);
    const action = targeting.action;

    const commitCast = () => {
      if (slot && !slot.freeNpc && slot.current > 0 && onUpdateClassResource) {
        onUpdateClassResource(creature.id, slot.key, slot.current - 1);
      }
      if (data.concentration && creature.id) {
        window.dispatchEvent(new CustomEvent('dnd-set-concentration', {
          detail: { creatureId: creature.id, spellName: data.name || name },
        }));
      }
      const emRadius = detectEmanationRadiusFt(data.name || name, data);
      if (emRadius > 0 && creature.id) {
        window.dispatchEvent(new CustomEvent('dnd-set-token-aura', {
          detail: { creatureId: creature.id, radiusFt: emRadius, label: data.name || name, color: '#f5d07a' },
        }));
      }
      const ct = String(data.castingTime || data.casting_time || '')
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
          spentSpellSlot: Boolean(slot && level > 0),
        },
      }));
    };

    onClose?.();

    if (targeting.parsedArea) {
      const detail = {
        casterId: creature.id,
        spellName: data.name || name,
        spellLevel: castLevel,
        areaKind: targeting.parsedArea.kind,
        sizeFt: targeting.parsedArea.sizeFt,
        areaLabel: action.area,
        rangeFt: parseSpellRangeFt(data.range),
        rangeLabel: data.range || '',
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

    const targetDetail = {
      casterId: creature.id,
      casterName: creature.name || '',
      spellName: data.name || name,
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
      rangeLabel: data.range || '',
      scaledNote: action.scaledNote || '',
      onConfirmCast: commitCast,
      handled: false,
    };
    window.dispatchEvent(new CustomEvent('dnd-cast-spell-target', { detail: targetDetail }));
  };

  const handleQuickWeaponRoll = (weapon) => {
    const detail = {
      attackerId: creature.id,
      weapon,
      handled: false,
    };
    window.dispatchEvent(new CustomEvent('dnd-attack-weapon-target', { detail }));
    onClose?.();
    if (detail.handled) return;

    // Fallback outside VTT map
    const hitRaw = String(weapon.hit || '').trim();
    const hitMatch = hitRaw.match(/[+-]?\d+/);
    const hitMod = hitMatch ? parseInt(hitMatch[0], 10) : 0;
    const hitNotation = hitMod >= 0 ? `1d20+${hitMod}` : `1d20${hitMod}`;
    rollDice(hitNotation, `Ataque · ${creature.name} — ${weapon.name}`, null, null, { force: true });
  };

  const handleQuickWeaponDamage = (e, weapon) => {
    e.stopPropagation();
    const dmgExpr = String(weapon.dmg || '').match(/\d+d\d+(?:\s*[+-]\s*\d+)?/i)?.[0];
    if (!dmgExpr) return;
    rollDice(dmgExpr, `Daño · ${creature.name} — ${weapon.name}`, null, null, { force: true });
    onClose?.();
  };

  const handleTacticalAction = (act) => {
    if (act.id === 'help') {
      window.dispatchEvent(new CustomEvent('dnd-physical-action', {
        detail: { kind: 'help', actorId: creature.id, rangeFt: 5 },
      }));
      onClose?.();
      return;
    }
    if (act.id === 'hide') {
      window.dispatchEvent(new CustomEvent('dnd-physical-action', {
        detail: { kind: 'hide', actorId: creature.id },
      }));
      onClose?.();
      return;
    }
    window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
      detail: {
        creatureId: creature.id,
        kind: 'action',
        dash: act.id === 'dash',
        disengage: act.id === 'disengage',
        dodge: act.id === 'dodge',
        ready: act.id === 'ready',
      },
    }));
    onSendLogEntry?.({
      id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: creature.name || 'DM',
      text: `⚔️ ${creature.name} usa **${act.label}**: ${act.note}.`,
      ts: Date.now(),
    });
    onClose?.();
  };

  const handleStartShove = () => {
    window.dispatchEvent(new CustomEvent('dnd-physical-action', {
      detail: { kind: 'shove', actorId: creature.id },
    }));
    onClose?.();
  };

  const handleStartThrowPotion = (potionItem = null) => {
    const diceExpr = parsePotionHealDice(potionItem);
    window.dispatchEvent(new CustomEvent('dnd-physical-action', {
      detail: {
        kind: 'throw_potion',
        actorId: creature.id,
        potionItem,
        diceExpr,
      },
    }));
    onClose?.();
  };

  const handleSpendResource = (res) => {
    if (!onUpdateClassResource || res.current <= 0) return;
    onUpdateClassResource(creature.id, res.key, res.current - 1);
    onSendLogEntry?.({
      id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: creature.name || 'DM',
      text: `✨ ${creature.name} usa **${res.label || res.key}** (${res.current - 1}/${res.max} restantes).`,
      ts: Date.now(),
    });
  };

  const ribbons = [
    {
      id: 'attack',
      keyHint: 'F',
      label: 'Atacar',
      sub: weapons.length > 0 ? `${weapons.length}` : null,
      icon: 'ph-sword',
      accent: '#f59e0b',
      onClick: () => setActiveSub(prev => (prev === 'attack' ? null : 'attack')),
    },
    ...(hasSpells ? [{
      id: 'magic',
      keyHint: 'E',
      label: 'Magia',
      sub: `${spellEntries.length}`,
      icon: 'ph-sparkle',
      accent: '#c084fc',
      onClick: () => setActiveSub(prev => (prev === 'magic' ? null : 'magic')),
    }] : []),
    {
      id: 'actions',
      keyHint: 'W',
      label: 'Acciones',
      sub: nonSlotResources.length > 0 ? `${nonSlotResources.length}` : null,
      icon: 'ph-lightning',
      accent: '#38bdf8',
      onClick: () => setActiveSub(prev => (prev === 'actions' ? null : 'actions')),
    },
    {
      id: 'bag',
      keyHint: 'Q',
      label: 'Mochila',
      sub: totalItemsCount > 0 ? `${totalItemsCount}` : null,
      icon: 'ph-backpack',
      accent: '#4ade80',
      onClick: openBackpack,
    },
    {
      id: 'sheet',
      keyHint: 'C',
      label: 'Ficha',
      sub: null,
      icon: 'ph-scroll',
      accent: '#e8d4a8',
      onClick: () => {
        onOpenFullSheet?.('combate');
        onClose?.();
      },
    },
  ];

  // Slight organic staggered offsets reminiscent of Expedition 33 ribbons
  const staggerOffsets = [0, 6, 10, 6, 2];

  return (
    <div
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      onContextMenu={e => { e.preventDefault(); e.stopPropagation(); }}
      style={{
        position: 'absolute',
        left: `${anchorX}px`,
        top: `${anchorY}px`,
        transform: flipLeft ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
      }}
      className="z-[47] flex items-start gap-2.5 select-none pointer-events-auto"
    >
      {/* Submenu panel (renders on left when flipLeft is true) */}
      {activeSub && flipLeft && (
        <SubmenuPanel
          activeSub={activeSub}
          creature={creature}
          weapons={weapons}
          spellEntries={spellEntries}
          nonSlotResources={nonSlotResources}
          consumables={consumables}
          healingPotions={healingPotions}
          onQuickWeaponRoll={handleQuickWeaponRoll}
          onQuickWeaponDamage={handleQuickWeaponDamage}
          onCastSpell={handleCastSpell}
          onTacticalAction={handleTacticalAction}
          onStartShove={handleStartShove}
          onStartThrowPotion={handleStartThrowPotion}
          onSpendResource={handleSpendResource}
          onOpenFullSheet={(tab) => { onOpenFullSheet?.(tab); onClose?.(); }}
        />
      )}

      {/* Main Expedition 33 Painterly Ribbon Stack */}
      <div className={`flex flex-col ${flipLeft ? 'items-end' : 'items-start'} gap-1`}>
        {/* Subtle gold whisper nameplate */}
        <div
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0d0805]/90 border border-[#d4a84b]/45 shadow-lg backdrop-blur-sm mb-0.5"
          style={{ marginLeft: flipLeft ? 0 : '2px', marginRight: flipLeft ? '2px' : 0 }}
        >
          <span className="font-cinzel font-bold text-[10px] text-[#f5d07a] max-w-[125px] truncate">
            {creature.name}
          </span>
          <span className="text-[9px] font-mono text-[#c9a96e]">
            {creature.currentHp ?? 0}/{creature.maxHp ?? 0}
          </span>
          <span className="text-[9px] font-mono text-[#a08060]">
            CA {creature.ac ?? 10}
          </span>
          {economy && (
            <span className="inline-flex items-center gap-0.5 pl-0.5" title="Acción · Adicional · Reacción">
              <span className={`w-1.5 h-1.5 rounded-full ${economy.action !== false ? 'bg-[#4ade80]' : 'bg-[#44403c]'}`} />
              <span className={`w-1.5 h-1.5 rotate-45 rounded-[1px] ${economy.bonus !== false ? 'bg-[#fb923c]' : 'bg-[#44403c]'}`} />
              <span className={`w-1.5 h-1.5 rounded-full ${economy.reaction !== false ? 'bg-[#c084fc]' : 'bg-[#44403c]'}`} />
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Cerrar (Esc)"
            className="text-[#8a7052] hover:text-[#f2e0b6] transition-colors"
          >
            <i className="ph-bold ph-x text-[9.5px]"></i>
          </button>
        </div>

        {/* Compact Tapered Black & Gold Ribbons */}
        {ribbons.map((r, idx) => {
          const isActive = activeSub === r.id;
          const offset = staggerOffsets[idx % staggerOffsets.length];
          return (
            <button
              key={r.id}
              type="button"
              onClick={r.onClick}
              style={{
                marginLeft: flipLeft ? 0 : `${offset}px`,
                marginRight: flipLeft ? `${offset}px` : 0,
                clipPath: flipLeft
                  ? 'polygon(10px 0%, 100% 0%, 100% 100%, 0% 100%)'
                  : 'polygon(0% 0%, calc(100% - 10px) 0%, 100% 100%, 0% 100%)',
              }}
              className={`group relative min-w-[136px] px-2.5 py-1 flex items-center gap-2 transition-all duration-150 shadow-[0_4px_14px_rgba(0,0,0,0.72)] border-b-[1.5px] ${
                isActive
                  ? 'bg-gradient-to-r from-[#2c1a0a]/95 via-[#1f1207]/95 to-[#120a04]/92 border-[#f5d07a] translate-x-1'
                  : 'bg-gradient-to-r from-[#120a05]/90 via-[#0e0804]/86 to-[#0a0603]/78 hover:from-[#26170b]/95 hover:to-[#140c06]/90 border-[#d4a84b]/65 hover:border-[#f5d07a] hover:translate-x-1'
              }`}
            >
              {/* Crisp Expedition 33 Hotkey Box */}
              <span
                className={`w-4 h-4 rounded-[3px] border text-[9px] font-mono font-black flex items-center justify-center flex-shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#f5d07a] border-[#fef08a] text-[#140d07]'
                    : 'bg-[#1a1008]/90 border-[#d4a84b]/75 text-[#f5d07a] group-hover:bg-[#d4a84b] group-hover:text-[#140d07]'
                }`}
              >
                {r.keyHint}
              </span>

              {/* Label */}
              <span className="font-cinzel font-bold text-[11.5px] tracking-wide text-[#f2e0b6] group-hover:text-white flex-1 text-left">
                {r.label}
              </span>

              {/* Count / Icon */}
              {r.sub && (
                <span className="text-[9px] font-mono font-bold text-[#c9a96e]/90">
                  {r.sub}
                </span>
              )}
              <i
                className={`ph-bold ${r.icon} text-[11px] opacity-85 group-hover:opacity-100`}
                style={{ color: r.accent }}
              ></i>
            </button>
          );
        })}
      </div>

      {/* Submenu panel (renders on right by default) */}
      {activeSub && !flipLeft && (
        <SubmenuPanel
          activeSub={activeSub}
          creature={creature}
          weapons={weapons}
          spellEntries={spellEntries}
          nonSlotResources={nonSlotResources}
          consumables={consumables}
          healingPotions={healingPotions}
          onQuickWeaponRoll={handleQuickWeaponRoll}
          onQuickWeaponDamage={handleQuickWeaponDamage}
          onCastSpell={handleCastSpell}
          onTacticalAction={handleTacticalAction}
          onStartShove={handleStartShove}
          onStartThrowPotion={handleStartThrowPotion}
          onSpendResource={handleSpendResource}
          onOpenFullSheet={(tab) => { onOpenFullSheet?.(tab); onClose?.(); }}
        />
      )}
    </div>
  );
}

function SubmenuPanel({
  activeSub,
  creature,
  weapons,
  spellEntries,
  nonSlotResources,
  consumables,
  healingPotions = [],
  onQuickWeaponRoll,
  onQuickWeaponDamage,
  onCastSpell,
  onTacticalAction,
  onStartShove,
  onStartThrowPotion,
  onSpendResource,
  onOpenFullSheet,
}) {
  return (
    <div className="w-[260px] max-h-[340px] rounded-xl bg-[#110a05]/95 border border-[#d4a84b]/60 shadow-[0_14px_34px_rgba(0,0,0,0.8)] backdrop-blur-md flex flex-col overflow-hidden text-[#f2e0b6]">
      {activeSub === 'attack' && (
        <>
          <div className="px-3 py-1.5 bg-[#1d1209] border-b border-[#8b6914]/40 flex items-center justify-between">
            <span className="font-cinzel font-bold text-[11px] text-[#f5d07a]">Armas y Ataques</span>
            <button
              type="button"
              onClick={() => onOpenFullSheet('combate')}
              className="text-[9.5px] font-bold text-[#c9a96e] hover:text-[#f5d07a]"
            >
              Ver todo →
            </button>
          </div>
          <div className="overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {weapons.length === 0 ? (
              <div className="text-center py-4 text-[11px] text-[#a08060]">
                Sin armas cargadas.
                <button
                  type="button"
                  onClick={() => onOpenFullSheet('combate')}
                  className="block mx-auto mt-1.5 px-2.5 py-1 rounded bg-[#2a1a0e] hover:bg-[#3d2512] text-[#f5d07a] text-[10px] font-bold"
                >
                  Abrir pestaña Combate
                </button>
              </div>
            ) : (
              weapons.map((w, i) => {
                const wCalc = computeWeaponRolls(w, creature);
                const hitTxt = wCalc.hitDisplay || w.hit || '';
                const dmgTxt = wCalc.dmgNotation || w.dmg || '';
                return (
                <div
                  key={`${w.name}_${i}`}
                  onClick={() => onQuickWeaponRoll(w)}
                  className="px-2 py-1.5 rounded-lg bg-[#1c120a] hover:bg-[#2c1b0e] border border-[#8b6914]/35 hover:border-[#d4a84b]/70 cursor-pointer flex items-center justify-between gap-2 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#120b06] border border-[#8b6914]/50 flex items-center justify-center flex-shrink-0 overflow-hidden">
                      <Bg3HotbarIcon kind="weapon" subkind={w.name} label={w.name} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#f2e0b6] truncate">{w.name}</div>
                      <div className="text-[10px] font-mono text-[#c9a96e]">
                        {hitTxt ? `Atq ${hitTxt}` : 'Ataque'} {dmgTxt ? `· ${dmgTxt}` : ''}
                      </div>
                    </div>
                  </div>
                  {dmgTxt && /\d+d\d+/.test(dmgTxt) && (
                    <button
                      type="button"
                      onClick={e => onQuickWeaponDamage(e, { ...w, dmg: dmgTxt })}
                      title="Tirar daño directo"
                      className="px-1.5 py-1 rounded bg-[#5c1616] hover:bg-[#7a1c1c] border border-[#f87171]/40 text-[9.5px] font-mono font-bold text-[#fecaca] flex-shrink-0"
                    >
                      Daño
                    </button>
                  )}
                </div>
                );
              })
            )}
          </div>
        </>
      )}

      {activeSub === 'magic' && (
        <>
          <div className="px-3 py-1.5 bg-[#1d1209] border-b border-[#8b6914]/40 flex items-center justify-between">
            <span className="font-cinzel font-bold text-[11px] text-[#e9d5ff]">Grimorio · Castear</span>
            <button
              type="button"
              onClick={() => onOpenFullSheet('magia')}
              className="text-[9.5px] font-bold text-[#c9a96e] hover:text-[#f5d07a]"
            >
              Ver magia →
            </button>
          </div>
          <div className="overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {economy?.spellSlotSpent && (
              <div className="px-2 py-1 rounded-lg bg-[#78350f]/60 border border-[#fbbf24]/50 text-[9.5px] font-bold text-[#fde68a] flex items-center gap-1.5">
                <i className="ph-bold ph-warning text-xs flex-shrink-0"></i>
                <span>Regla 2024: ya gastaste 1 espacio de conjuro este turno (trucos o conjuros sin ranura siguen libres).</span>
              </div>
            )}
            {spellEntries.map(entry => {
              const sc = SCHOOL_COLORS[entry.data?.school] || { color: '#c084fc', icon: 'ph-sparkle' };
              const spellSpec = resolveSpellIconSpec(entry.name, entry.data?.damageType || '', entry.data?.school || '', entry.data?.description || '');
              const noSlots = entry.level > 0 && (!entry.slot || entry.slot.current <= 0);
              return (
                <button
                  key={entry.name}
                  type="button"
                  disabled={noSlots}
                  onClick={() => onCastSpell(entry)}
                  style={!noSlots ? { borderColor: spellSpec.accent.border } : undefined}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                    noSlots
                      ? 'bg-[#140d07]/60 border-[#8b6914]/20 opacity-45 cursor-not-allowed'
                      : 'bg-[#1c120a] hover:bg-[#2a1d12] hover:brightness-110'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-7 h-7 rounded-lg bg-[#140d07] border flex items-center justify-center flex-shrink-0 overflow-hidden"
                      style={{ borderColor: spellSpec.accent.border }}
                    >
                      <Bg3HotbarIcon
                        kind="spell"
                        damageType={entry.data?.damageType || ''}
                        spellName={entry.name}
                        school={entry.data?.school || ''}
                        description={entry.data?.description || ''}
                        size="sm"
                      />
                    </div>
                    <span className="text-xs font-bold text-[#f2e0b6] truncate">{entry.name}</span>
                    {entry.data?.concentration && (
                      <span className="text-[8px] font-black px-1 rounded bg-[#8b6914]/30 text-[#f5d07a]">C</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className="text-[9.5px] font-mono text-[#c9a96e]">
                      {LEVEL_SHORT[entry.level] || `Nv.${entry.level}`}
                    </span>
                    {entry.slot && !entry.slot.freeNpc && (
                      <span
                        className={`text-[9px] font-mono font-bold px-1 rounded ${
                          entry.slot.current > 0 ? 'bg-[#14532d]/70 text-[#bbf7d0]' : 'bg-[#7f1d1d]/70 text-[#fecaca]'
                        }`}
                      >
                        {entry.slot.current}/{entry.slot.max}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {activeSub === 'actions' && (
        <>
          <div className="px-3 py-1.5 bg-[#1d1209] border-b border-[#8b6914]/40 flex items-center justify-between">
            <span className="font-cinzel font-bold text-[11px] text-[#bae6fd]">Acciones y Clase</span>
            <button
              type="button"
              onClick={() => onOpenFullSheet('clase')}
              className="text-[9.5px] font-bold text-[#c9a96e] hover:text-[#f5d07a]"
            >
              Ver clase →
            </button>
          </div>
          <div className="overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {/* BG3 Physical Actions: Shove & Throw Potion */}
            <div className="pb-1 mb-1 border-b border-[#8b6914]/30 space-y-1">
              <button
                type="button"
                onClick={onStartShove}
                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#2a170a] hover:bg-[#3d210e] border border-[#fb923c]/45 hover:border-[#fbbf24] flex items-center gap-2 transition-colors"
              >
                <div className="w-7 h-7 rounded-lg bg-[#120b06] border border-[#fb923c]/50 flex items-center justify-center flex-shrink-0">
                  <Bg3HotbarIcon kind="tactical" subkind="shove" size="sm" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#ffedd5]">Empujar / Agarrar</div>
                  <div className="text-[9.5px] text-[#c9a96e] truncate">D&D 2024 · CD 8+FUE+Comp. (1 ataque)</div>
                </div>
              </button>

              {healingPotions.length > 0 ? (
                healingPotions.map((pot, idx) => (
                  <button
                    key={pot.id || idx}
                    type="button"
                    onClick={() => onStartThrowPotion(pot)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#0f291c] hover:bg-[#163d29] border border-[#4ade80]/45 hover:border-[#86efac] flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-[#08170f] border border-[#4ade80]/50 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        <Bg3HotbarIcon kind="potion" item={pot} size="sm" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#dcfce7] truncate">Beber / Lanzar {pot.name}</div>
                        <div className="text-[9.5px] text-[#86efac]/80 truncate">Acción Adicional (2024) · 20 ft</div>
                      </div>
                    </div>
                    <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#071a10] text-[#86efac] flex-shrink-0">
                      ×{pot.quantity ?? 1}
                    </span>
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => onStartThrowPotion(null)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#0f2419]/80 hover:bg-[#163625] border border-[#4ade80]/30 hover:border-[#4ade80]/60 flex items-center gap-2 transition-colors"
                >
                  <i className="ph-bold ph-flask text-sm text-[#4ade80] flex-shrink-0"></i>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#bbf7d0]">Beber / Lanzar poción (2d4+2)</div>
                    <div className="text-[9.5px] text-[#86efac]/75 truncate">Acción Adicional (2024) · 20 ft</div>
                  </div>
                </button>
              )}
            </div>

            {nonSlotResources.length > 0 && (
              <div className="pb-1 mb-1 border-b border-[#8b6914]/30 space-y-1">
                {nonSlotResources.map(res => (
                  <button
                    key={res.key}
                    type="button"
                    disabled={res.current <= 0}
                    onClick={() => onSpendResource(res)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#1c1526] hover:bg-[#2c1f3d] disabled:opacity-45 border border-[#c084fc]/35 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="text-xs font-bold text-[#f3e8ff] truncate">{res.label || res.key}</span>
                    <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-[#140d07] text-[#e9d5ff]">
                      {res.current}/{res.max}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {TACTICAL_ACTIONS.map(act => (
              <button
                key={act.id}
                type="button"
                onClick={() => onTacticalAction(act)}
                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#1c120a] hover:bg-[#2a1c0f] border border-[#8b6914]/30 hover:border-[#38bdf8]/55 flex items-center gap-2 transition-colors"
              >
                <i className={`ph-bold ${act.icon} text-sm text-[#7dd3fc] flex-shrink-0`}></i>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#f2e0b6]">{act.label}</div>
                  <div className="text-[9.5px] text-[#a08060] truncate">{act.note}</div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {activeSub === 'items' && (
        <>
          <div className="px-3 py-1.5 bg-[#1d1209] border-b border-[#8b6914]/40 flex items-center justify-between">
            <span className="font-cinzel font-bold text-[11px] text-[#bbf7d0]">Consumibles</span>
            <button
              type="button"
              onClick={() => onOpenFullSheet('perfil')}
              className="text-[9.5px] font-bold text-[#c9a96e] hover:text-[#f5d07a]"
            >
              Ficha completa →
            </button>
          </div>
          <div className="overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {consumables.map((it, idx) => {
              const name = typeof it === 'string' ? it : (it?.name || 'Objeto');
              const qty = typeof it === 'object' && it?.quantity ? it.quantity : null;
              return (
                <button
                  key={`${name}_${idx}`}
                  type="button"
                  onClick={() => {
                    onOpenFullSheet('perfil');
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#1c120a] hover:bg-[#1a2e1f] border border-[#8b6914]/30 hover:border-[#4ade80]/55 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="text-xs font-bold text-[#f2e0b6] truncate">{name}</span>
                  {qty != null && (
                    <span className="text-[10px] font-mono text-[#86efac]">×{qty}</span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

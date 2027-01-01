import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { ModalCornerFiligree } from './vtt/VttOrnaments.jsx';
import { rollDice } from '../utils/dice.js';

function getRivRelation(creature, damageType) {
  if (!creature || !damageType) return null;
  const norm = damageType.toLowerCase();
  if ((creature.immunities || []).some(d => String(d).toLowerCase() === norm)) return 'immune';
  if ((creature.resistances || []).some(d => String(d).toLowerCase() === norm)) return 'resist';
  if ((creature.vulnerabilities || []).some(d => String(d).toLowerCase() === norm)) return 'vuln';
  return null;
}

function applyRiv(rawDamage, riv) {
  const raw = Math.max(0, Number(rawDamage) || 0);
  if (raw <= 0) return 0;
  if (riv === 'immune') return 0;
  if (riv === 'resist') return Math.floor(raw / 2);
  if (riv === 'vuln') return raw * 2;
  return raw;
}

function parseSimpleDice(expr) {
  const m = String(expr || '').trim().match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
  if (!m) return null;
  const count = parseInt(m[1], 10);
  const sides = parseInt(m[2], 10);
  const flat = m[4] ? (m[3] === '-' ? -parseInt(m[4], 10) : parseInt(m[4], 10)) : 0;
  return { count, sides, flat };
}

/**
 * Unified target-resolution modal for:
 *  - Healing spells (Cure Wounds, Healing Word, etc.)
 *  - Auto-hit multi-projectile spells (Magic Missile)
 *  - Spell attack rolls, single or multi-projectile (Fire Bolt, Scorching Ray, Eldritch Blast)
 *  - Targeted utility/buff confirmation (Bless, Shield of Faith, etc.)
 *
 * Uses a single dynamic bottom-right CTA button so the DM never has to move the mouse.
 */
export default function SpellTargetModal({
  config,
  isPlayerView = false,
  helpBuff = null,
  onConsumeHelp = null,
  // config: {
  //   spellName, casterName, targets: [{ creature, count }],
  //   mode: 'single'|'projectiles'|'multi'|'self',
  //   isHealing, isAttack, autoHit, isBuff,
  //   attackBonus, perHitDice, damageType, projectileLabel, scaledNote
  // }
  onApplyHpChange,
  onSendLogEntry = null,
  onClose,
}) {
  const {
    spellName = 'Conjuro',
    casterName = '',
    targets = [],
    isHealing = false,
    isAttack = false,
    autoHit = false,
    attackBonus = 0,
    perHitDice = '',
    damageType = '',
    projectileLabel = 'rayo',
    scaledNote = '',
  } = config || {};

  // Flatten targets into individual slots (1 per dart/ray/target)
  const slots = useMemo(() => {
    const list = [];
    let idx = 0;
    targets.forEach(({ creature, count = 1 }) => {
      if (!creature) return;
      const n = Math.max(1, Number(count) || 1);
      for (let i = 0; i < n; i++) {
        list.push({ slotKey: `${creature.id}_${idx}`, index: idx, creature });
        idx += 1;
      }
    });
    return list;
  }, [targets]);

  const [advMode, setAdvMode] = useState(() => (isAttack && helpBuff ? 'adv' : 'normal')); // 'normal' | 'adv' | 'dis'
  const [rollingKind, setRollingKind] = useState(null); // null | 'attack' | 'damage' | 'heal'
  const helpConsumedRef = useRef(false);

  // Attack results per slotKey: { d20, d20Alt?, bonus, total, outcome: 'hit'|'crit'|'miss'|null }
  const [attackResults, setAttackResults] = useState({});
  // Damage/heal per slotKey: { raw: number, rolls?: number[] }
  const [slotAmounts, setSlotAmounts] = useState({});
  // Manual override for single-roll healing or damage
  const [manualAmount, setManualAmount] = useState('');

  // For autoHit (e.g. Magic Missile), allow toggling individual dart blocked (e.g. Shield spell)
  const [blockedSlots, setBlockedSlots] = useState(() => new Set());

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsedDice = useMemo(() => parseSimpleDice(perHitDice), [perHitDice]);
  const dmgStyle = damageType ? DAMAGE_TYPE_STYLES[damageType] : null;
  const hasDiceRoll = Boolean(String(perHitDice || '').trim());

  // Determine which slots have hit (for attack spells) or are active (for autoHit / healing)
  const getSlotOutcome = (slotKey) => {
    if (isHealing) return 'hit';
    if (autoHit) return blockedSlots.has(slotKey) ? 'miss' : 'hit';
    if (isAttack) return attackResults[slotKey]?.outcome ?? null;
    return 'hit';
  };

  const unrolledAttackSlots = useMemo(
    () => (isAttack ? slots.filter(s => getSlotOutcome(s.slotKey) === null) : []),
    [isAttack, slots, attackResults]
  );

  const hitSlots = useMemo(
    () => slots.filter(s => {
      const out = getSlotOutcome(s.slotKey);
      return out === 'hit' || out === 'crit';
    }),
    [slots, attackResults, blockedSlots, isAttack, autoHit, isHealing]
  );

  const hasAllHitAmounts = useMemo(() => {
    if (!hasDiceRoll) return true;
    if (manualAmount !== '' && Number(manualAmount) > 0) return true;
    if (hitSlots.length === 0) return true;
    return hitSlots.every(s => typeof slotAmounts[s.slotKey]?.raw === 'number');
  }, [hasDiceRoll, manualAmount, hitSlots, slotAmounts]);

  // Dynamic single-CTA stage: 'attack' → 'damage' / 'heal' → 'apply'
  const primaryStage = useMemo(() => {
    if (isAttack && unrolledAttackSlots.length > 0) return 'attack';
    if (isHealing && hasDiceRoll && !hasAllHitAmounts) return 'heal';
    if (!isHealing && hasDiceRoll && hitSlots.length > 0 && !hasAllHitAmounts) return 'damage';
    return 'apply';
  }, [isAttack, unrolledAttackSlots.length, isHealing, hasDiceRoll, hasAllHitAmounts, hitSlots.length]);

  const handleRollAttacks = (rerollAll = false) => {
    const toRoll = rerollAll ? slots : unrolledAttackSlots;
    if (toRoll.length === 0) return;
    if (helpBuff && !helpConsumedRef.current) {
      helpConsumedRef.current = true;
      onConsumeHelp?.();
    }
    const dicePerSlot = advMode === 'normal' ? 1 : 2;
    const totalDice = toRoll.length * dicePerSlot;
    const bonus = Number(attackBonus) || 0;
    const advSuffix = advMode === 'adv' ? ' (Ventaja)' : advMode === 'dis' ? ' (Desventaja)' : '';
    setRollingKind('attack');

    rollDice(
      `${totalDice}d20`,
      `Ataque · ${spellName}${advSuffix}`,
      (_total, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        setAttackResults(prev => {
          const next = { ...prev };
          toRoll.forEach((slot, idx) => {
            const ac = Number(slot.creature.ac) || 10;
            let d20;
            let d20Alt = null;
            if (dicePerSlot === 2) {
              const r1 = typeof arr[idx * 2] === 'number' ? arr[idx * 2] : (Math.floor(Math.random() * 20) + 1);
              const r2 = typeof arr[idx * 2 + 1] === 'number' ? arr[idx * 2 + 1] : (Math.floor(Math.random() * 20) + 1);
              d20 = advMode === 'adv' ? Math.max(r1, r2) : Math.min(r1, r2);
              d20Alt = advMode === 'adv' ? Math.min(r1, r2) : Math.max(r1, r2);
            } else {
              d20 = typeof arr[idx] === 'number' ? arr[idx] : (Math.floor(Math.random() * 20) + 1);
            }
            const total = d20 + bonus;
            let outcome;
            if (d20 === 20) outcome = 'crit';
            else if (d20 === 1) outcome = 'miss';
            else outcome = total >= ac ? 'hit' : 'miss';
            next[slot.slotKey] = {
              d20,
              d20Alt,
              bonus,
              total,
              outcome,
              usedAdvMode: advMode,
              helpedByName: helpBuff?.helperName || '',
            };
          });
          return next;
        });
        setRollingKind(null);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const handleRollEffectDice = () => {
    const active = hitSlots;
    if (active.length === 0 || !hasDiceRoll) return;
    setRollingKind(isHealing ? 'heal' : 'damage');
    setManualAmount('');

    if (parsedDice) {
      // Build total NdS across all active hits (doubling dice count on crits)
      const perSlotCounts = active.map(s => {
        const out = getSlotOutcome(s.slotKey);
        return out === 'crit' ? parsedDice.count * 2 : parsedDice.count;
      });
      const totalDiceCount = perSlotCounts.reduce((a, b) => a + b, 0);
      const notation = `${totalDiceCount}d${parsedDice.sides}`;
      const label = `${isHealing ? 'Curación' : 'Daño'} · ${spellName}${damageType && !isHealing ? ` (${damageType})` : ''}`;

      rollDice(
        notation,
        label,
        (_total, rolls) => {
          const arr = Array.isArray(rolls) ? rolls : [];
          let cursor = 0;
          const next = {};
          active.forEach((slot, i) => {
            const cnt = perSlotCounts[i];
            const slice = [];
            for (let k = 0; k < cnt; k++) {
              const r = typeof arr[cursor] === 'number' ? arr[cursor] : (Math.floor(Math.random() * parsedDice.sides) + 1);
              slice.push(r);
              cursor += 1;
            }
            const sum = slice.reduce((a, b) => a + b, 0) + parsedDice.flat;
            next[slot.slotKey] = { raw: Math.max(0, sum), rolls: slice, flat: parsedDice.flat };
          });
          setSlotAmounts(next);
          setRollingKind(null);
        },
        null,
        { force: true, skipLog: true }
      );
    } else {
      // Fallback for complex dice expression (roll once and apply to active slots)
      rollDice(
        perHitDice,
        `${isHealing ? 'Curación' : 'Daño'} · ${spellName}`,
        (total) => {
          const val = Math.max(0, Number(total) || 0);
          const next = {};
          active.forEach(slot => {
            next[slot.slotKey] = { raw: val };
          });
          setSlotAmounts(next);
          setRollingKind(null);
        },
        null,
        { force: true, skipLog: true }
      );
    }
  };

  const toggleSlotOutcome = (slotKey) => {
    if (autoHit) {
      setBlockedSlots(prev => {
        const next = new Set(prev);
        if (next.has(slotKey)) next.delete(slotKey);
        else next.add(slotKey);
        return next;
      });
      return;
    }
    if (!isAttack) return;
    setAttackResults(prev => {
      const cur = prev[slotKey] || { d20: null, bonus: Number(attackBonus) || 0, total: null, outcome: null };
      const order = ['hit', 'crit', 'miss'];
      const nextIdx = cur.outcome == null ? 0 : (order.indexOf(cur.outcome) + 1) % order.length;
      return {
        ...prev,
        [slotKey]: { ...cur, outcome: order[nextIdx] },
      };
    });
  };

  const getSlotFinalAmount = (slot) => {
    const out = getSlotOutcome(slot.slotKey);
    if (out !== 'hit' && out !== 'crit') return null;
    const raw = manualAmount !== ''
      ? Math.max(0, parseInt(manualAmount, 10) || 0)
      : slotAmounts[slot.slotKey]?.raw;
    if (typeof raw !== 'number') return null;
    if (isHealing) return raw;
    const riv = getRivRelation(slot.creature, damageType);
    return applyRiv(raw, riv);
  };

  const handleApplyAll = () => {
    // Aggregate per unique creature
    const perCreature = new Map();
    slots.forEach(slot => {
      const amt = getSlotFinalAmount(slot);
      if (amt == null) return;
      const prev = perCreature.get(slot.creature.id) || { creature: slot.creature, total: 0, hits: 0 };
      prev.total += amt;
      prev.hits += 1;
      perCreature.set(slot.creature.id, prev);
    });

    const summaryParts = [];
    if (onApplyHpChange && hasDiceRoll) {
      perCreature.forEach(({ creature, total }) => {
        if (total > 0) {
          if (isHealing) {
            emitVttVfx({ kind: 'heal', targetId: creature.id });
          } else {
            emitVttVfx({ kind: 'aoe_burst', targetIds: [creature.id], damageType });
          }
          onApplyHpChange(creature.id, !isHealing, total);
        }
        summaryParts.push(`${creature.name} ${isHealing ? `+${total}` : `−${total}`} PG`);
      });
    } else {
      // Buff / utility spell without damage/healing roll
      const seen = new Set();
      slots.forEach(({ creature }) => {
        if (seen.has(creature.id)) return;
        seen.add(creature.id);
        summaryParts.push(creature.name);
      });
    }

    if (onSendLogEntry) {
      const prefix = isHealing ? '💚' : hasDiceRoll ? '✨' : '🪄';
      const casterTag = casterName ? `${casterName} · ` : '';
      const detailText = summaryParts.length > 0
        ? summaryParts.join(', ')
        : 'Todos los ataques fallaron';
      let attackSummary = '';
      if (isAttack) {
        const atkParts = slots
          .map(s => {
            const r = attackResults[s.slotKey];
            if (!r) return null;
            const bSigned = r.bonus >= 0 ? `+${r.bonus}` : `${r.bonus}`;
            if (r.d20Alt != null) {
              if (r.usedAdvMode === 'adv') {
                const modeTag = r.helpedByName ? `🤝 Ventaja por Ayuda de ${r.helpedByName}` : 'Ventaja';
                return `${modeTag} · 2d20: **${r.d20}** y ${r.d20Alt} -> mejor **${r.d20}** ${bSigned} = **${r.total}**`;
              }
              return `Desventaja · 2d20: ${r.d20Alt} y **${r.d20}** -> menor **${r.d20}** ${bSigned} = **${r.total}**`;
            }
            return `d20: **${r.d20}** ${bSigned} = **${r.total}**`;
          })
          .filter(Boolean);
        if (atkParts.length > 0) attackSummary = ` (${atkParts.join(' · ')})`;
      }
      onSendLogEntry({
        id: `spell_tgt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: isPlayerView ? (casterName || 'PJ') : 'DM · Combate',
        text: `${prefix} ${casterTag}${spellName}${scaledNote ? ` (${scaledNote})` : ''}${attackSummary}: ${detailText}`,
        ts: Date.now(),
      });
    }

    onClose?.();
  };

  const handlePrimaryAction = () => {
    if (rollingKind) return;
    if (primaryStage === 'attack') handleRollAttacks(false);
    else if (primaryStage === 'heal' || primaryStage === 'damage') handleRollEffectDice();
    else handleApplyAll();
  };

  const uniqueTargetCount = useMemo(
    () => new Set(slots.map(s => s.creature.id)).size,
    [slots]
  );

  const atkBonusSigned = Number(attackBonus) >= 0 ? `+${Number(attackBonus) || 0}` : `${Number(attackBonus)}`;
  const hitCount = hitSlots.length;
  const allMissed = isAttack && unrolledAttackSlots.length === 0 && hitCount === 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[74] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Resolver ${spellName}`}
    >
      <div
        className="relative w-full max-w-xl max-h-[86vh] rounded-2xl vtt-panel-stone border-2 border-[#d4a84b]/75 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        <ModalCornerFiligree color="#c084fc" />
        {/* Header */}
        <div
          className={`px-4 py-2.5 border-b border-[#8b6914]/45 flex items-center justify-between gap-2 flex-shrink-0 ${
            isHealing
              ? 'bg-gradient-to-r from-[#0f3322] via-[#13261b] to-[#1a180e]'
              : 'bg-gradient-to-r from-[#2e1638] via-[#26140c] to-[#28190d]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <i
              className={`ph-bold ${isHealing ? 'ph-heart-straight text-[#4ade80]' : (dmgStyle?.icon || 'ph-sparkle')} text-lg flex-shrink-0`}
              style={!isHealing ? { color: dmgStyle?.color || '#c084fc' } : undefined}
            ></i>
            <h2 className="font-cinzel font-bold text-base text-[#f5d07a] truncate">
              {spellName}
            </h2>
            {isAttack && (
              <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b]/75 border border-[#38bdf8]/45 text-[#bae6fd]">
                {atkBonusSigned} Ataque
              </span>
            )}
            {autoHit && !isHealing && hasDiceRoll && (
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#4c1d95]/75 border border-[#c084fc]/50 text-[#f3e8ff]">
                Impacto seguro
              </span>
            )}
            {hasDiceRoll && (
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 text-[#f2d08b]">
                {slots.length > 1 ? `${slots.length}× ` : ''}{perHitDice}{damageType && !isHealing ? ` ${damageType}` : ''}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/45 text-[#e8d4a8] flex items-center justify-center transition-colors flex-shrink-0"
            title="Cerrar (Esc)"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        {/* Compact Utility Strip */}
        {(isAttack || hasDiceRoll) && (
          <div className="px-4 py-2 bg-[#1c120a] border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
            {isAttack ? (
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-lg bg-[#120b06] border border-[#8b6914]/40 p-0.5">
                  {[
                    { id: 'dis', label: 'Desv.' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'adv', label: 'Ventaja' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAdvMode(opt.id)}
                      className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                        advMode === opt.id
                          ? opt.id === 'adv'
                            ? 'bg-[#15803d] text-white'
                            : opt.id === 'dis'
                              ? 'bg-[#7f1d1d] text-white'
                              : 'bg-[#d4a84b] text-[#1a0e05]'
                          : 'text-[#c9a96e]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {helpBuff && (
                  <span className="px-2 py-0.5 rounded-full bg-[#14532d]/80 border border-[#4ade80]/65 text-[#bbf7d0] font-bold text-[10px]">
                    🤝 Ayuda de {helpBuff.helperName} (2d20)
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-[#c9a96e]">
                {isHealing ? 'Curación dirigida' : autoHit ? 'Rodea cobertura · no falla' : 'Efecto dirigido'}
              </span>
            )}

            <div className="flex items-center gap-1.5 ml-auto">
              {!isPlayerView && isAttack && Object.keys(attackResults).length > 0 && (
                <button
                  type="button"
                  disabled={rollingKind !== null}
                  onClick={() => handleRollAttacks(true)}
                  title="Volver a tirar ataques"
                  className="px-2 py-1 rounded-lg bg-[#1a2840] hover:bg-[#233a5e] disabled:opacity-45 border border-[#38bdf8]/35 text-[#bae6fd] text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                  <span>Atq.</span>
                </button>
              )}
              {!isPlayerView && hasDiceRoll && Object.keys(slotAmounts).length > 0 && (
                <button
                  type="button"
                  disabled={rollingKind !== null || hitCount === 0}
                  onClick={handleRollEffectDice}
                  title={`Volver a tirar ${perHitDice}`}
                  className="px-2 py-1 rounded-lg bg-[#3a1515] hover:bg-[#521d1d] disabled:opacity-45 border border-[#f87171]/35 text-[#fecaca] text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                  <span>{perHitDice}</span>
                </button>
              )}
              {!isPlayerView && hasDiceRoll && (
                <>
                  <label className="text-[10px] uppercase font-bold text-[#a08060]">
                    {isHealing ? 'Curar' : 'Manual'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={manualAmount}
                    onChange={e => setManualAmount(e.target.value)}
                    placeholder="—"
                    title="Opcional: escribir un valor manual por impacto"
                    className={`w-14 rounded-lg px-2 py-1 text-xs font-mono font-extrabold text-center focus:outline-none border ${
                      isHealing
                        ? 'bg-[#10291b] border-[#4ade80]/50 text-[#bbf7d0] placeholder-[#527a61]'
                        : 'bg-[#2a1414] border-[#ef4444]/50 text-[#fecaca] placeholder-[#7a5b5b]'
                    }`}
                  />
                </>
              )}
            </div>
          </div>
        )}

        {/* Target Slots List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1.5 min-h-0">
          {slots.map((slot, idx) => {
            const c = slot.creature;
            const isDead = (c.currentHp ?? 1) <= 0;
            const atk = attackResults[slot.slotKey];
            const out = getSlotOutcome(slot.slotKey);
            const amt = getSlotFinalAmount(slot);
            const slotRoll = slotAmounts[slot.slotKey];
            const riv = !isHealing ? getRivRelation(c, damageType) : null;

            return (
              <div
                key={slot.slotKey}
                className="rounded-xl border border-[#d4a84b]/55 bg-[#28190d] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {slots.length > 1 && (
                    <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-[#140d07] border border-[#8b6914]/45 text-[#f5d07a] flex-shrink-0">
                      #{idx + 1}
                    </span>
                  )}
                  {c.token ? (
                    <TokenAvatar
                      token={c.token}
                      tokenFrame={c.tokenFrame}
                      tokenMode={c.tokenMode}
                      creatureType={c.type}
                      name={c.name}
                      size="sm"
                      isDead={isDead}
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#2c1a0e] border border-[#8b6914]/60 flex items-center justify-center text-[10px] font-bold text-[#f2d08b] flex-shrink-0">
                      {(c.name || '?').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-[#f2e0b6] truncate">
                        {c.name}
                      </span>
                      {(!isPlayerView || c.type === 'player') && (
                        <>
                          <span className="text-[10px] font-mono text-[#a08060]">
                            {c.currentHp ?? 0}/{c.maxHp ?? 0}
                          </span>
                          {isAttack && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#140d07] border border-[#8b6914]/35 text-[#c9a96e]">
                              CA {c.ac ?? 10}
                            </span>
                          )}
                          {riv && (
                            <span
                              className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border ${
                                riv === 'immune'
                                  ? 'bg-[#8b6914]/30 text-[#fde68a] border-[#fde68a]/50'
                                  : riv === 'resist'
                                    ? 'bg-[#0c4a6e]/50 text-[#bae6fd] border-[#38bdf8]/50'
                                    : 'bg-[#7f1d1d]/55 text-[#fecaca] border-[#f87171]/60'
                              }`}
                            >
                              {riv === 'immune' ? '∅ Inm.' : riv === 'resist' ? '½ Res.' : '×2 Vuln.'}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right-side roll status & damage/heal preview */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {isAttack && atk && atk.d20 != null && (
                    <span className="text-[10.5px] font-mono text-[#d8c39e]">
                      {atk.d20}
                      {atk.d20Alt != null ? <span className="text-[#8a7052]">({atk.d20Alt})</span> : null}
                      {atk.bonus >= 0 ? `+${atk.bonus}` : atk.bonus}=<strong className="text-white">{atk.total}</strong>
                    </span>
                  )}

                  {(isAttack || (autoHit && !isHealing && hasDiceRoll)) && (
                    <button
                      type="button"
                      disabled={isPlayerView && !autoHit}
                      onClick={() => (!isPlayerView || autoHit) && toggleSlotOutcome(slot.slotKey)}
                      title={autoHit ? 'Clic si el objetivo usó Escudo (bloquea Proyectil mágico)' : (isPlayerView ? 'Resultado de la tirada' : 'Clic para cambiar Impacto / Crítico / Fallo')}
                      className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                        out === 'crit'
                          ? 'bg-[#78350f]/85 border-[#facc15]/75 text-[#fef08a]'
                          : out === 'hit'
                            ? 'bg-[#14532d]/80 border-[#4ade80]/60 text-[#bbf7d0]'
                            : out === 'miss'
                              ? 'bg-[#7f1d1d]/75 border-[#f87171]/60 text-[#fecaca]'
                              : 'bg-[#22160c] hover:bg-[#332112] border-[#8b6914]/45 text-[#a08060]'
                      }`}
                    >
                      {out === 'crit'
                        ? 'CRÍTICO'
                        : out === 'hit'
                          ? (autoHit ? 'IMPACTO' : 'IMPACTO')
                          : out === 'miss'
                            ? (autoHit ? 'BLOQ.' : 'FALLO')
                            : '—'}
                    </button>
                  )}

                  {hasDiceRoll && (
                    <div
                      title={slotRoll?.rolls ? `Dados: [${slotRoll.rolls.join('+')}]${slotRoll.flat ? (slotRoll.flat > 0 ? `+${slotRoll.flat}` : slotRoll.flat) : ''}` : undefined}
                      className={`min-w-[56px] text-right font-mono font-extrabold text-xs px-2 py-1 rounded-lg border ${
                        amt == null
                          ? 'bg-[#1c130b] border-[#8b6914]/35 text-[#8a7052] text-center'
                          : isHealing
                            ? 'bg-[#14331d] border-[#4ade80]/55 text-[#86efac]'
                            : amt > 0
                              ? 'bg-[#3a1515] border-[#ef4444]/50 text-[#fca5a5]'
                              : 'bg-[#14331d] border-[#4ade80]/40 text-[#86efac]'
                      }`}
                    >
                      {amt == null ? '—' : isHealing ? `+${amt} PG` : `−${amt} PG`}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer with Single Dynamic Primary Button */}
        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-between gap-2 flex-shrink-0">
          <span className="text-[11px] text-[#c9a96e]">
            {slots.length > 1 && slots.length !== uniqueTargetCount
              ? `${slots.length} ${projectileLabel}s · ${uniqueTargetCount} objetivo${uniqueTargetCount !== 1 ? 's' : ''}`
              : `${uniqueTargetCount} objetivo${uniqueTargetCount !== 1 ? 's' : ''}`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d8c39e] text-xs font-bold transition-colors"
            >
              Cancelar
            </button>

            <button
              type="button"
              disabled={rollingKind !== null || slots.length === 0}
              onClick={handlePrimaryAction}
              className={`min-w-[195px] justify-center px-4 py-1.5 rounded-lg disabled:opacity-40 border text-white text-xs font-extrabold transition-all inline-flex items-center gap-1.5 shadow-lg ${
                primaryStage === 'attack'
                  ? 'bg-gradient-to-r from-[#1a3a6b] to-[#234d8c] hover:brightness-110 border-[#38bdf8]/60 text-[#e0f2fe]'
                  : primaryStage === 'heal'
                    ? 'bg-gradient-to-r from-[#0f766e] to-[#15803d] hover:brightness-110 border-[#4ade80]/60'
                    : primaryStage === 'damage'
                      ? 'bg-gradient-to-r from-[#7a1c1c] to-[#991b1b] hover:brightness-110 border-[#f87171]/60'
                      : allMissed
                        ? 'bg-[#3d2a1b] hover:brightness-110 border-[#8b6914]/60 text-[#f2d08b]'
                        : 'bg-gradient-to-r from-[#15803d] to-[#166534] hover:brightness-110 border-[#4ade80]/60'
              }`}
            >
              {rollingKind ? (
                <>
                  <i className="ph-bold ph-spinner animate-spin text-sm"></i>
                  <span>Tirando…</span>
                </>
              ) : primaryStage === 'attack' ? (
                <>
                  <i className="ph-bold ph-dice-twenty text-sm"></i>
                  <span>
                    Lanzar {unrolledAttackSlots.length > 1 ? `ataques (${unrolledAttackSlots.length})` : 'ataque'}
                  </span>
                </>
              ) : primaryStage === 'heal' ? (
                <>
                  <i className="ph-bold ph-heart-straight text-sm"></i>
                  <span>Lanzar curación ({perHitDice})</span>
                </>
              ) : primaryStage === 'damage' ? (
                <>
                  <i className="ph-bold ph-dice-five text-sm"></i>
                  <span>
                    Lanzar daño ({hitCount > 1 ? `${hitCount}× ` : ''}{perHitDice})
                  </span>
                </>
              ) : allMissed ? (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Cerrar (Sin impactos)</span>
                </>
              ) : isHealing ? (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Aplicar curación ({uniqueTargetCount})</span>
                </>
              ) : hasDiceRoll ? (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Aplicar daño ({uniqueTargetCount})</span>
                </>
              ) : (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Confirmar ({uniqueTargetCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

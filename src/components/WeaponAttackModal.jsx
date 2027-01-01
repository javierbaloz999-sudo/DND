import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import TokenAvatar from './TokenAvatar.jsx';
import { ItemRpgIcon } from '../utils/itemIcons.jsx';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import { ModalCornerFiligree } from './vtt/VttOrnaments.jsx';
import { rollDice } from '../utils/dice.js';
import {
  weaponSupportsAmmo,
  isAmmoItem,
  parseAmmoEffect,
  applyAmmoToWeaponCalc,
  getExhaustionPenalty,
} from '../utils/combatHelpers.js';
import { computeWeaponRolls } from '../utils/weaponMath.js';
import {
  parseWeaponHitBonus,
  parseWeaponDamage,
  parseWeaponRangeFt,
  getAvailableOnHitRiders,
  getTargetDefensiveReactions,
  isAbsorbableElement,
  computeAttackAdvantageFromConditions,
  computeHitProbabilityPct,
  getMaxAttacksPerAction,
  resolveWeaponMastery,
} from '../utils/vttWeaponAttack.js';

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
 * BG3-style 2-step Weapon Attack Modal:
 *  Step 1: Lanzar ataque (1d20 + bono vs CA)
 *  [If Hit/Crit & attacker has on-hit riders (Divine Smite, Sneak Attack, Rage, Hunter's Mark, Maneuver):
 *   inline toggle chips appear right before rolling damage]
 *  Step 2: Lanzar y aplicar daño (rolls in 3D DiceTray, spends smite/maneuver slot, applies HP & closes — no 3rd click!)
 */
export default function WeaponAttackModal({
  attacker,
  target,
  weapon,
  longRangeDisadvantage = false,
  movedFt = 0,
  distFt = 5,
  hostileWithin5ft = false,
  coverAcBonus = 0,
  coverLabel = '',
  shieldAcBonus = 0,
  highGroundBonus = 0,
  isReaction = false,
  targetHasReaction = true,
  attacksRemaining = 0,
  maxAttacks = 0,
  isPlayerView = false,
  helpBuff = null,
  targetDodging = false,
  vexActive = false,
  sapActive = false,
  spellSlotSpentThisTurn = false,
  hasBonusAction = true,
  onConsumeHeroicInspiration = null,
  onConsumeHelp = null,
  onAttackResolved = null,
  onApplyMasteryEffect = null,
  onApplyHpChange,
  onUpdateClassResource = null,
  onUpdateItem = null,
  onSendLogEntry = null,
  onClose,
}) {
  const [usedInspiration, setUsedInspiration] = useState(false);
  const condEval = useMemo(() => {
    const rInfo = parseWeaponRangeFt(weapon);
    return computeAttackAdvantageFromConditions(attacker, target, {
      isRanged: rInfo.isRanged,
      distFt,
      longRangeDisadvantage,
      hostileWithin5ft,
      helpedBy: helpBuff?.helperName || '',
      targetDodging,
      vexActive,
      sapActive,
    });
  }, [attacker, target, weapon, distFt, longRangeDisadvantage, hostileWithin5ft, helpBuff?.helperName, targetDodging, vexActive, sapActive]);
  const weaponMastery = useMemo(() => resolveWeaponMastery(weapon), [weapon]);
  const [masteryEnabled, setMasteryEnabled] = useState(true);
  const exhaustionPenalty = useMemo(() => getExhaustionPenalty(attacker), [attacker]);

  const [advMode, setAdvMode] = useState(() =>
    condEval.rollMode === 'advantage' ? 'adv' : condEval.rollMode === 'disadvantage' ? 'dis' : 'normal'
  );
  const [rollingKind, setRollingKind] = useState(null); // null | 'attack' | 'damage'
  const [attackRoll, setAttackRoll] = useState(null); // { d20, d20Alt?, bonus, total, outcome: 'hit'|'crit'|'miss' }
  const [usedShield, setUsedShield] = useState(false);
  const [useUncannyDodge, setUseUncannyDodge] = useState(false);
  const [useAbsorbElements, setUseAbsorbElements] = useState(false);
  const ammoConsumedRef = useRef(false);
  const attackSpentRef = useRef(false);
  const helpConsumedRef = useRef(false);
  const effectiveMaxAttacks = useMemo(
    () => (Number(maxAttacks) > 0 ? Number(maxAttacks) : getMaxAttacksPerAction(attacker, weapon)),
    [maxAttacks, attacker, weapon]
  );
  const strikeLabel = useMemo(() => {
    if (isReaction || effectiveMaxAttacks <= 1) return '';
    const rem = Number(attacksRemaining) || 0;
    const currentIdx = rem > 0
      ? Math.max(1, effectiveMaxAttacks - rem + 1)
      : 1;
    return `Golpe ${Math.min(currentIdx, effectiveMaxAttacks)}/${effectiveMaxAttacks}`;
  }, [isReaction, effectiveMaxAttacks, attacksRemaining]);

  // Ammunition detection for ranged / thrown weapons
  const supportsAmmo = useMemo(() => weaponSupportsAmmo(weapon), [weapon]);
  const ammoItems = useMemo(
    () => (supportsAmmo ? (attacker?.items || []).filter(isAmmoItem) : []),
    [supportsAmmo, attacker]
  );
  const [selectedAmmoId, setSelectedAmmoId] = useState(() => {
    if (!supportsAmmo || ammoItems.length === 0) return '';
    if (weapon?.selectedAmmoId) {
      const pref = ammoItems.find(it => it.id === weapon.selectedAmmoId && (Number(it.quantity) || 0) > 0);
      if (pref) return pref.id;
    }
    const firstAvail = ammoItems.find(it => (Number(it.quantity) || 0) > 0);
    return firstAvail ? firstAvail.id : '';
  });

  const activeAmmo = useMemo(() => {
    if (!selectedAmmoId) return null;
    const found = ammoItems.find(it => it.id === selectedAmmoId);
    if (!found) return null;
    return (Number(found.quantity) || 0) > 0 || ammoConsumedRef.current ? found : null;
  }, [selectedAmmoId, ammoItems]);

  const ammoEffect = useMemo(
    () => (activeAmmo ? parseAmmoEffect(activeAmmo) : null),
    [activeAmmo]
  );

  // Full D&D 5e weapon roll calculation (STR/DEX mod + prof + Fighting Styles like Archery +2 + weapon magic + ammo)
  const baseCalc = useMemo(
    () => computeWeaponRolls(weapon, attacker),
    [weapon, attacker]
  );
  const fullCalc = useMemo(
    () => applyAmmoToWeaponCalc(baseCalc, activeAmmo),
    [baseCalc, activeAmmo]
  );

  const hitBonus = (fullCalc.hitTotal != null
    ? fullCalc.hitTotal
    : (parseWeaponHitBonus(weapon) + (ammoEffect?.magicBonus || 0))) + (Number(highGroundBonus) || 0) - exhaustionPenalty;
  const attackAbilityMod = useMemo(() => {
    const statKey = fullCalc?.statKey || 'str';
    const score = parseInt(attacker?.stats?.[statKey], 10);
    return Number.isNaN(score) ? 0 : Math.floor((score - 10) / 2);
  }, [fullCalc?.statKey, attacker?.stats]);
  const masterySaveDc = 8 + attackAbilityMod + (Number(attacker?.profBonus) || 2);
  const grazeDamage = Math.max(1, attackAbilityMod);
  const { diceExpr: fallbackDiceExpr, damageType: fallbackDamageType } = useMemo(
    () => parseWeaponDamage(weapon),
    [weapon]
  );
  const diceExpr = baseCalc.dmgNotation || fallbackDiceExpr;
  const damageType = baseCalc.effectiveComps?.find(c => c.type)?.type || fallbackDamageType;
  const parsedWeaponDice = useMemo(() => parseSimpleDice(diceExpr), [diceExpr]);
  const riders = useMemo(
    () => getAvailableOnHitRiders(attacker, target, weapon),
    [attacker, target, weapon]
  );

  // Enabled riders: { [riderId]: boolean | slotKey }
  const [enabledRiders, setEnabledRiders] = useState(() => {
    const init = {};
    riders.forEach(r => {
      if (r.defaultOn) init[r.id] = true;
    });
    return init;
  });

  // Selected slot for Divine Smite (defaults to lowest available slot)
  const [smiteSlotKey, setSmiteSlotKey] = useState(() => {
    const smite = riders.find(r => r.id === 'divine_smite');
    return smite?.slotChoices?.[0]?.key || '';
  });

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!attacker || !target || !weapon) return null;

  const targetAc = (Number(target.ac) || 10) + (Number(coverAcBonus) || 0) + (Number(shieldAcBonus) || 0);
  const hitBonusSigned = hitBonus >= 0 ? `+${hitBonus}` : `${hitBonus}`;
  const weaponRiv = getRivRelation(target, damageType);
  const dmgStyle = damageType ? DAMAGE_TYPE_STYLES[damageType] : null;
  const isHit = attackRoll?.outcome === 'hit' || attackRoll?.outcome === 'crit';
  const isCrit = attackRoll?.outcome === 'crit';

  // Detect available defensive reactions on the target (Shield, Uncanny Dodge, Absorb Elements)
  const defensiveReactions = useMemo(() => {
    if (!isHit || usedShield) return [];
    const effDmgType = (ammoEffect?.extraComps?.find(c => isAbsorbableElement(c.type))?.type) || damageType;
    return getTargetDefensiveReactions(target, {
      hasReaction: targetHasReaction,
      attackTotal: attackRoll?.total ?? null,
      targetAc,
      isCrit,
      damageType: effDmgType,
    });
  }, [isHit, usedShield, ammoEffect, damageType, target, targetHasReaction, attackRoll?.total, targetAc, isCrit]);

  const handleUseShieldReaction = (shieldDef) => {
    if (!shieldDef || usedShield) return;
    setUsedShield(true);
    setUseUncannyDodge(false);
    setUseAbsorbElements(false);
    if (target?.id) {
      window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
        detail: { creatureId: target.id, text: 'ESCUDO +5 CA', tone: 'reaction' },
      }));
      window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
        detail: { creatureId: target.id, kind: 'shield' },
      }));
      emitVttVfx({ kind: 'shield', targetId: target.id, color: '#38bdf8' });
    }
    if (onUpdateClassResource && shieldDef.slot && !shieldDef.slot.freeNpc) {
      onUpdateClassResource(target.id, shieldDef.slot.key, Math.max(0, shieldDef.slot.current - 1));
    }
    window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
      detail: { creatureId: target.id, kind: 'reaction' },
    }));
    setAttackRoll(prev => (prev ? { ...prev, outcome: 'miss', blockedByShield: true } : prev));
    const slotNote = shieldDef.slot?.label ? ` · ${shieldDef.slot.label}` : '';
    onSendLogEntry?.({
      id: `shield_${Date.now()}`,
      kind: 'chat',
      name: target.name || 'DM',
      text: `🛡️ **Escudo (+5 CA${slotNote})**: ${target.name} sube su CA a **${targetAc + 5}** y desvía el ataque de ${attacker.name} (${attackRoll?.total ?? '?'}).`,
      ts: Date.now(),
    });
  };

  // Compute combined damage preview string for the button label
  const activeRidersList = useMemo(() => {
    const out = [];
    riders.forEach(r => {
      if (!enabledRiders[r.id]) return;
      if (r.id === 'divine_smite') {
        const chosen = r.slotChoices?.find(s => s.key === smiteSlotKey) || r.slotChoices?.[0];
        if (chosen) {
          out.push({
            ...r,
            diceCount: chosen.diceCount,
            sides: chosen.sides,
            flat: 0,
            slotKey: chosen.key,
            slotCurrent: chosen.current,
            slotLevel: chosen.slotLevel,
            displayTag: `Castigo Divino Nv.${chosen.slotLevel}`,
          });
        }
      } else {
        out.push({ ...r, displayTag: r.name });
      }
    });
    return out;
  }, [riders, enabledRiders, smiteSlotKey]);

  const combinedFormulaPreview = useMemo(() => {
    const parts = [];
    const ammoMagic = ammoEffect?.magicBonus || 0;
    if (parsedWeaponDice) {
      const cnt = isCrit ? parsedWeaponDice.count * 2 : parsedWeaponDice.count;
      const totalFlat = parsedWeaponDice.flat + ammoMagic;
      const flatStr = totalFlat !== 0
        ? (totalFlat > 0 ? `+${totalFlat}` : `${totalFlat}`)
        : '';
      parts.push(`${cnt}d${parsedWeaponDice.sides}${flatStr}`);
    } else if (diceExpr) {
      parts.push(diceExpr);
    }
    (ammoEffect?.extraComps || []).forEach(comp => {
      const p = parseSimpleDice(`${comp.dice}${comp.mod || ''}`);
      if (p) {
        const cnt = isCrit ? p.count * 2 : p.count;
        const f = p.flat ? (p.flat > 0 ? `+${p.flat}` : `${p.flat}`) : '';
        parts.push(`+${cnt}d${p.sides}${f}`);
      }
    });
    activeRidersList.forEach(r => {
      if (r.diceCount > 0 && r.sides > 0) {
        const cnt = isCrit ? r.diceCount * 2 : r.diceCount;
        parts.push(`+${cnt}d${r.sides}`);
      } else if (r.flat > 0) {
        parts.push(`+${r.flat}`);
      }
    });
    return parts.join(' ');
  }, [parsedWeaponDice, diceExpr, ammoEffect, activeRidersList, isCrit]);

  const handleRollAttack = () => {
    if (helpBuff && !helpConsumedRef.current) {
      helpConsumedRef.current = true;
      onConsumeHelp?.();
    }
    onAttackResolved?.({ attackerId: attacker?.id, targetId: target?.id, usedVex: vexActive, usedSap: sapActive });
    // Spend Action / Extra Attack strike in BG3 Turn Economy (unless triggered as a Reaction like Opportunity Attack)
    if (attacker?.id && !isReaction && !attackSpentRef.current) {
      attackSpentRef.current = true;
      window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
        detail: {
          creatureId: attacker.id,
          kind: 'attack_action',
          maxAttacks: effectiveMaxAttacks,
          isReaction: false,
        },
      }));
    }
    // Consume 1 unit of selected ammunition when firing (hit or miss!)
    if (activeAmmo && !ammoConsumedRef.current && onUpdateItem) {
      const curQty = Number(activeAmmo.quantity) || 0;
      if (curQty > 0) {
        ammoConsumedRef.current = true;
        onUpdateItem(attacker.id, activeAmmo.id, 'quantity', Math.max(0, curQty - 1));
      }
    }

    const diceCount = advMode === 'normal' ? 1 : 2;
    const advLabel = advMode === 'adv' ? ' (Ventaja)' : advMode === 'dis' ? ' (Desventaja)' : '';
    const ammoTag = activeAmmo ? ` · ${activeAmmo.name}` : '';
    setRollingKind('attack');

    rollDice(
      `${diceCount}d20`,
      `Ataque · ${attacker.name}: ${weapon.name}${ammoTag}${advLabel}`,
      (_total, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        let d20;
        let d20Alt = null;
        if (diceCount === 2) {
          const r1 = typeof arr[0] === 'number' ? arr[0] : (Math.floor(Math.random() * 20) + 1);
          const r2 = typeof arr[1] === 'number' ? arr[1] : (Math.floor(Math.random() * 20) + 1);
          d20 = advMode === 'adv' ? Math.max(r1, r2) : Math.min(r1, r2);
          d20Alt = advMode === 'adv' ? Math.min(r1, r2) : Math.max(r1, r2);
        } else {
          d20 = typeof arr[0] === 'number' ? arr[0] : (Math.floor(Math.random() * 20) + 1);
        }
        const total = d20 + hitBonus;
        let outcome;
        if (d20 === 20) outcome = 'crit';
        else if (d20 === 1) outcome = 'miss';
        else if (total >= targetAc) outcome = condEval.autoCrit ? 'crit' : 'hit';
        else outcome = 'miss';

        if (target?.id) {
          const isRangedWpn = parseWeaponRangeFt(weapon).isRanged;
          if (isRangedWpn && attacker?.id) {
            emitVttVfx({
              kind: 'projectile',
              fromId: attacker.id,
              toId: target.id,
              damageType: ammoEffect?.extraComps?.[0]?.type || damageType,
              miss: outcome === 'miss',
            });
          } else if (outcome !== 'miss') {
            emitVttVfx({
              kind: 'slash',
              targetId: target.id,
              crit: outcome === 'crit',
              damageType,
            });
          }
          if (outcome === 'crit') {
            window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
              detail: { creatureId: target.id, text: '¡CRÍTICO!', tone: 'crit' },
            }));
          } else if (outcome === 'miss') {
            window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
              detail: { creatureId: target.id, text: 'FALLO', tone: 'miss' },
            }));
          }
        }

        setAttackRoll({
          d20,
          d20Alt,
          bonus: hitBonus,
          total,
          outcome,
          usedAdvMode: advMode,
          helpedByName: helpBuff?.helperName || '',
        });
        setRollingKind(null);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const formatAttackLogDetail = () => {
    const vsAc = isPlayerView && target?.type !== 'player' ? '' : ` vs CA ${targetAc}`;
    if (attackRoll?.d20Alt != null) {
      if (attackRoll.usedAdvMode === 'adv') {
        const tag = attackRoll.helpedByName ? `🤝 Ventaja por Ayuda de ${attackRoll.helpedByName}` : 'Ventaja';
        return `(${tag} · 2d20: **${attackRoll.d20}** y ${attackRoll.d20Alt} -> mejor **${attackRoll.d20}** ${hitBonusSigned} = **${attackRoll.total}**${vsAc})`;
      }
      if (attackRoll.usedAdvMode === 'dis') {
        return `(Desventaja · 2d20: ${attackRoll.d20Alt} y **${attackRoll.d20}** -> menor **${attackRoll.d20}** ${hitBonusSigned} = **${attackRoll.total}**${vsAc})`;
      }
    }
    if (attackRoll?.helpedByName) {
      return `(Ayuda de ${attackRoll.helpedByName} canceló Desventaja · d20: **${attackRoll.d20}** ${hitBonusSigned} = **${attackRoll.total}**${vsAc})`;
    }
    if (attackRoll?.d20 != null) {
      return `(d20: **${attackRoll.d20}** ${hitBonusSigned} = **${attackRoll.total}**${vsAc})`;
    }
    return `(${attackRoll?.total ?? '?'}${vsAc})`;
  };

  const cycleOutcome = () => {
    setAttackRoll(prev => {
      if (!prev) return prev;
      const order = ['hit', 'crit', 'miss'];
      const next = order[(order.indexOf(prev.outcome) + 1) % order.length];
      return { ...prev, outcome: next };
    });
  };

  const handleApplyGrazeMiss = () => {
    if (!weaponMastery || weaponMastery.id !== 'rozar' || !masteryEnabled) return;
    if (onApplyHpChange && grazeDamage > 0) {
      onApplyHpChange(target.id, true, grazeDamage);
    }
    if (target?.id) {
      window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
        detail: { creatureId: target.id, text: `ROZAR -${grazeDamage}`, tone: 'dmg' },
      }));
    }
    if (onSendLogEntry) {
      const moveNote = movedFt > 0 ? ` (avanza ${movedFt} ft)` : '';
      const ammoNote = activeAmmo ? ` [${activeAmmo.name}]` : '';
      onSendLogEntry({
        id: `wpn_graze_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: attacker.name || 'DM',
        text: `⚔️ ${attacker.name}${moveNote} falla contra ${target.name} con **${weapon.name}**${ammoNote} ${formatAttackLogDetail()}, pero aplica **Rozar (Graze)** -> **-${grazeDamage} PG**${damageType ? ` (${damageType})` : ''}.`,
        ts: Date.now(),
      });
    }
    onClose?.();
  };

  const handleUseHeroicInspiration = () => {
    if (!attackRoll || usedInspiration || !attacker?.heroicInspiration || rollingKind !== null) return;
    setUsedInspiration(true);
    onConsumeHeroicInspiration?.();
    setRollingKind('attack');
    rollDice(
      '1d20',
      `Inspiración Heroica · ${attacker.name}: ${weapon.name}`,
      (_total, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        const newD20 = typeof arr[0] === 'number' ? arr[0] : (Math.floor(Math.random() * 20) + 1);
        const total = newD20 + hitBonus;
        let outcome;
        if (newD20 === 20) outcome = 'crit';
        else if (newD20 === 1) outcome = 'miss';
        else if (total >= targetAc) outcome = condEval.autoCrit ? 'crit' : 'hit';
        else outcome = 'miss';
        if (attacker?.id) {
          window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
            detail: { creatureId: attacker.id, text: '★ INSPIRACIÓN', tone: 'reaction' },
          }));
        }
        onSendLogEntry?.({
          id: `insp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: attacker.name || 'DM',
          text: `★ **Inspiración Heroica (2024)**: ${attacker.name} repite su ataque con **${weapon.name}** -> d20 **${newD20}** ${hitBonusSigned} = **${total}** (${outcome === 'crit' ? 'CRÍTICO' : outcome === 'hit' ? 'IMPACTO' : 'FALLO'}).`,
          ts: Date.now(),
        });
        setAttackRoll({
          d20: newD20,
          d20Alt: attackRoll.d20,
          bonus: hitBonus,
          total,
          outcome,
          usedAdvMode: 'normal',
          helpedByName: '',
        });
        setRollingKind(null);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const handleCloseMiss = () => {
    if (onSendLogEntry) {
      const moveNote = movedFt > 0 ? ` (avanza ${movedFt} ft)` : '';
      const ammoNote = activeAmmo ? ` [${activeAmmo.name}]` : '';
      onSendLogEntry({
        id: `wpn_miss_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: attacker.name || 'DM',
        text: `⚔️ ${attacker.name}${moveNote} ataca a ${target.name} con **${weapon.name}**${ammoNote} ${formatAttackLogDetail()} -> **FALLO**.`,
        ts: Date.now(),
      });
    }
    onClose?.();
  };

  // Step 2: Roll damage + ammo effects + riders in 3D DiceTray, spend slots/resources, apply HP directly & close!
  const handleRollAndApplyDamage = () => {
    setRollingKind('damage');

    const ammoMagic = ammoEffect?.magicBonus || 0;
    const diceGroups = [];
    if (parsedWeaponDice) {
      diceGroups.push({
        kind: 'weapon',
        count: isCrit ? parsedWeaponDice.count * 2 : parsedWeaponDice.count,
        sides: parsedWeaponDice.sides,
        flat: parsedWeaponDice.flat + ammoMagic,
        damageType,
      });
    }
    (ammoEffect?.extraComps || []).forEach(comp => {
      const p = parseSimpleDice(`${comp.dice}${comp.mod || ''}`);
      if (p) {
        diceGroups.push({
          kind: 'rider',
          rider: { displayTag: activeAmmo?.name || 'Munición' },
          count: isCrit ? p.count * 2 : p.count,
          sides: p.sides,
          flat: p.flat || 0,
          damageType: comp.type || damageType,
        });
      }
    });
    activeRidersList.forEach(r => {
      if (r.diceCount > 0 && r.sides > 0) {
        diceGroups.push({
          kind: 'rider',
          rider: r,
          count: isCrit ? r.diceCount * 2 : r.diceCount,
          sides: r.sides,
          flat: r.flat || 0,
          damageType: r.damageType || damageType,
        });
      }
    });
    const flatOnlyRiders = activeRidersList.filter(r => !(r.diceCount > 0 && r.sides > 0) && r.flat > 0);
    const flatBonusSum = flatOnlyRiders.reduce((a, r) => a + r.flat, 0);

    const notationParts = diceGroups.map(g => `${g.count}d${g.sides}`);
    const rollNotation = notationParts.join('+') || diceExpr || '1d4';
    const label = `Daño${isCrit ? ' CRÍTICO' : ''} · ${attacker.name} — ${weapon.name}`;

    rollDice(
      rollNotation,
      label,
      (totalRolled, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        let cursor = 0;
        let finalTotalDamage = 0;
        const breakdownParts = [];

        if (diceGroups.length > 0 && arr.length > 0) {
          diceGroups.forEach(g => {
            let groupSum = g.flat || 0;
            if (g.kind === 'weapon') groupSum += flatBonusSum;
            for (let i = 0; i < g.count; i++) {
              const r = typeof arr[cursor] === 'number' ? arr[cursor] : (Math.floor(Math.random() * g.sides) + 1);
              groupSum += r;
              cursor += 1;
            }
            let riv = getRivRelation(target, g.damageType);
            if (useAbsorbElements && !riv && isAbsorbableElement(g.damageType)) {
              riv = 'resist';
            }
            const afterRiv = applyRiv(groupSum, riv);
            finalTotalDamage += afterRiv;
            if (g.kind === 'weapon') {
              breakdownParts.push(`${afterRiv}${g.damageType ? ` ${g.damageType}` : ''}`);
            } else {
              breakdownParts.push(`+${afterRiv} ${g.rider.displayTag}${g.damageType ? ` (${g.damageType})` : ''}`);
            }
          });
        } else {
          // Fallback if expression was non-standard
          const raw = Math.max(0, (Number(totalRolled) || 0) + (parsedWeaponDice?.flat || 0) + flatBonusSum);
          const riv = (useAbsorbElements && !weaponRiv && isAbsorbableElement(damageType)) ? 'resist' : weaponRiv;
          finalTotalDamage = applyRiv(raw, riv);
          breakdownParts.push(`${finalTotalDamage}${damageType ? ` ${damageType}` : ''}`);
        }

        // Apply Uncanny Dodge (halves total attack damage) + spend target's reaction/slot
        const reactionTags = [];
        if (useUncannyDodge) {
          finalTotalDamage = Math.floor(finalTotalDamage / 2);
          reactionTags.push('Esquiva Asombrosa ½');
          window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
            detail: { creatureId: target.id, kind: 'reaction' },
          }));
        } else if (useAbsorbElements) {
          const absDef = defensiveReactions.find(r => r.id === 'absorb_elements');
          if (absDef?.slot && !absDef.slot.freeNpc && onUpdateClassResource) {
            onUpdateClassResource(target.id, absDef.slot.key, Math.max(0, absDef.slot.current - 1));
          }
          reactionTags.push('Absorber Elementos ½');
          window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
            detail: { creatureId: target.id, kind: 'reaction' },
          }));
        }

        // Spend any consumed Smite spell slot or Maneuver superiority die
        const usedSmite = activeRidersList.some(r => r.id === 'divine_smite');
        if (usedSmite && attacker?.id) {
          window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
            detail: { creatureId: attacker.id, kind: 'bonus', spentSpellSlot: true },
          }));
        }
        if (onUpdateClassResource) {
          activeRidersList.forEach(r => {
            if (r.slotKey && r.slotCurrent > 0) {
              onUpdateClassResource(attacker.id, r.slotKey, r.slotCurrent - 1);
            } else if (r.resourceKey && r.resourceCurrent > 0) {
              onUpdateClassResource(attacker.id, r.resourceKey, r.resourceCurrent - 1);
            }
          });
        }

        // Apply final HP damage immediately (no 3rd click!)
        if (onApplyHpChange && finalTotalDamage > 0) {
          onApplyHpChange(target.id, true, finalTotalDamage);
        }

        // Trigger D&D 2024 Weapon Mastery on-hit effect
        if (weaponMastery && masteryEnabled && weaponMastery.id !== 'rozar') {
          onApplyMasteryEffect?.({
            mastery: weaponMastery,
            attacker,
            target,
            weapon,
            saveDc: masterySaveDc,
            abilityMod: attackAbilityMod,
          });
        }

        if (onSendLogEntry) {
          const moveNote = movedFt > 0 ? ` (avanza ${movedFt} ft)` : '';
          const ammoNote = activeAmmo ? ` [${activeAmmo.name}]` : '';
          const critTag = isCrit ? ' 💥 **CRÍTICO**' : '';
          const reactNote = reactionTags.length > 0 ? ` · 🛡️ ${reactionTags.join(', ')}` : '';
          onSendLogEntry({
            id: `wpn_hit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'chat',
            name: attacker.name || 'DM',
            text: `⚔️ ${attacker.name}${moveNote} impacta a ${target.name} con **${weapon.name}**${ammoNote} ${formatAttackLogDetail()}${critTag} -> **−${finalTotalDamage} PG** [${breakdownParts.join(' ')}]${reactNote}`,
            ts: Date.now(),
          });
        }

        setRollingKind(null);
        onClose?.();
      },
      null,
      { force: true, skipLog: true }
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[74] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Ataque con ${weapon.name}`}
    >
      <div
        className={`relative w-full max-w-lg rounded-2xl vtt-panel-stone border-2 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6] transition-colors ${
          attackRoll?.outcome === 'crit'
            ? 'border-[#facc15] vtt-modal-crit-flash'
            : attackRoll?.outcome === 'hit'
              ? 'border-[#4ade80]/80 vtt-modal-hit-flash'
              : attackRoll?.outcome === 'miss'
                ? 'border-[#f87171]/75 vtt-modal-miss-shake'
                : 'border-[#d4a84b]/75'
        }`}
        onClick={e => e.stopPropagation()}
      >
        <ModalCornerFiligree color={attackRoll?.outcome === 'crit' ? '#facc15' : '#d4a84b'} />
        {/* Header */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#3a1515] via-[#26140c] to-[#28190d] border-b border-[#8b6914]/45 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <i
              className={`ph-bold ${dmgStyle?.icon || 'ph-sword'} text-lg flex-shrink-0`}
              style={{ color: dmgStyle?.color || '#f59e0b' }}
            ></i>
            <h2 className="font-cinzel font-bold text-base text-[#f5d07a] truncate">
              {weapon.name}
            </h2>
            <span
              className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b]/75 border border-[#38bdf8]/45 text-[#bae6fd]"
              title={fullCalc.hitBreakdown || undefined}
            >
              {hitBonusSigned} Ataque
            </span>
            {diceExpr && (
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 text-[#f2d08b]">
                {diceExpr}{damageType ? ` ${damageType}` : ''}
              </span>
            )}
            {strikeLabel && (
              <span
                className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#78350f]/80 border border-[#fbbf24]/60 text-[#fde68a]"
                title="Esta acción incluye múltiples ataques: puedes moverte o cambiar de objetivo entre golpes"
              >
                ⚔ {strikeLabel}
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

        {/* Advantage / Disadvantage strip (before rolling attack) */}
        {!attackRoll && (() => {
          const hitPct = computeHitProbabilityPct(
            hitBonus,
            targetAc,
            advMode === 'adv' ? 'advantage' : advMode === 'dis' ? 'disadvantage' : 'normal'
          );
          const pctCls = hitPct >= 70
            ? 'bg-[#14532d]/70 border-[#4ade80]/55 text-[#bbf7d0]'
            : hitPct >= 45
              ? 'bg-[#78350f]/70 border-[#fbbf24]/55 text-[#fde68a]'
              : 'bg-[#7f1d1d]/70 border-[#f87171]/55 text-[#fecaca]';
          return (
            <div className="px-4 py-2 bg-[#1c120a] border-b border-[#8b6914]/30 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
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
                      className={`px-2.5 py-1 rounded text-[10px] font-bold transition-colors ${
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
                <div className="flex items-center gap-1.5 text-[10.5px] text-[#c9a96e] flex-wrap">
                  {(!isPlayerView || target?.type === 'player') && (
                    <span
                      className={`px-2 py-0.5 rounded-full border font-mono font-black text-[10px] ${pctCls}`}
                      title={`Probabilidad de impactar contra CA ${targetAc} con bono ${hitBonus >= 0 ? `+${hitBonus}` : hitBonus}`}
                    >
                      {hitPct}% impacto
                    </span>
                  )}
                  {helpBuff && (
                    <span className="px-2 py-0.5 rounded-full bg-[#14532d]/80 border border-[#4ade80]/65 text-[#bbf7d0] font-bold text-[9.5px]">
                      🤝 Ayuda de {helpBuff.helperName} (Ventaja: 2d20)
                    </span>
                  )}
                  {movedFt > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#14532d]/60 border border-[#4ade80]/50 text-[#bbf7d0] font-bold text-[9.5px]">
                      Avanzó {movedFt} ft
                    </span>
                  )}
                  {coverAcBonus > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0c4a6e]/70 border border-[#38bdf8]/55 text-[#bae6fd] font-bold text-[9.5px]">
                      🛡 {coverLabel || `Cobertura +${coverAcBonus} CA`}
                    </span>
                  )}
                  {highGroundBonus !== 0 && (
                    <span className={`px-2 py-0.5 rounded-full border font-bold text-[9.5px] ${
                      highGroundBonus > 0
                        ? 'bg-[#14532d]/70 border-[#4ade80]/60 text-[#bbf7d0]'
                        : 'bg-[#7f1d1d]/70 border-[#f87171]/60 text-[#fecaca]'
                    }`}>
                      {highGroundBonus > 0 ? `▲ Altura (+${highGroundBonus} Atq)` : `▼ Terreno bajo (${highGroundBonus} Atq)`}
                    </span>
                  )}
                  {shieldAcBonus > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0c4a6e]/80 border border-[#38bdf8] text-[#bae6fd] font-bold text-[9.5px]">
                      🛡 Escudo (+5 CA)
                    </span>
                  )}
                  {exhaustionPenalty > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#78350f]/80 border border-[#fbbf24]/60 text-[#fde68a] font-bold text-[9.5px]">
                      Agotado -{exhaustionPenalty}
                    </span>
                  )}
                </div>
              </div>
              {weaponMastery && (
                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                  <button
                    type="button"
                    onClick={() => setMasteryEnabled(v => !v)}
                    className={`px-2 py-0.5 rounded-full border text-[9.5px] font-bold inline-flex items-center gap-1 transition-all ${
                      masteryEnabled
                        ? 'bg-[#2a1d10] border-[#d4a84b]/75 text-[#fde68a]'
                        : 'bg-[#140d07] border-[#8b6914]/30 text-[#a08060] opacity-70'
                    }`}
                    title={weaponMastery.shortRule}
                  >
                    <i className={`ph-bold ${weaponMastery.icon}`} style={{ color: masteryEnabled ? weaponMastery.color : '#a08060' }}></i>
                    <span>Maestría 2024: {weaponMastery.name} ({weaponMastery.enName})</span>
                    <span className="text-[8.5px] opacity-80">{masteryEnabled ? '· Activa' : '· Inactiva'}</span>
                  </button>
                  <span className="text-[9.5px] text-[#c9a96e] truncate">{weaponMastery.shortRule}</span>
                </div>
              )}
              {(condEval.advReasons.length > 0 || condEval.disadvReasons.length > 0 || condEval.autoCrit) && (
                <div className="flex items-center gap-1 flex-wrap">
                  {condEval.advReasons.map(r => (
                    <span key={`adv-${r}`} className="px-1.5 py-0.2 rounded-full bg-[#14532d]/55 border border-[#4ade80]/45 text-[#bbf7d0] text-[9px] font-bold">
                      ▲ {r}
                    </span>
                  ))}
                  {condEval.disadvReasons.map(r => (
                    <span key={`dis-${r}`} className="px-1.5 py-0.2 rounded-full bg-[#7f1d1d]/55 border border-[#f87171]/45 text-[#fecaca] text-[9px] font-bold">
                      ▼ {r}
                    </span>
                  ))}
                  {condEval.autoCrit && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#78350f]/75 border border-[#fbbf24]/60 text-[#fde68a] text-[9px] font-black">
                      ★ Crítico automático (≤5 ft)
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Matchup Card: Attacker → Target */}
        <div className="p-3.5 space-y-3">
          {/* Expedition 33-style Ammunition Ribbon Selector for ranged / thrown weapons */}
          {supportsAmmo && ammoItems.length > 0 && !attackRoll && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="font-cinzel text-[10.5px] uppercase tracking-widest font-bold text-[#d4a84b] flex items-center gap-1.5">
                  <i className="ph-bold ph-arrow-up-right text-xs"></i>
                  Munición
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedAmmoId('')}
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                    !selectedAmmoId
                      ? 'bg-[#3d2512] border-[#d4a84b] text-[#f5d07a]'
                      : 'bg-transparent border-transparent text-[#8a7052] hover:text-[#c9a96e]'
                  }`}
                >
                  {!selectedAmmoId ? '✓ Sin gastar munición' : 'No gastar'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[148px] overflow-y-auto custom-scrollbar pr-0.5">
                {ammoItems.map(it => {
                  const qty = Number(it.quantity) || 0;
                  const isSel = selectedAmmoId === it.id;
                  const eff = parseAmmoEffect(it);
                  const shortDesc = eff.summary
                    || (it.description ? String(it.description).trim().slice(0, 56) : '')
                    || 'Munición estándar';
                  const hasArt = Boolean(it.cardImage || it.imageUrl);

                  return (
                    <button
                      key={it.id}
                      type="button"
                      disabled={qty <= 0}
                      onClick={() => setSelectedAmmoId(it.id)}
                      title={it.description || eff.summary || it.name}
                      style={{
                        clipPath: 'polygon(0% 0%, calc(100% - 10px) 0%, 100% 100%, 0% 100%)',
                      }}
                      className={`group relative text-left px-2.5 py-1.5 flex items-center gap-2.5 transition-all border-b-2 ${
                        qty <= 0
                          ? 'bg-[#120b06]/55 border-[#8b6914]/20 opacity-40 cursor-not-allowed'
                          : isSel
                            ? 'bg-gradient-to-r from-[#2c1b0c] via-[#211308] to-[#140c06] border-[#f5d07a] shadow-[0_4px_14px_rgba(212,168,75,0.28)]'
                            : 'bg-gradient-to-r from-[#160e08] via-[#120b06] to-[#0d0804] hover:from-[#24160b] border-[#8b6914]/50 hover:border-[#d4a84b]'
                      }`}
                    >
                      {/* Ornamental Square Item Icon Frame (using exact backpack ItemRpgIcon) */}
                      <div
                        className={`relative w-9 h-9 rounded-md border flex items-center justify-center flex-shrink-0 overflow-hidden transition-colors ${
                          isSel
                            ? 'bg-[#1a1008] border-[#f5d07a]'
                            : 'bg-[#120b06] border-[#8b6914]/55 group-hover:border-[#d4a84b]'
                        }`}
                      >
                        <ItemRpgIcon
                          item={it}
                          size={hasArt ? 36 : 24}
                          className={hasArt ? 'w-full h-full object-cover' : 'transition-transform group-hover:scale-110'}
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 px-1 text-[8.5px] font-mono font-black leading-tight rounded-tl ${
                            isSel
                              ? 'bg-[#f5d07a] text-[#140d07]'
                              : 'bg-[#120b06]/95 text-[#e8d4a8] border-t border-l border-[#8b6914]/50'
                          }`}
                        >
                          ×{qty}
                        </span>
                      </div>

                      {/* Title + Short Description */}
                      <div className="min-w-0 flex-1 pr-2">
                        <div className={`font-cinzel font-bold text-[11.5px] leading-tight truncate ${
                          qty <= 0 ? 'line-through text-[#8a7052]' : isSel ? 'text-[#fef3c7]' : 'text-[#f2e0b6]'
                        }`}>
                          {it.name}
                        </div>
                        <div className="text-[9.5px] leading-snug text-[#c9a96e] truncate mt-0.5">
                          {shortDesc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {ammoEffect?.note && (
                <div className="text-[10px] text-[#fde68a]/90 bg-[#221508]/80 border-l-2 border-[#f5d07a] px-2.5 py-1 rounded-r">
                  <i className="ph-bold ph-sparkle mr-1 text-[#f5d07a]"></i>
                  {ammoEffect.note}
                </div>
              )}
            </div>
          )}

          {/* Face-to-Face Combat Matchup Card */}
          <div className="rounded-xl border border-[#d4a84b]/55 bg-gradient-to-r from-[#2c150c] via-[#191009] to-[#131d2b] overflow-hidden">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 px-3 py-2.5">
              {/* Left: Attacker */}
              <div className="flex items-center gap-2 min-w-0">
                {attacker.token ? (
                  <TokenAvatar
                    token={attacker.token}
                    tokenFrame={attacker.tokenFrame}
                    tokenMode={attacker.tokenMode}
                    creatureType={attacker.type}
                    name={attacker.name}
                    size="md"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#3a1d10] border border-[#d4a84b]/60 flex items-center justify-center font-cinzel font-bold text-xs text-[#fde68a] flex-shrink-0">
                    {(attacker.name || '?').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-cinzel font-bold text-xs sm:text-sm text-[#fde68a] truncate">
                    {attacker.name}
                  </div>
                  <div className="text-[10.5px] font-mono tabular-nums text-[#d8c39e] truncate">
                    {hitBonusSigned} Atq{diceExpr ? ` · ${diceExpr}` : ''}
                  </div>
                </div>
              </div>

              {/* Center: VS / Outcome Emblem */}
              <div className="flex flex-col items-center justify-center flex-shrink-0">
                <div
                  className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all shadow-lg ${
                    attackRoll?.outcome === 'crit'
                      ? 'bg-[#78350f]/95 border-[#facc15] text-[#fef08a] shadow-[0_0_16px_rgba(250,204,21,0.55)]'
                      : attackRoll?.outcome === 'hit'
                        ? 'bg-[#14532d]/95 border-[#4ade80] text-[#bbf7d0] shadow-[0_0_12px_rgba(74,222,128,0.4)]'
                        : attackRoll?.blockedByShield
                          ? 'bg-[#0c4a6e]/95 border-[#38bdf8] text-[#bae6fd]'
                          : attackRoll?.outcome === 'miss'
                            ? 'bg-[#7f1d1d]/90 border-[#f87171] text-[#fecaca]'
                            : 'bg-[#22150b] border-[#d4a84b]/70 text-[#f5d07a]'
                  }`}
                >
                  <i
                    className={`ph-bold text-lg ${
                      attackRoll?.outcome === 'crit'
                        ? 'ph-star'
                        : attackRoll?.outcome === 'hit'
                          ? 'ph-sparkle'
                          : attackRoll?.blockedByShield
                            ? 'ph-shield-check'
                            : attackRoll?.outcome === 'miss'
                              ? 'ph-x'
                              : 'ph-sword'
                    }`}
                  ></i>
                </div>
                {!attackRoll && (
                  <span className="font-cinzel text-[8.5px] font-black tracking-[0.2em] text-[#b89f7d] mt-0.5">
                    VS
                  </span>
                )}
              </div>

              {/* Right: Target */}
              <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="font-cinzel font-bold text-xs sm:text-sm text-[#f2e0b6] truncate">
                    {target.name}
                  </div>
                  {(!isPlayerView || target?.type === 'player') ? (
                    <div className="flex items-center justify-end gap-1.5 text-[10.5px] font-mono tabular-nums text-[#c9a96e] flex-wrap">
                      <span>PG {target.currentHp ?? 0}/{target.maxHp ?? 0}</span>
                      <span className="px-1.5 py-0.2 rounded bg-[#140d07] border border-[#8b6914]/45 text-[#f5d07a]">
                        CA {targetAc}
                      </span>
                      {weaponRiv && (
                        <span
                          className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded-full border ${
                            weaponRiv === 'immune'
                              ? 'bg-[#8b6914]/30 text-[#fde68a] border-[#fde68a]/50'
                              : weaponRiv === 'resist'
                                ? 'bg-[#0c4a6e]/50 text-[#bae6fd] border-[#38bdf8]/50'
                                : 'bg-[#7f1d1d]/55 text-[#fecaca] border-[#f87171]/60'
                          }`}
                        >
                          {weaponRiv === 'immune' ? '∅ Inm.' : weaponRiv === 'resist' ? '½ Res.' : '×2 Vuln.'}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-[10.5px] text-[#b89f7d] font-semibold">Objetivo enemigo</div>
                  )}
                </div>
                {target.token ? (
                  <TokenAvatar
                    token={target.token}
                    tokenFrame={target.tokenFrame}
                    tokenMode={target.tokenMode}
                    creatureType={target.type}
                    name={target.name}
                    size="md"
                    isDead={(target.currentHp ?? 1) <= 0}
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#1b2838] border border-[#8b6914]/60 flex items-center justify-center font-cinzel font-bold text-xs text-[#f2d08b] flex-shrink-0">
                    {(target.name || '?').slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
            </div>

            {/* Result Footer Strip */}
            <div className="px-3 py-1.5 bg-[#120b06]/85 border-t border-[#8b6914]/30 flex items-center justify-between gap-2">
              <div className="text-[11px] font-mono tabular-nums text-[#d8c39e] truncate">
                {attackRoll ? (
                  <>
                    Tirada: {attackRoll.d20}
                    {attackRoll.d20Alt != null ? <span className="text-[#9e8565]">({attackRoll.d20Alt})</span> : null}
                    {attackRoll.bonus >= 0 ? `+${attackRoll.bonus}` : attackRoll.bonus}=<strong className="text-white text-xs">{attackRoll.total}</strong>
                    {(!isPlayerView || target?.type === 'player') ? (
                      <span className="text-[#b89f7d] ml-1.5">vs CA {targetAc}</span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-[#b89f7d]">Pendiente de tirada de ataque</span>
                )}
              </div>
              <button
                type="button"
                disabled={!attackRoll || isPlayerView}
                onClick={() => !isPlayerView && cycleOutcome()}
                title={attackRoll ? (isPlayerView ? 'Resultado de la tirada' : 'Clic para cambiar Impacto / Crítico / Fallo') : 'Pendiente de tirada'}
                className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-extrabold border transition-colors flex-shrink-0 ${
                  attackRoll?.outcome === 'crit'
                    ? 'bg-[#78350f]/90 border-[#facc15]/80 text-[#fef08a]'
                    : attackRoll?.outcome === 'hit'
                      ? 'bg-[#14532d]/85 border-[#4ade80]/70 text-[#bbf7d0]'
                      : attackRoll?.outcome === 'miss'
                        ? 'bg-[#7f1d1d]/80 border-[#f87171]/65 text-[#fecaca]'
                        : 'bg-[#1a110a] border-[#8b6914]/40 text-[#9e8565]'
                }`}
              >
                {attackRoll?.outcome === 'crit'
                  ? 'CRÍTICO'
                  : attackRoll?.outcome === 'hit'
                    ? 'IMPACTO'
                    : attackRoll?.blockedByShield
                      ? 'ESCUDO'
                      : attackRoll?.outcome === 'miss'
                        ? 'FALLO'
                        : '—'}
              </button>
            </div>
          </div>

          {attackRoll && !usedInspiration && Boolean(attacker?.heroicInspiration) && (
            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={rollingKind !== null}
                onClick={handleUseHeroicInspiration}
                className="px-3 py-1 rounded-full bg-gradient-to-r from-[#78350f] to-[#b45309] hover:brightness-110 disabled:opacity-50 border border-[#fde68a]/75 text-[#fef3c7] text-[10.5px] font-extrabold inline-flex items-center gap-1.5 shadow"
              >
                <i className="ph-fill ph-star text-[#fde047]"></i>
                <span>Inspiración Heroica (Repetir d20)</span>
              </button>
            </div>
          )}

          {/* BG3 Defensive Reactions on Target (Shield +5 AC, Uncanny Dodge, Absorb Elements) */}
          {isHit && defensiveReactions.length > 0 && (!isPlayerView || target?.type === 'player') && (
            <div className="rounded-xl border border-[#c084fc]/55 bg-[#22122d]/85 p-2.5 space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider font-extrabold text-[#e9d5ff] flex items-center gap-1">
                <i className="ph-fill ph-sparkle text-[#e879f9]"></i>
                <span>Reacción defensiva de {target.name}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {defensiveReactions.map(r => {
                  if (r.id === 'shield') {
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleUseShieldReaction(r)}
                        title={r.desc}
                        className="px-2.5 py-1 rounded-lg bg-[#0c4a6e] hover:bg-[#0284c7] border border-[#38bdf8]/75 text-[#e0f2fe] text-[10.5px] font-extrabold inline-flex items-center gap-1.5 shadow transition-colors"
                      >
                        <i className="ph-bold ph-shield text-xs text-[#7dd3fc]"></i>
                        <span>Usar Escudo (+5 CA{r.slot?.label ? ` · ${r.slot.label}` : ''})</span>
                      </button>
                    );
                  }
                  const isActive = r.id === 'uncanny_dodge' ? useUncannyDodge : useAbsorbElements;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        if (r.id === 'uncanny_dodge') {
                          setUseUncannyDodge(v => !v);
                          setUseAbsorbElements(false);
                        } else {
                          setUseAbsorbElements(v => !v);
                          setUseUncannyDodge(false);
                        }
                      }}
                      title={r.desc}
                      className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold inline-flex items-center gap-1.5 transition-all ${
                        isActive
                          ? 'bg-[#6b21a8] border-[#e879f9] text-white shadow'
                          : 'bg-[#140d07] hover:bg-[#2a1738] border-[#c084fc]/50 text-[#e9d5ff]'
                      }`}
                    >
                      <i className={`ph-bold ${r.icon} text-xs`} style={{ color: r.color }}></i>
                      <span>{r.name}{r.slot ? ` (${r.slot.label})` : ''}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {attackRoll?.blockedByShield && (
            <div className="rounded-xl border border-[#38bdf8]/55 bg-[#0c2d48]/70 px-3 py-2 text-center text-xs font-extrabold text-[#bae6fd]">
              🛡️ ¡Ataque desviado con Escudo (CA {targetAc + 5})!
            </div>
          )}

          {/* BG3-Style On-Hit Riders Prompt (appears ONLY after Hit/Crit & BEFORE rolling damage!) */}
          {isHit && !isPlayerView && target?.type === 'player' && weaponMastery?.id === 'derribar' && onSendLogEntry && (
            <div className="rounded-xl border border-[#f59e0b]/55 bg-[#2a1c0c]/85 p-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] font-bold text-[#fde68a] flex items-center gap-1.5">
                <i className="ph-bold ph-arrow-fat-down text-sm text-[#fbbf24]"></i>
                <span>Maestría Derribar: Salvación CON CD {masterySaveDc}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const reqId = `savereq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                  onSendLogEntry({
                    id: reqId,
                    kind: 'save_request',
                    requestId: reqId,
                    name: attacker.name || 'DM',
                    saveType: 'con',
                    abilityLabel: 'Constitución',
                    sourceTitle: 'Derribar (Maestría)',
                    dc: masterySaveDc,
                    allowedCreatureIds: [target.id],
                    allowedCreatureNames: [target.name],
                    text: `💥 **${attacker.name}** golpea con **${weapon.name}** (Maestría **Derribar**). ${target.name} debe superar una Salvación de Constitución.`,
                    ts: Date.now(),
                  });
                }}
                className="px-2.5 py-1 rounded-lg bg-[#b45309] hover:bg-[#d97706] border border-[#fbbf24]/60 text-white text-[10.5px] font-bold inline-flex items-center gap-1"
              >
                <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
                <span>Pedir Salv. CON al PJ (CD {masterySaveDc})</span>
              </button>
            </div>
          )}

          {isHit && riders.length > 0 && (
            <div className="rounded-xl border border-[#d4a84b]/50 bg-[#140d07] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] uppercase tracking-wider font-extrabold text-[#f5d07a]">
                  <i className="ph-bold ph-sparkle mr-1"></i>
                  Habilidades al impactar {isCrit ? '(¡Dados ×2 por Crítico!)' : ''}
                </span>
              </div>

              <div className="space-y-1.5">
                {riders.map(r => {
                  const active = Boolean(enabledRiders[r.id]);
                  return (
                    <div
                      key={r.id}
                      className={`rounded-lg border px-2.5 py-1.5 transition-all ${
                        active
                          ? 'bg-[#2a1a0d] border-[#f5d07a]/75'
                          : 'bg-[#1c120a]/80 border-[#8b6914]/30 hover:border-[#d4a84b]/55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setEnabledRiders(prev => ({ ...prev, [r.id]: !prev[r.id] }))}
                          className="flex items-center gap-2 text-left flex-1 min-w-0"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => {}}
                            className="accent-[#d4a84b] pointer-events-none"
                          />
                          <i className={`ph-bold ${r.icon} text-sm`} style={{ color: r.color }}></i>
                          <span className="text-xs font-bold text-[#f2e0b6]">{r.name}</span>
                          {r.isUndeadBonus && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-[#78350f]/70 text-[#fde68a] font-bold">
                              +1d8 No-muerto/Inf.
                            </span>
                          )}
                          {r.id === 'divine_smite' && (
                            <span
                              className={`text-[8.5px] px-1.5 py-0.2 rounded-full font-bold border ${
                                !hasBonusAction || spellSlotSpentThisTurn
                                  ? 'bg-[#7f1d1d]/70 text-[#fecaca] border-[#f87171]/60'
                                  : 'bg-[#1c120a] text-[#fde68a] border-[#d4a84b]/45'
                              }`}
                              title="Regla 2024: Castigo Divino consume Acción Adicional y cuenta como espacio de conjuro del turno"
                            >
                              {!hasBonusAction || spellSlotSpentThisTurn ? 'Aviso 2024: Adic./Ranura usada' : 'Adic. + 1 ranura (2024)'}
                            </span>
                          )}
                        </button>
                        {r.label && (
                          <span className="text-[11px] font-mono font-bold text-[#f5d07a]">
                            {r.label}
                          </span>
                        )}
                      </div>

                      {/* Slot picker for Divine Smite when enabled */}
                      {r.id === 'divine_smite' && active && Array.isArray(r.slotChoices) && (
                        <div className="flex flex-wrap gap-1 mt-2 pl-5">
                          {r.slotChoices.map(ch => (
                            <button
                              key={ch.key}
                              type="button"
                              onClick={() => setSmiteSlotKey(ch.key)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-colors ${
                                smiteSlotKey === ch.key
                                  ? 'bg-[#facc15] text-[#1a0e05] border-[#fef08a]'
                                  : 'bg-[#140d07] text-[#f2d08b] border-[#8b6914]/50 hover:border-[#d4a84b]'
                              }`}
                            >
                              {ch.label} · ({ch.current}/{ch.max})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer with Single Dynamic 2-Step CTA Button */}
        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#c9a96e] truncate">
            {attacker.name} → {target.name}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d8c39e] text-xs font-bold transition-colors"
            >
              Cancelar
            </button>

            {!attackRoll ? (
              <button
                type="button"
                disabled={rollingKind !== null}
                onClick={handleRollAttack}
                className="min-w-[195px] justify-center px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#1a3a6b] to-[#234d8c] hover:brightness-110 disabled:opacity-45 border border-[#38bdf8]/60 text-[#e0f2fe] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
              >
                <i className={`ph-bold ${rollingKind === 'attack' ? 'ph-spinner animate-spin' : 'ph-dice-twenty'} text-sm`}></i>
                <span>{rollingKind === 'attack' ? 'Tirando…' : `Lanzar ataque (${hitBonusSigned})`}</span>
              </button>
            ) : isHit ? (
              <button
                type="button"
                disabled={rollingKind !== null}
                onClick={handleRollAndApplyDamage}
                className="min-w-[195px] justify-center px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#7a1c1c] to-[#b91c1c] hover:brightness-110 disabled:opacity-45 border border-[#f87171]/65 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
              >
                <i className={`ph-bold ${rollingKind === 'damage' ? 'ph-spinner animate-spin' : 'ph-sword'} text-sm`}></i>
                <span>
                  {rollingKind === 'damage'
                    ? 'Aplicando…'
                    : (combinedFormulaPreview ? `Lanzar daño (${combinedFormulaPreview})` : 'Lanzar daño')}
                </span>
              </button>
            ) : weaponMastery?.id === 'rozar' && masteryEnabled && !attackRoll?.blockedByShield ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCloseMiss}
                  className="px-3 py-1.5 rounded-lg bg-[#3d2a1b] hover:brightness-110 border border-[#8b6914]/60 text-[#f2d08b] text-xs font-bold"
                >
                  Cerrar (Fallo)
                </button>
                <button
                  type="button"
                  onClick={handleApplyGrazeMiss}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#7a1c1c] to-[#b91c1c] hover:brightness-110 border border-[#f87171]/65 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
                >
                  <i className="ph-bold ph-wind text-sm"></i>
                  <span>Aplicar Rozar ({grazeDamage} {damageType || 'daño'})</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCloseMiss}
                className="min-w-[195px] justify-center px-4 py-1.5 rounded-lg bg-[#3d2a1b] hover:brightness-110 border border-[#8b6914]/60 text-[#f2d08b] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
              >
                <i className="ph-bold ph-check text-sm"></i>
                <span>Cerrar (Fallo)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

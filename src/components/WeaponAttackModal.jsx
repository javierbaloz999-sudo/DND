import { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import TokenAvatar from './TokenAvatar.jsx';
import { ItemRpgIcon } from '../utils/itemIcons.jsx';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { rollDice } from '../utils/dice.js';
import {
  weaponSupportsAmmo,
  isAmmoItem,
  parseAmmoEffect,
  applyAmmoToWeaponCalc,
} from '../utils/combatHelpers.js';
import { computeWeaponRolls } from '../utils/weaponMath.js';
import {
  parseWeaponHitBonus,
  parseWeaponDamage,
  getAvailableOnHitRiders,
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
  onApplyHpChange,
  onUpdateClassResource = null,
  onUpdateItem = null,
  onSendLogEntry = null,
  onClose,
}) {
  const [advMode, setAdvMode] = useState(longRangeDisadvantage ? 'dis' : 'normal');
  const [rollingKind, setRollingKind] = useState(null); // null | 'attack' | 'damage'
  const [attackRoll, setAttackRoll] = useState(null); // { d20, d20Alt?, bonus, total, outcome: 'hit'|'crit'|'miss' }
  const ammoConsumedRef = useRef(false);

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

  const hitBonus = fullCalc.hitTotal != null
    ? fullCalc.hitTotal
    : (parseWeaponHitBonus(weapon) + (ammoEffect?.magicBonus || 0));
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

  const targetAc = Number(target.ac) || 10;
  const hitBonusSigned = hitBonus >= 0 ? `+${hitBonus}` : `${hitBonus}`;
  const weaponRiv = getRivRelation(target, damageType);
  const dmgStyle = damageType ? DAMAGE_TYPE_STYLES[damageType] : null;
  const isHit = attackRoll?.outcome === 'hit' || attackRoll?.outcome === 'crit';
  const isCrit = attackRoll?.outcome === 'crit';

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
      `Ataque · ${attacker.name} — ${weapon.name}${ammoTag}${advLabel}`,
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
        else outcome = total >= targetAc ? 'hit' : 'miss';

        setAttackRoll({ d20, d20Alt, bonus: hitBonus, total, outcome });
        setRollingKind(null);
      },
      null,
      { force: true }
    );
  };

  const cycleOutcome = () => {
    setAttackRoll(prev => {
      if (!prev) return prev;
      const order = ['hit', 'crit', 'miss'];
      const next = order[(order.indexOf(prev.outcome) + 1) % order.length];
      return { ...prev, outcome: next };
    });
  };

  const handleCloseMiss = () => {
    if (onSendLogEntry) {
      const moveNote = movedFt > 0 ? ` (avanza ${movedFt} ft)` : '';
      const ammoNote = activeAmmo ? ` [${activeAmmo.name}]` : '';
      onSendLogEntry({
        id: `wpn_miss_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: attacker.name || 'DM',
        text: `⚔️ ${attacker.name}${moveNote} ataca a ${target.name} con **${weapon.name}**${ammoNote} (${attackRoll?.total ?? '?'} vs CA ${targetAc}) → **FALLO**.`,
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
            const riv = getRivRelation(target, g.damageType);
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
          finalTotalDamage = applyRiv(raw, weaponRiv);
          breakdownParts.push(`${finalTotalDamage}${damageType ? ` ${damageType}` : ''}`);
        }

        // Spend any consumed Smite spell slot or Maneuver superiority die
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

        if (onSendLogEntry) {
          const moveNote = movedFt > 0 ? ` (avanza ${movedFt} ft)` : '';
          const ammoNote = activeAmmo ? ` [${activeAmmo.name}]` : '';
          const critTag = isCrit ? ' 💥 **CRÍTICO**' : '';
          onSendLogEntry({
            id: `wpn_hit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'chat',
            name: attacker.name || 'DM',
            text: `⚔️ ${attacker.name}${moveNote} impacta a ${target.name} con **${weapon.name}**${ammoNote} (${attackRoll?.total ?? '?'} vs CA ${targetAc})${critTag} → **−${finalTotalDamage} PG** [${breakdownParts.join(' ')}]`,
            ts: Date.now(),
          });
        }

        setRollingKind(null);
        onClose?.();
      },
      null,
      { force: true }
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
        className="w-full max-w-lg rounded-2xl bg-[#181009] border-2 border-[#d4a84b]/75 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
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
        {!attackRoll && (
          <div className="px-4 py-2 bg-[#1c120a] border-b border-[#8b6914]/30 flex items-center justify-between gap-2">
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
            <div className="flex items-center gap-1.5 text-[10.5px] text-[#c9a96e]">
              {longRangeDisadvantage && (
                <span className="px-2 py-0.5 rounded-full bg-[#7f1d1d]/60 border border-[#f87171]/50 text-[#fecaca] font-bold text-[9.5px]">
                  Alcance largo (Desv.)
                </span>
              )}
              {movedFt > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#14532d]/60 border border-[#4ade80]/50 text-[#bbf7d0] font-bold text-[9.5px]">
                  Avanzó {movedFt} ft
                </span>
              )}
            </div>
          </div>
        )}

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

          <div className="rounded-xl border border-[#d4a84b]/55 bg-[#24160b] px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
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
                <div className="w-9 h-9 rounded-full bg-[#2c1a0e] border border-[#8b6914]/60 flex items-center justify-center font-cinzel font-bold text-xs text-[#f2d08b]">
                  {(target.name || '?').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#f2e0b6] truncate">{target.name}</div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#c9a96e]">
                  <span>PG {target.currentHp ?? 0}/{target.maxHp ?? 0}</span>
                  <span className="px-1.5 py-0.2 rounded bg-[#140d07] border border-[#8b6914]/45 text-[#f5d07a]">
                    CA {targetAc}
                  </span>
                  {weaponRiv && (
                    <span
                      className={`text-[9.5px] font-extrabold px-1.5 py-0.2 rounded-full border ${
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
              </div>
            </div>

            {/* Attack Result Badge */}
            <div className="flex items-center gap-2 flex-shrink-0">
              {attackRoll && (
                <span className="text-xs font-mono text-[#d8c39e]">
                  {attackRoll.d20}
                  {attackRoll.d20Alt != null ? <span className="text-[#8a7052]">({attackRoll.d20Alt})</span> : null}
                  {attackRoll.bonus >= 0 ? `+${attackRoll.bonus}` : attackRoll.bonus}=<strong className="text-white text-sm">{attackRoll.total}</strong>
                </span>
              )}
              <button
                type="button"
                disabled={!attackRoll}
                onClick={cycleOutcome}
                title={attackRoll ? 'Clic para cambiar Impacto / Crítico / Fallo' : 'Pendiente de tirada'}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition-colors ${
                  attackRoll?.outcome === 'crit'
                    ? 'bg-[#78350f]/90 border-[#facc15]/80 text-[#fef08a]'
                    : attackRoll?.outcome === 'hit'
                      ? 'bg-[#14532d]/85 border-[#4ade80]/70 text-[#bbf7d0]'
                      : attackRoll?.outcome === 'miss'
                        ? 'bg-[#7f1d1d]/80 border-[#f87171]/65 text-[#fecaca]'
                        : 'bg-[#1a110a] border-[#8b6914]/40 text-[#8a7052]'
                }`}
              >
                {attackRoll?.outcome === 'crit'
                  ? 'CRÍTICO'
                  : attackRoll?.outcome === 'hit'
                    ? 'IMPACTO'
                    : attackRoll?.outcome === 'miss'
                      ? 'FALLO'
                      : '—'}
              </button>
            </div>
          </div>

          {/* BG3-Style On-Hit Riders Prompt (appears ONLY after Hit/Crit & BEFORE rolling damage!) */}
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
                    : `Lanzar daño (${combinedFormulaPreview})`}
                </span>
              </button>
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

import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { DAMAGE_TYPES, DAMAGE_TYPE_STYLES, CONDITIONS } from '../constants/index.js';
import { ModalCornerFiligree } from './vtt/VttOrnaments.jsx';
import { rollDice } from '../utils/dice.js';
import { isAbsorbableElement, findLowestSpellSlot } from '../utils/vttWeaponAttack.js';

const SPELL_CONDITION_RULES = [
  { re: /enmara[ñn]ar|entangle|telara[ñn]a|web|enredar|ra[ií]ces|agarre/i, cond: 'Apresado' },
  { re: /inmovilizar|hold person|hold monster/i, cond: 'Paralizado' },
  { re: /patr[oó]n hipn[oó]tico|hypnotic pattern|hechizar|charm|dominar|dominate/i, cond: 'Hechizado' },
  { re: /\bmiedo\b|\bfear\b|causar miedo|terror/i, cond: 'Asustado' },
  { re: /ceguera|blindness|\bcegar\b/i, cond: 'Cegado' },
  { re: /\bgrasa\b|\bgrease\b|derribar|ola atronadora|thunderwave|temblor|earth tremor|marejada|tidal wave/i, cond: 'Derribado' },
  { re: /aturdir|\bstun\b/i, cond: 'Aturdido' },
  { re: /dormir|\bsleep\b|sue[ñn]o/i, cond: 'Inconsciente' },
  { re: /sordera|deafness|ensordecer/i, cond: 'Ensordecido' },
  { re: /nube aniquiladora|cloudkill|veneno|enfermedad|contagio/i, cond: 'Envenenado' },
];

function detectSpellCondition(spellName = '') {
  const txt = String(spellName || '').trim();
  if (!txt) return '';
  for (const rule of SPELL_CONDITION_RULES) {
    if (rule.re.test(txt) && CONDITIONS.includes(rule.cond)) return rule.cond;
  }
  return '';
}

const ABILITIES = [
  { key: 'str', label: 'FUE' },
  { key: 'dex', label: 'DES' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'SAB' },
  { key: 'cha', label: 'CAR' },
  { key: 'none', label: 'Sin salv.' },
];

function getSaveBonus(creature, abilityKey) {
  if (!creature || abilityKey === 'none') return 0;
  const raw = parseInt(creature.stats?.[abilityKey], 10);
  const mod = Number.isNaN(raw) ? 0 : Math.floor((raw - 10) / 2);
  const pb = Number(creature.profBonus) || 2;
  const prof = creature.savingThrowProfs?.[abilityKey] ? pb : 0;
  return mod + prof;
}

function getRivRelation(creature, damageType) {
  if (!creature || !damageType) return null;
  const norm = damageType.toLowerCase();
  if ((creature.immunities || []).some(d => String(d).toLowerCase() === norm)) return 'immune';
  if ((creature.resistances || []).some(d => String(d).toLowerCase() === norm)) return 'resist';
  if ((creature.vulnerabilities || []).some(d => String(d).toLowerCase() === norm)) return 'vuln';
  return null;
}

function computeFinalDamage(baseDmg, passed, onSuccess, riv) {
  const raw = Math.max(0, Number(baseDmg) || 0);
  if (raw <= 0) return 0;
  if (riv === 'immune') return 0;
  let dmg = passed ? (onSuccess === 'none' ? 0 : Math.floor(raw / 2)) : raw;
  if (riv === 'resist') dmg = Math.floor(dmg / 2);
  else if (riv === 'vuln') dmg = dmg * 2;
  return dmg;
}

export default function AoeSaveModal({
  creatures = [],
  initialSelectedIds = null,
  initialConfig = null,
  isPlayerView = false,
  onApplyHpChange,
  onToggleCondition = null,
  onToggleBossStat = null,
  onUpdateClassResource = null,
  rollLog = [],
  onSendLogEntry = null,
  onClose,
}) {
  const hasSpellPreset = Boolean(initialConfig?.title);

  const [title, setTitle] = useState(() => initialConfig?.title || 'Daño en Área');
  const [ability, setAbility] = useState(() => initialConfig?.ability || 'dex');
  const [dc, setDc] = useState(() => Number(initialConfig?.dc) || 14);
  const [diceExpr, setDiceExpr] = useState(() => (
    initialConfig?.diceExpr !== undefined ? initialConfig.diceExpr : '8d6'
  ));
  const [baseDamage, setBaseDamage] = useState(() => (initialConfig?.baseDamage ? Number(initialConfig.baseDamage) : 0));
  const [damageType, setDamageType] = useState(() => (
    initialConfig?.damageType !== undefined ? initialConfig.damageType : 'Fuego'
  ));
  const [onSuccess, setOnSuccess] = useState('half'); // 'half' | 'none'
  const [applyCondition, setApplyCondition] = useState(() => detectSpellCondition(initialConfig?.title));
  const [applyConditionEnabled, setApplyConditionEnabled] = useState(() => Boolean(detectSpellCondition(initialConfig?.title)));
  const [manualPlayers, setManualPlayers] = useState(true); // true = No-PJs (PJs físicos), false = Todos (Full VTT)
  const [showConfig, setShowConfig] = useState(!hasSpellPreset);
  const [rollingKind, setRollingKind] = useState(null); // null | 'damage' | 'saves'
  const [activeSaveReqId, setActiveSaveReqId] = useState(null);

  const [selectedIds, setSelectedIds] = useState(() => {
    if (Array.isArray(initialSelectedIds) && initialSelectedIds.length > 0) {
      const creatureMap = new Map(creatures.map(c => [c.id, c]));
      const aliveInitial = initialSelectedIds.filter(id => {
        const c = creatureMap.get(id);
        return !c || c.type === 'player' || (c.currentHp ?? 1) > 0;
      });
      return new Set(aliveInitial.length > 0 ? aliveInitial : initialSelectedIds);
    }
    const living = creatures.filter(c => (c.currentHp ?? 1) > 0).map(c => c.id);
    return new Set(living);
  });

  // { [creatureId]: { d20: number|null, bonus: number, total: number|null, passed: boolean|null, physicalInput?: string, usedLr?: boolean, usedAbsorb?: boolean } }
  const [results, setResults] = useState({});

  // Auto-populate player save rows when players roll an active save_request from their phones/browsers
  useEffect(() => {
    if (!activeSaveReqId || !Array.isArray(rollLog) || rollLog.length === 0) return;
    const dcNum = Number(dc) || 10;
    const matches = rollLog.filter(
      e => e?.kind === 'save_result' && e.requestId === activeSaveReqId && e.playerCreatureId
    );
    if (matches.length === 0) return;
    setResults(prev => {
      let changed = false;
      const next = { ...prev };
      matches.forEach(entry => {
        const cid = entry.playerCreatureId;
        const tot = Number(entry.total) || 0;
        if (next[cid]?.total === tot && next[cid]?.d20 === entry.d20) return;
        changed = true;
        next[cid] = {
          ...(next[cid] || {}),
          d20: entry.d20 ?? null,
          bonus: Number(entry.totalMod) || 0,
          total: tot,
          passed: tot >= dcNum,
          physicalInput: String(tot),
        };
      });
      return changed ? next : prev;
    });
  }, [rollLog, activeSaveReqId, dc]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedCreatures = useMemo(
    () => creatures.filter(c => selectedIds.has(c.id)),
    [creatures, selectedIds]
  );

  // Roll damage in the 3D DiceTray
  const handleRollDamage = () => {
    const expr = String(diceExpr || '').trim();
    if (!expr) return;
    setRollingKind('damage');
    const label = `Daño · ${title || 'Área'}${damageType ? ` (${damageType})` : ''}`;
    rollDice(
      expr,
      label,
      (total) => {
        setBaseDamage(Math.max(0, Number(total) || 0));
        setRollingKind(null);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  // Roll saves in the 3D DiceTray (Nd20 for targets to roll)
  const handleRollSaves = (rerollAll = false) => {
    if (ability === 'none') return;
    const targetDc = Math.max(1, Number(dc) || 10);
    const autoTargets = selectedCreatures.filter(c => !(manualPlayers && c.type === 'player'));
    const targetsToRoll = rerollAll
      ? autoTargets
      : autoTargets.filter(c => typeof results[c.id]?.passed !== 'boolean');

    // Refresh any physical PJ inputs against current DC
    const baseNext = { ...results };
    selectedCreatures.forEach(c => {
      if (manualPlayers && c.type === 'player') {
        const existing = baseNext[c.id];
        if (existing && existing.physicalInput !== undefined && existing.physicalInput !== '') {
          const val = parseInt(existing.physicalInput, 10);
          baseNext[c.id] = {
            ...existing,
            total: Number.isFinite(val) ? val : null,
            passed: Number.isFinite(val) ? val >= targetDc : null,
          };
        }
      }
    });

    if (targetsToRoll.length === 0) {
      setResults(baseNext);
      return;
    }

    const abilLabel = ABILITIES.find(a => a.key === ability)?.label || '';
    const notation = `${targetsToRoll.length}d20`;
    const label = `Salvación ${abilLabel} · ${title} (CD ${targetDc})`;
    setRollingKind('saves');

    rollDice(
      notation,
      label,
      (_total, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        const next = { ...baseNext };
        targetsToRoll.forEach((c, idx) => {
          const d20 = typeof arr[idx] === 'number' ? arr[idx] : (Math.floor(Math.random() * 20) + 1);
          const bonus = getSaveBonus(c, ability);
          const total = d20 + bonus;
          next[c.id] = { d20, bonus, total, passed: total >= targetDc };
        });
        setResults(next);
        setRollingKind(null);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const handlePhysicalTotalChange = (c, rawVal) => {
    const targetDc = Math.max(1, Number(dc) || 10);
    const parsed = parseInt(rawVal, 10);
    const hasNum = rawVal !== '' && Number.isFinite(parsed);
    setResults(prev => {
      const cur = prev[c.id] || { d20: null, bonus: getSaveBonus(c, ability), total: null, passed: null };
      return {
        ...prev,
        [c.id]: {
          ...cur,
          physicalInput: rawVal,
          total: hasNum ? parsed : null,
          passed: hasNum ? parsed >= targetDc : null,
        },
      };
    });
  };

  const toggleTargetPassed = (c) => {
    setResults(prev => {
      const cur = prev[c.id] || { d20: null, bonus: getSaveBonus(c, ability), total: null, passed: null };
      const nextPassed = cur.passed == null ? true : !cur.passed;
      return {
        ...prev,
        [c.id]: { ...cur, passed: nextPassed, usedLr: nextPassed ? cur.usedLr : false },
      };
    });
  };

  const handleUseLegendaryResistance = (c) => {
    if (!onToggleBossStat || !Array.isArray(c.legRes)) return;
    const freeIdx = c.legRes.findIndex(used => !used);
    if (freeIdx < 0) return;
    onToggleBossStat(c.id, 'legRes', freeIdx);
    setResults(prev => {
      const cur = prev[c.id] || { d20: null, bonus: getSaveBonus(c, ability), total: null, passed: false };
      return {
        ...prev,
        [c.id]: { ...cur, passed: true, usedLr: true },
      };
    });
  };

  const handleUseAbsorbElements = (c, slot) => {
    if (!slot) return;
    if (onUpdateClassResource && !slot.freeNpc) {
      onUpdateClassResource(c.id, slot.key, Math.max(0, slot.current - 1));
    }
    window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
      detail: { creatureId: c.id, kind: 'reaction' },
    }));
    setResults(prev => {
      const cur = prev[c.id] || { d20: null, bonus: getSaveBonus(c, ability), total: null, passed: null };
      return {
        ...prev,
        [c.id]: { ...cur, usedAbsorb: true },
      };
    });
  };

  const isControlNoDamage = baseDamage <= 0 && !String(diceExpr || '').trim();

  const handleApplyAllDamage = () => {
    if (selectedCreatures.length === 0) return;
    if (!isControlNoDamage && !onApplyHpChange) return;
    emitVttVfx({
      kind: 'aoe_burst',
      targetIds: selectedCreatures.map(c => c.id),
      damageType: damageType || (isControlNoDamage ? 'Fuerza' : ''),
    });
    const summaryParts = [];
    const appliedCondNames = [];
    const shouldApplyCond = Boolean(
      applyConditionEnabled && applyCondition && onToggleCondition && ability !== 'none'
    );
    selectedCreatures.forEach(c => {
      const res = results[c.id];
      const passed = ability === 'none' ? false : Boolean(res?.passed);
      let condTag = '';
      if (shouldApplyCond && !passed) {
        const curConds = Array.isArray(c.conditions) ? c.conditions : [];
        if (!curConds.includes(applyCondition)) {
          onToggleCondition(c.id, applyCondition);
          window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
            detail: { creatureId: c.id, text: applyCondition.toUpperCase(), tone: 'status' },
          }));
        }
        appliedCondNames.push(c.name);
        condTag = ` → ${applyCondition}`;
      }
      if (isControlNoDamage) {
        summaryParts.push(
          ability === 'none'
            ? `${c.name}`
            : `${c.name} ${passed ? '✓ Superó' : `✗ Falló${condTag}`}`
        );
        return;
      }
      let riv = getRivRelation(c, damageType);
      if (res?.usedAbsorb && !riv) riv = 'resist';
      const finalDmg = computeFinalDamage(baseDamage, passed, onSuccess, riv);
      if (finalDmg > 0 && onApplyHpChange) {
        onApplyHpChange(c.id, true, finalDmg);
      }
      const tag = ability === 'none' ? '' : (passed ? '✓' : '✗');
      summaryParts.push(`${c.name} ${tag} −${finalDmg}${condTag}`);
    });

    if (onSendLogEntry) {
      const abilLabel = ABILITIES.find(a => a.key === ability)?.label || '';
      onSendLogEntry({
        id: `aoe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: isPlayerView ? (initialConfig?.casterName || 'PJ') : 'DM · Combate',
        text: isControlNoDamage
          ? `✨ ${title || 'Efecto en Área'}${ability !== 'none' ? ` (CD ${dc} ${abilLabel})` : ''}: ${summaryParts.join(', ')}`
          : `💥 ${title || 'Daño en Área'}${ability !== 'none' ? ` (CD ${dc} ${abilLabel})` : ''} · Daño ${baseDamage}${damageType ? ` ${damageType}` : ''}: ${summaryParts.join(', ')}`,
        ts: Date.now(),
      });
    }
    window.dispatchEvent(new Event('dnd-clear-spell-aoe'));
    onClose?.();
  };

  const abilLabel = ABILITIES.find(a => a.key === ability)?.label || '';
  const dmgStyle = damageType ? DAMAGE_TYPE_STYLES[damageType] : null;

  // Dynamic single-CTA state machine: 1. Lanzar salvación → 2. Lanzar daño → 3. Aplicar daño
  const autoSaveTargets = useMemo(
    () => (ability === 'none'
      ? []
      : selectedCreatures.filter(c => !(manualPlayers && c.type === 'player'))),
    [ability, selectedCreatures, manualPlayers]
  );
  const unrolledAutoSaveCount = useMemo(
    () => autoSaveTargets.filter(c => typeof results[c.id]?.passed !== 'boolean').length,
    [autoSaveTargets, results]
  );
  const hasAnyRolledSave = useMemo(
    () => autoSaveTargets.some(c => typeof results[c.id]?.passed === 'boolean'),
    [autoSaveTargets, results]
  );

  const pendingManualPjCount = useMemo(
    () => (ability === 'none' || !manualPlayers
      ? 0
      : selectedCreatures.filter(c => c.type === 'player' && typeof results[c.id]?.passed !== 'boolean').length),
    [ability, manualPlayers, selectedCreatures, results]
  );

  const primaryStage = useMemo(() => {
    if (ability !== 'none' && unrolledAutoSaveCount > 0) return 'saves';
    if (baseDamage <= 0 && String(diceExpr || '').trim()) return 'damage';
    return 'apply';
  }, [ability, unrolledAutoSaveCount, baseDamage, diceExpr]);

  const handlePrimaryAction = () => {
    if (rollingKind) return;
    if (primaryStage === 'saves') {
      handleRollSaves(false);
    } else if (primaryStage === 'damage') {
      handleRollDamage();
    } else {
      handleApplyAllDamage();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[74] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Daño en Área y Salvaciones"
    >
      <div
        className="relative w-full max-w-2xl max-h-[88vh] rounded-2xl vtt-panel-stone border-2 border-[#d4a84b]/75 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        <ModalCornerFiligree color="#d4a84b" />
        {/* Compact Header */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#3a1515] via-[#26140c] to-[#28190d] border-b border-[#8b6914]/45 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <i
              className={`ph-bold ${dmgStyle?.icon || 'ph-fire'} text-lg flex-shrink-0`}
              style={{ color: dmgStyle?.color || '#fb923c' }}
            ></i>
            <h2 className="font-cinzel font-bold text-base text-[#f5d07a] truncate">
              {title || 'Daño en Área'}
            </h2>
            {ability !== 'none' && (
              <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b]/70 border border-[#38bdf8]/45 text-[#bae6fd]">
                CD {dc} {abilLabel}
              </span>
            )}
            {damageType && (
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 text-[#f2d08b]">
                {diceExpr ? `${diceExpr} ` : ''}{damageType}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {!isPlayerView && (
              <button
                type="button"
                onClick={() => setShowConfig(v => !v)}
                title="Ajustar CD, dados o tipo de daño"
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors ${
                  showConfig
                    ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f5d07a]'
                    : 'bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#c9a96e] border-[#8b6914]/40'
                }`}
              >
                <i className="ph-bold ph-sliders-horizontal"></i>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/45 text-[#e8d4a8] flex items-center justify-center transition-colors"
              title="Cerrar (Esc)"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>
        </div>

        {/* Collapsible Details Editor (hidden by default when launched from a spell) */}
        {showConfig && !isPlayerView && (
          <div className="px-4 py-2.5 bg-[#140d07] border-b border-[#8b6914]/30 grid grid-cols-2 sm:grid-cols-4 gap-2 flex-shrink-0">
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#a08060] mb-0.5">Efecto</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded px-2 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
              />
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#a08060] mb-0.5">Salvación / CD</label>
              <div className="flex items-center gap-1">
                <select
                  value={ability}
                  onChange={e => { setAbility(e.target.value); setResults({}); }}
                  className="flex-1 bg-[#22160c] border border-[#8b6914]/40 rounded px-1.5 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none"
                >
                  {ABILITIES.map(ab => (
                    <option key={ab.key} value={ab.key}>{ab.label}</option>
                  ))}
                </select>
                {ability !== 'none' && (
                  <input
                    type="number"
                    min="1"
                    max="35"
                    value={dc}
                    onChange={e => setDc(Math.max(1, parseInt(e.target.value, 10) || 10))}
                    className="w-12 bg-[#22160c] border border-[#d4a84b]/50 rounded px-1 py-1 text-xs font-mono font-bold text-[#f5d07a] text-center focus:outline-none"
                  />
                )}
              </div>
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#a08060] mb-0.5">Dados / Tipo</label>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={diceExpr}
                  onChange={e => setDiceExpr(e.target.value)}
                  placeholder="8d6"
                  className="w-14 bg-[#22160c] border border-[#8b6914]/40 rounded px-1.5 py-1 text-xs font-mono font-bold text-[#f2d08b] text-center focus:outline-none"
                />
                <select
                  value={damageType}
                  onChange={e => setDamageType(e.target.value)}
                  className="flex-1 min-w-0 bg-[#22160c] border border-[#8b6914]/40 rounded px-1 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none"
                >
                  <option value="">Sin tipo</option>
                  {DAMAGE_TYPES.map(dt => (
                    <option key={dt} value={dt}>{dt}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#a08060] mb-0.5">Si supera</label>
              <div className="grid grid-cols-2 rounded bg-[#22160c] border border-[#8b6914]/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setOnSuccess('half')}
                  className={`py-0.5 rounded text-[10px] font-bold ${onSuccess === 'half' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e]'}`}
                >
                  ½ daño
                </button>
                <button
                  type="button"
                  onClick={() => setOnSuccess('none')}
                  className={`py-0.5 rounded text-[10px] font-bold ${onSuccess === 'none' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e]'}`}
                >
                  0 daño
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Compact Utility Strip: [No-PJs/Todos] + Manual Damage Override */}
        <div className="px-4 py-2 bg-[#1c120a] border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          {ability !== 'none' ? (
            <div className="inline-flex items-center gap-1.5 flex-shrink-0">
              <span className="text-[10px] uppercase font-bold text-[#a08060] hidden sm:inline">Dados PJ:</span>
              <div className="inline-flex rounded-lg bg-[#120b06] border border-[#8b6914]/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setManualPlayers(true)}
                  title="Los PJs tiran dado físico en mesa (escribes su Total); enemigos y PNJs tiran automático"
                  className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                    manualPlayers ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e]'
                  }`}
                >
                  Físico
                </button>
                <button
                  type="button"
                  onClick={() => setManualPlayers(false)}
                  title="Todos (PJs, enemigos y PNJs) tiran salvación automáticamente en el 3D DiceTray"
                  className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                    !manualPlayers ? 'bg-[#1a3a6b] text-[#e0f2fe]' : 'text-[#c9a96e]'
                  }`}
                >
                  Auto (Todos)
                </button>
              </div>
              {!isPlayerView && onSendLogEntry && selectedCreatures.some(c => c.type === 'player') && (
                <button
                  type="button"
                  onClick={() => {
                    const pjs = selectedCreatures.filter(c => c.type === 'player');
                    const reqId = `savereq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    setManualPlayers(true);
                    setActiveSaveReqId(reqId);
                    onSendLogEntry({
                      id: reqId,
                      kind: 'save_request',
                      requestId: reqId,
                      name: 'DM · Combate',
                      saveType: ability,
                      abilityLabel: abilLabel,
                      sourceTitle: title || 'Salvación en Área',
                      dc: Number(dc) || 14,
                      allowedCreatureIds: pjs.map(p => p.id),
                      allowedCreatureNames: pjs.map(p => p.name),
                      text: `🛡️ El DM solicita una **Salvación de ${abilLabel}** (${title || 'Área'}) para: ${pjs.map(p => p.name).join(', ')}.`,
                      ts: Date.now(),
                    });
                  }}
                  title="Envía una tarjeta interactiva al chat/log para que los PJs tiren su salvación desde sus celulares"
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 transition-colors ${
                    activeSaveReqId
                      ? 'bg-[#14532d]/85 border-[#4ade80]/60 text-[#dcfce7]'
                      : 'bg-[#b45309] hover:bg-[#d97706] border-[#fbbf24]/60 text-white'
                  }`}
                >
                  <i className={`ph-bold ${activeSaveReqId ? 'ph-check-circle' : 'ph-paper-plane-tilt'} text-xs`}></i>
                  <span>{activeSaveReqId ? 'Solicitud enviada' : 'Pedir a PJs'}</span>
                </button>
              )}
            </div>
          ) : (
            <span className="text-[11px] text-[#a08060]">Sin tirada de salvación</span>
          )}

          <div className="flex items-center gap-1.5 ml-auto flex-wrap">
            {ability !== 'none' && onToggleCondition && !isPlayerView && (
              <div
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border transition-colors ${
                  applyConditionEnabled && applyCondition
                    ? 'bg-[#3b1d5a]/75 border-[#c084fc]/65 text-[#f3e8ff]'
                    : 'bg-[#120b06] border-[#8b6914]/35 text-[#a08060]'
                }`}
                title="Si está activo, aplica automáticamente esta condición a quienes fallen la salvación"
              >
                <input
                  type="checkbox"
                  checked={Boolean(applyConditionEnabled && applyCondition)}
                  disabled={!applyCondition}
                  onChange={e => setApplyConditionEnabled(e.target.checked)}
                  className="accent-[#c084fc] cursor-pointer"
                />
                <span className="text-[9.5px] font-bold hidden sm:inline">Al fallar:</span>
                <select
                  value={applyCondition}
                  onChange={e => {
                    const nextCond = e.target.value;
                    setApplyCondition(nextCond);
                    setApplyConditionEnabled(Boolean(nextCond));
                  }}
                  className="bg-transparent text-[10px] font-bold focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-[#1a1008] text-[#c9a96e]">Sin condición</option>
                  {CONDITIONS.map(cond => (
                    <option key={cond} value={cond} className="bg-[#1a1008] text-[#f2e0b6]">{cond}</option>
                  ))}
                </select>
              </div>
            )}
            {ability !== 'none' && hasAnyRolledSave && (
              <button
                type="button"
                disabled={rollingKind !== null}
                onClick={() => handleRollSaves(true)}
                title="Volver a tirar salvaciones"
                className="px-2 py-1 rounded-lg bg-[#1a2840] hover:bg-[#233a5e] disabled:opacity-45 border border-[#38bdf8]/35 text-[#bae6fd] text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                <span>Salv.</span>
              </button>
            )}
            {baseDamage > 0 && String(diceExpr || '').trim() && (
              <button
                type="button"
                disabled={rollingKind !== null}
                onClick={handleRollDamage}
                title={`Volver a tirar daño (${diceExpr})`}
                className="px-2 py-1 rounded-lg bg-[#3a1515] hover:bg-[#521d1d] disabled:opacity-45 border border-[#f87171]/35 text-[#fecaca] text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                <span>{diceExpr}</span>
              </button>
            )}
            <label className="text-[10px] uppercase font-bold text-[#a08060]">Daño</label>
            <input
              type="number"
              min="0"
              value={baseDamage || ''}
              onChange={e => setBaseDamage(Math.max(0, parseInt(e.target.value, 10) || 0))}
              placeholder="0"
              title="Total de daño (se rellena al lanzar o puedes escribirlo manual)"
              className="w-16 bg-[#2a1414] border border-[#ef4444]/55 rounded-lg px-2 py-1 text-xs font-mono font-extrabold text-[#fecaca] text-center placeholder-[#7a5b5b] focus:outline-none focus:border-[#f87171]"
            />
          </div>
        </div>

        {/* Affected Targets List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1.5 min-h-0">
          {creatures.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#a08060]">
              No hay peanas alcanzadas.
            </div>
          ) : (
            creatures.map(c => {
              const isSelected = selectedIds.has(c.id);
              const isDead = (c.currentHp ?? 1) <= 0;
              const saveBonus = getSaveBonus(c, ability);
              const res = results[c.id];
              const passedState = ability === 'none'
                ? false
                : (typeof res?.passed === 'boolean' ? res.passed : null);
              const riv = getRivRelation(c, damageType);
              const effRiv = (res?.usedAbsorb && !riv) ? 'resist' : riv;
              const canPreviewDamage = baseDamage > 0 && (ability === 'none' || passedState !== null);
              const finalDmg = isSelected && canPreviewDamage
                ? computeFinalDamage(baseDamage, Boolean(passedState), onSuccess, effRiv)
                : 0;
              const lrArr = Array.isArray(c.legRes) ? c.legRes : [];
              const freeLrCount = lrArr.filter(v => !v).length;
              const canAbsorbElem = !res?.usedAbsorb
                && !riv
                && isAbsorbableElement(damageType)
                && (Array.isArray(c.spells) ? c.spells : []).some(s => /absorber elementos|absorb elements/i.test(String(s)));
              const absorbSlot = canAbsorbElem ? findLowestSpellSlot(c, 1) : null;

              return (
                <div
                  key={c.id}
                  onClick={() => toggleSelect(c.id)}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#28190d] border-[#d4a84b]/70 shadow-sm'
                      : 'bg-[#140d07]/80 border-[#8b6914]/25 opacity-55 hover:opacity-85'
                  } ${isDead ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}}
                      className="accent-[#d4a84b] flex-shrink-0 pointer-events-none"
                    />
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
                        <span className={`text-xs font-bold text-[#f2e0b6] truncate ${isDead ? 'line-through' : ''}`}>
                          {c.name}
                        </span>
                        {(!isPlayerView || c.type === 'player') && (
                          <>
                            <span className="text-[10px] font-mono text-[#a08060]">
                              {c.currentHp ?? 0}/{c.maxHp ?? 0}
                            </span>
                            {ability !== 'none' && (
                              <span className="text-[10px] font-mono text-[#c9a96e]">
                                ({saveBonus >= 0 ? `+${saveBonus}` : saveBonus})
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

                  {isSelected && (
                    <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                      {ability !== 'none' && (
                        <>
                          {manualPlayers && c.type === 'player' ? (
                            <input
                              type="number"
                              value={res?.physicalInput ?? ''}
                              onChange={e => handlePhysicalTotalChange(c, e.target.value)}
                              placeholder="Total"
                              title={`Total de salvación física de ${c.name} (CD ${dc})`}
                              className="w-14 bg-[#120b06] border border-[#38bdf8]/55 rounded-lg px-1.5 py-1 text-xs font-mono font-bold text-[#e0f2fe] text-center placeholder-[#64748b] focus:outline-none focus:border-[#7dd3fc]"
                            />
                          ) : res && res.d20 != null ? (
                            <span className="text-[10.5px] font-mono text-[#d8c39e]">
                              {res.d20}{res.bonus >= 0 ? `+${res.bonus}` : res.bonus}=<strong className="text-white">{res.total}</strong>
                            </span>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => toggleTargetPassed(c)}
                            title={passedState === null ? 'Sin tirar · Clic para marcar Éxito / Fallo' : 'Clic para alternar Éxito / Fallo'}
                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                              passedState === true
                                ? 'bg-[#14532d]/80 border-[#4ade80]/60 text-[#bbf7d0]'
                                : passedState === false
                                  ? 'bg-[#7f1d1d]/75 border-[#f87171]/60 text-[#fecaca]'
                                  : 'bg-[#22160c] hover:bg-[#332112] border-[#8b6914]/45 text-[#a08060]'
                            }`}
                          >
                            {res?.usedLr ? 'RL · ✓' : passedState === true ? 'ÉXITO' : passedState === false ? 'FALLO' : '—'}
                          </button>

                          {passedState === false && freeLrCount > 0 && onToggleBossStat && !isPlayerView && (
                            <button
                              type="button"
                              onClick={() => handleUseLegendaryResistance(c)}
                              title={`Gastar 1 Resistencia Legendaria (${freeLrCount} disp.)`}
                              className="px-1.5 py-1 rounded-lg bg-[#4c1d95] hover:bg-[#6b21a8] border border-[#c084fc]/60 text-[#f3e8ff] text-[10px] font-bold"
                            >
                              RL ({freeLrCount})
                            </button>
                          )}

                          {absorbSlot && (
                            <button
                              type="button"
                              onClick={() => handleUseAbsorbElements(c, absorbSlot)}
                              title={`Usar Reacción: Absorber Elementos (${absorbSlot.label}) para ½ daño de ${damageType}`}
                              className="px-1.5 py-1 rounded-lg bg-[#14532d] hover:bg-[#166534] border border-[#4ade80]/60 text-[#dcfce7] text-[10px] font-bold"
                            >
                              Abs. ½
                            </button>
                          )}

                          {res?.usedAbsorb && (
                            <span className="px-1.5 py-0.5 rounded bg-[#14532d]/70 border border-[#4ade80]/50 text-[#bbf7d0] text-[9.5px] font-bold">
                              🛡️ ½
                            </span>
                          )}
                        </>
                      )}

                      {!isControlNoDamage ? (
                        <div
                          className={`min-w-[52px] text-right font-mono font-extrabold text-xs px-2 py-1 rounded-lg border ${
                            !canPreviewDamage
                              ? 'bg-[#1c130b] border-[#8b6914]/35 text-[#8a7052] text-center'
                              : finalDmg > 0
                                ? 'bg-[#3a1515] border-[#ef4444]/50 text-[#fca5a5]'
                                : 'bg-[#14331d] border-[#4ade80]/40 text-[#86efac]'
                          }`}
                        >
                          {canPreviewDamage ? `−${finalDmg} PG` : '—'}
                        </div>
                      ) : ability !== 'none' && passedState !== null ? (
                        <div
                          className={`min-w-[68px] text-center font-extrabold text-[10px] px-2 py-1 rounded-lg border ${
                            passedState
                              ? 'bg-[#14331d] border-[#4ade80]/45 text-[#86efac]'
                              : 'bg-[#3b1515] border-[#f59e0b]/55 text-[#fde68a]'
                          }`}
                        >
                          {passedState ? 'Resiste' : 'Afectado'}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] text-[#c9a96e]">
              {selectedCreatures.length} objetivo{selectedCreatures.length !== 1 ? 's' : ''}
            </span>
            {pendingManualPjCount > 0 && primaryStage === 'apply' && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#78350f]/55 border border-[#f59e0b]/50 text-[#fde68a]"
                title="Escribe su tirada física en Total o haz clic en — para marcar Éxito/Fallo (si aplicas sin definir, recibe daño completo)"
              >
                {pendingManualPjCount} PJ sin salv. física
              </span>
            )}
          </div>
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
              disabled={
                rollingKind !== null ||
                selectedCreatures.length === 0 ||
                (primaryStage === 'apply' && !isControlNoDamage && baseDamage <= 0)
              }
              onClick={handlePrimaryAction}
              className={`min-w-[185px] justify-center px-4 py-1.5 rounded-lg disabled:opacity-40 border text-white text-xs font-extrabold transition-all inline-flex items-center gap-1.5 shadow-lg ${
                primaryStage === 'saves'
                  ? 'bg-gradient-to-r from-[#1a3a6b] to-[#234d8c] hover:brightness-110 border-[#38bdf8]/60 text-[#e0f2fe]'
                  : primaryStage === 'damage'
                    ? 'bg-gradient-to-r from-[#7a1c1c] to-[#991b1b] hover:brightness-110 border-[#f87171]/60'
                    : 'bg-gradient-to-r from-[#15803d] to-[#166534] hover:brightness-110 border-[#4ade80]/60'
              }`}
            >
              {rollingKind === 'saves' || rollingKind === 'damage' ? (
                <>
                  <i className="ph-bold ph-spinner animate-spin text-sm"></i>
                  <span>Tirando…</span>
                </>
              ) : primaryStage === 'saves' ? (
                <>
                  <i className="ph-bold ph-dice-twenty text-sm"></i>
                  <span>Lanzar salvación</span>
                </>
              ) : primaryStage === 'damage' ? (
                <>
                  <i className="ph-bold ph-dice-five text-sm"></i>
                  <span>Lanzar daño{diceExpr ? ` (${diceExpr})` : ''}</span>
                </>
              ) : isControlNoDamage ? (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Confirmar salvaciones ({selectedCreatures.length})</span>
                </>
              ) : (
                <>
                  <i className="ph-bold ph-check text-sm"></i>
                  <span>Aplicar daño ({selectedCreatures.length})</span>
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

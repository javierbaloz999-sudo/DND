import { useState } from 'react';
import { getTypeIcon } from '../utils/index.jsx';
import { getClassIconUrl } from '../icons/index.js';
import { rollDice } from '../utils/dice.js';
import { DAMAGE_TYPE_STYLES, CONDITIONS, CONDITION_DESCRIPTIONS, SKILLS, CLASS_SKILL_POOL, PROF_BONUS, CLASS_SAVE_PROFS, RACES } from '../constants/index.js';
import { getCreatureHitDiceInfo, isCreatureBloodied, getExhaustionPenalty } from '../utils/combatHelpers.js';
import { ConditionIcon, DamageTypeIcon } from './RpgStatusIcons.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { getSpecialFacetBadges, SpecialEmblem } from './CustomMechanicsPanel.jsx';

const STAT_DEFS = [
  { key: 'str', label: 'FUE' }, { key: 'dex', label: 'DES' }, { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' }, { key: 'wis', label: 'SAB' }, { key: 'cha', label: 'CAR' },
];
const STAT_FULL_NAMES = {
  str: 'Fuerza', dex: 'Destreza', con: 'Constitución',
  int: 'Inteligencia', wis: 'Sabiduría', cha: 'Carisma',
};

function HpTrack({ currentHp, maxHp }) {
  const pct = Math.max(0, Math.min(100, ((currentHp || 0) / Math.max(maxHp || 1, 1)) * 100));
  const barCls = pct > 60 ? 'hp-high' : pct > 30 ? 'hp-mid' : pct > 10 ? 'hp-low' : 'hp-crit';
  return (
    <div className="hp-track">
      <div className={`hp-track-fill ${barCls}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function PlayerCharacterPanel({ creature, canEdit, onUpdate, onOpenSpecial = null, onRequestDM = null }) {
  // onUpdate(fields) — writes any creature fields to Firestore
  const upd = (fields) => onUpdate?.(fields);
  const [hpInput,       setHpInput]       = useState('');
  const [flashCls,      setFlashCls]      = useState('');
  const [statsExpanded, setStatsExpanded] = useState(false);
  const [lastHpUndo,    setLastHpUndo]    = useState(null);
  const [restMenuOpen,  setRestMenuOpen]  = useState(false);

  if (!creature) return null;

  const parsedPb = parseInt(creature.profBonus, 10);
  const lv = Math.max(1, Math.min(20, parseInt(creature.characterLevel, 10) || 1));
  const pb = !Number.isNaN(parsedPb) && parsedPb > 0 ? parsedPb : (PROF_BONUS[lv - 1] ?? 2);
  const exhPen = getExhaustionPenalty(creature);
  const raceDisplayName = RACES.find(r => r.id === creature.race)?.name || creature.race;
  const hpPct  = ((creature.currentHp || 0) / Math.max(creature.maxHp || 1, 1)) * 100;
  const isDead = (creature.currentHp || 0) <= 0;
  const classPool = CLASS_SKILL_POOL[creature.characterClass] || [];
  const classSaveProfs = CLASS_SAVE_PROFS[creature.characterClass] || [];

  const rollCheck = (modNum, label) => {
    if (Number.isNaN(modNum)) return;
    const notation = modNum === 0 ? '1d20' : `1d20${modNum > 0 ? '+' : ''}${modNum}`;
    rollDice(notation, `${label} (${creature.name})`);
  };

  const applyHp = (isDamage) => {
    if (!canEdit) return;
    const amount = parseInt(hpInput) || 0;
    if (!amount) return;
    const prevHp = Number(creature.currentHp) || 0;
    const curTemp = Number(creature.tempHp) || 0;
    let nextTemp = curTemp;
    let newHp = prevHp;
    if (isDamage) {
      const absorbed = Math.min(curTemp, amount);
      nextTemp = curTemp - absorbed;
      const remDmg = amount - absorbed;
      newHp = Math.max(0, prevHp - remDmg);
    } else {
      newHp = Math.min(creature.maxHp || 0, prevHp + amount);
    }
    const curConds = Array.isArray(creature.conditions) ? creature.conditions : [];
    setLastHpUndo({
      currentHp: prevHp,
      tempHp: curTemp,
      conditions: curConds,
      deathSaves: creature.deathSaves ? { ...creature.deathSaves } : { successes: 0, failures: 0 },
    });
    const patch = { currentHp: newHp, tempHp: nextTemp };
    if (newHp <= 0) {
      const nextConds = curConds.filter(c => c !== 'Concentración');
      if (!nextConds.includes('Inconsciente')) nextConds.push('Inconsciente');
      patch.conditions = nextConds;
      if (curConds.includes('Concentración')) patch.concentrationSpell = '';
    } else if (prevHp <= 0 && newHp > 0) {
      patch.conditions = curConds.filter(c => c !== 'Inconsciente');
      patch.deathSaves = { successes: 0, failures: 0 };
    }
    setFlashCls(isDamage ? 'flash-damage' : 'flash-heal');
    setTimeout(() => setFlashCls(''), 700);
    setHpInput('');
    upd(patch);
  };

  const toggleCondition = (cond) => {
    if (!canEdit) return;
    const current = creature.conditions || [];
    const removing = current.includes(cond);
    const next = removing ? current.filter(c => c !== cond) : [...current, cond];
    const patch = { conditions: next };
    if (removing && cond === 'Concentración') {
      patch.concentrationSpell = '';
    }
    if (removing && creature.conditionDurations && creature.conditionDurations[cond] !== undefined) {
      const nextDurations = { ...creature.conditionDurations };
      delete nextDurations[cond];
      patch.conditionDurations = nextDurations;
    }
    upd(patch);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-4">

      {/* ── Character card ── */}
      <div className={`bg-[#faf4e8] rounded-xl border-2 border-[#1a3a6b]/30 p-4 shadow-sm ${flashCls}`}>

        {/* Header */}
        {(() => {
          const specialBadges = getSpecialFacetBadges(creature, { isPlayerView: true });
          return (
            <div className="space-y-2.5 mb-3">
              {/* Row 1: Avatar + Name/Class + AC & Speed */}
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0">
                  {creature.token ? (
                    <TokenAvatar
                      token={creature.token}
                      tokenFrame={creature.tokenFrame || 'auto'}
                      tokenMode={creature.tokenMode || 'circle'}
                      creatureType={creature.type}
                      name={creature.name}
                      size="md"
                      isDead={isDead}
                    />
                  ) : (
                    <span className="text-2xl leading-none">{getTypeIcon(creature.type, creature.characterClass)}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-cinzel text-[#2c1a0e] font-bold text-lg leading-tight break-words">
                      {creature.name}
                    </h2>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold bg-[#e8d4a8] text-[#2c1a0e] px-2 py-0.5 rounded-full border border-[#8b6914]/40" title="Clase de Armadura">
                        <i className="ph-bold ph-shield text-xs"></i>
                        <span className="font-cinzel font-black">{creature.ac || '—'}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold bg-[#e8d4a8] text-[#2c1a0e] px-2 py-0.5 rounded-full border border-[#8b6914]/40" title="Velocidad (pies)">
                        <i className="ph-bold ph-person-simple-run text-xs"></i>
                        <span className="font-cinzel font-black">{creature.speed ?? 30}</span>
                        <span className="text-[9px] opacity-60">ft</span>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-x-1.5 gap-y-0.5 flex-wrap text-xs text-[#6b4c2a] mt-0.5">
                    {creature.characterClass && (() => {
                      const clsIcon = getClassIconUrl(creature.characterClass);
                      return (
                        <span className="inline-flex items-center gap-1 font-bold text-[#1a3a6b]">
                          {clsIcon && (
                            <img
                              src={clsIcon}
                              alt={creature.characterClass}
                              className="w-3.5 h-3.5 flex-shrink-0 svg-ink-player"
                            />
                          )}
                          {creature.characterClass}
                        </span>
                      );
                    })()}
                    {(creature.characterSubclass || creature.subclass) && (
                      <span className="text-[#4a1c6b] font-semibold">· {creature.characterSubclass || creature.subclass}</span>
                    )}
                    {creature.characterLevel > 0 && <span className="font-cinzel font-bold text-[#5c3317]">Nv. {creature.characterLevel}</span>}
                    {raceDisplayName && <span>• {raceDisplayName}</span>}
                  </div>
                </div>
              </div>

              {/* Row 2: Seals, Factions & Special Emblems (below name so they never squeeze the header) */}
              {specialBadges.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {specialBadges.map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => onOpenSpecial?.()}
                      title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label} — clic para abrir Especial`}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border transition-all hover:brightness-95 focus:outline-none"
                      style={{
                        color: badge.category.color,
                        backgroundColor: badge.category.bg,
                        borderColor: badge.category.border,
                      }}
                    >
                      <SpecialEmblem badge={badge} size="xs" />
                      <span className="text-[10.5px] font-cinzel font-bold whitespace-nowrap">
                        {badge.title || badge.category.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Conditions */}
        <div className="flex flex-wrap gap-1 mb-3">
          {(creature.conditions || []).map(cond => {
            const isConcSpell = cond === 'Concentración' && Boolean(creature.concentrationSpell);
            const desc = CONDITION_DESCRIPTIONS[cond] || '';
            const tip = [
              isConcSpell ? `Concentrado en ${creature.concentrationSpell}` : cond,
              desc,
              canEdit ? '(Clic para quitar)' : '',
            ].filter(Boolean).join('\n');
            return (
              <button
                key={cond}
                onClick={() => toggleCondition(cond)}
                className={`inline-flex items-center gap-1 text-xs bg-[#4a1c6b]/10 text-[#4a1c6b] border border-[#4a1c6b]/30 rounded px-2 py-0.5 transition-opacity ${canEdit ? 'hover:opacity-60' : 'cursor-default'}`}
                title={tip}
              >
                <ConditionIcon condition={cond} size={12} />
                {isConcSpell ? `Concentración: ${creature.concentrationSpell}` : cond}
              </button>
            );
          })}
          {canEdit && (
            <select
              className="bg-[#faf4e8] text-[#6b4c2a] text-[10px] uppercase font-bold rounded border border-[#8b6914]/30 px-1 py-0.5 appearance-none cursor-pointer hover:bg-[#e0ccaa] focus:outline-none"
              onChange={e => { if (e.target.value) toggleCondition(e.target.value); e.target.value = ''; }}
              value=""
            >
              <option value="">+ Estado</option>
              {CONDITIONS.filter(c => !(creature.conditions || []).includes(c)).map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
          {isCreatureBloodied(creature) && (
            <span className="inline-flex items-center gap-1 text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#7f1d1d]/20 text-[#991b1b] border border-[#ef4444]/40" title="Ensangrentado (≤50% PG)">
              <i className="ph-fill ph-drop text-[10px]"></i>
              Ensangrentado
            </span>
          )}
          {(() => {
            const hd = getCreatureHitDiceInfo(creature);
            const conScore = parseInt(creature?.stats?.con, 10);
            const conMod = Number.isNaN(conScore) ? 0 : Math.floor((conScore - 10) / 2);
            const spendHitDie = () => {
              if (!canEdit || hd.current <= 0) return;
              const modStr = conMod === 0 ? '' : (conMod > 0 ? `+${conMod}` : `${conMod}`);
              rollDice(`1d${hd.sides}${modStr}`, `Dado de Golpe (${creature.name})`, (tot) => {
                const healed = Math.max(1, Number(tot) || 1);
                const nextHp = Math.min(Number(creature.maxHp) || 0, (Number(creature.currentHp) || 0) + healed);
                upd({ hitDiceCurrent: Math.max(0, hd.current - 1), currentHp: nextHp });
              }, null, { force: true });
            };
            return (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => upd({ heroicInspiration: !creature.heroicInspiration })}
                  title={creature.heroicInspiration ? 'Inspiración Heroica activa (clic para usar)' : 'Activar Inspiración Heroica (2024)'}
                  className={`inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0.5 rounded border transition-colors ${
                    creature.heroicInspiration
                      ? 'bg-[#78350f] text-[#fde047] border-[#fbbf24]'
                      : 'bg-[#faf4e8] text-[#8b6914] border-[#8b6914]/35'
                  }`}
                >
                  <i className={`${creature.heroicInspiration ? 'ph-fill' : 'ph-bold'} ph-star text-[10px]`}></i>
                  <span>Insp.</span>
                </button>
                {creature.characterClass && (
                  <button
                    type="button"
                    disabled={!canEdit || hd.current <= 0}
                    onClick={spendHitDie}
                    title={`Gastar 1 Dado de Golpe (1d${hd.sides}${conMod >= 0 ? `+${conMod}` : conMod})`}
                    className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/35 disabled:opacity-40"
                  >
                    <i className="ph-bold ph-heart text-[10px]"></i>
                    <span>d{hd.sides} {hd.current}/{hd.max}</span>
                  </button>
                )}
              </div>
            );
          })()}
          {onRequestDM && (
            <div className="relative ml-auto">
              <button
                type="button"
                onClick={() => setRestMenuOpen(v => !v)}
                title="Solicitar Descanso Corto o Largo al DM"
                className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/20 text-[#1a3a6b] border border-[#1a3a6b]/30 rounded px-2 py-0.5 transition-colors"
              >
                <i className="ph-bold ph-moon-stars text-[11px]"></i>
                <span>Descanso</span>
                <i className="ph-bold ph-caret-down text-[9px] opacity-70"></i>
              </button>
              {restMenuOpen && (
                <div className="absolute right-0 top-full mt-1 z-30 w-36 rounded-lg bg-[#faf4e8] border border-[#8b6914]/50 shadow-xl py-1 flex flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      setRestMenuOpen(false);
                      onRequestDM('rest', { restType: 'short' });
                    }}
                    className="px-2.5 py-1.5 text-left text-[11px] font-bold text-[#2c1a0e] hover:bg-[#e8d4a8] flex items-center gap-1.5"
                  >
                    <i className="ph-bold ph-coffee text-[#8b5a14]"></i>
                    Descanso corto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestMenuOpen(false);
                      onRequestDM('rest', { restType: 'long' });
                    }}
                    className="px-2.5 py-1.5 text-left text-[11px] font-bold text-[#2c1a0e] hover:bg-[#e8d4a8] flex items-center gap-1.5"
                  >
                    <i className="ph-bold ph-moon-stars text-[#1a3a6b]"></i>
                    Descanso largo
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Full stat block (matching DM view) ── */}
        {exhPen > 0 && (
          <div className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#7f1d1d]/15 text-[#991b1b] border border-[#ef4444]/40">
            <i className="ph-bold ph-warning text-[10px]"></i>
            Agotado Nv.{creature.exhaustionLevel || 1}: −{exhPen} a pruebas d20 y salvaciones (2024)
          </div>
        )}
        <div className="mt-1.5 bg-[#faf4e8]/80 rounded border border-[#8b6914]/30">
          {/* Compact row: 6 stats + save profs + expand toggle */}
          <div className="flex items-center px-2 py-1 gap-1">
            <div className="flex justify-between flex-1 gap-0.5">
              {STAT_DEFS.map(stat => {
                const v        = parseInt(creature.stats?.[stat.key]);
                const mod      = isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                const checkMod = mod - exhPen;
                const modStr   = isNaN(v) ? '—' : (checkMod >= 0 ? `+${checkMod}` : `${checkMod}`);
                const explicitSave = creature.savingThrowProfs?.[stat.key];
                const saveProf = explicitSave !== undefined ? Boolean(explicitSave) : classSaveProfs.includes(stat.key);
                const saveNum  = isNaN(v) ? NaN : ((saveProf ? mod + pb : mod) - exhPen);
                const save     = isNaN(v) ? '—' : (saveNum >= 0 ? `+${saveNum}` : `${saveNum}`);
                return (
                  <div
                    key={stat.key}
                    className="flex flex-col items-center gap-0.5"
                    title={isNaN(v)
                      ? stat.label
                      : saveProf
                        ? `${stat.label} (${v}): Modificador (${mod >= 0 ? `+${mod}` : mod}) + Competencia (+${pb})${exhPen > 0 ? ` - Agotamiento (${exhPen})` : ''} = ${save}`
                        : `${stat.label} (${v}): Modificador (${modStr})`}
                  >
                    <span className="text-[8px] font-bold text-[#6b4c2a] uppercase leading-tight">{stat.label}</span>
                    <button
                      type="button"
                      disabled={isNaN(v)}
                      onClick={() => rollCheck(checkMod, STAT_FULL_NAMES[stat.key])}
                      title={isNaN(v) ? stat.label : `Tirar prueba de ${STAT_FULL_NAMES[stat.key]} (1d20${modStr})`}
                      className="w-6 h-5 flex items-center justify-center rounded font-bold text-[10px] text-[#2c1a0e] hover:bg-[#d4a84b]/30 transition-colors cursor-pointer disabled:cursor-default"
                    >
                      {creature.stats?.[stat.key] || '—'}
                    </button>
                    <button
                      type="button"
                      disabled={isNaN(v)}
                      onClick={() => rollCheck(saveNum, `Salvación de ${STAT_FULL_NAMES[stat.key]}`)}
                      title={isNaN(v) ? stat.label : `Tirar salvación de ${STAT_FULL_NAMES[stat.key]} (1d20${save})`}
                      className="flex items-center gap-1 mt-0.5 px-1 rounded hover:bg-[#1a3a6b]/15 transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <div className={`w-2.5 h-2.5 rounded-sm border ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/50'}`} />
                      <span className={`text-[10px] font-mono font-bold leading-tight ${saveProf ? 'text-[#1a3a6b]' : 'text-[#5c3317]'}`}>{save}</span>
                    </button>
                  </div>
                );
              })}
            </div>
            {/* Proficiency bonus + expand toggle */}
            <div className="flex flex-col items-center gap-1 ml-1 pl-1.5 border-l border-[#8b6914]/30 flex-shrink-0">
              <span className="text-[7px] font-bold text-[#6b4c2a] uppercase leading-tight text-center">Comp</span>
              <span className="text-[10px] font-mono font-bold text-[#1a3a6b]">+{pb}</span>
              <button
                onClick={() => setStatsExpanded(v => !v)}
                title={statsExpanded ? 'Ocultar habilidades' : 'Mostrar habilidades'}
                className={`w-5 h-5 flex items-center justify-center rounded border transition-colors mt-0.5 ${
                  statsExpanded
                    ? 'bg-[#1a5c2a]/15 border-[#1a5c2a]/60 text-[#1a5c2a]'
                    : 'bg-[#e8d4a8] border-[#8b6914]/40 text-[#6b4c2a] hover:border-[#8b6914] hover:bg-[#e0ccaa]'
                }`}
              >
                <i className="ph-bold ph-list-bullets text-[10px]"></i>
              </button>
            </div>
          </div>

          {/* Expanded: skills per ability */}
          {statsExpanded && (
            <div className="border-t border-[#8b6914]/20 px-2 py-1.5">
              {STAT_DEFS.map(stat => {
                const v        = parseInt(creature.stats?.[stat.key]);
                const mod      = isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                const explicitSave = creature.savingThrowProfs?.[stat.key];
                const saveProf = explicitSave !== undefined ? Boolean(explicitSave) : classSaveProfs.includes(stat.key);
                const saveNum  = isNaN(v) ? NaN : ((saveProf ? mod + pb : mod) - exhPen);
                const saveStr  = isNaN(v) ? '—' : (saveNum >= 0 ? `+${saveNum}` : `${saveNum}`);
                const statSkills = SKILLS.filter(s => s.ability === stat.key);
                return (
                  <div key={stat.key} className="flex gap-2 py-0.5 border-b last:border-b-0 border-[#8b6914]/12">
                    <div className="flex items-center gap-1 flex-shrink-0 w-[80px]">
                      <span className="text-[9px] font-bold text-[#6b4c2a] uppercase w-6 flex-shrink-0">{stat.label}</span>
                      <button
                        type="button"
                        disabled={isNaN(v)}
                        onClick={() => rollCheck(saveNum, `Salvación de ${STAT_FULL_NAMES[stat.key]}`)}
                        title={isNaN(v) ? stat.label : `Tirar salvación de ${STAT_FULL_NAMES[stat.key]} (1d20${saveStr})`}
                        className="flex items-center gap-0.5 px-0.5 rounded hover:bg-[#1a3a6b]/15 transition-colors cursor-pointer disabled:cursor-default"
                      >
                        <div className={`w-2.5 h-2.5 rounded-sm border ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/50'}`} />
                        <span className={`text-[9px] font-mono font-bold w-6 text-left ${saveProf ? 'text-[#1a3a6b]' : 'text-[#8b6914]/60'}`}>
                          {saveStr}
                        </span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      {statSkills.map(skill => {
                        const skillProf    = creature.skillProfs?.[skill.key] || false;
                        const profMult     = skillProf === 'expert' || skillProf === 'expertise' || skillProf === 2 ? 2 : (skillProf ? 1 : 0);
                        const isClassSkill = classPool.includes(skill.key);
                        const skillModNum  = isNaN(v) ? NaN : (mod + profMult * pb - exhPen);
                        const skillMod     = isNaN(v) ? '—' : (skillModNum >= 0 ? `+${skillModNum}` : `${skillModNum}`);
                        return (
                          <button
                            key={skill.key}
                            type="button"
                            disabled={isNaN(v)}
                            onClick={() => rollCheck(skillModNum, skill.label)}
                            title={isNaN(v) ? skill.label : `Tirar ${skill.label} (1d20${skillMod})`}
                            className="flex items-center gap-1 min-w-0 hover:bg-[#d4a84b]/20 rounded px-1 py-0.5 transition-colors text-left cursor-pointer disabled:cursor-default"
                          >
                            <div className={`flex-shrink-0 w-2.5 h-2.5 rounded-sm border ${
                              profMult > 0 ? 'bg-[#1a5c2a] border-[#1a5c2a]'
                              : isClassSkill ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/50'
                              : 'bg-[#e8d4a8] border-[#8b6914]/40'
                            }`} />
                            <span className={`text-[9px] truncate leading-tight ${profMult > 0 ? 'font-bold text-[#1a5c2a]' : isClassSkill ? 'text-[#2c6b3a]' : 'text-[#6b4c2a]'}`}>
                              {skill.label}
                            </span>
                            {profMult === 2 && (
                              <span className="text-[7px] font-black text-[#1a5c2a] bg-[#1a5c2a]/15 rounded px-0.5 flex-shrink-0">×2</span>
                            )}
                            <span className={`text-[9px] font-mono font-bold ml-auto flex-shrink-0 ${profMult > 0 ? 'text-[#1a5c2a]' : 'text-[#8b6914]'}`}>{skillMod}</span>
                          </button>
                        );
                      })}
                      {statSkills.length === 0 && <span className="text-[8px] text-[#a08060] italic leading-tight">—</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Resistances / Immunities / Vulnerabilities */}
        {['resistances', 'immunities', 'vulnerabilities'].some(k => creature[k]?.length > 0) && (
          <div className="flex flex-wrap gap-2 mt-3">
            {[
              { key: 'resistances',     label: 'RES',  labelCls: 'text-[#1a3a6b]' },
              { key: 'immunities',      label: 'INM',  labelCls: 'text-[#8b6914]' },
              { key: 'vulnerabilities', label: 'VULN', labelCls: 'text-[#7a3c10]' },
            ].map(({ key, label, labelCls }) => {
              const vals = creature[key] || [];
              if (!vals.length) return null;
              return (
                <div key={key} className="flex items-center gap-1 flex-wrap">
                  <span className={`font-cinzel text-[8px] font-black uppercase tracking-wide ${labelCls}`}>{label}</span>
                  {vals.map(val => {
                    const dmg = DAMAGE_TYPE_STYLES[val] || { color: '#6b4c2a', icon: 'ph-circle' };
                    return (
                      <span key={val} style={{ color: dmg.color, borderColor: `${dmg.color}50`, backgroundColor: `${dmg.color}18` }}
                        className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded border">
                        <DamageTypeIcon type={val} size={10} />
                        {val}
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* HP section */}
        <div className="flex flex-col gap-1.5 mt-3">
          <div className="flex justify-between items-end">
            <span className="font-cinzel text-[8px] font-bold uppercase tracking-widest text-[#6b4c2a]">Puntos de Golpe</span>
            <span className="text-[9px] text-[#a08060] font-bold">/ {creature.maxHp}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`font-cinzel font-black leading-none select-none ${
              isDead ? 'text-4xl hp-val-dead' :
              hpPct <= 25 ? 'text-4xl hp-val-crit' :
              hpPct <= 50 ? 'text-4xl hp-val-bloodied' :
              'text-4xl hp-val-healthy'
            }`}>
              {creature.currentHp}
            </span>
            {isDead && <i className="ph-bold ph-skull text-[#6b1c1c] text-base opacity-60"></i>}
            {!isDead && hpPct <= 25 && <i className="ph-bold ph-heart-break text-[#9b1c1c] text-xs opacity-70"></i>}
          </div>
          <HpTrack currentHp={creature.currentHp} maxHp={creature.maxHp} />

          {canEdit && (
            <div className="flex items-stretch gap-1.5 mt-0.5">
              <input
                type="number" placeholder="0" min="0"
                value={hpInput}
                onChange={e => setHpInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') applyHp(true); }}
                className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/40 rounded text-center text-sm font-cinzel font-bold focus:border-[#8b6914] focus:outline-none transition-colors text-[#2c1a0e] py-1"
              />
              <button onClick={() => applyHp(false)} className="hp-btn-heal w-10 py-1" title="Curar">
                <i className="ph-bold ph-heart text-sm"></i>
              </button>
              <button onClick={() => applyHp(true)} className="hp-btn-dmg w-10 py-1" title="Dañar">
                <i className="ph-bold ph-sword text-sm"></i>
              </button>
              {lastHpUndo && (
                <button
                  type="button"
                  onClick={() => {
                    upd(lastHpUndo);
                    setLastHpUndo(null);
                  }}
                  title={`Deshacer último cambio (volver a ${lastHpUndo.currentHp} PG)`}
                  className="px-2 py-1 rounded border border-[#8b6914]/45 bg-[#e8d4a8] hover:bg-[#dec389] text-[#5c3317] text-[10px] font-bold flex items-center justify-center flex-shrink-0 transition-colors"
                >
                  <i className="ph-bold ph-arrow-u-up-left text-xs"></i>
                </button>
              )}
            </div>
          )}

          {(creature.tempHp || 0) > 0 && (
            <div className="flex items-center gap-1.5 mt-0.5">
              <i className="ph-bold ph-shield-plus text-[#1a3a6b] text-xs"></i>
              <span className="font-cinzel text-sm font-bold text-[#1a3a6b]">{creature.tempHp}</span>
              <span className="font-cinzel text-[8px] font-bold uppercase tracking-wider text-[#1a3a6b]">PG Temp</span>
            </div>
          )}

          {/* Death saves — shown when at 0 HP */}
          {isDead && creature.type === 'player' && (
            <div className="death-saves-panel mt-1">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="font-cinzel text-[8px] uppercase tracking-wider font-bold text-[#7a1c1c] flex items-center gap-1.5">
                  <i className="ph-bold ph-skull text-xs"></i>
                  Salvaciones contra Muerte
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      rollDice('1d20', `Salvación de Muerte (${creature.name})`, (tot, rolls) => {
                        const d20 = Array.isArray(rolls) && typeof rolls[0] === 'number' ? rolls[0] : (Number(tot) || 10);
                        const ds = creature.deathSaves || { successes: 0, failures: 0 };
                        if (d20 === 20) {
                          const curConds = Array.isArray(creature.conditions) ? creature.conditions : [];
                          upd({
                            currentHp: 1,
                            deathSaves: { successes: 0, failures: 0 },
                            conditions: curConds.filter(c => c !== 'Inconsciente'),
                          });
                        } else if (d20 === 1) {
                          upd({ deathSaves: { ...ds, failures: Math.min(3, (ds.failures || 0) + 2) } });
                        } else if (d20 >= 10) {
                          upd({ deathSaves: { ...ds, successes: Math.min(3, (ds.successes || 0) + 1) } });
                        } else {
                          upd({ deathSaves: { ...ds, failures: Math.min(3, (ds.failures || 0) + 1) } });
                        }
                      }, null, { force: true });
                    }}
                    className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-white text-[9.5px] font-bold inline-flex items-center gap-1 transition-colors"
                  >
                    <i className="ph-bold ph-dice-twenty text-xs"></i>
                    <span>Tirar (1d20)</span>
                  </button>
                )}
              </div>
              <div className="flex justify-between items-center gap-2">
                {[
                  { type: 'successes', label: 'Éxitos', cls: 'success-filled', icon: 'ph-check' },
                  { type: 'failures',  label: 'Fallos',  cls: 'failure-filled', icon: 'ph-x'     },
                ].map(({ type, label, cls, icon }) => {
                  const cur = creature.deathSaves?.[type] || 0;
                  return (
                  <div key={type} className="flex flex-col items-center gap-1">
                    <span className="font-cinzel text-[7.5px] font-bold uppercase tracking-wider text-[#6b4c2a]">{label}</span>
                    <div className="flex gap-1">
                      {[0, 1, 2].map(i => {
                        const filled = i < cur;
                        return (
                          <button
                            key={i}
                            onClick={() => {
                              if (!canEdit) return;
                              const nv = cur > i ? i : i + 1;
                              upd({ deathSaves: { ...creature.deathSaves, [type]: nv } });
                            }}
                            className={`death-save-dot ${filled ? cls : ''} ${!canEdit ? 'cursor-default' : ''}`}
                            title={canEdit ? `${label} ${i + 1}` : undefined}
                          >
                            {filled && <i className={`ph-bold ${icon} text-white`} style={{ fontSize: '8px' }}></i>}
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
        </div>
      </div>

    </div>
  );
}

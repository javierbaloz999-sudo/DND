import { useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { TYPE_STYLES, CONDITIONS, CONDITION_ICONS, CONDITION_DESCRIPTIONS, DAMAGE_TYPES, DAMAGE_TYPE_STYLES, SKILLS, CLASS_SKILL_POOL } from '../constants/index.js';
import { getTypeIcon } from '../utils/index.jsx';
import ExpandableDetails from './ExpandableDetails.jsx';
import { combatIcons } from '../icons/index.js';

function ConditionBadge({ cond, onRemove }) {
  const [tooltipPos, setTooltipPos] = useState(null);

  const handleEnter = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: rect.left, y: rect.top });
  }, []);

  const handleLeave = useCallback(() => setTooltipPos(null), []);

  return (
    <div onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      <button
        onClick={onRemove}
        className="group inline-flex items-center gap-1 text-xs font-semibold bg-[#4a1c6b]/10 hover:bg-[#7a1c1c]/15 text-[#4a1c6b] hover:text-[#7a1c1c] px-2 py-0.5 rounded border border-[#4a1c6b]/30 hover:border-[#7a1c1c]/40 transition-all"
      >
        <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-xs`}></i>
        <span className="group-hover:line-through">{cond}</span>
      </button>
      {tooltipPos && CONDITION_DESCRIPTIONS[cond] && createPortal(
        <div
          className="fixed z-[9999] w-72 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-2 shadow-xl pointer-events-none"
          style={{ left: tooltipPos.x, top: tooltipPos.y - 8, transform: 'translateY(-100%)' }}
        >
          <div className="font-bold mb-0.5 flex items-center gap-1">
            <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-xs`}></i>
            {cond}
          </div>
          <div className="leading-snug opacity-90">{CONDITION_DESCRIPTIONS[cond]}</div>
          <div className="absolute top-full left-4 border-4 border-transparent border-t-[#2c1a0e]"></div>
        </div>,
        document.body
      )}
    </div>
  );
}

const TYPE_CARD_CLS = {
  player:  'card-player',
  enemy:   'card-enemy',
  neutral: 'card-neutral',
  boss:    'card-boss',
};
const TYPE_ACTIVE_CLS = {
  player:  'card-active-player',
  enemy:   'card-active-enemy',
  neutral: 'card-active-neutral',
  boss:    'card-active-boss',
};

export default function CreatureCard({
  creature, isTurn, isNext, flashCls, cardRef,
  onUpdate, onRemove, onDuplicate,
  onApplyHpChange, onToggleCondition,
  onToggleResistance, onToggleImmunity, onToggleVulnerability,
  onToggleArmorProf, onToggleWeaponProf,
  onToggleDeathSave, onToggleBossStat,
  onUpdateStat, onUpdateWeapon, onAddWeapon, onRemoveWeapon,
  onAddSpell, onAddSpells, onRemoveSpell,
  onSetCharacterClass, onSetCreatureLevel, onUpdateClassResource, onUpdateClassResourceMax, onApplyRest,
  onToggleSavingThrowProf, onToggleSkillProf,
  onAddItem, onRemoveItem, onUpdateItem,
  onAddNote, onRemoveNote, onUpdateNote,
  viewMode, onToggleInCombat,
}) {
  const [hpInput,          setHpInput]          = useState('');
  const [pendingDelete,    setPendingDelete]    = useState(false);
  const [statsExpanded,    setStatsExpanded]    = useState(false);
  const [activeDetailTab,  setActiveDetailTab]  = useState(null);

  const DETAIL_TABS = [
    { id: 'combate', label: 'Combate', icon: 'ph-sword'       },
    { id: 'magia',   label: 'Magia',   icon: 'ph-magic-wand'  },
    { id: 'clase',   label: 'Clase',   icon: 'ph-shield-star' },
    { id: 'perfil',  label: 'Perfil',  icon: 'ph-user'        },
  ];

  const handleTabClick = (tabId) => {
    setStatsExpanded(false);
    setActiveDetailTab(prev => prev === tabId ? null : tabId);
  };

  const ts        = TYPE_STYLES[creature.type] || TYPE_STYLES.enemy;
  const hpPct     = creature.maxHp > 0 ? (creature.currentHp / creature.maxHp) * 100 : 0;
  const isDead    = creature.currentHp <= 0;
  const isBloodied = !isDead && hpPct <= 50;
  const hpGradCls = hpPct > 75 ? 'hp-high' : hpPct > 50 ? 'hp-mid' : hpPct > 25 ? 'hp-low' : 'hp-crit';

  const baseCard  = TYPE_CARD_CLS[creature.type]  || 'card-enemy';
  const activeCls = TYPE_ACTIVE_CLS[creature.type] || 'card-active-enemy';

  let cardCls = `relative rounded p-2 md:p-3 grid grid-cols-[4rem_1fr_13rem_3.5rem] md:grid-cols-[5rem_1fr_17rem_4rem] items-start gap-1.5 md:gap-2 transition-all duration-300 ${flashCls} `;
  if (isTurn)       cardCls += `${activeCls} border-2 ${ts.border} scale-[1.01] z-10 turn-glow`;
  else if (isNext)  cardCls += `${baseCard} border border-dashed border-[#8b6914]/50 border-l-4 ${ts.borderL}`;
  else              cardCls += `${baseCard} border-l-4 border-y border-r border-[#8b6914]/30 ${ts.borderL} hover:brightness-105`;
  if (isDead && creature.type !== 'player') cardCls += ' opacity-50 grayscale';

  const handleApply = (isDamage) => {
    onApplyHpChange(creature.id, isDamage, hpInput || '1');
    setHpInput('');
  };

  return (
    <div
      className={cardCls}
      style={isTurn ? { '--glow-color': ts.glow } : {}}
      ref={cardRef}
    >
      {/* Initiative */}
      <div className="flex flex-col items-center justify-center">
        {combatIcons['initiative'] ? (
          <img src={combatIcons['initiative']} alt="Ini" className="w-4 h-4 mb-0.5 opacity-60" style={{ filter: 'brightness(0.3) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
        ) : (
          <span className="text-[9px] font-bold text-[#6b4c2a] uppercase tracking-widest mb-0.5">Ini</span>
        )}
        <input
          type="number"
          value={creature.initiative === '' ? '' : creature.initiative}
          onChange={e => { const v = e.target.value; onUpdate(creature.id, { initiative: v === '' ? '' : parseInt(v, 10) }); }}
          className={`w-14 md:w-16 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-[#faf4e8] transition-colors rounded text-xl md:text-2xl font-black font-mono focus:outline-none focus:ring-1 ${ts.ring} ${isTurn ? ts.text : 'text-[#8b6914]'}`}
          title="Editar Iniciativa"
        />
        {isTurn  && <div className={`text-[9px] font-bold ${ts.text} uppercase tracking-widest mt-0.5`}>Turno</div>}
        {isNext  && <div className="text-[9px] font-bold text-[#6b4c2a] uppercase tracking-widest mt-0.5">Siguiente</div>}
        {viewMode === 'module' && (
          <button
            onClick={() => onToggleInCombat && onToggleInCombat(creature.id)}
            title={creature.inCombat ? 'Excluir del combate' : 'Incluir en el combate'}
            className={`mt-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full border transition-colors ${creature.inCombat ? 'bg-[#1a5c2a]/20 text-[#1a5c2a] border-[#1a5c2a]/40' : 'bg-[#e8d4a8]/60 text-[#8b6914]/60 border-[#8b6914]/20 hover:border-[#8b6914]/40'}`}
          >
            {creature.inCombat ? '✓ CaC' : '+ CaC'}
          </button>
        )}
      </div>

      {/* Name & conditions */}
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          {getTypeIcon(creature.type, creature.characterClass, creature.monsterType)}
          <h3 className={`font-cinzel font-bold text-sm md:text-base truncate ${isDead ? 'line-through text-[#a08060]' : 'text-[#2c1a0e]'}`}>
            {creature.name}
          </h3>
          <span className="flex items-center gap-1 text-xs font-bold bg-[#e8d4a8] text-[#2c1a0e] pl-2 pr-1 py-0.5 rounded-full border border-[#8b6914]/40" title="Clase de Armadura">
            <i className="ph-bold ph-shield text-sm"></i>
            <input
              type="number"
              value={creature.ac === '' ? '' : creature.ac}
              onChange={e => { const v = e.target.value; onUpdate(creature.id, { ac: v === '' ? '' : parseInt(v, 10) }); }}
              className="w-8 text-center bg-transparent hover:bg-[#e0ccaa] focus:bg-[#faf4e8] rounded text-[#2c1a0e] text-xs focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
            />
          </span>
          <span className="flex items-center gap-0.5 text-xs font-bold bg-[#e8d4a8] text-[#2c1a0e] pl-2 pr-1 py-0.5 rounded-full border border-[#8b6914]/40" title="Velocidad (pies)">
            <i className="ph-bold ph-person-simple-run text-sm"></i>
            <input
              type="number"
              value={creature.speed === undefined ? 30 : creature.speed}
              onChange={e => { const v = e.target.value; onUpdate(creature.id, { speed: v === '' ? 30 : parseInt(v, 10) }); }}
              className="w-8 text-center bg-transparent hover:bg-[#e0ccaa] focus:bg-[#faf4e8] rounded text-[#2c1a0e] text-xs focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
            />
            <span className="text-[9px] opacity-60">ft</span>
          </span>
          {/* Detail tabs */}
          <div className="flex items-center gap-0.5 ml-1">
            {DETAIL_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                title={tab.label}
                className={`flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                  activeDetailTab === tab.id
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/40 hover:bg-[#d4c090] hover:text-[#2c1a0e]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-[9px]`}></i>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>
          {isBloodied && (
            <span className="flex items-center gap-1 text-[10px] font-bold bg-[#7a1c1c]/10 text-[#7a1c1c] px-2 py-0.5 rounded-full border border-[#7a1c1c]/30">
              <i className="ph-bold ph-drop text-xs"></i> Malherido
            </span>
          )}
        </div>

        {/* Conditions */}
        <div className="flex flex-wrap gap-1">
          {creature.conditions.map(cond => (
            <ConditionBadge
              key={cond}
              cond={cond}
              onRemove={() => onToggleCondition(creature.id, cond)}
            />
          ))}
          <select
            className="bg-[#faf4e8] text-[#6b4c2a] text-[10px] uppercase font-bold rounded border border-[#8b6914]/30 px-1 py-0.5 appearance-none cursor-pointer hover:bg-[#e0ccaa] focus:outline-none"
            onChange={e => { if (e.target.value) onToggleCondition(creature.id, e.target.value); e.target.value = ''; }}
            value=""
          >
            <option value="">+ Estado</option>
            {CONDITIONS.filter(c => !creature.conditions.includes(c)).map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Stats block */}
        {(() => {
          const pb = creature.profBonus || 2;
          const classPool = CLASS_SKILL_POOL[creature.characterClass] || [];
          const STAT_DEFS = [
            { key: 'str', label: 'FUE' }, { key: 'dex', label: 'DES' }, { key: 'con', label: 'CON' },
            { key: 'int', label: 'INT' }, { key: 'wis', label: 'SAB' }, { key: 'cha', label: 'CAR' },
          ];
          const ProfBonusWidget = () => creature.type === 'player' ? (
            <span className="text-[10px] font-mono font-bold text-[#1a3a6b]">+{pb}</span>
          ) : (
            <input
              type="number" min="0" max="9"
              value={pb}
              onChange={e => onUpdate(creature.id, { profBonus: Math.max(0, parseInt(e.target.value) || 0) })}
              className="w-7 h-4 text-center font-bold bg-[#faf4e8]/70 border border-[#8b6914]/30 rounded text-[10px] focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors text-[#1a3a6b] font-mono"
            />
          );
          return (
            <div className="mt-1.5 bg-[#faf4e8]/80 rounded border border-[#8b6914]/30">
              {/* Header row: compact stats + toggle button */}
              <div className="flex items-center px-2 py-1 gap-1">
                <div className="flex justify-between flex-1 gap-0.5">
                  {STAT_DEFS.map(stat => {
                    const v      = parseInt(creature.stats?.[stat.key]);
                    const mod    = isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                    const modStr = isNaN(v) ? '—' : (mod >= 0 ? `+${mod}` : `${mod}`);
                    const saveProf = creature.savingThrowProfs?.[stat.key] || false;
                    const save   = isNaN(v) ? '—' : (s => s >= 0 ? `+${s}` : `${s}`)(saveProf ? mod + pb : mod);
                    return (
                      <div key={stat.key} className="flex flex-col items-center gap-0.5">
                        <span className="text-[8px] font-bold text-[#6b4c2a] uppercase leading-tight">{stat.label}</span>
                        <input
                          type="text" maxLength="2"
                          value={creature.stats?.[stat.key] || ''}
                          onChange={e => onUpdateStat(creature.id, stat.key, e.target.value)}
                          className="w-6 h-5 text-center font-bold bg-[#faf4e8]/70 border border-[#8b6914]/30 rounded text-[10px] focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors text-[#2c1a0e]"
                        />
                        <span className="text-[9px] text-[#6b4c2a] font-mono font-bold leading-tight">{modStr}</span>
                        <button
                          onClick={() => onToggleSavingThrowProf(creature.id, stat.key)}
                          title={saveProf ? 'Sal. competente' : 'Sin comp. salvación'}
                          className={`w-3 h-3 rounded-sm border transition-colors ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/50 hover:border-[#1a3a6b]'}`}
                        />
                        <span className={`text-[9px] font-mono font-bold leading-tight ${saveProf ? 'text-[#1a3a6b]' : 'text-[#8b6914]'}`}>{save}</span>
                      </div>
                    );
                  })}
                </div>
                {/* Proficiency bonus + expand toggle */}
                <div className="flex flex-col items-center gap-1 ml-1 pl-1.5 border-l border-[#8b6914]/30 flex-shrink-0">
                  <span className="text-[7px] font-bold text-[#6b4c2a] uppercase leading-tight text-center">Comp</span>
                  <ProfBonusWidget />
                  <button
                    onClick={() => setStatsExpanded(v => !v)}
                    title={statsExpanded ? 'Ocultar habilidades' : 'Mostrar habilidades'}
                    className={`w-5 h-5 flex items-center justify-center rounded border transition-colors mt-0.5 ${
                      statsExpanded
                        ? 'bg-[#1a5c2a]/15 border-[#1a5c2a]/60 text-[#1a5c2a]'
                        : 'bg-[#e8d4a8] border-[#8b6914]/40 text-[#6b4c2a] hover:border-[#8b6914] hover:bg-[#e0ccaa]'
                    }`}
                  >
                    <i className={`ph-bold ph-list-bullets text-[10px]`}></i>
                  </button>
                </div>
              </div>

              {/* Expanded: vertical stat rows with skills */}
              {statsExpanded && (
                <div className="border-t border-[#8b6914]/20 px-2 py-1.5">
                  {STAT_DEFS.map(stat => {
                    const v        = parseInt(creature.stats?.[stat.key]);
                    const mod      = isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                    const saveProf = creature.savingThrowProfs?.[stat.key] || false;
                    const statSkills = SKILLS.filter(s => s.ability === stat.key);
                    return (
                      <div key={stat.key} className="flex gap-2 py-0.5 border-b last:border-b-0 border-[#8b6914]/12">
                        {/* Stat label + save info */}
                        <div className="flex items-center gap-1 flex-shrink-0 w-[80px]">
                          <span className="text-[9px] font-bold text-[#6b4c2a] uppercase w-6 flex-shrink-0">{stat.label}</span>
                          <div className="flex items-center gap-0.5">
                            <button
                              onClick={() => onToggleSavingThrowProf(creature.id, stat.key)}
                              title={saveProf ? 'Sal. competente' : 'Sin comp. salvación'}
                              className={`w-2.5 h-2.5 rounded-sm border transition-colors ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/50 hover:border-[#1a3a6b]'}`}
                            />
                            <span className={`text-[9px] font-mono font-bold w-6 ${saveProf ? 'text-[#1a3a6b]' : 'text-[#8b6914]/60'}`}>
                              {isNaN(v) ? '—' : (s => s >= 0 ? `+${s}` : `${s}`)(saveProf ? mod + pb : mod)}
                            </span>
                          </div>
                        </div>
                        {/* Skills for this stat */}
                        <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                          {statSkills.map(skill => {
                            const skillProf    = creature.skillProfs?.[skill.key] || false;
                            const isClassSkill = classPool.includes(skill.key);
                            const skillMod     = isNaN(v) ? '—' : (s => s >= 0 ? `+${s}` : `${s}`)(skillProf ? mod + pb : mod);
                            return (
                              <div key={skill.key} className="flex items-center gap-1 min-w-0">
                                <button
                                  onClick={() => onToggleSkillProf(creature.id, skill.key)}
                                  title={skillProf ? 'Competente' : isClassSkill ? 'Disponible para clase' : 'Sin competencia'}
                                  className={`flex-shrink-0 w-2.5 h-2.5 rounded-sm border transition-colors ${
                                    skillProf
                                      ? 'bg-[#1a5c2a] border-[#1a5c2a]'
                                      : isClassSkill
                                        ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/50 hover:border-[#1a5c2a]'
                                        : 'bg-[#e8d4a8] border-[#8b6914]/40 hover:border-[#8b6914]'
                                  }`}
                                />
                                <span className={`text-[9px] truncate leading-tight ${skillProf ? 'font-bold text-[#1a5c2a]' : isClassSkill ? 'text-[#2c6b3a]' : 'text-[#6b4c2a]'}`}>
                                  {skill.label}
                                </span>
                                <span className={`text-[9px] font-mono font-bold ml-auto flex-shrink-0 ${skillProf ? 'text-[#1a5c2a]' : 'text-[#8b6914]'}`}>{skillMod}</span>
                              </div>
                            );
                          })}
                          {statSkills.length === 0 && (
                            <span className="text-[8px] text-[#a08060] italic leading-tight">—</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Boss legendary resources */}
        {creature.type === 'boss' && (
          <div className="flex flex-wrap gap-4 mt-2 bg-[#e8d4a8]/40 px-3 py-2 rounded border border-[#4a1c6b]/25">
            {[
              { statType: 'legRes', label: 'Res. Leg.', onCls: 'bg-[#7a1c1c] border-[#7a1c1c] shadow-[0_0_6px_rgba(122,28,28,0.4)]'     },
              { statType: 'legAct', label: 'Acc. Leg.', onCls: 'bg-[#4a1c6b] border-[#4a1c6b] shadow-[0_0_6px_rgba(74,28,107,0.4)]' },
            ].map(({ statType, label, onCls }) => {
              const arr = Array.isArray(creature[statType])
                ? creature[statType]
                : Array.from({ length: creature[statType]?.total || 3 }, (_, i) => i >= (creature[statType]?.used || 0));
              return (
                <div key={statType} className="flex items-center gap-2">
                  <span className="text-[10px] uppercase text-[#6b4c2a] font-bold tracking-wider">{label}</span>
                  <div className="flex gap-1.5">
                    {arr.map((on, i) => (
                      <button
                        key={i}
                        onClick={() => onToggleBossStat(creature.id, statType, i)}
                        className={`w-4 h-4 rounded-full border transition-colors ${on ? onCls : 'bg-[#e8d4a8] border-[#8b6914]/40'}`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* HP section */}
      <div className="flex flex-col gap-1.5">

        {/* ── HP counter row ── */}
        <div className="flex justify-between items-end">
          <span className="font-cinzel text-[8px] font-bold uppercase tracking-widest text-[#6b4c2a] leading-none mb-0.5">Puntos de Golpe</span>
          {/* Max HP editable */}
          <div className="flex items-baseline gap-0.5">
            <span className="text-[9px] text-[#a08060] font-bold">/ </span>
            <input
              type="number"
              value={creature.maxHp === '' ? '' : creature.maxHp}
              onChange={e => { const v = e.target.value; onUpdate(creature.id, { maxHp: v === '' ? '' : parseInt(v, 10) }); }}
              className="w-10 text-left bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-[#faf4e8] rounded text-[#6b4c2a] text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
              title="Editar Vida Máxima"
            />
          </div>
        </div>

        {/* Big HP number */}
        <div className="flex items-center gap-2">
          <span className={`font-cinzel font-black leading-none select-none
            ${isDead ? 'text-4xl hp-val-dead' : hpPct <= 25 ? 'text-4xl hp-val-crit' : hpPct <= 50 ? 'text-4xl hp-val-bloodied' : 'text-4xl hp-val-healthy'}
            ${hpPct <= 25 && !isDead ? 'hp-heartbeat' : ''}`}
          >
            {creature.currentHp}
          </span>
          {isDead && <i className="ph-bold ph-skull text-[#6b1c1c] text-base opacity-60"></i>}
          {!isDead && hpPct <= 25 && <i className="ph-bold ph-heart-break text-[#9b1c1c] text-xs opacity-70"></i>}
        </div>

        {/* HP bar */}
        <div className="hp-track">
          <div
            className={`hp-track-fill ${hpGradCls} ${isTurn ? 'hp-bar-active' : ''}`}
            style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
          />
        </div>

        {/* Damage / Heal controls */}
        <div className="flex items-stretch gap-1.5 mt-0.5">
          <input
            type="number" placeholder="0" min="0"
            value={hpInput}
            onChange={e => setHpInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleApply(true); }}
            className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/40 rounded text-center text-sm font-cinzel font-bold focus:border-[#8b6914] focus:outline-none transition-colors text-[#2c1a0e] py-1"
          />
          <button onClick={() => handleApply(false)} className="hp-btn-heal w-8 py-1" title="Curar">
            <i className="ph-bold ph-heart text-sm"></i>
          </button>
          <button onClick={() => handleApply(true)} className="hp-btn-dmg w-8 py-1" title="Dañar">
            <i className="ph-bold ph-sword text-sm"></i>
          </button>
        </div>

        {/* Temp HP badge */}
        <div className={`temp-hp-badge mt-0.5 ${(creature.tempHp || 0) > 0 ? 'has-temp' : ''}`}>
          <i className="ph-bold ph-shield-plus text-xs flex-shrink-0" style={{ color: (creature.tempHp || 0) > 0 ? '#1a3a6b' : '#8b6914' }}></i>
          <input
            type="number"
            value={creature.tempHp || 0}
            onChange={e => onUpdate(creature.id, { tempHp: Math.max(0, parseInt(e.target.value) || 0) })}
            className={`w-10 text-center text-xs font-cinzel font-bold bg-transparent focus:outline-none transition-all
              ${(creature.tempHp || 0) > 0 ? 'text-[#1a3a6b]' : 'text-[#8b6914]'}`}
            title="Puntos de Golpe Temporales"
          />
          <span className={`font-cinzel text-[8px] font-bold uppercase tracking-wider whitespace-nowrap
            ${(creature.tempHp || 0) > 0 ? 'text-[#1a3a6b]' : 'text-[#a08060]'}`}>
            PG Temp
          </span>
        </div>

        {/* Resistances / Immunities / Vulnerabilities */}
        {[
          { key: 'resistances',     label: 'RES',  toggle: onToggleResistance,    labelCls: 'text-[#1a3a6b]' },
          { key: 'immunities',      label: 'INM',  toggle: onToggleImmunity,      labelCls: 'text-[#8b6914]' },
          { key: 'vulnerabilities', label: 'VULN', toggle: onToggleVulnerability, labelCls: 'text-[#7a3c10]' },
        ].map(({ key, label, toggle, labelCls }) => {
          const vals = creature[key] || [];
          return (
            <div key={key} className="flex flex-wrap items-center gap-1">
              <span className={`font-cinzel text-[8px] font-black uppercase tracking-wide ${labelCls} w-8 flex-shrink-0`}>{label}</span>
              <select
                className="bg-[#faf4e8] text-[#6b4c2a] text-[9px] font-bold rounded border border-[#8b6914]/30 px-1 py-0.5 appearance-none cursor-pointer hover:bg-[#e0ccaa] focus:outline-none max-w-[3rem]"
                onChange={e => { if (e.target.value) toggle(creature.id, e.target.value); e.target.value = ''; }}
                value=""
              >
                <option value="">+</option>
                {DAMAGE_TYPES.filter(d => !vals.includes(d)).map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              {vals.map(val => {
                const dmg = DAMAGE_TYPE_STYLES[val] || { color: '#6b4c2a', icon: 'ph-circle' };
                return (
                  <button
                    key={val}
                    onClick={() => toggle(creature.id, val)}
                    style={{ color: dmg.color, borderColor: `${dmg.color}50`, backgroundColor: `${dmg.color}18` }}
                    className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded border hover:opacity-70 transition-opacity"
                    title="Clic para quitar"
                  >
                    <i className={`ph-bold ${dmg.icon} text-[9px]`}></i>
                    {val}
                  </button>
                );
              })}
            </div>
          );
        })}

        {/* Death saves */}
        {isDead && creature.type === 'player' && (
          <div className="death-saves-panel">
            <div className="font-cinzel text-[8px] uppercase tracking-wider font-bold text-[#7a1c1c] mb-2 flex items-center gap-1.5">
              <i className="ph-bold ph-skull text-xs"></i>
              Salvaciones contra Muerte
            </div>
            <div className="flex justify-between items-center gap-2">
              {[
                { type: 'successes', label: 'Éxitos',  cls: 'success-filled', icon: 'ph-check' },
                { type: 'failures',  label: 'Fallos',  cls: 'failure-filled', icon: 'ph-x'     },
              ].map(({ type, label, cls, icon }) => (
                <div key={type} className="flex flex-col items-center gap-1">
                  <span className="font-cinzel text-[7.5px] font-bold uppercase tracking-wider text-[#6b4c2a]">{label}</span>
                  <div className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <button
                        key={i}
                        onClick={() => onToggleDeathSave(creature.id, type, i)}
                        className={`death-save-dot ${i < creature.deathSaves[type] ? cls : ''}`}
                        title={`${label} ${i + 1}`}
                      >
                        {i < creature.deathSaves[type] && (
                          <i className={`ph-bold ${icon} text-white`} style={{ fontSize: '8px' }}></i>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Card actions */}
      <div className="group flex flex-col items-end justify-start gap-0.5">
        <button
          onClick={() => onDuplicate(creature.id)}
          className="text-[#6b4c2a] hover:text-[#1a5c2a] hover:bg-[#1a5c2a]/10 p-1 rounded transition-colors opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          title="Duplicar criatura"
        >
          <i className="ph-bold ph-copy text-sm"></i>
        </button>
      </div>

      {/* Delete — top-right X */}
      {pendingDelete ? (
        <div className="absolute top-1 right-1 flex gap-1 items-center z-20">
          <button
            onClick={() => setPendingDelete(false)}
            className="text-[9px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] px-1.5 py-0.5 rounded transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={() => { onRemove(creature.id); setPendingDelete(false); }}
            className="text-[9px] font-bold bg-[#7a1c1c]/20 hover:bg-[#7a1c1c]/40 text-[#7a1c1c] px-1.5 py-0.5 rounded transition-colors"
          >
            ¿Eliminar?
          </button>
        </div>
      ) : (
        <button
          onClick={() => setPendingDelete(true)}
          className="absolute top-1 right-1 text-[#7a1c1c]/60 hover:text-[#7a1c1c] bg-[#7a1c1c]/0 hover:bg-[#7a1c1c]/15 p-0.5 rounded transition-colors z-20 opacity-40 hover:opacity-100"
          title="Eliminar del combate"
        >
          <i className="ph-bold ph-x text-xs"></i>
        </button>
      )}


      {/* Expandable details */}
      {activeDetailTab !== null && (
        <ExpandableDetails
          creature={creature}
          activeTab={activeDetailTab}
          onUpdate={onUpdate}

          onUpdateWeapon={onUpdateWeapon}
          onAddWeapon={onAddWeapon}
          onRemoveWeapon={onRemoveWeapon}
          onToggleResistance={onToggleResistance}
          onToggleImmunity={onToggleImmunity}
          onToggleVulnerability={onToggleVulnerability}
          onToggleArmorProf={onToggleArmorProf}
          onToggleWeaponProf={onToggleWeaponProf}
          onAddSpell={onAddSpell}
          onAddSpells={onAddSpells}
          onRemoveSpell={onRemoveSpell}
          onSetCharacterClass={onSetCharacterClass}
          onSetCreatureLevel={onSetCreatureLevel}
          onUpdateClassResource={onUpdateClassResource}
          onUpdateClassResourceMax={onUpdateClassResourceMax}
          onApplyRest={onApplyRest}
          onAddItem={onAddItem}
          onRemoveItem={onRemoveItem}
          onUpdateItem={onUpdateItem}
          onAddNote={onAddNote}
          onRemoveNote={onRemoveNote}
          onUpdateNote={onUpdateNote}
        />
      )}
    </div>
  );
}

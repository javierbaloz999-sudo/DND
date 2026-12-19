import { useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  TYPE_STYLES,
  CONDITIONS,
  CONDITION_ICONS,
  CONDITION_DESCRIPTIONS,
  DAMAGE_TYPE_STYLES,
} from '../constants/index.js';
import { getTypeIcon } from '../utils/index.jsx';
import HealthOrb from './HealthOrb.jsx';
import PlayerGoldBadge from './PlayerGoldBadge.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { getSpecialFacetBadges, SpecialEmblem } from './CustomMechanicsPanel.jsx';
import { useFactions } from '../utils/factions.js';

export function ConditionIconBadge({ cond, concSpell = '', onRemove }) {
  const [tooltipPos, setTooltipPos] = useState(null);
  const isConcWithSpell = cond === 'Concentración' && Boolean(concSpell);

  const handleEnter = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clampedX = Math.min(Math.max(8, rect.left), window.innerWidth - 296);
    setTooltipPos({ x: clampedX, y: rect.top });
  }, []);

  const handleLeave = useCallback(() => setTooltipPos(null), []);

  return (
    <div onMouseEnter={handleEnter} onMouseLeave={handleLeave} className="inline-flex">
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onRemove(); }}
        aria-label={isConcWithSpell ? `Quitar concentración en ${concSpell}` : `Quitar condición ${cond}`}
        className={isConcWithSpell
          ? 'h-[22px] inline-flex items-center gap-1 px-1.5 rounded bg-[#4a1c6b]/18 hover:bg-[#7a1c1c]/20 text-[#4a1c6b] hover:text-[#7a1c1c] border border-[#4a1c6b]/45 hover:border-[#7a1c1c]/50 transition-colors max-w-[130px]'
          : 'w-[22px] h-[22px] flex items-center justify-center rounded bg-[#4a1c6b]/15 hover:bg-[#7a1c1c]/20 text-[#4a1c6b] hover:text-[#7a1c1c] border border-[#4a1c6b]/40 hover:border-[#7a1c1c]/50 transition-colors'
        }
      >
        <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-xs flex-shrink-0`}></i>
        {isConcWithSpell && (
          <span className="text-[10px] font-bold truncate leading-none">{concSpell}</span>
        )}
      </button>
      {tooltipPos && createPortal(
        <div
          className="fixed z-[9999] w-72 bg-[#2c1a0e] text-[#f2e0b6] text-[11px] rounded-lg px-2.5 py-2 shadow-xl pointer-events-none border border-[#8b6914]/50"
          style={{ left: tooltipPos.x, top: tooltipPos.y - 8, transform: 'translateY(-100%)' }}
        >
          <div className="font-bold mb-0.5 flex items-center gap-1.5 text-[#f2d08b]">
            <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-xs`}></i>
            {isConcWithSpell ? `Concentración: ${concSpell}` : cond}
          </div>
          {CONDITION_DESCRIPTIONS[cond] && (
            <div className="leading-snug opacity-90">{CONDITION_DESCRIPTIONS[cond]}</div>
          )}
          <div className="text-[9px] text-[#c9a96e] mt-1">Clic para quitar</div>
        </div>,
        document.body
      )}
    </div>
  );
}

const RIV_META = {
  res:  { label: 'Resistencia',    short: '½',  badgeBg: '#1a3a6b', borderCls: 'border-[#1a3a6b]/45 bg-[#1a3a6b]/10' },
  inm:  { label: 'Inmunidad',      short: '∅',  badgeBg: '#8b6914', borderCls: 'border-[#8b6914]/55 bg-[#8b6914]/15' },
  vuln: { label: 'Vulnerabilidad', short: '×2', badgeBg: '#9a2c12', borderCls: 'border-[#9a2c12]/45 bg-[#9a2c12]/12' },
};

export function RivIconBadge({ kind, damageType, onRemove }) {
  const [tooltipPos, setTooltipPos] = useState(null);
  const meta = RIV_META[kind] || RIV_META.res;
  const dmg = DAMAGE_TYPE_STYLES[damageType] || { color: '#6b4c2a', icon: 'ph-circle' };

  const handleEnter = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clampedX = Math.min(Math.max(8, rect.left), window.innerWidth - 220);
    setTooltipPos({ x: clampedX, y: rect.top });
  }, []);

  const handleLeave = useCallback(() => setTooltipPos(null), []);

  return (
    <div onMouseEnter={handleEnter} onMouseLeave={handleLeave} className="inline-flex">
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onRemove(); }}
        aria-label={`${meta.label} a ${damageType}`}
        className={`relative h-[22px] px-1 inline-flex items-center gap-0.5 rounded border hover:opacity-75 transition-opacity ${meta.borderCls}`}
      >
        <i className={`ph-bold ${dmg.icon} text-xs`} style={{ color: dmg.color }}></i>
        <span
          className="text-[8px] font-black leading-none"
          style={{ color: meta.badgeBg }}
        >
          {meta.short}
        </span>
      </button>
      {tooltipPos && createPortal(
        <div
          className="fixed z-[9999] bg-[#2c1a0e] text-[#f2e0b6] text-[11px] rounded-lg px-2.5 py-1.5 shadow-xl pointer-events-none border border-[#8b6914]/50 whitespace-nowrap"
          style={{ left: tooltipPos.x, top: tooltipPos.y - 8, transform: 'translateY(-100%)' }}
        >
          <div className="font-bold flex items-center gap-1.5">
            <i className={`ph-bold ${dmg.icon} text-xs`} style={{ color: dmg.color }}></i>
            <span>{meta.label} a {damageType}</span>
          </div>
          <div className="text-[9px] text-[#c9a96e] mt-0.5">Clic para quitar</div>
        </div>,
        document.body
      )}
    </div>
  );
}

export function AddConditionButton({ existingConditions, onAdd, label = 'Añadir condición' }) {
  const available = CONDITIONS.filter(c => !(existingConditions || []).includes(c));
  if (available.length === 0) return null;

  return (
    <div
      className="relative w-[22px] h-[22px] inline-flex items-center justify-center rounded border border-dashed border-[#8b6914]/45 bg-[#faf4e8]/80 hover:bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors flex-shrink-0"
      title={label}
      onClick={e => e.stopPropagation()}
    >
      <i className="ph-bold ph-plus text-[10px] pointer-events-none"></i>
      <select
        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
        onChange={e => { if (e.target.value) onAdd(e.target.value); e.target.value = ''; }}
        value=""
        aria-label={label}
      >
        <option value="">+ Estado</option>
        {available.map(c => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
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
  creature,
  isTurn,
  isNext,
  isSelected,
  flashCls,
  cardRef,
  viewMode,
  onSelect,
  onToggleInCombat,
  onUpdate,
  onRemove,
  onDuplicate,
  onApplyHpChange,
  onToggleCondition,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleDeathSave,
  onToggleBossStat,
  partyTreasury,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const [hpInput,       setHpInput]       = useState('');
  const [pendingDelete, setPendingDelete] = useState(false);
  const [editingName,   setEditingName]   = useState(false);
  const [nameDraft,     setNameDraft]     = useState(creature.name);
  const { getFactionById } = useFactions();
  const faction = getFactionById(creature.factionId);

  const startEditName = (e) => {
    e.stopPropagation();
    setNameDraft(creature.name);
    setEditingName(true);
  };

  const commitEditName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== creature.name) {
      onUpdate(creature.id, { name: trimmed });
    }
    setEditingName(false);
  };

  const ts         = TYPE_STYLES[creature.type] || TYPE_STYLES.enemy;
  const isPrepMode = viewMode === 'module';
  const hpPct      = creature.maxHp > 0 ? (creature.currentHp / creature.maxHp) * 100 : 0;
  const isDead     = creature.currentHp <= 0;
  const isHurt     = creature.maxHp > 0 && creature.currentHp < creature.maxHp;
  const isBloodied = !isDead && hpPct <= 50;

  const baseCard  = TYPE_CARD_CLS[creature.type]  || 'card-enemy';
  const activeCls = TYPE_ACTIVE_CLS[creature.type] || 'card-active-enemy';

  let cardCls = `relative rounded-lg overflow-hidden cursor-pointer transition-all duration-150 ${flashCls} `;
  if (!isPrepMode && isTurn)      cardCls += `${activeCls} border-2 ${ts.border} z-10 turn-glow`;
  else if (!isPrepMode && isNext) cardCls += `${baseCard} border border-dashed border-[#8b6914]/55 border-l-4 ${ts.borderL}`;
  else                            cardCls += `${baseCard} border-l-4 border-y border-r border-[#8b6914]/30 ${ts.borderL} hover:brightness-[1.03]`;
  if (isSelected)                 cardCls += ' ring-2 ring-[#8b6914] shadow-md';
  if (!isPrepMode && isDead && creature.type !== 'player') cardCls += ' opacity-55 grayscale';

  const handleApply = (isDamage, half = false) => {
    const val = hpInput || '1';
    const parsed = parseInt(val, 10);
    if (Number.isNaN(parsed) || parsed <= 0) { setHpInput(''); return; }
    const finalAmt = half ? Math.floor(parsed / 2) : parsed;
    if (finalAmt > 0) onApplyHpChange(creature.id, isDamage, finalAmt);
    setHpInput('');
  };

  const rivItems = [
    ...(creature.resistances     || []).map(v => ({ key: `r-${v}`, kind: 'res',  val: v, toggle: onToggleResistance })),
    ...(creature.immunities      || []).map(v => ({ key: `i-${v}`, kind: 'inm',  val: v, toggle: onToggleImmunity })),
    ...(creature.vulnerabilities || []).map(v => ({ key: `v-${v}`, kind: 'vuln', val: v, toggle: onToggleVulnerability })),
  ];
  const specialBadges = getSpecialFacetBadges(creature);

  return (
    <div
      className={cardCls}
      style={isTurn ? { '--glow-color': ts.glow } : {}}
      ref={cardRef}
      onClick={e => {
        if (isPrepMode && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
        onSelect(creature.id);
      }}
    >
      {/* ── Main single-row content ── */}
      <div className="px-2 pt-1.5 pb-1.5 flex items-center gap-2 group/card">
        {/* Col 1: Initiative (combat mode only; participant selection happens in Start Combat dialog) */}
        {!isPrepMode && (
          <div
            className="w-10 flex flex-col items-center justify-center flex-shrink-0 leading-none"
            onClick={e => e.stopPropagation()}
          >
            <input
              type="number"
              value={creature.initiative === '' ? '' : creature.initiative}
              onChange={e => {
                const v = e.target.value;
                if (v === '') { onUpdate(creature.id, { initiative: '' }); return; }
                const parsed = parseInt(v, 10);
                if (!Number.isNaN(parsed)) onUpdate(creature.id, { initiative: parsed });
              }}
              className={`w-10 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-[#faf4e8] transition-colors rounded text-lg font-black font-mono leading-none py-0.5 focus:outline-none focus:ring-1 ${ts.ring} ${isTurn ? ts.text : 'text-[#8b6914]'}`}
              title="Editar Iniciativa"
            />
            {isTurn && <span className={`text-[8px] font-black ${ts.text} uppercase tracking-wider mt-0.5`}>Turno</span>}
            {isNext && <span className="text-[8px] font-bold text-[#6b4c2a] uppercase tracking-wider mt-0.5">Sig.</span>}
          </div>
        )}

        {/* Col 2: Single-row Identity + AC + Gold + CR + Condition/RIV icon badges */}
        {isPrepMode ? (
          <div className="flex-1 min-w-0 flex items-center gap-1.5">
            <span
              className="text-[#8b6914]/40 group-hover/card:text-[#8b6914] transition-colors cursor-grab active:cursor-grabbing flex-shrink-0 -ml-1 select-none"
              title="Arrastra para reordenar"
              aria-hidden="true"
            >
              <i className="ph-bold ph-dots-six-vertical text-xs"></i>
            </span>
            <div className="flex items-center gap-1 flex-shrink-0">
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
                <span className="flex-shrink-0 scale-90">
                  {getTypeIcon(creature.type, creature.characterClass, creature.monsterType)}
                </span>
              )}
              {specialBadges.map(badge => (
                <button
                  key={badge.id}
                  type="button"
                  onClick={e => { e.stopPropagation(); onSelect(creature.id, 'especial'); }}
                  title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label} — clic para abrir Especial`}
                  className="flex-shrink-0 self-end hover:scale-110 transition-transform focus:outline-none rounded-full"
                >
                  <SpecialEmblem badge={badge} size="xs" />
                </button>
              ))}
            </div>

            {editingName ? (
              <input
                type="text"
                autoFocus
                value={nameDraft}
                onClick={e => e.stopPropagation()}
                onChange={e => setNameDraft(e.target.value)}
                onBlur={commitEditName}
                onKeyDown={e => {
                  e.stopPropagation();
                  if (e.key === 'Enter') commitEditName();
                  if (e.key === 'Escape') setEditingName(false);
                }}
                aria-label="Renombrar criatura"
                className="font-cinzel font-bold text-sm leading-snug text-[#2c1a0e] bg-white border border-[#8b6914] rounded px-1.5 py-0.5 min-w-[3.5rem] flex-1 focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
              />
            ) : (
              <div className="flex items-center gap-1 min-w-0 flex-1">
                <h3 className="font-cinzel font-bold text-sm leading-snug text-[#2c1a0e] truncate">
                  {creature.name}
                </h3>
                {faction && (
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold flex-shrink-0 max-w-[110px] truncate"
                    style={{
                      backgroundColor: `${faction.color}22`,
                      color: '#2c1a0e',
                      border: `1px solid ${faction.color}88`,
                    }}
                    title={`Facción: ${faction.name}`}
                  >
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: faction.color }} />
                    <span className="truncate">{faction.name}</span>
                  </span>
                )}
                {creature.themeSong?.url && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      window.dispatchEvent(new CustomEvent('dnd-play-spotify-theme', {
                        detail: {
                          themeSong: creature.themeSong,
                          creatureName: creature.name,
                          isBoss: creature.type === 'boss',
                        },
                      }));
                    }}
                    title={`Reproducir tema de ${creature.name}${creature.themeSong.name ? `: ${creature.themeSong.name}` : ''}`}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1db954]/20 hover:bg-[#1db954] text-[#15803d] hover:text-[#0b1f12] border border-[#1db954]/50 transition-colors flex-shrink-0"
                  >
                    <i className="ph-bold ph-music-notes text-[11px]"></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={startEditName}
                  title="Renombrar"
                  aria-label={`Renombrar a ${creature.name}`}
                  className="p-0.5 rounded text-[#8a6d50] hover:text-[#2c1a0e] hover:bg-[#e8d4a8] opacity-35 group-hover/card:opacity-100 focus:opacity-100 transition-opacity flex-shrink-0"
                >
                  <i className="ph-bold ph-pencil-simple text-xs"></i>
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-shrink-0">
              {(creature.conditions || []).map(cond => (
                <ConditionIconBadge
                  key={cond}
                  cond={cond}
                  concSpell={creature.concentrationSpell || ''}
                  onRemove={() => onToggleCondition(creature.id, cond)}
                />
              ))}

              {rivItems.map(({ key, kind, val, toggle }) => (
                <RivIconBadge
                  key={key}
                  kind={kind}
                  damageType={val}
                  onRemove={() => toggle(creature.id, val)}
                />
              ))}

              {creature.cr && creature.type !== 'player' && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0 rounded bg-[#faf4e8]/85 text-[#8b6914] border border-[#8b6914]/30 leading-5">
                  CR {creature.cr}
                </span>
              )}

              <span
                className="inline-flex items-center gap-0.5 text-[11px] font-bold bg-[#e8d4a8] text-[#2c1a0e] pl-1.5 pr-1 py-0 rounded-full border border-[#8b6914]/40 flex-shrink-0 leading-5"
                title="Clase de Armadura"
                onClick={e => e.stopPropagation()}
              >
                <i className="ph-bold ph-shield text-[11px] text-[#5c3317]"></i>
                <input
                  type="number"
                  value={creature.ac === '' ? '' : creature.ac}
                  onChange={e => {
                    const v = e.target.value;
                    if (v === '') { onUpdate(creature.id, { ac: '' }); return; }
                    const parsed = parseInt(v, 10);
                    if (!Number.isNaN(parsed)) onUpdate(creature.id, { ac: Math.max(0, parsed) });
                  }}
                  className="w-6 text-center bg-transparent hover:bg-[#e0ccaa] focus:bg-[#faf4e8] rounded text-[#2c1a0e] text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
                />
              </span>

              {creature.type === 'player' ? (
                <PlayerGoldBadge
                  creature={creature}
                  partyTreasury={partyTreasury}
                  onUpdate={onUpdate}
                  onTransferPartyToPlayer={onTransferPartyToPlayer}
                  onTransferPlayerToParty={onTransferPlayerToParty}
                />
              ) : (
                <span className="w-[24px] flex-shrink-0" aria-hidden="true" />
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1 flex-shrink-0">
              {creature.token ? (
                <TokenAvatar
                  token={creature.token}
                  tokenFrame={creature.tokenFrame || 'auto'}
                  tokenMode={creature.tokenMode || 'circle'}
                  creatureType={creature.type}
                  name={creature.name}
                  size="sm"
                  isTurn={isTurn}
                  isDead={isDead}
                />
              ) : (
                <span className="flex-shrink-0 scale-90">
                  {getTypeIcon(creature.type, creature.characterClass, creature.monsterType)}
                </span>
              )}
              {specialBadges.map(badge => (
                <button
                  key={badge.id}
                  type="button"
                  onClick={e => { e.stopPropagation(); onSelect(creature.id, 'especial'); }}
                  title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label} — clic para abrir Especial`}
                  className="flex-shrink-0 self-end hover:scale-110 transition-transform focus:outline-none rounded-full"
                >
                  <SpecialEmblem badge={badge} size="xs" />
                </button>
              ))}
            </div>

            <h3 className={`font-cinzel font-bold text-sm leading-snug break-words ${isDead ? 'line-through text-[#8a6d50]' : 'text-[#2c1a0e]'}`}>
              {creature.name}
            </h3>

            {creature.themeSong?.url && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  window.dispatchEvent(new CustomEvent('dnd-play-spotify-theme', {
                    detail: {
                      themeSong: creature.themeSong,
                      creatureName: creature.name,
                      isBoss: creature.type === 'boss',
                    },
                  }));
                }}
                title={`Reproducir tema de ${creature.name}${creature.themeSong.name ? `: ${creature.themeSong.name}` : ''}`}
                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1db954]/20 hover:bg-[#1db954] text-[#15803d] hover:text-[#0b1f12] border border-[#1db954]/50 transition-colors flex-shrink-0"
              >
                <i className="ph-bold ph-music-notes text-[11px]"></i>
              </button>
            )}

            {/* Compact AC pill */}
            <span
              className="inline-flex items-center gap-0.5 text-[11px] font-bold bg-[#e8d4a8] text-[#2c1a0e] pl-1.5 pr-1 py-0 rounded-full border border-[#8b6914]/40 flex-shrink-0 leading-5"
              title="Clase de Armadura"
              onClick={e => e.stopPropagation()}
            >
              <i className="ph-bold ph-shield text-[11px] text-[#5c3317]"></i>
              <input
                type="number"
                value={creature.ac === '' ? '' : creature.ac}
                onChange={e => {
                  const v = e.target.value;
                  if (v === '') { onUpdate(creature.id, { ac: '' }); return; }
                  const parsed = parseInt(v, 10);
                  if (!Number.isNaN(parsed)) onUpdate(creature.id, { ac: Math.max(0, parsed) });
                }}
                className="w-6 text-center bg-transparent hover:bg-[#e0ccaa] focus:bg-[#faf4e8] rounded text-[#2c1a0e] text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
              />
            </span>

            {/* Player Gold Purse badge (hover = balance, click = quick add/remove/transfer) */}
            {creature.type === 'player' && (
              <PlayerGoldBadge
                creature={creature}
                partyTreasury={partyTreasury}
                onUpdate={onUpdate}
                onTransferPartyToPlayer={onTransferPartyToPlayer}
                onTransferPlayerToParty={onTransferPlayerToParty}
              />
            )}

            {isBloodied && (
              <span className="inline-flex items-center text-[#7a1c1c] flex-shrink-0" title="Malherido (≤50% PG)">
                <i className="ph-fill ph-drop text-xs"></i>
              </span>
            )}

            {/* Condition & Defense micro-icons */}
            <div className="flex items-center gap-1 flex-wrap">
              {(creature.conditions || []).map(cond => (
                <ConditionIconBadge
                  key={cond}
                  cond={cond}
                  concSpell={creature.concentrationSpell || ''}
                  onRemove={() => onToggleCondition(creature.id, cond)}
                />
              ))}

              {rivItems.map(({ key, kind, val, toggle }) => (
                <RivIconBadge
                  key={key}
                  kind={kind}
                  damageType={val}
                  onRemove={() => toggle(creature.id, val)}
                />
              ))}

              <AddConditionButton
                existingConditions={creature.conditions}
                onAdd={cond => onToggleCondition(creature.id, cond)}
              />
            </div>

            {/* Boss legendary dots (combat mode) */}
            {creature.type === 'boss' && (
              <div
                className="inline-flex items-center gap-2 bg-[#e8d4a8]/60 px-1.5 py-0.5 rounded border border-[#4a1c6b]/25"
                onClick={e => e.stopPropagation()}
              >
                {[
                  { statType: 'legRes', label: 'RL', title: 'Resistencia Legendaria', onCls: 'bg-[#7a1c1c] border-[#7a1c1c]' },
                  { statType: 'legAct', label: 'AL', title: 'Acción Legendaria',      onCls: 'bg-[#4a1c6b] border-[#4a1c6b]' },
                ].map(({ statType, label, title, onCls }) => {
                  const arr = Array.isArray(creature[statType])
                    ? creature[statType]
                    : Array.from({ length: creature[statType]?.total || 3 }, (_, i) => i >= (creature[statType]?.used || 0));
                  return (
                    <div key={statType} className="flex items-center gap-1" title={title}>
                      <span className="text-[8px] uppercase text-[#5c3317] font-black">{label}</span>
                      <div className="flex gap-0.5">
                        {arr.map((on, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => onToggleBossStat(creature.id, statType, i)}
                            title={`${title} ${i + 1}`}
                            aria-label={`${title} ${i + 1}`}
                            className={`w-3 h-3 rounded-full border transition-colors ${on ? onCls : 'bg-[#e8d4a8] border-[#8b6914]/40'}`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Col 3: Prep summary (Max HP + Heal Full) OR Combat HP + Damage/Heal */}
        <div
          className="flex items-center gap-1.5 flex-shrink-0"
          onClick={e => e.stopPropagation()}
        >
          {isPrepMode ? (
            <div className="flex items-center justify-end flex-shrink-0">
              <div
                className={`flex items-center gap-1 bg-[#faf4e8]/85 border rounded-full px-2 py-0.5 transition-colors ${
                  isHurt ? 'border-[#c2410c]/45' : 'border-[#8b6914]/30'
                }`}
                title="Puntos de Golpe Máximos"
              >
                {isHurt ? (
                  <button
                    type="button"
                    onClick={() => onUpdate(creature.id, {
                      currentHp: creature.maxHp,
                      tempHp: 0,
                      deathSaves: { successes: 0, failures: 0 },
                      conditions: (creature.conditions || []).filter(c => c !== 'Inconsciente'),
                    })}
                    title="Clic para curar al máximo"
                    aria-label={`Curar al máximo a ${creature.name}`}
                    className="w-4 h-4 -ml-0.5 flex items-center justify-center rounded-full bg-[#1a5c2a]/15 hover:bg-[#1a5c2a] text-[#1a5c2a] hover:text-[#f2e0b6] transition-colors flex-shrink-0"
                  >
                    <i className="ph-fill ph-heart text-[11px]"></i>
                  </button>
                ) : (
                  <i className="ph-bold ph-heart text-xs text-[#1a5c2a] flex-shrink-0"></i>
                )}
                {isHurt && (
                  <span className="font-cinzel font-black text-xs text-[#c2410c] whitespace-nowrap">
                    {creature.currentHp} /
                  </span>
                )}
                <input
                  type="number"
                  min="0"
                  value={creature.maxHp === '' ? '' : creature.maxHp}
                  onChange={e => {
                    const v = e.target.value;
                    if (v === '') { onUpdate(creature.id, { maxHp: '' }); return; }
                    const parsed = parseInt(v, 10);
                    if (!Number.isNaN(parsed)) {
                      const nextMax = Math.max(0, parsed);
                      const wasFull = creature.currentHp === creature.maxHp;
                      const nextCur = wasFull ? nextMax : Math.min(creature.currentHp, nextMax);
                      onUpdate(creature.id, { maxHp: nextMax, currentHp: nextCur });
                    }
                  }}
                  className="w-8 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-white rounded text-[#2c1a0e] text-xs font-cinzel font-black focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
                  title="Editar PV Máximos"
                />
                <span className="text-[9px] font-bold text-[#6b4c2a]">PV</span>
              </div>
            </div>
          ) : (
            <>
              {/* Diablo-style Health Orb + Max HP */}
              <div className="flex items-center gap-1 flex-shrink-0">
                <HealthOrb
                  currentHp={creature.currentHp}
                  maxHp={creature.maxHp}
                  tempHp={creature.tempHp}
                  size="md"
                  isTurn={isTurn}
                />
                <div className="flex flex-col items-start leading-none">
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-[9px] text-[#8a6d50] font-bold">/</span>
                    <input
                      type="number"
                      value={creature.maxHp === '' ? '' : creature.maxHp}
                      onChange={e => {
                        const v = e.target.value;
                        if (v === '') { onUpdate(creature.id, { maxHp: '' }); return; }
                        const parsed = parseInt(v, 10);
                        if (!Number.isNaN(parsed)) {
                          const nextMax = Math.max(0, parsed);
                          onUpdate(creature.id, { maxHp: nextMax, currentHp: Math.min(creature.currentHp, nextMax) });
                        }
                      }}
                      className="w-8 text-left bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-[#faf4e8] rounded text-[#5c3317] text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
                      title="Editar Vida Máxima"
                    />
                  </div>
                  {(creature.tempHp || 0) > 0 && (
                    <span className="text-[9px] font-bold text-[#1a3a6b] leading-tight" title="PG Temporales">
                      +{creature.tempHp} tmp
                    </span>
                  )}
                </div>
              </div>

              {/* Damage / Half-Damage / Heal controls */}
              <div className="flex items-center gap-0.5">
                <input
                  type="number"
                  placeholder="0"
                  min="0"
                  value={hpInput}
                  onChange={e => setHpInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleApply(true, e.shiftKey);
                  }}
                  title="Cantidad (Enter = daño, Shift+Enter = ½ daño)"
                  className="w-10 bg-[#faf4e8] border border-[#8b6914]/40 rounded text-center text-xs font-cinzel font-bold focus:border-[#8b6914] focus:outline-none text-[#2c1a0e] py-0.5"
                />
                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="hp-btn-heal w-6 h-6"
                  title="Curar"
                  aria-label={`Curar a ${creature.name}`}
                >
                  <i className="ph-bold ph-heart text-xs"></i>
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(true)}
                  className="hp-btn-dmg w-6 h-6"
                  title="Dañar (Enter)"
                  aria-label={`Dañar a ${creature.name}`}
                >
                  <i className="ph-bold ph-sword text-xs"></i>
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(true, true)}
                  className="w-6 h-6 flex items-center justify-center rounded bg-[#9a2c12]/12 hover:bg-[#9a2c12]/25 text-[#9a2c12] border border-[#9a2c12]/35 text-[10px] font-black transition-colors"
                  title="Mitad de daño — resistencia o salvación superada (Shift+Enter)"
                  aria-label={`Aplicar mitad de daño a ${creature.name}`}
                >
                  ½
                </button>
              </div>
            </>
          )}

          {/* Duplicate & Delete */}
          {pendingDelete ? (
            <div className="flex items-center gap-0.5 pl-0.5">
              <button
                type="button"
                onClick={() => setPendingDelete(false)}
                className="text-[9px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] px-1"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => { onRemove(creature.id); setPendingDelete(false); }}
                className="text-[9px] font-bold bg-[#7a1c1c] text-[#f2e0b6] px-1.5 py-0.5 rounded"
              >
                Borrar
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5 pl-0.5">
              <button
                type="button"
                onClick={() => onDuplicate(creature.id)}
                className="text-[#6b4c2a]/60 hover:text-[#1a5c2a] p-0.5 rounded transition-colors"
                title="Duplicar criatura"
                aria-label={`Duplicar a ${creature.name}`}
              >
                <i className="ph-bold ph-copy text-xs"></i>
              </button>
              <button
                type="button"
                onClick={() => setPendingDelete(true)}
                className="text-[#7a1c1c]/55 hover:text-[#7a1c1c] p-0.5 rounded transition-colors"
                title="Eliminar"
                aria-label={`Eliminar a ${creature.name}`}
              >
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Death saves bar (players at 0 HP in combat) ── */}
      {!isPrepMode && isDead && creature.type === 'player' && (
        <div className="px-2 pb-1.5" onClick={e => e.stopPropagation()}>
          <div className="death-saves-panel flex items-center justify-between gap-3 py-1 px-2">
            <span className="font-cinzel text-[9px] uppercase tracking-wider font-bold text-[#7a1c1c] flex items-center gap-1">
              <i className="ph-bold ph-skull text-xs"></i>
              Salvaciones contra Muerte
            </span>
            <div className="flex items-center gap-3">
              {[
                { type: 'successes', label: 'Éxitos', cls: 'success-filled', icon: 'ph-check' },
                { type: 'failures',  label: 'Fallos', cls: 'failure-filled', icon: 'ph-x'     },
              ].map(({ type, label, cls, icon }) => (
                <div key={type} className="flex items-center gap-1">
                  <span className="font-cinzel text-[8px] font-bold uppercase text-[#5c3317]">{label}</span>
                  <div className="flex gap-1">
                    {[0, 1, 2].map(i => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onToggleDeathSave(creature.id, type, i)}
                        className={`death-save-dot ${i < (creature.deathSaves?.[type] || 0) ? cls : ''}`}
                        title={`${label} ${i + 1}`}
                      >
                        {i < (creature.deathSaves?.[type] || 0) && (
                          <i className={`ph-bold ${icon} text-white`} style={{ fontSize: '8px' }}></i>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

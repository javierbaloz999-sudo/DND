import { useState } from 'react';
import { TYPE_STYLES } from '../constants/index.js';
import { getTypeIcon } from '../utils/index.jsx';
import { ConditionIconBadge, RivIconBadge, AddConditionButton } from './CreatureCard.jsx';
import HealthOrb from './HealthOrb.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import PlayerGoldBadge from './PlayerGoldBadge.jsx';
import { getSpecialFacetBadges, SpecialEmblem } from './CustomMechanicsPanel.jsx';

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

function GroupMemberRow({
  creature,
  isSelected,
  isPrepMode,
  isMixed,
  flashCls,
  onSelect,
  onUpdate,
  onApplyHpChange,
  onToggleCondition,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleDeathSave,
  onRemove,
  onUnlinkMember,
  partyTreasury,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const [hpInput, setHpInput] = useState('');
  const [editingMemberName, setEditingMemberName] = useState(false);
  const [memberNameDraft, setMemberNameDraft] = useState(creature.name);
  const [pendingDelete, setPendingDelete] = useState(false);
  const isDead = creature.currentHp <= 0;
  const isHurt = creature.maxHp > 0 && creature.currentHp < creature.maxHp;

  const commitMemberName = () => {
    const trimmed = memberNameDraft.trim();
    if (trimmed && trimmed !== creature.name) onUpdate(creature.id, { name: trimmed });
    setEditingMemberName(false);
  };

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
  const specialBadges = isMixed ? getSpecialFacetBadges(creature) : [];

  return (
    <div
      onClick={e => {
        if (isPrepMode && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
        onSelect(creature.id);
      }}
      className={`px-2 pt-1 pb-1 border-t border-[#8b6914]/20 cursor-pointer transition-colors ${flashCls} ${
        isSelected ? 'bg-[#8b6914]/15' : 'hover:bg-[#faf4e8]/65'
      } ${isDead ? 'opacity-50' : ''}`}
    >
      {/* Single compact member line */}
      <div className="flex items-center gap-2 group/member">
        {isMixed && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {creature.token ? (
              <TokenAvatar
                token={creature.token}
                tokenFrame={creature.tokenFrame || 'gold'}
                tokenMode={creature.tokenMode || 'circle'}
                creatureType={creature.type}
                name={creature.name}
                size="xs"
                isDead={!isPrepMode && isDead}
              />
            ) : (
              <span className="flex-shrink-0 scale-75">
                {getTypeIcon(creature.type, creature.characterClass, creature.monsterType)}
              </span>
            )}
            {specialBadges.map(badge => (
              <button
                key={badge.id}
                type="button"
                onClick={e => { e.stopPropagation(); onSelect(creature.id, 'especial'); }}
                title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label}`}
                className="flex-shrink-0 self-end hover:scale-110 transition-transform focus:outline-none rounded-full"
              >
                <SpecialEmblem badge={badge} size="xs" />
              </button>
            ))}
          </div>
        )}
        {isPrepMode && editingMemberName ? (
          <input
            type="text"
            autoFocus
            value={memberNameDraft}
            onClick={e => e.stopPropagation()}
            onChange={e => setMemberNameDraft(e.target.value)}
            onBlur={commitMemberName}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Enter') commitMemberName();
              if (e.key === 'Escape') setEditingMemberName(false);
            }}
            aria-label="Renombrar miembro"
            className="text-xs font-bold leading-snug text-[#2c1a0e] bg-white border border-[#8b6914] rounded px-1 py-0.5 min-w-[6rem] max-w-[14rem] focus:outline-none"
          />
        ) : (
          <div className="flex items-center gap-1 min-w-0">
            <span
              className={`text-xs font-bold leading-snug break-words ${
                isDead ? 'line-through text-[#8a6d50]' : 'text-[#2c1a0e]'
              }`}
            >
              {creature.name}
            </span>
            {isPrepMode && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setMemberNameDraft(creature.name);
                  setEditingMemberName(true);
                }}
                title="Renombrar"
                aria-label={`Renombrar a ${creature.name}`}
                className="p-0.5 rounded text-[#8a6d50] hover:text-[#2c1a0e] hover:bg-[#e8d4a8] opacity-0 group-hover/member:opacity-100 focus:opacity-100 transition-opacity flex-shrink-0"
              >
                <i className="ph-bold ph-pencil-simple text-[10px]"></i>
              </button>
            )}
          </div>
        )}

        {/* Condition & RIV micro-icons */}
        <div className="flex items-center gap-1 flex-wrap flex-1 min-w-0">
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
          {!isPrepMode && (
            <AddConditionButton
              existingConditions={creature.conditions}
              onAdd={cond => onToggleCondition(creature.id, cond)}
              label={`Añadir condición a ${creature.name}`}
            />
          )}
        </div>

        {/* Member AC (for mixed groups) + Gold (for PJs) + Health + Unlink/Remove */}
        <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
          {isMixed && (
            <span
              className="inline-flex items-center gap-0.5 text-[10px] font-bold bg-[#e8d4a8] text-[#2c1a0e] px-1.5 py-0 rounded-full border border-[#8b6914]/40 flex-shrink-0 leading-4"
              title="Clase de Armadura"
            >
              <i className="ph-bold ph-shield text-[10px] text-[#5c3317]"></i>
              {creature.ac ?? '—'}
            </span>
          )}
          {isMixed && creature.type === 'player' && (
            <PlayerGoldBadge
              creature={creature}
              partyTreasury={partyTreasury}
              onUpdate={onUpdate}
              onTransferPartyToPlayer={onTransferPartyToPlayer}
              onTransferPlayerToParty={onTransferPlayerToParty}
            />
          )}
          {isPrepMode ? (
            <div className="flex items-center gap-1">
              {isHurt ? (
                <button
                  type="button"
                  onClick={() => onUpdate(creature.id, { currentHp: creature.maxHp, tempHp: 0 })}
                  title="Clic para curar al máximo"
                  aria-label={`Curar al máximo a ${creature.name}`}
                  className="w-4 h-4 flex items-center justify-center rounded-full bg-[#1a5c2a]/15 hover:bg-[#1a5c2a] text-[#1a5c2a] hover:text-[#f2e0b6] transition-colors flex-shrink-0"
                >
                  <i className="ph-fill ph-heart text-[10px]"></i>
                </button>
              ) : (
                <i className="ph-bold ph-heart text-[11px] text-[#1a5c2a] flex-shrink-0"></i>
              )}
              <span className="text-[11px] font-cinzel font-black text-[#5c3317] whitespace-nowrap">
                {isHurt && <span className="text-[#c2410c]">{creature.currentHp} / </span>}
                {creature.maxHp} PV
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <HealthOrb
                  currentHp={creature.currentHp}
                  maxHp={creature.maxHp}
                  tempHp={creature.tempHp}
                  size="sm"
                />
                <div className="flex flex-col leading-none">
                  <span className="text-[10px] text-[#8a6d50] font-bold font-cinzel">/{creature.maxHp}</span>
                  {(creature.tempHp || 0) > 0 && (
                    <span className="text-[8px] font-bold text-[#1a3a6b]" title="PG Temporales">
                      +{creature.tempHp} tmp
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-0.5">
                <input
                  type="number"
                  placeholder="0"
                  min="0"
                  value={hpInput}
                  onChange={e => setHpInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleApply(true, e.shiftKey); }}
                  title="Cantidad (Enter = daño, Shift+Enter = ½ daño)"
                  className="w-9 bg-[#faf4e8] border border-[#8b6914]/40 rounded text-center text-[11px] font-cinzel font-bold focus:border-[#8b6914] focus:outline-none text-[#2c1a0e] py-0.5"
                />
                <button
                  type="button"
                  onClick={() => handleApply(false)}
                  className="hp-btn-heal w-5 h-5"
                  title={`Curar a ${creature.name}`}
                >
                  <i className="ph-bold ph-heart text-[10px]"></i>
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(true)}
                  className="hp-btn-dmg w-5 h-5"
                  title={`Dañar a ${creature.name} (Enter)`}
                >
                  <i className="ph-bold ph-sword text-[10px]"></i>
                </button>
                <button
                  type="button"
                  onClick={() => handleApply(true, true)}
                  className="w-5 h-5 flex items-center justify-center rounded bg-[#9a2c12]/12 hover:bg-[#9a2c12]/25 text-[#9a2c12] border border-[#9a2c12]/35 text-[9px] font-black transition-colors"
                  title={`Mitad de daño a ${creature.name} (Shift+Enter)`}
                >
                  ½
                </button>
              </div>
            </>
          )}

          {isPrepMode && onUnlinkMember && (
            <button
              type="button"
              onClick={() => onUnlinkMember(creature.id)}
              title={`Sacar a ${creature.name} del grupo`}
              aria-label={`Desvincular a ${creature.name}`}
              className="text-[#8b6914]/60 hover:text-[#1a3a6b] p-0.5 rounded transition-colors opacity-0 group-hover/member:opacity-100 focus:opacity-100"
            >
              <i className="ph-bold ph-link-break text-[11px]"></i>
            </button>
          )}

          {pendingDelete ? (
            <div className="flex items-center gap-1 pl-1">
              <button
                type="button"
                onClick={() => setPendingDelete(false)}
                className="text-[9px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => onRemove(creature.id)}
                className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] text-[#f2e0b6]"
              >
                Sí
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPendingDelete(true)}
              className="text-[#7a1c1c]/55 hover:text-[#7a1c1c] p-0.5 ml-1 rounded transition-colors"
              title={`Quitar a ${creature.name}`}
              aria-label={`Quitar a ${creature.name}`}
            >
              <i className="ph-bold ph-x text-[10px]"></i>
            </button>
          )}
        </div>
        {/* Death Saves bar for downed PJs inside a group */}
        {!isPrepMode && creature.type === 'player' && isDead && onToggleDeathSave && (
          <div className="mt-1.5 flex items-center gap-3 text-[10px] pl-1" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-1">
              <span className="font-bold text-[#1a5c2a]">Éxitos</span>
              {[0, 1, 2].map(i => {
                const filled = (creature.deathSaves?.successes || 0) > i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onToggleDeathSave(creature.id, 'successes', i)}
                    className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                      filled
                        ? 'bg-[#1a5c2a] border-[#1a5c2a]'
                        : 'bg-white/70 border-[#1a5c2a]/50 hover:border-[#1a5c2a]'
                    }`}
                    title={`Éxito contra muerte ${i + 1}`}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-1">
              <span className="font-bold text-[#7a1c1c]">Fallos</span>
              {[0, 1, 2].map(i => {
                const filled = (creature.deathSaves?.failures || 0) > i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onToggleDeathSave(creature.id, 'failures', i)}
                    className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                      filled
                        ? 'bg-[#7a1c1c] border-[#7a1c1c]'
                        : 'bg-white/70 border-[#7a1c1c]/50 hover:border-[#7a1c1c]'
                    }`}
                    title={`Fallo contra muerte ${i + 1}`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CreatureGroupCard({
  groupId,
  groupName,
  members,
  isTurn,
  isNext,
  selectedCreatureId,
  hpFlash,
  cardRef,
  viewMode,
  onSelect,
  onUpdate,
  onUpdateGroupInitiative,
  onUpdateGroupName,
  onToggleGroupInCombat,
  onAddMemberToGroup,
  onRemoveGroup,
  onUnlinkGroup,
  onUnlinkMember,
  onApplyHpChange,
  onToggleCondition,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleDeathSave,
  onRemove,
  partyTreasury,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [editingGroupName, setEditingGroupName] = useState(false);
  const [groupNameDraft, setGroupNameDraft] = useState(groupName);
  const [aoeInput, setAoeInput] = useState('');

  const handleGroupAoe = (half = false) => {
    const parsed = parseInt(aoeInput, 10);
    if (Number.isNaN(parsed) || parsed <= 0) { setAoeInput(''); return; }
    const dmg = half ? Math.floor(parsed / 2) : parsed;
    if (dmg > 0) {
      members.filter(m => m.currentHp > 0).forEach(m => onApplyHpChange(m.id, true, dmg));
    }
    setAoeInput('');
  };

  const commitGroupName = () => {
    const trimmed = groupNameDraft.trim();
    if (trimmed && trimmed !== groupName && onUpdateGroupName) {
      onUpdateGroupName(groupId, trimmed);
    }
    setEditingGroupName(false);
  };

  const lead = members[0];
  if (!lead) return null;

  const isPrepMode = viewMode === 'module';
  const hasPlayer = members.some(m => m.type === 'player');
  const distinctBases = new Set(members.map(m => m.name.replace(/\s+\d+$/, '').trim().toLowerCase()));
  const isMixed = hasPlayer || distinctBases.size > 1;
  const visualType = hasPlayer ? 'player' : lead.type;
  const ts = TYPE_STYLES[visualType] || TYPE_STYLES.enemy;
  const baseCard = TYPE_CARD_CLS[visualType] || 'card-enemy';
  const activeCls = TYPE_ACTIVE_CLS[visualType] || 'card-active-enemy';

  const aliveCount = members.filter(m => m.currentHp > 0).length;
  const allDead = aliveCount === 0;
  const anyInCombat = members.some(m => m.inCombat);
  const groupSelected = members.some(m => m.id === selectedCreatureId);

  let cardCls = `relative rounded-lg overflow-hidden transition-all duration-150 `;
  if (!isPrepMode && isTurn)      cardCls += `${activeCls} border-2 ${ts.border} z-10 turn-glow`;
  else if (!isPrepMode && isNext) cardCls += `${baseCard} border border-dashed border-[#8b6914]/55 border-l-4 ${ts.borderL}`;
  else                            cardCls += `${baseCard} border-l-4 border-y border-r border-[#8b6914]/30 ${ts.borderL}`;
  if (groupSelected) cardCls += ' ring-2 ring-[#8b6914] shadow-md';
  if (!isPrepMode && allDead) cardCls += ' opacity-55 grayscale';

  const inspectTarget = members.find(m => m.currentHp > 0) || lead;

  return (
    <div
      className={cardCls}
      style={isTurn ? { '--glow-color': ts.glow } : {}}
      ref={cardRef}
    >
      {/* ── Shared Group Header ── */}
      <div
        className="px-2 py-1.5 flex items-center gap-2 bg-[#e8d4a8]/40 cursor-pointer group/ghead"
        onClick={e => {
          if (isPrepMode && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
          onSelect(inspectTarget.id);
        }}
      >
        {/* Shared Initiative (combat mode only; selection happens in Start Combat dialog) */}
        {!isPrepMode && (
          <div
            className="w-10 flex flex-col items-center justify-center flex-shrink-0 leading-none"
            onClick={e => e.stopPropagation()}
          >
            <input
              type="number"
              value={lead.initiative === '' ? '' : lead.initiative}
              onChange={e => {
                const v = e.target.value;
                if (v === '') { onUpdateGroupInitiative(groupId, ''); return; }
                const parsed = parseInt(v, 10);
                if (!Number.isNaN(parsed)) onUpdateGroupInitiative(groupId, parsed);
              }}
              className={`w-10 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-[#faf4e8] transition-colors rounded text-lg font-black font-mono leading-none py-0.5 focus:outline-none focus:ring-1 ${ts.ring} ${isTurn ? ts.text : 'text-[#8b6914]'}`}
              title="Iniciativa compartida del grupo"
            />
            {isTurn && <span className={`text-[8px] font-black ${ts.text} uppercase tracking-wider mt-0.5`}>Turno</span>}
            {isNext && <span className="text-[8px] font-bold text-[#6b4c2a] uppercase tracking-wider mt-0.5">Sig.</span>}
          </div>
        )}

        {/* Drag grip hint in Prep mode */}
        {isPrepMode && (
          <span
            className="text-[#8b6914]/40 group-hover/ghead:text-[#8b6914] transition-colors cursor-grab active:cursor-grabbing flex-shrink-0 -ml-1 select-none"
            title="Arrastra para reordenar el grupo"
            aria-hidden="true"
          >
            <i className="ph-bold ph-dots-six-vertical text-xs"></i>
          </span>
        )}

        {/* Collapse toggle */}
        <button
          type="button"
          onClick={e => { e.stopPropagation(); setCollapsed(c => !c); }}
          className="text-[#5c3317] hover:text-[#2c1a0e] p-0.5 flex-shrink-0"
          title={collapsed ? 'Expandir miembros' : 'Plegar miembros'}
        >
          <i className={`ph-bold ${collapsed ? 'ph-caret-right' : 'ph-caret-down'} text-xs`}></i>
        </button>

        {(() => {
          const tokenHolder = members.find(m => m.token) || lead;
          return tokenHolder.token ? (
            <TokenAvatar
              token={tokenHolder.token}
              tokenFrame={tokenHolder.tokenFrame || 'auto'}
              tokenMode={tokenHolder.tokenMode || 'circle'}
              creatureType={lead.type}
              name={groupName}
              size="sm"
              isTurn={!isPrepMode && isTurn}
              isDead={!isPrepMode && allDead}
            />
          ) : (
            <span className="flex-shrink-0 scale-90">
              {getTypeIcon(lead.type, lead.characterClass, lead.monsterType)}
            </span>
          );
        })()}

        {isPrepMode && editingGroupName ? (
          <input
            type="text"
            autoFocus
            value={groupNameDraft}
            onClick={e => e.stopPropagation()}
            onChange={e => setGroupNameDraft(e.target.value)}
            onBlur={commitGroupName}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Enter') commitGroupName();
              if (e.key === 'Escape') setEditingGroupName(false);
            }}
            aria-label="Renombrar grupo"
            className="font-cinzel font-bold text-sm text-[#2c1a0e] bg-white border border-[#8b6914] rounded px-1.5 py-0.5 min-w-[6rem] max-w-[14rem] focus:outline-none"
          />
        ) : (
          <div className="flex items-center gap-1 min-w-0">
            <span className="font-cinzel font-bold text-sm text-[#2c1a0e] leading-snug break-words min-w-0">
              {groupName}
            </span>
            {isPrepMode && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setGroupNameDraft(groupName);
                  setEditingGroupName(true);
                }}
                title="Renombrar grupo"
                aria-label={`Renombrar grupo ${groupName}`}
                className="p-0.5 rounded text-[#8a6d50] hover:text-[#2c1a0e] hover:bg-[#e8d4a8] opacity-0 group-hover/ghead:opacity-100 focus:opacity-100 transition-opacity flex-shrink-0"
              >
                <i className="ph-bold ph-pencil-simple text-xs"></i>
              </button>
            )}
          </div>
        )}

        <span className="text-[10px] font-bold px-1.5 py-0 rounded-full bg-[#faf4e8] border border-[#8b6914]/35 text-[#5c3317] flex-shrink-0 leading-5 inline-flex items-center gap-1">
          {isMixed && <i className="ph-bold ph-link text-[10px] text-[#1a3a6b]" title="Iniciativa vinculada"></i>}
          {aliveCount}/{members.length} {isMixed ? 'vinculadas' : 'vivos'}
        </span>

        {!isMixed && (
          <span
            className="inline-flex items-center gap-0.5 text-[11px] font-bold bg-[#e8d4a8] text-[#2c1a0e] px-1.5 py-0 rounded-full border border-[#8b6914]/40 flex-shrink-0 leading-5"
            title="Clase de Armadura"
          >
            <i className="ph-bold ph-shield text-[11px] text-[#5c3317]"></i>
            {lead.ac}
          </span>
        )}

        {/* Group actions + Combat AoE Damage */}
        <div className="flex items-center gap-1 ml-auto flex-shrink-0" onClick={e => e.stopPropagation()}>
          {!isPrepMode && aliveCount > 0 && (
            <div
              className="flex items-center gap-0.5 bg-[#faf4e8]/80 border border-[#7a1c1c]/30 rounded px-1 py-0.5 mr-0.5"
              title="Daño en área (AoE) a todos los miembros vivos del grupo"
            >
              <span className="text-[8px] font-black uppercase text-[#7a1c1c] px-0.5">AoE</span>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={aoeInput}
                onChange={e => setAoeInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleGroupAoe(e.shiftKey); }}
                className="w-8 bg-white border border-[#8b6914]/35 rounded text-center text-[10px] font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
              />
              <button
                type="button"
                onClick={() => handleGroupAoe(false)}
                title={`Aplicar daño completo a los ${aliveCount} vivos`}
                className="hp-btn-dmg w-5 h-5"
              >
                <i className="ph-bold ph-flame text-[10px]"></i>
              </button>
              <button
                type="button"
                onClick={() => handleGroupAoe(true)}
                title={`Aplicar mitad de daño a los ${aliveCount} vivos (Shift+Enter)`}
                className="w-5 h-5 flex items-center justify-center rounded bg-[#9a2c12]/15 hover:bg-[#9a2c12]/30 text-[#9a2c12] border border-[#9a2c12]/35 text-[9px] font-black transition-colors"
              >
                ½
              </button>
            </div>
          )}
          {isPrepMode && onUnlinkGroup && (
            <button
              type="button"
              onClick={() => onUnlinkGroup(groupId)}
              title="Desvincular / separar grupo en fichas individuales"
              className="inline-flex items-center gap-0.5 px-1.5 h-6 rounded border bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/20 text-[#1a3a6b] border-[#1a3a6b]/30 text-[10px] font-bold transition-colors"
            >
              <i className="ph-bold ph-link-break text-xs"></i>
              <span className="hidden sm:inline">Separar</span>
            </button>
          )}
          {!isMixed && (
            <button
              type="button"
              onClick={() => onAddMemberToGroup(groupId)}
              title={`Añadir otro miembro a ${groupName}`}
              className="w-6 h-6 flex items-center justify-center rounded border bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] border-[#1a5c2a]/35 transition-colors"
            >
              <i className="ph-bold ph-plus text-xs"></i>
            </button>
          )}

          {!hasPlayer && (pendingDelete ? (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setPendingDelete(false)}
                className="text-[9px] font-bold text-[#6b4c2a] px-1"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => { onRemoveGroup(groupId); setPendingDelete(false); }}
                className="text-[9px] font-bold bg-[#7a1c1c] text-[#f2e0b6] px-1.5 py-0.5 rounded"
              >
                Borrar grupo
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPendingDelete(true)}
              className="text-[#7a1c1c]/60 hover:text-[#7a1c1c] p-1 rounded transition-colors"
              title="Eliminar todo el grupo"
            >
              <i className="ph-bold ph-trash text-xs"></i>
            </button>
          ))}
        </div>
      </div>

      {/* ── Group Members Sub-rows ── */}
      {!collapsed && (
        <div className="bg-[#faf4e8]/35">
          {members.map(member => {
            const flashCls = hpFlash[member.id] === 'damage' ? 'flash-damage'
                           : hpFlash[member.id] === 'heal'   ? 'flash-heal'
                           : '';
            return (
              <GroupMemberRow
                key={member.id}
                creature={member}
                isSelected={selectedCreatureId === member.id}
                isPrepMode={isPrepMode}
                isMixed={isMixed}
                flashCls={flashCls}
                onSelect={onSelect}
                onUpdate={onUpdate}
                onApplyHpChange={onApplyHpChange}
                onToggleCondition={onToggleCondition}
                onToggleResistance={onToggleResistance}
                onToggleImmunity={onToggleImmunity}
                onToggleVulnerability={onToggleVulnerability}
                onToggleDeathSave={onToggleDeathSave}
                onRemove={onRemove}
                onUnlinkMember={onUnlinkMember}
                partyTreasury={partyTreasury}
                onTransferPartyToPlayer={onTransferPartyToPlayer}
                onTransferPlayerToParty={onTransferPlayerToParty}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

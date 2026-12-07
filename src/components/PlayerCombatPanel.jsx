import { useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { CONDITION_ICONS, CONDITION_DESCRIPTIONS, DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { getTypeIcon } from '../utils/index.jsx';
import TokenAvatar from './TokenAvatar.jsx';

const RIV_GROUPS = [
  { key: 'resistances',     label: 'RES',  labelColor: '#1a3a6b' },
  { key: 'immunities',      label: 'INM',  labelColor: '#7a6010' },
  { key: 'vulnerabilities', label: 'VULN', labelColor: '#7a3c10' },
];

function RivBadges({ creature }) {
  const hasAny = RIV_GROUPS.some(g => creature[g.key]?.length > 0);
  if (!hasAny) return null;
  return (
    <div className="flex flex-col gap-0.5 mt-1">
      {RIV_GROUPS.map(({ key, label, labelColor }) => {
        const vals = creature[key] || [];
        if (!vals.length) return null;
        return (
          <div key={key} className="flex items-center flex-wrap gap-0.5">
            <span className="font-cinzel text-[8px] font-black uppercase tracking-wide w-6 flex-shrink-0" style={{ color: labelColor }}>{label}</span>
            {vals.map(val => {
              const dmg = DAMAGE_TYPE_STYLES[val] || { color: '#6b4c2a', icon: 'ph-circle' };
              return (
                <span key={val}
                  style={{ color: dmg.color, borderColor: `${dmg.color}50`, backgroundColor: `${dmg.color}18` }}
                  className="inline-flex items-center gap-0.5 text-[8px] font-bold px-1 py-0 rounded border leading-tight"
                >
                  <i className={`ph-bold ${dmg.icon} text-[8px]`}></i>
                  {val}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function HpBar({ currentHp, maxHp, tempHp }) {
  const total = Math.max(maxHp || 1, 1);
  const current = Math.max(0, currentHp || 0);
  const pct = Math.min(100, (current / total) * 100);
  const barClass = pct > 60 ? 'hp-high' : pct > 30 ? 'hp-mid' : pct > 10 ? 'hp-low' : 'hp-crit';

  return (
    <div className="relative h-1.5 bg-[#3d2a12]/60 rounded-full overflow-hidden w-full">
      <div
        className={`hp-bar-fill ${barClass} h-full rounded-full transition-all duration-500`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function ConditionBadge({ cond }) {
  const [tooltipPos, setTooltipPos] = useState(null);

  const handleEnter = useCallback((e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: rect.left, y: rect.top });
  }, []);

  const handleLeave = useCallback(() => setTooltipPos(null), []);

  return (
    <div onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      <span className="inline-flex items-center gap-0.5 text-[9px] bg-[#2c1a0e]/40 text-[#c8a96e] border border-[#8b6914]/30 rounded px-1 py-0.5 cursor-default">
        <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-[9px]`}></i>
        {cond}
      </span>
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

function ConditionBadges({ conditions }) {
  if (!conditions?.length) return null;
  return (
    <div className="flex flex-wrap gap-0.5 mt-1">
      {conditions.map(cond => (
        <ConditionBadge key={cond} cond={cond} />
      ))}
    </div>
  );
}

export default function PlayerCombatPanel({ combatInfo }) {
  const { round, turnIndex, activeCreatureId, activeGroupId, sortedCreatures = [] } = combatInfo || {};

  return (
    <aside className="flex flex-col gap-4 w-full lg:w-72 xl:w-80 flex-shrink-0">

      {/* ── Initiative order ── */}
      <div className="sidebar-panel rounded-xl overflow-hidden">
        <div className="sidebar-panel-header px-4 py-3">
          <div className="sidebar-chapter-heading">
            <i className="ph-bold ph-list-numbers text-[#6b4c2a] text-base flex-shrink-0"></i>
            Orden de Iniciativa
            {round > 0 && (
              <span className="ml-auto font-cinzel text-[#5a3410] text-xs font-bold">Ronda {round}</span>
            )}
          </div>
        </div>
        <div className="p-2 flex flex-col gap-1 max-h-72 overflow-y-auto custom-scrollbar">
          {sortedCreatures.length === 0 ? (
            <p className="text-[#5a3410] text-xs text-center py-4 italic">Combate no iniciado.</p>
          ) : (
            sortedCreatures.map((c, idx) => {
              const isActive = activeCreatureId
                ? (c.id === activeCreatureId || Boolean(activeGroupId && c.groupId === activeGroupId))
                : idx === turnIndex;
              const isPlayer = c.type === 'player';
              const isDefeated = isPlayer ? (c.currentHp ?? 1) <= 0 : Boolean(c.isDefeated);
              return (
                <div
                  key={c.id}
                  className={`flex flex-col gap-0.5 px-2 py-1.5 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-[#1a3a1a]/50 border border-[#3d7a3d]/50'
                      : 'border border-transparent'
                  } ${isDefeated ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    {/* Active indicator */}
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isActive ? 'bg-[#5aaa5a] animate-pulse' : 'bg-transparent'}`} />

                    {/* Initiative */}
                    <span className="text-[#5a3410] text-xs font-mono w-5 text-right flex-shrink-0">{c.initiative}</span>

                    {/* Token or Icon */}
                    {c.token ? (
                      <TokenAvatar
                        token={c.token}
                        tokenFrame={c.tokenFrame || 'auto'}
                        tokenMode={c.tokenMode || 'circle'}
                        creatureType={c.type}
                        name={c.name}
                        size="xs"
                        isTurn={isActive}
                        isDead={isDefeated}
                      />
                    ) : (
                      <span className="flex-shrink-0 text-sm leading-none">{getTypeIcon(c.type, c.characterClass)}</span>
                    )}

                    {/* Name */}
                    <div className="flex-1 min-w-0">
                      <div className={`text-[#2c1a0e] text-xs truncate font-medium ${isDefeated ? 'line-through' : ''}`}>
                        {c.name}
                      </div>
                    </div>

                    {/* HP text for players */}
                    {isPlayer && (
                      <span className={`text-[10px] font-mono flex-shrink-0 ${
                        (c.currentHp / Math.max(c.maxHp, 1)) > 0.5 ? 'text-[#1a5c2a]' :
                        (c.currentHp / Math.max(c.maxHp, 1)) > 0.25 ? 'text-[#6b4c00]' : 'text-[#8b1c1c]'
                      }`}>
                        {c.currentHp}/{c.maxHp}
                      </span>
                    )}
                    {!isPlayer && isDefeated && (
                      <i className="ph-bold ph-skull text-[#7a1c1c]/70 text-xs flex-shrink-0" title="Derrotado"></i>
                    )}
                  </div>

                  {/* HP bar for players */}
                  {isPlayer && (
                    <div className="pl-[2.125rem]">
                      <HpBar currentHp={c.currentHp} maxHp={c.maxHp} />
                    </div>
                  )}

                  {/* Conditions for all */}
                  {c.conditions?.length > 0 && (
                    <div className="pl-[2.125rem]">
                      <ConditionBadges conditions={c.conditions} />
                    </div>
                  )}

                  {/* Resistances / Immunities / Vulnerabilities — Players only (Fog of War) */}
                  {isPlayer && (c.resistances?.length > 0 || c.immunities?.length > 0 || c.vulnerabilities?.length > 0) && (
                    <div className="pl-[2.125rem]">
                      <RivBadges creature={c} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

    </aside>
  );
}

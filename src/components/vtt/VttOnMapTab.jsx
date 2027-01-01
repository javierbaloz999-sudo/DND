import { useState, useMemo } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { getUnifiedCreatureItems } from '../../utils/merchantInventory.js';
import { formatCoinsSummary } from '../../hooks/usePartyTreasury.js';
import { isCreatureBloodied } from '../../utils/combatHelpers.js';

const ROLE_META = {
  player:  { label: 'Grupo (PJ)', icon: 'ph-shield-star',   border: 'border-l-[#38bdf8]', iconCls: 'text-[#38bdf8]', badgeCls: 'bg-[#0c4a6e]/60 text-[#bae6fd] border-[#38bdf8]/35', fallbackCls: 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]' },
  enemy:   { label: 'Enemigos',   icon: 'ph-skull',         border: 'border-l-[#ef4444]', iconCls: 'text-[#f87171]', badgeCls: 'bg-[#7f1d1d]/55 text-[#fecaca] border-[#ef4444]/35', fallbackCls: 'bg-[#7f1d1d] border-[#ef4444] text-[#fee2e2]' },
  neutral: { label: 'PNJ',        icon: 'ph-person-simple', border: 'border-l-[#4ade80]', iconCls: 'text-[#4ade80]', badgeCls: 'bg-[#14532d]/55 text-[#bbf7d0] border-[#4ade80]/35', fallbackCls: 'bg-[#14532d] border-[#4ade80] text-[#dcfce7]' },
  boss:    { label: 'Jefes',      icon: 'ph-crown-simple',  border: 'border-l-[#c084fc]', iconCls: 'text-[#c084fc]', badgeCls: 'bg-[#4c1d95]/55 text-[#e9d5ff] border-[#c084fc]/35', fallbackCls: 'bg-[#4c1d95] border-[#c084fc] text-[#f3e8ff]' },
};

const ROLE_ORDER = ['player', 'boss', 'enemy', 'neutral'];

function getHpBarColor(current, max) {
  const ratio = max > 0 ? current / max : 0;
  if (ratio <= 0) return 'bg-[#52525b]';
  if (ratio <= 0.25) return 'bg-[#ef4444]';
  if (ratio <= 0.5) return 'bg-[#f59e0b]';
  return 'bg-[#22c55e]';
}

export default function VttOnMapTab({
  placedCreatures = [],
  placements = {},
  round = 1,
  turnIndex = -1,
  activeCreatureId = null,
  selectedCreatureId = null,
  combatDrawerId = null,
  factions = [],
  onOpenCombatDrawer,
  onCenterToken,
  onToggleHide,
  onRevealAllHidden = null,
  onApplyHpChange = null,
  onOpenAoeModal = null,
  onRemovePlacement,
  onStartCombatFromMap = null,
  onRequestPlayerInitiatives = null,
  onRollDmInitiatives = null,
  onRollSingleInitiative = null,
  onUpdateSingleInitiative = null,
  onSortInitiatives = null,
  onReorderCombat = null,
  onNextTurn = null,
  onPrevTurn = null,
  onSwitchToTokens = null,
}) {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('initiative'); // 'initiative' | 'faction' | 'role'
  const [factionFilter, setFactionFilter] = useState('all'); // 'all' | 'players' | 'hidden' | 'unassigned' | factionId
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [hpDrafts, setHpDrafts] = useState({}); // { [creatureId]: string }
  const [editingInitId, setEditingInitId] = useState(null);
  const [initDraft, setInitDraft] = useState('');
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverInfo, setDragOverInfo] = useState(null); // { id, pos: 'before'|'after' }

  const toggleGroup = (key) =>
    setCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));

  const factionMap = useMemo(() => {
    const m = new Map();
    (factions || []).forEach(f => m.set(f.id, f));
    return m;
  }, [factions]);

  // Factions & categories present on the current map
  const filterChips = useMemo(() => {
    const counts = {
      all: placedCreatures.length,
      players: 0,
      hidden: 0,
      unassigned: 0,
      byFaction: new Map(),
    };
    placedCreatures.forEach(c => {
      if (placements[c.id]?.hidden) counts.hidden += 1;
      if (c.type === 'player') {
        counts.players += 1;
        if (c.factionId && factionMap.has(c.factionId)) {
          counts.byFaction.set(c.factionId, (counts.byFaction.get(c.factionId) || 0) + 1);
        }
      } else if (c.factionId && factionMap.has(c.factionId)) {
        counts.byFaction.set(c.factionId, (counts.byFaction.get(c.factionId) || 0) + 1);
      } else {
        counts.unassigned += 1;
      }
    });
    const activeFactions = (factions || [])
      .filter(f => (counts.byFaction.get(f.id) || 0) > 0)
      .map(f => ({ ...f, count: counts.byFaction.get(f.id) || 0 }));
    return { counts, activeFactions };
  }, [placedCreatures, placements, factions, factionMap]);

  // Reset invalid faction filter if that faction left the map
  const effectiveFilter = useMemo(() => {
    if (factionFilter === 'all') return 'all';
    if (factionFilter === 'players') return filterChips.counts.players > 0 ? 'players' : 'all';
    if (factionFilter === 'hidden') return filterChips.counts.hidden > 0 ? 'hidden' : 'all';
    if (factionFilter === 'unassigned') return filterChips.counts.unassigned > 0 ? 'unassigned' : 'all';
    return filterChips.counts.byFaction.has(factionFilter) ? factionFilter : 'all';
  }, [factionFilter, filterChips]);

  const filteredCreatures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return placedCreatures.filter(c => {
      if (q && !(c.name || '').toLowerCase().includes(q)) return false;
      if (effectiveFilter === 'players') return c.type === 'player';
      if (effectiveFilter === 'hidden') return Boolean(placements[c.id]?.hidden);
      if (effectiveFilter === 'unassigned') return c.type !== 'player' && (!c.factionId || !factionMap.has(c.factionId));
      if (effectiveFilter !== 'all') return c.factionId === effectiveFilter;
      return true;
    });
  }, [placedCreatures, placements, search, effectiveFilter, factionMap]);

  const applyInlineHp = (creatureId, isDamage) => {
    if (!onApplyHpChange) return;
    const raw = parseInt(hpDrafts[creatureId], 10);
    if (!raw || raw <= 0) return;
    onApplyHpChange(creatureId, isDamage, raw);
    setHpDrafts(prev => ({ ...prev, [creatureId]: '' }));
  };

  // Initiative list preserves exact store order (sorted by roll actions & respects DM drag-and-drop)
  const initiativeList = useMemo(() => [...filteredCreatures], [filteredCreatures]);
  const canDragReorder = viewMode === 'initiative' && !search.trim() && effectiveFilter === 'all' && Boolean(onReorderCombat);

  const commitInlineInit = (creatureId) => {
    const val = parseInt(initDraft, 10);
    setEditingInitId(null);
    setInitDraft('');
    if (!Number.isNaN(val) && onUpdateSingleInitiative) {
      onUpdateSingleInitiative(creatureId, val);
    }
  };

  const handleCardDrop = (targetId) => {
    if (!draggedId || !dragOverInfo || draggedId === targetId || !onReorderCombat) {
      setDraggedId(null);
      setDragOverInfo(null);
      return;
    }
    const ids = initiativeList.map(x => x.id);
    const fromIdx = ids.indexOf(draggedId);
    const targetIdx = ids.indexOf(targetId);
    if (fromIdx < 0 || targetIdx < 0) {
      setDraggedId(null);
      setDragOverInfo(null);
      return;
    }
    ids.splice(fromIdx, 1);
    let insertIdx = ids.indexOf(targetId);
    if (dragOverInfo.pos === 'after') insertIdx += 1;
    ids.splice(insertIdx, 0, draggedId);
    onReorderCombat(ids);
    setDraggedId(null);
    setDragOverInfo(null);
  };

  // Grouped by Faction
  const factionGroups = useMemo(() => {
    const groups = [];
    const playersNoFaction = filteredCreatures.filter(
      c => c.type === 'player' && (!c.factionId || !factionMap.has(c.factionId))
    );
    if (playersNoFaction.length > 0) {
      groups.push({
        key: 'players',
        label: 'Grupo (PJ)',
        color: '#38bdf8',
        icon: 'ph-shield-star',
        items: playersNoFaction,
      });
    }
    (factions || []).forEach(f => {
      const members = filteredCreatures.filter(c => c.factionId === f.id);
      if (members.length > 0) {
        groups.push({
          key: `fac_${f.id}`,
          label: f.name,
          color: f.color || '#d4a84b',
          icon: f.icon || 'ph-flag-banner',
          image: f.image || null,
          items: members,
        });
      }
    });
    const unassigned = filteredCreatures.filter(
      c => c.type !== 'player' && (!c.factionId || !factionMap.has(c.factionId))
    );
    if (unassigned.length > 0) {
      groups.push({
        key: 'unassigned',
        label: 'Sin facción',
        color: '#a08060',
        icon: 'ph-users',
        items: unassigned,
      });
    }
    return groups;
  }, [filteredCreatures, factions, factionMap]);

  // Grouped by Role
  const roleGroups = useMemo(() => {
    const map = { player: [], boss: [], enemy: [], neutral: [] };
    filteredCreatures.forEach(c => {
      const k = map[c.type] ? c.type : 'enemy';
      map[k].push(c);
    });
    return ROLE_ORDER
      .filter(k => map[k].length > 0)
      .map(k => ({ key: k, meta: ROLE_META[k], items: map[k] }));
  }, [filteredCreatures]);

  const combatActive = turnIndex >= 0;

  const renderCard = (c) => {
    const entry = placements[c.id] || {};
    const isActive = c.id === activeCreatureId;
    const isDrawerOpen = c.id === combatDrawerId;
    const isSelected = c.id === selectedCreatureId;
    const curHp = Number(c.currentHp ?? 0);
    const maxHp = Math.max(1, Number(c.maxHp ?? 1));
    const tempHp = Number(c.tempHp ?? 0);
    const hpPct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
    const isDead = curHp <= 0;
    const faction = c.factionId ? factionMap.get(c.factionId) || null : null;
    const roleMeta = ROLE_META[c.type] || ROLE_META.enemy;
    const conditions = Array.isArray(c.conditions) ? c.conditions : [];
    const initials = String(c.name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0])
      .join('')
      .toUpperCase();
    const itemCount = getUnifiedCreatureItems(c).length;
    const isNpc = c.type !== 'player';

    const isDragOverBefore = dragOverInfo?.id === c.id && dragOverInfo?.pos === 'before';
    const isDragOverAfter = dragOverInfo?.id === c.id && dragOverInfo?.pos === 'after';

    return (
      <div
        key={c.id}
        draggable={canDragReorder && editingInitId !== c.id}
        onDragStart={e => {
          if (!canDragReorder) return;
          setDraggedId(c.id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', c.id);
        }}
        onDragOver={e => {
          if (!canDragReorder || !draggedId || draggedId === c.id) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = (e.clientY - rect.top) < rect.height / 2 ? 'before' : 'after';
          setDragOverInfo({ id: c.id, pos });
        }}
        onDrop={e => {
          if (!canDragReorder) return;
          e.preventDefault();
          handleCardDrop(c.id);
        }}
        onDragEnd={() => {
          setDraggedId(null);
          setDragOverInfo(null);
        }}
        onClick={() => {
          onCenterToken?.(c.id);
          onOpenCombatDrawer?.(c.id);
        }}
        className={`group rounded-xl border p-2 cursor-pointer transition-all ${
          isActive
            ? 'bg-[#2a1d0f] border-[#4ade80]/80 shadow-[0_0_12px_rgba(74,222,128,0.18)]'
            : isDrawerOpen
            ? 'bg-[#382311] border-[#d4a84b] shadow-sm'
            : isSelected
            ? 'bg-[#2d1c0e] border-[#d4a84b]/75'
            : 'bg-[#1c130b]/95 border-[#8b6914]/35 hover:bg-[#26190e] hover:border-[#d4a84b]/60'
        } ${isDead ? 'opacity-65' : ''} ${draggedId === c.id ? 'opacity-40' : ''} ${
          isDragOverBefore ? 'border-t-2 border-t-[#facc15]' : ''
        } ${isDragOverAfter ? 'border-b-2 border-b-[#facc15]' : ''}`}
        style={
          faction && !isActive && !isDrawerOpen
            ? { borderLeftWidth: '3px', borderLeftColor: faction.color }
            : undefined
        }
      >
        {/* Top row: Drag handle + Initiative + Avatar + Name + Quick Actions */}
        <div className="flex items-center gap-1.5 min-w-0">
          {canDragReorder && (
            <span
              className="text-[#8b6914]/70 group-hover:text-[#f5d07a] cursor-grab active:cursor-grabbing flex-shrink-0"
              title="Arrastra para reordenar el turno manualmente"
              onClick={e => e.stopPropagation()}
            >
              <i className="ph-bold ph-dots-six-vertical text-xs"></i>
            </span>
          )}
          {/* Initiative pill (editable inline on click) */}
          {editingInitId === c.id ? (
            <input
              type="number"
              autoFocus
              value={initDraft}
              onClick={e => e.stopPropagation()}
              onChange={e => setInitDraft(e.target.value)}
              onBlur={() => commitInlineInit(c.id)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitInlineInit(c.id);
                } else if (e.key === 'Escape') {
                  setEditingInitId(null);
                  setInitDraft('');
                }
              }}
              className="w-8 h-6 rounded-md text-center text-[10.5px] font-mono font-bold bg-[#120b06] border border-[#facc15] text-[#fef08a] focus:outline-none flex-shrink-0"
            />
          ) : (
            <button
              type="button"
              onClick={e => {
                if (!onUpdateSingleInitiative) return;
                e.stopPropagation();
                setEditingInitId(c.id);
                setInitDraft(String(c.initiative ?? 0));
              }}
              className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold flex-shrink-0 border transition-colors ${
                isActive
                  ? 'bg-[#14532d] border-[#4ade80] text-[#bbf7d0]'
                  : 'bg-[#120b06] border-[#8b6914]/40 text-[#d4a84b] hover:border-[#facc15]'
              }`}
              title={`Iniciativa: ${c.initiative ?? 0}${onUpdateSingleInitiative ? ' (clic para editar)' : ''}`}
            >
              {c.initiative ?? 0}
            </button>
          )}

          {/* Avatar */}
          {c.token ? (
            <TokenAvatar
              token={c.token}
              tokenFrame={c.tokenFrame}
              tokenMode={c.tokenMode}
              creatureType={c.type}
              name={c.name}
              size="sm"
              isTurn={isActive}
              isDead={isDead}
            />
          ) : (
            <div
              className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${roleMeta.fallbackCls} ${isDead ? 'grayscale' : ''}`}
            >
              {initials}
            </div>
          )}

          {/* Name + badges */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 min-w-0">
              {isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse flex-shrink-0" title="Turno actual" />
              )}
              <span className={`text-[11.5px] font-bold text-[#f2e0b6] truncate ${isDead ? 'line-through' : ''}`}>
                {c.name}
              </span>
              {entry.hidden && (
                <i className="ph-bold ph-eye-slash text-[#fca5a5] text-[10px] flex-shrink-0" title="Oculto a jugadores"></i>
              )}
            </div>

            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              {isActive && (
                <span className="text-[8.5px] font-bold uppercase tracking-wide px-1.5 py-0.2 rounded bg-[#14532d]/80 text-[#86efac] border border-[#4ade80]/40">
                  Turno
                </span>
              )}
              {isCreatureBloodied(c) && (
                <span className="text-[8.5px] font-bold uppercase tracking-wide px-1.5 py-0.2 rounded bg-[#7f1d1d]/80 text-[#fecaca] border border-[#f87171]/45" title="Ensangrentado (≤50% PG)">
                  Ensangrentado
                </span>
              )}
              {isDrawerOpen && (
                <span className="text-[8.5px] font-bold uppercase tracking-wide px-1.5 py-0.2 rounded bg-[#d4a84b]/20 text-[#f5d07a] border border-[#d4a84b]/50">
                  Ficha
                </span>
              )}
              {faction && (
                <span
                  className="inline-flex items-center gap-1 text-[8.5px] font-bold px-1.5 py-0.2 rounded-full truncate max-w-[115px]"
                  style={{
                    backgroundColor: `${faction.color}24`,
                    color: '#f2e0b6',
                    border: `1px solid ${faction.color}80`,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: faction.color }} />
                  <span className="truncate">{faction.name}</span>
                </span>
              )}
            </div>
          </div>

          {/* Action icons */}
          <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
            {combatActive && isNpc && onRollSingleInitiative && (
              <button
                type="button"
                onClick={() => onRollSingleInitiative(c.id)}
                title={`Tirar iniciativa (1d20 + mod) para ${c.name}`}
                className="p-1 rounded text-xs text-[#f5d07a] hover:text-white hover:bg-[#7a1c1c]/60 transition-colors"
              >
                <i className="ph-bold ph-dice-twenty"></i>
              </button>
            )}
            {(c.type === 'player' || c.isMerchant || itemCount > 0) && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent(isNpc ? 'dnd-open-merchant-shop' : 'dnd-open-vtt-inventory', {
                      detail: isNpc ? { creatureId: c.id } : { creatureId: c.id, tab: 'bag' },
                    })
                  )
                }
                title={
                  isNpc
                    ? `Ver mochila / comprar de ${c.name} (${itemCount})`
                    : `Mochila y monedero de ${c.name} (${itemCount} · ${formatCoinsSummary(c)})`
                }
                className="relative p-1 rounded text-xs text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#3d2512] transition-colors"
              >
                <i className={`ph-fill ${isNpc && c.isMerchant ? 'ph-storefront' : 'ph-backpack'}`}></i>
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[12px] h-[12px] px-0.5 rounded-full bg-[#2c1a0e] border border-[#c9a227]/70 text-[7.5px] font-bold text-[#f5d07a] flex items-center justify-center leading-none">
                    {itemCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleHide?.(c.id)}
              title={entry.hidden ? 'Mostrar a jugadores' : 'Ocultar a jugadores'}
              className={`p-1 rounded text-xs transition-colors ${
                entry.hidden
                  ? 'bg-[#7a1c1c]/45 text-[#fca5a5]'
                  : 'text-[#a08060] hover:text-[#f2e0b6] hover:bg-[#3d2512]'
              }`}
            >
              <i className={`ph-bold ${entry.hidden ? 'ph-eye-slash' : 'ph-eye'}`}></i>
            </button>
            <button
              type="button"
              onClick={() => onRemovePlacement?.(c.id)}
              title="Quitar peana del mapa"
              className="p-1 rounded text-xs text-[#a08060] hover:text-[#ef4444] hover:bg-[#7a1c1c]/25 transition-colors"
            >
              <i className="ph-bold ph-x"></i>
            </button>
          </div>
        </div>

        {/* Bottom row: HP Bar + AC + Inline Quick Damage/Heal */}
        <div className="mt-1.5 flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[9.5px] mb-0.5">
              <span className="font-bold text-[#e5d5b5] inline-flex items-center gap-1">
                <i className="ph-fill ph-heart text-[#4ade80] text-[9px]"></i>
                <span>{curHp}/{maxHp}</span>
                {tempHp > 0 && <span className="text-[#38bdf8]">+{tempHp}</span>}
              </span>
              <span className="text-[#c9a96e] font-bold inline-flex items-center gap-0.5">
                <i className="ph-bold ph-shield text-[#d4a84b] text-[9px]"></i>
                {c.ac ?? 10}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#120b06] overflow-hidden border border-[#8b6914]/25">
              <div
                className={`h-full transition-all duration-300 ${getHpBarColor(curHp, maxHp)}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {onApplyHpChange && (
            <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
              <input
                type="number"
                min="1"
                placeholder="PG"
                value={hpDrafts[c.id] || ''}
                onChange={e => setHpDrafts(prev => ({ ...prev, [c.id]: e.target.value }))}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyInlineHp(c.id, !e.shiftKey);
                  }
                }}
                title="Escribe cantidad y pulsa − (Enter) para daño o + (Shift+Enter) para curar"
                className="w-10 bg-[#120b06] border border-[#8b6914]/45 rounded px-1 py-0.5 text-[10px] font-mono font-bold text-center text-[#f2e0b6] placeholder-[#7a5d3b] focus:outline-none focus:border-[#d4a84b]"
              />
              <button
                type="button"
                onClick={() => applyInlineHp(c.id, true)}
                title="Aplicar daño"
                className="w-5 h-5 rounded bg-[#7a1c1c]/80 hover:bg-[#991b1b] text-[#fecaca] text-[11px] font-black flex items-center justify-center transition-colors"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => applyInlineHp(c.id, false)}
                title="Aplicar curación"
                className="w-5 h-5 rounded bg-[#14532d]/80 hover:bg-[#1a6b35] text-[#bbf7d0] text-[11px] font-black flex items-center justify-center transition-colors"
              >
                +
              </button>
            </div>
          )}
        </div>

        {/* Conditions strip */}
        {conditions.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1 flex-wrap">
            {conditions.slice(0, 3).map(cond => (
              <span
                key={cond}
                className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-[#7f1d1d]/45 border border-[#ef4444]/40 text-[#fecaca]"
              >
                {cond}
              </span>
            ))}
            {conditions.length > 3 && (
              <span className="text-[8.5px] font-bold text-[#a08060]">
                +{conditions.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header & Combat Controls */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0 bg-[#1c120a]">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className="ph-bold ph-swords text-[#d4a84b] text-sm flex-shrink-0"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
            {combatActive ? `Combate · R${round}` : 'En Mapa'}
          </span>
          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/25 text-[#d4a84b] flex-shrink-0">
            {placedCreatures.length}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {onOpenAoeModal && placedCreatures.length > 0 && (
            <button
              type="button"
              onClick={onOpenAoeModal}
              title="Daño en Área y Salvaciones en Grupo (Bola de Fuego, Aliento, etc.)"
              className="px-2 py-0.5 rounded bg-[#3a1515] hover:bg-[#5c1d1d] border border-[#f87171]/50 text-[#fecaca] text-[10px] font-bold transition-colors inline-flex items-center gap-1"
            >
              <i className="ph-bold ph-fire text-xs"></i>
              <span>AoE</span>
            </button>
          )}
          {combatActive ? (
            <>
              {onPrevTurn && (
                <button
                  type="button"
                  onClick={onPrevTurn}
                  title="Turno anterior"
                  className="p-1 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d4a84b] text-xs transition-colors"
                >
                  <i className="ph-bold ph-caret-left"></i>
                </button>
              )}
              {onNextTurn && (
                <button
                  type="button"
                  onClick={onNextTurn}
                  title="Siguiente turno"
                  className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold transition-colors inline-flex items-center gap-1"
                >
                  <span>Siguiente</span>
                  <i className="ph-bold ph-caret-right text-[10px]"></i>
                </button>
              )}
            </>
          ) : (
            onStartCombatFromMap && placedCreatures.length > 0 && (
              <button
                type="button"
                onClick={onStartCombatFromMap}
                title="Iniciar Combate con las peanas del mapa y tirar iniciativa (1d20 + DES) a todos excepto PJs"
                className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#5c1010] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap shadow-sm"
              >
                <i className="ph-bold ph-swords text-xs"></i>
                <span>Iniciar Combate</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Initiative quick action strip (DM in active combat) */}
      {combatActive && placedCreatures.length > 0 && (onRequestPlayerInitiatives || onRollDmInitiatives || onSortInitiatives) && (
        <div className="px-2.5 py-1.5 border-b border-[#8b6914]/30 bg-[#1a1109] flex items-center gap-1.5 flex-shrink-0">
          {onRequestPlayerInitiatives && (
            <button
              type="button"
              onClick={onRequestPlayerInitiatives}
              title="Enviar solicitud en el Game Log para que los jugadores tiren su iniciativa"
              className="flex-1 py-1 px-2 rounded-lg bg-[#0c4a6e]/85 hover:bg-[#0284c7] border border-[#38bdf8]/55 text-[#e0f2fe] text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
            >
              <i className="ph-bold ph-megaphone text-xs"></i>
              <span>Pedir inic. PJs</span>
            </button>
          )}
          {onRollDmInitiatives && (
            <button
              type="button"
              onClick={onRollDmInitiatives}
              title="Tirar iniciativa (1d20 + modificadores) a todos los PNJ, Enemigos y Jefes en el mapa"
              className="flex-1 py-1 px-2 rounded-lg bg-[#7a1c1c]/85 hover:bg-[#991b1b] border border-[#f5d07a]/55 text-[#fef3c7] text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
            >
              <i className="ph-bold ph-dice-twenty text-xs text-[#fde68a]"></i>
              <span>Tirar PNJ/Enem.</span>
            </button>
          )}
          {onSortInitiatives && (
            <button
              type="button"
              onClick={onSortInitiatives}
              title="Reordenar automáticamente de mayor a menor iniciativa"
              className="py-1 px-2 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f5d07a] text-[10px] font-bold inline-flex items-center justify-center transition-colors flex-shrink-0"
            >
              <i className="ph-bold ph-sort-descending text-xs"></i>
            </button>
          )}
        </div>
      )}

      {/* Empty state */}
      {placedCreatures.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[#24180d] border border-[#8b6914]/40 flex items-center justify-center text-[#8b6914]">
            <i className="ph-bold ph-map-pin text-2xl"></i>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#f2e0b6]">Sin peanas en este mapa</p>
            <p className="text-[11px] text-[#a08060] leading-relaxed">
              Coloca PJs, enemigos o PNJs desde la pestaña <strong>Tokens</strong> para ver aquí el combate actual y abrir sus fichas en 1 clic.
            </p>
          </div>
          {onSwitchToTokens && (
            <button
              type="button"
              onClick={onSwitchToTokens}
              className="px-3 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] text-[11px] font-bold transition-colors inline-flex items-center gap-1.5"
            >
              <i className="ph-bold ph-user-circle"></i>
              <span>Ir a Tokens</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Search + View Mode + Faction Filter Chips */}
          <div className="p-2.5 border-b border-[#8b6914]/25 flex-shrink-0 space-y-2 bg-[#160f09]">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2 top-1/2 -translate-y-1/2"></i>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar en el mapa..."
                  className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded-lg pl-6 pr-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
                />
              </div>
            </div>

            {/* Grouping mode selector */}
            <div className="grid grid-cols-3 bg-[#120b06] border border-[#8b6914]/35 rounded-lg p-0.5 gap-0.5">
              {[
                { id: 'initiative', label: 'Iniciativa', icon: 'ph-list-numbers' },
                { id: 'faction',    label: 'Facción',    icon: 'ph-flag-banner' },
                { id: 'role',       label: 'Rol',        icon: 'ph-users' },
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`py-1 px-1.5 rounded-md text-[10px] font-bold transition-colors inline-flex items-center justify-center gap-1 ${
                    viewMode === m.id
                      ? 'bg-[#d4a84b] text-[#1a0e05]'
                      : 'text-[#c9a96e] hover:text-[#f2e0b6]'
                  }`}
                >
                  <i className={`ph-bold ${m.icon} text-[10px]`}></i>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {/* Quick Faction + Hidden Filter Chips & Batch Reveal */}
            {(filterChips.activeFactions.length > 0 || filterChips.counts.hidden > 0 || (filterChips.counts.players > 0 && filterChips.counts.unassigned > 0)) && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setFactionFilter('all')}
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors ${
                    effectiveFilter === 'all'
                      ? 'bg-[#d4a84b] text-[#1a0e05] border-[#d4a84b]'
                      : 'bg-[#22160c] text-[#c9a96e] border-[#8b6914]/35 hover:text-[#f2e0b6]'
                  }`}
                >
                  Todos ({filterChips.counts.all})
                </button>

                {filterChips.counts.hidden > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setFactionFilter(prev => (prev === 'hidden' ? 'all' : 'hidden'))}
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                        effectiveFilter === 'hidden'
                          ? 'bg-[#4c1d95] text-[#f3e8ff] border-[#c084fc]'
                          : 'bg-[#22160c] text-[#e9d5ff] border-[#c084fc]/40 hover:border-[#c084fc]'
                      }`}
                    >
                      <i className="ph-bold ph-eye-slash text-[9px]"></i>
                      <span>Ocultos ({filterChips.counts.hidden})</span>
                    </button>
                    {onRevealAllHidden && (
                      <button
                        type="button"
                        onClick={onRevealAllHidden}
                        title="Revelar a la vez todas las peanas ocultas en este mapa (emboscada)"
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-bold border bg-[#4c1d95]/55 hover:bg-[#6b21a8] border-[#c084fc]/60 text-[#f3e8ff] transition-colors inline-flex items-center gap-1"
                      >
                        <i className="ph-bold ph-eye text-[9px]"></i>
                        <span>Revelar todos</span>
                      </button>
                    )}
                  </>
                )}

                {filterChips.counts.players > 0 && (
                  <button
                    type="button"
                    onClick={() => setFactionFilter(prev => (prev === 'players' ? 'all' : 'players'))}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                      effectiveFilter === 'players'
                        ? 'bg-[#0c4a6e] text-[#e0f2fe] border-[#38bdf8]'
                        : 'bg-[#22160c] text-[#bae6fd] border-[#38bdf8]/35 hover:border-[#38bdf8]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" />
                    <span>PJ ({filterChips.counts.players})</span>
                  </button>
                )}

                {filterChips.activeFactions.map(f => {
                  const active = effectiveFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFactionFilter(prev => (prev === f.id ? 'all' : f.id))}
                      className="px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 max-w-[140px]"
                      style={{
                        backgroundColor: active ? f.color : `${f.color}1f`,
                        color: active ? '#120b06' : '#f2e0b6',
                        borderColor: active ? f.color : `${f.color}70`,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: active ? '#120b06' : f.color }}
                      />
                      <span className="truncate">{f.name}</span>
                      <span className="opacity-80">({f.count})</span>
                    </button>
                  );
                })}

                {filterChips.counts.unassigned > 0 && filterChips.activeFactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFactionFilter(prev => (prev === 'unassigned' ? 'all' : 'unassigned'))}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border transition-colors ${
                      effectiveFilter === 'unassigned'
                        ? 'bg-[#6b5335] text-[#f2e0b6] border-[#d4a84b]'
                        : 'bg-[#22160c] text-[#a08060] border-[#8b6914]/35 hover:text-[#f2e0b6]'
                    }`}
                  >
                    Sin facción ({filterChips.counts.unassigned})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
            {filteredCreatures.length === 0 ? (
              <p className="text-[11px] text-[#8b6914] italic text-center py-6">
                Ninguna peana en el mapa coincide con el filtro.
              </p>
            ) : viewMode === 'initiative' ? (
              <div className="space-y-1.5">
                {initiativeList.map(c => renderCard(c))}
              </div>
            ) : viewMode === 'faction' ? (
              factionGroups.map(g => {
                const isCollapsed = Boolean(collapsedGroups[g.key]);
                return (
                  <div
                    key={g.key}
                    className="rounded-xl border border-[#8b6914]/35 bg-[#160f09]/95 overflow-hidden shadow-sm"
                    style={{ borderLeftWidth: '4px', borderLeftColor: g.color }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.key)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {g.image ? (
                          <img src={g.image} alt="" className="w-4 h-4 rounded object-cover flex-shrink-0" />
                        ) : (
                          <i className={`ph-bold ${g.icon} text-sm flex-shrink-0`} style={{ color: g.color }}></i>
                        )}
                        <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">{g.label}</span>
                        <span
                          className="text-[9px] font-bold px-1.5 py-0.2 rounded-full border"
                          style={{
                            backgroundColor: `${g.color}25`,
                            color: '#f2e0b6',
                            borderColor: `${g.color}70`,
                          }}
                        >
                          {g.items.length}
                        </span>
                      </div>
                      <i className={`ph-bold ${isCollapsed ? 'ph-caret-down' : 'ph-caret-up'} text-xs text-[#a08060]`}></i>
                    </button>
                    {!isCollapsed && (
                      <div className="px-2 pb-2 pt-1.5 space-y-1.5 border-t border-[#8b6914]/20 bg-[#120b06]/60">
                        {g.items.map(c => renderCard(c))}
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              roleGroups.map(g => {
                const isCollapsed = Boolean(collapsedGroups[g.key]);
                return (
                  <div
                    key={g.key}
                    className={`rounded-xl border border-[#8b6914]/35 border-l-4 ${g.meta.border} bg-[#160f09]/95 overflow-hidden shadow-sm`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(g.key)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <i className={`ph-bold ${g.meta.icon} ${g.meta.iconCls} text-sm flex-shrink-0`}></i>
                        <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">{g.meta.label}</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${g.meta.badgeCls}`}>
                          {g.items.length}
                        </span>
                      </div>
                      <i className={`ph-bold ${isCollapsed ? 'ph-caret-down' : 'ph-caret-up'} text-xs text-[#a08060]`}></i>
                    </button>
                    {!isCollapsed && (
                      <div className="px-2 pb-2 pt-1.5 space-y-1.5 border-t border-[#8b6914]/20 bg-[#120b06]/60">
                        {g.items.map(c => renderCard(c))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer hint */}
          <div className="px-3 py-1.5 border-t border-[#8b6914]/20 bg-[#120b06] text-[10px] text-[#8b6914] flex items-center justify-between flex-shrink-0">
            <span>{canDragReorder ? 'Arrastra ⋮⋮ para reordenar · clic en nro para editar' : 'Clic en una tarjeta para abrir su ficha'}</span>
            <span className="text-[#a08060] font-bold">{filteredCreatures.length}/{placedCreatures.length}</span>
          </div>
        </>
      )}
    </div>
  );
}

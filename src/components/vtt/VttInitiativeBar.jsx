import { useState, useMemo, useRef, useEffect } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';

const TYPE_ACCENT = {
  player:  { border: '#38bdf8', bg: '#0c4a6e', text: '#e0f2fe' },
  enemy:   { border: '#ef4444', bg: '#7f1d1d', text: '#fee2e2' },
  boss:    { border: '#c084fc', bg: '#4c1d95', text: '#f3e8ff' },
  neutral: { border: '#4ade80', bg: '#14532d', text: '#dcfce7' },
};

function getHpBarColor(cur, max) {
  const ratio = max > 0 ? cur / max : 0;
  if (ratio <= 0) return '#52525b';
  if (ratio <= 0.25) return '#ef4444';
  if (ratio <= 0.5) return '#f59e0b';
  return '#22c55e';
}

const COMPACT_LIMIT = 4;

/**
 * Compact top-left Initiative Bar (shows current + next 3 turns by default;
 * hovering expands the full initiative roster so any token can be selected).
 */
export default function VttInitiativeBar({
  creatures = [],
  placements = {},
  round = 1,
  turnIndex = -1,
  activeCreatureId = null,
  activeGroupId = null,
  selectedCreatureId = null,
  combatDrawerId = null,
  factions = [],
  isPlayerView = false,
  onSelectCreature = null,
  onContextMenuCreature = null,
  onPrevTurn = null,
  onNextTurn = null,
  onStartCombat = null,
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [hideDead, setHideDead] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const closeTimerRef = useRef(null);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setExpanded(true);
  };

  const handleMouseLeave = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setExpanded(false);
      closeTimerRef.current = null;
    }, 150);
  };

  const factionMap = useMemo(() => {
    const m = new Map();
    (factions || []).forEach(f => m.set(f.id, f));
    return m;
  }, [factions]);

  const ordered = useMemo(() => {
    const list = creatures.filter(c => {
      if (!c) return false;
      if (hideDead && (c.currentHp ?? 1) <= 0 && c.type !== 'player') return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const diff = (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [creatures, hideDead]);

  const deadNonPlayersCount = useMemo(
    () => creatures.filter(c => c && c.type !== 'player' && (c.currentHp ?? 1) <= 0).length,
    [creatures]
  );

  const combatActive = turnIndex >= 0;

  // Compact slice: active turn first + next 3 in circular order
  const compactItems = useMemo(() => {
    if (ordered.length === 0) return [];
    let startIdx = 0;
    if (combatActive) {
      const idx = ordered.findIndex(c =>
        c.id === activeCreatureId ||
        (Boolean(activeGroupId) && c.groupId === activeGroupId)
      );
      if (idx >= 0) startIdx = idx;
    }
    const count = Math.min(COMPACT_LIMIT, ordered.length);
    const slice = [];
    for (let i = 0; i < count; i++) {
      const realIdx = (startIdx + i) % ordered.length;
      const wrapped = startIdx > 0 && realIdx < startIdx;
      slice.push({ creature: ordered[realIdx], wrapped });
    }
    return slice;
  }, [ordered, combatActive, activeCreatureId, activeGroupId]);

  if (creatures.length === 0) return null;

  const extraCount = Math.max(0, ordered.length - COMPACT_LIMIT);

  if (collapsed) {
    return (
      <div
        onPointerDown={e => e.stopPropagation()}
        className="absolute top-2.5 left-3 z-[42] flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#120b06]/75 border border-[#d4a84b]/45 text-[#f2e0b6] shadow-lg backdrop-blur-sm text-[11px] font-bold"
      >
        <i className="ph-bold ph-swords text-[#d4a84b] text-xs"></i>
        <span>{combatActive ? `Ronda ${round}` : 'Iniciativa'} ({ordered.length})</span>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Desplegar barra de iniciativa"
          className="p-0.5 rounded-full hover:bg-[#3d2512]/80 text-[#f5d07a]"
        >
          <i className="ph-bold ph-caret-down text-xs"></i>
        </button>
      </div>
    );
  }

  return (
    <div
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="absolute top-2.5 left-3 z-[42] flex flex-col items-start gap-1.5 select-none"
    >
      {/* Compact Top-Left Pill (4 upcoming turns) */}
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#0e0906]/55 hover:bg-[#0e0906]/78 border border-[#d4a84b]/35 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all">
        {/* Round pill */}
        <div className="flex flex-col items-center justify-center w-9 h-9 rounded-full bg-[#160f09]/85 border border-[#d4a84b]/50 flex-shrink-0 shadow-md">
          <span className="text-[7px] uppercase font-bold tracking-wider text-[#c9a96e] leading-none">
            {combatActive ? 'Rnd' : 'Map'}
          </span>
          <span className="font-cinzel font-extrabold text-xs text-[#f5d07a] leading-tight">
            {combatActive ? round : ordered.length}
          </span>
        </div>

        {/* 4 Circular Medallions */}
        <div className="flex items-center gap-1.5 px-0.5 py-0.5">
          {compactItems.map(({ creature: c, wrapped }, idx) => {
            const entry = placements[c.id] || {};
            const isTurn = combatActive && (
              c.id === activeCreatureId ||
              (Boolean(activeGroupId) && c.groupId === activeGroupId)
            );
            const isDrawer = c.id === combatDrawerId;
            const isSelected = c.id === selectedCreatureId;
            const curHp = Number(c.currentHp ?? 0);
            const maxHp = Math.max(1, Number(c.maxHp ?? 1));
            const hpPct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
            const isDead = curHp <= 0 || Boolean(c.isDead);
            const showHp = !isPlayerView || c.type === 'player' || Boolean(c.isParty);
            const faction = !isPlayerView && c.factionId ? factionMap.get(c.factionId) || null : null;
            const accent = TYPE_ACCENT[c.type] || TYPE_ACCENT.enemy;
            const ringColor = isTurn
              ? '#4ade80'
              : isDrawer || isSelected
                ? '#facc15'
                : (faction?.color || accent.border);
            const initials = String(c.name || '?')
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map(p => p[0])
              .join('')
              .toUpperCase();
            const showRoundDivider = wrapped && (idx === 0 || !compactItems[idx - 1].wrapped);

            return (
              <div key={c.id} className="flex items-center gap-1.5 flex-shrink-0">
                {showRoundDivider && (
                  <div
                    className="h-7 w-[1.5px] rounded-full bg-[#d4a84b]/45 mx-0.5"
                    title={`Siguiente ronda (Ronda ${round + 1})`}
                  />
                )}
                <div className="relative flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => onSelectCreature?.(c.id)}
                    onContextMenu={e => {
                      if (!isPlayerView && onContextMenuCreature) {
                        e.preventDefault();
                        e.stopPropagation();
                        onContextMenuCreature(e, c.id);
                      }
                    }}
                    title={`${c.name}${combatActive ? ` · Init ${c.initiative ?? 0}` : ''}`}
                    className={`relative rounded-full transition-all flex items-center justify-center ${
                      isTurn
                        ? 'w-11 h-11 scale-105'
                        : 'w-9 h-9 hover:scale-105 hover:brightness-110'
                    } ${isDead ? 'grayscale opacity-55' : ''}`}
                    style={{
                      boxShadow: isTurn
                        ? '0 0 12px rgba(74, 222, 128, 0.7), 0 3px 8px rgba(0,0,0,0.65)'
                        : isDrawer || isSelected
                          ? '0 0 10px rgba(250, 204, 21, 0.65), 0 2px 6px rgba(0,0,0,0.6)'
                          : '0 2px 6px rgba(0,0,0,0.6)',
                      border: `2px solid ${ringColor}`,
                    }}
                  >
                    <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#1c130b]">
                      {c.token ? (
                        <TokenAvatar
                          token={c.token}
                          tokenFrame={c.tokenFrame}
                          tokenMode={c.tokenMode}
                          creatureType={c.type}
                          name={c.name}
                          size="md"
                          isTurn={isTurn}
                          isDead={isDead}
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center font-cinzel font-extrabold text-[10px]"
                          style={{ backgroundColor: accent.bg, color: accent.text }}
                        >
                          {initials}
                        </div>
                      )}
                    </div>

                    {combatActive && (
                      <span
                        className={`absolute -top-1 -left-1 min-w-[15px] h-[15px] px-0.5 rounded-full text-[8px] font-mono font-black flex items-center justify-center leading-none shadow-md ${
                          isTurn
                            ? 'bg-[#14532d] text-[#bbf7d0] border border-[#4ade80]'
                            : 'bg-[#140d07]/90 text-[#f5d07a] border border-[#d4a84b]/60'
                        }`}
                      >
                        {c.initiative ?? 0}
                      </span>
                    )}

                    {!isPlayerView && entry.hidden && (
                      <span
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#4c1d95] border border-[#c084fc]/70 text-[#f3e8ff] flex items-center justify-center text-[7.5px] shadow"
                        title="Oculto a jugadores"
                      >
                        <i className="ph-bold ph-eye-slash"></i>
                      </span>
                    )}

                    {isDead && (
                      <div className="absolute inset-0 rounded-full bg-black/45 flex items-center justify-center pointer-events-none">
                        <i className="ph-fill ph-skull text-[#fca5a5] text-xs"></i>
                      </div>
                    )}
                  </button>

                  {showHp && (
                    <div className="w-8 h-[3px] rounded-full bg-black/75 border border-white/10 overflow-hidden mt-0.5 shadow">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${hpPct}%`,
                          backgroundColor: getHpBarColor(curHp, maxHp),
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {extraCount > 0 && (
            <div
              className="w-8 h-8 rounded-full bg-[#1a110a]/85 border border-[#d4a84b]/45 text-[#f5d07a] font-mono font-extrabold text-[10px] flex items-center justify-center flex-shrink-0 shadow"
              title={`Pasa el cursor para ver los ${ordered.length} participantes`}
            >
              +{extraCount}
            </div>
          )}
        </div>

        {/* Compact Turn Controls */}
        <div className="flex items-center gap-1 pl-1.5 border-l border-[#d4a84b]/25 flex-shrink-0">
          {!isPlayerView && (
            <>
              {combatActive ? (
                <>
                  {onPrevTurn && (
                    <button
                      type="button"
                      onClick={onPrevTurn}
                      title="Turno anterior"
                      className="w-7 h-7 rounded-full bg-[#160f09]/75 hover:bg-[#3d2512]/90 border border-[#d4a84b]/35 text-[#f5d07a] flex items-center justify-center transition-colors shadow"
                    >
                      <i className="ph-bold ph-caret-left text-xs"></i>
                    </button>
                  )}
                  {onNextTurn && (
                    <button
                      type="button"
                      onClick={onNextTurn}
                      title="Siguiente turno"
                      className="h-7 px-2.5 rounded-full bg-[#7a1c1c]/85 hover:bg-[#991b1b] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-extrabold flex items-center gap-0.5 transition-colors shadow"
                    >
                      <span className="hidden sm:inline">Turno</span>
                      <i className="ph-bold ph-caret-right text-xs"></i>
                    </button>
                  )}
                </>
              ) : (
                onStartCombat && (
                  <button
                    type="button"
                    onClick={onStartCombat}
                    title="Iniciar Combate con las peanas del mapa"
                    className="h-7 px-2.5 rounded-full bg-[#7a1c1c]/85 hover:bg-[#991b1b] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold flex items-center gap-1 transition-colors shadow"
                  >
                    <i className="ph-bold ph-swords text-xs"></i>
                    <span className="hidden md:inline">Combate</span>
                  </button>
                )
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Minimizar barra de iniciativa"
            className="w-7 h-7 rounded-full bg-[#160f09]/70 hover:bg-[#3d2512]/85 border border-[#d4a84b]/30 text-[#c9a96e] hover:text-[#f2e0b6] flex items-center justify-center transition-colors shadow"
          >
            <i className="ph-bold ph-caret-up text-xs"></i>
          </button>
        </div>
      </div>

      {/* Hover Expanded Full Initiative Roster */}
      {expanded && (
        <div className="w-[290px] max-h-[60vh] rounded-2xl bg-[#120b06]/92 border border-[#d4a84b]/50 shadow-[0_14px_36px_rgba(0,0,0,0.75)] backdrop-blur-md flex flex-col overflow-hidden animate-[fadeIn_120ms_ease-out]">
          <div className="px-3 py-1.5 border-b border-[#8b6914]/35 flex items-center justify-between gap-2 bg-[#1c120a]/80">
            <span className="font-cinzel font-bold text-[11px] text-[#f5d07a] tracking-wide">
              Orden de Iniciativa ({ordered.length})
            </span>
            {deadNonPlayersCount > 0 && (
              <button
                type="button"
                onClick={() => setHideDead(v => !v)}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors ${
                  hideDead
                    ? 'bg-[#3d2512] border-[#d4a84b] text-[#f5d07a]'
                    : 'bg-[#160f09] border-[#8b6914]/40 text-[#a08060] hover:text-[#f2e0b6]'
                }`}
              >
                {hideDead ? `Ver caídos (${deadNonPlayersCount})` : 'Ocultar caídos'}
              </button>
            )}
          </div>

          <div className="overflow-y-auto custom-scrollbar p-1.5 space-y-1">
            {ordered.map(c => {
              const entry = placements[c.id] || {};
              const isTurn = combatActive && (
                c.id === activeCreatureId ||
                (Boolean(activeGroupId) && c.groupId === activeGroupId)
              );
              const isSelected = c.id === selectedCreatureId || c.id === combatDrawerId;
              const curHp = Number(c.currentHp ?? 0);
              const maxHp = Math.max(1, Number(c.maxHp ?? 1));
              const hpPct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
              const isDead = curHp <= 0 || Boolean(c.isDead);
              const showHp = !isPlayerView || c.type === 'player' || Boolean(c.isParty);
              const faction = !isPlayerView && c.factionId ? factionMap.get(c.factionId) || null : null;
              const accent = TYPE_ACCENT[c.type] || TYPE_ACCENT.enemy;
              const conds = Array.isArray(c.conditions) ? c.conditions : [];

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCreature?.(c.id);
                    setExpanded(false);
                  }}
                  onContextMenu={e => {
                    if (!isPlayerView && onContextMenuCreature) {
                      e.preventDefault();
                      e.stopPropagation();
                      onContextMenuCreature(e, c.id);
                    }
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded-xl border flex items-center gap-2 transition-all ${
                    isTurn
                      ? 'bg-[#14331d]/75 border-[#4ade80]/70 shadow-[0_0_12px_rgba(74,222,128,0.2)]'
                      : isSelected
                        ? 'bg-[#2c1b0e] border-[#facc15]/70'
                        : 'bg-[#1a110a]/70 hover:bg-[#2a1a0e] border-[#8b6914]/25 hover:border-[#d4a84b]/50'
                  } ${isDead ? 'opacity-50' : ''}`}
                >
                  {/* Initiative number */}
                  <span
                    className={`w-6 text-center font-mono font-black text-[11px] flex-shrink-0 ${
                      isTurn ? 'text-[#86efac]' : 'text-[#f5d07a]'
                    }`}
                  >
                    {combatActive ? (c.initiative ?? 0) : '—'}
                  </span>

                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    {c.token ? (
                      <TokenAvatar
                        token={c.token}
                        tokenFrame={c.tokenFrame}
                        tokenMode={c.tokenMode}
                        creatureType={c.type}
                        name={c.name}
                        size="sm"
                        isTurn={isTurn}
                        isDead={isDead}
                      />
                    ) : (
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center font-cinzel font-extrabold text-[10px] border"
                        style={{ backgroundColor: accent.bg, color: accent.text, borderColor: accent.border }}
                      >
                        {(c.name || '?').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    {isDead && (
                      <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                        <i className="ph-fill ph-skull text-[#fca5a5] text-[10px]"></i>
                      </div>
                    )}
                  </div>

                  {/* Name + HP + conditions */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-bold truncate ${isTurn ? 'text-white' : 'text-[#f2e0b6]'} ${isDead ? 'line-through' : ''}`}>
                        {c.name}
                      </span>
                      {isTurn && (
                        <span className="text-[8px] uppercase font-black px-1 py-0.2 rounded bg-[#15803d] text-[#dcfce7] flex-shrink-0">
                          Turno
                        </span>
                      )}
                      {!isPlayerView && entry.hidden && (
                        <i className="ph-bold ph-eye-slash text-[10px] text-[#c084fc] flex-shrink-0" title="Oculto" />
                      )}
                    </div>

                    <div className="flex items-center gap-2 mt-0.5">
                      {showHp && (
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                          <div className="flex-1 h-1.5 rounded-full bg-black/70 overflow-hidden max-w-[80px]">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${hpPct}%`, backgroundColor: getHpBarColor(curHp, maxHp) }}
                            />
                          </div>
                          <span className="text-[9.5px] font-mono text-[#c9a96e] flex-shrink-0">
                            {curHp}/{maxHp}
                          </span>
                        </div>
                      )}
                      {!isPlayerView && c.ac != null && (
                        <span className="text-[9.5px] font-mono text-[#a08060] flex-shrink-0">
                          CA {c.ac}
                        </span>
                      )}
                    </div>

                    {(faction || conds.length > 0) && (
                      <div className="flex items-center gap-1.5 mt-0.5 text-[9px] truncate">
                        {faction && (
                          <span className="font-bold flex items-center gap-1 flex-shrink-0" style={{ color: faction.color }}>
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: faction.color }} />
                            {faction.name}
                          </span>
                        )}
                        {conds.length > 0 && (
                          <span className="text-[#fca5a5] truncate">{conds.join(' · ')}</span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

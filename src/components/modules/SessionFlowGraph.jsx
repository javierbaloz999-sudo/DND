import { useState, useMemo, useRef, useEffect, memo } from 'react';

const FLOW_VIEW_KEY = 'dndTracker_SessionsFlowView';

/**
 * Visual flow selector for Session Blocks (scenes).
 * Supports two views:
 * - "strip": compact horizontal strip of blocks (default, fast switching)
 * - "diagram": simple SVG node graph showing exitSceneIds and VTT portal links
 */
function SessionFlowGraph({
  scenes = [],
  activeSceneId = null,
  blockStatsById = {},
  portalLinksBySceneId = {},
  templates = [],
  onSelectScene,
  onAddSceneTemplate,
  onDuplicateScene = null,
  onMoveScene,
  onDeleteScene,
}) {
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem(FLOW_VIEW_KEY) === 'diagram' ? 'diagram' : 'strip';
    } catch {
      return 'strip';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(FLOW_VIEW_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  // Compute directed edges from exitSceneIds and VTT portals
  const edges = useMemo(() => {
    const out = [];
    const seen = new Set();
    const idSet = new Set(scenes.map(s => s.id));
    scenes.forEach(sc => {
      const exits = Array.isArray(sc.connectedSceneIds)
        ? sc.connectedSceneIds
        : Array.isArray(sc.exitSceneIds)
          ? sc.exitSceneIds
          : [];
      exits.forEach(targetId => {
        if (!targetId || targetId === sc.id || !idSet.has(targetId)) return;
        const k = `${sc.id}->${targetId}:exit`;
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ from: sc.id, to: targetId, kind: 'exit' });
      });
      const portalTargets = portalLinksBySceneId[sc.id] || [];
      portalTargets.forEach(targetId => {
        if (!targetId || targetId === sc.id || !idSet.has(targetId)) return;
        const k = `${sc.id}->${targetId}:portal`;
        if (seen.has(k)) return;
        seen.add(k);
        out.push({ from: sc.id, to: targetId, kind: 'portal' });
      });
    });
    return out;
  }, [scenes, portalLinksBySceneId]);

  // Simple deterministic layout for the SVG diagram (wraps every 4 nodes)
  const diagramLayout = useMemo(() => {
    const NODE_W = 184;
    const NODE_H = 66;
    const GAP_X = 52;
    const GAP_Y = 48;
    const PER_ROW = 4;
    const PAD_X = 16;
    const PAD_Y = 18;
    const positions = new Map();
    scenes.forEach((sc, idx) => {
      const row = Math.floor(idx / PER_ROW);
      const colInRow = idx % PER_ROW;
      const col = row % 2 === 0 ? colInRow : PER_ROW - 1 - colInRow;
      positions.set(sc.id, {
        x: PAD_X + col * (NODE_W + GAP_X),
        y: PAD_Y + row * (NODE_H + GAP_Y),
        w: NODE_W,
        h: NODE_H,
        idx,
      });
    });
    const totalRows = Math.max(1, Math.ceil(scenes.length / PER_ROW));
    const totalCols = Math.min(PER_ROW, Math.max(1, scenes.length));
    return {
      positions,
      width: PAD_X * 2 + totalCols * NODE_W + Math.max(0, totalCols - 1) * GAP_X,
      height: PAD_Y * 2 + totalRows * NODE_H + Math.max(0, totalRows - 1) * GAP_Y,
      NODE_W,
      NODE_H,
    };
  }, [scenes]);

  const renderCoverageBadge = (stats) => {
    if (!stats || !stats.total) {
      return (
        <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2a1f14]/15 text-[#6b4c2a] font-semibold">
          0/0
        </span>
      );
    }
    const complete = stats.placed >= stats.total;
    const partial = stats.placed > 0 && stats.placed < stats.total;
    return (
      <span
        className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold inline-flex items-center gap-0.5 ${
          complete
            ? 'bg-[#1a5c2a] text-[#dcfce7]'
            : partial
              ? 'bg-[#8b6914]/25 text-[#6b4c2a] border border-[#8b6914]/40'
              : 'bg-[#7a1c1c]/15 text-[#7a1c1c] border border-[#7a1c1c]/25'
        }`}
        title={`${stats.placed} de ${stats.total} elementos ubicados en mapa`}
      >
        <i className={`ph-bold ${complete ? 'ph-check' : 'ph-map-pin'} text-[9px]`} />
        {stats.placed}/{stats.total}
      </span>
    );
  };

  return (
    <div className="bg-[#f3ebd8] border border-[#8b6914]/35 rounded-xl px-3 py-2 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-[#5c3d1e] flex items-center gap-1">
            <i className="ph-bold ph-git-branch text-xs text-[#8b6914]" />
            Bloques de la sesión ({scenes.length})
          </span>
          {edges.length > 0 && (
            <span className="text-[9.5px] text-[#6b4c2a] bg-[#8b6914]/12 border border-[#8b6914]/25 rounded-full px-2 py-0.5 font-semibold">
              {edges.length} conexión{edges.length === 1 ? '' : 'es'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {scenes.length > 0 && (
            <div className="inline-flex rounded-lg border border-[#8b6914]/35 overflow-hidden bg-[#faf4e8]">
              <button
                type="button"
                onClick={() => setViewMode('strip')}
                className={`px-2 py-1 text-[10px] font-bold flex items-center gap-1 transition-colors ${
                  viewMode === 'strip'
                    ? 'bg-[#3d2512] text-[#f2d08b]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]/60'
                }`}
                title="Vista compacta en tira"
              >
                <i className="ph-bold ph-rows text-[11px]" />
                Tira
              </button>
              <button
                type="button"
                onClick={() => setViewMode('diagram')}
                className={`px-2 py-1 text-[10px] font-bold flex items-center gap-1 transition-colors ${
                  viewMode === 'diagram'
                    ? 'bg-[#3d2512] text-[#f2d08b]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]/60'
                }`}
                title="Diagrama visual de bloques y conexiones"
              >
                <i className="ph-bold ph-graph text-[11px]" />
                Diagrama
              </button>
            </div>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen(v => !v)}
              className="px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] text-[10.5px] font-bold flex items-center gap-1 shadow-sm transition-colors"
            >
              <i className="ph-bold ph-plus text-xs" />
              Nuevo bloque
              <i className="ph-bold ph-caret-down text-[10px]" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-48 rounded-xl bg-[#1c120a] border border-[#d4a84b]/60 shadow-2xl p-1.5 z-40">
                {templates.map(tpl => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onAddSceneTemplate?.(tpl.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-bold text-[#f2e0b6] hover:bg-[#3d2512] flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <i className={`ph-bold ${tpl.icon} text-[#f2c96d]`} />
                      <span className="truncate">{tpl.label}</span>
                    </span>
                    <span className="text-[10px] text-[#a68c64]">{tpl.defaultDuration}m</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {scenes.length === 0 ? null : viewMode === 'strip' ? (
        <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
          {scenes.map((sc, idx) => {
            const active = sc.id === activeSceneId;
            const stats = blockStatsById[sc.id];
            const outCount = new Set([
              ...(Array.isArray(sc.connectedSceneIds) ? sc.connectedSceneIds : []),
              ...(Array.isArray(sc.exitSceneIds) ? sc.exitSceneIds : []),
              ...(portalLinksBySceneId[sc.id] || []),
            ]).size;
            return (
              <div key={sc.id} className="flex items-center gap-1.5 flex-shrink-0">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectScene?.(sc.id)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectScene?.(sc.id);
                    }
                  }}
                  className={`group relative w-44 rounded-lg px-2.5 py-1.5 border-2 cursor-pointer transition-all select-none ${
                    active
                      ? 'bg-[#2a1c10] border-[#d4a84b] text-[#faf4e8] shadow-md'
                      : sc.done
                        ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/40 text-[#2c1a0e] hover:border-[#1a5c2a]'
                        : 'bg-[#faf4e8] border-[#8b6914]/30 text-[#2c1a0e] hover:border-[#8b6914]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[9.5px] font-black px-1.5 py-0.2 rounded ${
                        active ? 'bg-[#d4a84b] text-[#1a0e05]' : 'bg-[#3d2512] text-[#f2c96d]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      {sc.done && (
                        <i
                          className={`ph-bold ph-check-circle text-xs ${
                            active ? 'text-[#4ade80]' : 'text-[#1a5c2a]'
                          }`}
                          title="Bloque jugado"
                        />
                      )}
                      {renderCoverageBadge(stats)}
                    </div>
                  </div>
                  <div
                    className={`text-[11.5px] font-cinzel font-bold truncate mt-1 ${
                      active ? 'text-[#f2d08b]' : 'text-[#2c1a0e]'
                    }`}
                    title={sc.title || `Bloque ${idx + 1}`}
                  >
                    {sc.title || `Bloque ${idx + 1}`}
                  </div>
                  <div
                    className={`flex items-center justify-between gap-1 mt-0.5 text-[9.5px] ${
                      active ? 'text-[#c9a96e]' : 'text-[#6b4c2a]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {(sc.durationMin ?? sc.duration) ? <span>{sc.durationMin ?? sc.duration}m</span> : <span>-</span>}
                      {stats?.hasMap && (
                        <i className="ph-bold ph-map-trifold text-[#38bdf8]" title="Tiene plano asignado" />
                      )}
                      {outCount > 0 && (
                        <span className="inline-flex items-center gap-0.5" title="Salidas / portales">
                          <i className="ph-bold ph-door-open text-[9px]" />
                          {outCount}
                        </span>
                      )}
                    </span>

                    <span
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={e => e.stopPropagation()}
                    >
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => onMoveScene?.(sc.id, -1)}
                          className="p-0.5 rounded hover:bg-[#8b6914]/30"
                          title="Mover antes"
                        >
                          <i className="ph-bold ph-caret-left text-[10px]" />
                        </button>
                      )}
                      {idx < scenes.length - 1 && (
                        <button
                          type="button"
                          onClick={() => onMoveScene?.(sc.id, 1)}
                          className="p-0.5 rounded hover:bg-[#8b6914]/30"
                          title="Mover después"
                        >
                          <i className="ph-bold ph-caret-right text-[10px]" />
                        </button>
                      )}
                      {onDuplicateScene && (
                        <button
                          type="button"
                          onClick={() => onDuplicateScene(sc.id)}
                          className="p-0.5 rounded hover:bg-[#8b6914]/30"
                          title="Duplicar bloque"
                        >
                          <i className="ph-bold ph-copy text-[10px]" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteScene?.(sc.id)}
                        className="p-0.5 rounded hover:bg-[#7a1c1c]/30 text-[#ef4444]"
                        title="Eliminar bloque"
                      >
                        <i className="ph-bold ph-trash text-[10px]" />
                      </button>
                    </span>
                  </div>
                </div>
                {idx < scenes.length - 1 && (
                  <i className="ph-bold ph-arrow-right text-[11px] text-[#8b6914]/60 flex-shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-auto max-h-64 rounded-lg bg-[#16100b] border border-[#8b6914]/40 p-1 custom-scrollbar">
          <svg
            width={Math.max(400, diagramLayout.width)}
            height={Math.max(110, diagramLayout.height)}
            viewBox={`0 0 ${Math.max(400, diagramLayout.width)} ${Math.max(110, diagramLayout.height)}`}
            className="block"
          >
            <defs>
              <filter id="flowNodeShadow" x="-10%" y="-10%" width="120%" height="130%">
                <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.55" />
              </filter>
              <linearGradient id="flowGradActive" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3c2816" />
                <stop offset="100%" stopColor="#23160c" />
              </linearGradient>
              <linearGradient id="flowGradDone" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#163020" />
                <stop offset="100%" stopColor="#0e2015" />
              </linearGradient>
              <linearGradient id="flowGradPending" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a1d13" />
                <stop offset="100%" stopColor="#19110b" />
              </linearGradient>
              <marker id="flowArrowExit" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#d4a84b" />
              </marker>
              <marker id="flowArrowPortal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
              </marker>
            </defs>

            {/* Fallback sequential dashed connectors when no explicit edges exist */}
            {edges.length === 0 && scenes.map((sc, idx) => {
              if (idx >= scenes.length - 1) return null;
              const a = diagramLayout.positions.get(sc.id);
              const b = diagramLayout.positions.get(scenes[idx + 1].id);
              if (!a || !b) return null;
              const ax = a.x + a.w / 2;
              const ay = a.y + a.h / 2;
              const bx = b.x + b.w / 2;
              const by = b.y + b.h / 2;
              return (
                <line
                  key={`seq_${sc.id}`}
                  x1={ax}
                  y1={ay}
                  x2={bx}
                  y2={by}
                  stroke="#8b6914"
                  strokeOpacity="0.4"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              );
            })}

            {/* Explicit connections (exitSceneIds in gold, VTT portals in cyan) */}
            {edges.map((ed, i) => {
              const a = diagramLayout.positions.get(ed.from);
              const b = diagramLayout.positions.get(ed.to);
              if (!a || !b) return null;
              const x1 = a.x + a.w / 2;
              const y1 = a.y + a.h / 2;
              const x2 = b.x + b.w / 2;
              const y2 = b.y + b.h / 2;
              const dx = x2 - x1;
              const dy = y2 - y1;
              const cx = (x1 + x2) / 2 - dy * 0.14;
              const cy = (y1 + y2) / 2 + dx * 0.14;
              const isPortal = ed.kind === 'portal';
              return (
                <path
                  key={`ed_${i}_${ed.from}_${ed.to}_${ed.kind}`}
                  d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                  fill="none"
                  stroke={isPortal ? '#38bdf8' : '#d4a84b'}
                  strokeWidth={isPortal ? 2.2 : 1.8}
                  strokeDasharray={isPortal ? undefined : '5 4'}
                  strokeOpacity="0.9"
                  markerEnd={isPortal ? 'url(#flowArrowPortal)' : 'url(#flowArrowExit)'}
                />
              );
            })}

            {/* Block nodes */}
            {scenes.map((sc, idx) => {
              const p = diagramLayout.positions.get(sc.id);
              if (!p) return null;
              const active = sc.id === activeSceneId;
              const stats = blockStatsById[sc.id];
              const fill = active ? 'url(#flowGradActive)' : sc.done ? 'url(#flowGradDone)' : 'url(#flowGradPending)';
              const stroke = active ? '#f2c96d' : sc.done ? '#4ade80' : '#8b6914';
              const accent = active ? '#f2c96d' : sc.done ? '#4ade80' : '#b88b3a';
              const label = (sc.title || `Bloque ${idx + 1}`).slice(0, 22);
              const cov = stats && stats.total > 0 ? `${stats.placed}/${stats.total} en mapa` : 'Sin ubicar';
              return (
                <g
                  key={sc.id}
                  transform={`translate(${p.x}, ${p.y})`}
                  className="cursor-pointer"
                  filter="url(#flowNodeShadow)"
                  onClick={() => onSelectScene?.(sc.id)}
                >
                  <rect
                    width={p.w}
                    height={p.h}
                    rx="10"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={active ? 2.4 : 1.4}
                  />
                  <rect x="0.5" y="10" width="4" height={p.h - 20} rx="2" fill={accent} />
                  <rect x="8" y="8" width="26" height="16" rx="4" fill={active ? '#f2c96d' : '#3d2512'} />
                  <text
                    x="21"
                    y="19.5"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="bold"
                    fill={active ? '#1a0e05' : '#f2c96d'}
                  >
                    #{idx + 1}
                  </text>
                  <text x="174" y="19.5" textAnchor="end" fontSize="9.5" fill={stats?.hasMap ? '#38bdf8' : '#a68c64'}>
                    {(sc.durationMin ?? sc.duration) ? `${sc.durationMin ?? sc.duration}m` : ''}
                  </text>
                  <text x="10" y="39" fontSize="11.5" fontWeight="bold" fill="#f2e0b6">
                    {label}
                  </text>
                  <text x="10" y="55" fontSize="9.5" fill={stats && stats.total > 0 && stats.placed === stats.total ? '#86efac' : '#c9a96e'}>
                    {sc.done ? '✓ Jugado · ' : ''}{cov}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="flex items-center gap-3 px-2 py-1 text-[9.5px] text-[#c9a96e]">
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-0.5 bg-[#38bdf8] inline-block" /> Portal en mapa VTT
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-4 h-0.5 border-t border-dashed border-[#d4a84b] inline-block" /> Salida narrativa
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(SessionFlowGraph);

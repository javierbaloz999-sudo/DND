import { useEffect, useMemo, useRef, useState } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import OrnamentalEmblem from '../OrnamentalEmblem.jsx';
import { getLocalImage } from '../../utils/moduleImageStore.js';
import { wouldCreateCycle } from './VttPartyNavigation.jsx';

const NODE_W = 224;
const NODE_H = 148;
const COL_GAP = 84;
const ROW_GAP = 24;
const TREE_GAP = 48;
const PAD_X = 36;
const PAD_Y = 32;

const DEPTH_THEMES = [
  {
    outerBorder: '#a78bfa',
    outerGlow: 'rgba(167, 139, 250, 0.28)',
    ringBg: 'rgba(91, 33, 182, 0.25)',
    badgeBg: 'bg-[#5b21b6]/80 border-[#c4b5fd]/60 text-[#f3e8ff]',
    arrow: '#a78bfa',
  },
  {
    outerBorder: '#34d399',
    outerGlow: 'rgba(52, 211, 153, 0.24)',
    ringBg: 'rgba(6, 95, 70, 0.24)',
    badgeBg: 'bg-[#065f46]/80 border-[#6ee7b7]/55 text-[#d1fae5]',
    arrow: '#34d399',
  },
  {
    outerBorder: '#38bdf8',
    outerGlow: 'rgba(56, 189, 248, 0.24)',
    ringBg: 'rgba(12, 74, 110, 0.25)',
    badgeBg: 'bg-[#075985]/80 border-[#7dd3fc]/55 text-[#e0f2fe]',
    arrow: '#38bdf8',
  },
];

function getDepthTheme(depth, isMainScene) {
  if (isMainScene) {
    return {
      outerBorder: '#f59e0b',
      outerGlow: 'rgba(245, 158, 11, 0.32)',
      ringBg: 'rgba(120, 53, 15, 0.28)',
      badgeBg: 'bg-[#b45309]/90 border-[#fde68a]/70 text-[#fef3c7]',
      arrow: '#f59e0b',
    };
  }
  return DEPTH_THEMES[Math.min(depth, DEPTH_THEMES.length - 1)];
}

/**
 * Builds a clean horizontal orthogonal SVG path with rounded corners
 * from (x1, y1) to (x2, y2) via midX.
 */
function buildRoundedBranchPath(x1, y1, x2, y2, midX) {
  const dy = y2 - y1;
  if (Math.abs(dy) < 2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  const sign = dy > 0 ? 1 : -1;
  const r = Math.min(14, Math.abs(dy) / 2, Math.abs(midX - x1) - 2, Math.abs(x2 - midX) - 2);
  if (r < 2) {
    return `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  }
  return [
    `M ${x1} ${y1}`,
    `L ${midX - r} ${y1}`,
    `Q ${midX} ${y1} ${midX} ${y1 + sign * r}`,
    `L ${midX} ${y2 - sign * r}`,
    `Q ${midX} ${y2} ${midX + r} ${y2}`,
    `L ${x2} ${y2}`,
  ].join(' ');
}

/**
 * Graphical Horizontal Branch-Tree view for VTT "Modo Estructura".
 * Renders maps left-to-right with live map thumbnails, rounded orthogonal SVG connectors,
 * live PJ avatars, drag-and-drop reparenting, and 1-click portal/play/design actions.
 */
export default function VttSceneTreeView({
  allMaps = [],
  visibleMaps = [],
  hasSessionFilter = false,
  activeMapId = null,
  liveMapId = null,
  hubMapId = '',
  sceneTree = {},
  sceneMeta = {},
  musicMoods = [],
  descriptionResources = [],
  mapPinsStore = {},
  players = [],
  playerLocations = new Map(),
  onSetParent,
  onMakeMainScene,
  onAutodetectTree,
  onClearTree,
  onOpenMapInMode,
  onGoDesignParentPortal,
  onSavePortalLink,
  onUpdateSceneMeta,
  onImportNewMap,
}) {
  const [scope, setScope] = useState(hasSessionFilter ? 'session' : 'all');
  const [addingChildFor, setAddingChildFor] = useState(null);
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [treeZoom, setTreeZoom] = useState(1);
  const [thumbs, setThumbs] = useState({}); // mapId -> dataUrl / imageUrl
  const [linkEditor, setLinkEditor] = useState(null); // { parentMap, childMap }
  const fileInputRef = useRef(null);
  const importParentRef = useRef(null);

  const triggerImportMap = (parentId = null) => {
    importParentRef.current = parentId;
    setAddingChildFor(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const mapsPool = useMemo(() => {
    if (scope === 'session' && hasSessionFilter && visibleMaps.length > 0) {
      return visibleMaps;
    }
    return allMaps;
  }, [scope, hasSessionFilter, visibleMaps, allMaps]);

  // Load local image thumbnails for cards
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next = {};
      for (const m of mapsPool) {
        if (m.imageUrl) {
          next[m.id] = m.imageUrl;
        } else if (m.imageId) {
          try {
            const rec = await getLocalImage(m.imageId);
            if (rec?.dataUrl) next[m.id] = rec.dataUrl;
          } catch {
            // ignore
          }
        }
      }
      if (!cancelled) setThumbs(prev => ({ ...prev, ...next }));
    })();
    return () => { cancelled = true; };
  }, [mapsPool]);

  const mapById = useMemo(() => new Map(mapsPool.map(m => [m.id, m])), [mapsPool]);

  // Build tree structure & deterministic horizontal layout
  const layout = useMemo(() => {
    const byParent = new Map();
    const roots = [];

    for (const m of mapsPool) {
      const parentId = sceneTree[m.id];
      if (parentId && parentId !== m.id && mapById.has(parentId)) {
        if (!byParent.has(parentId)) byParent.set(parentId, []);
        byParent.get(parentId).push(m);
      } else {
        roots.push(m);
      }
    }

    // Sort roots: hubMapId first, then trees with children, then alphabetical
    roots.sort((a, b) => {
      if (a.id === hubMapId && b.id !== hubMapId) return -1;
      if (b.id === hubMapId && a.id !== hubMapId) return 1;
      const aHas = (byParent.get(a.id)?.length || 0) > 0 ? 1 : 0;
      const bHas = (byParent.get(b.id)?.length || 0) > 0 ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      return (a.title || '').localeCompare(b.title || '', 'es');
    });

    const nodes = [];
    const edges = [];
    const placed = new Set();
    let cursorY = PAD_Y;
    let maxDepth = 0;

    const placeSubtree = (map, depth, parentId) => {
      if (placed.has(map.id)) return null;
      placed.add(map.id);
      if (depth > maxDepth) maxDepth = depth;

      const kids = (byParent.get(map.id) || []).filter(c => !placed.has(c.id));
      const x = PAD_X + depth * (NODE_W + COL_GAP);
      let y;

      if (kids.length === 0) {
        y = cursorY;
        cursorY += NODE_H + ROW_GAP;
      } else {
        const childPositions = [];
        for (const kid of kids) {
          const pos = placeSubtree(kid, depth + 1, map.id);
          if (pos) childPositions.push(pos);
        }
        if (childPositions.length > 0) {
          const firstY = childPositions[0].y;
          const lastY = childPositions[childPositions.length - 1].y;
          y = (firstY + lastY) / 2;
        } else {
          y = cursorY;
          cursorY += NODE_H + ROW_GAP;
        }
      }

      const node = { map, depth, parentId, x, y, childCount: kids.length };
      nodes.push(node);
      return node;
    };

    const mainTrees = roots.filter(r => r.id === hubMapId || (byParent.get(r.id)?.length || 0) > 0);
    const orphanRoots = roots.filter(r => !mainTrees.includes(r));

    mainTrees.forEach((root, idx) => {
      if (idx > 0) cursorY += TREE_GAP - ROW_GAP;
      placeSubtree(root, 0, null);
    });

    if (orphanRoots.length > 0 && mainTrees.length > 0) {
      cursorY += TREE_GAP;
    }
    orphanRoots.forEach(root => {
      placeSubtree(root, 0, null);
    });

    const nodeById = new Map(nodes.map(n => [n.map.id, n]));
    for (const n of nodes) {
      if (n.parentId && nodeById.has(n.parentId)) {
        const p = nodeById.get(n.parentId);
        const parentPins = mapPinsStore[p.map.id] || [];
        const hasPortal = parentPins.some(pin => pin?.kind === 'portal' && pin.targetMapId === n.map.id);
        edges.push({
          id: `${p.map.id}->${n.map.id}`,
          from: p,
          to: n,
          hasPortal,
        });
      }
    }

    const canvasW = Math.max(760, PAD_X * 2 + (maxDepth + 1) * NODE_W + maxDepth * COL_GAP + 60);
    const canvasH = Math.max(460, cursorY + PAD_Y + 40);

    return { nodes, edges, canvasW, canvasH, hasHierarchy: edges.length > 0 };
  }, [mapsPool, sceneTree, mapById, hubMapId, mapPinsStore]);

  const handleDropOnNode = (targetParentId) => {
    if (!draggedId || draggedId === targetParentId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    if (!wouldCreateCycle(sceneTree, draggedId, targetParentId)) {
      onSetParent?.(draggedId, targetParentId);
    }
    setDraggedId(null);
    setDragOverId(null);
  };

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#0e0a13] ring-[3px] ring-inset ring-[#8b5cf6]/75 shadow-[inset_0_0_28px_rgba(139,92,246,0.18)] overflow-hidden">
      {/* Compact top toolbar */}
      <div className="px-4 py-2.5 bg-[#160f1f]/95 border-b border-[#8b5cf6]/35 flex items-center justify-between gap-3 flex-wrap flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <i className="ph-bold ph-git-branch text-[#a78bfa] text-base flex-shrink-0"></i>
          <div className="min-w-0">
            <div className="font-cinzel font-bold text-sm text-[#e9d5ff] leading-tight">
              Mapa de Estructura
            </div>
            <div className="text-[10.5px] text-[#c4b5fd]/75 truncate">
              Arrastra una tarjeta sobre otra para conectarla en rama · Clic en <strong className="text-[#e9d5ff]">+</strong> para colgar una sub-escena
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasSessionFilter && (
            <div className="inline-flex rounded-lg border border-[#8b5cf6]/45 bg-[#120b1a] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setScope('session')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  scope === 'session' ? 'bg-[#7c3aed] text-white' : 'text-[#c4b5fd] hover:text-white'
                }`}
              >
                Sesión ({visibleMaps.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  scope === 'all' ? 'bg-[#7c3aed] text-white' : 'text-[#c4b5fd] hover:text-white'
                }`}
              >
                Todos ({allMaps.length})
              </button>
            </div>
          )}

          {/* Zoom controls */}
          <div className="inline-flex items-center rounded-lg border border-[#8b5cf6]/40 bg-[#120b1a] p-0.5 text-[11px] font-bold text-[#ddd6fe]">
            <button
              type="button"
              onClick={() => setTreeZoom(z => Math.max(0.55, +(z - 0.1).toFixed(2)))}
              title="Alejar diagrama"
              className="px-1.5 py-0.5 rounded hover:bg-[#2c1d40]"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setTreeZoom(1)}
              title="Restablecer zoom"
              className="px-1.5 py-0.5 rounded hover:bg-[#2c1d40] font-mono text-[10px]"
            >
              {Math.round(treeZoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setTreeZoom(z => Math.min(1.4, +(z + 0.1).toFixed(2)))}
              title="Acercar diagrama"
              className="px-1.5 py-0.5 rounded hover:bg-[#2c1d40]"
            >
              +
            </button>
          </div>

          {onImportNewMap && (
            <button
              type="button"
              onClick={() => triggerImportMap(null)}
              title="Importar una nueva imagen de mapa directamente al módulo"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#16a34a] hover:bg-[#15803d] border border-[#4ade80]/60 text-white text-xs font-bold transition-colors shadow"
            >
              <i className="ph-bold ph-upload-simple text-xs"></i>
              <span>Nuevo mapa</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAutodetectTree}
            title="Generar ramas automáticamente a partir de los Portales existentes"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#5b21b6] hover:bg-[#6d28d9] border border-[#a78bfa]/60 text-white text-xs font-bold transition-colors shadow"
          >
            <i className="ph-bold ph-sparkle text-xs"></i>
            <span>Autodetectar</span>
          </button>

          {layout.hasHierarchy && (
            <button
              type="button"
              onClick={onClearTree}
              title="Quitar todas las ramas y devolver todos los mapas a raíz"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#7a1c1c]/80 border border-[#8b6914]/45 text-[#fca5a5] hover:text-white text-xs font-bold transition-colors"
            >
              <i className="ph-bold ph-trash text-xs"></i>
              <span className="hidden sm:inline">Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable dotted-grid mind-map canvas */}
      <div
        className="flex-1 min-h-0 overflow-auto custom-scrollbar relative"
        style={{
          backgroundImage: 'radial-gradient(rgba(167, 139, 250, 0.16) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
        onClick={() => setAddingChildFor(null)}
        onDragOver={e => {
          if (draggedId && sceneTree[draggedId]) e.preventDefault();
        }}
        onDrop={e => {
          if (draggedId && sceneTree[draggedId]) {
            e.preventDefault();
            onSetParent?.(draggedId, '');
          }
          setDraggedId(null);
          setDragOverId(null);
        }}
      >
        {mapsPool.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
            <OrnamentalEmblem kind="compass" size={72} className="opacity-80" />
            <p className="font-cinzel font-bold text-sm text-[#e9d5ff]">No hay mapas disponibles</p>
            <p className="text-xs text-[#c4b5fd]/75">
              Usa <strong>Nuevo mapa</strong> arriba o crea mapas en Módulos &gt; Recursos para conectarlos visualmente aquí.
            </p>
          </div>
        ) : (
          <div
            style={{
              width: `${layout.canvasW * treeZoom}px`,
              height: `${layout.canvasH * treeZoom}px`,
              position: 'relative',
            }}
          >
            <div
              style={{
                width: `${layout.canvasW}px`,
                height: `${layout.canvasH}px`,
                transform: `scale(${treeZoom})`,
                transformOrigin: '0 0',
                position: 'relative',
              }}
            >
              {/* Orthogonal rounded SVG branch connectors */}
              <svg
                width={layout.canvasW}
                height={layout.canvasH}
                className="absolute inset-0 pointer-events-none"
              >
                {layout.edges.map(edge => {
                  const x1 = edge.from.x + NODE_W;
                  const y1 = edge.from.y + NODE_H / 2;
                  const x2 = edge.to.x - 9;
                  const y2 = edge.to.y + NODE_H / 2;
                  const midX = x1 + COL_GAP * 0.48;
                  const d = buildRoundedBranchPath(x1, y1, x2, y2, midX);
                  const toTheme = getDepthTheme(edge.to.depth, false);
                  const strokeColor = edge.hasPortal ? toTheme.arrow : '#f59e0b';

                  return (
                    <g key={edge.id}>
                      {/* Subtle glow under line */}
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={edge.hasPortal ? 5 : 3}
                        strokeOpacity={0.14}
                        strokeLinecap="round"
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={2.25}
                        strokeDasharray={edge.hasPortal ? undefined : '6 4'}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {/* Clean arrowhead pointing into child card */}
                      <polygon
                        points={`${x2 + 8},${y2} ${x2 - 1},${y2 - 5} ${x2 - 1},${y2 + 5}`}
                        fill={strokeColor}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Visual Map Cards */}
              {layout.nodes.map(node => {
                const { map, depth, parentId, x, y } = node;
                const isMainScene = Boolean(hubMapId && hubMapId === map.id && depth === 0);
                const isSelected = map.id === activeMapId;
                const isLive = map.id === liveMapId;
                const theme = getDepthTheme(depth, isMainScene);
                const thumbSrc = thumbs[map.id] || '';
                const playersHere = players.filter(p => playerLocations?.get?.(p.id)?.mapId === map.id);
                const hasPortal = parentId
                  ? (mapPinsStore[parentId] || []).some(pin => pin?.kind === 'portal' && pin.targetMapId === map.id)
                  : false;
                const meta = sceneMeta[map.id] || {};
                const assignedMood = meta.moodId ? musicMoods.find(m => m.id === meta.moodId) : null;
                const assignedDesc = meta.descriptionResourceId
                  ? descriptionResources.find(r => r.id === meta.descriptionResourceId)
                  : null;
                const isDropTarget =
                  dragOverId === map.id &&
                  draggedId &&
                  draggedId !== map.id &&
                  !wouldCreateCycle(sceneTree, draggedId, map.id);

                const candidateChildren = mapsPool.filter(
                  cand => cand.id !== map.id && sceneTree[cand.id] !== map.id && !wouldCreateCycle(sceneTree, cand.id, map.id)
                );

                return (
                  <div
                    key={map.id}
                    draggable
                    onClick={e => e.stopPropagation()}
                    onDragStart={e => {
                      e.stopPropagation();
                      setDraggedId(map.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragOver={e => {
                      if (!draggedId || draggedId === map.id) return;
                      if (wouldCreateCycle(sceneTree, draggedId, map.id)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      if (dragOverId !== map.id) setDragOverId(map.id);
                    }}
                    onDragLeave={e => {
                      e.stopPropagation();
                      if (dragOverId === map.id) setDragOverId(null);
                    }}
                    onDrop={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropOnNode(map.id);
                    }}
                    style={{
                      position: 'absolute',
                      left: `${x}px`,
                      top: `${y}px`,
                      width: `${NODE_W}px`,
                      height: `${NODE_H}px`,
                      boxShadow: isDropTarget
                        ? `0 0 0 3px #c4b5fd, 0 0 28px rgba(167, 139, 250, 0.55)`
                        : `0 0 0 4px ${theme.ringBg}, 0 10px 24px -6px rgba(0,0,0,0.7), 0 0 18px ${theme.outerGlow}`,
                      borderColor: isDropTarget ? '#e9d5ff' : theme.outerBorder,
                    }}
                    className={`group rounded-2xl border-2 bg-[#1c130d] transition-transform cursor-grab active:cursor-grabbing flex flex-col overflow-visible ${
                      isDropTarget ? 'scale-[1.04] z-30' : addingChildFor === map.id ? 'z-30' : 'z-10 hover:z-20'
                    }`}
                  >
                    {/* Map Thumbnail Header */}
                    <div className="relative h-[74px] w-full rounded-t-[14px] overflow-hidden bg-[#120b07] flex-shrink-0">
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={map.title}
                          draggable={false}
                          className="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#8b6914]/50">
                          <i className="ph-bold ph-map-trifold text-2xl"></i>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#1c130d] via-transparent to-black/45" />

                      {/* Top-left status pill */}
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                        {isMainScene && (
                          <span className={`text-[8.5px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full border shadow ${theme.badgeBg}`}>
                            🏛️ Principal
                          </span>
                        )}
                        {isLive && (
                          <span className="inline-flex items-center gap-1 text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#14532d]/90 border border-[#4ade80]/70 text-white shadow">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse"></span>
                            En vivo
                          </span>
                        )}
                        {!isMainScene && !isLive && isSelected && (
                          <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#2c1a0e]/90 border border-[#d4a84b]/70 text-[#f2d08b]">
                            Activa
                          </span>
                        )}
                      </div>

                      {/* Top-right portal status badge — opens side-by-side Waypoint Editor */}
                      {parentId && (
                        <div className="absolute top-1.5 right-1.5">
                          {hasPortal ? (
                            <button
                              type="button"
                              onClick={() => {
                                const parentMap = mapById.get(parentId);
                                if (parentMap && onSavePortalLink) {
                                  setLinkEditor({ parentMap, childMap: map });
                                }
                              }}
                              title="Portal conectado · Clic para redefinir puntos de entrada y salida lado a lado"
                              className="inline-flex items-center gap-0.5 text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#0c4a6e]/92 hover:bg-[#0284c7] border border-[#38bdf8]/70 text-[#e0f2fe] shadow transition-colors cursor-pointer"
                            >
                              <i className="ph-bold ph-door-open text-[9px]"></i>
                              Portal
                              <i className="ph-bold ph-pencil-simple text-[8px] opacity-80 ml-0.5"></i>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                const parentMap = mapById.get(parentId);
                                if (parentMap && onSavePortalLink) {
                                  setLinkEditor({ parentMap, childMap: map });
                                } else {
                                  onGoDesignParentPortal?.(parentId);
                                }
                              }}
                              title="Definir waypoints de ida y vuelta entre ambos mapas lado a lado"
                              className="inline-flex items-center gap-0.5 text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#78350f]/95 hover:bg-[#b45309] border border-[#fbbf24]/70 text-[#fef3c7] shadow transition-colors cursor-pointer"
                            >
                              <i className="ph-bold ph-crosshair text-[9px]"></i>
                              + Portal
                            </button>
                          )}
                        </div>
                      )}

                      {/* Live PJ avatars overlapping bottom-left of thumbnail */}
                      {playersHere.length > 0 && (
                        <div className="absolute bottom-1 left-1.5 flex items-center -space-x-1.5">
                          {playersHere.slice(0, 5).map(pj => (
                            <div
                              key={pj.id}
                              title={`${pj.name} está aquí`}
                              className="rounded-full overflow-hidden border border-[#38bdf8] bg-[#140d07] shadow"
                            >
                              <TokenAvatar
                                name={pj.name}
                                type="player"
                                token={pj.token}
                                tokenFrame={pj.tokenFrame}
                                tokenMode={pj.tokenMode}
                                size="xs"
                              />
                            </div>
                          ))}
                          {playersHere.length > 5 && (
                            <span className="w-5 h-5 rounded-full bg-[#0c4a6e] border border-[#38bdf8] text-[8px] font-black text-white flex items-center justify-center">
                              +{playersHere.length - 5}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                      {/* Card Body: Title + Compact Action Row */}
                    <div className="px-2.5 py-2 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <div
                          className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate leading-snug"
                          title={map.title || 'Mapa sin título'}
                        >
                          {map.title || 'Mapa sin título'}
                        </div>
                        {(assignedMood || assignedDesc) && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {assignedMood && (
                              <span
                                title={`Música de escena: ${assignedMood.label}`}
                                className="text-[10px] text-[#86efac]"
                              >
                                <i className="ph-bold ph-music-notes"></i>
                              </span>
                            )}
                            {assignedDesc && (
                              <span
                                title={`Descripción vinculada: ${assignedDesc.title}`}
                                className="text-[10px] text-[#fde68a]"
                              >
                                <i className="ph-bold ph-scroll"></i>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenMapInMode?.(map.id, 'play')}
                            title="Abrir este mapa en Modo Jugar"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#16a34a]/85 hover:bg-[#16a34a] text-white text-[10px] font-bold transition-colors"
                          >
                            <i className="ph-bold ph-play-circle text-[11px]"></i>
                            <span>Abrir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMapInMode?.(map.id, 'design')}
                            title="Editar este mapa en Modo Diseño"
                            className="p-1 rounded-md bg-[#2c1a0e] hover:bg-[#b45309] border border-[#f59e0b]/45 text-[#fde68a] hover:text-white transition-colors"
                          >
                            <i className="ph-bold ph-wrench text-[11px]"></i>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {!isMainScene && onMakeMainScene && (
                            <button
                              type="button"
                              onClick={() => onMakeMainScene(map.id)}
                              title="Hacer Escena Principal (raíz)"
                              className="p-1 rounded-md bg-[#2c1a0e] hover:bg-[#b45309] border border-[#f59e0b]/40 text-[#fde68a] hover:text-white transition-colors"
                            >
                              <i className="ph-bold ph-buildings text-[11px]"></i>
                            </button>
                          )}
                          {parentId && (
                            <button
                              type="button"
                              onClick={() => onSetParent?.(map.id, '')}
                              title="Desconectar rama (subir a raíz)"
                              className="p-1 rounded-md bg-[#2c1a0e] hover:bg-[#7a1c1c] border border-[#8b6914]/40 text-[#c9a96e] hover:text-white transition-colors"
                            >
                              <i className="ph-bold ph-link-break text-[11px]"></i>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right-edge "+" connector button to hang a sub-scene or import a new map */}
                    {(candidateChildren.length > 0 || onImportNewMap) && (
                      <button
                        type="button"
                        onClick={() => setAddingChildFor(cur => (cur === map.id ? null : map.id))}
                        title="Conectar sub-escena existente o importar un nuevo mapa debajo de este"
                        className={`absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 flex items-center justify-center shadow-lg transition-all ${
                          addingChildFor === map.id
                            ? 'bg-[#7c3aed] border-[#e9d5ff] text-white scale-110'
                            : 'bg-[#1c130d] hover:bg-[#6d28d9] border-[#a78bfa]/80 text-[#ddd6fe] hover:text-white hover:scale-110'
                        }`}
                      >
                        <i className="ph-bold ph-plus text-xs"></i>
                      </button>
                    )}

                    {/* Floating popover to pick a child map or import a brand-new map */}
                    {addingChildFor === map.id && (
                      <div
                        className="absolute left-full top-1/2 -translate-y-1/2 ml-5 w-56 rounded-xl bg-[#181022]/98 border-2 border-[#a78bfa]/75 shadow-2xl p-2 z-50 backdrop-blur-md"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#c4b5fd] px-1.5 pb-1.5 flex items-center justify-between">
                          <span>Conectar sub-escena</span>
                          <button
                            type="button"
                            onClick={() => setAddingChildFor(null)}
                            className="text-[#a08060] hover:text-white"
                          >
                            <i className="ph-bold ph-x text-[10px]"></i>
                          </button>
                        </div>

                        {onImportNewMap && (
                          <button
                            type="button"
                            onClick={() => triggerImportMap(map.id)}
                            className="w-full flex items-center gap-1.5 px-2.5 py-1.5 mb-1.5 rounded-lg bg-[#16a34a]/85 hover:bg-[#16a34a] border border-[#4ade80]/60 text-left text-[11px] font-bold text-white transition-colors shadow-sm"
                          >
                            <i className="ph-bold ph-upload-simple text-xs flex-shrink-0"></i>
                            <span className="truncate">Nuevo mapa (importar…)</span>
                          </button>
                        )}

                        {candidateChildren.length > 0 && (
                          <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
                            {candidateChildren.map(cand => (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => {
                                  onSetParent?.(cand.id, map.id);
                                  setAddingChildFor(null);
                                }}
                                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#241736] hover:bg-[#5b21b6] border border-[#8b5cf6]/35 text-left text-[11px] font-bold text-[#f2e0b6] transition-colors"
                              >
                                <i className="ph-bold ph-arrow-bend-down-right text-xs text-[#a78bfa] flex-shrink-0"></i>
                                <span className="truncate">{cand.title || 'Mapa'}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Legend footer */}
      <div className="px-4 py-1.5 bg-[#140d1c]/95 border-t border-[#8b5cf6]/25 text-[10.5px] text-[#c4b5fd]/75 flex items-center justify-between gap-3 flex-wrap flex-shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[#34d399] inline-block"></span>
            <span>Conexión con Portal (clic en «Portal» para editar waypoints)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-[#f59e0b] inline-block"></span>
            <span>Sin portal aún (clic en «+ Portal» para definirlo)</span>
          </span>
        </div>
        <span className="text-[10px] opacity-80">
          Suelta una tarjeta en el fondo vacío para subirla a raíz
        </span>
      </div>

      {/* Hidden file input for importing a new map image directly from Structure mode */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file && onImportNewMap) {
            onImportNewMap(file, importParentRef.current);
          }
          e.target.value = '';
        }}
      />

      {/* Side-by-Side Portal Waypoint Editor Modal */}
      {linkEditor && (
        <VttPortalLinkModal
          parentMap={linkEditor.parentMap}
          childMap={linkEditor.childMap}
          parentThumb={thumbs[linkEditor.parentMap.id] || ''}
          childThumb={thumbs[linkEditor.childMap.id] || ''}
          parentPins={mapPinsStore[linkEditor.parentMap.id] || []}
          childPins={mapPinsStore[linkEditor.childMap.id] || []}
          parentMeta={sceneMeta[linkEditor.parentMap.id] || {}}
          childMeta={sceneMeta[linkEditor.childMap.id] || {}}
          musicMoods={musicMoods}
          descriptionResources={descriptionResources}
          onSave={(payload) => {
            onSavePortalLink?.(linkEditor.parentMap.id, linkEditor.childMap.id, payload);
            if (onUpdateSceneMeta) {
              onUpdateSceneMeta(linkEditor.parentMap.id, {
                moodId: payload.parentMoodId || '',
                descriptionResourceId: payload.parentDescId || '',
              });
              onUpdateSceneMeta(linkEditor.childMap.id, {
                moodId: payload.childMoodId || '',
                descriptionResourceId: payload.childDescId || '',
              });
            }
            setLinkEditor(null);
          }}
          onClose={() => setLinkEditor(null)}
        />
      )}
    </div>
  );
}

/**
 * Dual-map side-by-side modal for placing/redefining the exact entry & exit waypoints
 * between a parent scene and a child scene in 2 clicks.
 */
function VttPortalLinkModal({
  parentMap,
  childMap,
  parentThumb = '',
  childThumb = '',
  parentPins = [],
  childPins = [],
  parentMeta = {},
  childMeta = {},
  musicMoods = [],
  descriptionResources = [],
  onSave,
  onClose,
}) {
  const existingOut = parentPins.find(p => p?.kind === 'portal' && p.targetMapId === childMap.id) || null;
  const existingBack = childPins.find(p => p?.kind === 'portal' && p.targetMapId === parentMap.id) || null;

  const [fromPt, setFromPt] = useState({
    x: typeof existingOut?.x === 'number' ? existingOut.x : 0.5,
    y: typeof existingOut?.y === 'number' ? existingOut.y : 0.5,
  });
  const [toPt, setToPt] = useState({
    x: typeof existingOut?.spawnX === 'number'
      ? existingOut.spawnX
      : (typeof existingBack?.x === 'number' ? existingBack.x : 0.5),
    y: typeof existingOut?.spawnY === 'number'
      ? existingOut.spawnY
      : (typeof existingBack?.y === 'number' ? existingBack.y : 0.5),
  });
  const [label, setLabel] = useState(existingOut?.label || childMap.title || 'Ir a escena');
  const [bidirectional, setBidirectional] = useState(true);
  const [draggingSide, setDraggingSide] = useState(null); // 'from' | 'to' | null
  const [showAtmosphere, setShowAtmosphere] = useState(
    Boolean(parentMeta?.moodId || childMeta?.moodId || parentMeta?.descriptionResourceId || childMeta?.descriptionResourceId)
  );
  const [parentMoodId, setParentMoodId] = useState(parentMeta?.moodId || '');
  const [childMoodId, setChildMoodId] = useState(childMeta?.moodId || '');
  const [parentDescId, setParentDescId] = useState(parentMeta?.descriptionResourceId || '');
  const [childDescId, setChildDescId] = useState(childMeta?.descriptionResourceId || '');

  const updatePointFromEvent = (e, side) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0.02, Math.min(0.98, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.02, Math.min(0.98, (e.clientY - rect.top) / rect.height));
    if (side === 'from') setFromPt({ x, y });
    else setToPt({ x, y });
  };

  const renderMapPicker = (side, mapObj, imgSrc, pt, accentColor, badgeText, otherPins) => (
    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: accentColor }}
          />
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
            {mapObj.title || 'Mapa'}
          </span>
        </div>
        <span className="text-[10px] font-mono text-[#c9a96e] flex-shrink-0">
          {badgeText} · {Math.round(pt.x * 100)}%, {Math.round(pt.y * 100)}%
        </span>
      </div>

      <div
        className="relative rounded-xl border-2 bg-[#0d0906] overflow-hidden select-none cursor-crosshair flex items-center justify-center aspect-[16/10]"
        style={{ borderColor: `${accentColor}99` }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setDraggingSide(side);
          updatePointFromEvent(e, side);
        }}
        onPointerMove={e => {
          if (draggingSide === side) updatePointFromEvent(e, side);
        }}
        onPointerUp={() => setDraggingSide(null)}
        onPointerCancel={() => setDraggingSide(null)}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={mapObj.title}
            draggable={false}
            className="w-full h-full object-fill pointer-events-none"
          />
        ) : (
          <div className="text-xs text-[#a08060] flex flex-col items-center gap-1">
            <i className="ph-bold ph-map-trifold text-2xl opacity-50"></i>
            <span>Sin vista previa</span>
          </div>
        )}

        {/* Other existing portals on this map shown faintly for spatial reference */}
        {otherPins.map(p => (
          <div
            key={p.id}
            style={{
              position: 'absolute',
              left: `${(p.x ?? 0.5) * 100}%`,
              top: `${(p.y ?? 0.5) * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            title={p.label}
            className="pointer-events-none w-4 h-4 rounded-full bg-[#140d07]/80 border border-white/40 flex items-center justify-center opacity-55"
          >
            <i className="ph-bold ph-door-open text-[8px] text-white/80"></i>
          </div>
        ))}

        {/* Active Waypoint Pin (clickable & draggable) */}
        <div
          style={{
            position: 'absolute',
            left: `${pt.x * 100}%`,
            top: `${pt.y * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-none flex flex-col items-center"
        >
          <span
            className="w-9 h-9 rounded-full border-2 flex items-center justify-center shadow-2xl animate-pulse"
            style={{
              backgroundColor: 'rgba(14, 10, 19, 0.88)',
              borderColor: accentColor,
              boxShadow: `0 0 18px ${accentColor}`,
            }}
          >
            <i className="ph-bold ph-door-open text-base" style={{ color: accentColor }}></i>
          </span>
        </div>
      </div>
      <div className="text-[10px] text-[#a08060] text-center">
        Haz clic o arrastra sobre el mapa para colocar el punto exacto
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-[#181020] border-2 border-[#a78bfa]/75 text-[#f2e0b6] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#241633] border-b border-[#8b5cf6]/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-arrows-left-right text-[#a78bfa] text-lg flex-shrink-0"></i>
            <div className="min-w-0">
              <div className="font-cinzel font-bold text-sm text-[#f3e8ff] truncate">
                Definir Waypoints: {parentMap.title} ↔ {childMap.title}
              </div>
              <div className="text-[10.5px] text-[#c4b5fd]">
                Coloca dónde está la entrada en <strong>{parentMap.title}</strong> y dónde aparecen los PJs al llegar a <strong>{childMap.title}</strong>.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#c4b5fd] hover:text-white rounded"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        {/* Side-by-side Dual Map Pickers */}
        <div className="p-4 flex flex-col md:flex-row items-stretch gap-4 overflow-y-auto custom-scrollbar">
          {renderMapPicker(
            'from',
            parentMap,
            parentThumb,
            fromPt,
            '#f59e0b',
            'Origen (puerta)',
            parentPins.filter(p => p?.kind === 'portal' && p.id !== existingOut?.id)
          )}

          <div className="hidden md:flex flex-col items-center justify-center px-1 text-[#a78bfa]">
            <i className="ph-bold ph-arrow-fat-lines-right text-2xl"></i>
          </div>

          {renderMapPicker(
            'to',
            childMap,
            childThumb,
            toPt,
            '#38bdf8',
            'Llegada (spawn)',
            childPins.filter(p => p?.kind === 'portal' && p.id !== existingBack?.id)
          )}
        </div>

        {/* Expandable Mood (Spotify) & Linked Module Description panel for both maps */}
        <div className="px-4 pb-2">
          <button
            type="button"
            onClick={() => setShowAtmosphere(v => !v)}
            className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#211530] hover:bg-[#2b1c3e] border border-[#8b5cf6]/40 text-xs font-bold text-[#e9d5ff] transition-colors"
          >
            <span className="flex items-center gap-2">
              <i className="ph-bold ph-music-notes text-[#86efac]"></i>
              <span>Ambiente (Música Spotify y Descripción vinculada)</span>
            </span>
            <i className={`ph-bold ${showAtmosphere ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#c4b5fd]`}></i>
          </button>

          {showAtmosphere && (
            <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-[#140d1d] border border-[#8b5cf6]/30 text-xs">
              {/* Parent scene atmosphere */}
              <div className="space-y-2">
                <div className="text-[10.5px] font-cinzel font-bold text-[#fde68a] truncate">
                  {parentMap.title} (Origen)
                </div>
                <div>
                  <label className="block text-[9.5px] uppercase tracking-wider text-[#c4b5fd]/80 mb-0.5">
                    Música / Mood Spotify
                  </label>
                  <select
                    value={parentMoodId}
                    onChange={e => setParentMoodId(e.target.value)}
                    className="w-full bg-[#1e1428] border border-[#8b5cf6]/40 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#a78bfa]"
                  >
                    <option value="">— Sin cambio automático —</option>
                    {musicMoods.map(m => (
                      <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {m.icon ? `${m.icon} ` : ''}{m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9.5px] uppercase tracking-wider text-[#c4b5fd]/80 mb-0.5">
                    Descripción vinculada (Módulo)
                  </label>
                  <select
                    value={parentDescId}
                    onChange={e => setParentDescId(e.target.value)}
                    className="w-full bg-[#1e1428] border border-[#8b5cf6]/40 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#a78bfa]"
                  >
                    <option value="">— Ninguna —</option>
                    {descriptionResources.map(r => (
                      <option key={r.id} value={r.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {r.title || 'Descripción'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Child scene atmosphere */}
              <div className="space-y-2">
                <div className="text-[10.5px] font-cinzel font-bold text-[#7dd3fc] truncate">
                  {childMap.title} (Destino)
                </div>
                <div>
                  <label className="block text-[9.5px] uppercase tracking-wider text-[#c4b5fd]/80 mb-0.5">
                    Música / Mood Spotify
                  </label>
                  <select
                    value={childMoodId}
                    onChange={e => setChildMoodId(e.target.value)}
                    className="w-full bg-[#1e1428] border border-[#8b5cf6]/40 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#a78bfa]"
                  >
                    <option value="">— Sin cambio automático —</option>
                    {musicMoods.map(m => (
                      <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {m.icon ? `${m.icon} ` : ''}{m.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[9.5px] uppercase tracking-wider text-[#c4b5fd]/80 mb-0.5">
                    Descripción vinculada (Módulo)
                  </label>
                  <select
                    value={childDescId}
                    onChange={e => setChildDescId(e.target.value)}
                    className="w-full bg-[#1e1428] border border-[#8b5cf6]/40 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#a78bfa]"
                  >
                    <option value="">— Ninguna —</option>
                    {descriptionResources.map(r => (
                      <option key={r.id} value={r.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {r.title || 'Descripción'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Controls & Save Footer */}
        <div className="px-4 py-3 bg-[#120b18] border-t border-[#8b5cf6]/35 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap flex-1 min-w-[220px]">
            <input
              type="text"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder="Etiqueta del portal..."
              className="bg-[#1c1324] border border-[#8b5cf6]/50 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#f2e0b6] placeholder-[#a08060] focus:outline-none focus:border-[#c4b5fd] w-48"
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#e9d5ff] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={bidirectional}
                onChange={e => setBidirectional(e.target.checked)}
                className="accent-[#8b5cf6] rounded"
              />
              <span>Crear / actualizar puerta de regreso (ida y vuelta)</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-xs font-bold text-[#c9a96e]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                onSave({
                  fromX: fromPt.x,
                  fromY: fromPt.y,
                  toX: toPt.x,
                  toY: toPt.y,
                  label: label.trim() || childMap.title || 'Ir a escena',
                  bidirectional,
                  parentMoodId,
                  childMoodId,
                  parentDescId,
                  childDescId,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-bold shadow transition-colors"
            >
              <i className="ph-bold ph-check-circle text-sm"></i>
              <span>Guardar Waypoints</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

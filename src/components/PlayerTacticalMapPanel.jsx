import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  measureMapDistance,
  measureMovementWithTerrain,
  formatScaleLabel,
  fitRectToBounds,
  getTokenDiameterPx,
  snapPointToGrid,
  cellKey,
} from '../utils/mapGrid.js';
import { computeCroppedStageMetrics } from './modules/MapCanvasView.jsx';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import {
  AREA_TOOLS,
  TacticalCellLayersSvg,
  SpellAreaOverlaySvg,
} from './TacticalOverlaysSvg.jsx';

const ZERO_SPEED_CONDS = ['Apresado', 'Inmovilizado', 'Paralizado', 'Aturdido', 'Petrificado', 'Inconsciente'];

function measureToFeet(measure, grid) {
  if (!measure) return 0;
  const unit = grid?.scaleUnit || 'ft';
  const val = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const cells = Number(measure.cells) || 0;
  if (unit === 'ft') return cells * val;
  if (unit === 'm') return (cells * val) / 0.3; // 1.5 m = 5 ft
  if (unit === 'casillas') return cells * 5;
  // World-scale maps (mi / km) don't enforce tactical 30ft combat speed
  return null;
}

const TYPE_RING = {
  player:  { border: '#38bdf8', bg: '#0c4a6e', text: '#e0f2fe' },
  enemy:   { border: '#ef4444', bg: '#7f1d1d', text: '#fee2e2' },
  boss:    { border: '#c084fc', bg: '#4c1d95', text: '#f3e8ff' },
  neutral: { border: '#d4a84b', bg: '#5c3317', text: '#fef3c7' },
};

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Player-side Live Tactical Map Viewer.
 * - Strictly respects Fog-of-War: only renders tokens published by the DM
 *   (hidden ambush enemies are absent) and never displays enemy HP.
 * - When `tacticalBoard.allowPlayerMove` is true, allows the player to drag
 *   ONLY their own token with smooth 1:1 tracking, ghost snap preview & live distance.
 */
export default function PlayerTacticalMapPanel({
  tacticalBoard,
  myCreatureId,
  mySpeedFt = 30,
  myConditions = [],
  myExhaustionLevel = 1,
  partyInfo = [],
  enemies = [],
  round = 1,
  turnIndex = -1,
  activeCreatureId = null,
  activeGroupId = null,
  onMoveMyToken = null,
}) {
  const [distanceUnit] = useDistanceUnit();
  const [fullscreen, setFullscreen] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [mapLocked, setMapLocked] = useState(true);
  const [tool, setTool] = useState('move'); // 'move' | 'ruler' | 'circle' | 'cone' | 'cube' | 'ray'
  const [openMenu, setOpenMenu] = useState(null); // null | 'measure' | 'view'
  const menuBarRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [ruler, setRuler] = useState(null);
  const [draggingSelf, setDraggingSelf] = useState(null); // { tokenId, startX, startY, rawX, rawY, curX, curY, size }
  const [optimisticPositions, setOptimisticPositions] = useState({}); // { [tokenId]: { x, y } }
  const [movedByToken, setMovedByToken] = useState({}); // { [tokenId]: ft }
  const [dashedByToken, setDashedByToken] = useState({}); // { [tokenId]: bool }

  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [availSize, setAvailSize] = useState({ w: 0, h: 0 });
  const viewportRef = useRef(null);
  const mapBoxRef = useRef(null);
  const panDragRef = useRef(null);

  const cfg = useMemo(() => normalizeMapConfig(tacticalBoard?.mapConfig), [tacticalBoard?.mapConfig]);

  useEffect(() => {
    setNatSize({ w: 0, h: 0 });
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRuler(null);
    setDraggingSelf(null);
    setOptimisticPositions({});
  }, [tacticalBoard?.mapId, tacticalBoard?.imageUrl]);

  // Clear optimistic positions once Firestore echoes updated tokens
  useEffect(() => {
    setOptimisticPositions({});
  }, [tacticalBoard?.updatedAt]);

  // Reset per-turn movement budgets whenever combat turn or round advances
  useEffect(() => {
    setMovedByToken({});
    setDashedByToken({});
  }, [round, turnIndex, activeCreatureId, activeGroupId]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setAvailSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fullscreen]);

  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpenMenu(null); };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFullscreen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  const metrics = useMemo(
    () => computeCroppedStageMetrics(natSize.w, natSize.h, cfg),
    [natSize.w, natSize.h, cfg]
  );

  const refW = 1000;
  const refH = useMemo(() => {
    const h = refW / (metrics.aspect || 1);
    return Number.isFinite(h) && h > 10 ? h : 562.5;
  }, [metrics.aspect]);

  const fittedBox = useMemo(() => {
    const maxW = Math.max(240, (availSize.w || 680) - 16);
    const maxH = Math.max(200, (availSize.h || (fullscreen ? 620 : 420)) - 16);
    return fitRectToBounds(maxW, maxH, metrics.aspect);
  }, [availSize.w, availSize.h, metrics.aspect, fullscreen]);

  const effectiveGrid = showGrid && cfg.grid.type !== 'none' ? cfg.grid : null;
  const gridGeom = useMemo(
    () => (effectiveGrid ? buildGridGeometry(effectiveGrid, refW, refH) : null),
    [effectiveGrid, refW, refH]
  );

  const clientToNorm = useCallback((clientX, clientY) => {
    const el = mapBoxRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0.005, Math.min(0.995, (clientX - rect.left) / rect.width)),
      y: Math.max(0.005, Math.min(0.995, (clientY - rect.top) / rect.height)),
    };
  }, []);

  const inCombat = typeof turnIndex === 'number' && turnIndex >= 0;
  const isTacticalScale = ['ft', 'm', 'casillas'].includes(cfg.grid?.scaleUnit || 'ft') && cfg.grid?.type !== 'none';

  // Merge partyInfo + enemies into lookup map for rendering published tokens
  const entityLookup = useMemo(() => {
    const map = new Map();
    partyInfo.forEach(p => map.set(p.id, { ...p, isParty: true, isDead: (p.currentHp ?? 1) <= 0 }));
    enemies.forEach(e => map.set(e.id, { ...e, isParty: false, isDead: Boolean(e.isDefeated) }));
    return map;
  }, [partyInfo, enemies]);

  const cellLayers = useMemo(() => tacticalBoard?.cellLayers || {}, [tacticalBoard?.cellLayers]);
  const isAreaTool = AREA_TOOLS.some(t => t.id === tool);

  const visibleTokens = useMemo(() => {
    const raw = tacticalBoard?.tokens || {};
    return Object.entries(raw)
      .map(([id, pos]) => {
        const entity = entityLookup.get(id);
        if (!entity || !pos) return null;
        // Strict Fog-of-War: hide non-party/non-controlled tokens standing inside fog cells
        const isOwned = id === myCreatureId || pos.controlledBy === myCreatureId || entity.isParty;
        if (!isOwned && cfg.grid.type !== 'none' && Object.keys(cellLayers).length > 0) {
          const snap = snapPointToGrid(pos.x, pos.y, cfg.grid, refW, refH, 1);
          if (cellLayers[cellKey(snap.col, snap.row)]?.fog) return null;
        }
        return { id, pos, entity };
      })
      .filter(Boolean);
  }, [tacticalBoard?.tokens, entityLookup, myCreatureId, cfg.grid, refW, refH, cellLayers]);

  // Per-token speed & turn authorization helper (supports own PC + assigned summons/NPCs/groups)
  const getTokenMoveInfo = useCallback((tokenId, pos, entity) => {
    const isSelf = tokenId === myCreatureId;
    const isControlled = isSelf || pos?.controlledBy === myCreatureId;
    const grpId = entity?.groupId || pos?.groupId || null;
    const isTurnActive = !inCombat
      || activeCreatureId === tokenId
      || (Boolean(activeGroupId) && Boolean(grpId) && grpId === activeGroupId)
      || (pos?.controlledBy === myCreatureId && activeCreatureId === myCreatureId);

    const conds = isSelf ? (myConditions || []) : (entity?.conditions || []);
    const immobilized = conds.some(c => ZERO_SPEED_CONDS.includes(c));
    const exhPen = (isSelf && conds.includes('Agotado'))
      ? Math.max(1, Math.min(6, Number(myExhaustionLevel) || 1)) * 5
      : 0;
    const rawSpeed = isSelf ? (Number(mySpeedFt) || 30) : (Number(pos?.speed) || 30);
    const baseFt = immobilized ? 0 : Math.max(0, rawSpeed - exhPen);
    const dashed = Boolean(dashedByToken[tokenId]);
    const maxFt = dashed ? baseFt * 2 : baseFt;
    const movedFt = Number(movedByToken[tokenId]) || 0;
    const remFt = Math.max(0, Math.round((maxFt - movedFt) * 10) / 10);
    const canMove = Boolean(
      tacticalBoard?.allowPlayerMove &&
      onMoveMyToken &&
      isControlled &&
      isTurnActive &&
      (!inCombat || !isTacticalScale || remFt > 0)
    );
    return { isSelf, isControlled, isTurnActive, immobilized, baseFt, maxFt, remFt, dashed, canMove };
  }, [myCreatureId, inCombat, activeCreatureId, activeGroupId, myConditions, myExhaustionLevel, mySpeedFt, dashedByToken, movedByToken, tacticalBoard?.allowPlayerMove, onMoveMyToken, isTacticalScale]);

  // Primary status token for the toolbar badge (currently dragged token, or active controlled token, or self)
  const activeControlledToken = useMemo(() => {
    if (draggingSelf) {
      return visibleTokens.find(t => t.id === draggingSelf.tokenId) || null;
    }
    const controlled = visibleTokens.filter(t => t.id === myCreatureId || t.pos?.controlledBy === myCreatureId);
    const onTurn = controlled.find(t => getTokenMoveInfo(t.id, t.pos, t.entity).isTurnActive);
    return onTurn || controlled.find(t => t.id === myCreatureId) || controlled[0] || null;
  }, [draggingSelf, visibleTokens, myCreatureId, getTokenMoveInfo]);

  const toolbarMoveInfo = activeControlledToken
    ? getTokenMoveInfo(activeControlledToken.id, activeControlledToken.pos, activeControlledToken.entity)
    : getTokenMoveInfo(myCreatureId, {}, null);

  const canMoveSelf = Boolean(tacticalBoard?.allowPlayerMove && onMoveMyToken && toolbarMoveInfo.isTurnActive);

  const handleWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    setZoom(z => Math.max(0.6, Math.min(4, +(z * factor).toFixed(3))));
  };

  const handleViewportPointerDown = (e) => {
    if (e.button === 1) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      return;
    }
    if (e.button !== 0) return;
    if (isAreaTool) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setRuler({ kind: tool, p1: p, p2: p });
      panDragRef.current = { kind: 'area' };
    } else if (!mapLocked) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
    }
  };

  const handleViewportPointerMove = (e) => {
    if (draggingSelf) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const snapped = snapEnabled && cfg.grid.type !== 'none'
        ? snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, draggingSelf.size)
        : { x: p.x, y: p.y };
      setDraggingSelf(prev => prev ? { ...prev, rawX: p.x, rawY: p.y, curX: snapped.x, curY: snapped.y } : null);
      return;
    }
    const d = panDragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setPan({ x: d.origPan.x + (e.clientX - d.startX), y: d.origPan.y + (e.clientY - d.startY) });
    } else if (d.kind === 'area') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setRuler(prev => (prev ? { ...prev, p2: p } : null));
    }
  };

  const dragMeasure = useMemo(() => {
    if (!draggingSelf) return null;
    if (Math.hypot(draggingSelf.curX - draggingSelf.startX, draggingSelf.curY - draggingSelf.startY) < 0.004) return null;
    return measureMovementWithTerrain(
      { x: draggingSelf.startX, y: draggingSelf.startY },
      { x: draggingSelf.curX, y: draggingSelf.curY },
      cfg.grid,
      refW,
      refH,
      cellLayers
    );
  }, [draggingSelf, cfg.grid, refW, refH, cellLayers]);

  const dragDistFt = useMemo(() => measureToFeet(dragMeasure, cfg.grid), [dragMeasure, cfg.grid]);
  const draggedTokenInfo = useMemo(() => {
    if (!draggingSelf) return null;
    const found = visibleTokens.find(t => t.id === draggingSelf.tokenId);
    if (!found) return null;
    return getTokenMoveInfo(found.id, found.pos, found.entity);
  }, [draggingSelf, visibleTokens, getTokenMoveInfo]);

  const activeRemainingFt = draggedTokenInfo ? draggedTokenInfo.remFt : toolbarMoveInfo.remFt;

  // Allow tiny 0.5 ft rounding tolerance for grid snap
  const dragExceedsSpeed = Boolean(
    inCombat && isTacticalScale && dragDistFt !== null && dragDistFt > activeRemainingFt + 0.5
  );

  const handleViewportPointerUp = () => {
    if (draggingSelf) {
      if (!dragExceedsSpeed) {
        const dest = { x: draggingSelf.curX, y: draggingSelf.curY };
        const tid = draggingSelf.tokenId;
        setOptimisticPositions(prev => ({ ...prev, [tid]: dest }));
        if (inCombat && isTacticalScale && dragDistFt !== null && dragDistFt > 0.2) {
          const step = (cfg.grid?.scaleUnit === 'ft' && Number(cfg.grid?.scaleValue) === 5)
            ? Math.round(dragDistFt / 5) * 5
            : Math.round(dragDistFt * 10) / 10;
          setMovedByToken(prev => ({ ...prev, [tid]: (prev[tid] || 0) + Math.max(0, step) }));
        }
        onMoveMyToken?.(dest, tid);
      }
      setDraggingSelf(null);
    }
    panDragRef.current = null;
  };

  const handleControlledTokenPointerDown = (e, tokenId, pos, entity) => {
    const info = getTokenMoveInfo(tokenId, pos, entity);
    if (!info.canMove || isAreaTool) return;
    e.stopPropagation();
    viewportRef.current?.setPointerCapture?.(e.pointerId);
    const opt = optimisticPositions[tokenId];
    const startX = opt ? opt.x : pos.x;
    const startY = opt ? opt.y : pos.y;
    setDraggingSelf({
      tokenId,
      startX,
      startY,
      rawX: startX,
      rawY: startY,
      curX: startX,
      curY: startY,
      size: pos.size || 1,
    });
  };

  const rulerMeasure = useMemo(() => {
    if (!ruler) return null;
    return measureMapDistance(ruler.p1, ruler.p2, cfg.grid, refW, refH);
  }, [ruler, cfg.grid, refW, refH]);

  if (!tacticalBoard || !tacticalBoard.active) {
    return (
      <div className="py-10 text-center space-y-2 text-[#6b4c2a]">
        <i className="ph-bold ph-map-trifold text-3xl opacity-45"></i>
        <p className="text-xs font-bold">El DM no está proyectando ningún mapa en este momento.</p>
        <p className="text-[11px] opacity-75">
          Cuando el DM active el Tablero Táctico en vivo, aparecerá aquí automáticamente.
        </p>
      </div>
    );
  }

  const scaleText = formatScaleLabel(cfg.grid);

  const content = (
    <div className={`flex flex-col select-none ${fullscreen ? 'fixed inset-0 z-50 bg-[#0d0906] text-[#f2e0b6]' : 'rounded-xl overflow-hidden border border-[#8b6914]/45 bg-[#120c07] text-[#f2e0b6] mt-2'}`}>
      {/* Toolbar */}
      <div className="px-3 py-2 bg-[#1c120a] border-b border-[#8b6914]/40 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
            <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse flex-shrink-0"></span>
            {tacticalBoard.title || 'Mapa Táctico'}
          </span>
          {scaleText && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/20 text-[#f2d08b] border border-[#8b6914]/35">
              {scaleText}
            </span>
          )}
          {tacticalBoard?.allowPlayerMove && (
            !toolbarMoveInfo.isTurnActive ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/35">
                <i className="ph-bold ph-hourglass text-[10px]"></i>
                Esperando tu turno
              </span>
            ) : toolbarMoveInfo.immobilized ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7a1c1c]/80 text-white border border-[#ef4444]/50">
                <i className="ph-bold ph-prohibit text-[10px]"></i>
                Inmovilizado (0 ft)
              </span>
            ) : (
              <div className="inline-flex items-center gap-1.5 flex-wrap">
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  toolbarMoveInfo.remFt > 0 || !inCombat || !isTacticalScale
                    ? 'bg-[#1a3a6b] text-[#e0f2fe] border-[#38bdf8]/45'
                    : 'bg-[#7a1c1c]/70 text-white border-[#ef4444]/50'
                }`}>
                  <i className="ph-bold ph-person-simple-run text-[10px]"></i>
                  {activeControlledToken && activeControlledToken.id !== myCreatureId
                    ? `${activeControlledToken.entity.name}: `
                    : ''}
                  {inCombat && isTacticalScale
                    ? `Mov. ${formatDistances(`${toolbarMoveInfo.remFt} ft`, distanceUnit)} / ${formatDistances(`${toolbarMoveInfo.maxFt} ft`, distanceUnit)}`
                    : 'Puedes mover tus peanas'}
                </span>
                {inCombat && isTacticalScale && !toolbarMoveInfo.dashed && toolbarMoveInfo.baseFt > 0 && activeControlledToken && (
                  <button
                    type="button"
                    onClick={() => setDashedByToken(prev => ({ ...prev, [activeControlledToken.id]: true }))}
                    title="Acción Correr (Dash): duplica la velocidad este turno"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#d4a84b]/20 hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] border border-[#d4a84b]/45 transition-colors"
                  >
                    <i className="ph-bold ph-lightning text-[10px]"></i>
                    Correr (+{formatDistances(`${toolbarMoveInfo.baseFt} ft`, distanceUnit)})
                  </button>
                )}
              </div>
            )
          )}
        </div>

        <div ref={menuBarRef} className="flex items-center gap-1.5 flex-wrap relative">
          {/* 1. Measure & Spell Areas Dropdown Menu */}
          {(() => {
            const activeArea = AREA_TOOLS.find(a => a.id === tool);
            return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(m => (m === 'measure' ? null : 'measure'))}
                  title="Regla y plantillas de áreas de conjuro"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
                    activeArea
                      ? 'bg-[#1a3a6b] border-[#38bdf8]/75 text-[#e0f2fe]'
                      : openMenu === 'measure'
                        ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                        : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
                  }`}
                >
                  <i className={`ph-bold ${activeArea ? activeArea.icon : 'ph-ruler'} text-xs`} style={activeArea ? { color: '#7dd3fc' } : undefined}></i>
                  <span>{activeArea ? activeArea.label : 'Medir'}</span>
                  <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
                </button>
                {openMenu === 'measure' && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-1.5 z-50 text-xs">
                    <button
                      type="button"
                      onClick={() => { setTool('move'); setOpenMenu(null); }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                        tool === 'move' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <i className="ph-bold ph-cursor text-sm"></i>
                        <span>Peanas (Mover)</span>
                      </span>
                      {tool === 'move' && <i className="ph-bold ph-check text-xs"></i>}
                    </button>
                    <div className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                      Regla y Áreas de Conjuro
                    </div>
                    {AREA_TOOLS.map(at => (
                      <button
                        key={at.id}
                        type="button"
                        onClick={() => { setTool(at.id); setOpenMenu(null); }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                          tool === at.id ? 'bg-[#1a3a6b] text-[#e0f2fe]' : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <i className={`ph-bold ${at.icon} text-sm`} style={{ color: tool === at.id ? '#7dd3fc' : at.color }}></i>
                          <span>{at.label}</span>
                        </span>
                        {tool === at.id && <i className="ph-bold ph-check text-xs"></i>}
                      </button>
                    ))}
                    {ruler && (
                      <>
                        <div className="my-1 border-t border-[#8b6914]/30" />
                        <button
                          type="button"
                          onClick={() => { setRuler(null); setOpenMenu(null); }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold transition-colors"
                        >
                          <i className="ph-bold ph-trash text-sm"></i>
                          <span>Quitar área del mapa</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 2. View Options Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(m => (m === 'view' ? null : 'view'))}
              title="Opciones de vista, zoom, cuadrícula y bloqueo del mapa"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
                openMenu === 'view'
                  ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                  : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
              }`}
            >
              <i className="ph-bold ph-sliders-horizontal text-xs"></i>
              <span className="hidden sm:inline">Vista</span>
              <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
            </button>
            {openMenu === 'view' && (
              <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-2 z-50 text-xs space-y-1">
                <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                  Opciones del Mapa
                </div>
                {canMoveSelf && cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setSnapEnabled(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-magnet text-sm text-[#4ade80]"></i>
                      <span>Encajar a casilla (Snap)</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      snapEnabled ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{snapEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMapLocked(v => !v)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                >
                  <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                    <i className={`ph-bold ${mapLocked ? 'ph-lock-simple text-[#d4a84b]' : 'ph-lock-simple-open text-[#a08060]'} text-sm`}></i>
                    <span>Fijar mapa</span>
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    mapLocked ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                  }`}>{mapLocked ? 'Fijo' : 'Libre'}</span>
                </button>
                {cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setShowGrid(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-grid-four text-sm text-[#d4a84b]"></i>
                      <span>Mostrar cuadrícula</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      showGrid ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{showGrid ? 'SÍ' : 'NO'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLabels(v => !v)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                >
                  <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                    <i className="ph-bold ph-tag text-sm text-[#d4a84b]"></i>
                    <span>Nombres en peanas</span>
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    showLabels ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                  }`}>{showLabels ? 'SÍ' : 'NO'}</span>
                </button>
                <div className="my-1 border-t border-[#8b6914]/30" />
                <div className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="font-bold text-[#c9a96e] text-[11px]">Zoom</span>
                  <div className="inline-flex items-center bg-[#2c1a0e] border border-[#8b6914]/45 rounded-lg overflow-hidden text-[11px]">
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.max(0.6, +(z / 1.2).toFixed(2)))}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                    >−</button>
                    <button
                      type="button"
                      onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                      className="px-2 py-1 font-mono text-[10.5px] hover:bg-[#3d2512]"
                    >{Math.round(zoom * 100)}%</button>
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.min(4.5, +(z * 1.2).toFixed(2)))}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                    >+</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Fullscreen 1-click button */}
          <button
            type="button"
            onClick={() => setFullscreen(v => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#d4a84b]/45 bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
            title={fullscreen ? 'Salir de pantalla completa' : 'Ver a pantalla completa'}
          >
            <i className={`ph-bold ${fullscreen ? 'ph-arrows-in' : 'ph-arrows-out'} text-xs`}></i>
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        className={`relative overflow-hidden flex items-center justify-center bg-[#090604] ${
          fullscreen ? 'flex-1 min-h-0' : 'h-[430px] sm:h-[520px]'
        } ${isAreaTool ? 'cursor-crosshair' : mapLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
        style={{ touchAction: 'none' }}
      >
        {(tool !== 'move' || ruler) && (() => {
          const activeArea = AREA_TOOLS.find(a => a.id === tool);
          return (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#1c120a]/95 border border-[#d4a84b]/60 shadow-2xl text-[11px] backdrop-blur-sm"
            >
              {activeArea && (
                <span className="inline-flex items-center gap-1.5 font-bold text-[#e0f2fe]">
                  <i className={`ph-bold ${activeArea.icon} text-xs`} style={{ color: activeArea.color }}></i>
                  <span>{activeArea.label}</span>
                </span>
              )}
              {ruler && (
                <button
                  type="button"
                  onClick={() => setRuler(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#7a1c1c]/85 hover:bg-[#991b1b] text-white font-bold text-[10px]"
                >
                  <i className="ph-bold ph-trash text-[10px]"></i>
                  <span>Quitar área</span>
                </button>
              )}
              {tool !== 'move' && (
                <button
                  type="button"
                  onClick={() => setTool('move')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] font-bold text-[10px]"
                >
                  <i className="ph-bold ph-check text-[10px]"></i>
                  <span>Listo</span>
                </button>
              )}
            </div>
          );
        })()}
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <div
            ref={mapBoxRef}
            className="relative overflow-hidden shadow-2xl border border-[#8b6914]/40 bg-[#120c07]"
            style={{ width: `${fittedBox.width}px`, height: `${fittedBox.height}px` }}
          >
            {tacticalBoard.imageUrl && (
              <div style={metrics.stageStyle} className="pointer-events-none">
                <img
                  src={tacticalBoard.imageUrl}
                  alt={tacticalBoard.title || 'Mapa'}
                  draggable={false}
                  onLoad={e => {
                    const nw = e.currentTarget.naturalWidth;
                    const nh = e.currentTarget.naturalHeight;
                    if (nw > 0 && nh > 0) setNatSize({ w: nw, h: nh });
                  }}
                  style={metrics.imgStyle}
                />
              </div>
            )}

            {gridGeom && (
              <svg
                viewBox={`0 0 ${refW} ${refH}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <path
                  d={gridGeom.pathD}
                  fill="none"
                  stroke={cfg.grid.color}
                  strokeOpacity={cfg.grid.opacity}
                  strokeWidth={cfg.grid.lineWidth}
                  vectorEffect="non-scaling-stroke"
                />
                {gridGeom.labels.map((lbl, i) => (
                  <text
                    key={i}
                    x={lbl.x}
                    y={lbl.y}
                    fill={cfg.grid.color}
                    fillOpacity={Math.min(1, cfg.grid.opacity + 0.3)}
                    fontSize={gridGeom.fontSize}
                    fontWeight="700"
                    textAnchor={lbl.anchor}
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
                  >
                    {lbl.text}
                  </text>
                ))}
              </svg>
            )}

            {/* Terrain, Cover & Elevation cell layers (below tokens) */}
            <TacticalCellLayersSvg
              cellLayers={cellLayers}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
              isPlayerView={true}
              mode="terrain"
            />

            {/* Opaque Fog of War (above tokens, hides unexplored areas completely) */}
            <TacticalCellLayersSvg
              cellLayers={cellLayers}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
              isPlayerView={true}
              mode="fog"
            />

            {/* Spell Area / Ruler Measurement Template */}
            <SpellAreaOverlaySvg
              template={ruler}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
            />

            {/* Movement Overlay SVG */}
            {draggingSelf && dragMeasure ? (
              <svg
                viewBox={`0 0 ${refW} ${refH}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none z-25"
              >
                {(() => {
                  const x1 = draggingSelf.startX * refW;
                  const y1 = draggingSelf.startY * refH;
                  const x2 = draggingSelf.curX * refW;
                  const y2 = draggingSelf.curY * refH;
                  const mx = (x1 + x2) / 2;
                  const my = (y1 + y2) / 2;
                  const strokeColor = dragExceedsSpeed ? '#ef4444' : (dragMeasure.difficultCells > 0 ? '#f59e0b' : '#facc15');
                  const textFill = dragExceedsSpeed ? '#fecaca' : '#fef08a';
                  const boxLabel = dragExceedsSpeed
                    ? `${dragMeasure.label} (máx. ${formatDistances(`${activeRemainingFt} ft`, distanceUnit)})`
                    : dragMeasure.label;
                  const boxW = Math.max(122, boxLabel.length * 7.1 + 18);
                  return (
                    <g>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={strokeColor} strokeWidth="3" strokeDasharray="8 5" />
                      <circle cx={x1} cy={y1} r="5" fill={strokeColor} opacity="0.85" />
                      <rect x={mx - boxW / 2} y={my - 26} width={boxW} height="22" rx="6" fill="rgba(26,14,5,0.94)" stroke={strokeColor} strokeWidth="1.2" />
                      <text x={mx} y={my - 11} textAnchor="middle" fill={textFill} fontSize="11.5" fontWeight="800">
                        {boxLabel}
                      </text>
                    </g>
                  );
                })()}
              </svg>
            ) : null}

            {/* Snap ghost ring when player drags own token */}
            {draggingSelf && snapEnabled && cfg.grid.type !== 'none' && (() => {
              const ghostD = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, draggingSelf.size || 1));
              return (
                <div
                  className="pointer-events-none rounded-full"
                  style={{
                    position: 'absolute',
                    left: `${draggingSelf.curX * 100}%`,
                    top: `${draggingSelf.curY * 100}%`,
                    width: `${ghostD}px`,
                    height: `${ghostD}px`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: 18,
                    border: dragExceedsSpeed ? '2px dashed rgba(239, 68, 68, 0.9)' : '2px dashed rgba(250, 204, 21, 0.85)',
                    backgroundColor: dragExceedsSpeed ? 'rgba(239, 68, 68, 0.18)' : 'rgba(250, 204, 21, 0.14)',
                    transition: 'left 110ms cubic-bezier(0.22, 1, 0.36, 1), top 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              );
            })()}

            {/* Visible tokens */}
            {visibleTokens.map(({ id, pos, entity }) => {
              const info = getTokenMoveInfo(id, pos, entity);
              const isSelf = info.isSelf;
              const isControlled = info.isControlled;
              const isDragging = draggingSelf?.tokenId === id;
              const opt = optimisticPositions[id];
              const posX = isDragging ? draggingSelf.rawX : (opt ? opt.x : pos.x);
              const posY = isDragging ? draggingSelf.rawY : (opt ? opt.y : pos.y);
              const diameter = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, pos.size || 1));
              const isActiveTurn = id === activeCreatureId || (Boolean(activeGroupId) && entity.groupId === activeGroupId);
              const style = TYPE_RING[entity.type] || TYPE_RING.neutral;
              const hpPct = entity.isParty
                ? Math.max(0, Math.min(100, ((entity.currentHp || 0) / Math.max(entity.maxHp || 1, 1)) * 100))
                : null;

              return (
                <div
                  key={id}
                  onPointerDown={info.canMove ? (e => handleControlledTokenPointerDown(e, id, pos, entity)) : undefined}
                  style={{
                    position: 'absolute',
                    left: `${posX * 100}%`,
                    top: `${posY * 100}%`,
                    width: `${diameter}px`,
                    height: `${diameter}px`,
                    transform: `translate(-50%, -50%) scale(${isDragging ? 1.09 : 1})`,
                    zIndex: isDragging ? 40 : isActiveTurn ? 30 : isControlled ? 25 : 15,
                    transition: isDragging
                      ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), filter 140ms ease'
                      : 'left 210ms cubic-bezier(0.22, 1, 0.36, 1), top 210ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms ease, height 180ms ease, transform 180ms ease',
                    filter: isDragging ? 'drop-shadow(0 12px 14px rgba(0,0,0,0.65))' : undefined,
                  }}
                  title={info.canMove ? `${entity.name} (arrastra para mover · ${formatDistances(`${info.remFt} ft`, distanceUnit)})` : entity.name}
                  className={info.canMove ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}
                >
                  {isActiveTurn && (
                    <div
                      className="absolute -inset-1.5 rounded-full animate-pulse pointer-events-none"
                      style={{ boxShadow: '0 0 0 3px #facc15, 0 0 18px 4px rgba(250,204,21,0.75)' }}
                    />
                  )}
                  <div
                    className="w-full h-full rounded-full overflow-hidden flex items-center justify-center relative shadow-lg"
                    style={{
                      border: `${isSelf ? 3 : 2.5}px solid ${isSelf ? '#38bdf8' : style.border}`,
                      backgroundColor: style.bg,
                      filter: entity.isDead ? 'grayscale(0.95) brightness(0.65)' : undefined,
                    }}
                  >
                    {entity.token ? (
                      <img src={entity.token} alt={entity.name} draggable={false} className="w-full h-full object-cover" />
                    ) : (
                      <span
                        className="font-cinzel font-black leading-none"
                        style={{ color: style.text, fontSize: `${Math.max(9, Math.round(diameter * 0.36))}px` }}
                      >
                        {getInitials(entity.name)}
                      </span>
                    )}
                    {entity.isDead && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <i className="ph-fill ph-skull text-white/90" style={{ fontSize: `${Math.max(12, Math.round(diameter * 0.48))}px` }}></i>
                      </div>
                    )}
                  </div>

                  {/* HP bar ONLY for party members (strict Fog-of-War on enemies) */}
                  {hpPct !== null && (
                    <div className="absolute left-1/2 -translate-x-1/2 -bottom-1.5 w-[88%] h-1.5 rounded-full bg-black/80 border border-black/90 overflow-hidden pointer-events-none">
                      <div
                        className={`h-full transition-all ${
                          hpPct > 60 ? 'bg-emerald-400' : hpPct > 30 ? 'bg-amber-400' : 'bg-red-500'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                  )}

                  {showLabels && (
                    <div
                      className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 px-1.5 py-px rounded bg-black/80 text-[#f2e0b6] font-bold whitespace-nowrap pointer-events-none border border-[#8b6914]/40"
                      style={{ fontSize: '9.5px', lineHeight: 1.25 }}
                    >
                      {entity.name}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return content;
}

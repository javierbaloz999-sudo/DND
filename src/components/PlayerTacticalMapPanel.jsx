import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  getGridStrokeDasharray,
  measureMapDistance,
  measureMovementWithTerrain,
  measureWaypointPathWithTerrain,
  isPointInSpellArea,
  checkPathAgainstWalls,
  findPathAroundWalls,
  formatScaleLabel,
  fitRectToBounds,
  getTokenDiameterPx,
  snapPointToGrid,
  cellKey,
  getOccupiedCellKeys,
  computeCreatureVisionCells,
  computeVisibleCellKeys,
  collectMapLightSources,
  computeIlluminatedCellMap,
  computeCreatureEffectiveVisibleCells,
} from '../utils/mapGrid.js';
import { computeCroppedStageMetrics } from './modules/MapCanvasView.jsx';
import VttViewBoundsOverlay, { clampViewBounds } from './vtt/VttViewBoundsOverlay.jsx';
import VttInitiativeBar from './vtt/VttInitiativeBar.jsx';
import VttEffectsOverlay, { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import { VttTurnRuneRing, VttTokenFrame, VttTokenHpArc, VttTokenGroundShadow } from './vtt/VttTokenVisuals.jsx';
import VttWeatherCanvas from './vtt/VttWeatherCanvas.jsx';
import VttSceneTransition from './vtt/VttSceneTransition.jsx';
import VttExamineTooltip from './vtt/VttExamineTooltip.jsx';
import VttTurnEconomyBar from './vtt/VttTurnEconomyBar.jsx';
import VttTokenActionMenu from './vtt/VttTokenActionMenu.jsx';
import { VTT_PROP_MAP, VTT_PROP_TYPES } from '../utils/vttProps.js';
import VttContainerModal from './vtt/VttContainerModal.jsx';
import { isVttSfxMuted, setVttSfxMuted, playVttSfx } from '../utils/vttAudio.js';
import { rollDice } from '../utils/dice.js';
import {
  parseWeaponRangeFt,
  parseWeaponHitBonus,
  parseWeaponDamage,
  computeLineOfSightAndCover,
  getMaxAttacksPerAction,
  spendAttackActionEconomy,
} from '../utils/vttWeaponAttack.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import { stripObsidianWikilinks } from '../utils/obsidianImport.js';
import {
  AREA_TOOLS,
  TacticalCellLayersSvg,
  TacticalTerrainLegend,
  TacticalWallsOverlaySvg,
  SpellAreaOverlaySvg,
  TokenAurasOverlaySvg,
  PinnedAreasOverlaySvg,
  MapPingOverlaySvg,
} from './TacticalOverlaysSvg.jsx';
import { ConditionIcon, PinRpgIcon } from './RpgStatusIcons.jsx';
import { VttCheckZonesOverlaySvg } from './vtt/VttCheckZonesOverlay.jsx';
import { VttLightingSvg } from './vtt/VttLightingLayer.jsx';
import { PIN_KIND_MAP } from './vtt/VttPinEditorModal.jsx';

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
  controlledCreatures = [],
  round = 1,
  turnIndex = -1,
  activeCreatureId = null,
  activeGroupId = null,
  onMoveMyToken = null,
  onSendPing = null,
  onUsePortal = null,
  myCreature = null,
  canEdit = false,
  onUpdateMyCreature = null,
  onSendLogEntry = null,
  onEndMyTurn = null,
  onOpenBackpack = null,
  fullViewportMode = false,
  extraHeaderLeft = null,
  extraHeaderRight = null,
  rightPanel = null,
  onClickMyToken = null,
}) {
  const [distanceUnit] = useDistanceUnit();
  const [fullscreen, setFullscreen] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showTerrainLayers, setShowTerrainLayers] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [mapLocked, setMapLocked] = useState(true);
  const [spacePressed, setSpacePressed] = useState(false);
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
  const [moveHistoryByToken, setMoveHistoryByToken] = useState({}); // { [tokenId]: [{ x, y, costFt }] }
  const [remoteTrails, setRemoteTrails] = useState([]); // [{ id, fromX, fromY, toX, toY, color }]
  const [activePing, setActivePing] = useState(null);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, normX, normY, tokenId }
  const [sfxMuted, setSfxMuted] = useState(() => isVttSfxMuted());
  const [floatingTexts, setFloatingTexts] = useState([]);
  const [hoveredExamineId, setHoveredExamineId] = useState(null);
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [playerEco, setPlayerEco] = useState({ action: true, bonus: true, reaction: true, disengaged: false });
  const [pendingWeaponAttack, setPendingWeaponAttack] = useState(null);
  const [pendingSpellAoe, setPendingSpellAoe] = useState(null);
  const [pendingSpellTarget, setPendingSpellTarget] = useState(null); // { ..., selections: {} }
  const [pendingPhysicalAction, setPendingPhysicalAction] = useState(null);
  const [actionToast, setActionToast] = useState('');
  const lastVfxIdRef = useRef(null);
  const tokensPosRef = useRef({});
  const activePointersRef = useRef(new Map());
  const pinchStateRef = useRef(null);
  const pingTimerRef = useRef(null);
  const lastRemotePingIdRef = useRef(null);
  const prevRemoteTokensRef = useRef({});
  const prevDmBonusFtRef = useRef(0);
  const [consumedHelpTs, setConsumedHelpTs] = useState(0);
  const prevHelpTsRef = useRef(0);
  const localMovedIdsRef = useRef(new Set());
  const trailTimersRef = useRef(new Map());

  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [availSize, setAvailSize] = useState({ w: 0, h: 0 });
  const viewportRef = useRef(null);
  const mapBoxRef = useRef(null);
  const imgRef = useRef(null);
  const panDragRef = useRef(null);

  const cfg = useMemo(() => normalizeMapConfig(tacticalBoard?.mapConfig), [tacticalBoard?.mapConfig]);

  const isMyPresenceOnBoard = Boolean(
    tacticalBoard?.showMapToAbsentPlayers
    || (myCreatureId && tacticalBoard?.tokens?.[myCreatureId])
    || (controlledCreatures || []).some(c => Boolean(tacticalBoard?.tokens?.[c.id]))
  );

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setNatSize({ w: 0, h: 0 });
    }
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRuler(null);
    setDraggingSelf(null);
    setOptimisticPositions({});
    setMoveHistoryByToken({});
    setRemoteTrails([]);
    prevRemoteTokensRef.current = {};
    trailTimersRef.current.forEach(t => clearTimeout(t));
    trailTimersRef.current.clear();
  }, [tacticalBoard?.mapId, tacticalBoard?.imageUrl]);

  // Cleanup any active trail/ping timers on unmount
  useEffect(() => () => {
    trailTimersRef.current.forEach(t => clearTimeout(t));
    trailTimersRef.current.clear();
    clearTimeout(pingTimerRef.current);
  }, []);

  const showPingLocal = useCallback((ping) => {
    if (!ping) return;
    clearTimeout(pingTimerRef.current);
    setActivePing(ping);
    pingTimerRef.current = setTimeout(() => setActivePing(null), 2500);
  }, []);

  // Show incoming shared pings from DM or other players (suppressed when player is absent from scene)
  useEffect(() => {
    if (!isMyPresenceOnBoard) return;
    const p = tacticalBoard?.lastPing;
    if (!p || !p.id) return;
    if (lastRemotePingIdRef.current === p.id) return;
    lastRemotePingIdRef.current = p.id;
    if (Date.now() - (p.ts || 0) < 6000) {
      showPingLocal(p);
    }
  }, [isMyPresenceOnBoard, tacticalBoard?.lastPing, showPingLocal]);

  // Detect remote token movements (from DM or other players) to draw a brief trail
  // and clear stale per-turn undo history if the DM relocated a controlled token mid-turn.
  useEffect(() => {
    const tokens = tacticalBoard?.tokens || {};
    const prev = prevRemoteTokensRef.current || {};
    const newTrails = [];
    const remotelyRelocated = [];
    Object.entries(tokens).forEach(([cid, pos]) => {
      if (!pos) return;
      const old = prev[cid];
      if (old && !localMovedIdsRef.current.has(cid)) {
        const dist = Math.hypot((pos.x ?? 0) - (old.x ?? 0), (pos.y ?? 0) - (old.y ?? 0));
        if (dist > 0.008) {
          remotelyRelocated.push(cid);
          newTrails.push({
            key: `${cid}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            id: cid,
            fromX: old.x,
            fromY: old.y,
            toX: pos.x,
            toY: pos.y,
          });
        }
      }
    });
    localMovedIdsRef.current.clear();
    const snapshot = {};
    Object.entries(tokens).forEach(([cid, pos]) => {
      if (pos) snapshot[cid] = { x: pos.x, y: pos.y };
    });
    prevRemoteTokensRef.current = snapshot;

    if (remotelyRelocated.length > 0) {
      setMoveHistoryByToken(cur => {
        let dirty = false;
        const next = { ...cur };
        remotelyRelocated.forEach(cid => {
          if (next[cid]?.length) {
            delete next[cid];
            dirty = true;
          }
        });
        return dirty ? next : cur;
      });
    }

    if (newTrails.length > 0) {
      setRemoteTrails(cur => [...cur, ...newTrails]);
      newTrails.forEach(tr => {
        const timer = setTimeout(() => {
          trailTimersRef.current.delete(tr.key);
          setRemoteTrails(cur => cur.filter(item => item.key !== tr.key));
        }, 2000);
        trailTimersRef.current.set(tr.key, timer);
      });
    }
  }, [tacticalBoard?.tokens]);

  const [inspectedElement, setInspectedElement] = useState(null);
  const [openPinId, setOpenPinId] = useState(null);
  const [localContainerOverrides, setLocalContainerOverrides] = useState({});

  // Clear each optimistic position only once Firestore echoes the matching coords (or token vanishes)
  useEffect(() => {
    const tokens = tacticalBoard?.tokens || {};
    setOptimisticPositions(prev => {
      const entries = Object.entries(prev);
      if (entries.length === 0) return prev;
      let changed = false;
      const next = {};
      entries.forEach(([cid, opt]) => {
        const remote = tokens[cid];
        if (!remote) {
          changed = true;
          return;
        }
        const dist = Math.hypot((remote.x ?? 0) - (opt.x ?? 0), (remote.y ?? 0) - (opt.y ?? 0));
        if (dist <= 0.005) {
          changed = true;
        } else {
          next[cid] = opt;
        }
      });
      return changed ? next : prev;
    });
  }, [tacticalBoard?.tokens]);

  // Reset per-turn movement budgets whenever combat turn or round advances
  useEffect(() => {
    setMovedByToken({});
    setDashedByToken({});
    setMoveHistoryByToken({});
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
  }, [fullscreen, fullViewportMode, tacticalBoard?.active, tacticalBoard?.mapId]);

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
    const onKey = (e) => {
      if (e.key === 'Escape' && !openMenu) {
        if (tool !== 'move') setTool('move');
        else setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, openMenu, tool]);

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
    const maxH = Math.max(200, (availSize.h || (fullscreen || fullViewportMode ? 620 : 420)) - 16);
    return fitRectToBounds(maxW, maxH, metrics.aspect);
  }, [availSize.w, availSize.h, metrics.aspect, fullscreen, fullViewportMode]);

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

  // Merge partyInfo + enemies + controlledCreatures (full sheet) into lookup map
  const entityLookup = useMemo(() => {
    const map = new Map();
    partyInfo.forEach(p => map.set(p.id, { ...p, isParty: true, isDead: (p.currentHp ?? 1) <= 0 }));
    enemies.forEach(e => map.set(e.id, { ...e, isParty: false, isDead: Boolean(e.isDefeated) }));
    (controlledCreatures || []).forEach(c => {
      const existing = map.get(c.id) || {};
      map.set(c.id, {
        ...existing,
        ...c,
        isParty: Boolean(existing.isParty),
        isControlledSheet: true,
        isDead: (c.currentHp ?? 1) <= 0,
      });
    });
    return map;
  }, [partyInfo, enemies, controlledCreatures]);

  const cellLayers = useMemo(() => tacticalBoard?.cellLayers || {}, [tacticalBoard?.cellLayers]);
  const boardWalls = useMemo(
    () => (Array.isArray(tacticalBoard?.walls) ? tacticalBoard.walls : []),
    [tacticalBoard?.walls]
  );
  const showWallsToPlayers = Boolean(tacticalBoard?.showWallsToPlayers);
  const isAreaTool = AREA_TOOLS.some(t => t.id === tool);

  // Per-PJ Dynamic Vision & Memory Penumbra (when DM enables dynamic vision in tacticalBoard.visionConfig)
  const visionConfig = tacticalBoard?.visionConfig?.dynamic ? tacticalBoard.visionConfig : null;
  const lightingConfig = useMemo(() => {
    const raw = tacticalBoard?.lightingConfig || null;
    return {
      ambientLevel: ['day', 'dim', 'night', 'darkness'].includes(raw?.ambientLevel) ? raw.ambientLevel : 'day',
      extraLights: Array.isArray(raw?.extraLights) ? raw.extraLights : [],
      torches: raw?.torches && typeof raw.torches === 'object'
        ? raw.torches
        : (tacticalBoard?.visionConfig?.torches || {}),
    };
  }, [tacticalBoard?.lightingConfig, tacticalBoard?.visionConfig?.torches]);

  const effectiveTokensMap = useMemo(() => {
    const raw = tacticalBoard?.tokens || {};
    const out = {};
    for (const [id, pos] of Object.entries(raw)) {
      if (!pos) continue;
      out[id] = optimisticPositions[id]
        ? { ...pos, x: optimisticPositions[id].x, y: optimisticPositions[id].y }
        : pos;
    }
    return out;
  }, [tacticalBoard?.tokens, optimisticPositions]);

  const playerLightSources = useMemo(
    () => collectMapLightSources({
      placements: effectiveTokensMap,
      torches: lightingConfig.torches,
      extraLights: lightingConfig.extraLights,
      mapProps: Array.isArray(tacticalBoard?.props) ? tacticalBoard.props : [],
      propCatalogMap: VTT_PROP_MAP,
    }),
    [effectiveTokensMap, lightingConfig.torches, lightingConfig.extraLights, tacticalBoard?.props]
  );

  const illuminatedCellMap = useMemo(() => {
    if (!visionConfig || visionConfig.lighting !== 'dark' || cfg.grid.type === 'none' || playerLightSources.length === 0) {
      return null;
    }
    return computeIlluminatedCellMap(playerLightSources, cfg.grid, refW, refH, boardWalls);
  }, [visionConfig, cfg.grid, playerLightSources, refW, refH, boardWalls]);

  const myViewerIds = useMemo(() => {
    if (!myCreatureId) return [];
    const ids = [myCreatureId];
    for (const [id, pos] of Object.entries(effectiveTokensMap)) {
      if (id !== myCreatureId && pos?.controlledBy === myCreatureId) {
        ids.push(id);
      }
    }
    return ids;
  }, [myCreatureId, effectiveTokensMap]);

  const lightingCreatures = useMemo(() => Array.from(entityLookup.values()), [entityLookup]);

  const exploredMemoryRef = useRef({ key: '', set: new Set() });

  const { myLiveVisibleCells, myExploredCells } = useMemo(() => {
    if (!visionConfig || !myCreatureId || cfg.grid.type === 'none') {
      return { myLiveVisibleCells: null, myExploredCells: null };
    }
    const vis = new Set();

    // Compute live LOS/vision from this player's own token + controlled summons + lit map sources
    for (const [id, pos] of Object.entries(effectiveTokensMap)) {
      if (!pos) continue;
      if (id !== myCreatureId && pos.controlledBy !== myCreatureId) continue;
      const entity = entityLookup.get(id) || { id, type: 'player' };
      const cells = computeCreatureEffectiveVisibleCells(pos, entity, visionConfig, cfg.grid, refW, refH, boardWalls, illuminatedCellMap);
      cells.forEach(k => vis.add(k));
    }

    const memKey = `dndTracker_PlayerExplored_${tacticalBoard?.mapId || 'map'}_${myCreatureId}_${visionConfig.resetNonce || 0}`;
    if (exploredMemoryRef.current.key !== memKey) {
      let restored = new Set();
      try {
        const saved = localStorage.getItem(memKey);
        if (saved) {
          const arr = JSON.parse(saved);
          if (Array.isArray(arr)) restored = new Set(arr);
        }
      } catch {
        // ignore storage errors
      }
      exploredMemoryRef.current = { key: memKey, set: restored };
    }

    let added = false;
    vis.forEach(k => {
      if (!exploredMemoryRef.current.set.has(k)) {
        exploredMemoryRef.current.set.add(k);
        added = true;
      }
    });
    if (added) {
      try {
        localStorage.setItem(memKey, JSON.stringify([...exploredMemoryRef.current.set]));
      } catch {
        // ignore quota errors
      }
    }

    return {
      myLiveVisibleCells: vis,
      myExploredCells: new Set(exploredMemoryRef.current.set),
    };
  }, [visionConfig, myCreatureId, cfg.grid, effectiveTokensMap, tacticalBoard?.mapId, entityLookup, refW, refH, boardWalls, illuminatedCellMap]);

  const isNormPointFogged = useCallback((nx, ny) => {
    if (cfg.grid.type === 'none') return false;
    const keys = getOccupiedCellKeys(nx, ny, 1, cfg.grid, refW, refH);
    if (keys.length === 0) return false;
    if (myLiveVisibleCells) {
      return !keys.some(k => myLiveVisibleCells.has(k));
    }
    if (Object.keys(cellLayers).length === 0) return false;
    return keys.every(k => Boolean(cellLayers[k]?.fog));
  }, [cfg.grid, cellLayers, myLiveVisibleCells, refW, refH]);

  const visiblePlayerPins = useMemo(() => {
    if (!isMyPresenceOnBoard) return [];
    const list = Array.isArray(tacticalBoard?.publicPins) ? tacticalBoard.publicPins : [];
    return list.filter(p => {
      const vt = Array.isArray(p?.visibleTo) ? p.visibleTo : [];
      if (!(vt.includes('all') || (myCreatureId && vt.includes(myCreatureId)))) return false;
      return !isNormPointFogged(p.x ?? 0.5, p.y ?? 0.5);
    });
  }, [isMyPresenceOnBoard, tacticalBoard?.publicPins, myCreatureId, isNormPointFogged]);

  const visiblePlayerZones = useMemo(() => {
    if (!isMyPresenceOnBoard) return [];
    const list = Array.isArray(tacticalBoard?.publicZones) ? tacticalBoard.publicZones : [];
    return list.filter(z => {
      const vt = Array.isArray(z?.visibleTo) ? z.visibleTo : [];
      if (!(vt.includes('all') || (myCreatureId && vt.includes(myCreatureId)))) return false;
      let cx = 0.5;
      let cy = 0.5;
      if (z.shape === 'circle') { cx = z.cx ?? 0.5; cy = z.cy ?? 0.5; }
      else if (z.shape === 'rect') { cx = (z.x ?? 0) + (z.w ?? 0) / 2; cy = (z.y ?? 0) + (z.h ?? 0) / 2; }
      else if (Array.isArray(z.points) && z.points.length > 0) {
        cx = z.points.reduce((s, pt) => s + (pt.x ?? 0), 0) / z.points.length;
        cy = z.points.reduce((s, pt) => s + (pt.y ?? 0), 0) / z.points.length;
      }
      return !isNormPointFogged(cx, cy);
    });
  }, [isMyPresenceOnBoard, tacticalBoard?.publicZones, myCreatureId, isNormPointFogged]);

  const visibleTokens = useMemo(() => {
    const raw = tacticalBoard?.tokens || {};
    return Object.entries(raw)
      .map(([id, pos]) => {
        const entity = entityLookup.get(id);
        if (!entity || !pos) return null;
        // Allied PJs & own controlled tokens are ALWAYS visible to each other
        const isOwned = id === myCreatureId || pos.controlledBy === myCreatureId || entity.isParty;
        if (!isOwned && cfg.grid.type !== 'none') {
          const occKeys = getOccupiedCellKeys(pos.x, pos.y, pos.size || 1, cfg.grid, refW, refH);
          if (myLiveVisibleCells) {
            // Dynamic vision: non-party creatures are strictly hidden outside this PJ's live vision (including memory penumbra)
            if (occKeys.length > 0 && !occKeys.some(k => myLiveVisibleCells.has(k))) return null;
          } else if (Object.keys(cellLayers).length > 0) {
            if (occKeys.length > 0 && occKeys.every(k => Boolean(cellLayers[k]?.fog))) return null;
          }
        }
        return { id, pos, entity };
      })
      .filter(Boolean);
  }, [tacticalBoard?.tokens, entityLookup, myCreatureId, cfg.grid, refW, refH, cellLayers, myLiveVisibleCells]);

  // Mirror live token positions for VttEffectsOverlay
  const visibleTokensRef = useRef([]);
  visibleTokensRef.current = visibleTokens;
  useEffect(() => {
    const posMap = {};
    visibleTokens.forEach(v => { posMap[v.id] = v.pos; });
    tokensPosRef.current = posMap;
  }, [visibleTokens]);

  // Reset player action economy on turn/round transitions
  useEffect(() => {
    setPlayerEco({ action: true, bonus: true, reaction: true, disengaged: false });
  }, [round, turnIndex]);

  // Helper toast for online player targeting feedback
  const showActionToast = useCallback((msg, ms = 2200) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(prev => (prev === msg ? '' : prev)), ms);
  }, []);

  // Replicate incoming DM VFX & Floating Combat Text (strict Fog-of-War)
  useEffect(() => {
    if (!isMyPresenceOnBoard) return;
    const vfx = tacticalBoard?.lastVfx;
    if (!vfx || !vfx.id) return;
    if (lastVfxIdRef.current === vfx.id) return;
    lastVfxIdRef.current = vfx.id;
    if (Date.now() - (vfx.ts || 0) > 8000) return;

    if (vfx.kind === 'float_text') {
      if (vfx.creatureId && !visibleTokensRef.current.some(v => v.id === vfx.creatureId)) return;
      const ftId = vfx.id || `ft_${Date.now()}`;
      setFloatingTexts(prev => [...prev.slice(-12), {
        id: ftId,
        x: vfx.x ?? 0.5,
        y: vfx.y ?? 0.5,
        text: vfx.text,
        tone: vfx.tone || 'status',
      }]);
      setTimeout(() => setFloatingTexts(prev => prev.filter(f => f.id !== ftId)), 1650);
      return;
    }

    emitVttVfx({ ...vfx, _fromRemote: true });
  }, [tacticalBoard?.lastVfx, isMyPresenceOnBoard]);

  // Listen to Hotbar / Expedition 33 action events in online player view
  const myCreatureRef = useRef(myCreature);
  myCreatureRef.current = myCreature;
  useEffect(() => {
    const onSpendEco = (e) => {
      const { creatureId, kind, dash, disengage } = e?.detail || {};
      if (!creatureId || creatureId !== myCreatureId) return;
      if (kind === 'attack_action') {
        const maxAtk = Number(e?.detail?.maxAttacks) || getMaxAttacksPerAction(myCreatureRef.current);
        setPlayerEco(prev => spendAttackActionEconomy(prev, maxAtk, Boolean(e?.detail?.isReaction)));
        return;
      }
      if (dash) {
        setPlayerEco(prev => {
          if (prev.action === false) return prev;
          setDashedByToken(d => ({ ...d, [myCreatureId]: true }));
          return { ...prev, action: false, attacksRemaining: 0 };
        });
        return;
      }
      setPlayerEco(prev => ({
        ...prev,
        [kind]: false,
        ...(kind === 'action' ? { attacksRemaining: 0 } : {}),
        ...(disengage ? { action: false, attacksRemaining: 0, disengaged: true } : {}),
      }));
    };

    const onAttackWeapon = (e) => {
      const detail = e?.detail;
      if (!detail?.weapon || !myCreatureRef.current) return;
      const myPos = tokensPosRef.current[myCreatureId];
      if (!myPos) return;
      detail.handled = true;
      setActionMenuOpen(false);
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setPendingPhysicalAction(null);
      setPendingWeaponAttack({
        weapon: detail.weapon,
        rangeInfo: parseWeaponRangeFt(detail.weapon),
        attackerPos: myPos,
      });
    };

    const onCastSpellAoe = (e) => {
      const detail = e?.detail;
      if (!detail?.areaKind || !detail?.sizeFt) return;
      const myPos = tokensPosRef.current[myCreatureId];
      if (!myPos) return;
      detail.handled = true;
      setActionMenuOpen(false);
      setPendingWeaponAttack(null);
      setPendingSpellTarget(null);
      setPendingPhysicalAction(null);
      setPendingSpellAoe({ ...detail, casterPos: myPos });
      setTool(detail.areaKind);
      setRuler(null);
    };

    const onCastSpellTarget = (e) => {
      const detail = e?.detail;
      if (!detail?.spellName || !myCreatureRef.current) return;
      const myPos = tokensPosRef.current[myCreatureId];
      if (!myPos) return;
      detail.handled = true;
      setActionMenuOpen(false);
      setPendingWeaponAttack(null);
      setPendingSpellAoe(null);
      setPendingPhysicalAction(null);
      if (detail.mode === 'self') {
        detail.onConfirmCast?.();
        const me = myCreatureRef.current;
        if (detail.perHitDice) {
          rollDice(detail.perHitDice, `${detail.spellName} — ${me.name}`, (tot) => {
            const amt = Math.max(0, Number(tot) || 0);
            if (detail.isHealing && canEdit && onUpdateMyCreature) {
              const nextHp = Math.min(me.maxHp || 0, (me.currentHp || 0) + amt);
              onUpdateMyCreature({ currentHp: nextHp });
              emitVttVfx({ kind: 'heal', targetId: myCreatureId });
            } else {
              emitVttVfx({ kind: 'shield', targetId: myCreatureId });
            }
            onSendLogEntry?.({
              id: `pspell_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              kind: 'player_combat_action',
              name: me.name,
              text: `${detail.isHealing ? '💚' : '✨'} **${me.name}** lanza **${detail.spellName}** sobre sí mismo → **${amt}**${detail.isHealing ? ' PG curados' : ''}.`,
              ts: Date.now(),
            });
          }, null, { force: true, skipLog: true });
        } else {
          emitVttVfx({ kind: 'shield', targetId: myCreatureId });
          onSendLogEntry?.({
            id: `pspell_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'player_combat_action',
            name: me.name,
            text: `✨ **${me.name}** lanza **${detail.spellName}** sobre sí mismo.`,
            ts: Date.now(),
          });
        }
        return;
      }
      setPendingSpellTarget({ ...detail, casterPos: myPos, selections: {} });
      setTool('move');
    };

    const onPhysical = (e) => {
      const detail = e?.detail;
      const me = myCreatureRef.current;
      if (!detail?.kind || !me) return;
      const myPos = tokensPosRef.current[myCreatureId];
      if (!myPos) return;
      setActionMenuOpen(false);
      if (detail.kind === 'hide') {
        const isCunningRogue = /p[ií]caro|rogue/i.test(String(me.characterClass || '')) && (Number(me.characterLevel) || 1) >= 2;
        const ecoKind = isCunningRogue ? 'bonus' : 'action';
        setPlayerEco(prev => ({ ...prev, [ecoKind]: false }));
        const dexScore = Number(me.stats?.dex) || 10;
        const dexMod = Math.floor((dexScore - 10) / 2);
        const pb = Number(me.profBonus) || (Math.floor(((Number(me.characterLevel) || 1) - 1) / 4) + 2);
        const sp = me.skillProfs;
        const stealthProfVal = Array.isArray(sp)
          ? sp.some(s => /sigilo|stealth/i.test(String(s)))
          : (sp?.stealth || sp?.sigilo || false);
        const mod = dexMod + (stealthProfVal === 'expertise' || stealthProfVal === 'expert' || stealthProfVal === 2 ? pb * 2 : (stealthProfVal ? pb : 0));
        const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
        rollDice(`1d20${modStr}`, `Sigilo (CD 15 · 2024) · ${me.name}`, (tot) => {
          const totalNum = Number(tot) || 0;
          const succeeded = totalNum >= 15;
          if (succeeded && canEdit && onUpdateMyCreature) {
            const curConds = Array.isArray(me.conditions) ? me.conditions : [];
            if (!curConds.includes('Invisible')) {
              onUpdateMyCreature({ conditions: [...curConds, 'Invisible'] });
            }
          }
          playVttSfx('stealth');
          onSendLogEntry?.({
            id: `phide_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'player_combat_action',
            actionKind: 'hide',
            creatureId: myCreatureId,
            total: totalNum,
            succeeded,
            name: me.name,
            text: succeeded
              ? `🥷 **${me.name}** intenta **Esconderse** (CD 15 · 2024): Sigilo **${totalNum}** -> **¡Éxito!** (queda **Invisible**, CD para detectar: **${totalNum}**).`
              : `👁️ **${me.name}** intenta **Esconderse** (CD 15 · 2024): Sigilo **${totalNum}** -> **Fallo** (no logra ocultarse).`,
            ts: Date.now(),
          });
        }, null, { force: true, skipLog: true });
        return;
      }
      setPendingPhysicalAction({
        ...detail,
        actorPos: myPos,
        rangeFt: Number(detail.rangeFt) || (detail.kind === 'jump' ? 15 : 5),
      });
      setPendingWeaponAttack(null);
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setTool('move');
    };

    const onSetTokenAura = (e) => {
      const detail = e?.detail;
      const me = myCreatureRef.current;
      if (!detail || detail.creatureId !== myCreatureId || !me) return;
      const aura = detail.aura || null;
      onSendLogEntry?.({
        id: `paura_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'player_combat_action',
        actionKind: 'set_aura',
        creatureId: myCreatureId,
        aura,
        name: me.name,
        text: aura
          ? `✨ **${me.name}** activa un aura de **${aura.radiusFt || 15} ft**${aura.label ? ` (${aura.label})` : ''}.`
          : `✨ **${me.name}** desactiva su aura.`,
        ts: Date.now(),
      });
    };

    window.addEventListener('dnd-spend-turn-economy', onSpendEco);
    window.addEventListener('dnd-attack-weapon-target', onAttackWeapon);
    window.addEventListener('dnd-cast-spell-aoe', onCastSpellAoe);
    window.addEventListener('dnd-cast-spell-target', onCastSpellTarget);
    window.addEventListener('dnd-physical-action', onPhysical);
    window.addEventListener('dnd-set-token-aura', onSetTokenAura);
    return () => {
      window.removeEventListener('dnd-spend-turn-economy', onSpendEco);
      window.removeEventListener('dnd-attack-weapon-target', onAttackWeapon);
      window.removeEventListener('dnd-cast-spell-aoe', onCastSpellAoe);
      window.removeEventListener('dnd-cast-spell-target', onCastSpellTarget);
      window.removeEventListener('dnd-physical-action', onPhysical);
      window.removeEventListener('dnd-set-token-aura', onSetTokenAura);
    };
  }, [myCreatureId, canEdit, onUpdateMyCreature, onSendLogEntry]);

  // Visible Barrelmancy props (strict Fog-of-War & dynamic vision)
  const visibleProps = useMemo(() => {
    if (!isMyPresenceOnBoard) return [];
    const raw = Array.isArray(tacticalBoard?.props) ? tacticalBoard.props : [];
    return raw.filter(p => {
      if (!p || !p.id) return false;
      if (isNormPointFogged(p.x ?? 0.5, p.y ?? 0.5)) return false;
      if (myLiveVisibleCells && cfg.grid.type !== 'none') {
        const occ = getOccupiedCellKeys(p.x ?? 0.5, p.y ?? 0.5, 1, cfg.grid, refW, refH);
        if (occ.length > 0 && !occ.some(k => myLiveVisibleCells.has(k))) return false;
      }
      return true;
    });
  }, [isMyPresenceOnBoard, tacticalBoard?.props, isNormPointFogged, myLiveVisibleCells, cfg.grid, refW, refH]);

  const isMyTurn = inCombat && (
    activeCreatureId === myCreatureId
    || (Boolean(activeGroupId) && myCreature?.groupId === activeGroupId)
  );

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
    const exhLv = isSelf ? myExhaustionLevel : (entity?.exhaustionLevel || 1);
    const exhPen = conds.includes('Agotado')
      ? Math.max(1, Math.min(6, Number(exhLv) || 1)) * 5
      : 0;
    const rawSpeed = isSelf
      ? (Number(mySpeedFt) || 30)
      : (Number(entity?.speed ?? pos?.speed) || 30);
    const baseFt = immobilized ? 0 : Math.max(0, rawSpeed - exhPen);
    const dashed = Boolean(dashedByToken[tokenId]);
    const bonusMeta = tacticalBoard?.turnBonusMoveFt;
    const dmBonusFt = (inCombat && bonusMeta && bonusMeta.round === round && bonusMeta.turnIndex === turnIndex)
      ? Math.max(0, Number(bonusMeta.byId?.[tokenId]) || 0)
      : 0;
    const maxFt = (dashed ? baseFt * 2 : baseFt) + dmBonusFt;
    const movedFt = Number(movedByToken[tokenId]) || 0;
    const remFt = Math.max(0, Math.round((maxFt - movedFt) * 10) / 10);
    const canMove = Boolean(
      tacticalBoard?.allowPlayerMove &&
      onMoveMyToken &&
      isControlled &&
      isTurnActive &&
      (!inCombat || !isTacticalScale || remFt > 0)
    );
    return { isSelf, isControlled, isTurnActive, immobilized, baseFt, dmBonusFt, maxFt, movedFt, remFt, dashed, canMove };
  }, [myCreatureId, inCombat, round, turnIndex, activeCreatureId, activeGroupId, myConditions, myExhaustionLevel, mySpeedFt, dashedByToken, movedByToken, tacticalBoard?.allowPlayerMove, tacticalBoard?.turnBonusMoveFt, onMoveMyToken, isTacticalScale]);

  // Active Help buff (Advantage 2d20 on next attack) synced from DM board
  const rawHelpBuff = tacticalBoard?.helpBuffs?.[myCreatureId] || null;
  const activeHelpBuff = rawHelpBuff && rawHelpBuff.ts !== consumedHelpTs ? rawHelpBuff : null;
  useEffect(() => {
    const curTs = activeHelpBuff?.ts || 0;
    if (curTs && curTs !== prevHelpTsRef.current) {
      showActionToast(`🤝 ${activeHelpBuff.helperName || 'Un aliado'} te ayuda: Ventaja (2d20) en tu próximo ataque`, 3600);
    }
    prevHelpTsRef.current = curTs;
  }, [activeHelpBuff?.ts, activeHelpBuff?.helperName, showActionToast]);

  // Notify player when DM grants extra movement feet during this turn
  useEffect(() => {
    const bonusMeta = tacticalBoard?.turnBonusMoveFt;
    const curBonus = (inCombat && bonusMeta && bonusMeta.round === round && bonusMeta.turnIndex === turnIndex)
      ? Math.max(0, Number(bonusMeta.byId?.[myCreatureId]) || 0)
      : 0;
    const prevBonus = prevDmBonusFtRef.current;
    prevDmBonusFtRef.current = curBonus;
    if (curBonus > prevBonus) {
      showActionToast(`El DM te otorgó +${curBonus - prevBonus} ft de movimiento este turno`, 3200);
    }
  }, [tacticalBoard?.turnBonusMoveFt, inCombat, round, turnIndex, myCreatureId, showActionToast]);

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

  const handleCenterOnActive = useCallback(() => {
    const target = visibleTokens.find(t => t.id === activeCreatureId)
      || (activeGroupId ? visibleTokens.find(t => t.entity?.groupId === activeGroupId) : null)
      || visibleTokens.find(t => t.id === myCreatureId);
    if (!target) return;
    const tx = (0.5 - target.pos.x) * fittedBox.width * zoom;
    const ty = (0.5 - target.pos.y) * fittedBox.height * zoom;
    const rawPan = { x: Math.round(tx), y: Math.round(ty) };
    const bc = boundsCameraRef.current;
    setPan(bc ? bc.clampPan(rawPan, zoom) : rawPan);
  }, [visibleTokens, activeCreatureId, activeGroupId, myCreatureId, fittedBox.width, fittedBox.height, zoom]);

  const activeViewBounds = useMemo(
    () => (tacticalBoard?.viewBounds ? clampViewBounds(tacticalBoard.viewBounds) : null),
    [tacticalBoard?.viewBounds]
  );

  // Dynamic minZoom & pan clamping when progressive exploration viewBounds is active
  // so players cannot zoom out or pan into the void to gauge the real map size.
  const boundsCamera = useMemo(() => {
    if (!activeViewBounds || !fittedBox.width || !fittedBox.height || !availSize.w || !availSize.h) {
      return null;
    }
    const b = activeViewBounds;
    const minZoom = Math.max(
      0.85,
      Math.min(3.5, Math.min(availSize.w / (b.w * fittedBox.width), availSize.h / (b.h * fittedBox.height)) * 0.94)
    );
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;

    const clampPan = (nextPan, z) => {
      const boxW = b.w * fittedBox.width * z;
      const boxH = b.h * fittedBox.height * z;
      const centerPanX = (0.5 - cx) * fittedBox.width * z;
      const centerPanY = (0.5 - cy) * fittedBox.height * z;
      const maxOffsetX = Math.max(0, (boxW - availSize.w) / 2);
      const maxOffsetY = Math.max(0, (boxH - availSize.h) / 2);
      return {
        x: Math.round(Math.max(centerPanX - maxOffsetX, Math.min(centerPanX + maxOffsetX, nextPan.x))),
        y: Math.round(Math.max(centerPanY - maxOffsetY, Math.min(centerPanY + maxOffsetY, nextPan.y))),
      };
    };

    return { minZoom, cx, cy, clampPan };
  }, [activeViewBounds, fittedBox.width, fittedBox.height, availSize.w, availSize.h]);

  const boundsCameraRef = useRef(null);
  boundsCameraRef.current = boundsCamera;

  // Auto-frame player camera onto viewBounds on map load / first activation
  const framedBoundsMapRef = useRef('');
  useEffect(() => {
    if (!boundsCamera || !tacticalBoard?.mapId) {
      framedBoundsMapRef.current = '';
      return;
    }
    if (framedBoundsMapRef.current !== tacticalBoard.mapId) {
      framedBoundsMapRef.current = tacticalBoard.mapId;
      const z = +boundsCamera.minZoom.toFixed(3);
      setZoom(z);
      setPan(boundsCamera.clampPan({
        x: (0.5 - boundsCamera.cx) * fittedBox.width * z,
        y: (0.5 - boundsCamera.cy) * fittedBox.height * z,
      }, z));
    } else {
      // If DM shrank/moved bounds, keep current camera inside the updated limits
      setZoom(prevZ => {
        const nextZ = Math.max(boundsCamera.minZoom, prevZ);
        setPan(prevP => boundsCamera.clampPan(prevP, nextZ));
        return +nextZ.toFixed(3);
      });
    }
  }, [boundsCamera, tacticalBoard?.mapId, fittedBox.width, fittedBox.height]);

  // Clamp pan within map edges when mapLocked is active (prevents zoom drift off-center)
  const clampLockedPan = useCallback((rawPan, targetZoom) => {
    const vp = viewportRef.current;
    const vpW = vp?.clientWidth || availSize.w || 0;
    const vpH = vp?.clientHeight || availSize.h || 0;
    const fw = fittedBox.width || 0;
    const fh = fittedBox.height || 0;
    if (!vpW || !vpH || !fw || !fh || targetZoom <= 1) {
      return { x: 0, y: 0 };
    }
    const maxPanX = Math.max(0, Math.round((fw * targetZoom - vpW) / 2));
    const maxPanY = Math.max(0, Math.round((fh * targetZoom - vpH) / 2));
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, Math.round(rawPan.x))),
      y: Math.max(-maxPanY, Math.min(maxPanY, Math.round(rawPan.y))),
    };
  }, [availSize.w, availSize.h, fittedBox.width, fittedBox.height]);

  // Non-passive wheel zoom centered on cursor position
  const zoomPanRef = useRef({ zoom: 1, pan: { x: 0, y: 0 }, mapLocked: true, clampLockedPan: null });
  zoomPanRef.current = { zoom, pan, mapLocked, clampLockedPan };
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const { zoom: oldZoom, pan: oldPan, mapLocked: locked, clampLockedPan: clampFn } = zoomPanRef.current;
      const bc = boundsCameraRef.current;
      const minZ = bc ? bc.minZoom : 0.6;
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.max(minZ, Math.min(4, +(oldZoom * factor).toFixed(3)));
      if (nextZoom === oldZoom) return;
      const ratio = nextZoom / oldZoom;
      const rawPan = {
        x: Math.round(cx - (cx - oldPan.x) * ratio),
        y: Math.round(cy - (cy - oldPan.y) * ratio),
      };
      setZoom(nextZoom);
      setPan(bc ? bc.clampPan(rawPan, nextZoom) : (locked && clampFn ? clampFn(rawPan, nextZoom) : rawPan));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fullscreen, fullViewportMode, tacticalBoard?.active]);

  const handleViewportContextMenu = (e, forcedTokenId = null) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggingSelf) return; // Right-click during drag drops a Waypoint
    if (tool !== 'move') {
      setTool('move');
      setOpenMenu(null);
      return;
    }
    const p = clientToNorm(e.clientX, e.clientY);
    const vpRect = viewportRef.current?.getBoundingClientRect();
    const relX = vpRect ? e.clientX - vpRect.left : e.clientX;
    const relY = vpRect ? e.clientY - vpRect.top : e.clientY;
    const menuW = 215;
    const menuH = forcedTokenId ? 190 : 195;
    const x = vpRect ? Math.max(8, Math.min(vpRect.width - menuW - 8, relX)) : relX;
    const y = vpRect ? Math.max(8, Math.min(vpRect.height - menuH - 8, relY)) : relY;
    setOpenMenu(null);
    setContextMenu({
      x,
      y,
      normX: p?.x ?? 0.5,
      normY: p?.y ?? 0.5,
      tokenId: forcedTokenId,
    });
  };

  const handleViewportPointerDown = (e) => {
    if (contextMenu) setContextMenu(null);
    if (actionMenuOpen) setActionMenuOpen(false);
    // Multi-touch pinch-to-zoom tracking
    if (e.pointerType === 'touch') {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size === 2) {
        const pts = [...activePointersRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchStateRef.current = { startDist: dist, startZoom: zoomPanRef.current.zoom, origPan: { ...zoomPanRef.current.pan } };
        panDragRef.current = null;
        return;
      }
    }
    // Alt + left-click sends a shared Ping visible to DM & party
    if (e.button === 0 && e.altKey) {
      e.preventDefault();
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const myName = partyInfo.find(x => x.id === myCreatureId)?.name || 'Jugador';
      const ping = { id: `ping_${Date.now()}`, x: p.x, y: p.y, color: '#38bdf8', name: myName, ts: Date.now() };
      lastRemotePingIdRef.current = ping.id;
      if (!isMyPresenceOnBoard) return;
      showPingLocal(ping);
      onSendPing?.(p);
      return;
    }
    // Jump targeting: click map to jump within STR distance
    if (pendingPhysicalAction?.kind === 'jump' && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      const rawPt = clientToNorm(e.clientX, e.clientY);
      if (!rawPt || !myCreature) return;
      if (playerEco.bonus === false) {
        showActionToast('Sin Acción Adicional disponible para saltar');
        return;
      }
      const actorPos = pendingPhysicalAction.actorPos || tokensPosRef.current[myCreatureId];
      if (!actorPos) return;
      const dest = (snapEnabled && cfg.grid.type !== 'none')
        ? snapPointToGrid(rawPt.x, rawPt.y, cfg.grid, refW, refH, 1)
        : rawPt;
      const scaleFt = cfg.grid?.scaleUnit === 'm'
        ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
        : (Number(cfg.grid?.scaleValue) || 5);
      const jumpDistFt = Math.round(measureMapDistance(actorPos, dest, cfg.grid, refW, refH).cells * scaleFt);
      if (jumpDistFt > pendingPhysicalAction.rangeFt + 0.8) {
        showActionToast(`Salto demasiado largo (máx. ${pendingPhysicalAction.rangeFt} ft)`);
        return;
      }
      if (boardWalls.length > 0 && checkPathAgainstWalls([actorPos, dest], boardWalls).blocked) {
        showActionToast('Hay un muro bloqueando el salto');
        return;
      }
      if (jumpDistFt > activeRemainingFt + 0.8 && inCombat) {
        showActionToast(`Movimiento insuficiente (quedan ${activeRemainingFt} ft)`);
        return;
      }
      setOptimisticPositions(prev => ({ ...prev, [myCreatureId]: dest }));
      localMovedIdsRef.current.add(myCreatureId);
      onMoveMyToken?.(dest, myCreatureId);
      setMovedByToken(prev => ({ ...prev, [myCreatureId]: (prev[myCreatureId] || 0) + jumpDistFt }));
      setPlayerEco(prev => ({ ...prev, bonus: false }));
      emitVttVfx({ kind: 'jump_arc', fromPos: actorPos, toPos: dest });
      onSendLogEntry?.({
        id: `pjump_${Date.now()}`,
        kind: 'player_combat_action',
        name: myCreature.name,
        text: `🦘 **${myCreature.name}** salta **${jumpDistFt} ft** (Acción Adicional).`,
        ts: Date.now(),
      });
      setPendingPhysicalAction(null);
      return;
    }
    // Right-click while dragging drops a Waypoint corner
    if (e.button === 2 && draggingSelf) {
      e.preventDefault();
      setDraggingSelf(prev => {
        if (!prev) return null;
        const pt = { x: prev.curX, y: prev.curY };
        const wps = prev.waypoints || [];
        const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
        return { ...prev, waypoints: [...wps, pt] };
      });
      return;
    }
    // Right-click cancels targeting or measurement
    if (e.button === 2 && (pendingWeaponAttack || pendingSpellAoe || pendingSpellTarget || pendingPhysicalAction)) {
      e.preventDefault();
      e.stopPropagation();
      setPendingWeaponAttack(null);
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setPendingPhysicalAction(null);
      setTool('move');
      setRuler(null);
      return;
    }
    // Right-click with any active measurement tool cancels back to Move mode
    if (e.button === 2 && tool !== 'move') {
      e.preventDefault();
      e.stopPropagation();
      setTool('move');
      setOpenMenu(null);
      return;
    }
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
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
    } else if (!mapLocked || e.pointerType === 'touch') {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
    }
  };

  const handleViewportPointerMove = (e) => {
    if (e.pointerType === 'touch' && activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size === 2 && pinchStateRef.current) {
        const pts = [...activePointersRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const bc = boundsCameraRef.current;
        const minZ = bc ? bc.minZoom : 0.6;
        const nextZoom = Math.max(minZ, Math.min(4.5, +(pinchStateRef.current.startZoom * (dist / pinchStateRef.current.startDist)).toFixed(3)));
        setZoom(nextZoom);
        setPan(bc ? bc.clampPan(pinchStateRef.current.origPan, nextZoom) : clampLockedPan(pinchStateRef.current.origPan, nextZoom));
        return;
      }
    }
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
      const rawPan = { x: d.origPan.x + (e.clientX - d.startX), y: d.origPan.y + (e.clientY - d.startY) };
      const bc = boundsCameraRef.current;
      setPan(bc ? bc.clampPan(rawPan, zoomPanRef.current.zoom) : rawPan);
    } else if (d.kind === 'area') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setRuler(prev => (prev ? { ...prev, p2: p } : null));
    }
  };

  const dragPathPoints = useMemo(() => {
    if (!draggingSelf) return [];
    return [
      { x: draggingSelf.startX, y: draggingSelf.startY },
      ...(draggingSelf.waypoints || []),
      { x: draggingSelf.curX, y: draggingSelf.curY },
    ];
  }, [draggingSelf]);

  const directWallCheck = useMemo(() => {
    if (!draggingSelf || dragPathPoints.length < 2 || boardWalls.length === 0) {
      return { blocked: false, blockedBy: null, climbCrossings: 0, hitWallIds: [], climbWallIds: [] };
    }
    return checkPathAgainstWalls(dragPathPoints, boardWalls);
  }, [draggingSelf, dragPathPoints, boardWalls]);

  // If the direct line hits a blocking wall/closed door (and player didn't place manual waypoints),
  // automatically compute the shortest legal path around the wall using A*!
  const autoDetour = useMemo(() => {
    if (!draggingSelf || !directWallCheck.blocked || (draggingSelf.waypoints && draggingSelf.waypoints.length > 0)) {
      return null;
    }
    if (cfg.grid.type === 'none') return null;
    return findPathAroundWalls(
      { x: draggingSelf.startX, y: draggingSelf.startY },
      { x: draggingSelf.curX, y: draggingSelf.curY },
      cfg.grid,
      refW,
      refH,
      cellLayers,
      boardWalls,
      draggingSelf.size || 1
    );
  }, [draggingSelf, directWallCheck.blocked, cfg.grid, refW, refH, cellLayers, boardWalls]);

  const effectiveDragPath = (autoDetour && autoDetour.found) ? autoDetour.path : dragPathPoints;

  const dragWallCheck = useMemo(() => {
    if (autoDetour && autoDetour.found) {
      return {
        blocked: false,
        blockedBy: null,
        routed: true,
        climbCrossings: autoDetour.climbCrossings || 0,
        hitWallIds: [],
        climbWallIds: autoDetour.climbWallIds || [],
      };
    }
    return { ...directWallCheck, routed: false };
  }, [autoDetour, directWallCheck]);

  const dragMeasure = useMemo(() => {
    if (!draggingSelf) return null;
    if (Math.hypot(draggingSelf.curX - draggingSelf.startX, draggingSelf.curY - draggingSelf.startY) < 0.004 && (!draggingSelf.waypoints || draggingSelf.waypoints.length === 0)) return null;
    if (autoDetour && autoDetour.found) {
      return autoDetour;
    }
    return measureWaypointPathWithTerrain(dragPathPoints, cfg.grid, refW, refH, cellLayers, draggingSelf.size || 1);
  }, [draggingSelf, autoDetour, dragPathPoints, cfg.grid, refW, refH, cellLayers]);

  // Auto-detect visible creatures inside the player's active Spell AoE template
  const aoeAffectedVisible = useMemo(() => {
    if (!ruler || ruler.kind === 'ruler') return [];
    return visibleTokens.filter(({ pos }) => isPointInSpellArea({ x: pos.x, y: pos.y }, ruler, cfg.grid, refW, refH));
  }, [ruler, visibleTokens, cfg.grid, refW, refH]);

  const climbExtraFt = (autoDetour && autoDetour.found) ? 0 : dragWallCheck.climbCrossings * 5;
  const dragDistFt = useMemo(() => {
    const base = measureToFeet(dragMeasure, cfg.grid);
    return base !== null ? base + climbExtraFt : null;
  }, [dragMeasure, cfg.grid, climbExtraFt]);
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
  const dragBlocked = dragExceedsSpeed || dragWallCheck.blocked;

  const handleViewportPointerUp = (e) => {
    if (e?.pointerType === 'touch') {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchStateRef.current = null;
    }
    // Finish online AoE spell placement
    if (pendingSpellAoe && panDragRef.current?.kind === 'area' && ruler) {
      const sp = pendingSpellAoe;
      const finalRuler = { ...ruler };
      panDragRef.current = null;
      setPendingSpellAoe(null);
      setTool('move');
      sp.onConfirmCast?.();
      const hits = visibleTokens.filter(({ pos }) => isPointInSpellArea({ x: pos.x, y: pos.y }, finalRuler, cfg.grid, refW, refH));
      const names = hits.map(h => h.entity.name);
      emitVttVfx({ kind: 'aoe', pos: finalRuler.p1, damageType: sp.damageType || '', radiusPx: 72 });
      if (sp.dice) {
        rollDice(sp.dice, `Daño · ${sp.spellName}`, (tot) => {
          onSendLogEntry?.({
            id: `paoe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'player_combat_action',
            name: myCreature?.name || 'Jugador',
            text: `💥 **${myCreature?.name || 'Jugador'}** lanza **${sp.spellName}** (${sp.areaLabel || sp.areaKind}${sp.saveAbility && sp.saveAbility !== 'none' ? ` · CD ${sp.dc} ${sp.saveAbility.toUpperCase()}` : ''}) → Daño **${tot}**${sp.damageType ? ` ${sp.damageType}` : ''}${names.length > 0 ? ` · Alcanza a: **${names.join(', ')}**` : ' · Sin objetivos visibles en el área'}.`,
            ts: Date.now(),
          });
        }, null, { force: true, skipLog: true });
      } else {
        onSendLogEntry?.({
          id: `paoe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'player_combat_action',
          name: myCreature?.name || 'Jugador',
          text: `✨ **${myCreature?.name || 'Jugador'}** coloca **${sp.spellName}** (${sp.areaLabel || sp.areaKind})${names.length > 0 ? ` · Alcanza a: **${names.join(', ')}**` : ''}.`,
          ts: Date.now(),
        });
      }
      return;
    }
    if (draggingSelf) {
      const movedPx = Math.hypot(
        (e?.clientX ?? draggingSelf.downClientX) - draggingSelf.downClientX,
        (e?.clientY ?? draggingSelf.downClientY) - draggingSelf.downClientY
      );
      if (movedPx < 5) {
        if (draggingSelf.tokenId === myCreatureId && myCreature) {
          setActionMenuOpen(v => !v);
        } else if (onClickMyToken) {
          onClickMyToken(draggingSelf.tokenId);
        }
      } else if (!dragBlocked && movedPx >= 5) {
        const dest = { x: draggingSelf.curX, y: draggingSelf.curY };
        const tid = draggingSelf.tokenId;
        const distNorm = Math.hypot(dest.x - draggingSelf.startX, dest.y - draggingSelf.startY);
        if (distNorm > 0.002) {
          let step = 0;
          if (inCombat && isTacticalScale && dragDistFt !== null && dragDistFt > 0.2) {
            step = (cfg.grid?.scaleUnit === 'ft' && Number(cfg.grid?.scaleValue) === 5)
              ? Math.round(dragDistFt / 5) * 5
              : Math.round(dragDistFt * 10) / 10;
            setMovedByToken(prev => ({ ...prev, [tid]: (prev[tid] || 0) + Math.max(0, step) }));
          }
          setMoveHistoryByToken(prev => ({
            ...prev,
            [tid]: [...(prev[tid] || []), { x: draggingSelf.startX, y: draggingSelf.startY, costFt: Math.max(0, step) }],
          }));
          setOptimisticPositions(prev => ({ ...prev, [tid]: dest }));
          localMovedIdsRef.current.add(tid);
          onMoveMyToken?.(dest, tid);
        }
      } else if (dragBlocked && movedPx >= 5) {
        showActionToast(
          dragWallCheck.blocked
            ? 'Movimiento bloqueado por un muro'
            : 'Sin movimiento restante (usa Correr o pide pies extra al DM)'
        );
      }
      setDraggingSelf(null);
    }
    panDragRef.current = null;
  };

  const handleUndoMove = useCallback((tokenId) => {
    if (!tokenId || !onMoveMyToken) return;
    const hist = moveHistoryByToken[tokenId];
    if (!hist || hist.length === 0) return;
    const last = hist[hist.length - 1];
    const remaining = hist.slice(0, -1);
    setMoveHistoryByToken(prev => ({ ...prev, [tokenId]: remaining }));
    setMovedByToken(prev => ({
      ...prev,
      [tokenId]: Math.max(0, Math.round(((prev[tokenId] || 0) - (last.costFt || 0)) * 10) / 10),
    }));
    const dest = { x: last.x, y: last.y };
    setOptimisticPositions(prev => ({ ...prev, [tokenId]: dest }));
    localMovedIdsRef.current.add(tokenId);
    onMoveMyToken(dest, tokenId);
  }, [moveHistoryByToken, onMoveMyToken]);

  // Keyboard shortcuts for player: Ctrl+Z to undo last movement, Space (hold) to pan
  useEffect(() => {
    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (pendingWeaponAttack || pendingSpellAoe || pendingSpellTarget || pendingPhysicalAction) {
          setPendingWeaponAttack(null);
          setPendingSpellAoe(null);
          setPendingSpellTarget(null);
          setPendingPhysicalAction(null);
          setTool('move');
          setRuler(null);
          return;
        }
        if (actionMenuOpen) {
          setActionMenuOpen(false);
          return;
        }
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
      }
      if (isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'w' && draggingSelf) {
        e.preventDefault();
        setDraggingSelf(prev => {
          if (!prev) return null;
          const pt = { x: prev.curX, y: prev.curY };
          const wps = prev.waypoints || [];
          const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
          if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
          return { ...prev, waypoints: [...wps, pt] };
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const targetId = activeControlledToken?.id;
        if (targetId && (moveHistoryByToken[targetId]?.length || 0) > 0) {
          e.preventDefault();
          handleUndoMove(targetId);
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    const onBlur = () => setSpacePressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeControlledToken?.id, moveHistoryByToken, handleUndoMove, draggingSelf, contextMenu, pendingWeaponAttack, pendingSpellAoe, pendingSpellTarget, pendingPhysicalAction, actionMenuOpen]);

  const handleResetMoveToOrigin = (tokenId) => {
    if (!tokenId || !onMoveMyToken) return;
    const hist = moveHistoryByToken[tokenId];
    if (!hist || hist.length === 0) return;
    const origin = hist[0];
    setMoveHistoryByToken(prev => ({ ...prev, [tokenId]: [] }));
    setMovedByToken(prev => ({ ...prev, [tokenId]: 0 }));
    const dest = { x: origin.x, y: origin.y };
    setOptimisticPositions(prev => ({ ...prev, [tokenId]: dest }));
    localMovedIdsRef.current.add(tokenId);
    onMoveMyToken(dest, tokenId);
  };

  const handleControlledTokenPointerDown = (e, tokenId, pos, entity) => {
    // Handle online targeting (weapon / spell / shove / help) before drag
    if (pendingWeaponAttack && e.button === 0) {
      e.stopPropagation();
      e.preventDefault();
      if (tokenId === myCreatureId || !myCreature) return;
      const myPos = tokensPosRef.current[myCreatureId];
      const scaleFt = cfg.grid?.scaleUnit === 'm'
        ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
        : (Number(cfg.grid?.scaleValue) || 5);
      const distFt = myPos ? Math.round(measureMapDistance(myPos, pos, cfg.grid, refW, refH).cells * scaleFt) : 5;
      const maxRange = pendingWeaponAttack.rangeInfo?.longFt || pendingWeaponAttack.rangeInfo?.normalFt || 5;
      if (distFt > maxRange + 0.8) {
        showActionToast(`Fuera de alcance (${distFt} ft > máx. ${maxRange} ft)`);
        return;
      }
      const cover = myPos ? computeLineOfSightAndCover(myPos, pos, boardWalls) : { blocked: false, label: '' };
      if (cover.blocked && pendingWeaponAttack.rangeInfo?.isRanged) {
        showActionToast('Sin línea de visión (bloqueado por un muro)');
        return;
      }
      const wpn = pendingWeaponAttack.weapon;
      const hitBonus = parseWeaponHitBonus(wpn, myCreature);
      const dmgMeta = parseWeaponDamage(wpn, myCreature);
      const hitStr = hitBonus >= 0 ? `+${hitBonus}` : `${hitBonus}`;
      const isRanged = Boolean(pendingWeaponAttack.rangeInfo?.isRanged);
      const maxAtk = getMaxAttacksPerAction(myCreature, wpn);
      const hasHelpAdv = Boolean(activeHelpBuff);
      const helpName = activeHelpBuff?.helperName || 'Aliado';
      if (hasHelpAdv) {
        setConsumedHelpTs(activeHelpBuff.ts);
      }
      setPlayerEco(prev => spendAttackActionEconomy(prev, maxAtk, false));
      setPendingWeaponAttack(null);
      rollDice(hasHelpAdv ? '2d20' : '1d20', `Ataque · ${myCreature.name}: ${wpn.name}${hasHelpAdv ? ' (Ventaja)' : ''}`, (tot, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        let d20;
        let d20Alt = null;
        if (hasHelpAdv && arr.length >= 2 && typeof arr[0] === 'number' && typeof arr[1] === 'number') {
          d20 = Math.max(arr[0], arr[1]);
          d20Alt = Math.min(arr[0], arr[1]);
        } else if (hasHelpAdv) {
          const r1 = typeof arr[0] === 'number' ? arr[0] : (Number(tot) || 10);
          const r2 = Math.floor(Math.random() * 20) + 1;
          d20 = Math.max(r1, r2);
          d20Alt = Math.min(r1, r2);
        } else {
          d20 = typeof arr[0] === 'number' ? arr[0] : (Number(tot) || 10);
        }
        const atkTotal = d20 + hitBonus;
        emitVttVfx(isRanged
          ? { kind: 'projectile', fromId: myCreatureId, toId: tokenId, damageType: dmgMeta.damageType || '' }
          : { kind: 'slash', targetId: tokenId, crit: d20 === 20, damageType: dmgMeta.damageType || '' }
        );
        const coverNote = cover.label ? ` · ${cover.label}` : '';
        const isCrit = d20 === 20;
        const isFumble = d20 === 1;
        const critNote = isCrit ? ' 💥 **¡CRÍTICO!**' : isFumble ? ' (**1 Nat**)' : '';
        const dmgStr = dmgMeta.diceExpr || dmgMeta.formula || '';
        let damageTotal = 0;
        if (dmgStr) {
          const compactDmg = String(dmgStr).replace(/\s+/g, '');
          const m = compactDmg.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
          if (m) {
            const cnt = Math.max(1, parseInt(m[1] || '1', 10) || 1) * (isCrit ? 2 : 1);
            const sides = Math.max(2, parseInt(m[2], 10) || 6);
            const dMod = parseInt(m[3] || '0', 10) || 0;
            let sum = dMod;
            for (let i = 0; i < cnt; i += 1) sum += Math.floor(Math.random() * sides) + 1;
            damageTotal = Math.max(0, sum);
          } else if (/^\d+$/.test(compactDmg)) {
            damageTotal = parseInt(compactDmg, 10) || 0;
          }
        }
        const rollDetail = hasHelpAdv
          ? `(🤝 Ventaja por Ayuda de ${helpName} · 2d20: **${d20}** y ${d20Alt} -> mejor **${d20}** ${hitStr} = **${atkTotal}**)`
          : `(d20: **${d20}** ${hitStr} = **${atkTotal}**)`;
        const dmgSummary = damageTotal > 0
          ? ` · Daño: **${damageTotal}**${dmgMeta.damageType ? ` ${dmgMeta.damageType}` : ''}${dmgStr ? ` (\`${dmgStr}\`${isCrit ? ' ×2' : ''})` : ''}`
          : (dmgStr ? ` · Daño \`${dmgStr}\`` : '');
        onSendLogEntry?.({
          id: `pwatk_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'player_combat_action',
          actionKind: 'weapon',
          attackerId: myCreatureId,
          targetId: tokenId,
          targetName: entity.name,
          weaponName: wpn.name,
          weaponMastery: wpn.weaponMastery || '',
          d20,
          attackTotal: atkTotal,
          isCrit,
          isFumble,
          damageTotal,
          damageType: dmgMeta.damageType || '',
          consumedHelpForId: hasHelpAdv ? myCreatureId : undefined,
          name: myCreature.name,
          text: `⚔️ **${myCreature.name}** ataca a **${entity.name}** con **${wpn.name}** ${rollDetail}${critNote}${dmgSummary}${coverNote}`,
          ts: Date.now(),
        });
      }, null, { force: true, skipLog: true });
      return;
    }

    if (pendingSpellTarget && e.button === 0) {
      e.stopPropagation();
      e.preventDefault();
      if (!myCreature) return;
      const sp = pendingSpellTarget;
      const nextSel = { ...(sp.selections || {}) };
      const curTotal = sp.repeatable
        ? Object.values(nextSel).reduce((a, b) => a + b, 0)
        : Object.keys(nextSel).length;
      const maxT = Math.max(1, Number(sp.maxTargets) || 1);
      if (sp.repeatable) nextSel[tokenId] = (nextSel[tokenId] || 0) + 1;
      else nextSel[tokenId] = 1;
      const nextTotal = curTotal + 1;
      if (nextTotal < maxT) {
        setPendingSpellTarget(prev => (prev ? { ...prev, selections: nextSel } : null));
        return;
      }
      setPendingSpellTarget(null);
      sp.onConfirmCast?.();
      const targetNames = Object.entries(nextSel).map(([tid, cnt]) => {
        const found = visibleTokens.find(v => v.id === tid);
        const nm = found?.entity?.name || 'Objetivo';
        return cnt > 1 ? `${nm} ×${cnt}` : nm;
      });
      const firstId = Object.keys(nextSel)[0];
      emitVttVfx(sp.isHealing
        ? { kind: 'heal', targetId: firstId }
        : { kind: 'projectile', fromId: myCreatureId, toId: firstId, damageType: sp.damageType || '' }
      );
      const hasSpellHelpAdv = Boolean(sp.isAttack && activeHelpBuff);
      const spellHelpName = activeHelpBuff?.helperName || 'Aliado';
      if (hasSpellHelpAdv) {
        setConsumedHelpTs(activeHelpBuff.ts);
      }
      const diceToRoll = sp.isAttack ? (hasSpellHelpAdv ? '2d20' : '1d20') : (sp.perHitDice || '');
      if (diceToRoll) {
        rollDice(diceToRoll, `${sp.spellName}: ${myCreature.name}${hasSpellHelpAdv ? ' (Ventaja)' : ''}`, (tot, rolls) => {
          const val = Number(tot) || 0;
          if (sp.isAttack) {
            const arr = Array.isArray(rolls) ? rolls : [];
            let d20;
            let d20Alt = null;
            if (hasSpellHelpAdv && arr.length >= 2 && typeof arr[0] === 'number' && typeof arr[1] === 'number') {
              d20 = Math.max(arr[0], arr[1]);
              d20Alt = Math.min(arr[0], arr[1]);
            } else if (hasSpellHelpAdv) {
              const r1 = typeof arr[0] === 'number' ? arr[0] : val;
              const r2 = Math.floor(Math.random() * 20) + 1;
              d20 = Math.max(r1, r2);
              d20Alt = Math.min(r1, r2);
            } else {
              d20 = typeof arr[0] === 'number' ? arr[0] : val;
            }
            const bonus = Number(sp.attackBonus) || 0;
            const totalAtk = d20 + bonus;
            const bSigned = bonus >= 0 ? `+${bonus}` : `${bonus}`;
            const atkDetail = hasSpellHelpAdv
              ? `(🤝 Ventaja por Ayuda de ${spellHelpName} · 2d20: **${d20}** y ${d20Alt} -> mejor **${d20}** ${bSigned} = **${totalAtk}**)`
              : `(d20: **${d20}** ${bSigned} = **${totalAtk}**)`;
            onSendLogEntry?.({
              id: `pspt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              kind: 'player_combat_action',
              consumedHelpForId: hasSpellHelpAdv ? myCreatureId : undefined,
              name: myCreature.name,
              text: `✨ **${myCreature.name}** lanza **${sp.spellName}** -> **${targetNames.join(', ')}** · ${atkDetail}${sp.perHitDice ? ` · Daño \`${sp.perHitDice}\`` : ''}.`,
              ts: Date.now(),
            });
          } else {
            if (sp.isHealing && firstId === myCreatureId && canEdit && onUpdateMyCreature) {
              const nextHp = Math.min(myCreature.maxHp || 0, (myCreature.currentHp || 0) + val);
              onUpdateMyCreature({ currentHp: nextHp });
            }
            onSendLogEntry?.({
              id: `pspt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              kind: 'player_combat_action',
              name: myCreature.name,
              text: `${sp.isHealing ? '💚' : '✨'} **${myCreature.name}** lanza **${sp.spellName}** → **${targetNames.join(', ')}** · **${val}**${sp.isHealing ? ' PG curados' : (sp.damageType ? ` ${sp.damageType}` : '')}.`,
              ts: Date.now(),
            });
          }
        }, null, { force: true, skipLog: true });
      } else {
        onSendLogEntry?.({
          id: `pspt_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'player_combat_action',
          name: myCreature.name,
          text: `✨ **${myCreature.name}** lanza **${sp.spellName}** → **${targetNames.join(', ')}**.`,
          ts: Date.now(),
        });
      }
      return;
    }

    if ((pendingPhysicalAction?.kind === 'shove' || pendingPhysicalAction?.kind === 'help' || pendingPhysicalAction?.kind === 'throw_potion') && e.button === 0) {
      e.stopPropagation();
      e.preventDefault();
      if (!myCreature) return;
      const act = pendingPhysicalAction;
      if (act.kind === 'throw_potion') {
        const myPos = act.actorPos || tokensPosRef.current[myCreatureId];
        if (myPos && cfg?.grid?.type !== 'none') {
          const scaleFt = cfg.grid?.scaleUnit === 'm'
            ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
            : (Number(cfg.grid?.scaleValue) || 5);
          const distFt = measureMapDistance(myPos, pos, cfg.grid, refW, refH).cells * scaleFt;
          if (distFt > 21) {
            showActionToast(`Demasiado lejos para lanzar poción (${Math.round(distFt)} ft, máx. 20 ft)`);
            return;
          }
        }
        setPendingPhysicalAction(null);
        setPlayerEco(prev => ({ ...prev, bonus: false }));
        const diceExpr = act.diceExpr || '2d4+2';
        const potionName = act.potionItem?.name || 'Poción de Curación';
        if (canEdit && onUpdateMyCreature && act.potionItem) {
          const curItems = Array.isArray(myCreature.items) ? myCreature.items : [];
          const nextItems = curItems
            .map(it => {
              if (it.id !== act.potionItem.id && it.name !== act.potionItem.name) return it;
              const q = Math.max(0, (Number(it.quantity ?? it.qty) || 1) - 1);
              return q <= 0 ? null : { ...it, quantity: q, qty: q };
            })
            .filter(Boolean);
          onUpdateMyCreature({ items: nextItems });
        }
        rollDice(diceExpr, `${potionName} · ${myCreature.name}`, (tot) => {
          const amt = Math.max(1, Number(tot) || 0);
          const healedSelf = tokenId === myCreatureId;
          if (healedSelf && canEdit && onUpdateMyCreature) {
            const nextHp = Math.min(Number(myCreature.maxHp) || amt, (Number(myCreature.currentHp) || 0) + amt);
            onUpdateMyCreature({ currentHp: nextHp });
          }
          emitVttVfx({ kind: 'heal', targetId: tokenId });
          onSendLogEntry?.({
            id: `ppot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'player_combat_action',
            actionKind: 'throw_potion',
            attackerId: myCreatureId,
            targetId: tokenId,
            targetName: entity.name,
            healAmount: amt,
            potionName,
            alreadyHealedSelf: healedSelf,
            name: myCreature.name,
            text: `🧪 **${myCreature.name}** usa **${potionName}** sobre **${entity.name}** -> **+${amt} PG**.`,
            ts: Date.now(),
          });
        }, null, { force: true, skipLog: true });
        return;
      }
      if (tokenId === myCreatureId) return;
      setPendingPhysicalAction(null);
      if (act.kind === 'help') {
        setPlayerEco(prev => ({ ...prev, action: false, attacksRemaining: 0 }));
        emitVttVfx({ kind: 'shield', targetId: tokenId, color: '#facc15' });
        onSendLogEntry?.({
          id: `phelp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'player_combat_action',
          actionKind: 'help',
          helperId: myCreatureId,
          helperName: myCreature.name,
          targetId: tokenId,
          name: myCreature.name,
          text: `🤝 **${myCreature.name}** usa **Ayudar** sobre **${entity.name}** (Ventaja en su próximo ataque: 2d20).`,
          ts: Date.now(),
        });
      } else {
        const strMod = Math.floor(((Number(myCreature.stats?.str) || 10) - 10) / 2);
        const pb = Number(myCreature.profBonus) || (Math.floor(((Number(myCreature.characterLevel) || 1) - 1) / 4) + 2);
        const saveDc = 8 + strMod + pb;
        setPlayerEco(prev => (prev.bonus !== false ? { ...prev, bonus: false } : { ...prev, action: false }));
        onSendLogEntry?.({
          id: `pshove_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'player_combat_action',
          actionKind: 'shove',
          attackerId: myCreatureId,
          targetId: tokenId,
          targetName: entity.name,
          saveDc,
          name: myCreature.name,
          text: `💪 **${myCreature.name}** intenta **Empujar / Derribar / Agarrar** a **${entity.name}** (D&D 2024 · Salvación FUE/DES CD ${saveDc}).`,
          ts: Date.now(),
        });
      }
      return;
    }

    const info = getTokenMoveInfo(tokenId, pos, entity);
    if (isAreaTool) return;
    if (!info.canMove) {
      if (info.isControlled) {
        e.stopPropagation();
        if (tokenId === myCreatureId && myCreature) {
          setActionMenuOpen(v => !v);
        } else if (onClickMyToken) {
          onClickMyToken(tokenId);
        }
      }
      return;
    }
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
      downClientX: e.clientX,
      downClientY: e.clientY,
      size: pos.size || 1,
    });
  };

  const rulerMeasure = useMemo(() => {
    if (!ruler) return null;
    return measureMapDistance(ruler.p1, ruler.p2, cfg.grid, refW, refH);
  }, [ruler, cfg.grid, refW, refH]);

  if (!tacticalBoard || !tacticalBoard.active) {
    return (
      <div className="ornate-frame relative rounded-2xl overflow-hidden border-2 border-[#8b6914]/55 shadow-xl min-h-[260px] flex items-center justify-center bg-[#140c07] mt-2">
        <img
          src="/themes/player-standby.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse at center, rgba(20,12,7,0.45) 0%, rgba(12,7,4,0.88) 100%)',
          }}
        />
        <div className="relative z-10 px-6 py-8 text-center max-w-md space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#2c1a0e]/85 border-2 border-[#d4a84b]/70 flex items-center justify-center shadow-lg">
            <i className="ph-bold ph-compass text-2xl text-[#f2d08b]"></i>
          </div>
          <h3 className="font-cinzel font-bold text-base text-[#f7ebd2] tracking-wide drop-shadow">
            El DM está preparando la escena…
          </h3>
          <p className="text-xs text-[#e8d5b0]/85 leading-relaxed">
            Cuando el Dungeon Master proyecte el Tablero Táctico en vivo, aparecerá aquí automáticamente.
          </p>
        </div>
      </div>
    );
  }

  const scaleText = formatScaleLabel(cfg.grid);

  const content = (
    <div className={`flex flex-col select-none ${
      fullViewportMode
        ? 'flex-1 min-w-0 min-h-0 bg-[#0d0906] text-[#f2e0b6]'
        : fullscreen
          ? 'fixed inset-0 z-50 bg-[#0d0906] text-[#f2e0b6]'
          : 'rounded-xl overflow-hidden border border-[#8b6914]/45 bg-[#120c07] text-[#f2e0b6] mt-2'
    }`}>
      {/* Toolbar */}
      <div className="px-3 py-2 bg-[#1c120a] border-b border-[#8b6914]/40 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {extraHeaderLeft}
          <span className="inline-flex items-center gap-1.5 font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
            <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse flex-shrink-0"></span>
            {tacticalBoard.title || 'Mapa Táctico'}
          </span>
          {scaleText && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/20 text-[#f2d08b] border border-[#8b6914]/35">
              {scaleText}
            </span>
          )}
          {!tacticalBoard?.allowPlayerMove ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/35">
              <i className="ph-bold ph-lock-simple text-[10px]"></i>
              Movimiento bloqueado por el DM
            </span>
          ) : (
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
                {inCombat && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-cinzel font-black px-2.5 py-0.5 rounded-full bg-[#facc15] text-[#1a0e05] shadow-sm animate-pulse">
                    <i className="ph-bold ph-swords text-[10px]"></i>
                    <span>¡ES TU TURNO!</span>
                  </span>
                )}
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
                {inCombat && isTacticalScale && toolbarMoveInfo.baseFt > 0 && activeControlledToken && (() => {
                  const cannotUndash = toolbarMoveInfo.dashed && toolbarMoveInfo.movedFt > toolbarMoveInfo.baseFt + 0.5;
                  const noActionForDash = !toolbarMoveInfo.dashed && activeControlledToken.id === myCreatureId && playerEco.action === false;
                  return (
                    <button
                      type="button"
                      disabled={cannotUndash || noActionForDash}
                      onClick={() => {
                        const tid = activeControlledToken.id;
                        const wasDashed = Boolean(dashedByToken[tid]);
                        setDashedByToken(prev => ({ ...prev, [tid]: !wasDashed }));
                        if (tid === myCreatureId) {
                          setPlayerEco(prev => (
                            !wasDashed
                              ? { ...prev, action: false, attacksRemaining: 0 }
                              : { ...prev, action: true }
                          ));
                        }
                      }}
                      title={
                        toolbarMoveInfo.dashed
                          ? (cannotUndash
                            ? 'Ya gastaste más de tu velocidad base (deshaz movimiento antes de quitar Correr)'
                            : 'Correr activo (×2 velocidad): clic para desactivar')
                          : noActionForDash
                            ? 'Ya gastaste tu Acción en este turno (no puedes Correr)'
                            : 'Acción Correr (Dash): gasta tu Acción y duplica la velocidad este turno'
                      }
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                        toolbarMoveInfo.dashed
                          ? 'bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] border-[#facc15]'
                          : 'bg-[#d4a84b]/20 hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] border-[#d4a84b]/45'
                      }`}
                    >
                      <i className="ph-bold ph-lightning text-[10px]"></i>
                      {toolbarMoveInfo.dashed
                        ? <><span>Corriendo ×2</span><i className="ph-bold ph-x text-[9px] ml-0.5"></i></>
                        : <span>Correr (+{formatDistances(`${toolbarMoveInfo.baseFt} ft`, distanceUnit)})</span>}
                    </button>
                  );
                })()}
                {activeControlledToken && (moveHistoryByToken[activeControlledToken.id]?.length || 0) > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleUndoMove(activeControlledToken.id)}
                      title="Deshacer último movimiento y recuperar los pies gastados (Ctrl+Z)"
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] hover:bg-[#5c3317] text-[#f2d08b] border border-[#d4a84b]/50 transition-colors"
                    >
                      <i className="ph-bold ph-arrow-u-up-left text-[10px]"></i>
                      <span>Deshacer</span>
                    </button>
                    {(moveHistoryByToken[activeControlledToken.id]?.length || 0) > 1 && (
                      <button
                        type="button"
                        onClick={() => handleResetMoveToOrigin(activeControlledToken.id)}
                        title="Volver a la casilla de origen de este turno y reiniciar todo el movimiento"
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2c1a0e] hover:bg-[#5c3317] text-[#c9a96e] hover:text-[#f2e0b6] border border-[#8b6914]/45 transition-colors"
                      >
                        <i className="ph-bold ph-arrow-counter-clockwise text-[10px]"></i>
                        <span>Origen</span>
                      </button>
                    )}
                  </>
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
                {cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setShowTerrainLayers(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                    title="Mostrar / ocultar marcas de terreno difícil, cobertura y altura (no afecta a la Niebla)"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-mountains text-sm text-[#f59e0b]"></i>
                      <span>Capas de terreno</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      showTerrainLayers ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{showTerrainLayers ? 'SÍ' : 'NO'}</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#8b6914]/30" />
                <div className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="font-bold text-[#c9a96e] text-[11px]">Zoom</span>
                  <div className="inline-flex items-center bg-[#2c1a0e] border border-[#8b6914]/45 rounded-lg overflow-hidden text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const bc = boundsCameraRef.current;
                        const minZ = bc ? bc.minZoom : 0.6;
                        setZoom(z => {
                          const nextZ = Math.max(minZ, +(z / 1.2).toFixed(2));
                          if (bc) setPan(p => bc.clampPan(p, nextZ));
                          return nextZ;
                        });
                      }}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                    >−</button>
                    <button
                      type="button"
                      onClick={() => {
                        const bc = boundsCameraRef.current;
                        if (bc) {
                          const nextZ = +bc.minZoom.toFixed(3);
                          setZoom(nextZ);
                          setPan(bc.clampPan({
                            x: (0.5 - bc.cx) * fittedBox.width * nextZ,
                            y: (0.5 - bc.cy) * fittedBox.height * nextZ,
                          }, nextZ));
                        } else {
                          setZoom(1);
                          setPan({ x: 0, y: 0 });
                        }
                      }}
                      className="px-2 py-1 font-mono text-[10.5px] hover:bg-[#3d2512]"
                    >{Math.round(zoom * 100)}%</button>
                    <button
                      type="button"
                      onClick={() => {
                        const bc = boundsCameraRef.current;
                        setZoom(z => {
                          const nextZ = Math.min(4.5, +(z * 1.2).toFixed(2));
                          if (bc) setPan(p => bc.clampPan(p, nextZ));
                          return nextZ;
                        });
                      }}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                    >+</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !sfxMuted;
              setVttSfxMuted(next);
              setSfxMuted(next);
              if (!next) playVttSfx('turn');
            }}
            title={sfxMuted ? 'Activar sonidos táctiles (SFX)' : 'Silenciar sonidos táctiles (SFX)'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
              sfxMuted
                ? 'border-[#8b6914]/35 bg-[#1c120a] text-[#78716c]'
                : 'border-[#4ade80]/45 bg-[#14532d]/45 text-[#bbf7d0]'
            }`}
          >
            <i className={`ph-bold ${sfxMuted ? 'ph-speaker-slash' : 'ph-speaker-high'} text-xs`}></i>
          </button>

          <button
            type="button"
            onClick={handleCenterOnActive}
            title="Centrar cámara en el turno activo (o en tu peana)"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#8b6914]/40 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2d08b] text-[10.5px] font-bold transition-colors"
          >
            <i className="ph-bold ph-crosshair text-xs"></i>
          </button>

          {extraHeaderRight}

          {/* 3. Fullscreen 1-click button (only when embedded in tab) */}
          {!fullViewportMode && (
            <button
              type="button"
              onClick={() => setFullscreen(v => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#d4a84b]/45 bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
              title={fullscreen ? 'Salir de pantalla completa' : 'Ver a pantalla completa'}
            >
              <i className={`ph-bold ${fullscreen ? 'ph-arrows-in' : 'ph-arrows-out'} text-xs`}></i>
            </button>
          )}
        </div>
      </div>

      {/* Viewport + optional docked right panel (below full-width toolbar, like DM VTT) */}
      <div
        className={`relative flex overflow-hidden ${
          fullscreen || fullViewportMode ? 'flex-1 min-h-0' : 'h-[430px] sm:h-[520px]'
        }`}
      >
        <div
          ref={viewportRef}
          onContextMenu={e => handleViewportContextMenu(e, null)}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          className={`relative flex-1 min-w-0 h-full overflow-hidden flex items-center justify-center ${
            activeViewBounds ? 'bg-[#050403]' : 'vtt-table-surface'
          } ${
            spacePressed ? 'cursor-grab active:cursor-grabbing' : isAreaTool ? 'cursor-crosshair' : mapLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
          style={{ touchAction: 'none' }}
        >
        {/* BG3-style Top Initiative Portrait Bar (strict Fog-of-War: only visible tokens) */}
        {/* Ambient Weather + Vignette + Scene Transition */}
        <VttWeatherCanvas
          weather={tacticalBoard?.weather || 'none'}
          active={Boolean(tacticalBoard?.active)}
        />
        <div className="vtt-map-vignette" aria-hidden="true" />
        <VttSceneTransition
          sceneKey={tacticalBoard?.mapId || tacticalBoard?.imageUrl || null}
          title={tacticalBoard?.mapName || ''}
          subtitle={turnIndex >= 0 ? `Ronda ${round}` : ''}
          active={Boolean(tacticalBoard?.active)}
        />
        {turnIndex >= 0 && visibleTokens.length > 0 && (
          <VttInitiativeBar
            creatures={visibleTokens.map(v => ({
              ...v.entity,
              initiative: v.entity.initiative ?? v.pos?.initiative ?? 0,
            }))}
            round={round}
            turnIndex={turnIndex}
            activeCreatureId={activeCreatureId}
            activeGroupId={activeGroupId}
            isPlayerView={true}
            onSelectCreature={(cid) => {
              const target = visibleTokens.find(v => v.id === cid);
              if (!target || !fittedBox.width || !fittedBox.height) return;
              const tx = (0.5 - target.pos.x) * fittedBox.width * zoom;
              const ty = (0.5 - target.pos.y) * fittedBox.height * zoom;
              const rawPan = { x: Math.round(tx), y: Math.round(ty) };
              const bc = boundsCameraRef.current;
              setPan(bc ? bc.clampPan(rawPan, zoom) : (mapLocked ? clampLockedPan(rawPan, zoom) : rawPan));
            }}
          />
        )}

        <TacticalTerrainLegend
          cellLayers={cellLayers}
          showTerrainLayers={showTerrainLayers}
          onToggleTerrainLayers={() => setShowTerrainLayers(v => !v)}
        />

        {/* Online Targeting Banner (Weapon / Spell / Shove / Jump / Help) */}
        {(pendingWeaponAttack || pendingSpellAoe || pendingSpellTarget || pendingPhysicalAction) && (
          <div
            onPointerDown={e => e.stopPropagation()}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#3a1515]/95 border-2 border-[#f59e0b] text-[#fef3c7] shadow-2xl text-xs font-bold backdrop-blur-md"
          >
            <i className="ph-bold ph-crosshair text-sm text-[#fbbf24] animate-pulse"></i>
            <span>
              {pendingWeaponAttack
                ? `${pendingWeaponAttack.weapon.name} — Haz clic en un objetivo`
                : pendingSpellAoe
                  ? `${pendingSpellAoe.spellName} — Arrastra en el mapa para lanzar`
                  : pendingSpellTarget
                    ? `${pendingSpellTarget.spellName}: Elige objetivo(s)`
                    : pendingPhysicalAction?.kind === 'jump'
                      ? `Saltar (máx. ${pendingPhysicalAction.rangeFt} ft): Haz clic en una casilla`
                      : pendingPhysicalAction?.kind === 'shove'
                        ? 'Empujar / Agarrar: Haz clic en un objetivo adyacente'
                        : pendingPhysicalAction?.kind === 'throw_potion'
                          ? `Lanzar ${pendingPhysicalAction.potionItem?.name || 'poción'}: Haz clic en un objetivo (máx. 20 ft)`
                          : 'Ayudar: Haz clic en un aliado adyacente'}
            </span>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setPendingWeaponAttack(null);
                setPendingSpellAoe(null);
                setPendingSpellTarget(null);
                setPendingPhysicalAction(null);
                setTool('move');
                setRuler(null);
              }}
              className="px-2 py-0.5 rounded-full bg-[#1c120a] hover:bg-[#2c1a0e] text-[#fde68a] text-[10px] font-bold"
            >
              Cancelar (Esc)
            </button>
          </div>
        )}

        {/* Online Action Toast */}
        {actionToast && (
          <div className="absolute bottom-[5.25rem] left-1/2 -translate-x-1/2 z-[62] px-3.5 py-1.5 rounded-xl bg-[#7c2d12]/95 border border-[#fb923c]/70 text-[#ffedd5] text-xs font-bold shadow-2xl pointer-events-none">
            {actionToast}
          </div>
        )}

        {/* BG3 Turn Economy + Slim Customizable Hotbar for online player */}
        {myCreature && visibleTokens.some(v => v.id === myCreatureId) && (
          <VttTurnEconomyBar
            creature={myCreature}
            helpBuff={activeHelpBuff}
            economy={{
              ...playerEco,
              moveUsedFt: movedByToken[myCreatureId] || 0,
              bonusMoveFt: (inCombat && tacticalBoard?.turnBonusMoveFt?.round === round && tacticalBoard?.turnBonusMoveFt?.turnIndex === turnIndex)
                ? Math.max(0, Number(tacticalBoard.turnBonusMoveFt.byId?.[myCreatureId]) || 0)
                : 0,
              dashed: Boolean(dashedByToken[myCreatureId]),
            }}
            isActiveTurn={isMyTurn}
            combatActive={inCombat}
            isPlayerView={true}
            onEndTurn={isMyTurn ? onEndMyTurn : null}
            onUpdateClassResource={canEdit && onUpdateMyCreature ? (_cid, key, val) => {
              const cur = myCreature.classResources || {};
              onUpdateMyCreature({ classResources: { ...cur, [key]: { ...(cur[key] || {}), current: val } } });
            } : null}
            onOpenActionMenu={() => setActionMenuOpen(v => !v)}
          />
        )}

        {/* Expedition 33-style Floating Token Action Menu beside player's own token */}
        {actionMenuOpen && myCreature && (() => {
          const myVis = visibleTokens.find(v => v.id === myCreatureId);
          const vpRect = viewportRef.current?.getBoundingClientRect();
          const boxRect = mapBoxRef.current?.getBoundingClientRect();
          if (!myVis || !vpRect || !boxRect) return null;
          const tokenX = (boxRect.left - vpRect.left) + myVis.pos.x * boxRect.width;
          const tokenY = (boxRect.top - vpRect.top) + myVis.pos.y * boxRect.height;
          const flipLeft = tokenX > vpRect.width * 0.48;
          const anchorX = Math.max(16, Math.min(vpRect.width - 16, flipLeft ? tokenX - 28 : tokenX + 28));
          const anchorY = Math.max(110, Math.min(vpRect.height - 130, tokenY));
          return (
            <VttTokenActionMenu
              creature={myCreature}
              economy={{
                ...playerEco,
                moveUsedFt: movedByToken[myCreatureId] || 0,
                bonusMoveFt: (inCombat && tacticalBoard?.turnBonusMoveFt?.round === round && tacticalBoard?.turnBonusMoveFt?.turnIndex === turnIndex)
                  ? Math.max(0, Number(tacticalBoard.turnBonusMoveFt.byId?.[myCreatureId]) || 0)
                  : 0,
                dashed: Boolean(dashedByToken[myCreatureId]),
              }}
              isPlayerView={true}
              anchorX={anchorX}
              anchorY={anchorY}
              flipLeft={flipLeft}
              onOpenFullSheet={() => {
                setActionMenuOpen(false);
                onClickMyToken?.(myCreatureId);
              }}
              onUpdateClassResource={canEdit && onUpdateMyCreature ? (_cid, key, val) => {
                const cur = myCreature.classResources || {};
                onUpdateMyCreature({ classResources: { ...cur, [key]: { ...(cur[key] || {}), current: val } } });
              } : null}
              onSendLogEntry={onSendLogEntry}
              onClose={() => setActionMenuOpen(false)}
            />
          );
        })()}
        {contextMenu && (() => {
          const targetVis = contextMenu.tokenId ? visibleTokens.find(v => v.id === contextMenu.tokenId) : null;
          const targetInfo = targetVis ? getTokenMoveInfo(targetVis.id, targetVis.pos, targetVis.entity) : null;
          const hasUndo = targetVis && (moveHistoryByToken[targetVis.id]?.length || 0) > 0;
          return (
            <div
              onPointerDown={e => e.stopPropagation()}
              onContextMenu={e => e.preventDefault()}
              style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
              className="absolute z-50 w-52 rounded-xl bg-[#1c120a]/98 border border-[#d4a84b]/65 shadow-2xl p-1.5 text-xs text-[#f2e0b6] backdrop-blur-md space-y-0.5"
            >
              {targetVis && targetInfo?.isControlled ? (
                <>
                  <div className="px-2 py-1 border-b border-[#8b6914]/35 font-cinzel font-bold text-[#f2d08b] truncate">
                    {targetVis.entity.name}
                  </div>
                  {onClickMyToken && (
                    <button
                      type="button"
                      onClick={() => { onClickMyToken(targetVis.id); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-user-circle text-sm text-[#d4a84b]"></i>
                      <span>Ver ficha</span>
                    </button>
                  )}
                  {inCombat && isTacticalScale && targetInfo.isTurnActive && !targetInfo.dashed && targetInfo.baseFt > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDashedByToken(prev => ({ ...prev, [targetVis.id]: true }));
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left text-[#fef08a]"
                    >
                      <i className="ph-bold ph-lightning text-sm text-[#facc15]"></i>
                      <span>Correr (+{formatDistances(`${targetInfo.baseFt} ft`, distanceUnit)})</span>
                    </button>
                  )}
                  {hasUndo && (
                    <button
                      type="button"
                      onClick={() => { handleUndoMove(targetVis.id); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-arrow-u-up-left text-sm text-[#38bdf8]"></i>
                      <span>Deshacer movimiento</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const tx = (0.5 - targetVis.pos.x) * fittedBox.width * zoom;
                      const ty = (0.5 - targetVis.pos.y) * fittedBox.height * zoom;
                      const rawPan = { x: Math.round(tx), y: Math.round(ty) };
                      const bc = boundsCameraRef.current;
                      setPan(bc ? bc.clampPan(rawPan, zoom) : (mapLocked ? clampLockedPan(rawPan, zoom) : rawPan));
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                  >
                    <i className="ph-bold ph-crosshair text-sm text-[#38bdf8]"></i>
                    <span>Centrar cámara aquí</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="px-2 py-1 border-b border-[#8b6914]/35 font-cinzel font-bold text-[#f2d08b] text-[11px]">
                    Acciones del Mapa
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const myName = partyInfo.find(x => x.id === myCreatureId)?.name || 'Jugador';
                      const ping = { id: `ping_${Date.now()}`, x: contextMenu.normX, y: contextMenu.normY, color: '#38bdf8', name: myName, ts: Date.now() };
                      lastRemotePingIdRef.current = ping.id;
                      if (!isMyPresenceOnBoard) return;
                      showPingLocal(ping);
                      onSendPing?.({ x: contextMenu.normX, y: contextMenu.normY });
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                  >
                    <i className="ph-bold ph-broadcast text-sm text-[#38bdf8]"></i>
                    <span>Enviar Ping aquí</span>
                  </button>
                  <div className="px-2 py-1">
                    <div className="text-[9.5px] uppercase font-bold text-[#a08060] mb-1">Medir / Plantilla</div>
                    <div className="flex items-center gap-1">
                      {AREA_TOOLS.map(at => (
                        <button
                          key={at.id}
                          type="button"
                          title={at.label}
                          onClick={() => { setTool(at.id); setContextMenu(null); }}
                          className="flex-1 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 flex items-center justify-center"
                        >
                          <i className={`ph-bold ${at.icon} text-xs`} style={{ color: at.color }}></i>
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { handleCenterOnActive(); setContextMenu(null); }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                  >
                    <i className="ph-bold ph-crosshair text-sm text-[#d4a84b]"></i>
                    <span>Centrar en turno activo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const bc = boundsCameraRef.current;
                      if (bc) {
                        const nextZ = +bc.minZoom.toFixed(3);
                        setZoom(nextZ);
                        setPan(bc.clampPan({
                          x: (0.5 - bc.cx) * fittedBox.width * nextZ,
                          y: (0.5 - bc.cy) * fittedBox.height * nextZ,
                        }, nextZ));
                      } else {
                        setZoom(1);
                        setPan({ x: 0, y: 0 });
                      }
                      setContextMenu(null);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left text-[#c9a96e]"
                  >
                    <i className="ph-bold ph-arrows-in-simple text-sm"></i>
                    <span>Restablecer zoom (100%)</span>
                  </button>
                </>
              )}
            </div>
          );
        })()}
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
              {ruler && ruler.kind !== 'ruler' && aoeAffectedVisible.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#3d2512] border border-[#fb923c]/55 text-[#fed7aa] text-[10px] font-bold">
                  <i className="ph-bold ph-crosshair text-[10px]"></i>
                  {aoeAffectedVisible.length} en área: {aoeAffectedVisible.slice(0, 3).map(v => v.entity.name).join(', ')}{aoeAffectedVisible.length > 3 ? ` +${aoeAffectedVisible.length - 3}` : ''}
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
        {!isMyPresenceOnBoard ? (
          <div className="absolute inset-0 z-30 bg-[#0b0704] flex items-center justify-center p-6 text-center">
            <div className="max-w-sm rounded-2xl bg-[#1c120a] border border-[#8b6914]/50 p-6 space-y-3 shadow-2xl">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#2c1a0e] border border-[#d4a84b]/45 flex items-center justify-center">
                <i className="ph-bold ph-eye-slash text-2xl text-[#d4a84b]"></i>
              </div>
              <h3 className="font-cinzel font-bold text-base text-[#f2d08b]">
                No te encuentras en esta escena
              </h3>
              <p className="text-xs text-[#c9a96e] leading-relaxed">
                Tu personaje no está ubicado en este escenario actualmente. Puedes seguir usando tu ficha, chat, diario e inventario.
              </p>
            </div>
          </div>
        ) : (
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <div
            ref={mapBoxRef}
            className={`relative overflow-hidden ${
              activeViewBounds
                ? 'border-0 shadow-none bg-[#050403]'
                : 'shadow-2xl border border-[#8b6914]/40 bg-[#120c07]'
            }`}
            style={{ width: `${fittedBox.width}px`, height: `${fittedBox.height}px` }}
          >
            {tacticalBoard.imageUrl && (
              <div style={metrics.stageStyle} className="pointer-events-none">
                <img
                  ref={imgRef}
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
                  strokeDasharray={getGridStrokeDasharray(cfg.grid)}
                  strokeLinecap={cfg.grid.lineStyle === 'dotted' ? 'round' : undefined}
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

            {/* Terrain, Cover & Elevation cell layers (below tokens, toggleable) */}
            {showTerrainLayers && (
              <TacticalCellLayersSvg
                cellLayers={cellLayers}
                grid={cfg.grid}
                vw={refW}
                vh={refH}
                isPlayerView={true}
                mode="terrain"
              />
            )}

            {/* Token Auras / Emanations */}
            <TokenAurasOverlaySvg
              items={visibleTokens.map(({ id, pos }) => {
                const isDr = draggingSelf?.tokenId === id;
                const opt = optimisticPositions[id];
                return {
                  id,
                  x: isDr ? draggingSelf.rawX : (opt ? opt.x : pos.x),
                  y: isDr ? draggingSelf.rawY : (opt ? opt.y : pos.y),
                  size: pos.size || 1,
                  aura: pos.aura || null,
                };
              })}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
            />

            {/* Persistent Pinned Spell Areas from DM */}
            <PinnedAreasOverlaySvg
              areas={tacticalBoard?.pinnedAreas || []}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
            />

            {/* Revealed Check & Hazard Zones (filtered per PJ) */}
            {visiblePlayerZones.length > 0 && (
              <VttCheckZonesOverlaySvg
                zones={visiblePlayerZones}
                isPlayerView={true}
                vw={refW}
                vh={refH}
                onPlayerZoneClick={(info) => setInspectedElement(info)}
              />
            )}

            {/* Revealed Interactive Pins (filtered per PJ) */}
            {visiblePlayerPins.map(pin => {
              const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.note;
              return (
                <button
                  key={`ppin_${pin.id}`}
                  type="button"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation();
                    setInspectedElement({
                      pinId: pin.id,
                      kind: pin.kind,
                      title: pin.label || meta.label,
                      description: stripObsidianWikilinks(pin.description || ''),
                      icon: pin.icon || meta.icon,
                      color: meta.color,
                      triggered: Boolean(pin.triggered),
                      targetMapId: pin.targetMapId || '',
                      targetMapTitle: pin.targetMapTitle || '',
                      allowPlayerUse: Boolean(pin.allowPlayerUse),
                    });
                  }}
                  style={{
                    position: 'absolute',
                    left: `${(pin.x ?? 0.5) * 100}%`,
                    top: `${(pin.y ?? 0.5) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: 13,
                    backgroundColor: 'rgba(20, 13, 7, 0.92)',
                    borderColor: meta.color,
                  }}
                  title={pin.label || meta.label}
                  className="group/ppin w-7 h-7 rounded-full border-2 shadow-lg flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                >
                  <PinRpgIcon icon={pin.icon || meta.icon} size={15} style={{ color: meta.color }} />
                  <span className="pointer-events-none opacity-0 group-hover/ppin:opacity-100 transition-opacity absolute bottom-full mb-1.5 px-2 py-0.5 rounded-md bg-[#140d07]/95 border border-[#8b6914]/65 text-[10px] font-cinzel font-bold text-[#f2e0b6] whitespace-nowrap shadow-xl z-30">
                    {pin.label || meta.label}
                  </span>
                </button>
              );
            })}

            {/* Shared Animated Ping Beacon */}
            <MapPingOverlaySvg ping={activePing} vw={refW} vh={refH} />

            {/* Tactical Walls, Doors & Climbable Barriers */}
            <TacticalWallsOverlaySvg
              walls={boardWalls}
              vw={refW}
              vh={refH}
              isDm={false}
              showWallsToPlayers={showWallsToPlayers}
              hitWallIds={dragWallCheck.hitWallIds}
              climbWallIds={dragWallCheck.climbWallIds}
              onToggleWallOpen={(wallId) => {
                const w = boardWalls.find(item => item?.id === wallId);
                if (!w || w.kind !== 'door' || w.locked) return;
                const myPos = effectiveTokensMap?.[myCreatureId];
                if (myPos && cfg?.grid?.type !== 'none') {
                  const mid = { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 };
                  const scaleFt = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const distFt = measureMapDistance(myPos, mid, cfg.grid, refW, refH).cells * scaleFt;
                  if (distFt > 12.5) {
                    showActionToast(`Acércate a la puerta para interactuar (${Math.round(distFt)} ft)`);
                    return;
                  }
                }
                const nextOpen = !w.open;
                onSendLogEntry?.({
                  id: `pdoor_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  kind: 'door_toggle',
                  mapId: tacticalBoard?.mapId || '',
                  wallId,
                  nextOpen,
                  playerCreatureId: myCreatureId,
                  name: myCreature?.name || 'Jugador',
                  text: `🚪 **${myCreature?.name || 'Jugador'}** ${nextOpen ? 'abre' : 'cierra'} una puerta.`,
                  ts: Date.now(),
                });
                showActionToast(nextOpen ? 'Abriendo puerta...' : 'Cerrando puerta...');
              }}
            />

            {/* Ambient Lighting, Torches & Darkvision Mask Layer (synced live from DM) */}
            {lightingConfig.ambientLevel !== 'day' && (
              <VttLightingSvg
                refW={refW}
                refH={refH}
                grid={cfg.grid}
                creatures={lightingCreatures}
                placements={effectiveTokensMap}
                explorationCfg={{ torches: lightingConfig.torches }}
                ambientLevel={lightingConfig.ambientLevel}
                extraLights={lightingConfig.extraLights}
                mapProps={Array.isArray(tacticalBoard?.props) ? tacticalBoard.props : []}
                walls={boardWalls}
                isDmView={false}
                viewerCreatureIds={myViewerIds}
              />
            )}

            {/* Opaque Fog of War + Dynamic Per-PJ Memory Penumbra (above tokens) */}
            <TacticalCellLayersSvg
              cellLayers={cellLayers}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
              isPlayerView={true}
              mode="fog"
              liveVisibleCells={myLiveVisibleCells}
              exploredCells={myExploredCells}
            />

            {/* Spell Area / Ruler Measurement Template */}
            <SpellAreaOverlaySvg
              template={ruler}
              grid={cfg.grid}
              vw={refW}
              vh={refH}
            />

            {/* Brief motion trails when DM or another player moves a visible token */}
            {remoteTrails.length > 0 && (
              <svg
                viewBox={`0 0 ${refW} ${refH}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none z-20"
              >
                {remoteTrails.map(tr => {
                  const vis = visibleTokens.find(v => v.id === tr.id);
                  if (!vis) return null;
                  const st = TYPE_RING[vis.entity?.type] || TYPE_RING.neutral;
                  const x1 = tr.fromX * refW;
                  const y1 = tr.fromY * refH;
                  const x2 = tr.toX * refW;
                  const y2 = tr.toY * refH;
                  return (
                    <g key={tr.key} opacity="0.82">
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={st.border}
                        strokeWidth="3"
                        strokeDasharray="6 5"
                        strokeLinecap="round"
                      />
                      <circle cx={x1} cy={y1} r="5" fill={st.border} opacity="0.7" />
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Movement Overlay SVG */}
            {draggingSelf && dragMeasure ? (
              <svg
                viewBox={`0 0 ${refW} ${refH}`}
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none z-[25]"
              >
                {(() => {
                  const pts = effectiveDragPath.map(p => ({ x: p.x * refW, y: p.y * refH }));
                  if (pts.length < 2) return null;
                  const polyStr = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  const lastA = pts[pts.length - 2];
                  const lastB = pts[pts.length - 1];
                  const mx = (lastA.x + lastB.x) / 2;
                  const my = (lastA.y + lastB.y) / 2;
                  const strokeColor = dragBlocked ? '#ef4444' : (dragWallCheck.climbCrossings > 0 ? '#34d399' : (dragWallCheck.routed ? '#38bdf8' : (dragMeasure.difficultCells > 0 ? '#f59e0b' : '#facc15')));
                  const textFill = dragBlocked ? '#fecaca' : (dragWallCheck.climbCrossings > 0 ? '#a7f3d0' : (dragWallCheck.routed ? '#bae6fd' : '#fef08a'));
                  const boxLabel = dragWallCheck.blocked
                    ? (dragWallCheck.blockedBy === 'door'
                      ? 'Sin camino · Puerta cerrada'
                      : dragWallCheck.blockedBy === 'climbable'
                        ? 'Sin camino · Requiere permiso DM para escalar'
                        : 'Sin camino · Bloqueado por muro')
                    : dragExceedsSpeed
                      ? `${dragMeasure.label} (máx. ${formatDistances(`${activeRemainingFt} ft`, distanceUnit)})`
                      : dragWallCheck.routed
                        ? `Rodeo · ${dragMeasure.label}`
                        : dragWallCheck.climbCrossings > 0
                          ? `${dragMeasure.label} · Escalar (+${formatDistances(`${climbExtraFt} ft`, distanceUnit)})`
                          : dragMeasure.label;
                  const boxW = Math.max(122, boxLabel.length * 7.1 + 18);
                  return (
                    <g>
                      <polyline points={polyStr} fill="none" stroke={strokeColor} strokeWidth="3" strokeDasharray="8 5" strokeLinejoin="round" />
                      {pts.slice(0, -1).map((pt, i) => (
                        <circle key={i} cx={pt.x} cy={pt.y} r={i === 0 ? 5 : 4} fill={i === 0 ? strokeColor : '#38bdf8'} opacity="0.9" />
                      ))}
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
                    border: dragBlocked ? '2px dashed rgba(239, 68, 68, 0.9)' : '2px dashed rgba(250, 204, 21, 0.85)',
                    backgroundColor: dragBlocked ? 'rgba(239, 68, 68, 0.18)' : 'rgba(250, 204, 21, 0.14)',
                    transition: 'left 110ms cubic-bezier(0.22, 1, 0.36, 1), top 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              );
            })()}

            {/* Subtle turn-origin marker for controlled tokens that have moved this turn */}
            {visibleTokens.map(({ id, pos }) => {
              const hist = moveHistoryByToken[id];
              if (!hist || hist.length === 0) return null;
              const origin = hist[0];
              const originD = Math.max(20, getTokenDiameterPx(cfg.grid, fittedBox.width, pos.size || 1));
              return (
                <div
                  key={`origin-${id}`}
                  className="pointer-events-none rounded-full flex items-center justify-center"
                  style={{
                    position: 'absolute',
                    left: `${origin.x * 100}%`,
                    top: `${origin.y * 100}%`,
                    width: `${originD}px`,
                    height: `${originD}px`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: 12,
                    border: '2px dashed rgba(56, 189, 248, 0.55)',
                    backgroundColor: 'rgba(56, 189, 248, 0.08)',
                  }}
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]/75" />
                </div>
              );
            })}

            {/* Visible VTT Objects (players can click notes/containers/levers within 10 ft) */}
            {visibleProps.filter(prop => {
              const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
              return !(prop.hidden ?? Boolean(meta.hiddenForPlayers));
            }).map(prop => {
              const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
              const isOpen = openPinId === `pprop-${prop.id}`;
              const displayTitle = prop.title || meta.name;
              const displayMsg = prop.message ?? meta.defaultMessage ?? '';
              const isInteractive = meta.interactionKind === 'note' || meta.interactionKind === 'container' || meta.interactionKind === 'scenery' || meta.interactionKind === 'mechanism';
              const handlePropClick = (e) => {
                e.stopPropagation();
                if (!isInteractive) return;
                const myPos = effectiveTokensMap?.[myCreatureId];
                if (myPos && cfg?.grid?.type !== 'none') {
                  const scaleFt = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const distFt = measureMapDistance(myPos, prop, cfg.grid, refW, refH).cells * scaleFt;
                  if (distFt > 10.8) {
                    setActionToast(`Acércate a 10 ft o menos de "${displayTitle}" para interactuar (${Math.round(distFt)} ft).`);
                    setTimeout(() => setActionToast(''), 2600);
                    return;
                  }
                }
                if (meta.interactionKind === 'container') {
                  setOpenPinId(`pcontainer-${prop.id}`);
                  return;
                }
                setOpenPinId(prev => (prev === `pprop-${prop.id}` ? null : `pprop-${prop.id}`));
              };
              return (
                <div
                  key={`pprop-${prop.id}`}
                  onPointerDown={e => { if (isInteractive) e.stopPropagation(); }}
                  onClick={handlePropClick}
                  title={isInteractive ? `${displayTitle} · Clic para interactuar (≤10 ft)` : displayTitle}
                  className={`absolute select-none ${isInteractive ? 'cursor-pointer group' : 'pointer-events-none'} ${prop.opened ? 'opacity-65' : ''}`}
                  style={{
                    left: `${prop.x * 100}%`,
                    top: `${prop.y * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: isOpen ? 40 : 14,
                  }}
                >
                  <div className={`relative ${Number(prop.scale) >= 2 ? 'w-16 h-16' : 'w-10 h-10'} flex items-center justify-center transition-transform group-hover:scale-110`}>
                    {(prop.kind === 'brazier' || prop.kind === 'campfire' || prop.kind === 'chandelier' || prop.kind === 'torch_sconce') && (
                      <div
                        className="vtt-torch-glow absolute left-1/2 top-1/2 w-24 h-24 rounded-full -z-10"
                        aria-hidden="true"
                      />
                    )}
                    {(prop.kind === 'arcane_crystal' || prop.kind === 'magic_circle') && (
                      <div
                        className="vtt-arcane-glow absolute left-1/2 top-1/2 w-24 h-24 rounded-full -z-10"
                        aria-hidden="true"
                      />
                    )}
                    <img
                      src={meta.iconUrl}
                      alt={displayTitle}
                      className={`vtt-prop-icon ${Number(prop.scale) >= 2 ? 'w-16 h-16' : 'w-10 h-10'} object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]`}
                      draggable={false}
                    />
                  </div>
                  {isOpen && meta.interactionKind !== 'note' && (() => {
                    const hAlign = prop.x < 0.24 ? 'left-0' : (prop.x > 0.76 ? 'right-0' : 'left-1/2 -translate-x-1/2');
                    const vAlign = prop.y < 0.28 ? 'top-full mt-3' : 'bottom-full mb-3';
                    return (
                      <div
                        onClick={e => e.stopPropagation()}
                        className={`vtt-pop-in absolute ${vAlign} ${hAlign} min-w-[180px] max-w-[240px] p-2.5 rounded-xl bg-[#160d07]/95 backdrop-blur-md border border-[#d4a84b]/70 shadow-2xl text-[#f2e0b6] space-y-1`}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-[#8b6914]/30 pb-1">
                          <span className="font-cinzel font-bold text-[11px] truncate">{displayTitle}</span>
                          <button type="button" onClick={() => setOpenPinId(null)} className="text-[#c9a96e] hover:text-white text-xs"><i className="ph-bold ph-x"></i></button>
                        </div>
                        <div className="text-[10.5px] text-[#e8d9be] leading-snug whitespace-pre-wrap max-h-28 overflow-y-auto custom-scrollbar">
                          {displayMsg || 'Sin detalles.'}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}

            {/* Mirrored VFX & Floating Combat Text Layer */}
            <VttEffectsOverlay
              refW={refW}
              refH={refH}
              placementsRef={tokensPosRef}
            />
            {floatingTexts.map(ft => (
              <div
                key={ft.id}
                className={`vtt-float-text pointer-events-none select-none ${
                  ft.tone === 'damage' ? 'vtt-ft-damage'
                    : ft.tone === 'heal' ? 'vtt-ft-heal'
                    : ft.tone === 'crit' ? 'vtt-ft-crit'
                    : ft.tone === 'miss' ? 'vtt-ft-miss'
                    : ft.tone === 'reaction' ? 'vtt-ft-reaction'
                    : 'vtt-ft-status'
                }`}
                style={{ left: `${ft.x * 100}%`, top: `${ft.y * 100}%`, zIndex: 66 }}
              >
                {ft.text}
              </div>
            ))}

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
              const hpPct = (entity.isParty || entity.isControlledSheet)
                ? Math.max(0, Math.min(100, ((entity.currentHp || 0) / Math.max(entity.maxHp || 1, 1)) * 100))
                : null;
              const isTargeting = Boolean(pendingWeaponAttack || pendingSpellTarget || pendingPhysicalAction?.kind === 'shove' || pendingPhysicalAction?.kind === 'help' || pendingPhysicalAction?.kind === 'throw_potion');

              return (
                <div
                  key={id}
                  onPointerDown={e => handleControlledTokenPointerDown(e, id, pos, entity)}
                  onMouseEnter={() => setHoveredExamineId(id)}
                  onMouseLeave={() => setHoveredExamineId(prev => (prev === id ? null : prev))}
                  onContextMenu={info.isControlled ? (e => handleViewportContextMenu(e, id)) : undefined}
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
                      : opt
                        ? 'left 210ms cubic-bezier(0.22, 1, 0.36, 1), top 210ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms ease, height 180ms ease, transform 180ms ease'
                        : 'left 820ms cubic-bezier(0.25, 0.85, 0.35, 1), top 820ms cubic-bezier(0.25, 0.85, 0.35, 1), width 180ms ease, height 180ms ease, transform 180ms ease',
                    filter: isDragging ? 'drop-shadow(0 12px 14px rgba(0,0,0,0.65))' : undefined,
                  }}
                  title={info.canMove
                    ? `${entity.name} (arrastra para mover · ${formatDistances(`${info.remFt} ft`, distanceUnit)} · clic para acciones)`
                    : entity.name}
                  className={isTargeting ? 'cursor-crosshair' : info.canMove ? 'cursor-grab active:cursor-grabbing' : (info.isControlled ? 'cursor-pointer' : 'cursor-help')}
                >
                  <VttTokenGroundShadow lifted={isDragging} />
                  {isActiveTurn && (
                    <VttTurnRuneRing color={entity.isParty || isSelf ? '#facc15' : '#f87171'} />
                  )}
                  <div
                    className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center relative ${isDragging ? 'vtt-token-3d-lifted' : 'vtt-token-3d'}`}
                    style={{
                      border: '1px solid rgba(0,0,0,0.65)',
                      boxShadow: isSelf ? '0 0 12px rgba(56,189,248,0.55), 0 4px 10px rgba(0,0,0,0.72)' : undefined,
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
                    <div
                      className="absolute inset-0 rounded-full pointer-events-none"
                      style={{
                        background: 'linear-gradient(155deg, rgba(255,250,235,0.22) 0%, rgba(255,255,255,0) 42%, rgba(0,0,0,0.34) 100%)',
                      }}
                      aria-hidden="true"
                    />
                    {entity.isDead && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <i className="ph-fill ph-skull text-white/90" style={{ fontSize: `${Math.max(12, Math.round(diameter * 0.48))}px` }}></i>
                      </div>
                    )}
                  </div>
                  <VttTokenFrame
                    type={entity.type || (entity.isParty ? 'player' : 'enemy')}
                    factionColor={isSelf ? '#38bdf8' : ''}
                    isSelected={isSelf}
                    isDead={Boolean(entity.isDead)}
                  />
                  {(entity.conditions || []).length > 0 && (
                    <div className="absolute -top-1.5 -left-1.5 flex items-center gap-0.5 pointer-events-none">
                      {(entity.conditions || []).slice(0, 3).map(cond => {
                        const isConc = cond === 'Concentración';
                        return (
                          <span
                            key={cond}
                            title={cond}
                            className={`w-4 h-4 rounded-full flex items-center justify-center shadow border ${
                              isConc
                                ? 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]'
                                : 'bg-[#3b1515] border-[#f59e0b] text-[#fde68a]'
                            }`}
                          >
                            <ConditionIcon condition={cond} size={10} />
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Curved HP arc ONLY for party members (strict Fog-of-War on enemies) */}
                  {hpPct !== null && <VttTokenHpArc hpPct={hpPct} />}

                  {showLabels && (
                    <div
                      className="vtt-token-label absolute left-1/2 -translate-x-1/2 top-full mt-2 px-1.5 py-px rounded-md text-[#f5e6c8] font-bold whitespace-nowrap pointer-events-none"
                      style={{ fontSize: '9.5px', lineHeight: 1.25 }}
                    >
                      {entity.name}
                    </div>
                  )}
                </div>
              );
            })}
            {/* BG3 Quick "Examinar" Hover Card (strict narrative healthTier for enemies) */}
            {hoveredExamineId && !draggingSelf && !actionMenuOpen && (() => {
              const found = visibleTokens.find(v => v.id === hoveredExamineId);
              if (!found) return null;
              const d = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, found.pos.size || 1));
              return (
                <VttExamineTooltip
                  creature={found.entity}
                  pos={found.pos}
                  tokenDiameter={d}
                  isPlayerView={true}
                />
              );
            })()}
            {/* Seamless infinite-void mask outside DM's progressive exploration viewBounds */}
            {activeViewBounds && (
              <VttViewBoundsOverlay bounds={activeViewBounds} playerView={true} />
            )}
          </div>
        </div>
        )}
        </div>
        {rightPanel}
      </div>

      {inspectedElement && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setInspectedElement(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl bg-[#1c120a] border-2 text-[#f2e0b6] shadow-2xl overflow-hidden ${
              inspectedElement.kind === 'hazard'
                ? 'border-[#ef4444]/75'
                : inspectedElement.kind === 'portal'
                  ? 'border-[#38bdf8]/75'
                  : 'border-[#d4a84b]/70'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                inspectedElement.kind === 'hazard'
                  ? 'bg-[#3b0d0d] border-[#ef4444]/40'
                  : inspectedElement.kind === 'portal'
                    ? 'bg-[#10263a] border-[#38bdf8]/40'
                    : 'bg-[#2a1c10] border-[#8b6914]/40'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <i
                  className={`ph-bold ${
                    inspectedElement.icon ||
                    (inspectedElement.kind === 'hazard'
                      ? 'ph-warning-octagon'
                      : inspectedElement.kind === 'portal'
                        ? 'ph-door-open'
                        : inspectedElement.kind === 'check'
                          ? 'ph-dice-twenty'
                          : 'ph-magnifying-glass')
                  } text-base`}
                  style={{
                    color: inspectedElement.color || (
                      inspectedElement.kind === 'hazard'
                        ? '#f87171'
                        : inspectedElement.kind === 'portal'
                          ? '#38bdf8'
                          : '#f2d08b'
                    ),
                  }}
                ></i>
                <h3 className="font-cinzel font-bold text-sm truncate">
                  {inspectedElement.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedElement(null)}
                className="p-1 text-[#c9a96e] hover:text-white rounded"
              >
                <i className="ph-bold ph-x text-sm"></i>
              </button>
            </div>
            <div className="p-4 text-xs space-y-3">
              {inspectedElement.kind === 'portal' ? (
                <>
                  <div className="text-[#bae6fd]">
                    Destino: <strong className="text-[#e0f2fe]">{inspectedElement.targetMapTitle || 'Otra escena'}</strong>
                  </div>
                  {inspectedElement.allowPlayerUse && onUsePortal ? (
                    <button
                      type="button"
                      onClick={() => {
                        onUsePortal(inspectedElement);
                        setInspectedElement(null);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow transition-colors"
                    >
                      <i className={`ph-bold ${inspectedElement.icon || 'ph-door-open'} text-sm`}></i>
                      <span>Entrar a {inspectedElement.targetMapTitle || 'esta escena'}</span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-[#7dd3fc]/85 italic">
                      El DM controla el paso por este portal.
                    </p>
                  )}
                </>
              ) : inspectedElement.description ? (
                <p className="whitespace-pre-wrap leading-relaxed text-[#f2e0b6]">
                  {inspectedElement.description}
                </p>
              ) : (
                <p className="text-[#a08060] italic">Sin detalles adicionales.</p>
              )}
              {inspectedElement.triggered && inspectedElement.kind !== 'portal' && (
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#14532d]/70 border border-[#4ade80]/45 text-[#dcfce7] text-[10px] font-bold">
                  <i className="ph-bold ph-check-circle text-[#4ade80]"></i>
                  <span>Resuelto</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {typeof openPinId === 'string' && openPinId.startsWith('pprop-') && (() => {
        const pid = openPinId.slice('pprop-'.length);
        const targetProp = visibleProps.find(p => p.id === pid);
        if (!targetProp) return null;
        const meta = VTT_PROP_MAP.get(targetProp.kind) || VTT_PROP_TYPES[0];
        if (meta.interactionKind !== 'note') return null;
        const displayTitle = targetProp.title || meta.name;
        const displayMsg = targetProp.message ?? meta.defaultMessage ?? '';
        return (
          <div
            data-vtt-no-zoom="true"
            onClick={() => setOpenPinId(null)}
            onWheel={e => e.stopPropagation()}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="vtt-pop-in vtt-parchment-note w-full max-w-[440px] px-6 py-5 space-y-3"
            >
              <div className="vtt-parchment-title flex items-center gap-2.5 pb-2">
                <span className="vtt-wax-seal flex-shrink-0" aria-hidden="true">✦</span>
                <span className="font-bold text-[14px] leading-tight truncate flex-1">{displayTitle}</span>
                <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-7 h-7 flex-shrink-0" />
                <button
                  type="button"
                  onClick={() => setOpenPinId(null)}
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-[#3d240d]/15 hover:bg-[#3d240d]/30 text-[#3d240d] transition-colors flex-shrink-0"
                  title="Cerrar"
                  aria-label="Cerrar"
                >
                  <i className="ph-bold ph-x text-sm"></i>
                </button>
              </div>
              <div className="vtt-parchment-body text-[15px] leading-relaxed whitespace-pre-wrap max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
                {displayMsg || 'El pergamino está en blanco…'}
              </div>
            </div>
          </div>
        );
      })()}
      {typeof openPinId === 'string' && openPinId.startsWith('pcontainer-') && (() => {
        const pid = openPinId.slice('pcontainer-'.length);
        const rawProp = visibleProps.find(p => p.id === pid);
        if (!rawProp) return null;
        const targetProp = localContainerOverrides[pid]
          ? { ...rawProp, ...localContainerOverrides[pid] }
          : rawProp;
        const meta = VTT_PROP_MAP.get(targetProp.kind) || VTT_PROP_TYPES[0];
        return (
          <VttContainerModal
            prop={targetProp}
            meta={meta}
            isDm={false}
            activeCreature={myCreature}
            canEditCreature={Boolean(canEdit && onUpdateMyCreature)}
            onUpdateCreature={onUpdateMyCreature ? (_id, patch) => onUpdateMyCreature(patch) : null}
            onSaveContents={(patch) => {
              setLocalContainerOverrides(prev => ({
                ...prev,
                [pid]: { ...(prev[pid] || {}), ...patch },
              }));
              onSendLogEntry?.({
                id: `cupdate_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                kind: 'container_update',
                mapId: tacticalBoard?.mapId || '',
                propId: pid,
                propTitle: targetProp.title || meta.name,
                patch,
                playerCreatureId: myCreatureId,
                name: myCreature?.name || 'Jugador',
                text: `📦 **${myCreature?.name || 'Jugador'}** interactuó con **${targetProp.title || meta.name}**.`,
                ts: Date.now(),
              });
            }}
            onClose={() => setOpenPinId(null)}
          />
        );
      })()}
    </div>
  );

  return content;
}

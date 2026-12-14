import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  measureMapDistance,
  measureMovementWithTerrain,
  measureWaypointPathWithTerrain,
  isPointInSpellArea,
  formatScaleLabel,
  fitRectToBounds,
  TOKEN_SIZES,
  getTokenDiameterPx,
  snapPointToGrid,
  cellKey,
  getAllVisibleCellKeys,
  getOccupiedCellKeys,
  traceBrushCellKeys,
  expandCellKeysByBrushSize,
  getRectCellKeys,
} from '../utils/mapGrid.js';
import { computeCroppedStageMetrics } from './modules/MapCanvasView.jsx';
import { getLocalImage, compressDataUrlForShare } from '../utils/moduleImageStore.js';
import ExpandableDetails from './ExpandableDetails.jsx';
import HealthOrb from './HealthOrb.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import {
  AREA_TOOLS,
  DM_BRUSH_TOOLS,
  AURA_COLORS,
  AURA_RADII,
  TacticalCellLayersSvg,
  TacticalTerrainLegend,
  SpellAreaOverlaySvg,
  TokenAurasOverlaySvg,
  PinnedAreasOverlaySvg,
  MapPingOverlaySvg,
} from './TacticalOverlaysSvg.jsx';
import { CONDITIONS, CONDITION_ICONS, PROF_BONUS } from '../constants/index.js';
import { rollDice } from '../utils/dice.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import VttGameLogTab from './vtt/VttGameLogTab.jsx';
import VttTokensTab from './vtt/VttTokensTab.jsx';
import VttScenesTab from './vtt/VttScenesTab.jsx';
import ResourceShareBar from './modules/ResourceShareBar.jsx';

const DRAWER_TABS = [
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword' },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand' },
  { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap' },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user' },
  { id: 'especial', label: 'Especial', icon: 'ph-sparkle' },
];

const SAVE_STATS = [
  { key: 'str', label: 'FUE' },
  { key: 'dex', label: 'DES' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'SAB' },
  { key: 'cha', label: 'CAR' },
];

const MODULES_STORAGE_KEY = 'dndTracker_Modules';
const BOARDS_STORAGE_KEY  = 'dndTracker_TacticalBoards';
const LAYERS_STORAGE_KEY  = 'dndTracker_TacticalCellLayers';
const PINNED_AREAS_KEY    = 'dndTracker_TacticalPinnedAreas';
const VIEWS_STORAGE_KEY   = 'dndTracker_TacticalBoardViews';
const LAST_MAP_KEY        = 'dndTracker_LastTacticalMap';

function loadCellLayersStore() {
  try {
    const raw = localStorage.getItem(LAYERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCellLayersStore(store) {
  try {
    localStorage.setItem(LAYERS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function loadPinnedAreasStore() {
  try {
    const raw = localStorage.getItem(PINNED_AREAS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePinnedAreasStore(store) {
  try {
    localStorage.setItem(PINNED_AREAS_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function loadBoardViewsStore() {
  try {
    const raw = localStorage.getItem(VIEWS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBoardViewsStore(store) {
  try {
    localStorage.setItem(VIEWS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

const TYPE_RING = {
  player:  { border: '#38bdf8', bg: '#0c4a6e', text: '#e0f2fe', label: 'PJ' },
  enemy:   { border: '#ef4444', bg: '#7f1d1d', text: '#fee2e2', label: 'Enemigo' },
  boss:    { border: '#c084fc', bg: '#4c1d95', text: '#f3e8ff', label: 'Jefe' },
  neutral: { border: '#d4a84b', bg: '#5c3317', text: '#fef3c7', label: 'Neutral' },
};

function loadAllModuleMaps() {
  try {
    const raw = localStorage.getItem(MODULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed?.modules || []);
    const maps = [];
    for (const mod of list) {
      for (const res of (mod?.resources || [])) {
        if (res?.type === 'map' && (res.localImageId || res.imageId || res.imageUrl)) {
          maps.push({
            id: res.id,
            moduleId: mod.id,
            moduleName: mod.name || 'Módulo',
            title: res.title || 'Mapa sin título',
            imageId: res.localImageId || res.imageId || null,
            imageUrl: res.imageUrl || '',
            mapConfig: res.mapConfig || null,
          });
        }
      }
    }
    return maps;
  } catch {
    return [];
  }
}

function loadBoardsStore() {
  try {
    const raw = localStorage.getItem(BOARDS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBoardsStore(store) {
  try {
    localStorage.setItem(BOARDS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function buildPublicTokens(placementsMap, creaturesList = []) {
  const byId = new Map((creaturesList || []).map(c => [c.id, c]));
  const out = {};
  Object.entries(placementsMap || {}).forEach(([id, entry]) => {
    if (!entry || entry.hidden) return;
    const c = byId.get(id);
    if (!c) return; // Never publish orphaned tokens for deleted creatures
    out[id] = {
      x: entry.x,
      y: entry.y,
      size: entry.size || 1,
      speed: Number(c.speed ?? 30),
      groupId: c.groupId || null,
      controlledBy: c.controlledBy || null,
      aura: entry.aura || null,
    };
  });
  return out;
}

function groupCreaturesForSidebar(list) {
  const items = [];
  const groupBuckets = new Map();
  for (const c of list) {
    if (c.groupId) {
      let bucket = groupBuckets.get(c.groupId);
      if (!bucket) {
        bucket = {
          kind: 'group',
          groupId: c.groupId,
          groupName: c.groupName || c.name,
          leadType: c.type || 'enemy',
          members: [],
        };
        groupBuckets.set(c.groupId, bucket);
        items.push(bucket);
      }
      bucket.members.push(c);
    } else {
      items.push({ kind: 'single', creature: c });
    }
  }
  return items;
}

/**
 * Fullscreen Interactive Tactical Battleboard Modal (DM)
 * - Loads any map from Modules (preserving crop, rotation & square/hex grid)
 * - Places, drags, resizes (1×1..4×4), snaps and hides/reveals creature tokens
 * - Measures movement distance live in ft/m while dragging a token
 * - Highlights active combat turn and marks defeated (0 HP) creatures
 */
export default function TacticalMapModal({
  creatures = [],
  round = 1,
  turnIndex = -1,
  onNextTurn = null,
  onPrevTurn = null,
  initialMapId = null,
  initialResource = null, // optional direct resource object when opened from Modules
  initialSessionId = null, // optional pre-selected session from Modules > Sesiones
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  tacticalBoard = null,
  onPublishBoard = null,
  onSyncBoardTokens = null,
  onSyncBoardLayers = null,
  onSyncBoardPinnedAreas = null,
  onSendBoardPing = null,
  onSetBoardSettings = null,
  onStopBoard = null,
  rollLog = [],
  onSendLogEntry = null,
  onClearRolls = null,
  onAddCreature = null,
  onSelectCreature = null,
  combatActions = null, // { onApplyHpChange, onToggleCondition, onUpdate, onUpdateWeapon, ... }
  onClose,
}) {
  const allMaps = useMemo(() => {
    const list = loadAllModuleMaps();
    if (initialResource && !list.some(m => m.id === initialResource.id)) {
      list.unshift({
        id: initialResource.id,
        moduleId: initialResource.moduleId || '',
        moduleName: initialResource.moduleName || 'Módulo',
        title: initialResource.title || 'Mapa',
        imageId: initialResource.localImageId || initialResource.imageId || null,
        imageUrl: initialResource.imageUrl || '',
        mapConfig: initialResource.mapConfig || null,
      });
    }
    return list;
  }, [initialResource]);

  const [selectedMapId, setSelectedMapId] = useState(() => {
    if (initialMapId && allMaps.some(m => m.id === initialMapId)) return initialMapId;
    if (initialResource?.id) return initialResource.id;
    const saved = localStorage.getItem(LAST_MAP_KEY);
    if (saved && allMaps.some(m => m.id === saved)) return saved;
    return allMaps[0]?.id || '';
  });

  const activeMap = useMemo(
    () => allMaps.find(m => m.id === selectedMapId) || allMaps[0] || null,
    [allMaps, selectedMapId]
  );

  // Load full-res image from IndexedDB (or fallback to imageUrl)
  const [imageSrc, setImageSrc] = useState('');
  const [loadingImg, setLoadingImg] = useState(false);

  useEffect(() => {
    if (!activeMap) {
      setImageSrc('');
      return;
    }
    try { localStorage.setItem(LAST_MAP_KEY, activeMap.id); } catch { /* ignore */ }
    let cancelled = false;
    if (activeMap.imageId) {
      setLoadingImg(true);
      getLocalImage(activeMap.imageId)
        .then(rec => {
          if (!cancelled) setImageSrc(rec?.dataUrl || activeMap.imageUrl || '');
        })
        .catch(() => {
          if (!cancelled) setImageSrc(activeMap.imageUrl || '');
        })
        .finally(() => {
          if (!cancelled) setLoadingImg(false);
        });
    } else {
      setImageSrc(activeMap.imageUrl || '');
      setLoadingImg(false);
    }
    return () => { cancelled = true; };
  }, [activeMap]);

  // Persistent token positions per map: { [creatureId]: { x, y, size, hidden, aura } }
  const [boardsStore, setBoardsStore] = useState(() => loadBoardsStore());
  const [layersStore, setLayersStore] = useState(() => loadCellLayersStore());
  const [pinnedAreasStore, setPinnedAreasStore] = useState(() => loadPinnedAreasStore());
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [activePing, setActivePing] = useState(null);
  const pingTimerRef = useRef(null);
  const lastRemotePingIdRef = useRef(null);
  const [pinLabelInput, setPinLabelInput] = useState('');
  const [aoeDmgInput, setAoeDmgInput] = useState('');
  const [auraEditorOpen, setAuraEditorOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, normX, normY, creatureId, cellK, coord }
  const placements = useMemo(
    () => (activeMap?.id ? (boardsStore[activeMap.id] || {}) : {}),
    [boardsStore, activeMap?.id]
  );
  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  const lastDmWriteByCreatureRef = useRef({});
  const cellLayers = useMemo(
    () => (activeMap?.id ? (layersStore[activeMap.id] || {}) : {}),
    [layersStore, activeMap?.id]
  );
  const cellLayersRef = useRef(cellLayers);
  cellLayersRef.current = cellLayers;
  const pinnedAreas = useMemo(
    () => (activeMap?.id ? (pinnedAreasStore[activeMap.id] || []) : []),
    [pinnedAreasStore, activeMap?.id]
  );

  const isThisMapLive = Boolean(
    sessionActive && tacticalBoard?.active && activeMap?.id && tacticalBoard?.mapId === activeMap.id
  );
  const allowPlayerMove = Boolean(tacticalBoard?.allowPlayerMove);

  const updatePinnedAreas = useCallback((updater) => {
    if (!activeMap?.id) return;
    setPinnedAreasStore(prev => {
      const cur = prev[activeMap.id] || [];
      const nextList = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [activeMap.id]: nextList };
      savePinnedAreasStore(nextStore);
      if (isThisMapLive && onSyncBoardPinnedAreas) {
        onSyncBoardPinnedAreas(nextList);
      }
      return nextStore;
    });
  }, [activeMap?.id, isThisMapLive, onSyncBoardPinnedAreas]);

  const showPingLocal = useCallback((ping) => {
    if (!ping) return;
    clearTimeout(pingTimerRef.current);
    setActivePing(ping);
    pingTimerRef.current = setTimeout(() => setActivePing(null), 2500);
  }, []);

  useEffect(() => () => clearTimeout(pingTimerRef.current), []);

  // Show incoming shared pings from players
  useEffect(() => {
    const p = tacticalBoard?.lastPing;
    if (!isThisMapLive || !p || !p.id) return;
    if (lastRemotePingIdRef.current === p.id) return;
    lastRemotePingIdRef.current = p.id;
    if (Date.now() - (p.ts || 0) < 6000) {
      showPingLocal(p);
    }
  }, [isThisMapLive, tacticalBoard?.lastPing, showPingLocal]);

  const updateCellLayers = useCallback((updater, { syncNow = true } = {}) => {
    if (!activeMap?.id) return;
    const cur = cellLayersRef.current || {};
    const nextMapLayers = typeof updater === 'function' ? updater(cur) : updater;
    cellLayersRef.current = nextMapLayers;
    setLayersStore(prev => {
      const nextStore = { ...prev, [activeMap.id]: nextMapLayers };
      saveCellLayersStore(nextStore);
      return nextStore;
    });
    if (syncNow && isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(nextMapLayers);
    }
  }, [activeMap?.id, isThisMapLive, onSyncBoardLayers]);

  const updatePlacements = useCallback((updater, { skipCloudSync = false, touchedIds = null } = {}) => {
    if (!activeMap?.id) return;
    const cur = placementsRef.current || {};
    const nextMapBoard = typeof updater === 'function' ? updater(cur) : updater;
    placementsRef.current = nextMapBoard;
    setBoardsStore(prev => {
      const nextStore = { ...prev, [activeMap.id]: nextMapBoard };
      saveBoardsStore(nextStore);
      return nextStore;
    });
    if (!skipCloudSync && isThisMapLive && onSyncBoardTokens) {
      const now = Date.now();
      const ids = touchedIds || Object.keys(nextMapBoard || {});
      ids.forEach(cid => { lastDmWriteByCreatureRef.current[cid] = now; });
      onSyncBoardTokens(buildPublicTokens(nextMapBoard, creatures));
    }
  }, [activeMap?.id, isThisMapLive, onSyncBoardTokens, creatures]);

  // Receive player self-moves from Firestore when this map is live (per-creature debounce so other players' moves are never dropped)
  useEffect(() => {
    if (!isThisMapLive || !tacticalBoard?.tokens || !activeMap?.id) return;
    const now = Date.now();
    setBoardsStore(prev => {
      const cur = prev[activeMap.id] || {};
      let changed = false;
      const next = { ...cur };
      Object.entries(tacticalBoard.tokens).forEach(([cid, remotePos]) => {
        const local = cur[cid];
        if (!local || local.hidden) return;
        const lastDmTs = lastDmWriteByCreatureRef.current[cid] || 0;
        if (now - lastDmTs < 900) return;
        const dx = Math.abs((local.x ?? 0) - (remotePos.x ?? 0));
        const dy = Math.abs((local.y ?? 0) - (remotePos.y ?? 0));
        if (dx > 0.001 || dy > 0.001) {
          next[cid] = { ...local, x: remotePos.x, y: remotePos.y };
          changed = true;
        }
      });
      if (!changed) return prev;
      const nextStore = { ...prev, [activeMap.id]: next };
      saveBoardsStore(nextStore);
      return nextStore;
    });
  }, [isThisMapLive, tacticalBoard?.tokens, activeMap?.id]);

  // Keep published token metadata (speed, groupId, controlledBy) in sync if DM edits them while live
  const metaSyncSigRef = useRef('');
  useEffect(() => {
    if (!isThisMapLive || !onSyncBoardTokens) return;
    const pub = buildPublicTokens(placementsRef.current, creatures);
    const sig = Object.entries(pub)
      .map(([id, t]) => `${id}:${t.speed}:${t.groupId || ''}:${t.controlledBy || ''}`)
      .sort()
      .join('|');
    if (metaSyncSigRef.current && metaSyncSigRef.current !== sig) {
      onSyncBoardTokens(pub);
    }
    metaSyncSigRef.current = sig;
  }, [isThisMapLive, creatures, onSyncBoardTokens]);

  const handleProjectToPlayers = async () => {
    if (!activeMap || !imageSrc || !onPublishBoard || publishing) return;
    setPublishing(true);
    setPublishError('');
    try {
      const cloudImageUrl = imageSrc.startsWith('data:image/')
        ? await compressDataUrlForShare(imageSrc, { maxDimension: 1400, maxBytes: 520 * 1024 })
        : imageSrc;
      const res = await onPublishBoard({
        mapId: activeMap.id,
        title: activeMap.title,
        imageUrl: cloudImageUrl,
        mapConfig: activeMap.mapConfig || null,
        allowPlayerMove: tacticalBoard?.allowPlayerMove !== undefined ? Boolean(tacticalBoard.allowPlayerMove) : true,
        tokens: buildPublicTokens(placements, creatures),
        cellLayers,
        pinnedAreas,
      });
      if (res && res.ok === false) {
        setPublishError(res.error || 'No se pudo proyectar el mapa.');
      }
    } catch (err) {
      setPublishError(err?.message || 'Error al proyectar el mapa.');
    } finally {
      setPublishing(false);
    }
  };

  // AboveVTT-style scene toggle: project ANY map from Módulos to players without forcing the DM off their current scene
  const handleTogglePlayersMap = async (targetMap) => {
    if (!targetMap || !sessionActive || !onPublishBoard || publishing) return;
    if (tacticalBoard?.active && tacticalBoard?.mapId === targetMap.id) {
      onStopBoard?.();
      return;
    }
    setPublishing(true);
    setPublishError('');
    try {
      let src = targetMap.imageUrl || '';
      if (targetMap.imageId) {
        const localImg = await getLocalImage(targetMap.imageId);
        if (localImg?.dataUrl) src = localImg.dataUrl;
      }
      if (!src) {
        setPublishError('Esa escena no tiene imagen cargada.');
        return;
      }
      const cloudImageUrl = src.startsWith('data:image/')
        ? await compressDataUrlForShare(src, { maxDimension: 1400, maxBytes: 520 * 1024 })
        : src;
      const targetPlacements = boardsStore[targetMap.id] || {};
      const targetLayers = layersStore[targetMap.id] || {};
      const targetPinned = pinnedAreasStore[targetMap.id] || [];
      const res = await onPublishBoard({
        mapId: targetMap.id,
        title: targetMap.title,
        imageUrl: cloudImageUrl,
        mapConfig: targetMap.mapConfig || null,
        allowPlayerMove: tacticalBoard?.allowPlayerMove !== undefined ? Boolean(tacticalBoard.allowPlayerMove) : true,
        tokens: buildPublicTokens(targetPlacements, creatures),
        cellLayers: targetLayers,
        pinnedAreas: targetPinned,
      });
      if (res && res.ok === false) {
        setPublishError(res.error || 'No se pudo proyectar el mapa.');
      }
    } catch (err) {
      setPublishError(err?.message || 'Error al proyectar el mapa.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSpawnModuleNpc = (npc) => {
    if (!onAddCreature) return;
    const created = onAddCreature({
      name: npc.title || 'PNJ',
      type: 'neutral',
      hp: '10',
      ac: '10',
      initiative: '0',
      quantity: '1',
      actionDescription: [npc.role, npc.content].filter(Boolean).join(' — '),
    });
    if (Array.isArray(created) && created[0]) {
      placeCreature(created[0].id);
    }
  };

  const handleDeployModuleEncounter = (enc) => {
    if (!onAddCreature || !Array.isArray(enc.enemies)) return;
    const newIds = [];
    for (const enemy of enc.enemies) {
      const name = (enemy.name || '').trim();
      if (!name) continue;
      const created = onAddCreature({
        name,
        type: 'enemy',
        hp: String(enemy.hp || '10'),
        ac: String(enemy.ac || '12'),
        initiative: '0',
        quantity: String(enemy.count || 1),
      });
      if (Array.isArray(created)) {
        created.forEach(c => newIds.push(c.id));
      }
    }
    if (newIds.length > 0) {
      placeCreatureGroup(newIds);
    }
  };

  // Map & viewport geometry
  const cfg = useMemo(() => normalizeMapConfig(activeMap?.mapConfig), [activeMap?.mapConfig]);
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [availSize, setAvailSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [mapLocked, setMapLocked] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showTerrainLayers, setShowTerrainLayers] = useState(true);
  const [savedFlash, setSavedFlash] = useState(false);
  const savedFlashTimerRef = useRef(null);
  const [tool, setTool] = useState('move'); // 'move' | 'ruler'|'circle'|'cone'|'cube'|'ray' | 'fog'|'difficult'|'cover-half'|'cover-three'|'elevation'|'eraser'
  const [brushSize, setBrushSize] = useState(1); // 1 | 2 | 3
  const [brushShape, setBrushShape] = useState('free'); // 'free' | 'rect'
  const [brushRect, setBrushRect] = useState(null); // { p1, p2, paintMode }
  const [spacePressed, setSpacePressed] = useState(false);
  const [dmUndoCount, setDmUndoCount] = useState(0);
  const dmUndoStackRef = useRef([]);
  const [elevationValue, setElevationValue] = useState(10);
  const [openMenu, setOpenMenu] = useState(null); // null | 'measure' | 'terrain' | 'view' | 'live'
  const menuBarRef = useRef(null);
  const [ruler, setRuler] = useState(null); // { kind, p1, p2 }
  const [selectedCreatureId, setSelectedCreatureId] = useState(null);
  const [combatDrawerId, setCombatDrawerId] = useState(null);
  const [drawerTab, setDrawerTab] = useState('combate');
  const [drawerHpInput, setDrawerHpInput] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightTab, setRightTab] = useState('tokens'); // 'log' | 'tokens' | 'scenes' | 'groups'
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId || 'all');
  const [activeModuleSnap, setActiveModuleSnap] = useState(() => {
    try {
      const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
      const savedId = localStorage.getItem('dndTracker_ActiveModuleId');
      return (
        (savedId && list.find(m => m.id === savedId)) ||
        list.find(m => (m.players || []).length > 0 || (m.resources || []).length > 0) ||
        list[0] ||
        null
      );
    } catch {
      return null;
    }
  });
  const [vttPreviewResourceId, setVttPreviewResourceId] = useState(null);
  const [vttPreviewLocalSrc, setVttPreviewLocalSrc] = useState('');

  const moduleSessions = activeModuleSnap?.sessions || [];
  const selectedModuleSession = useMemo(
    () => (selectedSessionId === 'all' ? null : moduleSessions.find(s => s.id === selectedSessionId) || null),
    [selectedSessionId, moduleSessions]
  );

  const activeSessionResourceIds = useMemo(() => {
    if (!selectedModuleSession) return null;
    return new Set(selectedModuleSession.linkedResourceIds || []);
  }, [selectedModuleSession]);

  const visibleMaps = useMemo(() => {
    if (!activeSessionResourceIds) return allMaps;
    return allMaps.filter(m => activeSessionResourceIds.has(m.id));
  }, [allMaps, activeSessionResourceIds]);

  const vttPreviewResource = useMemo(
    () => (activeModuleSnap?.resources || []).find(r => r.id === vttPreviewResourceId) || null,
    [activeModuleSnap, vttPreviewResourceId]
  );

  useEffect(() => {
    let cancelled = false;
    if (!vttPreviewResource?.localImageId) {
      setVttPreviewLocalSrc('');
      return;
    }
    getLocalImage(vttPreviewResource.localImageId)
      .then(data => { if (!cancelled) setVttPreviewLocalSrc(data?.dataUrl || ''); })
      .catch(() => { if (!cancelled) setVttPreviewLocalSrc(''); });
    return () => { cancelled = true; };
  }, [vttPreviewResource?.id, vttPreviewResource?.localImageId]);

  const handleUpdateVttModuleResource = useCallback((modId, resId, fields) => {
    setActiveModuleSnap(prev => {
      if (!prev || prev.id !== modId) return prev;
      const nextMod = {
        ...prev,
        resources: (prev.resources || []).map(r => (r.id !== resId ? r : { ...r, ...fields, updatedAt: Date.now() })),
        updatedAt: Date.now(),
      };
      try {
        const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
        const updatedList = list.map(m => (m.id === modId ? nextMod : m));
        localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(updatedList));
        window.dispatchEvent(new CustomEvent('dnd-modules-updated'));
      } catch {
        // ignore storage errors
      }
      return nextMod;
    });
  }, []);

  const handleSessionFilterChange = (nextId) => {
    setSelectedSessionId(nextId);
    if (nextId !== 'all') {
      const targetSess = moduleSessions.find(s => s.id === nextId);
      const linkedIds = new Set(targetSess?.linkedResourceIds || []);
      const sessMaps = allMaps.filter(m => linkedIds.has(m.id));
      if (sessMaps.length > 0 && !sessMaps.some(m => m.id === selectedMapId)) {
        setSelectedMapId(sessMaps[0].id);
      }
    }
  };
  const [linkMode, setLinkMode] = useState(false);
  const [linkSelectedIds, setLinkSelectedIds] = useState([]);
  const [linkAnchorId, setLinkAnchorId] = useState(null);
  const [linkGroupName, setLinkGroupName] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [distanceUnit] = useDistanceUnit();

  // Active drag state for a token: { creatureId, startX, startY, curX, curY, size }
  const [draggingToken, setDraggingToken] = useState(null);
  const panDragRef = useRef(null);
  const viewportRef = useRef(null);
  const mapBoxRef = useRef(null);
  const imgRef = useRef(null);

  // Restore saved view config (zoom, pan, snap, lock, grid, labels) whenever map changes
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setNatSize({ w: 0, h: 0 });
    }
    setRuler(null);
    setDraggingToken(null);
    const savedView = activeMap?.id ? loadBoardViewsStore()[activeMap.id] : null;
    if (savedView) {
      setZoom(Number(savedView.zoom) || 1);
      setPan(savedView.pan && typeof savedView.pan.x === 'number' ? savedView.pan : { x: 0, y: 0 });
      if (typeof savedView.snapEnabled === 'boolean') setSnapEnabled(savedView.snapEnabled);
      if (typeof savedView.mapLocked === 'boolean') setMapLocked(savedView.mapLocked);
      if (typeof savedView.showGrid === 'boolean') setShowGrid(savedView.showGrid);
      if (typeof savedView.showLabels === 'boolean') setShowLabels(savedView.showLabels);
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [imageSrc, activeMap?.id]);

  const handleSaveBoardConfig = () => {
    if (!activeMap?.id) return;
    // Persist token positions & sizes
    saveBoardsStore(boardsStore);
    saveCellLayersStore(layersStore);
    // Persist view settings for this map
    const views = loadBoardViewsStore();
    views[activeMap.id] = {
      zoom,
      pan,
      snapEnabled,
      mapLocked,
      showGrid,
      showLabels,
      savedAt: Date.now(),
    };
    saveBoardViewsStore(views);
    if (isThisMapLive && onSyncBoardTokens) {
      onSyncBoardTokens(buildPublicTokens(placements, creatures));
    }
    if (isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(cellLayers);
    }
    clearTimeout(savedFlashTimerRef.current);
    setSavedFlash(true);
    savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 2000);
  };

  useEffect(() => {
    if (!openMenu) return undefined;
    const onDown = (e) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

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
  }, [sidebarOpen, combatDrawerId]);

  const pushDmUndo = useCallback((entry) => {
    if (!entry) return;
    dmUndoStackRef.current = [...dmUndoStackRef.current.slice(-24), entry];
    setDmUndoCount(dmUndoStackRef.current.length);
  }, []);

  const handleDmUndo = useCallback(() => {
    const stack = dmUndoStackRef.current;
    if (!stack || stack.length === 0) return;
    const last = stack[stack.length - 1];
    dmUndoStackRef.current = stack.slice(0, -1);
    setDmUndoCount(dmUndoStackRef.current.length);
    if (last.kind === 'layers') {
      updateCellLayers(last.prevLayers || {}, { syncNow: true });
    } else if (last.kind === 'placements') {
      updatePlacements(last.prevPlacements || {}, { touchedIds: last.touchedIds || null });
    }
  }, [updateCellLayers, updatePlacements]);

  // Clear DM undo stack when switching maps
  useEffect(() => {
    dmUndoStackRef.current = [];
    setDmUndoCount(0);
    setBrushRect(null);
  }, [activeMap?.id]);

  // Hold Space to temporarily pan the map even when locked + Ctrl+Z for DM Undo
  useEffect(() => {
    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const onKeyDown = (e) => {
      if (isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'w' && draggingToken) {
        e.preventDefault();
        setDraggingToken(prev => {
          if (!prev) return null;
          const pt = { x: prev.curX, y: prev.curY };
          const wps = prev.waypoints || [];
          const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
          if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
          return { ...prev, moved: true, waypoints: [...wps, pt] };
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (dmUndoStackRef.current.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          handleDmUndo();
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    const onBlur = () => setSpacePressed(false);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleDmUndo, draggingToken]);

  // Non-passive wheel zoom centered on cursor position
  const zoomPanRef = useRef({ zoom: 1, pan: { x: 0, y: 0 } });
  zoomPanRef.current = { zoom, pan };
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const { zoom: oldZoom, pan: oldPan } = zoomPanRef.current;
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.max(0.6, Math.min(4.5, +(oldZoom * factor).toFixed(3)));
      if (nextZoom === oldZoom) return;
      const ratio = nextZoom / oldZoom;
      setZoom(nextZoom);
      setPan({
        x: Math.round(cx - (cx - oldPan.x) * ratio),
        y: Math.round(cy - (cy - oldPan.y) * ratio),
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Keyboard Escape: close context menu -> close open menu -> exit active brush/area -> clear multi-selection -> close combat drawer -> close modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
        } else if (openMenu) {
          setOpenMenu(null);
        } else if (tool !== 'move') {
          setTool('move');
        } else if (linkSelectedIds.length > 0 || linkMode) {
          setLinkMode(false);
          setLinkSelectedIds([]);
          setLinkGroupName('');
        } else if (combatDrawerId) {
          setCombatDrawerId(null);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, contextMenu, openMenu, tool, combatDrawerId, linkSelectedIds.length, linkMode]);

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
    const maxW = Math.max(240, (availSize.w || 900) - 24);
    const maxH = Math.max(200, (availSize.h || 600) - 24);
    return fitRectToBounds(maxW, maxH, metrics.aspect);
  }, [availSize.w, availSize.h, metrics.aspect]);

  const effectiveGrid = showGrid && cfg.grid.type !== 'none' ? cfg.grid : null;
  const gridGeom = useMemo(
    () => (effectiveGrid ? buildGridGeometry(effectiveGrid, refW, refH) : null),
    [effectiveGrid, refW, refH]
  );

  const activeCreature = turnIndex >= 0 ? (creatures[turnIndex] || null) : null;
  const activeCreatureId = activeCreature?.id || null;
  const activeGroupId = activeCreature?.groupId || null;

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

  // Place a single creature on the board (snapped near center or slight offset so tokens don't stack identically)
  const placeCreature = useCallback((creatureId, preferredNorm = null) => {
    const existingCount = Object.keys(placementsRef.current || {}).length;
    const baseX = preferredNorm ? preferredNorm.x : Math.min(0.85, Math.max(0.15, 0.42 + (existingCount % 5) * 0.045));
    const baseY = preferredNorm ? preferredNorm.y : Math.min(0.85, Math.max(0.15, 0.42 + Math.floor(existingCount / 5) * 0.06));
    const size = 1;
    const pos = snapEnabled && cfg.grid.type !== 'none'
      ? snapPointToGrid(baseX, baseY, cfg.grid, refW, refH, size)
      : { x: baseX, y: baseY };
    updatePlacements(cur => ({
      ...cur,
      [creatureId]: { x: pos.x, y: pos.y, size, hidden: false },
    }), { touchedIds: [creatureId] });
    setSelectedCreatureId(creatureId);
  }, [snapEnabled, cfg.grid, refW, refH, updatePlacements]);

  // Place an entire group in one staggered formation & single Firestore write
  const placeCreatureGroup = useCallback((creatureIds = []) => {
    if (!creatureIds.length) return;
    updatePlacements(cur => {
      const next = { ...cur };
      let idx = Object.keys(cur || {}).length;
      for (const cid of creatureIds) {
        if (next[cid]) continue;
        const baseX = Math.min(0.85, Math.max(0.15, 0.42 + (idx % 5) * 0.045));
        const baseY = Math.min(0.85, Math.max(0.15, 0.42 + Math.floor(idx / 5) * 0.06));
        const pos = snapEnabled && cfg.grid.type !== 'none'
          ? snapPointToGrid(baseX, baseY, cfg.grid, refW, refH, 1)
          : { x: baseX, y: baseY };
        next[cid] = { x: pos.x, y: pos.y, size: 1, hidden: false };
        idx += 1;
      }
      return next;
    }, { touchedIds: creatureIds });
    setSelectedCreatureId(creatureIds[0]);
  }, [snapEnabled, cfg.grid, refW, refH, updatePlacements]);

  // Place all creatures currently in the encounter in a clean formation
  const placeAllEncounter = () => {
    const inCombat = creatures.filter(c => c.inCombat !== false);
    const list = inCombat.length > 0 ? inCombat : creatures;
    updatePlacements(cur => {
      const next = { ...cur };
      let idx = 0;
      for (const c of list) {
        if (next[c.id]) continue;
        const colOffset = (idx % 6) * 0.06;
        const rowOffset = Math.floor(idx / 6) * 0.08;
        const rawX = Math.min(0.88, (c.type === 'player' ? 0.25 : 0.62) + colOffset);
        const rawY = Math.min(0.88, 0.30 + rowOffset);
        const pos = snapEnabled && cfg.grid.type !== 'none'
          ? snapPointToGrid(rawX, rawY, cfg.grid, refW, refH, 1)
          : { x: rawX, y: rawY };
        next[c.id] = { x: pos.x, y: pos.y, size: 1, hidden: false };
        idx += 1;
      }
      return next;
    });
  };

  const removeFromBoard = (creatureId) => {
    updatePlacements(cur => {
      const next = { ...cur };
      delete next[creatureId];
      return next;
    });
    if (selectedCreatureId === creatureId) setSelectedCreatureId(null);
  };

  const setTokenSize = (creatureId, sizeSquares) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      const pos = snapEnabled && cfg.grid.type !== 'none'
        ? snapPointToGrid(entry.x, entry.y, cfg.grid, refW, refH, sizeSquares)
        : { x: entry.x, y: entry.y };
      return {
        ...cur,
        [creatureId]: { ...entry, size: sizeSquares, x: pos.x, y: pos.y },
      };
    });
  };

  const setTokenAura = (creatureId, auraObj) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      return {
        ...cur,
        [creatureId]: { ...entry, aura: auraObj || null },
      };
    }, { touchedIds: [creatureId] });
  };

  const toggleTokenHidden = (creatureId) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      return {
        ...cur,
        [creatureId]: { ...entry, hidden: !entry.hidden },
      };
    });
  };

  const isAreaTool = AREA_TOOLS.some(t => t.id === tool);
  const isBrushTool = DM_BRUSH_TOOLS.some(t => t.id === tool);

  const applyBrushToKeys = useCallback((keys, paintMode, syncNow = false) => {
    if (!keys || keys.length === 0 || cfg.grid.type === 'none') return;
    updateCellLayers(cur => {
      const copy = { ...cur };
      let changed = false;
      for (const k of keys) {
        const existing = copy[k] || {};
        const nextCell = { ...existing };

        if (tool === 'eraser') {
          if (copy[k]) {
            delete copy[k];
            changed = true;
          }
          continue;
        }

        if (tool === 'fog') {
          if (paintMode === 'add') nextCell.fog = true;
          else delete nextCell.fog;
        } else if (tool === 'difficult') {
          if (paintMode === 'add') nextCell.difficult = true;
          else delete nextCell.difficult;
        } else if (tool === 'cover-half') {
          if (paintMode === 'add') nextCell.cover = 'half';
          else if (nextCell.cover === 'half') delete nextCell.cover;
        } else if (tool === 'cover-three') {
          if (paintMode === 'add') nextCell.cover = 'three-quarters';
          else if (nextCell.cover === 'three-quarters') delete nextCell.cover;
        } else if (tool === 'elevation') {
          if (paintMode === 'add' && elevationValue !== 0) nextCell.elevation = elevationValue;
          else delete nextCell.elevation;
        }

        if (!nextCell.fog && !nextCell.difficult && !nextCell.cover && !nextCell.elevation) {
          if (copy[k]) {
            delete copy[k];
            changed = true;
          }
        } else {
          copy[k] = nextCell;
          changed = true;
        }
      }
      return changed ? copy : cur;
    }, { syncNow });
  }, [cfg.grid.type, tool, elevationValue, updateCellLayers]);

  const applyBrushAtNorm = useCallback((p, paintMode, syncNow = false, prevNorm = null) => {
    if (!p || cfg.grid.type === 'none') return;
    const baseKeys = prevNorm
      ? traceBrushCellKeys(prevNorm, p, cfg.grid, refW, refH)
      : [cellKey(snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1).col, snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1).row)];
    const expanded = expandCellKeysByBrushSize(baseKeys, brushSize, cfg.grid);
    applyBrushToKeys(expanded, paintMode, syncNow);
  }, [cfg.grid, refW, refH, brushSize, applyBrushToKeys]);

  const handleCoverAllFog = () => {
    if (cfg.grid.type === 'none') return;
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    const keys = getAllVisibleCellKeys(cfg.grid, refW, refH);
    updateCellLayers(cur => {
      const next = { ...cur };
      keys.forEach(k => { next[k] = { ...(next[k] || {}), fog: true }; });
      return next;
    }, { syncNow: true });
  };

  const handleRevealAllFog = () => {
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    updateCellLayers(cur => {
      const next = {};
      Object.entries(cur).forEach(([k, val]) => {
        if (!val) return;
        const copy = { ...val };
        delete copy.fog;
        if (copy.difficult || copy.cover || copy.elevation) next[k] = copy;
      });
      return next;
    }, { syncNow: true });
  };

  const handleCenterOnToken = useCallback((creatureId) => {
    const entry = placementsRef.current?.[creatureId];
    if (!entry) return;
    const targetX = (0.5 - entry.x) * fittedBox.width * zoom;
    const targetY = (0.5 - entry.y) * fittedBox.height * zoom;
    setPan({ x: Math.round(targetX), y: Math.round(targetY) });
  }, [fittedBox.width, fittedBox.height, zoom]);

  const handleViewportContextMenu = (e, forcedCreatureId = null) => {
    if (!activeMap) return;
    e.preventDefault();
    e.stopPropagation();
    // Don't open menu when using right-click to erase with brush or drop a waypoint while dragging
    if (isBrushTool || draggingToken) return;
    const p = clientToNorm(e.clientX, e.clientY);
    const snap = (p && cfg.grid.type !== 'none')
      ? snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1)
      : null;
    const vpRect = viewportRef.current?.getBoundingClientRect();
    const relX = vpRect ? e.clientX - vpRect.left : e.clientX;
    const relY = vpRect ? e.clientY - vpRect.top : e.clientY;
    const menuW = 228;
    const menuH = forcedCreatureId ? 275 : 260;
    const x = vpRect ? Math.max(8, Math.min(vpRect.width - menuW - 8, relX)) : relX;
    const y = vpRect ? Math.max(8, Math.min(vpRect.height - menuH - 8, relY)) : relY;
    setOpenMenu(null);
    setContextMenu({
      x,
      y,
      normX: p?.x ?? 0.5,
      normY: p?.y ?? 0.5,
      creatureId: forcedCreatureId,
      cellK: snap ? cellKey(snap.col, snap.row) : null,
      coord: snap?.coord || '',
    });
  };

  const toggleQuickCellProp = (cellK, prop, value = true) => {
    if (!cellK) return;
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    updateCellLayers(cur => {
      const copy = { ...cur };
      const existing = { ...(copy[cellK] || {}) };
      if (prop === 'clear') {
        delete copy[cellK];
        return copy;
      }
      if (existing[prop] === value) delete existing[prop];
      else existing[prop] = value;
      if (!existing.fog && !existing.difficult && !existing.cover && !existing.elevation) {
        delete copy[cellK];
      } else {
        copy[cellK] = existing;
      }
      return copy;
    }, { syncNow: true });
  };

  const handleViewportPointerDown = (e) => {
    if (contextMenu) setContextMenu(null);
    // Alt + left-click anywhere on the map sends a shared Ping
    if (e.button === 0 && e.altKey && activeMap) {
      e.preventDefault();
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const ping = { id: `ping_${Date.now()}`, x: p.x, y: p.y, color: '#facc15', name: 'DM', ts: Date.now() };
      lastRemotePingIdRef.current = ping.id;
      showPingLocal(ping);
      if (isThisMapLive && onSendBoardPing) onSendBoardPing(ping);
      return;
    }
    // Right-click while dragging a token drops a Waypoint corner
    if (e.button === 2 && draggingToken) {
      e.preventDefault();
      setDraggingToken(prev => {
        if (!prev) return null;
        const pt = { x: prev.curX, y: prev.curY };
        const wps = prev.waypoints || [];
        const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
        return { ...prev, moved: true, waypoints: [...wps, pt] };
      });
      return;
    }
    // Allow middle-button pan or Space+drag pan even when locked
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      return;
    }
    if (e.button === 2 && isBrushTool) {
      e.preventDefault();
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p || cfg.grid.type === 'none') return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
      if (brushShape === 'rect') {
        setBrushRect({ p1: p, p2: p, paintMode: 'remove' });
        panDragRef.current = { kind: 'brush-rect', paintMode: 'remove', startNorm: p };
      } else {
        panDragRef.current = { kind: 'brush', paintMode: 'remove', lastNorm: p };
        applyBrushAtNorm(p, 'remove', false);
      }
      return;
    }
    if (e.button !== 0) return;
    if (isAreaTool) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setRuler({ kind: tool, p1: p, p2: p });
      panDragRef.current = { kind: 'area' };
    } else if (isBrushTool) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p || cfg.grid.type === 'none') return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const snap = snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1);
      const curCell = cellLayersRef.current[cellKey(snap.col, snap.row)] || {};
      let alreadyHas = false;
      if (tool === 'fog') alreadyHas = Boolean(curCell.fog);
      else if (tool === 'difficult') alreadyHas = Boolean(curCell.difficult);
      else if (tool === 'cover-half') alreadyHas = curCell.cover === 'half';
      else if (tool === 'cover-three') alreadyHas = curCell.cover === 'three-quarters';
      else if (tool === 'elevation') alreadyHas = curCell.elevation === elevationValue;
      const paintMode = alreadyHas ? 'remove' : 'add';
      pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
      if (brushShape === 'rect') {
        setBrushRect({ p1: p, p2: p, paintMode });
        panDragRef.current = { kind: 'brush-rect', paintMode, startNorm: p };
      } else {
        panDragRef.current = { kind: 'brush', paintMode, lastNorm: p };
        applyBrushAtNorm(p, paintMode, false);
      }
    } else if (!mapLocked) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      setSelectedCreatureId(null);
    } else {
      setSelectedCreatureId(null);
    }
  };

  const handleViewportPointerMove = (e) => {
    if (draggingToken) {
      const distPx = Math.hypot(e.clientX - draggingToken.startClientX, e.clientY - draggingToken.startClientY);
      if (!draggingToken.moved && distPx < 5) return;
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const snapped = snapEnabled && cfg.grid.type !== 'none'
        ? snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, draggingToken.size)
        : { x: p.x, y: p.y };
      setDraggingToken(prev => prev ? {
        ...prev,
        moved: true,
        rawX: p.x,
        rawY: p.y,
        curX: snapped.x,
        curY: snapped.y,
      } : null);
      return;
    }
    const d = panDragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setPan({
        x: d.origPan.x + (e.clientX - d.startX),
        y: d.origPan.y + (e.clientY - d.startY),
      });
    } else if (d.kind === 'area') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setRuler(prev => (prev ? { ...prev, p2: p } : null));
    } else if (d.kind === 'brush') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        applyBrushAtNorm(p, d.paintMode, false, d.lastNorm || null);
        d.lastNorm = p;
      }
    } else if (d.kind === 'brush-rect') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setBrushRect(prev => (prev ? { ...prev, p2: p } : null));
    }
  };

  const handleViewportPointerUp = () => {
    if (draggingToken) {
      const { creatureId, curX, curY, moved } = draggingToken;
      if (moved) {
        pushDmUndo({
          kind: 'placements',
          prevPlacements: { ...(placementsRef.current || {}) },
          touchedIds: [creatureId],
        });
        updatePlacements(cur => {
          const entry = cur[creatureId];
          if (!entry) return cur;
          return { ...cur, [creatureId]: { ...entry, x: curX, y: curY } };
        }, { touchedIds: [creatureId] });
      } else {
        // Clean single-click (no drag): open/switch Combat drawer to this creature
        openCombatDrawer(creatureId);
      }
      setDraggingToken(null);
    }
    if (panDragRef.current?.kind === 'brush' && isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(cellLayersRef.current);
    }
    if (panDragRef.current?.kind === 'brush-rect' && brushRect) {
      const keys = getRectCellKeys(brushRect.p1, brushRect.p2, cfg.grid, refW, refH);
      applyBrushToKeys(keys, brushRect.paintMode, true);
      setBrushRect(null);
    }
    panDragRef.current = null;
  };

  const handleTokenPointerDown = (e, creatureId) => {
    if (isAreaTool || isBrushTool) return;
    e.stopPropagation();
    const entry = placements[creatureId];
    if (!entry) return;
    setSelectedCreatureId(creatureId);
    viewportRef.current?.setPointerCapture?.(e.pointerId);
    setDraggingToken({
      creatureId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      startX: entry.x,
      startY: entry.y,
      rawX: entry.x,
      rawY: entry.y,
      curX: entry.x,
      curY: entry.y,
      size: entry.size || 1,
    });
  };

  // Distance calculation for active drag (supports Waypoints + ×2 Difficult Terrain!)
  const dragMeasure = useMemo(() => {
    if (!draggingToken) return null;
    const pts = [
      { x: draggingToken.startX, y: draggingToken.startY },
      ...(draggingToken.waypoints || []),
      { x: draggingToken.curX, y: draggingToken.curY },
    ];
    const dist = Math.hypot(draggingToken.curX - draggingToken.startX, draggingToken.curY - draggingToken.startY);
    if (dist < 0.004 && (!draggingToken.waypoints || draggingToken.waypoints.length === 0)) return null;
    return measureWaypointPathWithTerrain(pts, cfg.grid, refW, refH, cellLayers, draggingToken.size || 1);
  }, [draggingToken, cfg.grid, refW, refH, cellLayers]);

  // Split creatures into placed vs unplaced
  const creatureMap = useMemo(() => new Map(creatures.map(c => [c.id, c])), [creatures]);
  const placedCreatures = useMemo(
    () => creatures.filter(c => Boolean(placements[c.id])),
    [creatures, placements]
  );
  const unplacedCreatures = useMemo(
    () => creatures.filter(c => !placements[c.id]),
    [creatures, placements]
  );

  // Auto-detect creatures inside the active Spell AoE template (circle / cone / cube / ray)
  const aoeAffectedCreatures = useMemo(() => {
    if (!ruler || ruler.kind === 'ruler') return [];
    return placedCreatures.filter(c => {
      const pos = placements[c.id];
      if (!pos) return false;
      return isPointInSpellArea({ x: pos.x, y: pos.y }, ruler, cfg.grid, refW, refH);
    });
  }, [ruler, placedCreatures, placements, cfg.grid, refW, refH]);

  const handlePinCurrentArea = () => {
    if (!ruler || ruler.kind === 'ruler') return;
    const meta = AREA_TOOLS.find(t => t.id === ruler.kind) || AREA_TOOLS[1];
    const item = {
      id: `area_${Date.now()}`,
      kind: ruler.kind,
      p1: ruler.p1,
      p2: ruler.p2,
      color: meta.color,
      label: pinLabelInput.trim(),
    };
    updatePinnedAreas(cur => [...cur, item]);
    setPinLabelInput('');
    setRuler(null);
    setTool('move');
  };

  const handleApplyAoeDamage = (half = false) => {
    const raw = parseInt(aoeDmgInput, 10);
    if (!raw || raw <= 0 || !combatActions?.onApplyHpChange || aoeAffectedCreatures.length === 0) return;
    const amt = half ? Math.max(1, Math.floor(raw / 2)) : raw;
    aoeAffectedCreatures.forEach(c => combatActions.onApplyHpChange(c.id, true, amt));
    if (!half) setAoeDmgInput('');
  };

  const selectedCreature = selectedCreatureId ? creatureMap.get(selectedCreatureId) : null;
  const selectedPlacement = selectedCreatureId ? placements[selectedCreatureId] : null;
  const drawerCreature = combatDrawerId ? creatureMap.get(combatDrawerId) : null;
  const playerCreatures = useMemo(() => creatures.filter(c => c.type === 'player'), [creatures]);
  const scaleText = formatScaleLabel(cfg.grid);

  const handleAssignControl = (creatureId, playerId, applyToGroup = false) => {
    if (!combatActions?.onUpdate) return;
    const nextVal = playerId || null;
    const target = creatureMap.get(creatureId);
    const idsToUpdate = (applyToGroup && target?.groupId)
      ? creatures.filter(c => c.groupId === target.groupId && c.type !== 'player').map(c => c.id)
      : [creatureId];
    idsToUpdate.forEach(id => combatActions.onUpdate(id, { controlledBy: nextVal }));
    if (isThisMapLive && onSyncBoardTokens) {
      const updatedList = creatures.map(c => idsToUpdate.includes(c.id) ? { ...c, controlledBy: nextVal } : c);
      onSyncBoardTokens(buildPublicTokens(placements, updatedList));
    }
  };

  const orderedSidebarIds = useMemo(
    () => [...placedCreatures, ...unplacedCreatures].map(c => c.id),
    [placedCreatures, unplacedCreatures]
  );

  const toggleLinkSelect = (id) => {
    setLinkSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    setLinkAnchorId(id);
  };

  const handleSidebarCreatureClick = (e, creatureId, isPlaced) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setLinkSelectedIds(prev => {
        const next = new Set(prev);
        const anchor = linkAnchorId || selectedCreatureId;
        if (next.size === 0 && anchor && anchor !== creatureId && orderedSidebarIds.includes(anchor)) {
          next.add(anchor);
        }
        if (next.has(creatureId)) next.delete(creatureId);
        else next.add(creatureId);
        return [...next];
      });
      setLinkAnchorId(creatureId);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const baseAnchor = linkAnchorId || selectedCreatureId || creatureId;
      const startIdx = orderedSidebarIds.indexOf(baseAnchor);
      const endIdx = orderedSidebarIds.indexOf(creatureId);
      if (startIdx >= 0 && endIdx >= 0) {
        const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setLinkSelectedIds(orderedSidebarIds.slice(lo, hi + 1));
      } else {
        setLinkSelectedIds([creatureId]);
      }
      return;
    }
    if (linkMode) {
      toggleLinkSelect(creatureId);
      return;
    }
    // Normal click: clear multi-selection, update anchor and open Combat drawer
    if (linkSelectedIds.length > 0) setLinkSelectedIds([]);
    setLinkAnchorId(creatureId);
    if (isPlaced) openCombatDrawer(creatureId);
    else setSelectedCreatureId(creatureId);
  };

  const handleCommitLinkGroup = () => {
    if (linkSelectedIds.length < 2 || !combatActions?.onLinkGroup) return;
    const keys = [...new Set(linkSelectedIds.map(id => {
      const c = creatureMap.get(id);
      return c?.groupId ? `group:${c.groupId}` : `single:${id}`;
    }))];
    combatActions.onLinkGroup(keys, linkGroupName);
    setLinkMode(false);
    setLinkSelectedIds([]);
    setLinkGroupName('');
  };

  const openCombatDrawer = (creatureId, tab = null) => {
    setSelectedCreatureId(creatureId);
    setCombatDrawerId(creatureId);
    if (tab) setDrawerTab(tab);
    else if (!combatDrawerId) setDrawerTab('combate');
    setDrawerHpInput('');
    onSelectCreature?.(creatureId);
  };

  const applyDrawerHp = (isDamage) => {
    if (!drawerCreature || !combatActions?.onApplyHpChange) return;
    const amt = parseInt(drawerHpInput, 10);
    if (!amt || amt <= 0) return;
    combatActions.onApplyHpChange(drawerCreature.id, isDamage, amt);
    setDrawerHpInput('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0d0906] text-[#f2e0b6] flex flex-col select-none">
      {/* ── Top Command Bar ── */}
      <div className="px-3 py-2 bg-[#1c120a] border-b border-[#8b6914]/45 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div className="flex items-center gap-1.5 text-[#d4a84b]">
            <i className="ph-bold ph-map-trifold text-base"></i>
            <span className="font-cinzel font-bold text-xs sm:text-sm whitespace-nowrap">Tablero Táctico</span>
          </div>

          {/* Map switcher */}
          {allMaps.length > 0 && (
            <select
              value={activeMap?.id || ''}
              onChange={e => setSelectedMapId(e.target.value)}
              className="bg-[#2c1a0e] border border-[#8b6914]/55 rounded-lg px-2.5 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] max-w-[230px] truncate"
            >
              {allMaps.map(m => (
                <option key={m.id} value={m.id} className="bg-[#2c1a0e] text-[#f2e0b6]">
                  {m.moduleName} · {m.title}
                </option>
              ))}
            </select>
          )}

          {scaleText && (
            <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/20 text-[#f2d08b] border border-[#8b6914]/40">
              <i className="ph-bold ph-ruler text-[10px]"></i>
              {scaleText}
            </span>
          )}
        </div>

        {/* Center: live turn bar */}
        <div className="flex items-center gap-1.5 bg-[#2c1a0e]/90 border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs">
          <span className="font-cinzel font-bold text-[#d4a84b] text-[11px]">R{round}</span>
          {activeCreature && (
            <span className="text-[#f2e0b6] font-bold truncate max-w-[140px]">
              · {activeCreature.groupName || activeCreature.name}
            </span>
          )}
          {activeCreature && placements[activeCreature.id] && (
            <button
              type="button"
              onClick={() => handleCenterOnToken(activeCreature.id)}
              title="Centrar cámara en la peana del turno activo"
              className="p-1 rounded hover:bg-[#5c3317] text-[#f2d08b]"
            >
              <i className="ph-bold ph-crosshair text-xs"></i>
            </button>
          )}
          {onPrevTurn && (
            <button
              type="button"
              onClick={onPrevTurn}
              title="Turno anterior"
              className="p-1 rounded hover:bg-[#5c3317] text-[#d4a84b]"
            >
              <i className="ph-bold ph-caret-left text-xs"></i>
            </button>
          )}
          {onNextTurn && (
            <button
              type="button"
              onClick={onNextTurn}
              title="Siguiente turno"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] font-bold text-[11px] transition-colors"
            >
              <span>Turno</span>
              <i className="ph-bold ph-caret-right text-xs"></i>
            </button>
          )}
        </div>

        {/* Right: organized dropdown menus & key 1-click actions */}
        <div ref={menuBarRef} className="flex items-center gap-1.5 flex-wrap relative">
          {/* 1. Live Projection Menu / Button */}
          {sessionActive && activeMap && imageSrc && (
            <div className="relative">
              {isThisMapLive ? (
                <>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(m => (m === 'live' ? null : 'live'))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#4ade80]/60 bg-[#1a5c2a] hover:bg-[#1f6e33] text-white text-[11px] font-bold transition-colors"
                    title="Opciones de proyección en vivo"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse"></span>
                    <span className="hidden sm:inline">En vivo</span>
                    <i className="ph-bold ph-caret-down text-[10px] opacity-80"></i>
                  </button>
                  {openMenu === 'live' && (
                    <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-1.5 z-50 text-xs">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                        Proyección a Jugadores
                      </div>
                      <button
                        type="button"
                        onClick={() => onSetBoardSettings?.({ allowPlayerMove: !allowPlayerMove })}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-hand-grabbing text-sm text-[#38bdf8]"></i>
                          <span>PJ pueden mover peanas</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          allowPlayerMove ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {allowPlayerMove ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#8b6914]/30" />
                      <button
                        type="button"
                        onClick={() => { setOpenMenu(null); onStopBoard?.(); }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold transition-colors"
                      >
                        <i className="ph-bold ph-stop-circle text-sm"></i>
                        <span>Detener proyección</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={handleProjectToPlayers}
                  title="Proyectar este mapa en vivo a la Vista de Jugador (oculta enemigos escondidos)"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#38bdf8]/50 bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] text-[11px] font-bold transition-colors disabled:opacity-50"
                >
                  <i className={`ph-bold ${publishing ? 'ph-circle-notch animate-spin' : 'ph-broadcast'} text-xs`}></i>
                  <span className="hidden sm:inline">{publishing ? 'Enviando…' : 'Proyectar'}</span>
                </button>
              )}
            </div>
          )}

          {/* 2. Measure & Spell Areas Dropdown Menu */}
          {activeMap && (() => {
            const activeArea = AREA_TOOLS.find(a => a.id === tool);
            return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(m => (m === 'measure' ? null : 'measure'))}
                  title="Regla y plantillas de áreas de conjuro"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    activeArea
                      ? 'bg-[#1a3a6b] border-[#38bdf8]/75 text-[#e0f2fe]'
                      : openMenu === 'measure'
                        ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                        : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
                  }`}
                >
                  <i className={`ph-bold ${activeArea ? activeArea.icon : 'ph-ruler'} text-xs`} style={activeArea ? { color: '#7dd3fc' } : undefined}></i>
                  <span className="hidden sm:inline">{activeArea ? activeArea.label : 'Medir'}</span>
                  <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
                </button>
                {openMenu === 'measure' && (
                  <div className="absolute right-0 top-full mt-1.5 w-56 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-1.5 z-50 text-xs">
                    <button
                      type="button"
                      onClick={() => { setTool('move'); setOpenMenu(null); }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                        tool === 'move'
                          ? 'bg-[#d4a84b] text-[#1a0e05]'
                          : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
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
                          tool === at.id
                            ? 'bg-[#1a3a6b] text-[#e0f2fe]'
                            : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <i className={`ph-bold ${at.icon} text-sm`} style={{ color: tool === at.id ? '#7dd3fc' : at.color }}></i>
                          <span>{at.label}</span>
                        </span>
                        {tool === at.id && <i className="ph-bold ph-check text-xs"></i>}
                      </button>
                    ))}
                    {pinnedAreas.length > 0 && (
                      <>
                        <div className="my-1 border-t border-[#8b6914]/30" />
                        <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                          <span>Áreas fijadas ({pinnedAreas.length})</span>
                          <button
                            type="button"
                            onClick={() => updatePinnedAreas([])}
                            className="text-[#fca5a5] hover:underline normal-case font-bold"
                          >
                            Borrar todas
                          </button>
                        </div>
                        <div className="max-h-28 overflow-y-auto space-y-0.5 px-1">
                          {pinnedAreas.map(pa => (
                            <div key={pa.id} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#2c1a0e]/70 text-[10.5px]">
                              <span className="truncate text-[#f2e0b6] font-bold flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: pa.color }} />
                                {pa.label || (AREA_TOOLS.find(t => t.id === pa.kind)?.label || 'Área')}
                              </span>
                              <button
                                type="button"
                                onClick={() => updatePinnedAreas(cur => cur.filter(x => x.id !== pa.id))}
                                className="text-[#fca5a5] hover:text-white px-1"
                                title="Quitar área fijada"
                              >
                                <i className="ph-bold ph-x text-[10px]"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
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

          {/* 3. DM Terrain & Fog of War Dropdown Menu */}
          {activeMap && cfg.grid.type !== 'none' && (() => {
            const activeBrush = DM_BRUSH_TOOLS.find(b => b.id === tool);
            return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(m => (m === 'terrain' ? null : 'terrain'))}
                  title="Herramientas DM: Niebla de Guerra, Terreno difícil, Cobertura y Altura"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    activeBrush
                      ? 'bg-[#4a1c6b] border-[#c084fc]/75 text-[#f3e8ff]'
                      : openMenu === 'terrain'
                        ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                        : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
                  }`}
                >
                  <i className={`ph-bold ${activeBrush ? activeBrush.icon : 'ph-paint-brush-broad'} text-xs`}></i>
                  <span className="hidden sm:inline">{activeBrush ? activeBrush.label : 'Terreno DM'}</span>
                  <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
                </button>
                {openMenu === 'terrain' && (
                  <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-1.5 z-50 text-xs">
                    {/* Sub-section: Fog of War */}
                    <div className="px-2 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                      Niebla de Guerra
                    </div>
                    <button
                      type="button"
                      onClick={() => { setTool('fog'); setOpenMenu(null); }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                        tool === 'fog' ? 'bg-[#4a1c6b] text-[#f3e8ff]' : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <i className="ph-bold ph-cloud-fog text-sm text-[#c084fc]"></i>
                        <span>Pincel de Niebla</span>
                      </span>
                      {tool === 'fog' && <i className="ph-bold ph-check text-xs"></i>}
                    </button>
                    <div className="grid grid-cols-2 gap-1 px-1.5 py-1">
                      <button
                        type="button"
                        onClick={() => { handleCoverAllFog(); setOpenMenu(null); }}
                        className="px-2 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2d08b] font-bold text-[10.5px] transition-colors"
                      >
                        Cubrir todo
                      </button>
                      <button
                        type="button"
                        onClick={() => { handleRevealAllFog(); setOpenMenu(null); }}
                        className="px-2 py-1 rounded-md bg-[#1a5c2a]/75 hover:bg-[#1a5c2a] border border-[#4ade80]/40 text-white font-bold text-[10.5px] transition-colors"
                      >
                        Revelar todo
                      </button>
                    </div>

                    {/* Sub-section: Terrain, Cover & Elevation */}
                    <div className="my-1 border-t border-[#8b6914]/30" />
                    <div className="px-2 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                      Casillas Tácticas
                    </div>
                    {DM_BRUSH_TOOLS.filter(b => b.id !== 'fog').map(bt => (
                      <div key={bt.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => { setTool(bt.id); setOpenMenu(null); }}
                          title={bt.desc}
                          className={`flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                            tool === bt.id ? 'bg-[#4a1c6b] text-[#f3e8ff]' : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <i className={`ph-bold ${bt.icon} text-sm`}></i>
                            <span>{bt.label}</span>
                          </span>
                          {tool === bt.id && <i className="ph-bold ph-check text-xs"></i>}
                        </button>
                        {bt.id === 'elevation' && (
                          <select
                            value={elevationValue}
                            onClick={e => e.stopPropagation()}
                            onChange={e => {
                              setElevationValue(parseInt(e.target.value, 10) || 0);
                              setTool('elevation');
                            }}
                            className="bg-[#2c1a0e] border border-[#34d399]/50 rounded-md px-1.5 py-1 text-[10.5px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                          >
                            {[5, 10, 15, 20, 30, -5, -10, -20].map(v => (
                              <option key={v} value={v} className="bg-[#2c1a0e] text-[#f2e0b6]">
                                {v > 0 ? `+${v}ft` : `${v}ft`}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                    <div className="px-2 pt-1.5 pb-0.5 text-[10px] text-[#a08060] leading-snug">
                      Clic izq. pinta · Clic der. quita la capa
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 4. View Options Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(m => (m === 'view' ? null : 'view'))}
              title="Opciones de vista, zoom, cuadrícula y bloqueo del mapa"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                openMenu === 'view'
                  ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                  : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
              }`}
            >
              <i className="ph-bold ph-sliders-horizontal text-xs"></i>
              <span className="hidden md:inline">Vista</span>
              <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
            </button>
            {openMenu === 'view' && (
              <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-2 z-50 text-xs space-y-1">
                <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                  Opciones del Tablero
                </div>

                {cfg.grid.type !== 'none' && (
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
                    <span>Fijar mapa (sin paneo)</span>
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
                      onClick={() => setZoom(z => Math.max(0.6, +(z / 1.2).toFixed(2)))}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                      title="Alejar"
                    >−</button>
                    <button
                      type="button"
                      onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                      className="px-2 py-1 font-mono text-[10.5px] hover:bg-[#3d2512]"
                      title="Restablecer vista"
                    >{Math.round(zoom * 100)}%</button>
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.min(4.5, +(z * 1.2).toFixed(2)))}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                      title="Acercar"
                    >+</button>
                  </div>
                </div>
                {scaleText && (
                  <div className="px-2 pt-0.5 text-[10px] text-[#a08060] flex items-center gap-1">
                    <i className="ph-bold ph-ruler text-[10px]"></i>
                    <span>Escala: {scaleText}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Direct 1-click actions: Undo, Save, Sidebar, Close */}
          {dmUndoCount > 0 && (
            <button
              type="button"
              onClick={handleDmUndo}
              title="Deshacer último cambio en el tablero (Ctrl+Z)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#d4a84b]/45 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2d08b] text-[11px] font-bold transition-colors"
            >
              <i className="ph-bold ph-arrow-u-up-left text-xs"></i>
            </button>
          )}

          {activeMap && (
            <button
              type="button"
              onClick={handleSaveBoardConfig}
              title="Guardar configuración del mapa, capas y posición de las peanas"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                savedFlash
                  ? 'bg-[#1a5c2a] border-[#4ade80]/60 text-white'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/45 text-[#f2d08b]'
              }`}
            >
              <i className={`ph-bold ${savedFlash ? 'ph-check' : 'ph-floppy-disk'} text-xs`}></i>
              {savedFlash && <span className="hidden sm:inline">Guardado</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen(v => !v)}
            title="Mostrar / ocultar panel de peanas"
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
              sidebarOpen
                ? 'bg-[#5c3317]/60 border-[#d4a84b]/45 text-[#f2d08b]'
                : 'bg-[#2c1a0e] border-[#8b6914]/35 text-[#a08060]'
            }`}
          >
            <i className="ph-bold ph-users-three text-xs"></i>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#991b1b] text-white text-xs font-bold transition-colors ml-0.5"
          >
            <i className="ph-bold ph-x text-xs"></i>
            <span className="hidden sm:inline">Cerrar</span>
          </button>
        </div>
      </div>

      {/* ── Main Workspace: Left Combat Drawer + Canvas + Right Token Drawer ── */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Slide-in Combat Drawer (matches CreatureInspector visual richness) */}
        {drawerCreature && combatActions && (() => {
          const isDrawerTurn = drawerCreature.id === activeCreatureId || (Boolean(activeGroupId) && drawerCreature.groupId === activeGroupId);
          const isDrawerDead = (drawerCreature.currentHp ?? 1) <= 0;
          const cardClass = isDrawerTurn
            ? `card-active-${drawerCreature.type || 'neutral'}`
            : `card-${drawerCreature.type || 'neutral'}`;
          const drawerPb = drawerCreature.profBonus !== undefined && drawerCreature.profBonus !== ''
            ? (parseInt(drawerCreature.profBonus, 10) || 2)
            : (PROF_BONUS[Math.max(1, Math.min(20, parseInt(drawerCreature.characterLevel, 10) || 1)) - 1] ?? 2);
          const wisScore = parseInt(drawerCreature.stats?.wis, 10);
          const wisMod = Number.isNaN(wisScore) ? null : Math.floor((wisScore - 10) / 2);
          const percProf = drawerCreature.skillProfs?.perception;
          const passivePerc = wisMod === null
            ? null
            : 10 + wisMod + (percProf === 'expertise' ? drawerPb * 2 : percProf ? drawerPb : 0);
          const speedText = formatDistances(`${drawerCreature.speed ?? 30} ft`, distanceUnit);
          const hpPct = Math.max(0, Math.min(100, ((drawerCreature.currentHp || 0) / Math.max(drawerCreature.maxHp || 1, 1)) * 100));
          const hpBarCls = hpPct > 60 ? 'hp-high' : hpPct > 30 ? 'hp-mid' : hpPct > 10 ? 'hp-low' : 'hp-crit';

          return (
          <aside
            onPointerDown={e => e.stopPropagation()}
            className="w-[390px] max-w-[94vw] flex-shrink-0 bg-[#f2e8d5] text-[#2c1a0e] border-r-2 border-[#8b6914]/60 flex flex-col overflow-hidden shadow-2xl z-30 select-text"
          >
            {/* Rich Drawer Header with card-{type} gradient, HealthOrb, chips, saves & conditions */}
            <div className={`${cardClass} p-3 border-b border-[#8b6914]/45 space-y-2.5`}>
              {/* Row 1: TokenAvatar + Name/Class + HealthOrb + Close */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {drawerCreature.token ? (
                    <TokenAvatar
                      token={drawerCreature.token}
                      tokenFrame={drawerCreature.tokenFrame || 'auto'}
                      tokenMode={drawerCreature.tokenMode || 'circle'}
                      creatureType={drawerCreature.type}
                      name={drawerCreature.name}
                      size="sm"
                      isDead={isDrawerDead}
                    />
                  ) : (() => {
                    const st = TYPE_RING[drawerCreature.type] || TYPE_RING.neutral;
                    return (
                      <div
                        className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0 shadow"
                        style={{ border: `2px solid ${st.border}`, backgroundColor: st.bg }}
                      >
                        <span className="text-[10px] font-cinzel font-black" style={{ color: st.text }}>
                          {getInitials(drawerCreature.name)}
                        </span>
                      </div>
                    );
                  })()}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-cinzel font-bold text-sm text-[#2c1a0e] truncate leading-tight">
                        {drawerCreature.name}
                      </span>
                      {isDrawerTurn && (
                        <span className="text-[8.5px] font-black px-1.5 py-px rounded bg-[#d4a84b] text-[#1a0e05] flex-shrink-0">
                          TURNO
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#6b4c2a] truncate">
                      {drawerCreature.characterClass
                        ? `${drawerCreature.characterClass}${drawerCreature.characterLevel ? ` Nv.${drawerCreature.characterLevel}` : ''}`
                        : (TYPE_RING[drawerCreature.type]?.label || 'Criatura')}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="flex items-center gap-1.5">
                    <HealthOrb
                      currentHp={drawerCreature.currentHp ?? 0}
                      maxHp={drawerCreature.maxHp ?? 0}
                      tempHp={drawerCreature.tempHp || 0}
                      size="md"
                      isTurn={isDrawerTurn}
                    />
                    <div className="leading-none">
                      <div className="font-mono font-black text-xs text-[#2c1a0e]">
                        {drawerCreature.currentHp ?? 0}
                        <span className="text-[10px] font-bold text-[#8a6d50]">/{drawerCreature.maxHp ?? 0}</span>
                      </div>
                      {(drawerCreature.tempHp || 0) > 0 && (
                        <div className="font-mono text-[9.5px] font-bold text-[#1a3a6b]">
                          +{drawerCreature.tempHp} temp
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCombatDrawerId(null)}
                    title="Cerrar panel de combate (Esc)"
                    className="p-1 rounded-lg text-[#5c3317] hover:bg-[#d8c290] transition-colors"
                  >
                    <i className="ph-bold ph-x text-sm"></i>
                  </button>
                </div>
              </div>

              {/* Slim HP Bar */}
              <div className="h-1.5 w-full rounded-full bg-[#2c1a0e]/20 overflow-hidden">
                <div className={`hp-bar-fill ${hpBarCls} h-full rounded-full transition-all duration-300`} style={{ width: `${hpPct}%` }} />
              </div>

              {/* Row 2: Tactical chips (CA, Speed, Temp HP, PP) + Quick Damage / Heal */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Clase de Armadura">
                  <i className="ph-bold ph-shield text-xs text-[#6b4c2a]"></i>
                  <span className="font-mono">{drawerCreature.ac || '—'}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Velocidad de movimiento">
                  <i className="ph-bold ph-person-simple-run text-xs text-[#6b4c2a]"></i>
                  <span className="font-mono">{speedText}</span>
                </span>
                {passivePerc !== null && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#5c3317] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Percepción Pasiva">
                    <i className="ph-bold ph-eye text-xs text-[#8b6914]"></i>
                    <span className="font-mono">{passivePerc}</span>
                  </span>
                )}
                <div className="flex items-center gap-1 ml-auto">
                  <input
                    type="number"
                    min="1"
                    placeholder="PG"
                    value={drawerHpInput}
                    onChange={e => setDrawerHpInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') applyDrawerHp(true); }}
                    className="w-14 text-center bg-white border border-[#8b6914]/45 rounded-lg px-1.5 py-0.5 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
                  />
                  <button
                    type="button"
                    onClick={() => applyDrawerHp(true)}
                    disabled={!drawerHpInput}
                    title="Aplicar daño"
                    className="inline-flex items-center gap-0.5 py-0.5 px-2 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
                  >
                    <i className="ph-bold ph-sword text-[11px]"></i>
                    <span>−</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDrawerHp(false)}
                    disabled={!drawerHpInput}
                    title="Aplicar curación"
                    className="inline-flex items-center gap-0.5 py-0.5 px-2 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
                  >
                    <i className="ph-bold ph-heart text-[11px]"></i>
                    <span>+</span>
                  </button>
                </div>
              </div>

              {/* Row 3: Ultra-compact 1-line Saving Throws strip (1-click d20 save roll!) */}
              <div className="grid grid-cols-6 gap-1">
                {SAVE_STATS.map(({ key, label }) => {
                  const score = parseInt(drawerCreature.stats?.[key], 10);
                  const hasScore = !Number.isNaN(score);
                  const mod = hasScore ? Math.floor((score - 10) / 2) : null;
                  const isProf = Boolean(drawerCreature.savingThrowProfs?.[key]);
                  const saveVal = mod !== null ? (isProf ? mod + drawerPb : mod) : null;
                  const saveStr = saveVal === null ? '—' : (saveVal >= 0 ? `+${saveVal}` : `${saveVal}`);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={saveVal === null}
                      onClick={() => {
                        if (saveVal === null) return;
                        const notation = saveVal >= 0 ? `1d20+${saveVal}` : `1d20${saveVal}`;
                        rollDice(notation, `Salvación ${label} — ${drawerCreature.name}`);
                      }}
                      title={
                        hasScore
                          ? `Tirar Salvación de ${label} (${saveStr}) · ${label} ${score}${isProf ? ` · Competente (+${drawerPb})` : ''}`
                          : `${label} sin puntuar`
                      }
                      className={`py-0.5 px-1 rounded border text-center leading-tight transition-colors active:scale-95 disabled:opacity-45 ${
                        isProf
                          ? 'bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 border-[#1a3a6b]/45 text-[#1a3a6b]'
                          : 'bg-[#faf4e8]/80 hover:bg-[#e8d4a8] border-[#8b6914]/30 text-[#5c3317]'
                      }`}
                    >
                      <div className="text-[8px] font-bold uppercase tracking-tight opacity-80">{label}</div>
                      <div className="text-[10.5px] font-mono font-black">{saveStr}</div>
                    </button>
                  );
                })}
              </div>

              {/* Row 4: Full Conditions strip (with timers, Exhaustion level & Concentration spell) */}
              <div className="flex items-center gap-1 flex-wrap">
                {(drawerCreature.conditions || []).filter(c => c !== 'Concentración').map(cond => {
                  const dur = drawerCreature.conditionDurations?.[cond] || 0;
                  const isExh = cond === 'Agotado';
                  const exhLv = Math.max(1, Math.min(6, Number(drawerCreature.exhaustionLevel) || 1));
                  return (
                    <div
                      key={cond}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a3c10]/12 text-[#7a3c10] border border-[#7a3c10]/35"
                    >
                      <i className={`ph-bold ${CONDITION_ICONS[cond] || 'ph-circle'} text-[10px]`}></i>
                      <span>{cond}</span>
                      {isExh && (
                        <button
                          type="button"
                          onClick={() => combatActions.onUpdate?.(drawerCreature.id, { exhaustionLevel: exhLv >= 6 ? 1 : exhLv + 1 })}
                          title={`Agotado Nivel ${exhLv} — clic para subir nivel`}
                          className="px-1 rounded bg-[#7a1c1c]/15 hover:bg-[#7a1c1c]/30 text-[#7a1c1c] font-mono text-[9.5px]"
                        >
                          Nv.{exhLv}
                        </button>
                      )}
                      {combatActions.onSetConditionDuration && (
                        <button
                          type="button"
                          onClick={() => combatActions.onSetConditionDuration(drawerCreature.id, cond, dur >= 10 ? 0 : dur + 1)}
                          onContextMenu={e => { e.preventDefault(); combatActions.onSetConditionDuration(drawerCreature.id, cond, 0); }}
                          title={dur > 0 ? `Expira en ${dur} turno(s) (clic: +1 · clic der.: quitar)` : 'Añadir duración en turnos'}
                          className={`px-1 rounded font-mono text-[9.5px] transition-colors ${
                            dur > 0 ? 'bg-[#3d2512] text-[#f2e0b6]' : 'text-[#8b6914] hover:bg-[#8b6914]/20'
                          }`}
                        >
                          {dur > 0 ? `${dur}t` : <i className="ph-bold ph-timer text-[9.5px]"></i>}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => combatActions.onToggleCondition?.(drawerCreature.id, cond)}
                        title={`Quitar ${cond}`}
                        className="opacity-65 hover:opacity-100 hover:text-[#7a1c1c]"
                      >
                        <i className="ph-bold ph-x text-[9px]"></i>
                      </button>
                    </div>
                  );
                })}
                {(drawerCreature.conditions || []).includes('Concentración') && (
                  <button
                    type="button"
                    onClick={() => combatActions.onUpdate?.(drawerCreature.id, {
                      conditions: (drawerCreature.conditions || []).filter(c => c !== 'Concentración'),
                      concentrationSpell: '',
                    })}
                    title="Clic para terminar Concentración"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#4a1c6b]/15 hover:bg-[#7a1c1c]/20 text-[#4a1c6b] border border-[#4a1c6b]/40 max-w-[180px]"
                  >
                    <i className="ph-bold ph-brain text-[10px] flex-shrink-0"></i>
                    <span className="truncate">
                      {drawerCreature.concentrationSpell ? `Conc.: ${drawerCreature.concentrationSpell}` : 'Concentración'}
                    </span>
                    <i className="ph-bold ph-x text-[8px] opacity-60 flex-shrink-0"></i>
                  </button>
                )}
                <select
                  value=""
                  onChange={e => {
                    if (e.target.value) combatActions.onToggleCondition?.(drawerCreature.id, e.target.value);
                  }}
                  className="bg-[#faf4e8] text-[#6b4c2a] text-[10px] font-bold uppercase rounded border border-[#8b6914]/40 px-1.5 py-0.5 cursor-pointer focus:outline-none"
                >
                  <option value="">+ Estado</option>
                  {CONDITIONS.filter(c => !(drawerCreature.conditions || []).includes(c)).map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Row 5: Drawer tabs (Combate / Magia / Clase / Perfil / Especial) */}
              <div className="grid grid-cols-5 gap-1 pt-0.5">
                {DRAWER_TABS.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDrawerTab(t.id)}
                    title={t.label}
                    className={`inline-flex items-center justify-center gap-0.5 py-1 px-1 rounded-lg text-[10px] font-cinzel font-bold transition-colors ${
                      drawerTab === t.id
                        ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                        : 'bg-[#faf4e8]/75 text-[#5c3317] hover:bg-[#faf4e8]'
                    }`}
                  >
                    <i className={`ph-bold ${t.icon} text-[11px]`}></i>
                    <span className="truncate">{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Drawer Body: Full ExpandableDetails */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3">
              <ExpandableDetails
                inInspector
                narrow
                creature={drawerCreature}
                activeTab={drawerTab}
                onUpdate={combatActions.onUpdate}
                onToggleResistance={combatActions.onToggleResistance}
                onToggleImmunity={combatActions.onToggleImmunity}
                onToggleVulnerability={combatActions.onToggleVulnerability}
                onToggleArmorProf={combatActions.onToggleArmorProf}
                onToggleWeaponProf={combatActions.onToggleWeaponProf}
                onUpdateWeapon={combatActions.onUpdateWeapon}
                onAddWeapon={combatActions.onAddWeapon}
                onRemoveWeapon={combatActions.onRemoveWeapon}
                onAddSpell={combatActions.onAddSpell}
                onAddSpells={combatActions.onAddSpells}
                onRemoveSpell={combatActions.onRemoveSpell}
                onSetCharacterClass={combatActions.onSetCharacterClass}
                onSetCreatureLevel={combatActions.onSetCreatureLevel}
                onUpdateClassResource={combatActions.onUpdateClassResource}
                onUpdateClassResourceMax={combatActions.onUpdateClassResourceMax}
                onSyncClassResources={combatActions.onSyncClassResources}
                onCleanEmptyWeapons={combatActions.onCleanEmptyWeapons}
                onApplyRest={combatActions.onApplyRest}
                onAddItem={combatActions.onAddItem}
                onRemoveItem={combatActions.onRemoveItem}
                onUpdateItem={combatActions.onUpdateItem}
                onAddNote={combatActions.onAddNote}
                onRemoveNote={combatActions.onRemoveNote}
                onUpdateNote={combatActions.onUpdateNote}
              />
            </div>
          </aside>
          );
        })()}

        {/* Interactive Map Viewport */}
        <div
          ref={viewportRef}
          onContextMenu={e => handleViewportContextMenu(e, null)}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          className={`flex-1 min-w-0 relative overflow-hidden flex items-center justify-center bg-[#090604] ${
            spacePressed ? 'cursor-grab active:cursor-grabbing' : (isAreaTool || isBrushTool) ? 'cursor-crosshair' : mapLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
          style={{ touchAction: 'none' }}
        >
          {/* Compact floating terrain legend & toggle (never hides Fog of War) */}
          {activeMap && (
            <TacticalTerrainLegend
              cellLayers={cellLayers}
              showTerrainLayers={showTerrainLayers}
              onToggleTerrainLayers={() => setShowTerrainLayers(v => !v)}
            />
          )}

          {/* Floating publish error banner if Firestore rejects projection */}
          {publishError && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-3 right-3 z-40 max-w-sm flex items-start gap-2 px-3 py-2 rounded-xl bg-[#7a1c1c] border border-[#ef4444]/70 text-white text-xs shadow-2xl"
            >
              <i className="ph-bold ph-warning-circle text-base flex-shrink-0 mt-0.5"></i>
              <div className="min-w-0 flex-1">
                <p className="font-bold">No se pudo proyectar el mapa</p>
                <p className="text-[11px] opacity-90 break-words">{publishError}</p>
              </div>
              <button type="button" onClick={() => setPublishError('')} className="opacity-80 hover:opacity-100">
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>
          )}

          {/* Floating contextual pill when a measurement or DM brush tool is active */}
          {(tool !== 'move' || ruler) && activeMap && (() => {
            const activeArea = AREA_TOOLS.find(a => a.id === tool);
            const activeBrush = DM_BRUSH_TOOLS.find(b => b.id === tool);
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
                {activeBrush && (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#f3e8ff]">
                      <i className={`ph-bold ${activeBrush.icon} text-xs text-[#c084fc]`}></i>
                      <span>{activeBrush.label}</span>
                    </span>
                    <div className="inline-flex items-center rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 overflow-hidden text-[10px]">
                      {[1, 2, 3].map(sz => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => { setBrushShape('free'); setBrushSize(sz); }}
                          title={`Pincel ${sz}×${sz}`}
                          className={`px-1.5 py-0.5 font-bold transition-colors ${
                            brushShape === 'free' && brushSize === sz
                              ? 'bg-[#c084fc] text-[#1a0e05]'
                              : 'text-[#c9a96e] hover:text-white'
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setBrushShape(s => (s === 'rect' ? 'free' : 'rect'))}
                        title="Arrastrar un rectángulo para cubrir o revelar una habitación entera"
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 font-bold transition-colors ${
                          brushShape === 'rect'
                            ? 'bg-[#c084fc] text-[#1a0e05]'
                            : 'text-[#c9a96e] hover:text-white'
                        }`}
                      >
                        <i className="ph-bold ph-selection text-[10px]"></i>
                        <span>Rect.</span>
                      </button>
                    </div>
                  </>
                )}
                {tool === 'fog' && (
                  <>
                    <button
                      type="button"
                      onClick={handleCoverAllFog}
                      className="px-2 py-0.5 rounded-full bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2d08b] font-bold text-[10px]"
                    >
                      Cubrir todo
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealAllFog}
                      className="px-2 py-0.5 rounded-full bg-[#1a5c2a]/80 hover:bg-[#1a5c2a] border border-[#4ade80]/40 text-white font-bold text-[10px]"
                    >
                      Revelar todo
                    </button>
                  </>
                )}
                {tool === 'elevation' && (
                  <select
                    value={elevationValue}
                    onChange={e => setElevationValue(parseInt(e.target.value, 10) || 0)}
                    className="bg-[#2c1a0e] border border-[#34d399]/50 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                  >
                    {[5, 10, 15, 20, 30, -5, -10, -20].map(v => (
                      <option key={v} value={v} className="bg-[#2c1a0e] text-[#f2e0b6]">
                        {v > 0 ? `+${v} ft` : `${v} ft`}
                      </option>
                    ))}
                  </select>
                )}
                {ruler && ruler.kind !== 'ruler' && (
                  <div className="inline-flex items-center gap-1 pl-1 border-l border-[#8b6914]/45">
                    <input
                      type="text"
                      value={pinLabelInput}
                      onChange={e => setPinLabelInput(e.target.value)}
                      placeholder="Etiqueta (ej. Oscuridad)"
                      className="w-32 bg-[#2c1a0e] border border-[#8b6914]/50 rounded-full px-2 py-0.5 text-[10px] text-[#f2e0b6] placeholder:text-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                    />
                    <button
                      type="button"
                      onClick={handlePinCurrentArea}
                      title="Dejar esta área fija en el mapa (visible para jugadores)"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1a5c2a] hover:bg-[#1f6e33] text-white font-bold text-[10px]"
                    >
                      <i className="ph-bold ph-push-pin text-[10px]"></i>
                      <span>Fijar</span>
                    </button>
                  </div>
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
          {/* Auto-detected creatures inside active Spell AoE template */}
          {ruler && ruler.kind !== 'ruler' && aoeAffectedCreatures.length > 0 && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 flex-wrap justify-center max-w-[90%] px-3 py-1.5 rounded-xl bg-[#1c120a]/95 border border-[#f97316]/65 shadow-2xl text-[10.5px] backdrop-blur-sm"
            >
              <span className="font-bold text-[#fed7aa] inline-flex items-center gap-1">
                <i className="ph-bold ph-crosshair text-xs text-[#fb923c]"></i>
                {aoeAffectedCreatures.length} en el área:
              </span>
              {aoeAffectedCreatures.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openCombatDrawer(c.id, 'combate')}
                  className="px-1.5 py-0.5 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2e0b6] font-bold transition-colors"
                  title={`Abrir ficha de ${c.name}`}
                >
                  {c.name}
                </button>
              ))}
              {combatActions?.onApplyHpChange && (
                <div className="inline-flex items-center gap-1 pl-1.5 border-l border-[#8b6914]/45">
                  <input
                    type="number"
                    min="1"
                    value={aoeDmgInput}
                    onChange={e => setAoeDmgInput(e.target.value)}
                    placeholder="Daño"
                    className="w-14 bg-[#2c1a0e] border border-[#ef4444]/50 rounded px-1.5 py-0.5 text-[10px] font-mono text-[#fecaca] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyAoeDamage(false)}
                    disabled={!aoeDmgInput}
                    className="px-1.5 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-white font-bold text-[10px] disabled:opacity-40"
                    title="Aplicar daño completo a todas las criaturas del área"
                  >
                    Aplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyAoeDamage(true)}
                    disabled={!aoeDmgInput}
                    className="px-1.5 py-0.5 rounded bg-[#5c3317] hover:bg-[#784321] text-[#f2d08b] font-bold text-[10px] disabled:opacity-40"
                    title="Aplicar mitad de daño (salvación superada) a todas"
                  >
                    ½
                  </button>
                </div>
              )}
            </div>
          )}

          {!activeMap ? (
            <div className="text-center max-w-sm px-6 space-y-2 text-[#c9a96e]">
              <i className="ph-bold ph-map-trifold text-4xl opacity-60"></i>
              <h4 className="font-cinzel font-bold text-base text-[#f2e0b6]">Sin mapas en tus Módulos</h4>
              <p className="text-xs opacity-80 leading-relaxed">
                Sube primero un mapa en la pestaña <strong>Módulos → Recursos</strong> (puedes configurarle cuadrícula de cuadrados o hexágonos) y luego ábrelo aquí para colocar las peanas del encuentro.
              </p>
            </div>
          ) : loadingImg ? (
            <div className="flex items-center gap-2 text-xs text-[#d4a84b]">
              <i className="ph-bold ph-circle-notch animate-spin text-base"></i>
              <span>Cargando mapa…</span>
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
                className="relative overflow-hidden shadow-2xl border border-[#8b6914]/40 bg-[#120c07]"
                style={{
                  width: `${fittedBox.width}px`,
                  height: `${fittedBox.height}px`,
                }}
              >
                {/* Cropped & rotated map image */}
                {imageSrc && (
                  <div style={metrics.stageStyle} className="pointer-events-none">
                    <img
                      ref={imgRef}
                      src={imageSrc}
                      alt={activeMap.title}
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

                {/* SVG Grid overlay */}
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

                {/* Terrain, Cover & Elevation cell layers (below tokens, toggleable) */}
                {showTerrainLayers && (
                  <TacticalCellLayersSvg
                    cellLayers={cellLayers}
                    grid={cfg.grid}
                    vw={refW}
                    vh={refH}
                    isPlayerView={false}
                    mode="terrain"
                  />
                )}

                {/* Token Auras / Emanations (D&D 2024) */}
                <TokenAurasOverlaySvg
                  items={placedCreatures.map(c => {
                    const entry = placements[c.id];
                    const isDr = draggingToken?.creatureId === c.id && draggingToken?.moved;
                    return {
                      id: c.id,
                      x: isDr ? draggingToken.rawX : entry?.x,
                      y: isDr ? draggingToken.rawY : entry?.y,
                      size: entry?.size || 1,
                      aura: entry?.aura || null,
                    };
                  })}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* Persistent Pinned Spell Areas */}
                <PinnedAreasOverlaySvg
                  areas={pinnedAreas}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* Shared Animated Ping Beacon */}
                <MapPingOverlaySvg ping={activePing} vw={refW} vh={refH} />

                {/* Fog of War cell layer (translucent for DM) */}
                <TacticalCellLayersSvg
                  cellLayers={cellLayers}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                  isPlayerView={false}
                  mode="fog"
                />

                {/* Live Rectangle Brush Preview */}
                {brushRect && (
                  <svg
                    viewBox={`0 0 ${refW} ${refH}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none z-[38]"
                  >
                    <rect
                      x={Math.min(brushRect.p1.x, brushRect.p2.x) * refW}
                      y={Math.min(brushRect.p1.y, brushRect.p2.y) * refH}
                      width={Math.abs(brushRect.p2.x - brushRect.p1.x) * refW}
                      height={Math.abs(brushRect.p2.y - brushRect.p1.y) * refH}
                      fill={brushRect.paintMode === 'remove' ? 'rgba(74, 222, 128, 0.18)' : 'rgba(192, 132, 252, 0.22)'}
                      stroke={brushRect.paintMode === 'remove' ? '#4ade80' : '#c084fc'}
                      strokeWidth="2.5"
                      strokeDasharray="8 4"
                    />
                  </svg>
                )}

                {/* Spell Area / Ruler Measurement Template */}
                <SpellAreaOverlaySvg
                  template={ruler}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* Live Movement Overlay SVG */}
                {draggingToken && dragMeasure ? (
                  <svg
                    viewBox={`0 0 ${refW} ${refH}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none z-[25]"
                  >
                    {(() => {
                      const pts = [
                        { x: draggingToken.startX * refW, y: draggingToken.startY * refH },
                        ...(draggingToken.waypoints || []).map(w => ({ x: w.x * refW, y: w.y * refH })),
                        { x: draggingToken.curX * refW, y: draggingToken.curY * refH },
                      ];
                      const polyStr = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                      const lastSegA = pts[pts.length - 2];
                      const lastSegB = pts[pts.length - 1];
                      const mx = (lastSegA.x + lastSegB.x) / 2;
                      const my = (lastSegA.y + lastSegB.y) / 2;
                      const boxW = Math.max(118, dragMeasure.label.length * 7.2 + 18);
                      return (
                        <g>
                          <polyline
                            points={polyStr}
                            fill="none"
                            stroke={dragMeasure.difficultCells > 0 ? '#f59e0b' : '#facc15'}
                            strokeWidth="3"
                            strokeDasharray="8 5"
                            strokeLinejoin="round"
                          />
                          {pts.slice(0, -1).map((pt, i) => (
                            <circle key={i} cx={pt.x} cy={pt.y} r={i === 0 ? 5 : 4} fill={i === 0 ? '#facc15' : '#38bdf8'} opacity="0.9" />
                          ))}
                          <rect
                            x={mx - boxW / 2}
                            y={my - 26}
                            width={boxW}
                            height="22"
                            rx="6"
                            fill="rgba(26,14,5,0.92)"
                            stroke={dragMeasure.difficultCells > 0 ? '#f59e0b' : '#facc15'}
                            strokeWidth="1.2"
                          />
                          <text
                            x={mx}
                            y={my - 11}
                            textAnchor="middle"
                            fill="#fef08a"
                            fontSize="11.5"
                            fontWeight="800"
                          >
                            {dragMeasure.label}
                          </text>
                        </g>
                      );
                    })()}
                  </svg>
                ) : null}

                {/* Snap destination ghost ring while dragging a token */}
                {draggingToken && draggingToken.moved && snapEnabled && cfg.grid.type !== 'none' && (() => {
                  const ghostDiameter = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, draggingToken.size || 1));
                  return (
                    <div
                      className="pointer-events-none rounded-full"
                      style={{
                        position: 'absolute',
                        left: `${draggingToken.curX * 100}%`,
                        top: `${draggingToken.curY * 100}%`,
                        width: `${ghostDiameter}px`,
                        height: `${ghostDiameter}px`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: 18,
                        border: '2px dashed rgba(250, 204, 21, 0.85)',
                        backgroundColor: 'rgba(250, 204, 21, 0.14)',
                        boxShadow: '0 0 12px rgba(250, 204, 21, 0.3)',
                        transition: 'left 110ms cubic-bezier(0.22, 1, 0.36, 1), top 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  );
                })()}

                {/* Placed Creature Tokens Layer */}
                {placedCreatures.map(c => {
                  const entry = placements[c.id];
                  if (!entry) return null;
                  const isDragging = draggingToken?.creatureId === c.id && draggingToken?.moved;
                  const posX = isDragging ? draggingToken.rawX : entry.x;
                  const posY = isDragging ? draggingToken.rawY : entry.y;
                  const sizeSquares = entry.size || 1;
                  const diameter = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, sizeSquares));
                  const isActiveTurn = c.id === activeCreatureId || (Boolean(activeGroupId) && c.groupId === activeGroupId);
                  const isSelected = c.id === selectedCreatureId;
                  const isDead = (c.currentHp ?? 1) <= 0;
                  const hpPct = Math.max(0, Math.min(100, ((c.currentHp || 0) / Math.max(c.maxHp || 1, 1)) * 100));
                  const style = TYPE_RING[c.type] || TYPE_RING.neutral;

                  return (
                    <div
                      key={c.id}
                      onPointerDown={e => handleTokenPointerDown(e, c.id)}
                      onContextMenu={e => handleViewportContextMenu(e, c.id)}
                      onDoubleClick={e => { e.stopPropagation(); openCombatDrawer(c.id, 'combate'); }}
                      style={{
                        position: 'absolute',
                        left: `${posX * 100}%`,
                        top: `${posY * 100}%`,
                        width: `${diameter}px`,
                        height: `${diameter}px`,
                        transform: `translate(-50%, -50%) scale(${isDragging ? 1.09 : 1})`,
                        zIndex: isDragging ? 40 : isActiveTurn ? 30 : isSelected ? 25 : 15,
                        opacity: entry.hidden ? 0.48 : 1,
                        transition: isDragging
                          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), filter 140ms ease'
                          : 'left 210ms cubic-bezier(0.22, 1, 0.36, 1), top 210ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms ease, height 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease',
                        filter: isDragging ? 'drop-shadow(0 12px 14px rgba(0,0,0,0.65))' : undefined,
                        willChange: isDragging ? 'left, top, transform' : undefined,
                      }}
                      title={`${c.name} · PG ${c.currentHp ?? 0}/${c.maxHp ?? 0}${entry.hidden ? ' (Oculto)' : ''}`}
                      className="group cursor-grab active:cursor-grabbing"
                    >
                      {/* Active turn pulsing halo */}
                      {isActiveTurn && (
                        <div
                          className="absolute -inset-1.5 rounded-full animate-pulse pointer-events-none"
                          style={{
                            boxShadow: '0 0 0 3px #facc15, 0 0 18px 4px rgba(250,204,21,0.75)',
                          }}
                        />
                      )}

                      {/* Circular token body */}
                      <div
                        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center relative shadow-lg"
                        style={{
                          border: `${isSelected ? 3 : 2.5}px ${entry.hidden ? 'dashed' : 'solid'} ${isSelected ? '#facc15' : style.border}`,
                          backgroundColor: style.bg,
                          filter: isDead ? 'grayscale(0.95) brightness(0.65)' : undefined,
                        }}
                      >
                        {c.token ? (
                          <img
                            src={c.token}
                            alt={c.name}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <span
                            className="font-cinzel font-black leading-none select-none"
                            style={{
                              color: style.text,
                              fontSize: `${Math.max(9, Math.round(diameter * 0.36))}px`,
                            }}
                          >
                            {getInitials(c.name)}
                          </span>
                        )}

                        {isDead && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <i
                              className="ph-fill ph-skull text-white/90"
                              style={{ fontSize: `${Math.max(12, Math.round(diameter * 0.48))}px` }}
                            ></i>
                          </div>
                        )}
                      </div>

                      {/* Condition / Concentration micro-badges around token */}
                      {(c.conditions || []).length > 0 && (
                        <div className="absolute -top-1.5 -left-1.5 flex items-center gap-0.5 pointer-events-none">
                          {(c.conditions || []).slice(0, 3).map(cond => {
                            const iconCls = CONDITION_ICONS[cond] || 'ph-warning-circle';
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
                                <i className={`ph-bold ${iconCls} text-[9px]`}></i>
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Hidden eye-slash badge */}
                      {entry.hidden && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1a120b] border border-[#d4a84b] flex items-center justify-center text-[#f2d08b] shadow">
                          <i className="ph-bold ph-eye-slash text-[9px]"></i>
                        </span>
                      )}

                      {/* Compact HP bar below token */}
                      <div className="absolute left-1/2 -translate-x-1/2 -bottom-1.5 w-[88%] h-1.5 rounded-full bg-black/80 border border-black/90 overflow-hidden pointer-events-none">
                        <div
                          className={`h-full transition-all ${
                            hpPct > 60 ? 'bg-emerald-400' : hpPct > 30 ? 'bg-amber-400' : 'bg-red-500'
                          }`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>

                      {/* Name pill */}
                      {showLabels && (
                        <div
                          className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 px-1.5 py-px rounded bg-black/80 text-[#f2e0b6] font-bold whitespace-nowrap pointer-events-none border border-[#8b6914]/40"
                          style={{ fontSize: '9.5px', lineHeight: 1.25 }}
                        >
                          {c.name}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom TTRPG Right-Click Context Menu (DM) */}
          {contextMenu && (() => {
            const targetC = contextMenu.creatureId ? creatureMap.get(contextMenu.creatureId) : null;
            const targetPos = contextMenu.creatureId ? placements[contextMenu.creatureId] : null;
            const cellData = contextMenu.cellK ? (cellLayers[contextMenu.cellK] || {}) : {};
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                onContextMenu={e => e.preventDefault()}
                style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
                className="absolute z-50 w-56 rounded-xl bg-[#1c120a]/98 border border-[#d4a84b]/65 shadow-2xl p-1.5 text-xs text-[#f2e0b6] backdrop-blur-md space-y-0.5"
              >
                {targetC && targetPos ? (
                  <>
                    <div className="px-2 py-1 border-b border-[#8b6914]/35 flex items-center justify-between gap-2">
                      <span className="font-cinzel font-bold text-[#f2d08b] truncate">{targetC.name}</span>
                      <span className="text-[10px] font-mono text-[#c9a96e] flex-shrink-0">
                        {targetC.currentHp ?? 0}/{targetC.maxHp ?? 0} PG
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { openCombatDrawer(targetC.id, 'combate'); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-sword text-sm text-[#d4a84b]"></i>
                      <span>Abrir ficha de Combate</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSelectedCreatureId(targetC.id); setAuraEditorOpen(true); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-circle-dashed text-sm text-[#facc15]"></i>
                      <span>{targetPos.aura?.radiusFt ? `Editar Aura (${targetPos.aura.radiusFt} ft)` : 'Añadir Aura / Emanación'}</span>
                    </button>
                    <div className="px-2 py-1 flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-[#a08060]">Tamaño</span>
                      <div className="inline-flex items-center rounded-md overflow-hidden border border-[#8b6914]/45 bg-[#2c1a0e]">
                        {TOKEN_SIZES.map(sz => (
                          <button
                            key={sz.squares}
                            type="button"
                            onClick={() => { setTokenSize(targetC.id, sz.squares); setContextMenu(null); }}
                            className={`px-1.5 py-0.5 text-[10px] font-bold ${
                              (targetPos.size || 1) === sz.squares ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:bg-[#3d2512]'
                            }`}
                          >
                            {sz.short}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { toggleTokenHidden(targetC.id); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className={`ph-bold ${targetPos.hidden ? 'ph-eye text-[#4ade80]' : 'ph-eye-slash text-[#c9a96e]'} text-sm`}></i>
                      <span>{targetPos.hidden ? 'Revelar a jugadores' : 'Ocultar a jugadores'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { handleCenterOnToken(targetC.id); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-crosshair text-sm text-[#38bdf8]"></i>
                      <span>Centrar cámara aquí</span>
                    </button>
                    <div className="my-0.5 border-t border-[#8b6914]/30" />
                    <button
                      type="button"
                      onClick={() => { removeFromBoard(targetC.id); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold text-left"
                    >
                      <i className="ph-bold ph-trash text-sm"></i>
                      <span>Quitar peana del mapa</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="px-2 py-1 border-b border-[#8b6914]/35 flex items-center justify-between text-[10.5px]">
                      <span className="font-cinzel font-bold text-[#f2d08b]">
                        {contextMenu.coord ? `Casilla ${contextMenu.coord}` : 'Acciones del Mapa'}
                      </span>
                      <span className="text-[9.5px] text-[#a08060]">DM</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const ping = { id: `ping_${Date.now()}`, x: contextMenu.normX, y: contextMenu.normY, color: '#facc15', name: 'DM', ts: Date.now() };
                        lastRemotePingIdRef.current = ping.id;
                        showPingLocal(ping);
                        if (isThisMapLive && onSendBoardPing) onSendBoardPing(ping);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-broadcast text-sm text-[#facc15]"></i>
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
                    {contextMenu.cellK && (
                      <>
                        <div className="my-0.5 border-t border-[#8b6914]/30" />
                        <button
                          type="button"
                          onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'fog', true); setContextMenu(null); }}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-cloud-fog text-sm text-[#c084fc]"></i>
                            <span>{cellData.fog ? 'Revelar Niebla' : 'Cubrir con Niebla'}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'difficult', true); setContextMenu(null); }}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-mountains text-sm text-[#f59e0b]"></i>
                            <span>{cellData.difficult ? 'Quitar terreno difícil' : 'Terreno difícil (×2)'}</span>
                          </span>
                        </button>
                        <div className="grid grid-cols-2 gap-1 px-1.5 py-0.5">
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'cover', 'half'); setContextMenu(null); }}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold ${
                              cellData.cover === 'half' ? 'bg-[#0284c7] border-[#38bdf8] text-white' : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#bae6fd] hover:bg-[#3d2512]'
                            }`}
                          >
                            Cob. ½ (+2)
                          </button>
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'cover', 'three-quarters'); setContextMenu(null); }}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold ${
                              cellData.cover === 'three-quarters' ? 'bg-[#2563eb] border-[#60a5fa] text-white' : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#dbeafe] hover:bg-[#3d2512]'
                            }`}
                          >
                            Cob. ¾ (+5)
                          </button>
                        </div>
                        {(cellData.fog || cellData.difficult || cellData.cover || cellData.elevation) && (
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'clear'); setContextMenu(null); }}
                            className="w-full flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold text-[11px] text-left"
                          >
                            <i className="ph-bold ph-eraser text-xs"></i>
                            <span>Limpiar esta casilla</span>
                          </button>
                        )}
                      </>
                    )}
                    <div className="my-0.5 border-t border-[#8b6914]/30" />
                    <button
                      type="button"
                      onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setContextMenu(null); }}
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

          {/* Selected Token Floating Inspector Bar */}
          {selectedCreature && selectedPlacement && (() => {
            const curCell = cfg.grid.type !== 'none'
              ? (() => {
                  const occKeys = getOccupiedCellKeys(
                    selectedPlacement.x,
                    selectedPlacement.y,
                    selectedPlacement.size || 1,
                    cfg.grid,
                    refW,
                    refH
                  );
                  const merged = { difficult: false, cover: null, elevation: 0 };
                  for (const k of occKeys) {
                    const cell = cellLayers[k];
                    if (!cell) continue;
                    if (cell.difficult) merged.difficult = true;
                    if (cell.cover === 'three-quarters') merged.cover = 'three-quarters';
                    else if (cell.cover === 'half' && merged.cover !== 'three-quarters') merged.cover = 'half';
                    if (typeof cell.elevation === 'number' && Math.abs(cell.elevation) > Math.abs(merged.elevation)) {
                      merged.elevation = cell.elevation;
                    }
                  }
                  return (merged.difficult || merged.cover || merged.elevation) ? merged : null;
                })()
              : null;
            return (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 flex-wrap px-3 py-2 rounded-xl bg-[#1c120a]/95 border border-[#d4a84b]/60 shadow-2xl text-xs max-w-[94%]"
            >
              <span className="font-cinzel font-bold text-[#f2e0b6]">{selectedCreature.name}</span>
              <span className="text-[11px] font-mono text-[#c9a96e]">
                PG {selectedCreature.currentHp ?? 0}/{selectedCreature.maxHp ?? 0} · CA {selectedCreature.ac || '—'}
              </span>
              {curCell?.difficult && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200 border border-amber-500/50">
                  Terreno difícil ×2
                </span>
              )}
              {curCell?.cover === 'half' && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-sky-900/60 text-sky-200 border border-sky-400/50">
                  ½ Cobertura (+2 CA/DES)
                </span>
              )}
              {curCell?.cover === 'three-quarters' && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-blue-900/70 text-blue-100 border border-blue-400/60">
                  ¾ Cobertura (+5 CA/DES)
                </span>
              )}
              {typeof curCell?.elevation === 'number' && curCell.elevation !== 0 && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-200 border border-emerald-400/50">
                  {curCell.elevation > 0 ? `Altura +${curCell.elevation}ft (Ventaja dist.)` : `Hondonada ${curCell.elevation}ft`}
                </span>
              )}

              {/* Size buttons 1×1..4×4 */}
              <div className="inline-flex items-center rounded-lg overflow-hidden border border-[#8b6914]/45 bg-[#2c1a0e]">
                {TOKEN_SIZES.map(sz => (
                  <button
                    key={sz.squares}
                    type="button"
                    onClick={() => setTokenSize(selectedCreature.id, sz.squares)}
                    title={sz.label}
                    className={`px-2 py-0.5 text-[10px] font-bold transition-colors ${
                      (selectedPlacement.size || 1) === sz.squares
                        ? 'bg-[#d4a84b] text-[#1a0e05]'
                        : 'text-[#c9a96e] hover:bg-[#3d2512]'
                    }`}
                  >
                    {sz.short}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => openCombatDrawer(selectedCreature.id, 'combate')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[10.5px] font-bold transition-colors"
                title="Abrir panel de Combate y acciones"
              >
                <i className="ph-bold ph-sword text-xs"></i>
                Combate
              </button>

              {/* Token Aura / Emanation quick editor */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAuraEditorOpen(v => !v)}
                  title="Configurar Aura / Emanación (Paladín, Espíritus Guardianes, Antorcha…)"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition-colors ${
                    selectedPlacement.aura?.radiusFt
                      ? 'bg-[#3d2512] border-[#facc15]/70 text-[#fef08a]'
                      : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/50 text-[#c9a96e]'
                  }`}
                >
                  <i className="ph-bold ph-circle-dashed text-xs"></i>
                  <span>{selectedPlacement.aura?.radiusFt ? `Aura ${selectedPlacement.aura.radiusFt}ft` : 'Aura'}</span>
                </button>
                {auraEditorOpen && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 rounded-xl bg-[#1c120a] border border-[#d4a84b]/65 shadow-2xl p-2.5 z-50 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-cinzel font-bold text-[#f2d08b] text-[11px]">Aura / Emanación</span>
                      {selectedPlacement.aura?.radiusFt && (
                        <button
                          type="button"
                          onClick={() => { setTokenAura(selectedCreature.id, null); setAuraEditorOpen(false); }}
                          className="text-[10px] text-[#fca5a5] hover:underline font-bold"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {AURA_RADII.map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTokenAura(selectedCreature.id, {
                            radiusFt: r,
                            color: selectedPlacement.aura?.color || '#facc15',
                            label: selectedPlacement.aura?.label || '',
                          })}
                          className={`px-2 py-0.5 rounded-md border font-mono font-bold text-[10px] ${
                            selectedPlacement.aura?.radiusFt === r
                              ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                              : 'bg-[#2c1a0e] border-[#8b6914]/45 text-[#f2e0b6] hover:bg-[#3d2512]'
                          }`}
                        >
                          {r} ft
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {AURA_COLORS.map(col => (
                        <button
                          key={col.id}
                          type="button"
                          title={col.label}
                          onClick={() => setTokenAura(selectedCreature.id, {
                            radiusFt: selectedPlacement.aura?.radiusFt || 10,
                            color: col.id,
                            label: selectedPlacement.aura?.label || '',
                          })}
                          className={`w-5 h-5 rounded-full border-2 transition-transform ${
                            (selectedPlacement.aura?.color || '#facc15') === col.id ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: col.id }}
                        />
                      ))}
                    </div>
                    <input
                      type="text"
                      value={selectedPlacement.aura?.label || ''}
                      onChange={e => setTokenAura(selectedCreature.id, {
                        radiusFt: selectedPlacement.aura?.radiusFt || 10,
                        color: selectedPlacement.aura?.color || '#facc15',
                        label: e.target.value,
                      })}
                      placeholder="Etiqueta (ej. Aura +3, Antorcha)"
                      className="w-full bg-[#2c1a0e] border border-[#8b6914]/50 rounded-lg px-2 py-1 text-[10.5px] text-[#f2e0b6] placeholder:text-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                    />
                  </div>
                )}
              </div>

              {/* Assign NPC / Summon / Group control to a Player */}
              {selectedCreature.type !== 'player' && playerCreatures.length > 0 && combatActions?.onUpdate && (
                <div className="inline-flex items-center gap-1">
                  <select
                    value={selectedCreature.controlledBy || ''}
                    onChange={e => handleAssignControl(selectedCreature.id, e.target.value, false)}
                    title="Asignar el movimiento de esta peana a un Jugador"
                    className="bg-[#2c1a0e] border border-[#38bdf8]/50 rounded-lg px-2 py-0.5 text-[10.5px] font-bold text-[#e0f2fe] focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#2c1a0e] text-[#f2e0b6]">Control: DM</option>
                    {playerCreatures.map(p => (
                      <option key={p.id} value={p.id} className="bg-[#2c1a0e] text-[#e0f2fe]">
                        Control: {p.name}
                      </option>
                    ))}
                  </select>
                  {selectedCreature.groupId && selectedCreature.controlledBy && (
                    <button
                      type="button"
                      onClick={() => handleAssignControl(selectedCreature.id, selectedCreature.controlledBy, true)}
                      title="Asignar todo el grupo al mismo jugador"
                      className="px-1.5 py-0.5 rounded-lg bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] border border-[#38bdf8]/50 text-[10px] font-bold transition-colors"
                    >
                      + Grupo
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => toggleTokenHidden(selectedCreature.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition-colors ${
                  selectedPlacement.hidden
                    ? 'bg-[#4a1c6b] border-[#c084fc]/50 text-[#f3e8ff]'
                    : 'bg-[#2c1a0e] border-[#8b6914]/45 text-[#c9a96e] hover:bg-[#3d2512]'
                }`}
              >
                <i className={`ph-bold ${selectedPlacement.hidden ? 'ph-eye-slash' : 'ph-eye'} text-xs`}></i>
                {selectedPlacement.hidden ? 'Oculto' : 'Visible'}
              </button>

              <button
                type="button"
                onClick={() => removeFromBoard(selectedCreature.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#7a1c1c]/80 hover:bg-[#991b1b] text-white text-[10.5px] font-bold transition-colors"
                title="Quitar peana del mapa"
              >
                <i className="ph-bold ph-trash text-xs"></i>
                Quitar
              </button>
            </div>
            );
          })()}
        </div>

        {/* ── Right Sidebar: AboveVTT 3-Tab Panel (Game Log / Tokens / Escenas) ── */}
        {sidebarOpen && (
          <aside className="w-80 flex-shrink-0 bg-[#181009] border-l border-[#8b6914]/40 flex flex-col overflow-hidden">
            {/* Session preloader selector */}
            {moduleSessions.length > 0 && (
              <div className="px-2.5 py-2 border-b border-[#8b6914]/30 bg-[#160f09] flex items-center gap-2 flex-shrink-0">
                <i className="ph-bold ph-calendar-check text-[#d4a84b] text-xs flex-shrink-0" title="Filtrar escenas y recursos por sesión"></i>
                <select
                  value={selectedSessionId}
                  onChange={e => handleSessionFilterChange(e.target.value)}
                  className="flex-1 min-w-0 bg-[#22160c] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] cursor-pointer"
                >
                  <option value="all">Todo el módulo</option>
                  {moduleSessions.map(s => (
                    <option key={s.id} value={s.id}>
                      Sesión #{s.sessionNumber}: {s.title || `Sesión ${s.sessionNumber}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Top 3-tab icon switcher */}
            <div className="grid grid-cols-3 border-b border-[#8b6914]/35 bg-[#120b06] flex-shrink-0">
              {[
                { id: 'log',    label: 'Log',     icon: 'ph-chat-circle-text', badge: rollLog.length || null },
                { id: 'tokens', label: 'Tokens',  icon: 'ph-user-circle',      badge: placedCreatures.length || null },
                { id: 'scenes', label: 'Escenas', icon: 'ph-images',           badge: visibleMaps.length || null },
              ].map(t => {
                const isActive = rightTab === t.id || (t.id === 'tokens' && rightTab === 'groups');
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    className={`py-2 px-2 flex items-center justify-center gap-1.5 text-[11px] font-bold border-b-2 transition-colors ${
                      isActive
                        ? 'border-[#b91c1c] bg-[#22160c] text-[#f2e0b6]'
                        : 'border-transparent text-[#a08060] hover:text-[#f2e0b6] hover:bg-[#1c120a]'
                    }`}
                  >
                    <i className={`ph-bold ${t.icon} text-sm`}></i>
                    <span>{t.label}</span>
                    {t.badge != null && (
                      <span className="text-[9px] px-1.5 rounded-full bg-[#8b6914]/25 text-[#d4a84b]">
                        {t.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Game Log & Chat */}
            {rightTab === 'log' && (
              <VttGameLogTab
                entries={rollLog}
                senderName="DM"
                isPlayer={false}
                onSendEntry={onSendLogEntry}
                onClear={onClearRolls}
              />
            )}

            {/* Tab 2: Tokens organized by folders */}
            {rightTab === 'tokens' && (
              <VttTokensTab
                creatures={creatures}
                placements={placements}
                activeCreatureId={activeCreatureId}
                selectedCreatureId={selectedCreatureId}
                activeTool={tool}
                activeSessionResourceIds={activeSessionResourceIds}
                onPlaceCreature={(id) => placeCreature(id)}
                onPlaceMany={(ids) => placeCreatureGroup(ids)}
                onSelectPlaced={(id) => openCombatDrawer(id)}
                onToggleHide={(id) => toggleTokenHidden(id)}
                onRemovePlacement={(id) => removeFromBoard(id)}
                onSpawnModuleNpc={onAddCreature ? handleSpawnModuleNpc : null}
                onDeployModuleEncounter={onAddCreature ? handleDeployModuleEncounter : null}
                onOpenDescription={(desc) => setVttPreviewResourceId(desc.id)}
                onSelectAreaTool={(nextTool) => setTool(nextTool)}
                onSwitchToLegacyView={() => setRightTab('groups')}
              />
            )}

            {/* Tab 3: Scenes (DM vs Players visibility) */}
            {rightTab === 'scenes' && (
              <VttScenesTab
                allMaps={visibleMaps}
                selectedMapId={activeMap?.id || null}
                liveMapId={tacticalBoard?.active ? tacticalBoard?.mapId : null}
                sessionActive={sessionActive}
                publishing={publishing}
                onSelectDmMap={(id) => setSelectedMapId(id)}
                onTogglePlayersMap={handleTogglePlayersMap}
              />
            )}

            {/* Legacy encounter groups & linking view */}
            {rightTab === 'groups' && (
              <>
            <div className="p-3 border-b border-[#8b6914]/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-cinzel font-bold text-xs text-[#f2e0b6] flex items-center gap-2">
                    <span>Peanas del Encuentro</span>
                    <button
                      type="button"
                      onClick={() => setRightTab('tokens')}
                      className="text-[9.5px] font-sans font-bold text-[#d4a84b] hover:underline"
                    >
                      Volver a carpetas
                    </button>
                  </div>
                  <div className="text-[10px] text-[#a08060]">
                    {placedCreatures.length} en el mapa · {unplacedCreatures.length} sin colocar
                    {combatActions?.onLinkGroup && creatures.length >= 2 && (
                      <span className="block text-[9px] opacity-80">Ctrl / Shift + clic para vincular</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {combatActions?.onLinkGroup && creatures.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkMode(v => !v);
                        setLinkSelectedIds([]);
                        setLinkGroupName('');
                      }}
                      title="Vincular varias criaturas en un grupo de iniciativa"
                      className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                        linkMode
                          ? 'bg-[#1a3a6b] border-[#38bdf8]/60 text-[#e0f2fe]'
                          : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2d08b]'
                      }`}
                    >
                      <i className="ph-bold ph-link text-xs"></i>
                    </button>
                  )}
                  {activeMap && unplacedCreatures.length > 0 && (
                    <button
                      type="button"
                      onClick={placeAllEncounter}
                      className="px-2 py-1 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[10px] font-bold transition-colors whitespace-nowrap"
                      title="Colocar todas las criaturas del encuentro en el mapa"
                    >
                      + Todos
                    </button>
                  )}
                </div>
              </div>

              {(linkMode || linkSelectedIds.length > 0) && (
                <div className="rounded-lg bg-[#22160c] border border-[#38bdf8]/40 p-2 space-y-1.5">
                  <div className="text-[10px] font-bold text-[#e0f2fe]">
                    {linkSelectedIds.length >= 2
                      ? `${linkSelectedIds.length} criaturas seleccionadas para vincular`
                      : `Ctrl / Shift + clic o marca 2+ criaturas (${linkSelectedIds.length} sel.)`}
                  </div>
                  <input
                    type="text"
                    value={linkGroupName}
                    onChange={e => setLinkGroupName(e.target.value)}
                    placeholder="Nombre del grupo (opcional)..."
                    className="w-full bg-[#120c07] border border-[#8b6914]/45 rounded px-2 py-1 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#38bdf8]"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setLinkMode(false); setLinkSelectedIds([]); setLinkGroupName(''); }}
                      className="px-2 py-0.5 rounded text-[10px] font-bold text-[#a08060] hover:text-[#f2e0b6]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={linkSelectedIds.length < 2}
                      onClick={handleCommitLinkGroup}
                      className="px-2.5 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] text-[10px] font-bold disabled:opacity-35 transition-colors"
                    >
                      Vincular ({linkSelectedIds.length})
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-3">
              {/* Placed tokens */}
              {placedCreatures.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[9.5px] uppercase font-bold text-[#d4a84b] tracking-wider px-0.5">
                    <span>En el mapa ({placedCreatures.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('¿Quitar todas las peanas del mapa?')) {
                          updatePlacements({});
                        }
                      }}
                      className="text-[9.5px] text-[#ef4444] hover:underline font-bold"
                    >
                      Vaciar mapa
                    </button>
                  </div>
                  {(() => {
                    const renderPlacedRow = (c, inGroup = false) => {
                      const entry = placements[c.id];
                      const style = TYPE_RING[c.type] || TYPE_RING.neutral;
                      const isActive = c.id === activeCreatureId;
                      const isSelected = c.id === selectedCreatureId;
                      const isDead = (c.currentHp ?? 1) <= 0;
                      const controller = c.controlledBy ? creatureMap.get(c.controlledBy) : null;
                      const isLinkChecked = linkSelectedIds.includes(c.id);
                      return (
                        <div
                          key={c.id}
                          onClick={e => handleSidebarCreatureClick(e, c.id, true)}
                          title="Clic: Combate · Ctrl/Shift + clic: seleccionar para vincular en grupo"
                          className={`rounded-lg ${inGroup ? 'p-1.5' : 'p-2'} border transition-colors cursor-pointer ${
                            isLinkChecked
                              ? 'bg-[#1a3a6b]/40 border-[#38bdf8]/80'
                              : isSelected
                                ? 'bg-[#3d2512] border-[#facc15]/70'
                                : isActive
                                  ? 'bg-[#2c1d0f] border-[#d4a84b]/70'
                                  : inGroup
                                    ? 'bg-[#1a1109]/85 border-[#8b6914]/25 hover:border-[#8b6914]/55'
                                    : 'bg-[#22160c] border-[#8b6914]/30 hover:border-[#8b6914]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {(linkMode || linkSelectedIds.length > 0) && (
                              <input
                                type="checkbox"
                                checked={isLinkChecked}
                                onChange={() => toggleLinkSelect(c.id)}
                                onClick={e => e.stopPropagation()}
                                className="accent-[#38bdf8] flex-shrink-0"
                              />
                            )}
                            <div
                              className={`${inGroup ? 'w-6 h-6' : 'w-7 h-7'} rounded-full overflow-hidden flex items-center justify-center flex-shrink-0`}
                              style={{
                                border: `2px solid ${style.border}`,
                                backgroundColor: style.bg,
                                filter: isDead ? 'grayscale(0.95)' : undefined,
                              }}
                            >
                              {c.token ? (
                                <img src={c.token} alt={c.name} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-[9.5px] font-cinzel font-black" style={{ color: style.text }}>
                                  {getInitials(c.name)}
                                </span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1">
                                <span className={`text-xs font-bold truncate ${isDead ? 'line-through opacity-60' : 'text-[#f2e0b6]'}`}>
                                  {c.name}
                                </span>
                                {isActive && !inGroup && (
                                  <span className="text-[8.5px] font-black px-1 rounded bg-[#facc15] text-[#1a0e05]">
                                    TURNO
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#a08060] font-mono flex items-center gap-1 flex-wrap">
                                <span>PG {c.currentHp ?? 0}/{c.maxHp ?? 0} · {TOKEN_SIZES.find(s => s.squares === (entry?.size || 1))?.short}</span>
                                {controller && (
                                  <span className="text-[9px] font-sans font-bold px-1 rounded bg-[#1a3a6b]/70 text-[#e0f2fe]">
                                    → {controller.name}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); toggleTokenHidden(c.id); }}
                              title={entry?.hidden ? 'Revelar en el mapa' : 'Ocultar en el mapa (emboscada)'}
                              className={`p-1 rounded transition-colors ${
                                entry?.hidden ? 'text-[#c084fc] bg-[#4a1c6b]/40' : 'text-[#a08060] hover:text-[#f2e0b6]'
                              }`}
                            >
                              <i className={`ph-bold ${entry?.hidden ? 'ph-eye-slash' : 'ph-eye'} text-xs`}></i>
                            </button>
                            {inGroup && combatActions?.onUnlinkFromGroup && (
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); combatActions.onUnlinkFromGroup(c.id); }}
                                title="Separar esta criatura del grupo"
                                className="p-1 rounded text-[#a08060] hover:text-[#f2d08b]"
                              >
                                <i className="ph-bold ph-link-break text-xs"></i>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); removeFromBoard(c.id); }}
                              title="Quitar del mapa"
                              className="p-1 rounded text-[#a08060] hover:text-[#ef4444]"
                            >
                              <i className="ph-bold ph-x text-xs"></i>
                            </button>
                          </div>
                        </div>
                      );
                    };

                    return groupCreaturesForSidebar(placedCreatures).map(item => {
                      if (item.kind === 'single') return renderPlacedRow(item.creature, false);
                      const isGroupTurn = Boolean(activeCreature?.groupId && activeCreature.groupId === item.groupId);
                      const isCollapsed = Boolean(collapsedGroups[item.groupId]);
                      const leadStyle = TYPE_RING[item.leadType] || TYPE_RING.neutral;
                      return (
                        <div
                          key={`grp_${item.groupId}`}
                          className={`rounded-xl border overflow-hidden transition-colors ${
                            isGroupTurn
                              ? 'bg-[#2c1d0f] border-[#facc15]/70 shadow-md'
                              : 'bg-[#22160c]/90 border-[#8b6914]/45'
                          }`}
                        >
                          {/* Group header */}
                          <div
                            onClick={() => setCollapsedGroups(prev => ({ ...prev, [item.groupId]: !prev[item.groupId] }))}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-[#3d2512]/50 transition-colors"
                            style={{ borderLeft: `3px solid ${leadStyle.border}` }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <i className={`ph-bold ph-caret-down text-[10px] text-[#d4a84b] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}></i>
                              <i className="ph-bold ph-users-three text-xs text-[#d4a84b] flex-shrink-0"></i>
                              <span className="text-xs font-cinzel font-bold text-[#f2e0b6] truncate">
                                {item.groupName}
                              </span>
                              <span className="text-[9.5px] font-mono font-bold px-1 rounded bg-[#8b6914]/25 text-[#f2d08b]">
                                ×{item.members.length}
                              </span>
                              {isGroupTurn && (
                                <span className="text-[8.5px] font-black px-1 rounded bg-[#facc15] text-[#1a0e05]">
                                  TURNO
                                </span>
                              )}
                            </div>
                            {combatActions?.onUnlinkGroup && (
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); combatActions.onUnlinkGroup(item.groupId); }}
                                title="Desvincular todo el grupo"
                                className="p-0.5 rounded text-[#a08060] hover:text-[#ef4444] transition-colors flex-shrink-0"
                              >
                                <i className="ph-bold ph-link-break text-xs"></i>
                              </button>
                            )}
                          </div>

                          {/* Indented subgroup members */}
                          {!isCollapsed && (
                            <div className="pl-3 pr-1.5 pb-1.5 pt-0.5 space-y-1 border-t border-[#8b6914]/20">
                              <div className="pl-2 border-l-2 border-[#8b6914]/35 space-y-1">
                                {item.members.map(m => renderPlacedRow(m, true))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* Unplaced creatures */}
              <div className="space-y-1.5">
                <div className="text-[9.5px] uppercase font-bold text-[#a08060] tracking-wider px-0.5">
                  Sin colocar ({unplacedCreatures.length})
                </div>
                {unplacedCreatures.length === 0 ? (
                  <p className="text-[11px] text-[#8a6d50] italic px-1">
                    Todas las criaturas del encuentro están en el mapa.
                  </p>
                ) : (
                  (() => {
                    const renderUnplacedRow = (c, inGroup = false) => {
                      const style = TYPE_RING[c.type] || TYPE_RING.neutral;
                      const isLinkChecked = linkSelectedIds.includes(c.id);
                      return (
                        <div
                          key={c.id}
                          onClick={e => handleSidebarCreatureClick(e, c.id, false)}
                          title="Ctrl/Shift + clic para seleccionar y vincular en grupo"
                          className={`flex items-center gap-2 rounded-lg p-1.5 border cursor-pointer transition-colors ${
                            isLinkChecked
                              ? 'bg-[#1a3a6b]/40 border-[#38bdf8]/80'
                              : inGroup
                                ? 'bg-[#160e08] border-[#8b6914]/20 hover:border-[#8b6914]/45'
                                : 'bg-[#1e140b] border-[#8b6914]/25 hover:border-[#8b6914]/50'
                          }`}
                        >
                          {(linkMode || linkSelectedIds.length > 0) && (
                            <input
                              type="checkbox"
                              checked={isLinkChecked}
                              onChange={() => toggleLinkSelect(c.id)}
                              onClick={e => e.stopPropagation()}
                              className="accent-[#38bdf8] flex-shrink-0"
                            />
                          )}
                          <div
                            className="w-6 h-6 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0"
                            style={{ border: `1.5px solid ${style.border}`, backgroundColor: style.bg }}
                          >
                            {c.token ? (
                              <img src={c.token} alt={c.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[9px] font-cinzel font-black" style={{ color: style.text }}>
                                {getInitials(c.name)}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-[#f2e0b6] truncate">{c.name}</div>
                            <div className="text-[9.5px] text-[#8a6d50]">{style.label} · PG {c.currentHp ?? 0}/{c.maxHp ?? 0}</div>
                          </div>
                          <button
                            type="button"
                            disabled={!activeMap}
                            onClick={e => { e.stopPropagation(); placeCreature(c.id); }}
                            className="px-2 py-1 rounded bg-[#2c1a0e] hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] border border-[#8b6914]/45 text-[10px] font-bold transition-colors disabled:opacity-30"
                          >
                            + Poner
                          </button>
                        </div>
                      );
                    };

                    return groupCreaturesForSidebar(unplacedCreatures).map(item => {
                      if (item.kind === 'single') return renderUnplacedRow(item.creature, false);
                      const isCollapsed = Boolean(collapsedGroups[`u_${item.groupId}`]);
                      const leadStyle = TYPE_RING[item.leadType] || TYPE_RING.neutral;
                      return (
                        <div
                          key={`ugrp_${item.groupId}`}
                          className="rounded-xl border border-[#8b6914]/40 bg-[#1e140b]/90 overflow-hidden"
                        >
                          <div
                            onClick={() => setCollapsedGroups(prev => ({ ...prev, [`u_${item.groupId}`]: !prev[`u_${item.groupId}`] }))}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-[#3d2512]/40 transition-colors"
                            style={{ borderLeft: `3px solid ${leadStyle.border}` }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <i className={`ph-bold ph-caret-down text-[10px] text-[#d4a84b] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}></i>
                              <i className="ph-bold ph-users-three text-xs text-[#d4a84b] flex-shrink-0"></i>
                              <span className="text-xs font-cinzel font-bold text-[#f2e0b6] truncate">{item.groupName}</span>
                              <span className="text-[9.5px] font-mono font-bold px-1 rounded bg-[#8b6914]/25 text-[#f2d08b]">×{item.members.length}</span>
                            </div>
                            <button
                              type="button"
                              disabled={!activeMap}
                              onClick={e => {
                                e.stopPropagation();
                                placeCreatureGroup(item.members.map(m => m.id));
                              }}
                              title="Colocar todo el grupo en el mapa"
                              className="px-1.5 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[9.5px] font-bold transition-colors disabled:opacity-30 flex-shrink-0"
                            >
                              + Grupo
                            </button>
                          </div>
                          {!isCollapsed && (
                            <div className="pl-3 pr-1.5 pb-1.5 pt-0.5 border-t border-[#8b6914]/20">
                              <div className="pl-2 border-l-2 border-[#8b6914]/35 space-y-1">
                                {item.members.map(m => renderUnplacedRow(m, true))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()
                )}
              </div>
            </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Quick Description / Resource viewer & live share modal inside VTT */}
      {vttPreviewResource && activeModuleSnap && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4 select-text"
          onClick={() => setVttPreviewResourceId(null)}
        >
          <div
            className="bg-[#faf4e8] text-[#2c1a0e] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto custom-scrollbar p-5 shadow-2xl flex flex-col gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
              <div>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded border bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35 inline-flex items-center gap-1">
                  <i className="ph-bold ph-scroll"></i>
                  Descripción
                </span>
                <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e] mt-1">
                  {vttPreviewResource.title || 'Sin título'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVttPreviewResourceId(null)}
                className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
              >
                <i className="ph-bold ph-x text-lg"></i>
              </button>
            </div>

            <ResourceShareBar
              module={activeModuleSnap}
              resource={vttPreviewResource}
              sessionActive={sessionActive}
              sessionId={sessionId}
              sessionPlayerUrls={sessionPlayerUrls}
              sessionSharedResources={sessionSharedResources}
              onUpdateResource={handleUpdateVttModuleResource}
            />

            {(vttPreviewLocalSrc || vttPreviewResource.imageUrl) && (
              <img
                src={vttPreviewLocalSrc || vttPreviewResource.imageUrl}
                alt={vttPreviewResource.title || 'Recurso'}
                className="w-full max-h-80 object-contain rounded-lg border border-[#8b6914]/30 bg-[#1a120b]/10"
              />
            )}

            {vttPreviewResource.content && (
              <div className="p-3.5 rounded-lg bg-[#f5ead4] border-l-4 border-[#8b6914] text-sm text-[#2c1a0e] italic whitespace-pre-wrap leading-relaxed">
                {vttPreviewResource.content}
              </div>
            )}

            {vttPreviewResource.dmNotes && (
              <div className="p-3 rounded-lg bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 text-xs text-[#2c1a0e] whitespace-pre-wrap">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1">
                  <i className="ph-bold ph-lock-simple mr-1"></i> Notas secretas del DM
                </div>
                {vttPreviewResource.dmNotes}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

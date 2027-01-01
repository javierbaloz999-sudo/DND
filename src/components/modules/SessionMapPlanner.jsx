import { useState, useEffect, useMemo, useRef, useCallback, memo } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  getGridStrokeDasharray,
  getAllVisibleCellKeys,
  getCellPolygon,
  snapPointToGrid,
  snapPointToGridVertex,
  getTokenDiameterPx,
  TOKEN_SIZES,
  fitRectToBounds,
} from '../../utils/mapGrid.js';
import {
  loadBoardsStore,
  saveBoardsStore,
  loadCellLayersStore,
  saveCellLayersStore,
  loadWallsStore,
  saveWallsStore,
  loadMapPinsStore,
  saveMapPinsStore,
  loadCheckZonesStore,
  saveCheckZonesStore,
  loadVttPropsStore,
  saveVttPropsStore,
  getZoneHazardId,
  notifyVttStoresUpdated,
  VTT_STORES_UPDATED_EVENT,
} from '../../utils/vttStagingStore.js';
import { VTT_PROP_TYPES, VTT_PROP_MAP } from '../../utils/vttProps.js';
import { VttPropsPicker, VttPropEditModal } from '../vtt/VttPropsPicker.jsx';
import { TacticalWallsOverlaySvg } from '../TacticalOverlaysSvg.jsx';
import { VttCheckZonesOverlaySvg } from '../vtt/VttCheckZonesOverlay.jsx';
import { VttPinEditorModal, PIN_KIND_MAP } from '../vtt/VttPinEditorModal.jsx';
import { PinRpgIcon } from '../RpgStatusIcons.jsx';
import MapEditorModal from './MapEditorModal.jsx';
import { computeCroppedStageMetrics } from './MapCanvasView.jsx';
import { getLocalImage } from '../../utils/moduleImageStore.js';

const TOOL_BUTTONS = [
  { id: 'select', label: 'Mover',   icon: 'ph-cursor',    title: 'Mover fichas, pines y zonas (Espacio + arrastrar para desplazar)' },
  { id: 'wall',   label: 'Muro',    icon: 'ph-wall',      title: 'Arrastra para dibujar un muro' },
  { id: 'door',   label: 'Puerta',  icon: 'ph-door',      title: 'Arrastra para colocar una puerta' },
  { id: 'fog',    label: 'Terreno', icon: 'ph-stack',     title: 'Pintar o borrar Niebla, Terreno difícil o Elevación +10 ft' },
  { id: 'portal', label: 'Portal',  icon: 'ph-door-open', title: 'Clic en el mapa para conectar con otro bloque' },
];

const ROLE_RING = {
  player:  '#38bdf8',
  neutral: '#f59e0b',
  enemy:   '#ef4444',
  boss:    '#c084fc',
};

function clamp01(n) {
  return Math.max(0.02, Math.min(0.98, Number.isFinite(n) ? n : 0.5));
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function findCellKeyAtPoint(normX, normY, grid, vw, vh) {
  const s = snapPointToGrid(normX, normY, grid, vw, vh, 1);
  if (!Number.isFinite(s?.col) || !Number.isFinite(s?.row)) return null;
  return `${s.col},${s.row}`;
}

function applyZoneOffset(zone, dx, dy) {
  if (!dx && !dy) return zone;
  if (zone.shape === 'circle') {
    return { ...zone, cx: (zone.cx || 0.5) + dx, cy: (zone.cy || 0.5) + dy };
  }
  if (zone.shape === 'rect') {
    return { ...zone, x: (zone.x || 0) + dx, y: (zone.y || 0) + dy };
  }
  if (zone.shape === 'freehand' && Array.isArray(zone.points)) {
    return { ...zone, points: zone.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
  }
  return zone;
}

/**
 * Interactive Tactical Map Staging Planner embedded inside Modulos -> Sesiones.
 * Uses the exact same localStorage keys as TacticalMapModal.jsx and broadcasts
 * live sync events both ways via vttStagingStore.js.
 */
function SessionMapPlanner({
  blockMaps = [],
  allModuleMaps = [],
  activeMapId = null,
  onSelectMapId = null,
  activeScene = null,
  allScenes = [],
  allCreatures = [],
  moduleResources = [],
  players = [],
  activeModuleId = null,
  highlightedTarget = null,
  drawingZoneRequest = null, // { zoneType: 'check'|'hazard', shape: 'circle'|'rect'|'freehand', check?, hazardResource? }
  onClearDrawingZoneRequest = null,
  onUpdateResource = null,
  onUpdateScene = null,
  onOpenCreatureSheet = null,
  onOpenInVtt = null,
  onStagingChanged = null,
  onAddPortalExitScene = null,
  onEnsureInBlock = null,
  onToast = null,
  isExpanded = false,
  onToggleExpand = null,
}) {
  const [localMapId, setLocalMapId] = useState(blockMaps[0]?.id || null);
  const effectiveMapId = blockMaps.some(m => m.id === activeMapId)
    ? activeMapId
    : blockMaps.some(m => m.id === localMapId)
      ? localMapId
      : (blockMaps[0]?.id || null);
  const activeMap = useMemo(
    () => blockMaps.find(m => m.id === effectiveMapId) || null,
    [blockMaps, effectiveMapId]
  );

  const selectMap = useCallback((id) => {
    setLocalMapId(id);
    onSelectMapId?.(id);
  }, [onSelectMapId]);

  // Image loading (supports local IndexedDB images and remote URLs)
  const [imageSrc, setImageSrc] = useState('');
  const [natSize, setNatSize] = useState({ w: 1600, h: 900 });
  useEffect(() => {
    let cancelled = false;
    if (!activeMap) {
      setImageSrc('');
      return;
    }
    if (activeMap.localImageId) {
      getLocalImage(activeMap.localImageId)
        .then(data => {
          if (!cancelled) setImageSrc(data?.dataUrl || activeMap.imageUrl || '');
        })
        .catch(() => {
          if (!cancelled) setImageSrc(activeMap.imageUrl || '');
        });
    } else {
      setImageSrc(activeMap.imageUrl || '');
    }
    return () => { cancelled = true; };
  }, [activeMap?.id, activeMap?.localImageId, activeMap?.imageUrl]);

  // Staging stores synchronized with VTT
  const [boardsStore, setBoardsStore] = useState(() => loadBoardsStore());
  const [layersStore, setLayersStore] = useState(() => loadCellLayersStore());
  const [wallsStore, setWallsStore] = useState(() => loadWallsStore());
  const [pinsStore, setPinsStore] = useState(() => loadMapPinsStore());
  const [zonesStore, setZonesStore] = useState(() => loadCheckZonesStore());
  const [propsStore, setPropsStore] = useState(() => loadVttPropsStore());

  useEffect(() => {
    const onUpdated = (e) => {
      if (e?.detail?.source === 'planner') return;
      setBoardsStore(loadBoardsStore());
      setLayersStore(loadCellLayersStore());
      setWallsStore(loadWallsStore());
      setPinsStore(loadMapPinsStore());
      setZonesStore(loadCheckZonesStore());
      setPropsStore(loadVttPropsStore());
    };
    window.addEventListener(VTT_STORES_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(VTT_STORES_UPDATED_EVENT, onUpdated);
  }, []);

  const placements = useMemo(
    () => (effectiveMapId ? (boardsStore[effectiveMapId] || {}) : {}),
    [boardsStore, effectiveMapId]
  );
  const cellLayers = useMemo(
    () => (effectiveMapId ? (layersStore[effectiveMapId] || {}) : {}),
    [layersStore, effectiveMapId]
  );
  const walls = useMemo(
    () => (effectiveMapId && Array.isArray(wallsStore[effectiveMapId]) ? wallsStore[effectiveMapId] : []),
    [wallsStore, effectiveMapId]
  );
  const pins = useMemo(
    () => (effectiveMapId && Array.isArray(pinsStore[effectiveMapId]) ? pinsStore[effectiveMapId] : []),
    [pinsStore, effectiveMapId]
  );
  const zones = useMemo(
    () => (effectiveMapId && Array.isArray(zonesStore[effectiveMapId]) ? zonesStore[effectiveMapId] : []),
    [zonesStore, effectiveMapId]
  );
  const mapProps = useMemo(
    () => (effectiveMapId && Array.isArray(propsStore[effectiveMapId]) ? propsStore[effectiveMapId] : []),
    [propsStore, effectiveMapId]
  );

  // Tools & UI state
  const [tool, setTool] = useState('select'); // 'select' | 'wall' | 'door' | 'fog' | 'portal'
  const [terrainBrush, setTerrainBrush] = useState('fog'); // 'fog' | 'difficult' | 'elevation'
  const [fogErase, setFogErase] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [dragOverMap, setDragOverMap] = useState(false);
  const [gridEditorOpen, setGridEditorOpen] = useState(false);
  const [layersMenuOpen, setLayersMenuOpen] = useState(false);
  const [visibleLayers, setVisibleLayers] = useState({
    fog: true,
    terrain: true,
    walls: true,
    zones: true,
    props: true,
    pins: true,
  });
  const [spaceHeld, setSpaceHeld] = useState(false);
  const panDragRef = useRef(null);

  // Interactive popovers/modals
  const [selectedTokenId, setSelectedTokenId] = useState(null);
  const [selectedZoneId, setSelectedZoneId] = useState(null);
  const [selectedPropId, setSelectedPropId] = useState(null);
  const [editingPropId, setEditingPropId] = useState(null);
  const [propsPickerOpen, setPropsPickerOpen] = useState(false);
  const [editingPin, setEditingPin] = useState(null);
  const [portalPickerPos, setPortalPickerPos] = useState(null); // { x, y }

  // Active pointer gestures
  const [draftWall, setDraftWall] = useState(null);
  const [zoneDrawPreview, setZoneDrawPreview] = useState(null);
  const zoneDrawStartRef = useRef(null);
  const fogPaintingRef = useRef(false);
  const dragGestureRef = useRef(null);
  const [draggingToken, setDraggingToken] = useState(null); // { id, x, y, moved }
  const [draggingPin, setDraggingPin] = useState(null); // { id, x, y, moved }
  const [draggingZone, setDraggingZone] = useState(null); // { id, dx, dy, moved }
  const [draggingProp, setDraggingProp] = useState(null); // { id, x, y, moved }

  // Stage sizing
  const viewportRef = useRef(null);
  const stageRef = useRef(null);
  const [viewportBounds, setViewportBounds] = useState({ w: 720, h: 460 });

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportBounds({ w: Math.max(200, rect.width - 8), h: Math.max(200, rect.height - 8) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [effectiveMapId, isExpanded]);

  const mapConfig = useMemo(() => normalizeMapConfig(activeMap?.mapConfig), [activeMap?.mapConfig]);
  const grid = mapConfig.grid;
  const stageMetrics = useMemo(() => computeCroppedStageMetrics(natSize.w, natSize.h, mapConfig), [natSize.w, natSize.h, mapConfig]);
  const fittedSize = useMemo(
    () => fitRectToBounds(viewportBounds.w, viewportBounds.h, stageMetrics.aspect),
    [viewportBounds.w, viewportBounds.h, stageMetrics.aspect]
  );

  const vw = 1000;
  const vh = useMemo(() => Math.max(200, Math.round(vw / (stageMetrics.aspect || 1.6))), [stageMetrics.aspect]);
  const gridGeom = useMemo(() => buildGridGeometry(grid, vw, vh), [grid, vw, vh]);

  const effectiveGrid = useMemo(
    () => (grid.type === 'none' ? { ...grid, type: 'square', columns: 20 } : grid),
    [grid]
  );

  // Store mutation helpers (persist + live broadcast)
  const updatePlacements = useCallback((updater, mapIdOverride = null) => {
    const mid = mapIdOverride || effectiveMapId;
    if (!mid) return;
    setBoardsStore(prev => {
      const cur = prev[mid] || {};
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [mid]: next };
      saveBoardsStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: mid, keys: ['boards'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const updateCellLayers = useCallback((updater) => {
    if (!effectiveMapId) return;
    setLayersStore(prev => {
      const cur = prev[effectiveMapId] || {};
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [effectiveMapId]: next };
      saveCellLayersStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: effectiveMapId, keys: ['layers'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const updateWalls = useCallback((updater) => {
    if (!effectiveMapId) return;
    setWallsStore(prev => {
      const cur = Array.isArray(prev[effectiveMapId]) ? prev[effectiveMapId] : [];
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [effectiveMapId]: next };
      saveWallsStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: effectiveMapId, keys: ['walls'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const updatePins = useCallback((updater) => {
    if (!effectiveMapId) return;
    setPinsStore(prev => {
      const cur = Array.isArray(prev[effectiveMapId]) ? prev[effectiveMapId] : [];
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [effectiveMapId]: next };
      saveMapPinsStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: effectiveMapId, keys: ['pins'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const updateZones = useCallback((updater) => {
    if (!effectiveMapId) return;
    setZonesStore(prev => {
      const cur = Array.isArray(prev[effectiveMapId]) ? prev[effectiveMapId] : [];
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [effectiveMapId]: next };
      saveCheckZonesStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: effectiveMapId, keys: ['zones'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const updateMapProps = useCallback((updater) => {
    if (!effectiveMapId) return;
    setPropsStore(prev => {
      const cur = Array.isArray(prev[effectiveMapId]) ? prev[effectiveMapId] : [];
      const next = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [effectiveMapId]: next };
      saveVttPropsStore(nextStore);
      notifyVttStoresUpdated({ source: 'planner', mapId: effectiveMapId, keys: ['props'] });
      return nextStore;
    });
    onStagingChanged?.();
  }, [effectiveMapId, onStagingChanged]);

  const getNormPointFromClient = useCallback((clientX, clientY) => {
    const el = stageRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0.5, y: 0.5 };
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  }, []);

  const snapIfEnabled = useCallback((x, y, sizeSquares = 1) => {
    if (!snapEnabled || grid.type === 'none') return { x: clamp01(x), y: clamp01(y) };
    const snapped = snapPointToGrid(x, y, grid, vw, vh, sizeSquares);
    return { x: clamp01(snapped.x), y: clamp01(snapped.y) };
  }, [snapEnabled, grid, vw, vh]);

  // Fog, difficult terrain & elevation polygons memoized
  const { fogPolygons, difficultPolygons, elevationPolygons } = useMemo(() => {
    const fog = [];
    const difficult = [];
    const elevation = [];
    Object.entries(cellLayers).forEach(([k, val]) => {
      if (!val || (!val.fog && !val.difficult && !val.elevation)) return;
      const parts = k.split(',');
      const col = Number(parts[0]);
      const row = Number(parts[1]);
      if (!Number.isFinite(col) || !Number.isFinite(row)) return;
      const poly = getCellPolygon(col, row, effectiveGrid, vw, vh);
      if (!poly?.points) return;
      if (val.fog) fog.push({ key: k, points: poly.points });
      if (val.difficult) difficult.push({ key: k, points: poly.points });
      if (typeof val.elevation === 'number' && val.elevation !== 0) {
        elevation.push({ key: k, points: poly.points, val: val.elevation });
      }
    });
    return { fogPolygons: fog, difficultPolygons: difficult, elevationPolygons: elevation };
  }, [cellLayers, effectiveGrid, vw, vh]);

  const creatureById = useMemo(
    () => new Map((allCreatures || []).map(c => [c.id, c])),
    [allCreatures]
  );

  // Drop handler for cards dragged from the right panel
  const handleDropOnMap = (e) => {
    e.preventDefault();
    setDragOverMap(false);
    if (!effectiveMapId) return;
    let payload = null;
    try {
      const raw = e.dataTransfer.getData('application/x-dnd-stage');
      if (raw) {
        payload = JSON.parse(raw);
      } else {
        // 1-step drop straight from floating drawer ("Disponibles para hoy")
        const drawerRaw = e.dataTransfer.getData('application/json');
        if (drawerRaw) {
          const dp = JSON.parse(drawerRaw);
          if (dp?.kind === 'creature' && dp?.id) {
            onEnsureInBlock?.('creature', dp.id);
            payload = { kind: 'creature', id: dp.id };
          } else if (dp?.kind === 'resource' && dp?.id) {
            const res = moduleResources.find(r => r.id === dp.id);
            if (res && (res.type === 'item' || res.type === 'description' || res.type === 'hazard')) {
              onEnsureInBlock?.('resource', dp.id);
              payload = { kind: res.type, id: dp.id };
            }
          }
        }
      }
    } catch {
      payload = null;
    }
    if (!payload || !payload.kind || !payload.id) return;

    const pt = getNormPointFromClient(e.clientX, e.clientY);
    const snapped = snapIfEnabled(pt.x, pt.y, 1);

    if (payload.kind === 'creature') {
      const creature = creatureById.get(payload.id);
      if (!creature) return;
      updatePlacements(cur => ({
        ...cur,
        [creature.id]: {
          ...(cur[creature.id] || {}),
          x: snapped.x,
          y: snapped.y,
          size: cur[creature.id]?.size || 1,
          hidden: cur[creature.id]?.hidden ?? false,
        },
      }));
      onToast?.(`${creature.name} ubicado en el mapa.`);
      return;
    }

    if (payload.kind === 'container') {
      const ctr = (activeScene?.containers || []).find(c => c.id === payload.id);
      if (!ctr) return;
      updatePins(list => {
        const existing = list.find(p => p.containerId === ctr.id);
        if (existing) {
          return list.map(p => (p.id === existing.id ? { ...p, x: snapped.x, y: snapped.y } : p));
        }
        return [
          ...list,
          {
            id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: 'object',
            label: ctr.title || 'Contenedor',
            icon: 'ph-package',
            x: snapped.x,
            y: snapped.y,
            containerId: ctr.id,
            visibleTo: [],
          },
        ];
      });
      onToast?.(`Contenedor "${ctr.title || 'Contenedor'}" colocado en el mapa.`);
      return;
    }

    if (payload.kind === 'prop') {
      const meta = VTT_PROP_MAP.get(payload.propKind || payload.id) || VTT_PROP_TYPES[0];
      updateMapProps(list => [
        ...list,
        {
          id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: meta.id,
          name: meta.name,
          title: payload.title || meta.name,
          message: payload.message ?? meta.defaultMessage ?? '',
          x: snapped.x,
          y: snapped.y,
          hidden: Boolean(meta.hiddenForPlayers),
        },
      ]);
      onToast?.(`${payload.title || meta.name} colocado en el mapa.`);
      return;
    }

    if (payload.kind === 'item' || payload.kind === 'description') {
      const res = moduleResources.find(r => r.id === payload.id);
      if (!res) return;
      if (res.tacticalPropKind && VTT_PROP_MAP.has(res.tacticalPropKind)) {
        const meta = VTT_PROP_MAP.get(res.tacticalPropKind);
        updateMapProps(list => {
          const existing = list.find(p => p.resourceId === res.id);
          if (existing) {
            return list.map(p => (p.id === existing.id ? { ...p, x: snapped.x, y: snapped.y } : p));
          }
          return [
            ...list,
            {
              id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: meta.id,
              resourceId: res.id,
              isHazardResource: res.type === 'hazard',
              name: meta.name,
              title: res.title || meta.name,
              message: res.content || meta.defaultMessage || '',
              diceExpr: res.tacticalDiceExpr || '',
              dc: res.tacticalDc ?? null,
              damageType: res.tacticalDamageType || '',
              radiusFt: res.tacticalRadiusFt ?? null,
              lockedDc: res.tacticalLockedDc ?? null,
              x: snapped.x,
              y: snapped.y,
              hidden: false,
            },
          ];
        });
        onToast?.(`Objeto gráfico "${res.title || meta.name}" colocado en el mapa.`);
        return;
      }
      const isItem = payload.kind === 'item';
      updatePins(list => {
        const existing = list.find(p => p.resourceId === res.id);
        if (existing) {
          return list.map(p => (p.id === existing.id ? { ...p, x: snapped.x, y: snapped.y } : p));
        }
        return [
          ...list,
          {
            id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: isItem ? 'object' : 'note',
            label: res.title || (isItem ? 'Objeto' : 'Pista'),
            icon: isItem ? 'ph-package' : 'ph-scroll',
            notes: !isItem ? (res.content || '') : '',
            x: snapped.x,
            y: snapped.y,
            resourceId: res.id,
            visibleTo: [],
          },
        ];
      });
      onToast?.(`"${res.title || 'Elemento'}" colocado en el mapa.`);
      return;
    }

    if (payload.kind === 'hazard') {
      const res = moduleResources.find(r => r.id === payload.id);
      if (!res) return;
      if (res.tacticalPropKind && VTT_PROP_MAP.has(res.tacticalPropKind)) {
        const meta = VTT_PROP_MAP.get(res.tacticalPropKind);
        updateMapProps(list => {
          const existing = list.find(p => p.resourceId === res.id);
          if (existing) {
            return list.map(p => (p.id === existing.id ? { ...p, x: snapped.x, y: snapped.y } : p));
          }
          return [
            ...list,
            {
              id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: meta.id,
              resourceId: res.id,
              isHazardResource: true,
              name: meta.name,
              title: res.title || meta.name,
              message: res.content || meta.defaultMessage || '',
              diceExpr: res.tacticalDiceExpr || '',
              dc: res.tacticalDc ?? null,
              damageType: res.tacticalDamageType || '',
              radiusFt: res.tacticalRadiusFt ?? null,
              lockedDc: res.tacticalLockedDc ?? null,
              x: snapped.x,
              y: snapped.y,
              hidden: false,
            },
          ];
        });
        onToast?.(`Objeto de peligro "${res.title || meta.name}" colocado en el mapa.`);
        return;
      }
      updateZones(list => {
        const existing = list.find(z => z.zoneType === 'hazard' && getZoneHazardId(z) === res.id);
        if (existing) {
          return list.map(z => (z.id === existing.id ? {
            ...z,
            hazardId: res.id,
            hazardResourceId: res.id,
            resourceId: res.id,
            title: res.title || z.title || 'Peligro',
            label: res.title || z.label || 'Peligro',
            shape: z.shape || 'circle',
            cx: pt.x,
            cy: pt.y,
            r: z.r || 0.075,
          } : z));
        }
        return [
          ...list,
          {
            id: `hz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            zoneType: 'hazard',
            hazardId: res.id,
            hazardResourceId: res.id,
            resourceId: res.id,
            title: res.title || 'Peligro',
            label: res.title || 'Peligro',
            detectDc: res.detectDc || '',
            disarmDc: res.disarmDc || '',
            dc: res.detectDc || res.disarmDc || '',
            damageOrEffect: res.damageOrEffect || '',
            note: res.content || '',
            notes: res.content || '',
            dmNotes: res.dmNotes || '',
            triggered: false,
            shape: 'circle',
            cx: pt.x,
            cy: pt.y,
            r: 0.075,
            visibleTo: [],
          },
        ];
      });
      onToast?.(`Peligro "${res.title || 'Peligro'}" ubicado en el mapa.`);
      return;
    }

    if (payload.kind === 'check') {
      const chk = (activeScene?.checks || []).find(c => c.id === payload.id);
      if (!chk) return;
      updateZones(list => {
        const existing = list.find(z => z.zoneType !== 'hazard' && z.checkId === chk.id);
        if (existing) {
          return list.map(z => (z.id === existing.id ? { ...z, shape: z.shape || 'circle', cx: pt.x, cy: pt.y, r: z.r || 0.075 } : z));
        }
        return [
          ...list,
          {
            id: `cz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            zoneType: 'check',
            checkId: chk.id,
            label: `${chk.skill || 'Prueba'} CD ${chk.dc || 12}`,
            skill: chk.skill || 'Percepción',
            dc: chk.dc || 12,
            note: chk.note || '',
            shape: 'circle',
            cx: pt.x,
            cy: pt.y,
            r: 0.075,
            visibleTo: [],
          },
        ];
      });
      onToast?.(`Prueba "${chk.skill} CD ${chk.dc}" ubicada en el mapa.`);
    }
  };

  // Paint a single cell with the selected terrain brush (fog, difficult, elevation)
  const paintFogAt = useCallback((clientX, clientY, forceErase = false) => {
    const pt = getNormPointFromClient(clientX, clientY);
    const ck = findCellKeyAtPoint(pt.x, pt.y, effectiveGrid, vw, vh);
    if (!ck) return;
    const erase = forceErase || fogErase;
    updateCellLayers(cur => {
      const existing = cur[ck] || {};
      const nextCell = { ...existing };
      let changed = false;
      if (terrainBrush === 'fog') {
        const nextFog = !erase;
        if (Boolean(existing.fog) !== nextFog) {
          if (nextFog) nextCell.fog = true;
          else delete nextCell.fog;
          changed = true;
        }
      } else if (terrainBrush === 'difficult') {
        const nextDiff = !erase;
        if (Boolean(existing.difficult) !== nextDiff) {
          if (nextDiff) nextCell.difficult = true;
          else delete nextCell.difficult;
          changed = true;
        }
      } else if (terrainBrush === 'elevation') {
        const nextElev = erase ? 0 : 10;
        const curElev = Number(existing.elevation) || 0;
        if (curElev !== nextElev) {
          if (nextElev !== 0) nextCell.elevation = nextElev;
          else delete nextCell.elevation;
          changed = true;
        }
      }
      if (!changed) return cur;
      const next = { ...cur };
      if (!nextCell.fog && !nextCell.difficult && !nextCell.cover && !nextCell.elevation) {
        delete next[ck];
      } else {
        next[ck] = nextCell;
      }
      return next;
    });
  }, [getNormPointFromClient, effectiveGrid, vw, vh, fogErase, terrainBrush, updateCellLayers]);

  // Keyboard shortcuts: Space for pan, Escape to clear/cancel, Delete/Backspace to remove selected element
  useEffect(() => {
    const isTypingTarget = (el) => {
      const tag = (el?.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el?.isContentEditable;
    };
    const onKeyDown = (e) => {
      if (isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        setSpaceHeld(true);
        return;
      }
      if (e.key === 'Escape') {
        onClearDrawingZoneRequest?.();
        setDraftWall(null);
        setPropsPickerOpen(false);
        setLayersMenuOpen(false);
        setPortalPickerPos(null);
        setSelectedTokenId(null);
        setSelectedZoneId(null);
        setSelectedPropId(null);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTokenId) {
          e.preventDefault();
          updatePlacements(cur => {
            const copy = { ...cur };
            delete copy[selectedTokenId];
            return copy;
          });
          setSelectedTokenId(null);
          onToast?.('Ficha quitada del mapa.');
        } else if (selectedPropId) {
          e.preventDefault();
          updateMapProps(list => list.filter(p => p.id !== selectedPropId));
          setSelectedPropId(null);
          onToast?.('Objeto quitado del mapa.');
        } else if (selectedZoneId) {
          e.preventDefault();
          updateZones(list => list.filter(z => z.id !== selectedZoneId));
          setSelectedZoneId(null);
          onToast?.('Zona eliminada del mapa.');
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [selectedTokenId, selectedPropId, selectedZoneId, updatePlacements, updateMapProps, updateZones, onClearDrawingZoneRequest, onToast]);

  // Stage pointer handlers (drawing walls/doors, fog, zones, portals)
  const handleStagePointerDown = (e) => {
    if (e.button !== 0) return;
    if (!effectiveMapId) return;
    setSelectedTokenId(null);
    setSelectedZoneId(null);
    setSelectedPropId(null);
    setPropsPickerOpen(false);
    setLayersMenuOpen(false);
    setPortalPickerPos(null);

    if (spaceHeld && viewportRef.current) {
      e.preventDefault();
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: viewportRef.current.scrollLeft,
        scrollTop: viewportRef.current.scrollTop,
      };
      return;
    }

    const pt = getNormPointFromClient(e.clientX, e.clientY);

    // Zone drawing mode triggered from right panel ("Dibujar")
    if (drawingZoneRequest) {
      e.preventDefault();
      e.stopPropagation();
      zoneDrawStartRef.current = { startX: pt.x, startY: pt.y, points: [{ x: pt.x, y: pt.y }] };
      if (drawingZoneRequest.shape === 'circle') {
        setZoneDrawPreview({ zoneType: drawingZoneRequest.zoneType, shape: 'circle', cx: pt.x, cy: pt.y, r: 0.03 });
      } else if (drawingZoneRequest.shape === 'rect') {
        setZoneDrawPreview({ zoneType: drawingZoneRequest.zoneType, shape: 'rect', x: pt.x, y: pt.y, w: 0.02, h: 0.02 });
      } else {
        setZoneDrawPreview({ zoneType: drawingZoneRequest.zoneType, shape: 'freehand', points: [{ x: pt.x, y: pt.y }] });
      }
      return;
    }

    if (tool === 'portal') {
      e.preventDefault();
      e.stopPropagation();
      setPortalPickerPos({ x: pt.x, y: pt.y });
      return;
    }

    if (tool === 'wall' || tool === 'door') {
      e.preventDefault();
      e.stopPropagation();
      const start = snapEnabled && grid.type !== 'none'
        ? snapPointToGridVertex(pt.x, pt.y, grid, vw, vh)
        : pt;
      setDraftWall({ x1: clamp01(start.x), y1: clamp01(start.y), x2: clamp01(start.x), y2: clamp01(start.y), kind: tool });
      return;
    }

    if (tool === 'fog') {
      e.preventDefault();
      e.stopPropagation();
      fogPaintingRef.current = true;
      paintFogAt(e.clientX, e.clientY, e.altKey);
    }
  };

  // Global move/up listeners for smooth dragging of tokens, pins, zones, walls, fog
  useEffect(() => {
    const onMove = (e) => {
      if (panDragRef.current && viewportRef.current) {
        viewportRef.current.scrollLeft = panDragRef.current.scrollLeft - (e.clientX - panDragRef.current.startX);
        viewportRef.current.scrollTop = panDragRef.current.scrollTop - (e.clientY - panDragRef.current.startY);
        return;
      }
      if (zoneDrawStartRef.current && drawingZoneRequest) {
        const pt = getNormPointFromClient(e.clientX, e.clientY);
        const st = zoneDrawStartRef.current;
        if (drawingZoneRequest.shape === 'circle') {
          const r = Math.max(0.03, Math.hypot(pt.x - st.startX, pt.y - st.startY));
          setZoneDrawPreview({ zoneType: drawingZoneRequest.zoneType, shape: 'circle', cx: st.startX, cy: st.startY, r });
        } else if (drawingZoneRequest.shape === 'rect') {
          setZoneDrawPreview({
            zoneType: drawingZoneRequest.zoneType,
            shape: 'rect',
            x: Math.min(st.startX, pt.x),
            y: Math.min(st.startY, pt.y),
            w: Math.max(0.03, Math.abs(pt.x - st.startX)),
            h: Math.max(0.03, Math.abs(pt.y - st.startY)),
          });
        } else {
          const nextPts = [...st.points, { x: pt.x, y: pt.y }];
          st.points = nextPts;
          setZoneDrawPreview({ zoneType: drawingZoneRequest.zoneType, shape: 'freehand', points: nextPts });
        }
        return;
      }

      if (draftWall) {
        const pt = getNormPointFromClient(e.clientX, e.clientY);
        const end = snapEnabled && grid.type !== 'none'
          ? snapPointToGridVertex(pt.x, pt.y, grid, vw, vh)
          : pt;
        setDraftWall(prev => (prev ? { ...prev, x2: clamp01(end.x), y2: clamp01(end.y) } : null));
        return;
      }

      if (fogPaintingRef.current) {
        paintFogAt(e.clientX, e.clientY, e.altKey);
        return;
      }

      const g = dragGestureRef.current;
      if (!g) return;
      const dist = Math.hypot(e.clientX - g.startClientX, e.clientY - g.startClientY);
      const moved = g.moved || dist > 4;
      g.moved = moved;
      const pt = getNormPointFromClient(e.clientX, e.clientY);

      if (g.kind === 'token') {
        const tok = placements[g.id];
        const s = snapIfEnabled(pt.x, pt.y, tok?.size || 1);
        setDraggingToken({ id: g.id, x: s.x, y: s.y, moved });
      } else if (g.kind === 'pin') {
        setDraggingPin({ id: g.id, x: pt.x, y: pt.y, moved });
      } else if (g.kind === 'zone') {
        setDraggingZone({ id: g.id, dx: pt.x - g.startNormX, dy: pt.y - g.startNormY, moved });
      } else if (g.kind === 'prop') {
        const s = snapIfEnabled(pt.x, pt.y, 1);
        setDraggingProp({ id: g.id, x: s.x, y: s.y, moved });
      }
    };

    const onUp = () => {
      if (panDragRef.current) {
        panDragRef.current = null;
        return;
      }
      if (zoneDrawStartRef.current && drawingZoneRequest && zoneDrawPreview) {
        const isHazard = drawingZoneRequest.zoneType === 'hazard';
        const chk = drawingZoneRequest.check;
        const hz = drawingZoneRequest.hazardResource;
        const newZone = {
          ...zoneDrawPreview,
          id: `${isHazard ? 'hz' : 'cz'}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          zoneType: isHazard ? 'hazard' : 'check',
          visibleTo: [],
          ...(isHazard
            ? {
                hazardId: hz?.id || '',
                hazardResourceId: hz?.id || '',
                resourceId: hz?.id || '',
                title: hz?.title || 'Peligro',
                label: hz?.title || 'Peligro',
                detectDc: hz?.detectDc || '',
                disarmDc: hz?.disarmDc || '',
                dc: hz?.detectDc || hz?.disarmDc || '',
                damageOrEffect: hz?.damageOrEffect || '',
                note: hz?.content || '',
                notes: hz?.content || '',
                dmNotes: hz?.dmNotes || '',
                triggered: false,
              }
            : {
                checkId: chk?.id || '',
                label: `${chk?.skill || 'Prueba'} CD ${chk?.dc || 12}`,
                skill: chk?.skill || 'Percepción',
                dc: chk?.dc || 12,
                note: chk?.note || '',
              }),
        };
        if (newZone.shape === 'freehand' && (!newZone.points || newZone.points.length < 3)) {
          const st = zoneDrawStartRef.current;
          newZone.shape = 'circle';
          newZone.cx = st.startX;
          newZone.cy = st.startY;
          newZone.r = 0.07;
          delete newZone.points;
        }
        updateZones(list => {
          const filtered = isHazard && hz?.id
            ? list.filter(z => !(z.zoneType === 'hazard' && getZoneHazardId(z) === hz.id))
            : (!isHazard && chk?.id
              ? list.filter(z => !(z.zoneType !== 'hazard' && z.checkId === chk.id))
              : list);
          return [...filtered, newZone];
        });
        zoneDrawStartRef.current = null;
        setZoneDrawPreview(null);
        onClearDrawingZoneRequest?.();
        onToast?.(`Zona de ${isHazard ? 'Peligro' : 'Prueba'} dibujada en el mapa.`);
        return;
      }

      if (draftWall) {
        const len = Math.hypot(draftWall.x2 - draftWall.x1, draftWall.y2 - draftWall.y1);
        if (len > 0.015) {
          updateWalls(list => [
            ...list,
            {
              id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              x1: draftWall.x1,
              y1: draftWall.y1,
              x2: draftWall.x2,
              y2: draftWall.y2,
              kind: draftWall.kind,
              open: false,
            },
          ]);
        }
        setDraftWall(null);
        return;
      }

      if (fogPaintingRef.current) {
        fogPaintingRef.current = false;
        return;
      }

      const g = dragGestureRef.current;
      if (!g) return;
      dragGestureRef.current = null;

      if (g.kind === 'token') {
        setDraggingToken(prev => {
          if (prev && prev.id === g.id && g.moved) {
            updatePlacements(cur => {
              const existing = cur[g.id];
              if (!existing) return cur;
              return { ...cur, [g.id]: { ...existing, x: prev.x, y: prev.y } };
            });
          } else {
            setSelectedTokenId(g.id);
            setSelectedZoneId(null);
          }
          return null;
        });
      } else if (g.kind === 'pin') {
        setDraggingPin(prev => {
          if (prev && prev.id === g.id && g.moved) {
            updatePins(list => list.map(p => (p.id === g.id ? { ...p, x: prev.x, y: prev.y } : p)));
          } else {
            const clicked = pins.find(p => p.id === g.id);
            if (clicked) setEditingPin(clicked);
          }
          return null;
        });
      } else if (g.kind === 'zone') {
        setDraggingZone(prev => {
          if (prev && prev.id === g.id && g.moved) {
            updateZones(list => list.map(z => (z.id === g.id ? applyZoneOffset(z, prev.dx, prev.dy) : z)));
          } else {
            setSelectedZoneId(g.id);
            setSelectedTokenId(null);
            setSelectedPropId(null);
          }
          return null;
        });
      } else if (g.kind === 'prop') {
        setDraggingProp(prev => {
          if (prev && prev.id === g.id && g.moved) {
            updateMapProps(list => list.map(p => (p.id === g.id ? { ...p, x: prev.x, y: prev.y } : p)));
          } else {
            setSelectedPropId(g.id);
            setSelectedTokenId(null);
            setSelectedZoneId(null);
          }
          return null;
        });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [
    drawingZoneRequest, zoneDrawPreview, draftWall, placements, pins,
    getNormPointFromClient, snapEnabled, grid, vw, vh, snapIfEnabled,
    paintFogAt, updatePlacements, updatePins, updateZones, updateWalls, updateMapProps,
    onClearDrawingZoneRequest, onToast,
  ]);

  // Fog bulk actions
  const handleFillAllFog = () => {
    const keys = getAllVisibleCellKeys(effectiveGrid, vw, vh);
    updateCellLayers(cur => {
      const next = { ...cur };
      keys.forEach(k => { next[k] = { ...(next[k] || {}), fog: true }; });
      return next;
    });
    onToast?.('Niebla inicial aplicada a todo el mapa.');
  };
  const handleClearAllFog = () => {
    updateCellLayers(cur => {
      const next = {};
      Object.entries(cur).forEach(([k, val]) => {
        if (!val) return;
        const copy = { ...val };
        delete copy.fog;
        if (Object.keys(copy).length > 0) next[k] = copy;
      });
      return next;
    });
    onToast?.('Niebla inicial limpiada.');
  };

  // Create quick portal linking to another session block or module map
  const handleCreatePortalToTarget = (targetMapId, targetLabel, targetSceneId = null) => {
    if (!portalPickerPos || !targetMapId) return;
    const newPin = {
      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'portal',
      label: targetLabel || 'Portal',
      icon: 'ph-door-open',
      targetMapId,
      x: portalPickerPos.x,
      y: portalPickerPos.y,
      visibleTo: [],
    };
    updatePins(list => [...list, newPin]);
    if (targetSceneId && onAddPortalExitScene) {
      onAddPortalExitScene(targetSceneId);
    }
    setPortalPickerPos(null);
    setTool('select');
    onToast?.(`Portal hacia "${targetLabel}" colocado.`);
  };

  const handleSavePinModal = (payload) => {
    if (!editingPin) return;
    const id = editingPin.id || `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextPin = { ...editingPin, ...payload, id, x: editingPin.x, y: editingPin.y };
    updatePins(list => {
      const exists = list.some(p => p.id === id);
      return exists ? list.map(p => (p.id === id ? nextPin : p)) : [...list, nextPin];
    });
    if (nextPin.kind === 'portal' && nextPin.targetMapId && onAddPortalExitScene) {
      const targetScene = allScenes.find(
        sc => sc.id !== activeScene?.id && (sc.resourceIds || []).includes(nextPin.targetMapId)
      );
      if (targetScene) onAddPortalExitScene(targetScene.id);
    }
    setEditingPin(null);
  };

  const selectedTokenEntry = selectedTokenId ? placements[selectedTokenId] : null;
  const selectedCreature = selectedTokenId ? creatureById.get(selectedTokenId) : null;
  const selectedZone = selectedZoneId ? zones.find(z => z.id === selectedZoneId) : null;
  const selectedProp = selectedPropId ? mapProps.find(p => p.id === selectedPropId) : null;
  const editingProp = editingPropId ? mapProps.find(p => p.id === editingPropId) : null;

  const isHighlighted = (kind, id) =>
    Boolean(highlightedTarget && highlightedTarget.kind === kind && highlightedTarget.id === id);

  const fogCount = fogPolygons.length;

  return (
    <div className="relative bg-[#18120c] border-2 border-[#8b6914]/55 rounded-xl overflow-hidden shadow-lg flex flex-col">
      {/* Sleek Single-Row Map Planner Toolbar */}
      <div className="px-2 py-1.5 bg-[#231910] border-b border-[#8b6914]/40 flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Map tabs if block has multiple maps */}
          {blockMaps.map(m => (
            <button
              key={m.id}
              type="button"
              onClick={() => selectMap(m.id)}
              className={`px-2 py-1 rounded-md text-[10.5px] font-bold border transition-colors max-w-[140px] truncate ${
                m.id === effectiveMapId
                  ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2c96d]'
                  : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/35 hover:border-[#d4a84b]'
              }`}
              title={m.title || 'Plano'}
            >
              <i className="ph-bold ph-map-trifold mr-1" />
              {m.title || 'Plano'}
            </button>
          ))}

          <div className="h-4 w-px bg-[#8b6914]/35 mx-0.5 hidden sm:block" />

          {TOOL_BUTTONS.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTool(t.id);
                setPropsPickerOpen(false);
                onClearDrawingZoneRequest?.();
              }}
              title={t.title}
              className={`px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border transition-colors ${
                tool === t.id && !drawingZoneRequest
                  ? 'bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]'
                  : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/25 hover:text-[#f2e0b6]'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-xs`} />
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}

          {/* Graphic VTT Props picker trigger */}
          <button
            type="button"
            onClick={() => {
              setPropsPickerOpen(v => !v);
              setTool('select');
              onClearDrawingZoneRequest?.();
            }}
            disabled={!effectiveMapId}
            title="Colocar objetos gráficos (barriles, pilares, candelabros, ballestas, alarmas...)"
            className={`px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 border transition-colors flex-shrink-0 ${
              propsPickerOpen
                ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2c96d]'
                : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/25 hover:text-[#f2e0b6]'
            }`}
          >
            <i className="ph-bold ph-cube text-xs" />
            <span className="hidden md:inline">Objetos</span>
            {mapProps.length > 0 && (
              <span className="text-[9px] px-1 rounded bg-black/25 font-mono">{mapProps.length}</span>
            )}
          </button>

          {tool === 'fog' && (
            <div className="flex items-center gap-1 ml-0.5 flex-shrink-0">
              {[
                { id: 'fog',       label: 'Niebla',   cls: 'bg-[#1e293b] text-[#e2e8f0] border-[#64748b]' },
                { id: 'difficult', label: 'Difícil',  cls: 'bg-[#78350f] text-[#fef3c7] border-[#f59e0b]' },
                { id: 'elevation', label: 'Alt.+10',  cls: 'bg-[#064e3b] text-[#d1fae5] border-[#34d399]' },
              ].map(br => (
                <button
                  key={br.id}
                  type="button"
                  onClick={() => setTerrainBrush(br.id)}
                  className={`px-1.5 py-1 rounded-md text-[10px] font-bold border ${
                    terrainBrush === br.id ? br.cls : 'bg-[#18120c] text-[#a68c64] border-[#8b6914]/30 hover:text-[#f2e0b6]'
                  }`}
                >
                  {br.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setFogErase(v => !v)}
                className={`px-1.5 py-1 rounded-md text-[10px] font-bold border ${
                  fogErase
                    ? 'bg-[#7a1c1c] text-[#fee2e2] border-[#ef4444]/60'
                    : 'bg-[#1a3a6b] text-[#dbeafe] border-[#38bdf8]/50'
                }`}
              >
                {fogErase ? 'Borrar' : 'Pintar'}
              </button>
              {terrainBrush === 'fog' && (
                <>
                  <button
                    type="button"
                    onClick={handleFillAllFog}
                    className="px-1.5 py-1 rounded-md text-[10px] font-bold bg-[#18120c] border border-[#8b6914]/35 text-[#c9a96e] hover:text-[#f2e0b6]"
                    title="Cubrir todo el mapa con niebla"
                  >
                    Todo
                  </button>
                  <button
                    type="button"
                    onClick={handleClearAllFog}
                    className="px-1.5 py-1 rounded-md text-[10px] font-bold bg-[#18120c] border border-[#8b6914]/35 text-[#c9a96e] hover:text-[#f2e0b6]"
                    title="Limpiar toda la niebla"
                  >
                    Limpiar
                  </button>
                </>
              )}
            </div>
          )}

          {(tool === 'wall' || tool === 'door') && walls.length > 0 && (
            <button
              type="button"
              onClick={() => updateWalls(list => list.slice(0, -1))}
              className="px-1.5 py-1 rounded-md text-[10px] font-bold bg-[#18120c] border border-[#8b6914]/35 text-[#fca5a5] hover:bg-[#3d1a1a]"
              title="Deshacer último muro o puerta"
            >
              <i className="ph-bold ph-arrow-u-up-left" /> Deshacer
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setSnapEnabled(v => !v)}
            className={`px-1.5 py-1 rounded-md text-[10px] font-bold border ${
              snapEnabled
                ? 'bg-[#1a5c2a]/40 text-[#86efac] border-[#4ade80]/45'
                : 'bg-[#18120c] text-[#a68c64] border-[#8b6914]/30'
            }`}
            title="Ajustar fichas y muros a la grilla"
          >
            Snap
          </button>

          <div className="inline-flex items-center rounded-md border border-[#8b6914]/35 overflow-hidden bg-[#18120c]">
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.6, +(z - 0.15).toFixed(2)))}
              className="px-1.5 py-1 text-[10px] text-[#c9a96e] hover:bg-[#3d2512]"
              title="Alejar"
            >
              <i className="ph-bold ph-minus" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 py-1 text-[10px] font-bold text-[#f2e0b6] hover:bg-[#3d2512]"
              title="Restablecer zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(2.5, +(z + 0.15).toFixed(2)))}
              className="px-1.5 py-1 text-[10px] text-[#c9a96e] hover:bg-[#3d2512]"
              title="Acercar"
            >
              <i className="ph-bold ph-plus" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setLayersMenuOpen(v => !v);
              setPropsPickerOpen(false);
            }}
            className={`px-1.5 py-1 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 whitespace-nowrap ${
              layersMenuOpen
                ? 'bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]'
                : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/35 hover:text-[#f2e0b6]'
            }`}
            title="Mostrar u ocultar capas en el editor"
          >
            <i className="ph-bold ph-eye text-xs" />
            <span className="hidden xl:inline">Capas</span>
          </button>

          <button
            type="button"
            onClick={() => setGridEditorOpen(true)}
            disabled={!imageSrc}
            className="px-2 py-1 rounded-md text-[10.5px] font-bold bg-[#18120c] hover:bg-[#3d2512] disabled:opacity-40 border border-[#8b6914]/40 text-[#f2e0b6] flex items-center gap-1 whitespace-nowrap"
            title="Configurar grilla y recorte del plano"
          >
            <i className="ph-bold ph-grid-four text-xs text-[#d4a84b]" />
            <span className="hidden sm:inline">Grilla</span>
          </button>

          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className={`px-2 py-1 rounded-md text-[10.5px] font-bold border flex items-center gap-1 whitespace-nowrap transition-colors ${
                isExpanded
                  ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2c96d]'
                  : 'bg-[#18120c] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/40'
              }`}
              title={isExpanded ? 'Mostrar panel de elementos' : 'Ampliar mapa ocultando el panel derecho'}
            >
              <i className={`ph-bold ${isExpanded ? 'ph-sidebar-simple' : 'ph-arrows-out-simple'} text-xs`} />
              <span className="hidden sm:inline">{isExpanded ? 'Panel' : 'Ampliar'}</span>
            </button>
          )}

          {onOpenInVtt && activeMap && (
            <button
              type="button"
              onClick={() => onOpenInVtt(activeMap)}
              className="px-2.5 py-1 rounded-md text-[10.5px] font-black bg-[#1a5c2a] hover:bg-[#134520] text-[#dcfce7] border border-[#4ade80]/50 flex items-center gap-1 shadow-sm whitespace-nowrap"
            >
              <i className="ph-bold ph-map-trifold text-xs" />
              <span>VTT</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating View Layers Filter menu */}
      {layersMenuOpen && (
        <div className="absolute right-3 top-[46px] z-50 w-44 rounded-xl bg-[#160e07]/95 backdrop-blur-md border border-[#d4a84b]/65 shadow-2xl p-2 space-y-1 text-xs text-[#f2e0b6]">
          <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#d4a84b] px-1 pb-0.5">
            Capas visibles
          </div>
          {[
            { key: 'fog',     label: 'Niebla inicial' },
            { key: 'terrain', label: 'Difícil / Altura' },
            { key: 'walls',   label: 'Muros y puertas' },
            { key: 'zones',   label: 'Zonas CD / Peligro' },
            { key: 'props',   label: 'Objetos gráficos' },
            { key: 'pins',    label: 'Pines y portales' },
          ].map(ly => (
            <label key={ly.key} className="flex items-center justify-between gap-2 px-1.5 py-1 rounded hover:bg-white/5 cursor-pointer text-[11px]">
              <span>{ly.label}</span>
              <input
                type="checkbox"
                checked={Boolean(visibleLayers[ly.key])}
                onChange={() => setVisibleLayers(prev => ({ ...prev, [ly.key]: !prev[ly.key] }))}
                className="accent-[#d4a84b]"
              />
            </label>
          ))}
        </div>
      )}

      {/* Floating Props Picker positioned cleanly outside overflow-x-auto toolbar */}
      {propsPickerOpen && (
        <div className="absolute left-3 top-[46px] z-50">
          <VttPropsPicker
            align="left"
            mapPropsCount={mapProps.length}
            onSelectProp={(meta) => {
              const jx = 0.42 + Math.random() * 0.16;
              const jy = 0.42 + Math.random() * 0.16;
              const sn = snapIfEnabled(jx, jy, 1);
              updateMapProps(list => [
                ...list,
                {
                  id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  kind: meta.id,
                  name: meta.name,
                  title: meta.name,
                  message: meta.defaultMessage || '',
                  x: sn.x,
                  y: sn.y,
                  hidden: Boolean(meta.hiddenForPlayers),
                },
              ]);
              setPropsPickerOpen(false);
              onToast?.(`${meta.name} colocado (arrástralo para ubicarlo).`);
            }}
            onClearAll={() => {
              updateMapProps([]);
              setSelectedPropId(null);
              setPropsPickerOpen(false);
            }}
          />
        </div>
      )}

      {/* Drawing mode banner when parent triggers zone drawing */}
      {drawingZoneRequest && (
        <div className={`px-3 py-1.5 text-[11px] font-bold flex items-center justify-between gap-2 ${
          drawingZoneRequest.zoneType === 'hazard'
            ? 'bg-[#7a1c1c] text-[#fee2e2]'
            : 'bg-[#1a3a6b] text-[#dbeafe]'
        }`}>
          <span>
            <i className="ph-bold ph-scribble-loop mr-1.5" />
            Arrastra sobre el mapa para dibujar ({drawingZoneRequest.shape === 'rect' ? 'cuadrado' : drawingZoneRequest.shape === 'freehand' ? 'forma libre' : 'círculo'}):{' '}
            <strong>
              {drawingZoneRequest.zoneType === 'hazard'
                ? drawingZoneRequest.hazardResource?.title || 'Peligro'
                : `${drawingZoneRequest.check?.skill || 'Prueba'} CD ${drawingZoneRequest.check?.dc || 12}`}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => onClearDrawingZoneRequest?.()}
            className="px-2 py-0.5 rounded bg-black/30 hover:bg-black/50 text-[10px]"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Interactive Map Canvas */}
      <div
        ref={viewportRef}
        onPointerDown={e => {
          if (e.button === 1 && viewportRef.current) {
            e.preventDefault();
            panDragRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              scrollLeft: viewportRef.current.scrollLeft,
              scrollTop: viewportRef.current.scrollTop,
            };
          }
        }}
        onWheel={e => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.15 : -0.15;
            setZoom(z => Math.max(0.6, Math.min(2.5, +(z + delta).toFixed(2))));
          }
        }}
        onDragOver={e => {
          e.preventDefault();
          if (!dragOverMap) setDragOverMap(true);
        }}
        onDragLeave={() => setDragOverMap(false)}
        onDrop={handleDropOnMap}
        className={`relative w-full ${isExpanded ? 'h-[80vh] min-h-[580px]' : 'h-[70vh] min-h-[520px]'} overflow-auto bg-[#0e0a07] flex items-center justify-center p-1 custom-scrollbar transition-all ${
          dragOverMap ? 'ring-2 ring-inset ring-[#f2c96d]' : ''
        }`}
      >
        {!activeMap || !imageSrc ? (
          <div className="text-center text-[#a68c64] p-8">
            <i className="ph-bold ph-image text-3xl opacity-50" />
            <p className="text-xs mt-1">Cargando imagen del plano...</p>
          </div>
        ) : (
          <div
            ref={stageRef}
            onPointerDown={handleStagePointerDown}
            style={{
              width: Math.max(240, Math.round(fittedSize.width * zoom)),
              height: Math.max(180, Math.round(fittedSize.height * zoom)),
            }}
            className={`relative flex-shrink-0 overflow-hidden rounded-lg border border-[#8b6914]/50 shadow-2xl select-none ${
              spaceHeld
                ? 'cursor-grab active:cursor-grabbing'
                : drawingZoneRequest || tool === 'wall' || tool === 'door' || tool === 'portal'
                  ? 'cursor-crosshair'
                  : tool === 'fog'
                    ? 'cursor-cell'
                    : 'cursor-default'
            }`}
          >
            {/* Base map image with exact crop & rotation */}
            <div style={stageMetrics.stageStyle} className="pointer-events-none">
              <img
                src={imageSrc}
                alt={activeMap.title || 'Mapa'}
                draggable={false}
                onLoad={e => {
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }
                }}
                style={stageMetrics.imgStyle}
              />
            </div>

            {/* Grid overlay SVG */}
            {grid.type !== 'none' && gridGeom?.pathD && (
              <svg
                viewBox={`0 0 ${vw} ${vh}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: 4 }}
              >
                <path
                  d={gridGeom.pathD}
                  fill="none"
                  stroke={grid.color || '#ffffff'}
                  strokeOpacity={grid.opacity ?? 0.45}
                  strokeWidth={grid.lineWidth || 1.2}
                  strokeDasharray={getGridStrokeDasharray(grid)}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}

            {/* Terrain overlays: Difficult & Elevation */}
            {visibleLayers.terrain && (difficultPolygons.length > 0 || elevationPolygons.length > 0) && (
              <svg
                viewBox={`0 0 ${vw} ${vh}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: 5 }}
              >
                {difficultPolygons.map(dp => (
                  <polygon
                    key={`d_${dp.key}`}
                    points={dp.points}
                    fill="rgba(245, 158, 11, 0.32)"
                    stroke="rgba(251, 191, 36, 0.55)"
                    strokeWidth="1"
                  />
                ))}
                {elevationPolygons.map(ep => (
                  <polygon
                    key={`e_${ep.key}`}
                    points={ep.points}
                    fill="rgba(16, 185, 129, 0.28)"
                    stroke="rgba(52, 211, 153, 0.7)"
                    strokeWidth="1.2"
                  />
                ))}
              </svg>
            )}

            {/* Fog of war cells (translucent for DM editing) */}
            {visibleLayers.fog && fogPolygons.length > 0 && (
              <svg
                viewBox={`0 0 ${vw} ${vh}`}
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ zIndex: 6 }}
              >
                {fogPolygons.map(fp => (
                  <polygon
                    key={fp.key}
                    points={fp.points}
                    fill="rgba(10, 12, 18, 0.58)"
                    stroke="rgba(148, 163, 184, 0.16)"
                    strokeWidth="0.7"
                  />
                ))}
              </svg>
            )}

            {/* Check & Hazard Zones (live synced with VTT) */}
            {visibleLayers.zones && (
            <VttCheckZonesOverlaySvg
              zones={zones}
              drawingPreview={zoneDrawPreview}
              draggingZone={draggingZone}
              isDrawingMode={Boolean(drawingZoneRequest || tool !== 'select')}
              isPlayerView={false}
              vw={vw}
              vh={vh}
              onZonePointerDown={(e, zone) => {
                if (e.button !== 0 || tool !== 'select' || drawingZoneRequest) return;
                e.preventDefault();
                e.stopPropagation();
                const pt = getNormPointFromClient(e.clientX, e.clientY);
                dragGestureRef.current = {
                  kind: 'zone',
                  id: zone.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  startNormX: pt.x,
                  startNormY: pt.y,
                  moved: false,
                };
              }}
            />
            )}

            {/* Walls & Doors overlay */}
            {visibleLayers.walls && (
            <TacticalWallsOverlaySvg
              walls={walls}
              draftWall={draftWall}
              vw={vw}
              vh={vh}
              isDm={true}
              showWallsToPlayers={true}
              onToggleWallOpen={(wallId) => {
                updateWalls(list => list.map(w => (w.id === wallId ? { ...w, open: !w.open } : w)));
              }}
              onDeleteWall={(wallId) => {
                updateWalls(list => list.filter(w => w.id !== wallId));
              }}
              onWallContextMenu={(e, wall) => {
                e.preventDefault();
                e.stopPropagation();
                updateWalls(list => list.filter(w => w.id !== wall.id));
              }}
            />
            )}

            {/* Graphic VTT Props (barrels, pillars, chandeliers, siege weapons, drums...) */}
            {visibleLayers.props && mapProps.map(prop => {
              const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
              const isDrag = draggingProp?.id === prop.id;
              const px = isDrag ? draggingProp.x : prop.x;
              const py = isDrag ? draggingProp.y : prop.y;
              const baseSz = getTokenDiameterPx(effectiveGrid, fittedSize.width * zoom, 1);
              const mult = Number(prop.scale) >= 2 ? 1.85 : 1;
              const sz = Math.max(28, Math.min(126, (baseSz ? baseSz * 0.96 : 40) * mult));
              const isHidden = Boolean(prop.hidden ?? meta.hiddenForPlayers);
              const isTorchLight = prop.kind === 'brazier' || prop.kind === 'campfire' || prop.kind === 'chandelier' || prop.kind === 'torch_sconce';
              const isArcaneLight = prop.kind === 'arcane_crystal' || prop.kind === 'magic_circle';
              const hl = isHighlighted('prop', prop.id) || (prop.resourceId && isHighlighted('resource', prop.resourceId)) || (prop.resourceId && isHighlighted('hazard', prop.resourceId));
              const isSel = selectedPropId === prop.id;
              return (
                <button
                  key={prop.id}
                  type="button"
                  title={`${prop.title || meta.name}${isHidden ? ' (Oculto para PJ)' : ''} (arrastra para mover, clic para editar)`}
                  onPointerDown={e => {
                    if (e.button !== 0 || tool !== 'select' || drawingZoneRequest) return;
                    e.preventDefault();
                    e.stopPropagation();
                    dragGestureRef.current = {
                      kind: 'prop',
                      id: prop.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      moved: false,
                    };
                  }}
                  style={{
                    left: `${(px ?? 0.5) * 100}%`,
                    top: `${(py ?? 0.5) * 100}%`,
                    width: sz,
                    height: sz,
                    transform: 'translate(-50%, -50%)',
                    opacity: isHidden ? 0.6 : 1,
                    zIndex: hl ? 26 : isSel ? 23 : 16,
                  }}
                  className={`group absolute rounded-lg flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform hover:scale-110 ${
                    hl ? 'ring-4 ring-[#fde047]/75 animate-pulse scale-110 bg-[#fde047]/15' : isSel ? 'ring-2 ring-[#d4a84b] bg-[#d4a84b]/15' : ''
                  }`}
                >
                  {isTorchLight && (
                    <span className="vtt-torch-glow pointer-events-none absolute -inset-5 rounded-full opacity-75" aria-hidden="true" />
                  )}
                  {isArcaneLight && (
                    <span className="vtt-arcane-glow pointer-events-none absolute -inset-5 rounded-full opacity-80" aria-hidden="true" />
                  )}
                  <img
                    src={meta.iconUrl}
                    alt={prop.title || meta.name}
                    draggable={false}
                    className="vtt-prop-icon relative w-full h-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)]"
                  />
                  {isHidden && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#1c120a] border border-[#d4a84b] flex items-center justify-center">
                      <i className="ph-bold ph-eye-slash text-[8px] text-[#fde68a]" />
                    </span>
                  )}
                  {prop.activated && (prop.kind === 'lever' || meta.interactionKind === 'mechanism') && (
                    <span className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-[#4ade80] border border-[#052e16]" />
                  )}
                  <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-1 max-w-[120px] truncate rounded bg-[#140d07]/92 border border-[#8b6914]/65 px-1.5 py-0.5 text-[9.5px] font-bold text-[#f2e0b6] shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-30">
                    {prop.title || meta.name}
                  </span>
                </button>
              );
            })}

            {/* Pins (objects, containers, clues/notes, portals) */}
            {visibleLayers.pins && pins.map(pin => {
              const isDrag = draggingPin?.id === pin.id;
              const px = isDrag ? draggingPin.x : pin.x;
              const py = isDrag ? draggingPin.y : pin.y;
              const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.object;
              const hl =
                (pin.resourceId && isHighlighted('resource', pin.resourceId)) ||
                (pin.containerId && isHighlighted('container', pin.containerId));
              const isVisible = Array.isArray(pin.visibleTo) && pin.visibleTo.length > 0;
              return (
                <button
                  key={pin.id}
                  type="button"
                  title={`${meta.label}: ${pin.label || 'Pin'} (arrastra para mover, clic para editar)`}
                  onPointerDown={e => {
                    if (e.button !== 0 || tool !== 'select' || drawingZoneRequest) return;
                    e.preventDefault();
                    e.stopPropagation();
                    dragGestureRef.current = {
                      kind: 'pin',
                      id: pin.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      moved: false,
                    };
                  }}
                  style={{
                    left: `${(px ?? 0.5) * 100}%`,
                    top: `${(py ?? 0.5) * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: hl ? 24 : 18,
                    borderColor: hl ? '#fde047' : meta.color,
                  }}
                  className={`absolute w-7 h-7 rounded-full bg-[#1a120a]/92 border-2 flex items-center justify-center shadow-lg transition-transform hover:scale-110 ${
                    hl ? 'ring-4 ring-[#fde047]/65 animate-pulse scale-115' : ''
                  }`}
                >
                  <PinRpgIcon icon={pin.icon || meta.icon} size={13} color={meta.color} />
                  {!isVisible && (
                    <span
                      className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#1c120a] border border-[#8b6914] flex items-center justify-center"
                      title="Oculto para jugadores"
                    >
                      <i className="ph-bold ph-eye-slash text-[7px] text-[#a68c64]" />
                    </span>
                  )}
                  {pin.kind === 'portal' && (
                    <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-0.5 max-w-[110px] truncate rounded bg-[#082f49]/92 border border-[#38bdf8]/65 px-1.5 py-0.5 text-[9px] font-bold text-[#bae6fd] shadow-md whitespace-nowrap">
                      → {pin.label || 'Portal'}
                    </span>
                  )}
                </button>
              );
            })}

            {/* Tokens (Creatures / PJs / NPCs / Enemies / Bosses) */}
            {Object.entries(placements).map(([cid, entry]) => {
              const c = creatureById.get(cid);
              if (!c || !entry) return null;
              const isDrag = draggingToken?.id === cid;
              const tx = isDrag ? draggingToken.x : entry.x;
              const ty = isDrag ? draggingToken.y : entry.y;
              const sizeSq = Math.max(1, Number(entry.size) || 1);
              const baseDiam = getTokenDiameterPx(effectiveGrid, fittedSize.width * zoom, sizeSq);
              const diam = Math.max(24, Math.min(110, baseDiam || 32 * sizeSq));
              const ringColor = ROLE_RING[c.type] || '#d4a84b';
              const hl = isHighlighted('creature', cid);
              const isSel = selectedTokenId === cid;
              return (
                <div
                  key={cid}
                  role="button"
                  tabIndex={0}
                  onPointerDown={e => {
                    if (e.button !== 0 || tool !== 'select' || drawingZoneRequest) return;
                    e.preventDefault();
                    e.stopPropagation();
                    dragGestureRef.current = {
                      kind: 'token',
                      id: cid,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      moved: false,
                    };
                  }}
                  style={{
                    left: `${(tx ?? 0.5) * 100}%`,
                    top: `${(ty ?? 0.5) * 100}%`,
                    width: diam,
                    height: diam,
                    transform: 'translate(-50%, -50%)',
                    opacity: entry.hidden ? 0.58 : 1,
                    zIndex: hl ? 30 : isSel ? 28 : 20,
                  }}
                  title={`${c.name}${entry.hidden ? ' (Oculto / emboscada)' : ''} · clic para opciones, arrastra para mover`}
                  className="absolute cursor-grab active:cursor-grabbing"
                >
                  <div
                    style={{
                      borderColor: hl ? '#fde047' : isSel ? '#faf4e8' : ringColor,
                    }}
                    className={`w-full h-full rounded-full border-2 overflow-hidden bg-[#1a120a] shadow-xl flex items-center justify-center relative ${
                      hl ? 'ring-4 ring-[#fde047]/70 animate-pulse' : isSel ? 'ring-2 ring-[#d4a84b]' : ''
                    }`}
                  >
                    {c.token ? (
                      <img src={c.token} alt={c.name} draggable={false} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[10px] font-black text-[#f2e0b6]">{getInitials(c.name)}</span>
                    )}
                    {entry.hidden && (
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <i className="ph-bold ph-eye-slash text-xs text-[#fde68a] drop-shadow" />
                      </span>
                    )}
                  </div>
                  <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-0.5 max-w-[92px] truncate px-1.5 py-0.5 rounded bg-[#140d07]/90 border border-[#8b6914]/55 text-[9.5px] font-bold text-[#f2e0b6] shadow whitespace-nowrap leading-none">
                    {c.name}
                  </span>
                </div>
              );
            })}

            {/* Token click popover */}
            {selectedTokenEntry && selectedCreature && (
              <div
                onClick={e => e.stopPropagation()}
                onPointerDown={e => e.stopPropagation()}
                style={{
                  left: `${Math.min(78, Math.max(22, (selectedTokenEntry.x ?? 0.5) * 100))}%`,
                  top: `${Math.min(76, Math.max(18, (selectedTokenEntry.y ?? 0.5) * 100 + 8))}%`,
                  transform: 'translate(-50%, 0)',
                  zIndex: 45,
                }}
                className="absolute w-52 rounded-xl bg-[#1c120a]/98 backdrop-blur-md border border-[#d4a84b]/75 shadow-2xl p-2.5 text-[#f2e0b6] space-y-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold truncate">{selectedCreature.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTokenId(null)}
                    className="text-[#a68c64] hover:text-[#f2e0b6]"
                  >
                    <i className="ph-bold ph-x text-xs" />
                  </button>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      updatePlacements(cur => ({
                        ...cur,
                        [selectedTokenId]: { ...cur[selectedTokenId], hidden: !cur[selectedTokenId]?.hidden },
                      }))
                    }
                    className={`flex-1 py-1 px-2 rounded-md text-[10px] font-bold border flex items-center justify-center gap-1 ${
                      selectedTokenEntry.hidden
                        ? 'bg-[#3d2512] text-[#fde68a] border-[#d4a84b]/60'
                        : 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/50'
                    }`}
                  >
                    <i className={`ph-bold ${selectedTokenEntry.hidden ? 'ph-eye-slash' : 'ph-eye'}`} />
                    {selectedTokenEntry.hidden ? 'Oculto' : 'Visible'}
                  </button>
                  {onOpenCreatureSheet && (
                    <button
                      type="button"
                      onClick={() => onOpenCreatureSheet(selectedCreature.id)}
                      className="py-1 px-2 rounded-md text-[10px] font-bold bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45"
                      title="Abrir ficha"
                    >
                      Ficha
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9.5px] uppercase text-[#a68c64] font-bold">Tamaño</span>
                  <div className="flex gap-0.5">
                    {(TOKEN_SIZES || [{ squares: 1, label: '1×1' }, { squares: 2, label: '2×2' }, { squares: 3, label: '3×3' }, { squares: 4, label: '4×4' }]).slice(0, 4).map(sz => {
                      const sq = sz.squares ?? sz.value ?? 1;
                      const activeSz = Number(selectedTokenEntry.size || 1) === sq;
                      return (
                        <button
                          key={sq}
                          type="button"
                          onClick={() =>
                            updatePlacements(cur => ({
                              ...cur,
                              [selectedTokenId]: { ...cur[selectedTokenId], size: sq },
                            }))
                          }
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                            activeSz
                              ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2c96d]'
                              : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/30'
                          }`}
                        >
                          {sq}×{sq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    updatePlacements(cur => {
                      const copy = { ...cur };
                      delete copy[selectedTokenId];
                      return copy;
                    });
                    setSelectedTokenId(null);
                  }}
                  className="w-full py-1 rounded-md text-[10px] font-bold bg-[#7a1c1c]/40 hover:bg-[#7a1c1c] text-[#fca5a5] hover:text-white border border-[#ef4444]/40 flex items-center justify-center gap-1"
                >
                  <i className="ph-bold ph-trash" /> Quitar del mapa
                </button>
              </div>
            )}

            {/* Prop click popover */}
            {selectedProp && (() => {
              const meta = VTT_PROP_MAP.get(selectedProp.kind) || VTT_PROP_TYPES[0];
              const isHidden = Boolean(selectedProp.hidden ?? meta.hiddenForPlayers);
              const isMech = meta.interactionKind === 'mechanism' || selectedProp.kind === 'lever';
              return (
                <div
                  onClick={e => e.stopPropagation()}
                  onPointerDown={e => e.stopPropagation()}
                  style={{
                    left: `${Math.min(76, Math.max(24, (selectedProp.x ?? 0.5) * 100))}%`,
                    top: `${Math.min(72, Math.max(18, (selectedProp.y ?? 0.5) * 100 + 8))}%`,
                    transform: 'translate(-50%, 0)',
                    zIndex: 45,
                  }}
                  className="absolute w-60 rounded-xl bg-[#1c120a]/98 backdrop-blur-md border border-[#d4a84b]/75 shadow-2xl p-2.5 text-[#f2e0b6] space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-7 h-7 object-contain flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{selectedProp.title || meta.name}</div>
                      <div className="text-[9.5px] text-[#c9a96e] truncate">{meta.name}</div>
                    </div>
                    <button type="button" onClick={() => setSelectedPropId(null)} className="text-[#a68c64] hover:text-white">
                      <i className="ph-bold ph-x text-xs" />
                    </button>
                  </div>
                  {(selectedProp.message || meta.defaultMessage) && (
                    <p className="text-[10px] text-[#e8d9be] leading-snug max-h-20 overflow-y-auto custom-scrollbar">
                      {selectedProp.message || meta.defaultMessage}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[9.5px] uppercase text-[#a68c64] font-bold">Tamaño</span>
                    <div className="flex gap-1">
                      {[1, 2].map(sc => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => updateMapProps(list => list.map(p => (p.id === selectedProp.id ? { ...p, scale: sc } : p)))}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                            (Number(selectedProp.scale) || 1) === sc
                              ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2c96d]'
                              : 'bg-[#18120c] text-[#c9a96e] border-[#8b6914]/30'
                          }`}
                        >
                          {sc}×{sc}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const copy = {
                            ...selectedProp,
                            id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            x: clamp01((selectedProp.x ?? 0.5) + 0.035),
                            y: clamp01((selectedProp.y ?? 0.5) + 0.035),
                          };
                          updateMapProps(list => [...list, copy]);
                          setSelectedPropId(copy.id);
                          onToast?.('Objeto duplicado.');
                        }}
                        className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#1a3a6b] hover:bg-[#1e4a8a] text-[#dbeafe] border border-[#38bdf8]/45"
                        title="Duplicar este objeto con sus reglas escaladas"
                      >
                        ×2
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => updateMapProps(list => list.map(p => (p.id === selectedProp.id ? { ...p, hidden: !isHidden } : p)))}
                      className={`flex-1 py-1 px-2 rounded-md text-[10px] font-bold border flex items-center justify-center gap-1 ${
                        isHidden
                          ? 'bg-[#3d2512] text-[#fde68a] border-[#d4a84b]/60'
                          : 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/50'
                      }`}
                    >
                      <i className={`ph-bold ${isHidden ? 'ph-eye-slash' : 'ph-eye'}`} />
                      {isHidden ? 'Oculto' : 'Visible'}
                    </button>
                    {isMech && (
                      <button
                        type="button"
                        onClick={() => updateMapProps(list => list.map(p => (p.id === selectedProp.id ? { ...p, activated: !p.activated } : p)))}
                        className="py-1 px-2 rounded-md text-[10px] font-bold bg-[#4c1d95] hover:bg-[#5b21b6] text-[#f3e8ff] border border-[#c084fc]/55"
                      >
                        {selectedProp.activated ? (meta.toggleLabels?.[1] || 'Desactivar') : (meta.toggleLabels?.[0] || 'Activar')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => { setEditingPropId(selectedProp.id); setSelectedPropId(null); }}
                      className="py-1 px-2 rounded-md text-[10px] font-bold bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45"
                    >
                      Editar
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      updateMapProps(list => list.filter(p => p.id !== selectedProp.id));
                      setSelectedPropId(null);
                    }}
                    className="w-full py-1 rounded-md text-[10px] font-bold bg-[#7a1c1c]/40 hover:bg-[#7a1c1c] text-[#fca5a5] hover:text-white border border-[#ef4444]/40 flex items-center justify-center gap-1"
                  >
                    <i className="ph-bold ph-trash" /> Quitar del mapa
                  </button>
                </div>
              );
            })()}

            {/* Zone click popover */}
            {selectedZone && (
              <div
                onClick={e => e.stopPropagation()}
                onPointerDown={e => e.stopPropagation()}
                style={{ left: '50%', bottom: 10, transform: 'translateX(-50%)', zIndex: 45 }}
                className="absolute max-w-[92%] rounded-xl bg-[#1c120a]/98 backdrop-blur-md border border-[#d4a84b]/75 shadow-2xl p-2.5 text-[#f2e0b6] flex flex-wrap items-center gap-2"
              >
                <span className={`text-xs font-bold flex items-center gap-1 ${selectedZone.zoneType === 'hazard' ? 'text-[#fca5a5]' : 'text-[#7dd3fc]'}`}>
                  <i className={`ph-bold ${selectedZone.zoneType === 'hazard' ? 'ph-warning' : 'ph-dice-twenty'}`} />
                  {selectedZone.label || 'Zona'}
                </span>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => updateZones(list => list.map(z => (z.id === selectedZone.id ? { ...z, visibleTo: [] } : z)))}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                      !(selectedZone.visibleTo || []).length
                        ? 'bg-[#3d2512] text-[#fde68a] border-[#d4a84b]/60'
                        : 'bg-[#18120c] text-[#a68c64] border-[#8b6914]/30'
                    }`}
                  >
                    Oculto
                  </button>
                  <button
                    type="button"
                    onClick={() => updateZones(list => list.map(z => (z.id === selectedZone.id ? { ...z, visibleTo: ['all'] } : z)))}
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                      (selectedZone.visibleTo || []).includes('all')
                        ? 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/55'
                        : 'bg-[#18120c] text-[#a68c64] border-[#8b6914]/30'
                    }`}
                  >
                    Todos
                  </button>
                  {players.map(p => {
                    const cur = selectedZone.visibleTo || [];
                    const isOn = cur.includes('all') || cur.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          const next = cur.includes('all')
                            ? [p.id]
                            : cur.includes(p.id)
                              ? cur.filter(x => x !== p.id)
                              : [...cur, p.id];
                          updateZones(list => list.map(z => (z.id === selectedZone.id ? { ...z, visibleTo: next } : z)));
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border ${
                          isOn
                            ? 'bg-[#1a3a6b] text-[#dbeafe] border-[#38bdf8]/55'
                            : 'bg-[#18120c] text-[#a68c64] border-[#8b6914]/30'
                        }`}
                      >
                        {(p.name || 'PJ').split(' ')[0]}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateZones(list => list.filter(z => z.id !== selectedZone.id));
                    setSelectedZoneId(null);
                  }}
                  className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#7a1c1c] text-white"
                  title="Eliminar zona"
                >
                  <i className="ph-bold ph-trash" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedZoneId(null)}
                  className="text-[#a68c64] hover:text-[#f2e0b6]"
                >
                  <i className="ph-bold ph-x text-xs" />
                </button>
              </div>
            )}

            {/* Quick Portal Picker when clicking with Portal tool */}
            {portalPickerPos && (
              <div
                onClick={e => e.stopPropagation()}
                onPointerDown={e => e.stopPropagation()}
                style={{
                  left: `${Math.min(72, Math.max(28, portalPickerPos.x * 100))}%`,
                  top: `${Math.min(72, Math.max(20, portalPickerPos.y * 100))}%`,
                  transform: 'translate(-50%, -50%)',
                  zIndex: 50,
                }}
                className="absolute w-64 rounded-xl bg-[#1c120a] border-2 border-[#38bdf8]/80 shadow-2xl p-2.5 text-[#f2e0b6] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#7dd3fc] flex items-center gap-1">
                    <i className="ph-bold ph-door-open" /> Conectar portal a...
                  </span>
                  <button type="button" onClick={() => setPortalPickerPos(null)} className="text-[#a68c64] hover:text-white">
                    <i className="ph-bold ph-x text-xs" />
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 custom-scrollbar">
                  {allScenes
                    .filter(sc => sc.id !== activeScene?.id)
                    .map(sc => {
                      const targetMap = (sc.resourceIds || [])
                        .map(id => allModuleMaps.find(m => m.id === id))
                        .find(Boolean);
                      if (!targetMap) return null;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => handleCreatePortalToTarget(targetMap.id, sc.title || targetMap.title, sc.id)}
                          className="w-full text-left px-2 py-1.5 rounded-lg bg-[#120b05] hover:bg-[#1a3a6b] border border-[#38bdf8]/35 text-[11px] font-bold flex items-center justify-between gap-2"
                        >
                          <span className="truncate">{sc.title || 'Bloque'}</span>
                          <span className="text-[9.5px] text-[#7dd3fc] truncate max-w-[90px]">{targetMap.title}</span>
                        </button>
                      );
                    })}
                  {allModuleMaps
                    .filter(m => m.id !== effectiveMapId)
                    .map(m => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleCreatePortalToTarget(m.id, m.title || 'Plano', null)}
                        className="w-full text-left px-2 py-1 rounded-lg bg-[#120b05]/60 hover:bg-[#2a1c10] border border-[#8b6914]/30 text-[10.5px] text-[#c9a96e] flex items-center gap-1.5 truncate"
                      >
                        <i className="ph-bold ph-map-trifold text-[#d4a84b]" />
                        <span className="truncate">{m.title || 'Plano'}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {dragOverMap && (
              <div className="absolute inset-0 bg-[#d4a84b]/15 border-2 border-dashed border-[#fde047] pointer-events-none flex items-center justify-center z-40">
                <span className="px-3 py-1.5 rounded-full bg-[#1a120a]/90 text-[#fde68a] text-xs font-bold shadow-lg">
                  Suelta aquí para ubicar en el mapa
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact live status bar */}
      <div className="px-3 py-1 bg-[#1e150e] border-t border-[#8b6914]/30 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#a68c64]">
        <div className="flex flex-wrap items-center gap-3">
          <span><strong className="text-[#f2d08b]">{Object.keys(placements).length}</strong> fichas</span>
          <span><strong className="text-[#fbbf24]">{mapProps.length}</strong> objetos</span>
          <span><strong className="text-[#f2d08b]">{pins.length}</strong> pines</span>
          <span><strong className="text-[#7dd3fc]">{zones.length}</strong> zonas</span>
          <span><strong className="text-[#f97316]">{walls.length}</strong> muros</span>
          <span><strong className="text-[#c9a96e]">{fogCount}</strong> niebla</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[#86efac]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80]" />
          Sincronizado en vivo con VTT
        </span>
      </div>

      {/* Pin editor modal (reuses exact VTT modal) */}
      {editingPin && (
        <VttPinEditorModal
          pin={editingPin}
          allMaps={allModuleMaps}
          currentMapId={effectiveMapId}
          activeModuleId={activeModuleId}
          players={players}
          moduleResources={moduleResources}
          sceneContainers={activeScene?.containers || []}
          creatures={allCreatures}
          onSave={handleSavePinModal}
          onDelete={() => {
            updatePins(list => list.filter(p => p.id !== editingPin.id));
            setEditingPin(null);
          }}
          onClose={() => setEditingPin(null)}
        />
      )}

      {/* Prop editor modal (reuses exact VTT modal) */}
      {editingProp && (
        <VttPropEditModal
          prop={editingProp}
          meta={VTT_PROP_MAP.get(editingProp.kind) || VTT_PROP_TYPES[0]}
          onSave={(patch) => {
            updateMapProps(list => list.map(p => (p.id === editingProp.id ? { ...p, ...patch } : p)));
            setEditingPropId(null);
            onToast?.('Objeto actualizado.');
          }}
          onClose={() => setEditingPropId(null)}
        />
      )}

      {/* Map grid & crop editor modal */}
      {gridEditorOpen && activeMap && imageSrc && (
        <div className="fixed inset-0 z-[80]">
          <MapEditorModal
            imageSrc={imageSrc}
            initialConfig={activeMap.mapConfig}
            title={activeMap.title || 'Mapa'}
            onSave={(nextMapConfig) => {
              if (activeModuleId && onUpdateResource) {
                onUpdateResource(activeModuleId, activeMap.id, { mapConfig: nextMapConfig });
              }
              setGridEditorOpen(false);
              onToast?.('Grilla actualizada.');
            }}
            onClose={() => setGridEditorOpen(false)}
          />
        </div>
      )}
    </div>
  );
}

export default memo(SessionMapPlanner);

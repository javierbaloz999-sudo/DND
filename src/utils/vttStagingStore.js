// Shared localStorage keys, load/save helpers, and live cross-view sync event
// between Modulos -> Sesiones (SessionMapPlanner) and VTT (TacticalMapModal).

export const BOARDS_STORAGE_KEY = 'dndTracker_TacticalBoards';
export const LAYERS_STORAGE_KEY = 'dndTracker_TacticalCellLayers';
export const WALLS_STORAGE_KEY = 'dndTracker_TacticalWalls';
export const MAP_PINS_STORAGE_KEY = 'dndTracker_TacticalMapPins';
export const CHECK_ZONES_STORAGE_KEY = 'dndTracker_TacticalCheckZones';
export const VTT_PROPS_STORAGE_KEY = 'dndTracker_VttProps_v1';

export const VTT_STORES_UPDATED_EVENT = 'dnd-vtt-stores-updated';

function safeLoad(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function safeSave(key, store) {
  try {
    localStorage.setItem(key, JSON.stringify(store || {}));
  } catch {
    // ignore quota errors
  }
}

export function loadBoardsStore() {
  return safeLoad(BOARDS_STORAGE_KEY);
}
export function saveBoardsStore(store) {
  safeSave(BOARDS_STORAGE_KEY, store);
}

export function loadCellLayersStore() {
  return safeLoad(LAYERS_STORAGE_KEY);
}
export function saveCellLayersStore(store) {
  safeSave(LAYERS_STORAGE_KEY, store);
}

export function loadWallsStore() {
  return safeLoad(WALLS_STORAGE_KEY);
}
export function saveWallsStore(store) {
  safeSave(WALLS_STORAGE_KEY, store);
}

export function loadMapPinsStore() {
  return safeLoad(MAP_PINS_STORAGE_KEY);
}
export function saveMapPinsStore(store) {
  safeSave(MAP_PINS_STORAGE_KEY, store);
}

export function loadCheckZonesStore() {
  return safeLoad(CHECK_ZONES_STORAGE_KEY);
}
export function saveCheckZonesStore(store) {
  safeSave(CHECK_ZONES_STORAGE_KEY, store);
}

export function loadVttPropsStore() {
  return safeLoad(VTT_PROPS_STORAGE_KEY);
}
export function saveVttPropsStore(store) {
  safeSave(VTT_PROPS_STORAGE_KEY, store);
}

/**
 * Broadcasts a live update so mounted views (VTT and Sesiones) reload staging stores.
 * Uses queueMicrotask so callers inside React state updaters never trigger synchronous
 * cross-component setState warnings.
 */
export function notifyVttStoresUpdated({ source = 'sessions', mapId = null, keys = null } = {}) {
  const fire = () => {
    try {
      window.dispatchEvent(
        new CustomEvent(VTT_STORES_UPDATED_EVENT, {
          detail: { source, mapId, keys, ts: Date.now() },
        })
      );
    } catch {
      // ignore in non-browser environments
    }
  };
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(fire);
  } else {
    setTimeout(fire, 0);
  }
}

/**
 * Reads all staging data for a specific mapId directly from localStorage.
 */
export function readMapStagingSnapshot(mapId) {
  if (!mapId) {
    return { placements: {}, cellLayers: {}, walls: [], pins: [], zones: [], props: [] };
  }
  const boards = loadBoardsStore();
  const layers = loadCellLayersStore();
  const walls = loadWallsStore();
  const pins = loadMapPinsStore();
  const zones = loadCheckZonesStore();
  const propsStore = loadVttPropsStore();
  return {
    placements: boards[mapId] && typeof boards[mapId] === 'object' ? boards[mapId] : {},
    cellLayers: layers[mapId] && typeof layers[mapId] === 'object' ? layers[mapId] : {},
    walls: Array.isArray(walls[mapId]) ? walls[mapId] : [],
    pins: Array.isArray(pins[mapId]) ? pins[mapId] : [],
    zones: Array.isArray(zones[mapId]) ? zones[mapId] : [],
    props: Array.isArray(propsStore[mapId]) ? propsStore[mapId] : [],
  };
}

/**
 * Reads all 6 staging stores once (useful for computing badges across all blocks).
 */
export function readAllStagingStores() {
  return {
    boards: loadBoardsStore(),
    layers: loadCellLayersStore(),
    walls: loadWallsStore(),
    pins: loadMapPinsStore(),
    zones: loadCheckZonesStore(),
    props: loadVttPropsStore(),
  };
}

/**
 * Reads the canonical hazard resource ID from a zone regardless of whether it was
 * created by TacticalMapModal (hazardId) or SessionMapPlanner/ModuleSessionsPanel (hazardResourceId / resourceId).
 */
export function getZoneHazardId(zone) {
  if (!zone) return '';
  return zone.hazardId || zone.hazardResourceId || zone.resourceId || '';
}

/**
 * Removes orphaned staging references (pins, check/hazard zones, props, and for maps
 * the entire map entry plus portals pointing to it) when a module resource is deleted.
 */
export function cleanupStagingForResource(resourceId, resourceType = '') {
  if (!resourceId) return { changedKeys: [] };
  const changedKeys = [];

  const pinsStore = loadMapPinsStore();
  let pinsChanged = false;
  if (resourceType === 'map' && Object.prototype.hasOwnProperty.call(pinsStore, resourceId)) {
    delete pinsStore[resourceId];
    pinsChanged = true;
  }
  Object.keys(pinsStore).forEach(mid => {
    const list = pinsStore[mid];
    if (!Array.isArray(list)) return;
    const next = list.filter(p => {
      if (p?.resourceId === resourceId) return false;
      if (resourceType === 'map' && p?.kind === 'portal' && p?.targetMapId === resourceId) return false;
      return true;
    });
    if (next.length !== list.length) {
      pinsStore[mid] = next;
      pinsChanged = true;
    }
  });
  if (pinsChanged) {
    saveMapPinsStore(pinsStore);
    changedKeys.push('pins');
  }

  const zonesStore = loadCheckZonesStore();
  let zonesChanged = false;
  if (resourceType === 'map' && Object.prototype.hasOwnProperty.call(zonesStore, resourceId)) {
    delete zonesStore[resourceId];
    zonesChanged = true;
  }
  Object.keys(zonesStore).forEach(mid => {
    const list = zonesStore[mid];
    if (!Array.isArray(list)) return;
    const next = list.filter(z => !(z?.zoneType === 'hazard' && getZoneHazardId(z) === resourceId));
    if (next.length !== list.length) {
      zonesStore[mid] = next;
      zonesChanged = true;
    }
  });
  if (zonesChanged) {
    saveCheckZonesStore(zonesStore);
    changedKeys.push('zones');
  }

  const propsStore = loadVttPropsStore();
  let propsChanged = false;
  if (resourceType === 'map' && Object.prototype.hasOwnProperty.call(propsStore, resourceId)) {
    delete propsStore[resourceId];
    propsChanged = true;
  }
  Object.keys(propsStore).forEach(mid => {
    const list = propsStore[mid];
    if (!Array.isArray(list)) return;
    const next = list.filter(pr => pr?.resourceId !== resourceId);
    if (next.length !== list.length) {
      propsStore[mid] = next;
      propsChanged = true;
    }
  });
  if (propsChanged) {
    saveVttPropsStore(propsStore);
    changedKeys.push('props');
  }

  if (resourceType === 'map') {
    const boardsStore = loadBoardsStore();
    if (Object.prototype.hasOwnProperty.call(boardsStore, resourceId)) {
      delete boardsStore[resourceId];
      saveBoardsStore(boardsStore);
      changedKeys.push('boards');
    }
    const layersStore = loadCellLayersStore();
    if (Object.prototype.hasOwnProperty.call(layersStore, resourceId)) {
      delete layersStore[resourceId];
      saveCellLayersStore(layersStore);
      changedKeys.push('layers');
    }
    const wallsStore = loadWallsStore();
    if (Object.prototype.hasOwnProperty.call(wallsStore, resourceId)) {
      delete wallsStore[resourceId];
      saveWallsStore(wallsStore);
      changedKeys.push('walls');
    }
  }

  if (changedKeys.length > 0) {
    notifyVttStoresUpdated({
      source: 'cleanup',
      mapId: resourceType === 'map' ? resourceId : null,
      keys: changedKeys,
    });
  }
  return { changedKeys };
}

/**
 * Removes orphaned container pins across all maps when a scene container is deleted.
 */
export function cleanupStagingForContainer(containerId) {
  if (!containerId) return false;
  const pinsStore = loadMapPinsStore();
  let changed = false;
  Object.keys(pinsStore).forEach(mid => {
    const list = pinsStore[mid];
    if (!Array.isArray(list)) return;
    const next = list.filter(p => p?.containerId !== containerId);
    if (next.length !== list.length) {
      pinsStore[mid] = next;
      changed = true;
    }
  });
  if (changed) {
    saveMapPinsStore(pinsStore);
    notifyVttStoresUpdated({ source: 'sessions', keys: ['pins'] });
  }
  return changed;
}

/**
 * Computes placement coverage for a single session scene/block across its assigned maps.
 */
export function computeScenePlacementStats(scene, mapIds = [], allStores = null, allResources = []) {
  const stores = allStores || readAllStagingStores();
  const placedCreatureIds = new Set();
  const placedResourceIds = new Set();
  const placedContainerIds = new Set();
  const placedCheckIds = new Set();
  const placedHazardIds = new Set();
  const portalTargetMapIds = new Set();
  let placedPropsCount = 0;

  (mapIds || []).forEach(mid => {
    if (!mid) return;
    const placements = stores.boards?.[mid] || {};
    Object.keys(placements).forEach(cid => placedCreatureIds.add(cid));

    const mapPins = Array.isArray(stores.pins?.[mid]) ? stores.pins[mid] : [];
    mapPins.forEach(p => {
      if (p?.resourceId) placedResourceIds.add(p.resourceId);
      if (p?.containerId) placedContainerIds.add(p.containerId);
      if (p?.kind === 'portal' && p?.targetMapId) portalTargetMapIds.add(p.targetMapId);
    });

    const mapZones = Array.isArray(stores.zones?.[mid]) ? stores.zones[mid] : [];
    mapZones.forEach(z => {
      if (z?.zoneType === 'hazard') {
        const hzId = getZoneHazardId(z);
        if (hzId) {
          placedHazardIds.add(hzId);
          placedResourceIds.add(hzId);
        }
      } else if (z?.checkId) {
        placedCheckIds.add(z.checkId);
      }
    });

    const mapProps = Array.isArray(stores.props?.[mid]) ? stores.props[mid] : [];
    placedPropsCount += mapProps.length;
    mapProps.forEach(pr => {
      if (pr?.resourceId) {
        placedResourceIds.add(pr.resourceId);
        if (pr.isHazardResource) placedHazardIds.add(pr.resourceId);
      }
    });
  });

  const creatureIds = Array.isArray(scene?.creatureIds) ? scene.creatureIds : [];
  const resById = new Map((allResources || []).map(r => [r.id, r]));
  const stageableResIds = (scene?.resourceIds || []).filter(rid => {
    const r = resById.get(rid);
    if (!r) return false;
    return r.type === 'item' || r.type === 'description' || r.type === 'hazard';
  });
  const containerIds = (scene?.containers || []).map(c => c.id);
  const checkIds = (scene?.checks || []).map(c => c.id);

  // Exclude items already inside a container that is placed on the map
  const itemIdsInContainers = new Set();
  (scene?.containers || []).forEach(c => {
    (c.itemIds || []).forEach(iid => itemIdsInContainers.add(iid));
  });
  const looseStageableResIds = stageableResIds.filter(rid => !itemIdsInContainers.has(rid));

  const total = creatureIds.length + looseStageableResIds.length + containerIds.length + checkIds.length;
  let placed = 0;
  creatureIds.forEach(cid => { if (placedCreatureIds.has(cid)) placed += 1; });
  looseStageableResIds.forEach(rid => { if (placedResourceIds.has(rid) || placedHazardIds.has(rid)) placed += 1; });
  containerIds.forEach(cid => { if (placedContainerIds.has(cid)) placed += 1; });
  checkIds.forEach(cid => { if (placedCheckIds.has(cid)) placed += 1; });

  return {
    total,
    placed,
    placedCreatureIds,
    placedResourceIds,
    placedContainerIds,
    placedCheckIds,
    placedHazardIds,
    portalTargetMapIds,
    placedPropsCount,
  };
}

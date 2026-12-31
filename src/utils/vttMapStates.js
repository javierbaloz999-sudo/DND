const MAP_STATES_STORAGE_KEY = 'dndTracker_VttMapStates_v1';

const EVENT_COLORS = [
  '#f59e0b',
  '#ef4444',
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fb923c',
];

const LAYER_LETTERS = 'BCDEFGHIJKLMNOPQRSTUVWXYZ';

export function loadAllMapStates() {
  try {
    const raw = localStorage.getItem(MAP_STATES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAllMapStates(store) {
  try {
    localStorage.setItem(MAP_STATES_STORAGE_KEY, JSON.stringify(store || {}));
  } catch {
    // ignore quota errors
  }
}

export function getMapState(mapId) {
  if (!mapId) return { layers: [], events: [] };
  const all = loadAllMapStates();
  const entry = all[mapId];
  if (!entry) return { layers: [], events: [] };

  // Auto-migrate legacy single `stateBImageId` into `layers[0]`
  let layers = Array.isArray(entry.layers) ? entry.layers : [];
  if (layers.length === 0 && entry.stateBImageId) {
    layers = [
      {
        id: 'layer-b',
        name: 'Capa B',
        imageId: entry.stateBImageId,
      },
    ];
  }

  const defaultLayerId = layers[0]?.id || '';
  const events = (Array.isArray(entry.events) ? entry.events : []).map(ev => ({
    ...ev,
    layerId: ev.layerId || defaultLayerId,
    cells: Array.isArray(ev.cells) ? ev.cells : [],
    active: Boolean(ev.active),
  }));

  return { layers, events };
}

export function saveMapState(mapId, state) {
  if (!mapId) return;
  const all = loadAllMapStates();
  const layers = Array.isArray(state?.layers) ? state.layers : [];
  const events = Array.isArray(state?.events) ? state.events : [];
  all[mapId] = { layers, events };
  saveAllMapStates(all);
}

export function createMapLayer(index = 0) {
  const letter = LAYER_LETTERS[index] || String(index + 2);
  return {
    id: `mlay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: `Capa ${letter}`,
    imageId: '',
  };
}

export function createMapEvent(index = 0, defaultLayerId = '') {
  return {
    id: `mevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Evento ${index + 1}`,
    layerId: defaultLayerId,
    cells: [],
    active: false,
    color: EVENT_COLORS[index % EVENT_COLORS.length],
  };
}

export function getLayerImageKey(mapId, layerId) {
  return `vttMapState_${mapId}_${layerId}`;
}

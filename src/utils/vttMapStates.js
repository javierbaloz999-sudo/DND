const MAP_STATES_STORAGE_KEY = 'dndTracker_VttMapStates_v1';

const EVENT_COLORS = [
  '#f59e0b',
  '#ef4444',
  '#38bdf8',
  '#a78bfa',
  '#34d399',
  '#fb923c',
];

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
  if (!mapId) return { stateBImageId: '', events: [] };
  const all = loadAllMapStates();
  const entry = all[mapId];
  return {
    stateBImageId: entry?.stateBImageId || '',
    events: Array.isArray(entry?.events) ? entry.events : [],
  };
}

export function saveMapState(mapId, state) {
  if (!mapId) return;
  const all = loadAllMapStates();
  all[mapId] = {
    stateBImageId: state?.stateBImageId || '',
    events: Array.isArray(state?.events) ? state.events : [],
  };
  saveAllMapStates(all);
}

export function createMapEvent(index = 0) {
  return {
    id: `mevt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Evento ${index + 1}`,
    cells: [],
    active: false,
    color: EVENT_COLORS[index % EVENT_COLORS.length],
  };
}

export function getStateBImageKey(mapId) {
  return `vttMapStateB_${mapId}`;
}

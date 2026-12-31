export const VTT_SHORTCUTS_STORAGE_KEY = 'dndTracker_VttShortcuts_v1';

export const VTT_SHORTCUT_DEFS = [
  { id: 'move',          label: 'Mover / Seleccionar',     defaultKey: 'v', group: 'Táctica' },
  { id: 'draw',          label: 'Anotaciones rápidas',     defaultKey: 'd', group: 'Táctica' },
  { id: 'measure',       label: 'Medir y Áreas',           defaultKey: 'r', group: 'Táctica' },
  { id: 'light',         label: 'Iluminación / Antorchas', defaultKey: 'i', group: 'Táctica' },
  { id: 'objects',       label: 'Objetos (Edición)',       defaultKey: 'x', group: 'Diseño' },
  { id: 'fog',           label: 'Niebla de guerra',        defaultKey: 'f', group: 'Diseño' },
  { id: 'terrain',       label: 'Terreno',                 defaultKey: 't', group: 'Diseño' },
  { id: 'walls',         label: 'Muros',                   defaultKey: 'b', group: 'Diseño' },
  { id: 'pin',           label: 'Pines narrativos',        defaultKey: 'p', group: 'Diseño' },
  { id: 'grid',          label: 'Ajustar cuadrícula',      defaultKey: 'g', group: 'Diseño' },
  { id: 'lock',          label: 'Bloquear / desbloq. mapa', defaultKey: 'l', group: 'Vista' },
  { id: 'toggleTerrain', label: 'Mostrar/ocultar terreno', defaultKey: 'c', group: 'Vista' },
  { id: 'toggleWalls',   label: 'Mostrar/ocultar muros',   defaultKey: 'o', group: 'Vista' },
  { id: 'centerParty',   label: 'Centrar en grupo',        defaultKey: 'h', group: 'Vista' },
];

export const DEFAULT_VTT_SHORTCUTS = Object.fromEntries(
  VTT_SHORTCUT_DEFS.map(d => [d.id, d.defaultKey])
);

export function loadVttShortcuts() {
  try {
    const raw = localStorage.getItem(VTT_SHORTCUTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VTT_SHORTCUTS };
    const parsed = JSON.parse(raw);
    const out = { ...DEFAULT_VTT_SHORTCUTS };
    if (parsed && typeof parsed === 'object') {
      for (const def of VTT_SHORTCUT_DEFS) {
        const v = parsed[def.id];
        if (typeof v === 'string' && v.trim().length === 1) {
          out[def.id] = v.trim().toLowerCase();
        }
      }
    }
    return out;
  } catch {
    return { ...DEFAULT_VTT_SHORTCUTS };
  }
}

export function saveVttShortcuts(nextShortcuts) {
  const safe = { ...DEFAULT_VTT_SHORTCUTS, ...nextShortcuts };
  try {
    localStorage.setItem(VTT_SHORTCUTS_STORAGE_KEY, JSON.stringify(safe));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dnd-vtt-shortcuts-updated', { detail: safe }));
    }
  } catch {
    // ignore storage quota
  }
  return safe;
}

export function resetVttShortcuts() {
  return saveVttShortcuts({ ...DEFAULT_VTT_SHORTCUTS });
}

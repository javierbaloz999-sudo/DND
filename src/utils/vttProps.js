const PROPS_STORAGE_KEY = 'dndTracker_VttProps_v1';

export const VTT_PROP_TYPES = [
  {
    id: 'powder_barrel',
    name: 'Barril de Pólvora',
    short: 'Pólvora',
    hp: 5,
    radiusFt: 15,
    diceExpr: '3d6',
    damageType: 'Fuego',
    saveAbility: 'dex',
    dc: 13,
    color: '#ef4444',
    bg: '#450a0a',
    icon: 'ph-fire',
    emoji: '🛢️',
    desc: 'Al explotar: 3d6 Fuego en radio 15 ft (CD 13 DES) y detona barriles cercanos.',
  },
  {
    id: 'oil_barrel',
    name: 'Barril de Aceite',
    short: 'Aceite',
    hp: 5,
    radiusFt: 10,
    diceExpr: '2d6',
    damageType: 'Fuego',
    saveAbility: 'dex',
    dc: 12,
    color: '#f59e0b',
    bg: '#451a03',
    icon: 'ph-drop',
    emoji: '🏺',
    desc: 'Al romperse: 2d6 Fuego en radio 10 ft y deja terreno difícil.',
    leavesDifficult: true,
  },
  {
    id: 'water_barrel',
    name: 'Barril de Agua',
    short: 'Agua',
    hp: 5,
    radiusFt: 10,
    diceExpr: '',
    damageType: 'Frío',
    saveAbility: 'dex',
    dc: 10,
    color: '#38bdf8',
    bg: '#0c2d48',
    icon: 'ph-waves',
    emoji: '💧',
    desc: 'Al romperse: empapa criaturas en 10 ft y deja charco de terreno difícil.',
    leavesDifficult: true,
  },
  {
    id: 'brazier',
    name: 'Brasero de Fuego',
    short: 'Brasero',
    hp: 8,
    radiusFt: 10,
    diceExpr: '2d6',
    damageType: 'Fuego',
    saveAbility: 'dex',
    dc: 12,
    color: '#fb923c',
    bg: '#431407',
    icon: 'ph-flame',
    emoji: '🔥',
    desc: 'Al volcarlo: 2d6 Fuego en radio 10 ft (CD 12 DES).',
  },
];

export const VTT_PROP_MAP = new Map(VTT_PROP_TYPES.map(p => [p.id, p]));

export function loadVttPropsStore() {
  try {
    const raw = localStorage.getItem(PROPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVttPropsStore(store) {
  try {
    localStorage.setItem(PROPS_STORAGE_KEY, JSON.stringify(store || {}));
  } catch {
    // ignore storage errors
  }
}

import { generateId } from './index.jsx';

const GENERAL_RESOURCES_KEY = 'dndTracker_GeneralResources';

export function loadGeneralCollection() {
  try {
    const raw = localStorage.getItem(GENERAL_RESOURCES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGeneralCollection(items) {
  try {
    localStorage.setItem(GENERAL_RESOURCES_KEY, JSON.stringify(items || []));
  } catch (err) {
    console.error('[generalResources] error saving collection:', err);
  }
}

export function addToGeneralCollection(resource) {
  const list = loadGeneralCollection();
  const now = Date.now();
  const entry = {
    type: 'description',
    subtype: 'place',
    title: '',
    content: '',
    imageUrl: '',
    localImageId: null,
    cr: '',
    ac: '',
    hp: '',
    monsterType: '',
    itemCategory: '',
    price: '',
    rarity: '',
    difficulty: 'medium',
    enemies: [],
    dmNotes: '',
    tags: '',
    ...resource,
    id: generateId(),
    sharedWith: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [entry, ...list];
  saveGeneralCollection(next);
  return { entry, list: next };
}

export function updateInGeneralCollection(id, fields) {
  const list = loadGeneralCollection();
  const next = list.map(item =>
    item.id !== id ? item : { ...item, ...fields, updatedAt: Date.now() }
  );
  saveGeneralCollection(next);
  return next;
}

export function removeFromGeneralCollection(id) {
  const list = loadGeneralCollection();
  const next = list.filter(item => item.id !== id);
  saveGeneralCollection(next);
  return next;
}

/**
 * Formats copper price (cp) from shopItems.js into a readable D&D coin string.
 */
export function formatCopperPrice(cp) {
  const n = Number(cp) || 0;
  if (n <= 0) return '';
  if (n >= 100 && n % 100 === 0) return `${n / 100} po`;
  if (n >= 10 && n % 10 === 0) return `${n / 10} pp`;
  return `${n} pc`;
}

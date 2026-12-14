// Persistent localStorage store for Homebrew Species (Races) and Classes.
import {
  FULL_CASTER_SLOTS,
  HALF_CASTER_SLOTS,
  WARLOCK_SLOTS,
} from '../constants/index.js';

const RACES_KEY = 'dndTracker_HomebrewRaces';
const CLASSES_KEY = 'dndTracker_HomebrewClasses';

export function loadHomebrewRaces() {
  try {
    const raw = localStorage.getItem(RACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHomebrewRaces(list) {
  try {
    localStorage.setItem(RACES_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch {
    // ignore storage quota errors
  }
}

export function loadHomebrewClasses() {
  try {
    const raw = localStorage.getItem(CLASSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHomebrewClasses(list) {
  try {
    localStorage.setItem(CLASSES_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch {
    // ignore storage quota errors
  }
}

export function getHomebrewClassByName(name) {
  if (!name) return null;
  const list = loadHomebrewClasses();
  return list.find(c => c.name === name) || null;
}

export function getHomebrewRaceByIdOrName(idOrName) {
  if (!idOrName) return null;
  const list = loadHomebrewRaces();
  return list.find(r => r.id === idOrName || r.name === idOrName) || null;
}

export function getHomebrewSubclassSpells(clsName, subclassName) {
  if (!clsName || !subclassName) return {};
  const hb = getHomebrewClassByName(clsName);
  if (!hb || !Array.isArray(hb.subclasses)) return {};
  const sc = hb.subclasses.find(s => s.name === subclassName);
  return sc?.spellsByLevel || {};
}

export function getHomebrewClassResources(hbClass, level = 1) {
  if (!hbClass || !hbClass.casterType || hbClass.casterType === 'none') return {};
  const lv = Math.max(1, Math.min(20, parseInt(level, 10) || 1));
  const idx = lv - 1;

  const buildSlots = (table, maxSlotLevel) => {
    const slots = table[idx] || [];
    const entries = {};
    for (let i = 0; i < maxSlotLevel; i++) {
      if ((slots[i] || 0) > 0) {
        entries[`slot${i + 1}`] = {
          label: `Espacios Nv.${i + 1}`,
          current: slots[i],
          max: slots[i],
          restType: 'long',
        };
      }
    }
    return entries;
  };

  if (hbClass.casterType === 'wizard') {
    const cantripsCount = lv >= 10 ? 5 : lv >= 4 ? 4 : 3;
    return {
      cantrips: { label: 'Trucos', current: cantripsCount, max: cantripsCount, restType: 'cantrip' },
      arcaneRecovery: { label: 'Rec. Arcana', current: 1, max: 1, restType: 'long' },
      ...buildSlots(FULL_CASTER_SLOTS, 9),
    };
  }
  if (hbClass.casterType === 'prepared_full' || hbClass.casterType === 'known_full' || hbClass.casterType === 'full') {
    const cantripsCount = lv >= 10 ? 4 : lv >= 4 ? 3 : 2;
    return {
      cantrips: { label: 'Trucos', current: cantripsCount, max: cantripsCount, restType: 'cantrip' },
      ...buildSlots(FULL_CASTER_SLOTS, 9),
    };
  }
  if (hbClass.casterType === 'half') {
    return {
      ...buildSlots(HALF_CASTER_SLOTS, 5),
    };
  }
  if (hbClass.casterType === 'pact') {
    const [ps, pl] = WARLOCK_SLOTS[idx] || [1, 1];
    const cantripsCount = lv >= 10 ? 4 : lv >= 4 ? 3 : 2;
    return {
      cantrips: { label: 'Trucos', current: cantripsCount, max: cantripsCount, restType: 'cantrip' },
      pactSlots: { label: `Pacto Nv.${pl}`, current: ps, max: ps, restType: 'short' },
      ...(lv >= 11 ? { mysticArcanum6: { label: 'Arcano Nv.6', current: 1, max: 1, restType: 'long' } } : {}),
      ...(lv >= 13 ? { mysticArcanum7: { label: 'Arcano Nv.7', current: 1, max: 1, restType: 'long' } } : {}),
      ...(lv >= 15 ? { mysticArcanum8: { label: 'Arcano Nv.8', current: 1, max: 1, restType: 'long' } } : {}),
      ...(lv >= 17 ? { mysticArcanum9: { label: 'Arcano Nv.9', current: 1, max: 1, restType: 'long' } } : {}),
    };
  }
  return {};
}

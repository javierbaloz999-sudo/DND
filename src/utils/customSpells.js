import spellsData from '../data/spells.json';
import { getHomebrewClassByName } from './homebrewStore.js';
import {
  PREPARED_SPELL_CLASSES,
  isPreparedCasterClass,
  getMaxCastableSpellLevel,
  getPreparedSpellLimit,
} from './spellSlotMath.js';

export {
  PREPARED_SPELL_CLASSES,
  isPreparedCasterClass,
  getMaxCastableSpellLevel,
  getPreparedSpellLimit,
};

const CUSTOM_SPELLS_KEY = 'dndTracker_CustomSpells';
export const CUSTOM_SPELLS_EVENT = 'dnd-custom-spells-changed';

export const normalizeSpellSearch = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function loadCustomSpells() {
  try {
    const raw = localStorage.getItem(CUSTOM_SPELLS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeCustomSpells(map) {
  try {
    localStorage.setItem(CUSTOM_SPELLS_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(CUSTOM_SPELLS_EVENT));
  } catch (err) {
    console.error('Error guardando conjuros propios:', err);
  }
}

export function saveCustomSpell(name, data, originalName = null) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return null;
  const current = loadCustomSpells();
  const next = { ...current };
  if (originalName && originalName !== cleanName) {
    delete next[originalName];
  }
  next[cleanName] = {
    level: Math.max(0, Math.min(9, parseInt(data.level, 10) || 0)),
    school: data.school || 'Evocación',
    castingTime: String(data.castingTime || '1 Acción').trim(),
    range: String(data.range || '').trim(),
    duration: String(data.duration || 'Instantáneo').trim(),
    components: String(data.components || 'V, S').trim(),
    description: String(data.description || '').trim(),
    higherLevels: String(data.higherLevels || '').trim(),
    damage: String(data.damage || '').trim(),
    savingThrow: String(data.savingThrow || '').trim(),
    attack: String(data.attack || '').trim(),
    areaOfEffect: String(data.areaOfEffect || '').trim(),
    nameAlt: String(data.nameAlt || '').trim(),
    classes: Array.isArray(data.classes) ? data.classes : [],
    concentration: Boolean(data.concentration),
    ritual: Boolean(data.ritual),
    source: 'Propio',
    isCustom: true,
  };
  writeCustomSpells(next);
  return { name: cleanName, data: next[cleanName] };
}

export function deleteCustomSpell(name) {
  const current = loadCustomSpells();
  if (!(name in current)) return current;
  const next = { ...current };
  delete next[name];
  writeCustomSpells(next);
  return next;
}

/**
 * Merges official spells.json with user-created custom spells (custom overrides on same name).
 */
export function getAllSpellsMap() {
  const custom = loadCustomSpells();
  if (Object.keys(custom).length === 0) return spellsData;
  return { ...spellsData, ...custom };
}

/**
 * Returns all leveled spells (1..maxSpellLevel) available to `cls` from official + custom spells.
 */
export function getClassAvailableSpells(cls, maxSpellLevel, spellsMap = null) {
  if (!cls || maxSpellLevel <= 0) return [];
  const source = spellsMap || getAllSpellsMap();
  const hb = getHomebrewClassByName(cls);
  const targetClasses = hb
    ? [cls, hb.spellListClass || 'Mago'].filter(Boolean)
    : [cls];
  return Object.entries(source)
    .filter(([, data]) => (
      data.level >= 1 &&
      data.level <= maxSpellLevel &&
      Array.isArray(data.classes) &&
      targetClasses.some(tc => data.classes.includes(tc))
    ))
    .sort((a, b) => (a[1].level - b[1].level) || a[0].localeCompare(b[0], 'es'));
}

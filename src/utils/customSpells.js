import spellsData from '../data/spells.json';
import {
  FULL_CASTER_SLOTS,
  HALF_CASTER_SLOTS,
  ARTIFICER_SLOTS,
  WARLOCK_SLOTS,
  CLASS_SPELL_ABILITY,
} from '../constants/index.js';

const CUSTOM_SPELLS_KEY = 'dndTracker_CustomSpells';
export const CUSTOM_SPELLS_EVENT = 'dnd-custom-spells-changed';

export const PREPARED_SPELL_CLASSES = ['Clérigo', 'Druida', 'Paladín', 'Artificiero'];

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

export function isPreparedCasterClass(cls) {
  return PREPARED_SPELL_CLASSES.includes(cls);
}

/**
 * Returns the maximum spell slot level castable by a class at `level` (0 if none yet).
 */
export function getMaxCastableSpellLevel(cls, level) {
  const idx = Math.max(0, Math.min(19, (parseInt(level, 10) || 1) - 1));
  let row = null;
  if (['Bardo', 'Clérigo', 'Druida', 'Hechicero', 'Mago'].includes(cls)) {
    row = FULL_CASTER_SLOTS[idx];
  } else if (['Paladín', 'Explorador'].includes(cls)) {
    row = HALF_CASTER_SLOTS[idx];
  } else if (cls === 'Artificiero') {
    row = ARTIFICER_SLOTS[idx];
  } else if (cls === 'Brujo') {
    return WARLOCK_SLOTS[idx]?.[1] ?? 0;
  }
  if (!row) return 0;
  let maxLv = 0;
  for (let i = 0; i < row.length; i++) {
    if (row[i] > 0) maxLv = i + 1;
  }
  return maxLv;
}

/**
 * Standard 5e prepared spell count guideline:
 * - Full prepared casters (Clérigo, Druida): max(1, abilityMod + level)
 * - Half prepared casters (Paladín, Artificiero): max(1, abilityMod + floor(level / 2))
 */
export function getPreparedSpellLimit(creature) {
  const cls = creature?.characterClass;
  if (!isPreparedCasterClass(cls)) return null;
  const lv = Math.max(1, Math.min(20, parseInt(creature?.characterLevel, 10) || 1));
  const ability = creature?.spellcastingAbility || CLASS_SPELL_ABILITY[cls] || '';
  const score = ability ? parseInt(creature?.stats?.[ability], 10) : NaN;
  const mod = Number.isNaN(score) ? 0 : Math.floor((score - 10) / 2);
  const halfCaster = cls === 'Paladín' || cls === 'Artificiero';
  const base = halfCaster ? Math.floor(lv / 2) : lv;
  return Math.max(1, mod + base);
}

/**
 * Returns all leveled spells (1..maxSpellLevel) available to `cls` from official + custom spells.
 */
export function getClassAvailableSpells(cls, maxSpellLevel, spellsMap = null) {
  if (!cls || maxSpellLevel <= 0) return [];
  const source = spellsMap || getAllSpellsMap();
  return Object.entries(source)
    .filter(([, data]) => (
      data.level >= 1 &&
      data.level <= maxSpellLevel &&
      Array.isArray(data.classes) &&
      data.classes.includes(cls)
    ))
    .sort((a, b) => (a[1].level - b[1].level) || a[0].localeCompare(b[0], 'es'));
}

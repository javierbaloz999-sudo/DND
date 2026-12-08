import {
  FULL_CASTER_SLOTS,
  HALF_CASTER_SLOTS,
  ARTIFICER_SLOTS,
  WARLOCK_SLOTS,
  CLASS_SPELL_ABILITY,
} from '../constants/index.js';

export const PREPARED_SPELL_CLASSES = ['Clérigo', 'Druida', 'Paladín', 'Artificiero'];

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

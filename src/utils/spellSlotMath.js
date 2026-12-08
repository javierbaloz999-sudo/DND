import {
  FULL_CASTER_SLOTS,
  HALF_CASTER_SLOTS,
  ARTIFICER_SLOTS,
  WARLOCK_SLOTS,
  CLASS_SPELL_ABILITY,
} from '../constants/index.js';

export const PREPARED_SPELL_CLASSES = ['Clérigo', 'Druida', 'Paladín', 'Artificiero'];

// Full list of classes that prepare spells (Wizard prepares from spellbook; others from full class list)
export const ALL_PREPARED_CLASSES = ['Clérigo', 'Druida', 'Mago', 'Paladín', 'Artificiero'];

export const CANTRIPS_BY_CLASS = {
  Mago:        [3,3,3,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5],
  Clérigo:     [3,3,3,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5],
  Hechicero:   [4,4,4,5,5,5,5,5,5,6,6,6,6,6,6,6,6,6,6,6],
  Bardo:       [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Druida:      [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Brujo:       [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Artificiero: [2,2,2,2,2,2,2,2,2,3,3,3,3,4,4,4,4,4,4,4],
};

export const KNOWN_SPELLS_BY_CLASS = {
  Bardo:      [4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22],
  Hechicero:  [2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15],
  Brujo:      [2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15],
  Explorador: [0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11],
};

const ABILITY_ES = { str: 'FUE', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR' };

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
 * Returns full D&D 5e class-dependent spell limits (cantrips, prepared/known cap,
 * formula explanation, and active spell slot resources).
 */
export function getClassSpellLimits(creature) {
  const cls = creature?.characterClass || '';
  const lv = Math.max(1, Math.min(20, parseInt(creature?.characterLevel, 10) || 1));
  const idx = lv - 1;

  const cantripsFromRes = creature?.classResources?.cantrips?.max;
  const cantripsMax = typeof cantripsFromRes === 'number' && cantripsFromRes > 0
    ? cantripsFromRes
    : (CANTRIPS_BY_CLASS[cls]?.[idx] ?? null);

  let mode = null;
  let spellsLimit = null;
  let limitLabel = '';
  let limitFormula = '';

  if (ALL_PREPARED_CLASSES.includes(cls)) {
    const ability = creature?.spellcastingAbility || CLASS_SPELL_ABILITY[cls] || '';
    const score = ability ? parseInt(creature?.stats?.[ability], 10) : NaN;
    const mod = Number.isNaN(score) ? 0 : Math.floor((score - 10) / 2);
    const halfCaster = cls === 'Paladín' || cls === 'Artificiero';
    const maxSlotLv = getMaxCastableSpellLevel(cls, lv);
    if (maxSlotLv > 0) {
      const base = halfCaster ? Math.floor(lv / 2) : lv;
      mode = 'prepared';
      spellsLimit = Math.max(1, mod + base);
      limitLabel = 'Preparados';
      const abLabel = ABILITY_ES[ability] || 'MOD';
      limitFormula = halfCaster
        ? `⌊Nv.${lv}/2⌋ (${base}) + ${abLabel} (${mod >= 0 ? `+${mod}` : mod})`
        : `Nv.${lv} (${base}) + ${abLabel} (${mod >= 0 ? `+${mod}` : mod})`;
    }
  } else if (KNOWN_SPELLS_BY_CLASS[cls]) {
    const cap = KNOWN_SPELLS_BY_CLASS[cls][idx];
    if (cap > 0) {
      mode = 'known';
      spellsLimit = cap;
      limitLabel = 'Conocidos';
      limitFormula = `Tabla de ${cls} (Nv.${lv})`;
    }
  }

  // Collect spell slots (slot1..slot9 + Warlock pactSlots) from classResources
  const resEntries = Object.entries(creature?.classResources || {});
  const slots = resEntries
    .filter(([k, r]) => /^slot\d+$/.test(k) && r && r.max > 0)
    .sort(([a], [b]) => parseInt(a.slice(4), 10) - parseInt(b.slice(4), 10))
    .map(([key, r]) => {
      const levelNum = parseInt(key.slice(4), 10);
      return {
        key,
        levelNum,
        label: `Nv.${levelNum}`,
        current: r.current ?? 0,
        max: r.max ?? 0,
        restType: r.restType || 'long',
      };
    });

  const pact = creature?.classResources?.pactSlots;
  if (pact && pact.max > 0) {
    const pactLv = WARLOCK_SLOTS[idx]?.[1] ?? 1;
    slots.push({
      key: 'pactSlots',
      levelNum: pactLv,
      label: `Pacto Nv.${pactLv}`,
      current: pact.current ?? 0,
      max: pact.max ?? 0,
      restType: pact.restType || 'short',
      isPact: true,
    });
  }

  return {
    cantripsMax,
    mode,
    spellsLimit,
    limitLabel,
    limitFormula,
    slots,
  };
}

import {
  FULL_CASTER_SLOTS,
  HALF_CASTER_SLOTS,
  ARTIFICER_SLOTS,
  WARLOCK_SLOTS,
  CLASS_SPELL_ABILITY,
} from '../constants/index.js';
import { getHomebrewClassByName } from './homebrewStore.js';

// D&D 2024: Clérigo, Druida, Paladín, Explorador y Artificiero preparan desde la lista completa de su clase
export const PREPARED_SPELL_CLASSES = ['Clérigo', 'Druida', 'Paladín', 'Explorador', 'Artificiero'];

export const CANTRIPS_BY_CLASS = {
  Mago:        [3,3,3,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5],
  Clérigo:     [3,3,3,4,4,4,4,4,4,5,5,5,5,5,5,5,5,5,5,5],
  Hechicero:   [4,4,4,5,5,5,5,5,5,6,6,6,6,6,6,6,6,6,6,6],
  Bardo:       [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Druida:      [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Brujo:       [2,2,2,3,3,3,3,3,3,4,4,4,4,4,4,4,4,4,4,4],
  Artificiero: [2,2,2,2,2,2,2,2,2,3,3,3,3,4,4,4,4,4,4,4],
};

// Official D&D 2024 PHB Prepared Spells tables (levels 1–20)
const FULL_PREPARED_2024 = [4,5,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22];
const HALF_PREPARED_2024 = [2,3,4,5,6,6,7,7,9,9,10,10,11,11,12,12,14,14,15,15];

export const PREPARED_SPELLS_2024 = {
  Clérigo:    FULL_PREPARED_2024,
  Druida:     FULL_PREPARED_2024,
  Mago:       FULL_PREPARED_2024,
  Bardo:      FULL_PREPARED_2024,
  Hechicero:  [2,4,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22],
  Brujo:      [2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15],
  Paladín:    HALF_PREPARED_2024,
  Explorador: HALF_PREPARED_2024,
};

const ABILITY_ES = { str: 'FUE', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR' };

export function isPreparedCasterClass(cls) {
  if (PREPARED_SPELL_CLASSES.includes(cls)) return true;
  const hb = getHomebrewClassByName(cls);
  return Boolean(hb && (hb.casterType === 'prepared_full' || hb.casterType === 'half'));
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
  } else {
    const hb = getHomebrewClassByName(cls);
    if (hb) {
      if (['wizard', 'prepared_full', 'known_full', 'full'].includes(hb.casterType)) {
        row = FULL_CASTER_SLOTS[idx];
      } else if (hb.casterType === 'half') {
        row = HALF_CASTER_SLOTS[idx];
      } else if (hb.casterType === 'pact') {
        return WARLOCK_SLOTS[idx]?.[1] ?? 0;
      }
    }
  }
  if (!row) return 0;
  let maxLv = 0;
  for (let i = 0; i < row.length; i++) {
    if (row[i] > 0) maxLv = i + 1;
  }
  return maxLv;
}

/**
 * D&D 2024 prepared spell cap:
 * - All 2024 core casters use their official fixed level table (`PREPARED_SPELLS_2024`).
 * - Artificer retains `max(1, INT mod + floor(level / 2))`.
 * - Homebrew casters follow their chosen casting style table.
 */
export function getPreparedSpellLimit(creature) {
  const cls = creature?.characterClass;
  if (!cls) return null;
  const lv = Math.max(1, Math.min(20, parseInt(creature?.characterLevel, 10) || 1));
  if (PREPARED_SPELLS_2024[cls]) {
    return PREPARED_SPELLS_2024[cls][lv - 1];
  }
  if (cls === 'Artificiero') {
    const ability = creature?.spellcastingAbility || CLASS_SPELL_ABILITY[cls] || 'int';
    const score = parseInt(creature?.stats?.[ability], 10);
    const mod = Number.isNaN(score) ? 0 : Math.floor((score - 10) / 2);
    return Math.max(1, mod + Math.floor(lv / 2));
  }
  const hb = getHomebrewClassByName(cls);
  if (hb && hb.casterType && hb.casterType !== 'none') {
    if (hb.casterType === 'half') return HALF_PREPARED_2024[lv - 1];
    if (hb.casterType === 'pact') return PREPARED_SPELLS_2024.Brujo[lv - 1];
    return FULL_PREPARED_2024[lv - 1];
  }
  return null;
}

/**
 * Returns full D&D 2024 class-dependent spell limits (cantrips, prepared cap,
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

  if (PREPARED_SPELLS_2024[cls]) {
    mode = 'prepared';
    spellsLimit = PREPARED_SPELLS_2024[cls][idx];
    limitLabel = 'Preparados';
    limitFormula = `Tabla 2024 de ${cls} (Nv.${lv})`;
  } else if (cls === 'Artificiero') {
    const ability = creature?.spellcastingAbility || CLASS_SPELL_ABILITY[cls] || 'int';
    const score = parseInt(creature?.stats?.[ability], 10);
    const mod = Number.isNaN(score) ? 0 : Math.floor((score - 10) / 2);
    const base = Math.floor(lv / 2);
    mode = 'prepared';
    spellsLimit = Math.max(1, mod + base);
    limitLabel = 'Preparados';
    const abLabel = ABILITY_ES[ability] || 'INT';
    limitFormula = `⌊Nv.${lv}/2⌋ (${base}) + ${abLabel} (${mod >= 0 ? `+${mod}` : mod})`;
  } else {
    const hb = getHomebrewClassByName(cls);
    if (hb && hb.casterType && hb.casterType !== 'none') {
      mode = (hb.casterType === 'prepared_full' || hb.casterType === 'half') ? 'prepared' : 'known';
      spellsLimit = hb.casterType === 'half'
        ? HALF_PREPARED_2024[idx]
        : hb.casterType === 'pact'
          ? PREPARED_SPELLS_2024.Brujo[idx]
          : FULL_PREPARED_2024[idx];
      limitLabel = mode === 'prepared' ? 'Preparados' : 'Conocidos';
      limitFormula = `Clase Homebrew ${cls} (Nv.${lv})`;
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

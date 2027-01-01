import { PROF_BONUS, DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { parseDamageFormula } from './dice.js';
import { getExhaustionPenalty } from './combatHelpers.js';

export const SPELL_ABILITY_LABELS = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

export const CLASS_DEFAULT_SPELL_ABILITY = {
  Mago: 'int',
  Artificiero: 'int',
  Clérigo: 'wis',
  Druida: 'wis',
  Explorador: 'wis',
  Bardo: 'cha',
  Brujo: 'cha',
  Hechicero: 'cha',
  Paladín: 'cha',
};

export const SAVE_STAT_ES = {
  STR: 'FUE', FUE: 'FUE', Fuerza: 'FUE',
  DEX: 'DES', DES: 'DES', Destreza: 'DES',
  CON: 'CON', Constitución: 'CON',
  INT: 'INT', Inteligencia: 'INT',
  WIS: 'SAB', SAB: 'SAB', Sabiduría: 'SAB',
  CHA: 'CAR', CAR: 'CAR', Carisma: 'CAR',
};

export const SPELL_DAMAGE_TYPE_ES = {
  Acid: 'Ácido',
  Bludgeoning: 'Contundente',
  Cold: 'Frío',
  Fire: 'Fuego',
  Force: 'Fuerza',
  Lightning: 'Relámpago',
  Necrotic: 'Necrótico',
  Piercing: 'Perforante',
  Poison: 'Veneno',
  Psychic: 'Psíquico',
  Radiant: 'Radiante',
  Slashing: 'Cortante',
  Thunder: 'Trueno',
  Healing: 'Curación',
};

export function formatSignedSpell(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

export function getCantripDiceMultiplier(characterLevel = 1) {
  const lv = Number(characterLevel) || 1;
  if (lv >= 17) return 4;
  if (lv >= 11) return 3;
  if (lv >= 5) return 2;
  return 1;
}

/**
 * Computes a creature's spellcasting profile (ability, mod, proficiency,
 * optional magic focus bonuses for attack/DC, final Spell Save DC & Spell Attack).
 */
export function getSpellcastingProfile(creature) {
  if (!creature) {
    return {
      ability: '',
      inferred: false,
      abilityLabel: '',
      pb: 2,
      mod: null,
      focusAtk: 0,
      focusDc: 0,
      spellDC: null,
      spellAtk: null,
      spellAtkDisplay: null,
      dcBreakdown: '',
      atkBreakdown: '',
    };
  }

  const explicitAbility = creature.spellcastingAbility || '';
  const normClass = String(creature.characterClass || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const matchedClassKey = !explicitAbility && normClass
    ? Object.keys(CLASS_DEFAULT_SPELL_ABILITY).find(
        k => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === normClass
      )
    : null;
  const inferredAbility = !explicitAbility && matchedClassKey
    ? CLASS_DEFAULT_SPELL_ABILITY[matchedClassKey]
    : '';
  const ability = explicitAbility || inferredAbility;
  const inferred = Boolean(!explicitAbility && inferredAbility);
  const abilityLabel = SPELL_ABILITY_LABELS[ability] || '';

  const parsedPb = parseInt(creature.profBonus, 10);
  const lv = Math.max(1, Math.min(20, parseInt(creature.characterLevel, 10) || 1));
  const pb = !Number.isNaN(parsedPb) && parsedPb > 0 ? parsedPb : (PROF_BONUS[lv - 1] ?? 2);
  const rawScore = ability ? parseInt(creature.stats?.[ability], 10) : NaN;
  const mod = !ability ? null : (Number.isNaN(rawScore) ? 0 : Math.floor((rawScore - 10) / 2));

  const focusAtk = parseInt(creature.spellFocusAtk, 10) || 0;
  const focusDc = parseInt(creature.spellFocusDc, 10) || 0;
  const exhPen = getExhaustionPenalty(creature);

  const spellDC = mod !== null ? 8 + pb + mod + focusDc : null;
  const spellAtk = mod !== null ? pb + mod + focusAtk - exhPen : null;
  const spellAtkDisplay = spellAtk !== null ? formatSignedSpell(spellAtk) : null;

  const dcParts = mod !== null ? [`8`, `+${pb} comp`, `${formatSignedSpell(mod)} ${abilityLabel}`] : [];
  if (mod !== null && focusDc !== 0) dcParts.push(`${formatSignedSpell(focusDc)} foco`);

  const atkParts = mod !== null ? [`+${pb} comp`, `${formatSignedSpell(mod)} ${abilityLabel}`] : [];
  if (mod !== null && focusAtk !== 0) atkParts.push(`${formatSignedSpell(focusAtk)} foco`);
  if (mod !== null && exhPen > 0) atkParts.push(`-${exhPen} agot`);

  return {
    ability,
    inferred,
    abilityLabel,
    pb,
    mod,
    focusAtk,
    focusDc,
    spellDC,
    spellAtk,
    spellAtkDisplay,
    dcBreakdown: dcParts.join(' '),
    atkBreakdown: atkParts.join(' '),
  };
}

function resolveDamageTypeEs(spellData) {
  const rawType = (spellData?.damageType || spellData?.damage || '')
    .replace(/\d+d\d+(?:\s*[+-]\s*\d+)?/gi, '')
    .replace(/\s*\(.*?\)/g, '')
    .trim();
  if (!rawType || rawType === 'Ninguno') return '';
  if (SPELL_DAMAGE_TYPE_ES[rawType]) return SPELL_DAMAGE_TYPE_ES[rawType];
  const matchedKey = Object.keys(DAMAGE_TYPE_STYLES).find(
    k => k.toLowerCase() === rawType.toLowerCase()
  );
  if (matchedKey) return matchedKey;
  if (/curaci[oó]n|healing/i.test(rawType)) return 'Curación';
  return rawType;
}

function isSpellHealing(spellData) {
  const raw = `${spellData?.damage || ''} ${spellData?.damageType || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return raw.includes('healing') || raw.includes('curacion');
}

function parseBaseDiceFromSpell(spellData) {
  const fromDamageField = String(spellData?.damage || '').match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (fromDamageField) {
    const count = parseInt(fromDamageField[1], 10);
    const sides = parseInt(fromDamageField[2], 10);
    const flat = fromDamageField[4]
      ? (fromDamageField[3] === '-' ? -parseInt(fromDamageField[4], 10) : parseInt(fromDamageField[4], 10))
      : 0;
    return { count, sides, flat };
  }

  const desc = String(spellData?.description || '');
  const fromDesc = desc.match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (fromDesc) {
    const count = parseInt(fromDesc[1], 10);
    const sides = parseInt(fromDesc[2], 10);
    const flat = fromDesc[4]
      ? (fromDesc[3] === '-' ? -parseInt(fromDesc[4], 10) : parseInt(fromDesc[4], 10))
      : 0;
    return { count, sides, flat };
  }
  return null;
}

function parseUpcastIncrement(higherLevelsText) {
  const txt = String(higherLevelsText || '');
  if (!txt) return null;
  const diceMatch = txt.match(/(\d+)d(\d+)/i);
  if (!diceMatch) return null;
  const perStepCount = parseInt(diceMatch[1], 10);
  const sides = parseInt(diceMatch[2], 10);
  const everyTwo = /cada dos niveles|cada 2 niveles|every two slot levels/i.test(txt);
  return { perStepCount, sides, stepLevels: everyTwo ? 2 : 1 };
}

/**
 * Computes full combat action data for a spell given the caster and optional
 * castLevel (for upcasting).
 */
export function computeSpellAction(spellName, spellData, creature, castLevel = null) {
  const profile = getSpellcastingProfile(creature);
  if (!spellData) {
    return {
      profile,
      isAttack: false,
      attackLabel: '',
      attackNotation: null,
      isSave: false,
      saveStat: '',
      saveDisplay: '',
      area: '',
      isHealing: false,
      hasRoll: false,
      rollNotation: null,
      formulaDisplay: '',
      damageType: '',
      damageComponents: null,
      scaledNote: '',
    };
  }

  const desc = String(spellData.description || '');
  const baseLevel = Number(spellData.level) || 0;
  const effectiveCastLevel = castLevel != null ? Math.max(baseLevel, Number(castLevel) || baseLevel) : baseLevel;

  // 1. Spell Attack detection
  const rawAttack = String(spellData.attack || '').trim();
  const textHasAttack = /ataque de conjuro|ataque con conjuro|ataque m[aá]gico|tirada de ataque/i.test(desc);
  const isAttack = Boolean((rawAttack && rawAttack !== 'Ninguno') || textHasAttack);
  const attackNotation = isAttack && profile.spellAtk !== null
    ? (profile.spellAtk >= 0 ? `1d20+${profile.spellAtk}` : `1d20${profile.spellAtk}`)
    : null;
  const attackLabel = isAttack
    ? (rawAttack && rawAttack !== 'Ninguno'
        ? rawAttack
        : (/cuerpo a cuerpo|melee/i.test(desc) ? 'Ataque cuerpo a cuerpo' : 'Ataque a distancia'))
    : '';

  // 2. Saving Throw detection
  const rawSave = String(spellData.savingThrow || '').trim();
  const saveStat = (rawSave && !/^ningun[ao]?$/i.test(rawSave))
    ? (SAVE_STAT_ES[rawSave] || rawSave.toUpperCase().slice(0, 3))
    : '';
  const isSave = Boolean(saveStat);
  const saveDisplay = isSave
    ? (profile.spellDC !== null ? `CD ${profile.spellDC} ${saveStat}` : `Sal. ${saveStat}`)
    : '';

  // 3. Area of effect
  const area = String(spellData.areaOfEffect || '').trim();

  // 4. Damage / Healing roll computation
  const healing = isSpellHealing(spellData);
  const damageType = resolveDamageTypeEs(spellData);
  const hasRealDamage = Boolean(
    (spellData.damage && spellData.damage !== 'Ninguno') ||
    (spellData.damageType && !['Utilidad', 'Abjuración'].includes(spellData.damageType))
  );
  const baseDice = hasRealDamage ? parseBaseDiceFromSpell(spellData) : null;

  let rollNotation = null;
  let formulaDisplay = '';
  let damageComponents = null;
  let scaledNote = '';

  if (baseDice) {
    let count = baseDice.count;
    const sides = baseDice.sides;
    let flat = baseDice.flat;
    let extraDiceText = '';

    // Automatic cantrip scaling by character level (1 / 5 / 11 / 17)
    if (baseLevel === 0) {
      const charLv = Number(creature?.characterLevel) || 1;
      const mult = getCantripDiceMultiplier(charLv);
      const mentionsCantripScale = /nivel 5|5\.?º nivel|quinto nivel|aumenta en \d+d\d+|aumenta a \d+d\d+|when you reach 5th level/i.test(desc);
      if (mult > 1 && mentionsCantripScale) {
        count = baseDice.count * mult;
        scaledNote = `Truco Nv.${charLv}`;
      }
    }

    // Automatic upcasting when cast with a higher slot
    if (baseLevel >= 1 && effectiveCastLevel > baseLevel) {
      const up = parseUpcastIncrement(spellData.higherLevels);
      if (up) {
        const steps = Math.floor((effectiveCastLevel - baseLevel) / up.stepLevels);
        if (steps > 0) {
          if (up.sides === sides) {
            count += up.perStepCount * steps;
          } else {
            extraDiceText = `+${up.perStepCount * steps}d${up.sides}`;
          }
          scaledNote = `Nv.${effectiveCastLevel}`;
        }
      }
    }

    // Automatic +MOD on healing spells (and explicit "+ tu modificador" spells)
    const addsCastMod = (healing && /modificador/i.test(desc)) ||
      /\+\s*tu modificador por (?:habilidad|caracter[ií]stica) de lanzamiento/i.test(desc);
    if (addsCastMod && profile.mod !== null && profile.mod !== 0) {
      flat += profile.mod;
    }

    const flatStr = flat !== 0 ? formatSignedSpell(flat) : '';
    rollNotation = `${count}d${sides}${extraDiceText}${flatStr}`;
    formulaDisplay = damageType && damageType !== 'Utilidad' && damageType !== 'Abjuración'
      ? `${rollNotation} ${damageType}`
      : rollNotation;

    if (!healing && damageType && DAMAGE_TYPE_STYLES[damageType]) {
      damageComponents = parseDamageFormula(`${rollNotation} ${damageType}`);
    }
  }

  return {
    profile,
    isAttack,
    attackLabel,
    attackNotation,
    isSave,
    saveStat,
    saveDisplay,
    area,
    isHealing: healing,
    hasRoll: Boolean(rollNotation),
    rollNotation,
    formulaDisplay,
    damageType,
    damageComponents,
    scaledNote,
  };
}

const SAVE_STAT_TO_KEY = {
  fue: 'str', str: 'str', fuerza: 'str',
  des: 'dex', dex: 'dex', destreza: 'dex',
  con: 'con', constitucion: 'con', constitución: 'con',
  int: 'int', inteligencia: 'int',
  sab: 'wis', wis: 'wis', sabiduria: 'wis', sabiduría: 'wis',
  car: 'cha', cha: 'cha', carisma: 'cha',
};

export function normalizeSaveAbilityKey(saveStat) {
  const clean = String(saveStat || '').trim().toLowerCase();
  return SAVE_STAT_TO_KEY[clean] || 'none';
}

/**
 * Parses a spell's `areaOfEffect` string (e.g. "Esfera 20 ft", "Cono 15 ft", "Linea 100 ft",
 * "Cubo 15 ft", "Cilindro 40 ft") into a VTT area tool shape and size in feet.
 */
export function parseSpellAreaOfEffect(areaStr) {
  const raw = String(areaStr || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const numMatch = low.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  let sizeFt = parseFloat(numMatch[1]);
  if (!Number.isFinite(sizeFt) || sizeFt <= 0) return null;
  if (/\bm\b|metro/.test(low)) {
    sizeFt = Math.round(sizeFt * 3.28084);
  }
  let kind = null;
  if (/esfera|cilindro|radio|circulo|sphere|cylinder|radius/.test(low)) kind = 'circle';
  else if (/cono|cone/.test(low)) kind = 'cone';
  else if (/cubo|cuadrado|cube|square/.test(low)) kind = 'cube';
  else if (/linea|rayo|line|ray/.test(low)) kind = 'ray';
  if (!kind) return null;
  return { kind, sizeFt, label: raw };
}

/**
 * Parses a spell's `range` string into feet:
 *  - "Uno mismo" / "Personal" / "Self" -> 0 (originates at caster)
 *  - "Toque" / "Touch" -> 5
 *  - "150 ft" / "1,000 ft" -> 150 / 1000
 *  - "18 m" -> 60
 *  - Unlimited / Vista / unknown -> null
 */
export function parseSpellRangeFt(rangeStr) {
  const raw = String(rangeStr || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/uno mismo|personal|self/.test(low)) return 0;
  if (/toque|touch/.test(low)) return 5;
  const cleaned = low.replace(/,/g, '');
  const m = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  let val = parseFloat(m[1]);
  if (!Number.isFinite(val) || val < 0) return null;
  if (/milla|mile/.test(low)) return Math.round(val * 5280);
  if (/\bm\b|metro/.test(low)) return Math.round(val * 3.28084);
  return Math.round(val);
}

/**
 * Classifies how a spell selects targets on the VTT map and resolves its effects.
 * Handles single-target healing/attacks/saves, repeatable multi-projectile spells
 * (Magic Missile, Scorching Ray, Eldritch Blast), and N-creature spells (Bless, Bane, etc.).
 */
export function parseSpellTargeting(spellName, spellData, creature, castLevel = null) {
  const action = computeSpellAction(spellName, spellData, creature, castLevel);
  const parsedArea = action.area ? parseSpellAreaOfEffect(action.area) : null;
  const rangeFt = parseSpellRangeFt(spellData?.range);
  const baseLevel = Number(spellData?.level) || 0;
  const effectiveCastLevel = castLevel != null ? Math.max(baseLevel, Number(castLevel) || baseLevel) : baseLevel;
  const extraLevels = baseLevel >= 1 ? Math.max(0, effectiveCastLevel - baseLevel) : 0;

  const normName = String(spellData?.name || spellName || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  const desc = String(spellData?.description || '');
  const higher = String(spellData?.higherLevels || '');
  const isBuff = /buff|warding|protecci[oó]n/i.test(String(spellData?.damage || ''));

  // 1. Area of Effect spells keep their dedicated AoE template flow
  if (parsedArea) {
    return {
      mode: 'aoe',
      maxTargets: 0,
      repeatable: false,
      autoHit: false,
      ignoreWalls: false,
      isHealing: action.isHealing,
      isAttack: action.isAttack,
      isSave: action.isSave,
      isBuff,
      perHitDice: action.rollNotation || '',
      damageType: action.damageType || '',
      projectileLabel: 'objetivo',
      rangeFt,
      action,
      parsedArea,
    };
  }

  // 2. Iconic repeatable multi-projectile spells
  if (/proyectil magico|magic missile/.test(normName)) {
    return {
      mode: 'projectiles',
      maxTargets: 3 + extraLevels,
      repeatable: true,
      autoHit: true,       // Never misses
      ignoreWalls: true,   // Bends around walls/cover
      isHealing: false,
      isAttack: false,
      isSave: false,
      isBuff: false,
      perHitDice: '1d4+1',
      damageType: 'Fuerza',
      projectileLabel: 'dardo',
      rangeFt: rangeFt ?? 120,
      action,
      parsedArea: null,
    };
  }

  if (/rayo abrasador|scorching ray/.test(normName)) {
    return {
      mode: 'projectiles',
      maxTargets: 3 + extraLevels,
      repeatable: true,
      autoHit: false,
      ignoreWalls: false,
      isHealing: false,
      isAttack: true,
      isSave: false,
      isBuff: false,
      perHitDice: '2d6',
      damageType: 'Fuego',
      projectileLabel: 'rayo',
      rangeFt: rangeFt ?? 120,
      action,
      parsedArea: null,
    };
  }

  if (/descarga sobrenatural|eldritch blast/.test(normName)) {
    const beams = getCantripDiceMultiplier(creature?.characterLevel || 1);
    return {
      mode: beams > 1 ? 'projectiles' : 'single',
      maxTargets: beams,
      repeatable: beams > 1,
      autoHit: false,
      ignoreWalls: false,
      isHealing: false,
      isAttack: true,
      isSave: false,
      isBuff: false,
      perHitDice: '1d10',
      damageType: 'Fuerza',
      projectileLabel: 'rayo',
      rangeFt: rangeFt ?? 120,
      action,
      parsedArea: null,
    };
  }

  // 3. Self-only spells (no target picking needed)
  if (rangeFt === 0) {
    return {
      mode: 'self',
      maxTargets: 1,
      repeatable: false,
      autoHit: true,
      ignoreWalls: true,
      isHealing: action.isHealing,
      isAttack: action.isAttack,
      isSave: action.isSave,
      isBuff,
      perHitDice: action.rollNotation || '',
      damageType: action.damageType || '',
      projectileLabel: 'objetivo',
      rangeFt: 0,
      action,
      parsedArea: null,
    };
  }

  // 4. Multi-creature distinct target spells (Bless, Bane, upcast Hold Person / Charm Person / Fly / Invisibility)
  const upcastAddsCreature = /criatura adicional|objetivo adicional|additional creature|additional target/i.test(higher);
  let baseCount = 1;
  if (/hasta tres criaturas|up to three creatures/i.test(desc)) baseCount = 3;
  else if (/hasta dos criaturas|up to two creatures/i.test(desc)) baseCount = 2;
  else if (/hasta cuatro criaturas|up to four creatures/i.test(desc)) baseCount = 4;
  else if (/hasta cinco criaturas|up to five creatures/i.test(desc)) baseCount = 5;
  else if (/hasta seis criaturas|up to six creatures/i.test(desc)) baseCount = 6;

  const maxTargets = baseCount + (upcastAddsCreature ? extraLevels : 0);

  if (maxTargets > 1) {
    return {
      mode: 'multi',
      maxTargets,
      repeatable: false,
      autoHit: !action.isAttack && !action.isSave,
      ignoreWalls: false,
      isHealing: action.isHealing,
      isAttack: action.isAttack,
      isSave: action.isSave,
      isBuff,
      perHitDice: action.rollNotation || '',
      damageType: action.damageType || '',
      projectileLabel: 'objetivo',
      rangeFt,
      action,
      parsedArea: null,
    };
  }

  // 5. Standard single-target spell (Cure Wounds, Healing Word, Fire Bolt, Ray of Frost, Sacred Flame, Shield of Faith, etc.)
  return {
    mode: 'single',
    maxTargets: 1,
    repeatable: false,
    autoHit: !action.isAttack && !action.isSave,
    ignoreWalls: false,
    isHealing: action.isHealing,
    isAttack: action.isAttack,
    isSave: action.isSave,
    isBuff,
    perHitDice: action.rollNotation || '',
    damageType: action.damageType || '',
    projectileLabel: 'objetivo',
    rangeFt,
    action,
    parsedArea: null,
  };
}

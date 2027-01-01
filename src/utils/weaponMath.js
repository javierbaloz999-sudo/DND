import { PROF_BONUS } from '../constants/index.js';
import { parseDamageFormula } from './dice.js';

export const STAT_LABELS = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

export const FIGHTING_STYLES = [
  {
    id: 'archery',
    label: 'Arquería',
    shortBonus: '+2 Atq dist.',
    desc: 'Ganas un bonificador de +2 a las tiradas de ataque que hagas con armas a distancia. (Se suma automáticamente a tus armas a distancia).',
    auto: true,
  },
  {
    id: 'dueling',
    label: 'Duelista',
    shortBonus: '+2 Daño 1M',
    desc: 'Cuando empuñas un arma cuerpo a cuerpo en una sola mano y ninguna otra arma, ganas +2 a las tiradas de daño con ella. (Se suma automáticamente a armas CaC a una mano).',
    auto: true,
  },
  {
    id: 'thrown',
    label: 'Arrojadizas',
    shortBonus: '+2 Daño arr.',
    desc: 'Ganas +2 a las tiradas de daño con ataques a distancia usando armas arrojadizas (Daga, Jabalina, Hacha de mano, Lanza, Tridente, Dardo, Martillo ligero).',
    auto: true,
  },
  {
    id: 'unarmed',
    label: 'Desarmado',
    shortBonus: '1d6 / 1d8',
    desc: 'Tus ataques sin armas hacen 1d6 + FUE de daño contundente (o 1d8 si no llevas armas ni escudo). (Mejora automáticamente el dado de Ataque sin armas).',
    auto: true,
  },
  {
    id: 'defense',
    label: 'Defensa',
    shortBonus: '+1 CA',
    desc: 'Mientras lleves puesta una armadura, ganas un bonificador de +1 a la Clase de Armadura.',
    auto: false,
  },
  {
    id: 'two_weapon',
    label: 'Dos Armas',
    shortBonus: '+MOD 2ª mano',
    desc: 'Al combatir con dos armas, puedes sumar tu modificador de característica al daño del ataque con la mano secundaria.',
    auto: false,
  },
  {
    id: 'great_weapon',
    label: 'A Dos Manos',
    shortBonus: 'Repite 1–2',
    desc: 'Al tirar daño con un arma cuerpo a cuerpo a dos manos, puedes repetir los 1 y 2 (2014) o tratarlos como 3 (2024).',
    auto: false,
  },
  {
    id: 'blind_fighting',
    label: 'Lucha a Ciegas',
    shortBonus: 'Vista ciega 10ft',
    desc: 'Tienes vista ciega con un alcance de 10 pies.',
    auto: false,
  },
  {
    id: 'interception',
    label: 'Intercepción',
    shortBonus: '−1d10+PB',
    desc: 'Como reacción, reduces en 1d10 + Bonificador de Competencia el daño que reciba un aliado a 5 pies.',
    auto: false,
  },
  {
    id: 'protection',
    label: 'Protección',
    shortBonus: 'Desv. aliado',
    desc: 'Con escudo, usas tu reacción para imponer desventaja al ataque contra un aliado a 5 pies.',
    auto: false,
  },
];

export function classHasNativeFightingStyle(cls, subclass = '') {
  if (['Guerrero', 'Paladín', 'Explorador'].includes(cls)) return true;
  if (cls === 'Bardo' && subclass === 'Espadas') return true;
  return false;
}

const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const FINESSE_RE   = /\b(daga|espada corta|estoque|rapina|cimitarra|latigo|dardo|dagger|shortsword|short sword|rapier|scimitar|whip|dart|elven dueling|dirk|knife)\b/;
const RANGED_RE    = /\b(arco|ballesta|honda|resortera|cerbatana|pistola|mosquete|arcabuz|trabuco|revolver|rifle|bow|shortbow|longbow|crossbow|sling|blowgun|pistol|musket|arquebus|blunderbuss|trebuchet)\b/;
const CROSSBOW_RE  = /\b(ballesta|crossbow)\b/;
const FIREARM_RE   = /\b(pistola|mosquete|arcabuz|trabuco|revolver|rifle|pistol|musket|arquebus|blunderbuss)\b/;
const TWO_HAND_RE  = /\b(espadon|mandoble|greatsword|gran hacha|greataxe|double axe|gran mazo|maul|alabarda|halberd|guja|glaive|pica|pike|greatclub|lanza de guerra|lance)\b/;
const THROWN_RE    = /\b(daga|dagger|jabalina|javelin|hacha de mano|handaxe|hand axe|lanza|spear|tridente|trident|martillo ligero|light hammer|dardo|dart)\b/;
const UNARMED_RE   = /\b(sin armas|unarmed|puno|punetazo|fist)\b/;

export function inferWeaponCategory(weapon, fallbackCategory = null) {
  if (weapon?.category === 'ranged' || weapon?.category === 'melee') return weapon.category;
  if (fallbackCategory === 'ranged' || fallbackCategory === 'melee') return fallbackCategory;
  if (RANGED_RE.test(normalize(weapon?.name))) return 'ranged';
  // Long range notation like "80/320", "150/600 ft", "100/400" indicates a ranged weapon
  const rangeMatch = String(weapon?.range || '').match(/(\d+)\s*\/\s*(\d+)/);
  if (rangeMatch && parseInt(rangeMatch[2], 10) >= 120) return 'ranged';
  return 'melee';
}

export function isFinesseWeapon(name) {
  return FINESSE_RE.test(normalize(name));
}

export function isTwoHandedWeapon(name) {
  return TWO_HAND_RE.test(normalize(name));
}

export function isThrownWeapon(name) {
  return THROWN_RE.test(normalize(name));
}

export function isUnarmedStrike(name) {
  return UNARMED_RE.test(normalize(name));
}

export function isMonkClass(creature) {
  return /monje|monk/i.test(String(creature?.characterClass || ''));
}

export function getMonkMartialArtsDie(level = 1) {
  const lv = Math.max(1, parseInt(level, 10) || 1);
  if (lv >= 17) return '1d12';
  if (lv >= 11) return '1d10';
  if (lv >= 5) return '1d8';
  return '1d6';
}

export function getStatMod(creature, statKey) {
  if (!creature?.stats || !statKey) return null;
  const raw = creature.stats[statKey];
  if (raw === '' || raw === null || raw === undefined) return null;
  const score = parseInt(raw, 10);
  if (Number.isNaN(score)) return null;
  return Math.floor((score - 10) / 2);
}

export function getCreatureProfBonus(creature) {
  if (creature?.profBonus !== undefined && creature?.profBonus !== null && creature.profBonus !== '') {
    const n = parseInt(creature.profBonus, 10);
    if (!Number.isNaN(n)) return n;
  }
  const lv = Math.max(1, Math.min(20, parseInt(creature?.characterLevel, 10) || 1));
  return PROF_BONUS[lv - 1] ?? 2;
}

/**
 * Picks the default ability score for a weapon (FUE for melee, DES for ranged,
 * higher of FUE/DES for finesse weapons).
 */
export function inferWeaponHitStat(weapon, creature, fallbackCategory = 'melee') {
  if (weapon?.hitStat) return weapon.hitStat;
  const cat = weapon?.category || fallbackCategory || 'melee';
  if (cat === 'ranged') return 'dex';
  const isMonkWeapon = isMonkClass(creature) && (
    isUnarmedStrike(weapon?.name) || normalize(weapon?.proficiency) === 'simple'
  );
  if (isFinesseWeapon(weapon?.name) || isMonkWeapon) {
    const strMod = getStatMod(creature, 'str');
    const dexMod = getStatMod(creature, 'dex');
    if (strMod !== null && dexMod !== null) return dexMod >= strMod ? 'dex' : 'str';
    if (dexMod !== null) return 'dex';
    if (strMod !== null) return 'str';
    return 'dex';
  }
  return 'str';
}

/**
 * Checks whether a creature is proficient with a weapon based on `creature.weaponProf`
 * (or explicit `weapon.hitProficient` override).
 */
export function inferWeaponProficient(weapon, creature, fallbackProficiency = 'martial') {
  if (typeof weapon?.hitProficient === 'boolean') return weapon.hitProficient;
  const profs = Array.isArray(creature?.weaponProf) ? creature.weaponProf : [];
  if (profs.length === 0) return creature?.type !== 'player';
  const normProfs = profs.map(normalize);
  const hasProf = (needle) => normProfs.some(p => p.includes(needle));
  const name = normalize(weapon?.name);
  if (CROSSBOW_RE.test(name) && hasProf('ballesta')) return true;
  if (FIREARM_RE.test(name) && hasProf('fuego')) return true;
  const req = normalize(weapon?.proficiency || fallbackProficiency || 'martial');
  if (req === 'simple' || req.includes('simple')) return hasProf('simple');
  return hasProf('marcial') || hasProf('martial');
}

export function formatSigned(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

/**
 * Computes effective attack bonus and effective damage formula/components for a weapon,
 * combining Ability Modifier + Proficiency Bonus + Weapon Magic Bonus (+1/+2/+3)
 * + active Class Fighting Styles (Archery, Dueling, Thrown, Unarmed) + optional Extra Atk/Dmg.
 */
export function computeWeaponRolls(weapon, creature, { fallbackCategory = null, fallbackProficiency = 'martial' } = {}) {
  const pb = getCreatureProfBonus(creature);
  const magicBonus = parseInt(weapon?.magicBonus, 10) || 0;
  const extraAtk   = parseInt(weapon?.extraAtk, 10) || 0;
  const extraDmgManual = parseInt(weapon?.extraDmg, 10) || 0;
  const hasManualHit = weapon?.hit !== '' && weapon?.hit !== null && weapon?.hit !== undefined;
  const category = inferWeaponCategory(weapon, fallbackCategory);
  const statKey = inferWeaponHitStat(weapon, creature, category);
  const statMod = getStatMod(creature, statKey);
  const proficient = inferWeaponProficient(weapon, creature, fallbackProficiency);
  const addModToDmg = weapon?.addModToDmg !== false;

  // ── Active Class Fighting Styles affecting this weapon ────────────────────
  const styles = Array.isArray(creature?.fightingStyles) ? creature.fightingStyles : [];
  let styleAtkBonus = 0;
  let styleDmgBonus = 0;
  const activeStyleBadges = [];
  const unarmed = isUnarmedStrike(weapon?.name);
  const twoHanded = isTwoHandedWeapon(weapon?.name);
  const thrown = isThrownWeapon(weapon?.name);

  if (styles.includes('archery') && category === 'ranged') {
    styleAtkBonus += 2;
    activeStyleBadges.push('Arquería +2 Atq');
  }
  if (styles.includes('dueling') && category === 'melee' && !twoHanded && !unarmed) {
    styleDmgBonus += 2;
    activeStyleBadges.push('Duelista +2 Daño');
  } else if (styles.includes('thrown') && thrown) {
    styleDmgBonus += 2;
    activeStyleBadges.push('Arrojadizas +2 Daño');
  }
  const monkUnarmedDie = (isMonkClass(creature) && unarmed)
    ? getMonkMartialArtsDie(creature?.characterLevel)
    : null;
  const boostUnarmedDie = !monkUnarmedDie && styles.includes('unarmed') && unarmed;
  if (monkUnarmedDie) {
    activeStyleBadges.push(`Artes Marciales ${monkUnarmedDie}`);
  } else if (boostUnarmedDie) {
    activeStyleBadges.push('Desarmado 1d6');
  }

  // ── Attack Bonus ──────────────────────────────────────────────────────────
  let hitTotal = null;
  let isAutoHit = false;
  let hitBreakdown = '';

  if (hasManualHit) {
    const parsedManual = parseInt(String(weapon.hit).trim().replace('+', ''), 10);
    if (!Number.isNaN(parsedManual)) {
      const applyStyleOnManual = creature?.type === 'player' ? styleAtkBonus : 0;
      hitTotal = parsedManual + magicBonus + extraAtk + applyStyleOnManual;
      const parts = [`Manual ${formatSigned(parsedManual)}`];
      if (applyStyleOnManual !== 0) parts.push(`Arquería ${formatSigned(applyStyleOnManual)}`);
      if (magicBonus !== 0) parts.push(`Arma ${formatSigned(magicBonus)}`);
      if (extraAtk !== 0) parts.push(`Extra ${formatSigned(extraAtk)}`);
      hitBreakdown = parts.join(' · ');
    }
  } else if (statMod !== null) {
    isAutoHit = true;
    hitTotal = statMod + (proficient ? pb : 0) + magicBonus + styleAtkBonus + extraAtk;
    const parts = [`${STAT_LABELS[statKey] || statKey.toUpperCase()} ${formatSigned(statMod)}`];
    if (proficient) parts.push(`Comp. +${pb}`);
    if (styleAtkBonus !== 0) parts.push(`Arquería ${formatSigned(styleAtkBonus)}`);
    if (magicBonus !== 0) parts.push(`Arma ${formatSigned(magicBonus)}`);
    if (extraAtk !== 0) parts.push(`Extra ${formatSigned(extraAtk)}`);
    hitBreakdown = parts.join(' · ');
  } else if (magicBonus !== 0 || styleAtkBonus !== 0 || extraAtk !== 0) {
    isAutoHit = true;
    hitTotal = magicBonus + styleAtkBonus + extraAtk;
    const parts = [];
    if (styleAtkBonus !== 0) parts.push(`Arquería ${formatSigned(styleAtkBonus)}`);
    if (magicBonus !== 0) parts.push(`Arma ${formatSigned(magicBonus)}`);
    if (extraAtk !== 0) parts.push(`Extra ${formatSigned(extraAtk)}`);
    hitBreakdown = parts.join(' · ');
  }

  const applyStyleOnManual = hasManualHit && creature?.type === 'player' ? styleAtkBonus : 0;
  const hitDisplay = hasManualHit && magicBonus === 0 && extraAtk === 0 && applyStyleOnManual === 0
    ? String(weapon.hit).trim()
    : (hitTotal !== null ? formatSigned(hitTotal) : '');

  // ── Damage Formula ────────────────────────────────────────────────────────
  let rawDmg = String(weapon?.dmg || '').trim();
  if (monkUnarmedDie && /^(?:1|1d4)(\s*\+\s*MOD)?\b/i.test(rawDmg)) {
    rawDmg = rawDmg.replace(/^(?:1d4|1)\b/i, monkUnarmedDie);
  } else if (boostUnarmedDie && /^1(\s*\+\s*MOD)?\b/i.test(rawDmg)) {
    rawDmg = rawDmg.replace(/^1\b/, '1d6');
  }

  const usesModPlaceholder = /\bMOD\b/i.test(rawDmg);
  if (usesModPlaceholder) {
    const modTotal = (addModToDmg && statMod !== null ? statMod : 0) + magicBonus + styleDmgBonus + extraDmgManual;
    rawDmg = rawDmg.replace(/\+?\s*MOD\b/gi, modTotal === 0 ? '' : formatSigned(modTotal)).trim();
  }

  const baseComps = parseDamageFormula(rawDmg);
  const firstDiceComp = baseComps.find(c => c.dice);
  const firstAlreadyHasMod = Boolean(firstDiceComp && firstDiceComp.mod && parseInt(firstDiceComp.mod, 10) !== 0);
  const isPrebakedStatblock = hasManualHit && firstAlreadyHasMod && !weapon?.hitStat;

  let extraDmg = 0;
  const dmgBreakdownParts = [];
  if (!usesModPlaceholder) {
    if (!isPrebakedStatblock && addModToDmg && statMod !== null && statMod !== 0 && !firstAlreadyHasMod) {
      extraDmg += statMod;
      dmgBreakdownParts.push(`${STAT_LABELS[statKey]} ${formatSigned(statMod)}`);
    }
    if (!isPrebakedStatblock && styleDmgBonus !== 0) {
      extraDmg += styleDmgBonus;
      dmgBreakdownParts.push(styles.includes('dueling') && !twoHanded && !unarmed && category === 'melee'
        ? `Duelista ${formatSigned(styleDmgBonus)}`
        : `Arrojadizas ${formatSigned(styleDmgBonus)}`);
    }
    if (magicBonus !== 0) {
      extraDmg += magicBonus;
      dmgBreakdownParts.push(`Arma ${formatSigned(magicBonus)}`);
    }
    if (extraDmgManual !== 0) {
      extraDmg += extraDmgManual;
      dmgBreakdownParts.push(`Extra ${formatSigned(extraDmgManual)}`);
    }
  }

  let appliedExtra = false;
  const effectiveComps = baseComps.map(c => {
    if (!appliedExtra && extraDmg !== 0 && c.dice) {
      appliedExtra = true;
      const curMod = c.mod ? parseInt(c.mod, 10) || 0 : 0;
      const nextMod = curMod + extraDmg;
      return {
        ...c,
        mod: nextMod === 0 ? '' : formatSigned(nextMod),
      };
    }
    return c;
  });

  if (!appliedExtra && extraDmg !== 0 && effectiveComps.length > 0 && effectiveComps[0].flat) {
    const curFlat = parseInt(effectiveComps[0].flat, 10) || 0;
    effectiveComps[0] = { ...effectiveComps[0], flat: String(curFlat + extraDmg) };
    appliedExtra = true;
  }

  const dmgParts = effectiveComps.map(c => {
    if (c.dice) return c.dice + (c.mod || '');
    if (c.flat) {
      const n = parseInt(c.flat, 10);
      return Number.isNaN(n) || n === 0 ? '' : (n > 0 ? `+${n}` : `${n}`);
    }
    return '';
  }).filter(Boolean);

  const dmgNotation = dmgParts.join('+').replace(/^\+/, '').replace(/\+\+/g, '+').replace(/\+-/g, '-');
  const hasDmgRoll = /\d*d\d+/i.test(dmgNotation);

  return {
    category,
    statKey,
    statMod,
    profBonus: pb,
    proficient,
    magicBonus,
    extraAtk,
    extraDmgManual,
    styleAtkBonus,
    styleDmgBonus,
    activeStyleBadges,
    addModToDmg,
    hasManualHit,
    isAutoHit,
    hitTotal,
    hitDisplay,
    hitBreakdown,
    extraDmgAdded: appliedExtra ? extraDmg : 0,
    dmgBreakdown: dmgBreakdownParts.join(' · '),
    effectiveComps,
    dmgNotation,
    hasDmgRoll,
  };
}

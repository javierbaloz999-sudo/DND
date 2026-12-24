import { DAMAGE_TYPES, WARLOCK_SLOTS } from '../constants/index.js';

const RANGED_NAME_RE = /arco|ballesta|honda|cerbatana|pistola|mosquete|fusil|dardo|jabalina|bow|crossbow|sling|dart|gun|rifle/i;
const REACH_NAME_RE = /alcance|reach|alabarda|guja|pica|lanza de caballer|l[aá]tigo|glaive|halberd|pike|lance|whip/i;

/**
 * Parses a weapon's reach / range in feet.
 * Returns { normalFt, longFt, isRanged, label }.
 */
export function parseWeaponRangeFt(weapon) {
  if (!weapon) return { normalFt: 5, longFt: 5, isRanged: false, label: '5 ft' };
  const text = `${weapon.range || ''} ${weapon.properties || ''} ${weapon.notes || ''} ${weapon.name || ''}`;
  const low = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Explicit "80/320" or "30/120 ft" ranged pattern
  const slashMatch = low.match(/(\d+)\s*\/\s*(\d+)/);
  if (slashMatch) {
    const n = parseInt(slashMatch[1], 10);
    const l = parseInt(slashMatch[2], 10);
    if (Number.isFinite(n) && n > 0) {
      return { normalFt: n, longFt: Number.isFinite(l) ? l : n, isRanged: true, label: `${n}/${l} ft` };
    }
  }

  // Explicit range field like "60 ft" or "18 m"
  if (weapon.range) {
    const rLow = String(weapon.range).toLowerCase();
    const numM = rLow.match(/(\d+)/);
    if (numM) {
      let val = parseInt(numM[1], 10);
      if (/\bm\b|metro/.test(rLow)) val = Math.round(val * 3.28084);
      if (val > 0) {
        return { normalFt: val, longFt: val, isRanged: val > 10, label: `${val} ft` };
      }
    }
  }

  // Fallback heuristics by weapon name
  if (RANGED_NAME_RE.test(low)) {
    if (/arco largo|longbow/.test(low)) return { normalFt: 150, longFt: 600, isRanged: true, label: '150/600 ft' };
    if (/ballesta pesada|heavy crossbow/.test(low)) return { normalFt: 100, longFt: 400, isRanged: true, label: '100/400 ft' };
    if (/arco corto|ballesta ligera|shortbow|light crossbow/.test(low)) return { normalFt: 80, longFt: 320, isRanged: true, label: '80/320 ft' };
    if (/ballesta de mano|hand crossbow|honda|sling/.test(low)) return { normalFt: 30, longFt: 120, isRanged: true, label: '30/120 ft' };
    return { normalFt: 60, longFt: 180, isRanged: true, label: '60/180 ft' };
  }

  if (REACH_NAME_RE.test(low)) {
    return { normalFt: 10, longFt: 10, isRanged: false, label: '10 ft' };
  }

  return { normalFt: 5, longFt: 5, isRanged: false, label: '5 ft' };
}

/**
 * Parses creature walking speed in feet (defaults to 30 ft).
 */
export function parseCreatureSpeedFt(creature) {
  const raw = String(creature?.speed || '').trim().toLowerCase();
  if (!raw) return 30;
  const m = raw.match(/(\d+)/);
  if (!m) return 30;
  let val = parseInt(m[1], 10);
  if (/\bm\b|metro/.test(raw) && val <= 20) val = Math.round(val * 3.28084);
  return Math.max(5, val || 30);
}

/**
 * Parses weapon attack bonus integer (e.g. "+6" -> 6).
 */
export function parseWeaponHitBonus(weapon) {
  const m = String(weapon?.hit || '').match(/[+-]?\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

/**
 * Parses weapon damage formula and Spanish damage type (e.g. "1d8+3 Cortante").
 */
export function parseWeaponDamage(weapon) {
  const raw = String(weapon?.dmg || '').trim();
  const diceMatch = raw.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)/i);
  const diceExpr = diceMatch ? diceMatch[1].replace(/\s+/g, '') : '';

  const low = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let damageType = '';
  for (const dt of DAMAGE_TYPES) {
    const normDt = dt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (low.includes(normDt)) {
      damageType = dt;
      break;
    }
  }
  if (!damageType) {
    if (/slashing|cort/.test(low)) damageType = 'Cortante';
    else if (/piercing|perf/.test(low)) damageType = 'Perforante';
    else if (/bludgeoning|contund/.test(low)) damageType = 'Contundente';
    else if (/fire|fuego/.test(low)) damageType = 'Fuego';
    else if (/cold|frio/.test(low)) damageType = 'Frío';
    else if (/radiant|radian/.test(low)) damageType = 'Radiante';
    else if (/necrotic|necro/.test(low)) damageType = 'Necrótico';
    else if (/force|fuerza/.test(low)) damageType = 'Fuerza';
    else if (/poison|venen/.test(low)) damageType = 'Veneno';
    else if (/lightning|relamp/.test(low)) damageType = 'Relámpago';
    else if (/thunder|truen/.test(low)) damageType = 'Trueno';
    else if (/psychic|psiqu/.test(low)) damageType = 'Psíquico';
    else if (/acid|acid/.test(low)) damageType = 'Ácido';
  }

  return { diceExpr, damageType };
}

/**
 * Returns available BG3-style on-hit riders (Divine Smite, Sneak Attack, Rage, Hunter's Mark, Maneuver)
 * that can be toggled right after confirming a Hit / Critical Hit, BEFORE rolling damage.
 */
export function getAvailableOnHitRiders(attacker, target, weapon) {
  if (!attacker) return [];
  const riders = [];
  const cls = String(attacker.characterClass || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const level = Math.max(1, Number(attacker.characterLevel) || 1);
  const { isRanged } = parseWeaponRangeFt(weapon);
  const targetType = `${target?.creatureType || ''} ${target?.race || ''} ${target?.name || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const isUndeadOrFiend = /no[- ]?muerto|undead|infernal|fiend|demon|diablo|vampiro|zombi|esqueleto|lich/i.test(targetType);

  // 1. Paladin — Divine Smite (Castigo Divino): melee attacks when spell slots are available
  if (cls.includes('paladin') && !isRanged && attacker.classResources) {
    const slotChoices = [];
    for (let lv = 1; lv <= 5; lv++) {
      const r = attacker.classResources[`slot${lv}`];
      if (r && r.max > 0 && r.current > 0) {
        const baseDice = Math.min(5, 1 + lv); // Lv1=2d8, Lv2=3d8, Lv3=4d8, Lv4+=5d8
        slotChoices.push({
          key: `slot${lv}`,
          slotLevel: lv,
          current: r.current,
          max: r.max,
          diceCount: baseDice + (isUndeadOrFiend ? 1 : 0),
          sides: 8,
          label: `Nv.${lv} (+${baseDice + (isUndeadOrFiend ? 1 : 0)}d8)`,
        });
      }
    }
    const pact = attacker.classResources.pactSlots;
    if (pact && pact.max > 0 && pact.current > 0) {
      const pactLv = WARLOCK_SLOTS[Math.max(0, Math.min(19, level - 1))]?.[1] ?? 1;
      const baseDice = Math.min(5, 1 + pactLv);
      slotChoices.push({
        key: 'pactSlots',
        slotLevel: pactLv,
        current: pact.current,
        max: pact.max,
        diceCount: baseDice + (isUndeadOrFiend ? 1 : 0),
        sides: 8,
        label: `Pacto Nv.${pactLv} (+${baseDice + (isUndeadOrFiend ? 1 : 0)}d8)`,
      });
    }
    if (slotChoices.length > 0) {
      riders.push({
        id: 'divine_smite',
        name: 'Castigo Divino',
        damageType: 'Radiante',
        icon: 'ph-sun',
        color: '#facc15',
        isUndeadBonus: isUndeadOrFiend,
        slotChoices,
      });
    }
  }

  // 2. Rogue — Sneak Attack (Ataque Furtivo)
  if (cls.includes('picaro') || cls.includes('rogue')) {
    const diceCount = Math.ceil(level / 2);
    riders.push({
      id: 'sneak_attack',
      name: 'Ataque Furtivo',
      diceCount,
      sides: 6,
      flat: 0,
      damageType: '',
      icon: 'ph-knife',
      color: '#f87171',
      label: `+${diceCount}d6`,
    });
  }

  // 3. Barbarian — Rage bonus damage (Furia) on melee attacks
  if ((cls.includes('barbaro') || cls.includes('barbarian')) && !isRanged) {
    const rageBonus = level >= 16 ? 4 : level >= 9 ? 3 : 2;
    riders.push({
      id: 'rage_bonus',
      name: 'Daño de Furia',
      diceCount: 0,
      sides: 0,
      flat: rageBonus,
      damageType: '',
      icon: 'ph-flame',
      color: '#fb923c',
      label: `+${rageBonus}`,
    });
  }

  // 4. Concentration bonus dice: Hunter's Mark (Marca del cazador) or Hex (Maldición)
  const concSpell = String(attacker.concentrationSpell || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/marca del cazador|hunter.?s mark/.test(concSpell)) {
    riders.push({
      id: 'hunters_mark',
      name: 'Marca del cazador',
      diceCount: 1,
      sides: 6,
      flat: 0,
      damageType: '',
      icon: 'ph-crosshair',
      color: '#4ade80',
      label: '+1d6',
      defaultOn: true,
    });
  } else if (/maldicion|hex/.test(concSpell)) {
    riders.push({
      id: 'hex_bonus',
      name: 'Maldición (Hex)',
      diceCount: 1,
      sides: 6,
      flat: 0,
      damageType: 'Necrótico',
      icon: 'ph-skull',
      color: '#c084fc',
      label: '+1d6 Necr.',
      defaultOn: true,
    });
  }

  // 5. Battle Master / Superiority Dice if present in classResources
  if (attacker.classResources) {
    const supEntry = Object.entries(attacker.classResources).find(
      ([k, v]) => /superior|maniobra/i.test(`${k} ${v?.label || ''}`) && v && v.current > 0
    );
    if (supEntry) {
      const [resKey, resVal] = supEntry;
      const sides = level >= 18 ? 12 : level >= 10 ? 10 : 8;
      riders.push({
        id: 'maneuver_die',
        name: resVal.label || 'Maniobra',
        diceCount: 1,
        sides,
        flat: 0,
        damageType: '',
        icon: 'ph-sword',
        color: '#38bdf8',
        label: `+1d${sides} (${resVal.current}/${resVal.max})`,
        resourceKey: resKey,
        resourceCurrent: resVal.current,
      });
    }
  }

  return riders;
}

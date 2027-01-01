import { DAMAGE_TYPES, WARLOCK_SLOTS } from '../constants/index.js';
import WEAPONS_DB from '../data/weapons.json';

export const WEAPON_MASTERY_DEFS = {
  hostigar: {
    id: 'hostigar',
    name: 'Hostigar',
    enName: 'Vex',
    trigger: 'hit',
    icon: 'ph-crosshair',
    color: '#4ade80',
    shortRule: 'Ventaja en tu siguiente ataque contra este objetivo.',
  },
  debilitar: {
    id: 'debilitar',
    name: 'Debilitar',
    enName: 'Sap',
    trigger: 'hit',
    icon: 'ph-shield-slash',
    color: '#c084fc',
    shortRule: 'El objetivo tiene Desventaja en su siguiente ataque.',
  },
  ralentizar: {
    id: 'ralentizar',
    name: 'Ralentizar',
    enName: 'Slow',
    trigger: 'hit',
    icon: 'ph-snowflake',
    color: '#38bdf8',
    shortRule: 'Reduce la velocidad del objetivo en 10 ft hasta tu próximo turno.',
  },
  empujar: {
    id: 'empujar',
    name: 'Empujar',
    enName: 'Push',
    trigger: 'hit',
    icon: 'ph-arrow-right',
    color: '#fb923c',
    shortRule: 'Empuja al objetivo hasta 10 ft (tamaño Grande o menor).',
  },
  derribar: {
    id: 'derribar',
    name: 'Derribar',
    enName: 'Topple',
    trigger: 'hit',
    icon: 'ph-arrow-fat-down',
    color: '#facc15',
    shortRule: 'Salvación de CON o queda Tumbado.',
  },
  rozar: {
    id: 'rozar',
    name: 'Rozar',
    enName: 'Graze',
    trigger: 'miss',
    icon: 'ph-wind',
    color: '#f87171',
    shortRule: 'Si fallas el ataque, infliges daño igual al mod. de ataque.',
  },
  partir: {
    id: 'partir',
    name: 'Partir',
    enName: 'Cleave',
    trigger: 'hit',
    icon: 'ph-axe',
    color: '#fb7185',
    shortRule: '1/turno: ataque extra a otra criatura adyacente al objetivo.',
  },
  mellar: {
    id: 'mellar',
    name: 'Mellar',
    enName: 'Nick',
    trigger: 'attack',
    icon: 'ph-lightning',
    color: '#2dd4bf',
    shortRule: 'El ataque extra de arma ligera se hace dentro de la Acción de Ataque.',
  },
};

export function resolveWeaponMastery(weapon) {
  if (!weapon) return null;
  const rawExplicit = normAttackText(weapon.mastery || '');
  if (rawExplicit && WEAPON_MASTERY_DEFS[rawExplicit]) {
    return WEAPON_MASTERY_DEFS[rawExplicit];
  }
  const wName = normAttackText(weapon.name || '');
  if (!wName) return null;
  const exact = WEAPONS_DB.find(w => normAttackText(w.name) === wName);
  const match = exact || WEAPONS_DB.find(w => {
    const dbName = normAttackText(w.name);
    return dbName && (wName.includes(dbName) || dbName.includes(wName));
  });
  if (!match?.mastery) return null;
  return WEAPON_MASTERY_DEFS[normAttackText(match.mastery)] || null;
}

const RANGED_NAME_RE = /arco|ballesta|honda|cerbatana|pistola|mosquete|fusil|dardo|jabalina|bow|crossbow|sling|dart|gun|rifle/i;
const REACH_NAME_RE = /alcance|reach|alabarda|guja|pica|lanza de caballer|l[aá]tigo|glaive|halberd|pike|lance|whip/i;

function normAttackText(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Determines how many attacks a creature gets when taking the Attack action:
 *  - Explicit per-weapon override (`weapon.hits >= 1`) wins when set.
 *  - PCs (`type === 'player'`): automatic from class/level/subclass (Fighter 5/11/20, martial classes 5, martial subclasses 5-6) or Extra Attack feature.
 *  - Monsters / NPCs: parsed from Spanish/English "Multiataque" / "Multiattack" text.
 */
export function getMaxAttacksPerAction(creature, weapon = null) {
  const explicitWpn = parseInt(weapon?.hits, 10);
  if (Number.isFinite(explicitWpn) && explicitWpn >= 1 && explicitWpn <= 6) {
    return explicitWpn;
  }

  let best = 1;

  // 1. Check weapon name / description / notes for explicit Multiattack tags like "(Multiataque ×2)" or "2 ataques"
  if (weapon) {
    const wTxt = normAttackText(`${weapon.name || ''} ${weapon.description || ''} ${weapon.notes || ''}`);
    if (wTxt) {
      const multMatch = wTxt.match(/multiataque\s*[x×*]?\s*([2-6])/)
        || wTxt.match(/\(\s*[x×*]\s*([2-6])\s*\)/)
        || wTxt.match(/\b([2-6])\s*(?:ataques|golpes|attacks)\b/);
      if (multMatch) {
        best = Math.max(best, parseInt(multMatch[1], 10) || 2);
      } else if (/multiataque|multiattack/.test(wTxt)) {
        best = Math.max(best, 2);
      }
    }
  }

  if (!creature) return best;

  // 2. Class / level / subclass Extra Attack (applies to PCs AND classed NPCs like "Paladín / Guerrero Nv. 11")
  const hasClassInfo = Boolean(
    creature.type === 'player'
    || creature.characterClass
    || (Array.isArray(creature.characterClasses) && creature.characterClasses.length > 0)
  );
  if (hasClassInfo) {
    const classes = Array.isArray(creature.characterClasses) && creature.characterClasses.length > 0
      ? creature.characterClasses
      : [{
          class: creature.characterClass || '',
          subclass: creature.characterSubclass || '',
          level: Number(creature.characterLevel) || 1,
        }];

    for (const entry of classes) {
      const cls = normAttackText(entry?.class || entry?.name || '');
      const sub = normAttackText(entry?.subclass || '');
      const lv = Number(entry?.level) || Number(creature.characterLevel) || 1;
      if (/guerrero|fighter/.test(cls)) {
        if (lv >= 20) best = Math.max(best, 4);
        else if (lv >= 11) best = Math.max(best, 3);
        else if (lv >= 5) best = Math.max(best, 2);
      }
      if (/barbaro|barbarian|paladin|explorador|ranger|monje|monk/.test(cls)) {
        if (lv >= 5) best = Math.max(best, 2);
      }
      if (/bardo|bard/.test(cls) && /valor|espada|sword/.test(sub) && lv >= 6) {
        best = Math.max(best, 2);
      }
      if (/mago|wizard/.test(cls) && /hoja|cantor|bladesing/.test(sub) && lv >= 6) {
        best = Math.max(best, 2);
      }
      if (/artificiero|artificer/.test(cls) && /armero|armorer|herrero de batalla|battle smith/.test(sub) && lv >= 5) {
        best = Math.max(best, 2);
      }
    }

    const featList = Array.isArray(creature.classFeatures)
      ? creature.classFeatures.map(f => (typeof f === 'string' ? f : f?.name || '')).join(' ')
      : '';
    if (/extra attack|ataque extra/.test(normAttackText(`${featList} ${creature.notes || ''}`))) {
      best = Math.max(best, 2);
    }
  }

  // 3. Monsters / NPCs: also infer from Multiattack / Multiataque text in action descriptions
  if (creature.type !== 'player') {
    const actionTxt = normAttackText([
      creature.actionDescription,
      creature.notes,
      creature.description,
      Array.isArray(creature.actions) ? creature.actions.map(a => `${a?.name || ''} ${a?.desc || a?.description || ''}`).join(' ') : '',
    ].filter(Boolean).join(' '));

    if (/multiataque|multiattack/.test(actionTxt)) {
      const snippetMatch = actionTxt.match(/(?:multiataque|multiattack)[^.;\n]{0,180}/);
      const snippet = snippetMatch ? snippetMatch[0] : actionTxt;
      if (/\b(cuatro|four|4)\b[^.;]{0,28}(ataque|attack|golpe|mordisc|garra|dispar|golpetaz)/.test(snippet)) best = Math.max(best, 4);
      else if (/\b(tres|three|3)\b[^.;]{0,28}(ataque|attack|golpe|mordisc|garra|dispar|golpetaz)/.test(snippet)) best = Math.max(best, 3);
      else if (/\b(dos|two|2)\b[^.;]{0,28}(ataque|attack|golpe|mordisc|garra|dispar|golpetaz)/.test(snippet)) best = Math.max(best, 2);
      else best = Math.max(best, 2);
    }
  }

  return best;
}

/**
 * Updates a creature's turnEconomy object after making one weapon attack.
 * Keeps `attacksRemaining` > 0 when Extra Attack / Multiattack still has strikes left.
 */
export function spendAttackActionEconomy(curEco, maxAttacks = 1, isReaction = false) {
  const safeMax = Math.max(1, Math.min(6, Number(maxAttacks) || 1));
  const cur = curEco || {
    action: true,
    bonus: true,
    reaction: true,
    moveUsedFt: 0,
    dashed: false,
    disengaged: false,
    shieldAcBonus: 0,
    attacksRemaining: 0,
    attacksMax: safeMax,
  };
  if (isReaction) {
    return { ...cur, reaction: false };
  }
  const rem = Number(cur.attacksRemaining) || 0;
  if (rem > 0) {
    return {
      ...cur,
      action: false,
      attacksRemaining: rem - 1,
      attacksMax: Math.max(Number(cur.attacksMax) || 1, safeMax),
    };
  }
  return {
    ...cur,
    action: false,
    attacksRemaining: Math.max(0, safeMax - 1),
    attacksMax: safeMax,
  };
}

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

const ABSORB_ELEMENT_TYPES = new Set(['acido', 'frio', 'fuego', 'relampago', 'trueno']);

export function isAbsorbableElement(damageType) {
  if (!damageType) return false;
  const norm = String(damageType).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return ABSORB_ELEMENT_TYPES.has(norm);
}

export function hasConfiguredSpellSlots(creature) {
  const res = creature?.classResources;
  if (!res || typeof res !== 'object') return false;
  for (let lv = 1; lv <= 9; lv++) {
    if (Number(res[`slot${lv}`]?.max) > 0) return true;
  }
  if (Number(res.pactSlots?.max) > 0) return true;
  return false;
}

export function findLowestSpellSlot(creature, minLevel = 1) {
  if (!creature) return null;
  if (creature.classResources && typeof creature.classResources === 'object') {
    for (let lv = minLevel; lv <= 9; lv++) {
      const k = `slot${lv}`;
      const r = creature.classResources[k];
      if (r && r.max > 0 && r.current > 0) {
        return { key: k, slotLevel: lv, current: r.current, max: r.max, label: `Nv.${lv}` };
      }
    }
    const pact = creature.classResources.pactSlots;
    if (pact && pact.max > 0 && pact.current > 0) {
      const charLv = Number(creature.characterLevel) || 1;
      const pactLv = WARLOCK_SLOTS[Math.max(0, Math.min(19, charLv - 1))]?.[1] ?? 1;
      if (pactLv >= minLevel) {
        return { key: 'pactSlots', slotLevel: pactLv, current: pact.current, max: pact.max, label: `Pacto Nv.${pactLv}` };
      }
    }
  }
  // NPC spellcasters without configured classResources slot pools can still cast using their action/reaction
  if (creature.type !== 'player' && !hasConfiguredSpellSlots(creature)) {
    return { key: '__npc_free__', slotLevel: minLevel, current: 1, max: 1, label: `Nv.${minLevel}`, freeNpc: true };
  }
  return null;
}

/**
 * Checks which defensive BG3-style reactions a target creature can use against an incoming hit:
 *  - Shield (+5 AC, turns hit into miss when total < AC + 5)
 *  - Uncanny Dodge (Rogue Lv.5+, halves attack damage)
 *  - Absorb Elements (halves Acid/Cold/Fire/Lightning/Thunder damage)
 */
export function getTargetDefensiveReactions(target, { hasReaction = true, attackTotal = null, targetAc = 10, isCrit = false, damageType = '' } = {}) {
  if (!target || !hasReaction) return [];
  const list = [];
  const spells = Array.isArray(target.spells) ? target.spells.map(s => String(s).trim()) : [];
  const cls = String(target.characterClass || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const level = Math.max(1, Number(target.characterLevel) || 1);

  // 1. Shield (+5 AC) — only useful if not a Nat 20 crit and AC + 5 actually blocks the hit
  const hasShieldSpell = spells.some(s => /^escudo$|^shield$/i.test(s));
  if (hasShieldSpell && !isCrit && attackTotal != null && attackTotal < targetAc + 5) {
    const slot = findLowestSpellSlot(target, 1);
    if (slot) {
      list.push({
        id: 'shield',
        name: 'Escudo (+5 CA)',
        desc: `Sube CA a ${targetAc + 5} y evita el golpe`,
        slot,
        icon: 'ph-shield',
        color: '#38bdf8',
      });
    }
  }

  // 2. Uncanny Dodge (Rogue Lv.5+)
  if ((cls.includes('picaro') || cls.includes('rogue')) && level >= 5) {
    list.push({
      id: 'uncanny_dodge',
      name: 'Esquiva Asombrosa',
      desc: 'Reduce el daño del ataque a la mitad (½)',
      slot: null,
      icon: 'ph-wind',
      color: '#c084fc',
    });
  }

  // 3. Absorb Elements (Acid, Cold, Fire, Lightning, Thunder)
  const hasAbsorb = spells.some(s => /absorber elementos|absorb elements/i.test(s));
  if (hasAbsorb && isAbsorbableElement(damageType)) {
    const slot = findLowestSpellSlot(target, 1);
    if (slot) {
      list.push({
        id: 'absorb_elements',
        name: 'Absorber Elementos',
        desc: `Resistencia a ${damageType} (½ daño)`,
        slot,
        icon: 'ph-sparkle',
        color: '#4ade80',
      });
    }
  }

  return list;
}

/**
 * Evaluates D&D 2024 / 5e Advantage / Disadvantage / Auto-Crit from attacker & target conditions.
 * Returns { rollMode: 'normal'|'advantage'|'disadvantage', autoCrit: boolean, advReasons: string[], disadvReasons: string[] }
 */
export function computeAttackAdvantageFromConditions(
  attacker,
  target,
  {
    isRanged = false,
    distFt = 5,
    longRangeDisadvantage = false,
    hostileWithin5ft = false,
    helpedBy = '',
    targetDodging = false,
    vexActive = false,
    sapActive = false,
    grappledByTarget = false,
  } = {}
) {
  const advReasons = [];
  const disadvReasons = [];
  let autoCrit = false;

  if (helpedBy) {
    advReasons.push(`Ayuda de ${helpedBy}`);
  }
  if (vexActive) {
    advReasons.push('Maestría: Hostigar (Vex)');
  }
  if (sapActive) {
    disadvReasons.push('Maestría: Debilitar (Sap)');
  }

  const normConds = (c) =>
    (Array.isArray(c?.conditions) ? c.conditions : []).map(x =>
      String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
    );
  const aConds = normConds(attacker);
  const tConds = normConds(target);

  // Attacker conditions
  if (aConds.some(k => k.includes('envenenado') || k.includes('poisoned'))) {
    disadvReasons.push('Envenenado');
  }
  if (aConds.some(k => k.includes('cegado') || k.includes('blinded'))) {
    disadvReasons.push('Cegado');
  }
  if (aConds.some(k => k.includes('asustado') || k.includes('frightened'))) {
    disadvReasons.push('Asustado');
  }
  if (aConds.some(k => k.includes('derribado') || k.includes('tumbado') || k.includes('prone'))) {
    disadvReasons.push('Tumbado');
  }
  if (aConds.some(k => k.includes('inmovilizado') || k.includes('apresado') || k.includes('restrained'))) {
    disadvReasons.push('Apresado');
  }
  if (aConds.some(k => k.includes('agarrado') || k.includes('grappled')) && !grappledByTarget) {
    disadvReasons.push('Agarrado (otro objetivo)');
  }
  if (aConds.some(k => k.includes('invisible'))) {
    advReasons.push('Atacante invisible');
  }

  // Target conditions
  if (tConds.some(k => k.includes('cegado') || k.includes('blinded'))) {
    advReasons.push('Objetivo cegado');
  }
  if (tConds.some(k => k.includes('inmovilizado') || k.includes('apresado') || k.includes('restrained'))) {
    advReasons.push('Objetivo apresado');
  }
  if (tConds.some(k => k.includes('aturdido') || k.includes('stunned'))) {
    advReasons.push('Objetivo aturdido');
  }
  if (tConds.some(k => k.includes('paralizado') || k.includes('paralyzed'))) {
    advReasons.push('Objetivo paralizado');
    if (distFt <= 5.5) autoCrit = true;
  }
  if (tConds.some(k => k.includes('inconsciente') || k.includes('unconscious'))) {
    advReasons.push('Objetivo inconsciente');
    if (distFt <= 5.5) autoCrit = true;
  }
  if (tConds.some(k => k.includes('derribado') || k.includes('tumbado') || k.includes('prone'))) {
    if (!isRanged && distFt <= 5.5) {
      advReasons.push('Tumbado (cuerpo a cuerpo)');
    } else if (distFt > 5.5) {
      disadvReasons.push('Tumbado (a distancia)');
    }
  }
  if (tConds.some(k => k.includes('invisible'))) {
    disadvReasons.push('Objetivo invisible');
  }

  // D&D 2024 Dodge: attackers have Disadvantage unless target is Incapacitated or speed is 0
  const targetCantDodge = tConds.some(k =>
    k.includes('incapacitado') || k.includes('aturdido') || k.includes('paralizado') ||
    k.includes('petrificado') || k.includes('inconsciente') ||
    k.includes('agarrado') || k.includes('apresado') || k.includes('inmovilizado')
  );
  if (targetDodging && !targetCantDodge) {
    disadvReasons.push('Objetivo esquivando');
  }

  // Range / melee threat
  if (longRangeDisadvantage) {
    disadvReasons.push('Alcance largo');
  }
  if (isRanged && hostileWithin5ft) {
    disadvReasons.push('Enemigo cuerpo a cuerpo');
  }

  // 5e / 2024 cancellation rule: any Adv + any Disadv = normal
  let rollMode = 'normal';
  if (advReasons.length > 0 && disadvReasons.length === 0) rollMode = 'advantage';
  else if (disadvReasons.length > 0 && advReasons.length === 0) rollMode = 'disadvantage';

  return { rollMode, autoCrit, advReasons, disadvReasons };
}

/**
 * Exact D&D 5e d20 hit probability percentage (Natural 1 always misses, Natural 20 always hits).
 */
export function computeHitProbabilityPct(attackBonus, targetAc, rollMode = 'normal') {
  const bonus = Number(attackBonus) || 0;
  const ac = Number(targetAc) || 10;
  const need = Math.max(2, Math.min(20, ac - bonus));
  const p = (21 - need) / 20;
  if (rollMode === 'advantage') return Math.round((1 - (1 - p) * (1 - p)) * 100);
  if (rollMode === 'disadvantage') return Math.round((p * p) * 100);
  return Math.round(p * 100);
}

function segmentsIntersectSimple(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
}

function rayBlockedByWalls(p1, p2, walls) {
  for (const w of walls) {
    if (!w) continue;
    // Open doors or climbable low obstacles do not block line of sight
    if (w.kind === 'door' && w.open) continue;
    if (w.kind === 'climb' || w.kind === 'low') continue;
    const pts = Array.isArray(w.points) ? w.points : (w.x1 != null ? [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }] : []);
    for (let i = 0; i < pts.length - 1; i++) {
      if (segmentsIntersectSimple(p1, p2, pts[i], pts[i + 1])) return true;
    }
  }
  return false;
}

/**
 * Estimates D&D 5e Line of Sight & Cover against VTT walls by casting 5 rays
 * (center + 4 corners around the target token).
 * Returns { cover: 'none'|'half'|'three_quarters'|'total', acBonus: 0|2|5, blocked: boolean, label: string }
 */
export function computeLineOfSightAndCover(fromPt, toPt, walls = [], sampleRadius = 0.011) {
  if (!fromPt || !toPt || !Array.isArray(walls) || walls.length === 0) {
    return { cover: 'none', acBonus: 0, blocked: false, label: '' };
  }
  const targets = [
    { x: toPt.x, y: toPt.y },
    { x: toPt.x - sampleRadius, y: toPt.y - sampleRadius },
    { x: toPt.x + sampleRadius, y: toPt.y - sampleRadius },
    { x: toPt.x - sampleRadius, y: toPt.y + sampleRadius },
    { x: toPt.x + sampleRadius, y: toPt.y + sampleRadius },
  ];
  let clearCount = 0;
  for (const t of targets) {
    if (!rayBlockedByWalls(fromPt, t, walls)) clearCount += 1;
  }
  if (clearCount === 0) {
    return { cover: 'total', acBonus: 0, blocked: true, label: 'Sin línea de visión' };
  }
  if (clearCount <= 2) {
    return { cover: 'three_quarters', acBonus: 5, blocked: false, label: 'Cobertura ¾ (+5 CA)' };
  }
  if (clearCount <= 4) {
    return { cover: 'half', acBonus: 2, blocked: false, label: 'Cobertura ½ (+2 CA)' };
  }
  return { cover: 'none', acBonus: 0, blocked: false, label: '' };
}

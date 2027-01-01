import { DAMAGE_TYPES, SKILLS } from '../constants/index.js';
import { getEntryKind, isKnownWeaponName } from './combatActions.js';
import { loadFactions } from './factions.js';

const norm = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const DAMAGE_TYPE_LOOKUP = new Map(DAMAGE_TYPES.map(t => [norm(t), t]));

const MONSTER_TYPE_MAP = {
  aberration: 'aberration', aberracion: 'aberration',
  beast: 'beast', bestia: 'beast',
  celestial: 'celestial',
  construct: 'construct', constructo: 'construct',
  dragon: 'dragon',
  elemental: 'elemental',
  fae: 'fae', fey: 'fae', hada: 'fae', feerico: 'fae',
  fiend: 'fiend', demonio: 'fiend', infernal: 'fiend', diablo: 'fiend',
  giant: 'giant', gigante: 'giant',
  humanoid: 'humanoid', humanoide: 'humanoid',
  monstrosity: 'monstrosity', monstruo: 'monstrosity', monstruosidad: 'monstrosity',
  ooze: 'ooze', cieno: 'ooze', limo: 'ooze',
  plant: 'plant', planta: 'plant', vegetal: 'plant',
  undead: 'undead', nomuerto: 'undead', 'no-muerto': 'undead', 'no muerto': 'undead',
};

const CREATURE_TYPE_MAP = {
  player: 'player', pj: 'player', jugador: 'player', pc: 'player',
  enemy: 'enemy', enemigo: 'enemy', monstruo: 'enemy', monster: 'enemy',
  boss: 'boss', jefe: 'boss',
  neutral: 'neutral', pnj: 'neutral', npc: 'neutral', aliado: 'neutral', ally: 'neutral',
};

const SPELL_ABILITY_MAP = {
  str: 'str', fue: 'str', fuerza: 'str',
  dex: 'dex', des: 'dex', destreza: 'dex',
  con: 'con', constitucion: 'con',
  int: 'int', inteligencia: 'int',
  wis: 'wis', sab: 'wis', sabiduria: 'wis',
  cha: 'cha', car: 'cha', carisma: 'cha',
};

const TYPE_LABEL_ES = {
  player: 'PJ',
  enemy: 'Enemigo',
  boss: 'Jefe',
  neutral: 'PNJ',
};

const SPELL_ABILITY_ES = {
  str: 'FUE', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR',
};

const SIZE_MAP = {
  diminuto: { size: 'Diminuto', tokenSize: 1 },
  tiny: { size: 'Diminuto', tokenSize: 1 },
  pequeno: { size: 'Pequeño', tokenSize: 1 },
  small: { size: 'Pequeño', tokenSize: 1 },
  mediano: { size: 'Mediano', tokenSize: 1 },
  medium: { size: 'Mediano', tokenSize: 1 },
  grande: { size: 'Grande', tokenSize: 2 },
  large: { size: 'Grande', tokenSize: 2 },
  enorme: { size: 'Enorme', tokenSize: 3 },
  huge: { size: 'Enorme', tokenSize: 3 },
  gargantuesco: { size: 'Gargantuesco', tokenSize: 4 },
  gargantuan: { size: 'Gargantuesco', tokenSize: 4 },
  colosal: { size: 'Gargantuesco', tokenSize: 4 },
};

const TOKEN_SIZE_TO_LABEL = {
  1: 'Mediano',
  2: 'Grande',
  3: 'Enorme',
  4: 'Gargantuesco',
};

const SKILL_LOOKUP = new Map([
  ...SKILLS.flatMap(s => [
    [norm(s.key), s.key],
    [norm(s.label), s.key],
  ]),
  ['athletics', 'atletismo'],
  ['acrobatics', 'acrobacias'],
  ['sleight of hand', 'juegoDeManos'],
  ['juego de manos', 'juegoDeManos'],
  ['stealth', 'sigilo'],
  ['arcana', 'arcanos'],
  ['history', 'historia'],
  ['investigation', 'investigacion'],
  ['nature', 'naturaleza'],
  ['religion', 'religion'],
  ['animal handling', 'tratoAnimales'],
  ['trato con animales', 'tratoAnimales'],
  ['trato animales', 'tratoAnimales'],
  ['insight', 'perspicacia'],
  ['medicine', 'medicina'],
  ['perception', 'percepcion'],
  ['survival', 'supervivencia'],
  ['deception', 'engano'],
  ['intimidation', 'intimidacion'],
  ['performance', 'actuacion'],
  ['persuasion', 'persuasion'],
]);

const SKILL_LABEL_BY_KEY = new Map(SKILLS.map(s => [s.key, s.label]));

function normalizeSizeAndToken(rawSize, rawTokenSize) {
  const numTok = parseInt(String(rawTokenSize ?? '').replace(/[^0-9]/g, ''), 10);
  const sKey = norm(rawSize);
  if (sKey && SIZE_MAP[sKey]) {
    const matched = SIZE_MAP[sKey];
    const tokenSize = !Number.isNaN(numTok) && numTok >= 1 && numTok <= 4 ? numTok : matched.tokenSize;
    return { size: matched.size, tokenSize };
  }
  // Support "2x2", "3x3", "2" inside Tamano column
  const numFromSize = parseInt(sKey.replace(/x\d+$/, ''), 10);
  if (!Number.isNaN(numFromSize) && numFromSize >= 1 && numFromSize <= 4) {
    return { size: TOKEN_SIZE_TO_LABEL[numFromSize] || 'Mediano', tokenSize: numFromSize };
  }
  if (!Number.isNaN(numTok) && numTok >= 1 && numTok <= 4) {
    return { size: TOKEN_SIZE_TO_LABEL[numTok] || 'Mediano', tokenSize: numTok };
  }
  return { size: '', tokenSize: 1 };
}

function normalizeSavingThrowProfs(val) {
  if (!val) return undefined;
  if (typeof val === 'object' && !Array.isArray(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      const mapped = SPELL_ABILITY_MAP[norm(k)];
      if (mapped && v) out[mapped] = true;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  const list = Array.isArray(val) ? val : String(val).split(/[,;\n]+/);
  const out = {};
  for (const item of list) {
    const cleaned = norm(item).replace(/[+-]\d+/g, '').trim();
    const mapped = SPELL_ABILITY_MAP[cleaned];
    if (mapped) out[mapped] = true;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeSkillProfs(val) {
  if (!val) return undefined;
  if (typeof val === 'object' && !Array.isArray(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      const mapped = SKILL_LOOKUP.get(norm(k));
      if (mapped && v) out[mapped] = v === 2 || v === 'expertise' ? 2 : true;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  const list = Array.isArray(val) ? val : String(val).split(/[,;\n]+/);
  const out = {};
  for (const item of list) {
    const cleaned = norm(item).replace(/[+-]\d+/g, '').trim();
    const mapped = SKILL_LOOKUP.get(cleaned);
    if (mapped) out[mapped] = true;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Parses pipe-separated inventory/loot lines from Excel/CSV cells or JSON arrays:
 *   "Poción de curación | 2 | 50 po | Recupera 2d4+2 PG"
 *   "Llave de hierro | 1 | 0 po | Abre la cripta norte"
 */
export function parseItemsCell(val) {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val
      .map((item, idx) => {
        if (!item) return null;
        if (typeof item === 'string') return parseItemsCell(item)[0] || null;
        const name = String(item.name ?? item.nombre ?? '').trim();
        if (!name) return null;
        return {
          ...item,
          id: item.id || `imp_item_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          quantity: Math.max(1, parseInt(item.quantity ?? item.cantidad ?? 1, 10) || 1),
          value: Math.max(0, Number(item.value ?? item.precio ?? item.price ?? 0) || 0),
          weight: Math.max(0, Number(item.weight ?? item.peso ?? 0) || 0),
          description: String(item.description ?? item.descripcion ?? '').trim(),
          ...(item.forSale ? { forSale: true } : {}),
        };
      })
      .filter(Boolean);
  }

  const text = String(val).trim();
  if (!text) return [];
  const hasPipe = text.includes('|');
  const lines = text
    .split(hasPipe ? /\r?\n|;/ : /\r?\n|;|,/)
    .map(l => l.trim())
    .filter(Boolean);

  return lines.map((line, idx) => {
    const parts = line.split('|').map(p => p.trim());
    const name = parts[0] || '';
    if (!name) return null;
    let quantity = 1;
    let value = 0;
    let forSale = false;
    const descParts = [];

    for (let i = 1; i < parts.length; i++) {
      const tok = parts[i];
      if (!tok) continue;
      const tNorm = norm(tok);
      if (/^x?\d{1,3}$/.test(tNorm) && quantity === 1) {
        quantity = Math.max(1, parseInt(tNorm.replace(/^x/, ''), 10) || 1);
      } else if (/^\d+(?:[.,]\d+)?\s*(po|gp|oro|g)$/i.test(tNorm)) {
        value = Math.max(0, parseFloat(tNorm.replace(',', '.')) || 0);
      } else if (tNorm === 'venta' || tNorm === 'en venta' || tNorm === 'forsale') {
        forSale = true;
      } else {
        descParts.push(tok);
      }
    }

    return {
      id: `imp_item_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      quantity,
      value,
      weight: 0,
      description: descParts.join(' — '),
      ...(forSale ? { forSale: true } : {}),
    };
  }).filter(Boolean);
}

function formatItemsCell(items) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return items
    .map(it => {
      const name = String(it?.name || '').trim();
      if (!name) return '';
      const parts = [name];
      const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
      parts.push(String(qty));
      const val = Number(it.value ?? it.price ?? 0) || 0;
      if (val > 0) parts.push(`${val} po`);
      if (it.forSale) parts.push('venta');
      if (it.description) parts.push(String(it.description).trim());
      return parts.join(' | ');
    })
    .filter(Boolean)
    .join('\n');
}

function formatSavingThrowProfs(profs) {
  if (!profs || typeof profs !== 'object') return '';
  return Object.entries(profs)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => SPELL_ABILITY_ES[k] || k.toUpperCase())
    .join(', ');
}

function formatSkillProfs(profs) {
  if (!profs || typeof profs !== 'object') return '';
  return Object.entries(profs)
    .filter(([, v]) => Boolean(v))
    .map(([k]) => SKILL_LABEL_BY_KEY.get(k) || k)
    .join(', ');
}

function normalizeType(val) {
  return CREATURE_TYPE_MAP[norm(val)] || 'enemy';
}

function normalizeMonsterType(val) {
  return MONSTER_TYPE_MAP[norm(val)] || '';
}

function normalizeSpellAbility(val) {
  return SPELL_ABILITY_MAP[norm(val)] || '';
}

function normalizeDamageList(val) {
  const arr = Array.isArray(val)
    ? val
    : String(val || '').split(/[,;\n]+/);
  const result = [];
  for (const item of arr) {
    const k = norm(item);
    if (!k) continue;
    const matched = DAMAGE_TYPE_LOOKUP.get(k);
    if (matched && !result.includes(matched)) result.push(matched);
  }
  return result;
}

function normalizeSpellList(val) {
  if (Array.isArray(val)) {
    return [...new Set(val.map(s => String(s || '').trim()).filter(Boolean))];
  }
  return [...new Set(
    String(val || '')
      .split(/[,;\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
  )];
}

/**
 * Smart parser for pipe-separated weapon/attack lines from Excel/CSV cells.
 * Accepts flexible ordering after the name:
 *   "Mordisco | +5 | 1d8+3 Perforante | 5 pies | Derriba si falla FUE"
 *   "Aliento de Fuego | 4d6 Fuego | CD 14 DES | Recarga 5-6 | Cono 15 pies | Mitad de daño con éxito"
 */
export function parseActionCell(cellValue, defaultKind = 'attack') {
  if (!cellValue) return [];
  const lines = String(cellValue)
    .split(/\r?\n|;/)
    .map(l => l.trim())
    .filter(Boolean);

  const items = [];
  for (const line of lines) {
    const parts = line.split('|').map(p => p.trim());
    const name = parts[0] || '';
    if (!name) continue;

    const entry = {
      kind: defaultKind,
      name,
      hit: '',
      dmg: '',
      saveDc: '',
      recharge: '',
      range: '',
      description: '',
    };

    const descParts = [];
    for (let i = 1; i < parts.length; i++) {
      const tok = parts[i];
      if (!tok) continue;
      const tNorm = norm(tok);

      if (!entry.hit && /^[+-]?\d{1,2}$/.test(tok)) {
        entry.hit = tok.startsWith('+') || tok.startsWith('-') ? tok : `+${tok}`;
      } else if (!entry.hit && /^atq\s*[+-]?\d{1,2}$/i.test(tNorm)) {
        const num = tok.replace(/[^+\-0-9]/g, '');
        entry.hit = num.startsWith('+') || num.startsWith('-') ? num : `+${num}`;
      } else if (!entry.saveDc && /^(cd|dc)\s*\d+/i.test(tNorm)) {
        entry.saveDc = tok.replace(/^dc/i, 'CD');
      } else if (!entry.recharge && (/^recarga\b/i.test(tNorm) || /^recharge\b/i.test(tNorm) || /^\d+\s*\/\s*(dia|día|descanso|combate)/i.test(tNorm))) {
        entry.recharge = tok.replace(/^recharge/i, 'Recarga');
      } else if (!entry.dmg && /^\d*d\d+/i.test(tok)) {
        entry.dmg = tok;
      } else if (!entry.range && (/\b(pies|ft|metros|m)\b/i.test(tNorm) || /^(cono|linea|línea|radio|esfera|cubo|alcance|toque)\b/i.test(tNorm))) {
        entry.range = tok;
      } else {
        descParts.push(tok);
      }
    }

    if (descParts.length > 0) {
      entry.description = descParts.join(' — ');
    }
    items.push(entry);
  }
  return items;
}

function normalizeCombatEntry(raw, forcedKind = null, creatureType = 'enemy') {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const parsed = parseActionCell(raw, forcedKind || 'attack');
    return parsed[0] || null;
  }
  const name = String(raw.name ?? raw.nombre ?? '').trim();
  if (!name) return null;

  const hitRaw = raw.hit ?? raw.atq ?? raw.ataque ?? raw.toHit ?? '';
  let hit = String(hitRaw ?? '').trim();
  if (hit && /^\d+$/.test(hit)) hit = `+${hit}`;

  const dmg = String(raw.dmg ?? raw.damage ?? raw.dano ?? raw['daño'] ?? '').trim();
  const saveDc = String(raw.saveDc ?? raw.saveDC ?? raw.cd ?? raw.dc ?? '').trim();
  const recharge = String(raw.recharge ?? raw.recarga ?? '').trim();
  const range = String(raw.range ?? raw.alcance ?? raw.area ?? '').trim();
  const description = String(raw.description ?? raw.descripcion ?? raw['descripción'] ?? raw.notes ?? raw.notas ?? '').trim();

  const candidate = {
    name,
    hit,
    dmg,
    saveDc,
    recharge,
    range,
    description,
    ...(raw.isSpell ? { isSpell: true, spellLevel: raw.spellLevel, spellRange: raw.spellRange } : {}),
    ...(raw.hitStat ? { hitStat: raw.hitStat } : {}),
    ...(typeof raw.hitProficient === 'boolean' ? { hitProficient: raw.hitProficient } : {}),
    ...(raw.magicBonus ? { magicBonus: parseInt(raw.magicBonus, 10) || 0 } : {}),
    ...(raw.extraAtk ? { extraAtk: parseInt(raw.extraAtk, 10) || 0 } : {}),
    ...(raw.extraDmg ? { extraDmg: parseInt(raw.extraDmg, 10) || 0 } : {}),
    ...(typeof raw.addModToDmg === 'boolean' ? { addModToDmg: raw.addModToDmg } : {}),
    ...(raw.category ? { category: raw.category } : {}),
    ...(raw.proficiency ? { proficiency: raw.proficiency } : {}),
    ...(raw.mastery ? { mastery: raw.mastery } : {}),
    ...(raw.saveDcStat ? { saveDcStat: raw.saveDcStat } : {}),
    ...(raw.saveTargetStat ? { saveTargetStat: raw.saveTargetStat } : {}),
    ...(typeof raw.rechargeSpent === 'boolean' ? { rechargeSpent: raw.rechargeSpent } : {}),
    ...(typeof raw.usesLeft === 'number' ? { usesLeft: raw.usesLeft } : {}),
    // Printable card & custom item fields
    ...(raw.itemKind ? { itemKind: raw.itemKind } : {}),
    ...(raw.subtitle ? { subtitle: raw.subtitle } : {}),
    ...(raw.rarity ? { rarity: raw.rarity } : {}),
    ...(raw.requiresAttunement ? { requiresAttunement: true, attunementNote: raw.attunementNote || '' } : {}),
    ...(raw.cardImage ? { cardImage: raw.cardImage } : {}),
    ...(raw.imageAspect ? { imageAspect: raw.imageAspect } : {}),
    ...(raw.imageFrame ? { imageFrame: raw.imageFrame } : {}),
    ...(typeof raw.imagePosY === 'number' ? { imagePosY: raw.imagePosY } : {}),
    ...(raw.lore ? { lore: raw.lore } : {}),
    ...(raw.quote ? { quote: raw.quote } : {}),
    ...(typeof raw.showCombatStats === 'boolean' ? { showCombatStats: raw.showCombatStats } : {}),
    ...(typeof raw.currentLevel === 'number' ? { currentLevel: raw.currentLevel } : {}),
    ...(raw.printUnlockedOnly ? { printUnlockedOnly: true } : {}),
    ...(Array.isArray(raw.levels) && raw.levels.length > 0 ? { levels: raw.levels } : {}),
    ...(raw.charges && typeof raw.charges === 'object' ? { charges: raw.charges } : {}),
    ...(Array.isArray(raw.traits) && raw.traits.length > 0 ? { traits: raw.traits } : {}),
  };

  const kind = forcedKind || (raw.kind === 'weapon' || raw.kind === 'attack' ? raw.kind : getEntryKind(candidate, creatureType));
  return { ...candidate, kind };
}

function normalizeImportedCreature(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const name = String(raw.name ?? raw.nombre ?? raw.Nombre ?? '').trim();
  if (!name) return null;

  const type = normalizeType(raw.type ?? raw.tipo ?? raw.Tipo ?? 'enemy');
  const quantity = Math.max(1, Math.min(20, parseInt(raw.quantity ?? raw.cantidad ?? raw.Cantidad ?? 1, 10) || 1));
  const grouped = raw.grouped !== undefined
    ? Boolean(raw.grouped)
    : (raw.agrupado !== undefined ? Boolean(raw.agrupado) : quantity > 1 && type !== 'player');

  const parsedMaxHp = parseInt(raw.maxHp ?? raw.hp ?? raw.pv ?? raw.PV, 10);
  const maxHp = Number.isNaN(parsedMaxHp) ? 10 : Math.max(1, parsedMaxHp);
  const currentHpRaw = raw.currentHp ?? raw.pvActuales;
  const parsedCurrentHp = currentHpRaw !== undefined && currentHpRaw !== ''
    ? parseInt(currentHpRaw, 10)
    : NaN;
  const currentHp = Number.isNaN(parsedCurrentHp)
    ? maxHp
    : Math.max(0, Math.min(maxHp, parsedCurrentHp));

  const parsedAc = parseInt(raw.ac ?? raw.ca ?? raw.CA, 10);
  const ac = Number.isNaN(parsedAc) ? 10 : Math.max(0, parsedAc);
  const parsedSpeed = parseInt(raw.speed ?? raw.velocidad ?? raw.Velocidad, 10);
  const speed = Number.isNaN(parsedSpeed) ? 30 : Math.max(0, parsedSpeed);
  const cr = String(raw.cr ?? raw.vd ?? raw.CR ?? '').trim();
  const monsterType = normalizeMonsterType(raw.monsterType ?? raw.tipoCriatura ?? raw.TipoCriatura ?? '');
  const { size, tokenSize } = normalizeSizeAndToken(
    raw.size ?? raw.tamano ?? raw['tamaño'] ?? raw.Tamano ?? '',
    raw.tokenSize ?? raw.tamanoPeana
  );
  const senses = String(raw.senses ?? raw.sentidos ?? raw.Sentidos ?? '').trim();
  const race = String(raw.race ?? raw.raza ?? raw.Raza ?? '').trim();
  const savingThrowProfs = normalizeSavingThrowProfs(raw.savingThrowProfs ?? raw.salvaciones ?? raw.Salvaciones);
  const skillProfs = normalizeSkillProfs(raw.skillProfs ?? raw.habilidades ?? raw.Habilidades);
  const items = parseItemsCell(raw.items ?? raw.objetos ?? raw.equipo ?? raw.inventario ?? raw.Objetos);
  const parsedGold = parseInt(raw.gold ?? raw.oro ?? raw.Oro ?? 0, 10);
  const gold = Number.isNaN(parsedGold) ? 0 : Math.max(0, parsedGold);
  const backgroundLore = String(
    raw.backgroundLore ?? raw.notasPnj ?? raw.NotasPNJ ?? raw.historia ?? raw.personalidad ?? ''
  ).trim();
  const rawFactionFacet = Array.isArray(raw.specialFacets)
    ? raw.specialFacets.find(f => f?.category === 'faccion' && (f?.title || '').trim())
    : null;
  const factionName = String(
    raw.factionName ?? raw.faction ?? raw.faccion ?? raw['facción'] ?? raw.Faccion ?? raw.bando ?? raw.casa ?? raw.afiliacion ?? raw.organizacion ?? rawFactionFacet?.title ?? ''
  ).trim();
  const factionId = raw.factionId || '';

  const initRaw = raw.initiative ?? raw.iniciativa ?? raw.Iniciativa;
  const initiative = initRaw !== undefined && initRaw !== '' && !Number.isNaN(Number(initRaw))
    ? Number(initRaw)
    : 0;

  const rawStats = raw.stats ?? raw.caracteristicas ?? raw['características'] ?? {};
  const pickStat = (keys, fallback = 10) => {
    for (const k of keys) {
      const v = rawStats[k] ?? raw[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        const parsed = parseInt(v, 10);
        if (!Number.isNaN(parsed)) return parsed;
      }
    }
    return fallback;
  };
  const stats = {
    str: pickStat(['str', 'fue', 'FUE', 'STR'], 10),
    dex: pickStat(['dex', 'des', 'DES', 'DEX'], 10),
    con: pickStat(['con', 'CON'], 10),
    int: pickStat(['int', 'INT'], 10),
    wis: pickStat(['wis', 'sab', 'SAB', 'WIS'], 10),
    cha: pickStat(['cha', 'car', 'CAR', 'CHA'], 10),
  };

  // Combine weapons + attacks cleanly preserving `kind`
  const weaponsOut = [];
  const rawWeapons = raw.weapons ?? raw.armas ?? raw.Armas;
  const rawAttacks = raw.attacks ?? raw.ataques ?? raw.Ataques ?? raw.actions ?? raw.acciones;

  if (Array.isArray(rawWeapons)) {
    for (const item of rawWeapons) {
      // If the JSON already mixes attacks inside `weapons` (like backups), respect item.kind or auto-classify
      const forced = item?.kind || (rawAttacks ? 'weapon' : null);
      const entry = normalizeCombatEntry(item, forced, type);
      if (entry) weaponsOut.push(entry);
    }
  } else if (typeof rawWeapons === 'string' && rawWeapons.trim()) {
    weaponsOut.push(...parseActionCell(rawWeapons, 'weapon'));
  }

  if (Array.isArray(rawAttacks)) {
    for (const item of rawAttacks) {
      const entry = normalizeCombatEntry(item, 'attack', type);
      if (entry) weaponsOut.push(entry);
    }
  } else if (typeof rawAttacks === 'string' && rawAttacks.trim()) {
    weaponsOut.push(...parseActionCell(rawAttacks, 'attack'));
  }

  const spells = normalizeSpellList(raw.spells ?? raw.hechizos ?? raw.conjuros ?? raw.Hechizos);
  const spellcastingAbility = normalizeSpellAbility(
    raw.spellcastingAbility ?? raw.aptitudMagica ?? raw.AptitudMagica ?? ''
  );

  const resistances = normalizeDamageList(raw.resistances ?? raw.resistencias ?? raw.Resistencias);
  const immunities = normalizeDamageList(raw.immunities ?? raw.inmunidades ?? raw.Inmunidades);
  const vulnerabilities = normalizeDamageList(raw.vulnerabilities ?? raw.vulnerabilidades ?? raw.Vulnerabilidades);

  const actionDescription = String(
    raw.actionDescription ?? raw.rasgos ?? raw.traits ?? raw.Rasgos ?? ''
  ).trim();
  const legendaryActionsText = String(
    raw.legendaryActionsText ?? raw.accionesLegendarias ?? raw.AccionesLegendarias ?? ''
  ).trim();
  const lairActionsText = String(
    raw.lairActionsText ?? raw.accionesGuarida ?? raw.AccionesGuarida ?? ''
  ).trim();

  const base = {
    name,
    type,
    quantity,
    grouped,
    initiative,
    maxHp,
    currentHp,
    tempHp: Math.max(0, parseInt(raw.tempHp ?? 0, 10) || 0),
    ac,
    speed,
    cr,
    monsterType,
    ...(size ? { size } : {}),
    tokenSize,
    ...(senses ? { senses } : {}),
    stats,
    weapons: weaponsOut,
    spells,
    spellcastingAbility,
    ...(raw.spellFocusAtk ? { spellFocusAtk: parseInt(raw.spellFocusAtk, 10) || 0 } : {}),
    ...(raw.spellFocusDc ? { spellFocusDc: parseInt(raw.spellFocusDc, 10) || 0 } : {}),
    ...(raw.concentrationSpell ? { concentrationSpell: String(raw.concentrationSpell) } : {}),
    ...(Array.isArray(raw.fightingStyles) && raw.fightingStyles.length > 0 ? { fightingStyles: raw.fightingStyles } : {}),
    resistances,
    immunities,
    vulnerabilities,
    actionDescription,
    legendaryActionsText,
    lairActionsText,
    conditions: Array.isArray(raw.conditions) ? raw.conditions : [],
    items,
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    classResources: raw.classResources && typeof raw.classResources === 'object' ? raw.classResources : undefined,
    characterClass: raw.characterClass || '',
    characterSubclass: raw.characterSubclass || '',
    characterLevel: raw.characterLevel || 1,
    race,
    background: raw.background || '',
    profBonus: raw.profBonus,
    savingThrowProfs,
    skillProfs,
    armorProf: Array.isArray(raw.armorProf) ? raw.armorProf : undefined,
    weaponProf: Array.isArray(raw.weaponProf) ? raw.weaponProf : undefined,
    gold,
    silver: raw.silver ?? 0,
    electrum: raw.electrum ?? 0,
    copper: raw.copper ?? 0,
    legRes: raw.legRes,
    legAct: raw.legAct,
    token: typeof raw.token === 'string' ? raw.token : '',
    tokenFrame: raw.tokenFrame || 'auto',
    tokenMode: raw.tokenMode || 'circle',
    backgroundLore,
    ...(factionId ? { factionId } : {}),
    ...(factionName ? { factionName } : {}),
    photoUrl: raw.photoUrl || '',
    customMechanics: Array.isArray(raw.customMechanics) ? raw.customMechanics : [],
    ...(Array.isArray(raw.specialFacets) ? { specialFacets: raw.specialFacets } : {}),
    ...(raw.specialFacet && typeof raw.specialFacet === 'object' ? { specialFacet: raw.specialFacet } : {}),
    ...(raw.groupId ? { groupId: raw.groupId, groupName: raw.groupName || '' } : {}),
    ...(typeof raw.inCombat === 'boolean' ? { inCombat: raw.inCombat } : {}),
    ...(raw.deathSaves && typeof raw.deathSaves === 'object' ? { deathSaves: raw.deathSaves } : {}),
    ...(raw.hitDiceCurrent !== undefined && raw.hitDiceCurrent !== null ? { hitDiceCurrent: Number(raw.hitDiceCurrent) || 0 } : {}),
    ...(typeof raw.heroicInspiration === 'boolean' ? { heroicInspiration: raw.heroicInspiration } : {}),
    ...(raw.exhaustionLevel !== undefined && raw.exhaustionLevel !== null ? { exhaustionLevel: Math.max(0, Math.min(6, parseInt(raw.exhaustionLevel, 10) || 0)) } : {}),
    ...(raw.conditionDurations && typeof raw.conditionDurations === 'object' ? { conditionDurations: { ...raw.conditionDurations } } : {}),
    ...(Array.isArray(raw.preparedSpells) ? { preparedSpells: [...raw.preparedSpells] } : {}),
    ...(Array.isArray(raw.feats) ? { feats: [...raw.feats] } : {}),
    ...(raw.darkvision !== undefined && raw.darkvision !== '' ? { darkvision: raw.darkvision } : {}),
    ...(raw.spellSlotsUsed && typeof raw.spellSlotsUsed === 'object' ? { spellSlotsUsed: { ...raw.spellSlotsUsed } } : {}),
    ...(Array.isArray(raw.companions) ? { companions: raw.companions } : {}),
    ...(raw.controlledBy ? { controlledBy: raw.controlledBy } : {}),
    ...(raw.companionOf ? { companionOf: raw.companionOf } : {}),
    ...(raw.companionEntryId ? { companionEntryId: raw.companionEntryId } : {}),
    ...(typeof raw.isMerchant === 'boolean' ? { isMerchant: raw.isMerchant } : {}),
    ...(raw.merchantProfile && typeof raw.merchantProfile === 'object' ? { merchantProfile: { ...raw.merchantProfile } } : {}),
    ...(raw.xp !== undefined && raw.xp !== '' ? { xp: raw.xp } : {}),
    ...(raw.languages ? { languages: String(raw.languages) } : {}),
    ...(raw.alignment ? { alignment: String(raw.alignment) } : {}),
  };

  return base;
}

/**
 * Extracts and parses JSON from raw text or AI markdown responses (e.g. ```json ... ```).
 */
export function parseAIPasteOrJson(text) {
  const rawText = String(text || '').trim();
  if (!rawText) throw new Error('Pega el JSON del encuentro antes de analizar.');

  let jsonStr = rawText;
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    jsonStr = fenced[1].trim();
  } else {
    const firstObj = rawText.indexOf('{');
    const firstArr = rawText.indexOf('[');
    let start = -1;
    let end = -1;
    if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
      start = firstArr;
      end = rawText.lastIndexOf(']');
    } else if (firstObj !== -1) {
      start = firstObj;
      end = rawText.lastIndexOf('}');
    }
    if (start !== -1 && end > start) {
      jsonStr = rawText.slice(start, end + 1);
    }
  }

  let data;
  try {
    data = JSON.parse(jsonStr);
  } catch (err) {
    throw new Error(`JSON inválido: ${err.message}`);
  }

  let list = null;
  let encounterName = '';
  let round = 1;
  let turnIndex = -1;
  let moduleData = null;

  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === 'object') {
    if (data.format === 'dnd-module-v1' && data.module) {
      moduleData = data;
      encounterName = String(data.module.name || '').trim();
      list = [];
    } else {
      encounterName = String(data.encounterName ?? data.nombre ?? data.name ?? data.titulo ?? '').trim();
      list = data.creatures ?? data.criaturas ?? data.monsters ?? data.monstruos ?? data.entities ?? null;
      if (typeof data.round === 'number') round = data.round;
      if (typeof data.turnIndex === 'number') turnIndex = data.turnIndex;
      if (data.moduleData && data.moduleData.module) {
        moduleData = data.moduleData;
      }
      // Allow pasting a single creature object directly
      if (!list && !moduleData && (data.name || data.nombre)) {
        list = [data];
      }
    }
  }

  if ((!Array.isArray(list) || list.length === 0) && !moduleData) {
    throw new Error('No se encontró una lista válida de criaturas ("creatures" o array).');
  }

  const creatures = [];
  const warnings = [];
  (list || []).forEach((item, idx) => {
    const normalized = normalizeImportedCreature(item);
    if (normalized) {
      creatures.push(normalized);
    } else {
      warnings.push(`Entrada #${idx + 1} ignorada: falta el campo "name" / "nombre".`);
    }
  });

  if (creatures.length === 0 && !moduleData) {
    throw new Error('Ninguna criatura tenía un nombre válido para importar.');
  }

  return { encounterName, creatures, warnings, round, turnIndex, moduleData };
}

/**
 * RFC4180-compatible CSV parser that auto-detects `;` (Excel Spanish) vs `,`.
 */
export function parseCsvText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delim = semiCount > commaCount ? ';' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmpty = rows.filter(r => r.some(c => String(c || '').trim() !== ''));
  if (nonEmpty.length < 2) {
    throw new Error('El archivo CSV debe incluir fila de encabezados y al menos una criatura.');
  }

  const headers = nonEmpty[0].map(h => String(h || '').trim());
  const objects = nonEmpty.slice(1).map(r => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return parseSpreadsheetRows(objects);
}

const HEADER_ALIASES = {
  nombre: 'name', name: 'name', criatura: 'name',
  tipo: 'type', type: 'type', rol: 'type',
  cantidad: 'quantity', quantity: 'quantity', cant: 'quantity', qty: 'quantity',
  agrupado: 'grouped', grouped: 'grouped',
  pv: 'maxHp', hp: 'maxHp', maxhp: 'maxHp', vida: 'maxHp', 'puntos de golpe': 'maxHp',
  ca: 'ac', ac: 'ac', armadura: 'ac',
  velocidad: 'speed', speed: 'speed', vel: 'speed',
  cr: 'cr', vd: 'cr', desafio: 'cr',
  tipocriatura: 'monsterType', 'tipo criatura': 'monsterType', 'tipo de criatura': 'monsterType', monstertype: 'monsterType', especie: 'monsterType',
  tamano: 'size', size: 'size', tokensize: 'tokenSize', 'tamano peana': 'tokenSize',
  raza: 'race', race: 'race', linaje: 'race',
  sentidos: 'senses', senses: 'senses', vision: 'senses',
  salvaciones: 'savingThrowProfs', 'tiradas de salvacion': 'savingThrowProfs', savingthrows: 'savingThrowProfs', savingthrowprofs: 'savingThrowProfs',
  habilidades: 'skillProfs', skills: 'skillProfs', skillprofs: 'skillProfs', competencias: 'skillProfs',
  iniciativa: 'initiative', initiative: 'initiative', init: 'initiative',
  fue: 'str', str: 'str',
  des: 'dex', dex: 'dex',
  con: 'con',
  int: 'int',
  sab: 'wis', wis: 'wis',
  car: 'cha', cha: 'cha',
  armas: 'weapons', weapons: 'weapons',
  ataques: 'attacks', attacks: 'attacks', acciones: 'attacks', 'ataques y acciones': 'attacks',
  hechizos: 'spells', conjuros: 'spells', spells: 'spells',
  aptitudmagica: 'spellcastingAbility', 'aptitud magica': 'spellcastingAbility', spellcastingability: 'spellcastingAbility', aptitud: 'spellcastingAbility',
  resistencias: 'resistances', resistances: 'resistances',
  inmunidades: 'immunities', immunities: 'immunities',
  vulnerabilidades: 'vulnerabilities', vulnerabilities: 'vulnerabilities',
  rasgos: 'actionDescription', notas: 'actionDescription', traits: 'actionDescription', actiondescription: 'actionDescription',
  accioneslegendarias: 'legendaryActionsText', 'acciones legendarias': 'legendaryActionsText', legendaryactionstext: 'legendaryActionsText',
  accionesguarida: 'lairActionsText', 'acciones de guarida': 'lairActionsText', lairactionstext: 'lairActionsText',
  objetos: 'items', equipo: 'items', inventario: 'items', items: 'items', botin: 'items',
  oro: 'gold', gold: 'gold', po: 'gold', monedas: 'gold',
  faccion: 'factionName', faction: 'factionName', bando: 'factionName', gremio: 'factionName', casa: 'factionName', afiliacion: 'factionName', organizacion: 'factionName', orden: 'factionName', clan: 'factionName', tribu: 'factionName', 'faccion / bando': 'factionName', 'casa / faccion': 'factionName',
  notaspnj: 'backgroundLore', 'notas pnj': 'backgroundLore', historia: 'backgroundLore', personalidad: 'backgroundLore', trasfondo: 'backgroundLore', lore: 'backgroundLore', backgroundlore: 'backgroundLore',
};

function parseSpreadsheetRows(rows, fallbackName = '') {
  const creatures = [];
  const warnings = [];

  rows.forEach((rawRow, idx) => {
    const mapped = {};
    for (const [k, v] of Object.entries(rawRow)) {
      const canonical = HEADER_ALIASES[norm(k)];
      if (canonical) mapped[canonical] = v;
    }
    const normalized = normalizeImportedCreature(mapped);
    if (normalized) {
      creatures.push(normalized);
    } else if (Object.values(rawRow).some(v => String(v || '').trim() !== '')) {
      warnings.push(`Fila ${idx + 2} ignorada: falta el campo "Nombre".`);
    }
  });

  if (creatures.length === 0) {
    throw new Error('No se encontraron criaturas válidas. Asegúrate de tener una columna "Nombre".');
  }

  return { encounterName: fallbackName, creatures, warnings, round: 1, turnIndex: -1 };
}

/**
 * Parses an uploaded .xlsx, .xls, .csv, or .json file into normalized encounter creatures.
 */
export async function parseEncounterFile(file) {
  if (!file) throw new Error('No se seleccionó ningún archivo.');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '');

  if (ext === 'json') {
    const text = await file.text();
    const res = parseAIPasteOrJson(text);
    return { ...res, encounterName: res.encounterName || baseName };
  }

  if (ext === 'csv') {
    const text = await file.text();
    const res = parseCsvText(text);
    return { ...res, encounterName: res.encounterName || baseName };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const XLSX = await import('xlsx');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    // Prefer a sheet named "Encuentro" / "Criaturas" if present, else the first sheet
    const preferredSheet =
      wb.SheetNames.find(n => ['encuentro', 'criaturas', 'creatures', 'encounter'].includes(norm(n))) ||
      wb.SheetNames[0];
    const ws = wb.Sheets[preferredSheet];
    if (!ws) throw new Error('El libro de Excel no contiene hojas legibles.');
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    return parseSpreadsheetRows(rows, baseName);
  }

  throw new Error(`Formato ".${ext}" no soportado. Usa .xlsx, .csv o .json.`);
}

function formatActionCell(entries) {
  return entries
    .map(w => {
      const parts = [w.name || ''];
      if (w.hit) parts.push(w.hit);
      if (w.dmg) parts.push(w.dmg);
      if (w.saveDc) parts.push(w.saveDc);
      if (w.recharge) parts.push(w.recharge);
      if (w.range || w.spellRange) parts.push(w.range || w.spellRange);
      if (w.description) parts.push(w.description);
      return parts.filter(Boolean).join(' | ');
    })
    .filter(Boolean)
    .join('\n');
}

function creaturesToSpreadsheetRows(creatures) {
  // Collapse shared groups back into a single row with `Cantidad`
  const rows = [];
  const seenGroups = new Set();
  const factionsById = new Map(loadFactions().map(f => [f.id, f]));

  for (const c of creatures) {
    let qty = 1;
    let displayName = c.name;

    if (c.groupId) {
      if (seenGroups.has(c.groupId)) continue;
      seenGroups.add(c.groupId);
      const members = creatures.filter(m => m.groupId === c.groupId);
      qty = members.length;
      displayName = c.groupName || c.name.replace(/\s+\d+$/, '').trim() || c.name;
    }

    const weapons = (c.weapons || []).filter(w => getEntryKind(w, c.type) === 'weapon');
    const attacks = (c.weapons || []).filter(w => getEntryKind(w, c.type) === 'attack');

    rows.push({
      Nombre: displayName,
      Tipo: TYPE_LABEL_ES[c.type] || 'Enemigo',
      Faccion: (c.factionId ? factionsById.get(c.factionId)?.name : '') || c.factionName || '',
      Cantidad: qty,
      Iniciativa: c.initiative ?? 0,
      PV: c.maxHp ?? 10,
      CA: c.ac ?? 10,
      Velocidad: c.speed ?? 30,
      CR: c.cr || '',
      TipoCriatura: c.monsterType || '',
      Tamano: c.size || TOKEN_SIZE_TO_LABEL[Number(c.tokenSize) || 1] || 'Mediano',
      Raza: c.race || '',
      Sentidos: c.senses || '',
      Salvaciones: formatSavingThrowProfs(c.savingThrowProfs),
      Habilidades: formatSkillProfs(c.skillProfs),
      FUE: c.stats?.str ?? 10,
      DES: c.stats?.dex ?? 10,
      CON: c.stats?.con ?? 10,
      INT: c.stats?.int ?? 10,
      SAB: c.stats?.wis ?? 10,
      CAR: c.stats?.cha ?? 10,
      Armas: formatActionCell(weapons),
      Ataques: formatActionCell(attacks),
      Hechizos: (c.spells || []).join(', '),
      AptitudMagica: SPELL_ABILITY_ES[c.spellcastingAbility] || '',
      Resistencias: (c.resistances || []).join(', '),
      Inmunidades: (c.immunities || []).join(', '),
      Vulnerabilidades: (c.vulnerabilities || []).join(', '),
      Rasgos: c.actionDescription || '',
      AccionesLegendarias: c.legendaryActionsText || '',
      AccionesGuarida: c.lairActionsText || '',
      Objetos: formatItemsCell(c.items),
      Oro: c.gold ?? 0,
      NotasPNJ: c.backgroundLore || '',
    });
  }
  return rows;
}

const INSTRUCTIONS_ROWS = [
  { Campo: '=== REGLAS PARA GEMINI / IA ===', Explicacion: 'Si eres una IA (Gemini, ChatGPT, Claude) completando este archivo Excel: 1) Edita únicamente la hoja "Encuentro" y NO cambies el nombre de la hoja ni los encabezados de la fila 1. 2) Usa valores planos (NUNCA fórmulas de Excel). 3) Una criatura o grupo por fila. 4) Respeta los valores exactos y separadores "|" o "," descritos abajo. 5) Puedes eliminar o reemplazar las 4 filas de ejemplo con las criaturas/PNJs solicitados.' },
  { Campo: 'Prompt sugerido para Gemini', Explicacion: 'Adjunta este .xlsx en Gemini y escribe: "Lee la hoja Instrucciones y rellena la hoja Encuentro con [tus monstruos y PNJs, nivel del grupo y ambientación] en español, respetando exactamente los encabezados y formatos. Devuélveme el archivo .xlsx descargable."' },
  { Campo: 'Nombre', Explicacion: 'Nombre de la criatura o PNJ (obligatorio).' },
  { Campo: 'Tipo', Explicacion: 'Valores permitidos: Enemigo, Jefe, PNJ o PJ.' },
  { Campo: 'Faccion', Explicacion: 'Nombre de la facción o bando (opcional, ej. "Culto de la Ceniza", "Guardia de la Ciudad", "Gremio de Herreros"). Al importar se crea automáticamente si no existe y puedes asignarle un emblema en la pestaña Especial que se refleja en todos sus miembros.' },
  { Campo: 'Cantidad', Explicacion: 'Número entero de copias (ej. 3 crea un grupo de 3 con iniciativa compartida; para Jefes o PNJs únicos usa 1).' },
  { Campo: 'PV / CA / Velocidad / CR', Explicacion: 'Puntos de golpe máximos (entero), Clase de Armadura (entero), velocidad en pies (ej. 30) y Valor de Desafío (ej. 1/4, 2, 6).' },
  { Campo: 'TipoCriatura', Explicacion: 'Valores permitidos: Humanoide, Bestia, No-muerto, Dragón, Demonio, Gigante, Monstruo, Elemental, Constructo, Aberración, Celestial, Hada, Planta o Cieno.' },
  { Campo: 'Tamano', Explicacion: 'Valores permitidos: Diminuto, Pequeño, Mediano (1x1), Grande (2x2), Enorme (3x3) o Gargantuesco (4x4). Define el tamaño real de la peana en el VTT.' },
  { Campo: 'Raza', Explicacion: 'Raza o linaje opcional (ej. Elfo, Enano, Humano, Goblin, Drow). Útil para PNJs y detección automática de Visión en la oscuridad.' },
  { Campo: 'Sentidos', Explicacion: 'Texto libre (ej. Visión en la oscuridad 60 pies, Percepción pasiva 14). El VTT detecta automáticamente el alcance de Visión en la oscuridad.' },
  { Campo: 'Salvaciones', Explicacion: 'Competencias en tiradas de salvación separadas por coma: FUE, DES, CON, INT, SAB, CAR.' },
  { Campo: 'Habilidades', Explicacion: 'Competencias en habilidades en español separadas por coma: Atletismo, Acrobacias, Juego de Manos, Sigilo, Arcanos, Historia, Investigación, Naturaleza, Religión, Trato con Animales, Perspicacia, Medicina, Percepción, Supervivencia, Engaño, Intimidación, Actuación, Persuasión.' },
  { Campo: 'FUE / DES / CON / INT / SAB / CAR', Explicacion: 'Puntuaciones de característica (enteros del 1 al 30).' },
  { Campo: 'Armas', Explicacion: 'Armas equipadas. Una por línea (salto de línea) o separadas por ";". Formato: Nombre | +Atq | Daño | Alcance | Nota.' },
  { Campo: 'Ataques', Explicacion: 'Ataques naturales, Multiataque y acciones especiales. Una por línea o ";". Formato flexible: Nombre | +Atq | Daño | CD 14 DES | Recarga 5-6 | Cono 15 pies | Descripción.' },
  { Campo: 'Hechizos', Explicacion: 'Nombres de conjuros en español separados por coma (ej. Bola de Fuego, Escudo, Paso Brumoso).' },
  { Campo: 'AptitudMagica', Explicacion: 'INT, SAB o CAR (dejar vacío si no lanza conjuros).' },
  { Campo: 'Resistencias / Inmunidades / Vulnerabilidades', Explicacion: 'Tipos de daño en español separados por coma: Ácido, Contundente, Cortante, Frío, Fuego, Fuerza, Necrótico, Perforante, Psíquico, Radiante, Relámpago, Trueno, Veneno.' },
  { Campo: 'Rasgos / AccionesLegendarias / AccionesGuarida', Explicacion: 'Texto libre con rasgos pasivos, tácticas de combate, acciones legendarias o de guarida.' },
  { Campo: 'Objetos', Explicacion: 'Inventario, botín o mercancía de PNJ. Uno por línea o ";". Formato: Nombre | Cantidad | Precio po | venta (opcional) | Descripción. Ej: Poción de curación | 2 | 50 po | venta | Recupera 2d4+2 PG.' },
  { Campo: 'Oro', Explicacion: 'Monedas de oro (entero >= 0) que lleva la criatura o el PNJ.' },
  { Campo: 'NotasPNJ', Explicacion: 'Personalidad, referencia de voz, motivaciones, secretos o historia del PNJ / Jefe (visible en su perfil).' },
];

const TEMPLATE_EXAMPLE_ROWS = [
  {
    Nombre: 'Goblin Arquero',
    Tipo: 'Enemigo',
    Faccion: 'Tribu Colmillo Roto',
    Cantidad: 3,
    PV: 10,
    CA: 15,
    Velocidad: 30,
    CR: '1/4',
    TipoCriatura: 'Humanoide',
    Tamano: 'Pequeño',
    Raza: 'Goblin',
    Sentidos: 'Visión en la oscuridad 60 pies, Percepción pasiva 9',
    Salvaciones: '',
    Habilidades: 'Sigilo',
    FUE: 8, DES: 14, CON: 10, INT: 10, SAB: 8, CAR: 8,
    Armas: 'Arco corto | +4 | 1d6+2 Perforante | 80/320 pies\nCimitarra | +4 | 1d6+2 Cortante | 5 pies',
    Ataques: 'Huida Ágil | Acción adicional para Destrabarse o Esconderse en cada turno',
    Hechizos: '',
    AptitudMagica: '',
    Resistencias: '',
    Inmunidades: '',
    Vulnerabilidades: '',
    Rasgos: 'Prefiere disparar desde cobertura y retroceder.',
    AccionesLegendarias: '',
    AccionesGuarida: '',
    Objetos: 'Flechas | 10 | 1 po | Carcaj desgastado',
    Oro: 3,
    NotasPNJ: '',
  },
  {
    Nombre: 'Mago del Culto',
    Tipo: 'Enemigo',
    Faccion: 'Culto de la Ceniza',
    Cantidad: 1,
    PV: 40,
    CA: 12,
    Velocidad: 30,
    CR: '3',
    TipoCriatura: 'Humanoide',
    Tamano: 'Mediano',
    Raza: 'Humano',
    Sentidos: 'Percepción pasiva 11',
    Salvaciones: 'INT, SAB',
    Habilidades: 'Arcanos, Religión, Engaño',
    FUE: 9, DES: 14, CON: 12, INT: 16, SAB: 12, CAR: 11,
    Armas: 'Daga | +4 | 1d4+2 Perforante | 20/60 pies',
    Ataques: 'Descarga Ígnea | +5 | 2d10 Fuego | 120 pies | Prende objetos inflamables',
    Hechizos: 'Escudo, Proyectil Mágico, Paso Brumoso, Bola de Fuego',
    AptitudMagica: 'INT',
    Resistencias: 'Fuego',
    Inmunidades: '',
    Vulnerabilidades: '',
    Rasgos: 'Armadura de Mago activa eleva la CA a 15.',
    AccionesLegendarias: '',
    AccionesGuarida: '',
    Objetos: 'Pergamino de Paso Brumoso | 1 | 150 po | Conjuro nivel 2\nSímbolo del Culto | 1 | 10 po | Medallón de bronce ennegrecido',
    Oro: 25,
    NotasPNJ: 'Fanático calculador; intenta negociar si cae por debajo de 10 PG.',
  },
  {
    Nombre: 'Draco de Ceniza',
    Tipo: 'Jefe',
    Faccion: 'Culto de la Ceniza',
    Cantidad: 1,
    PV: 110,
    CA: 17,
    Velocidad: 40,
    CR: '6',
    TipoCriatura: 'Dragón',
    Tamano: 'Grande',
    Raza: '',
    Sentidos: 'Visión ciega 30 pies, Visión en la oscuridad 120 pies, Percepción pasiva 17',
    Salvaciones: 'DES, CON, SAB, CAR',
    Habilidades: 'Percepción, Intimidación',
    FUE: 19, DES: 12, CON: 17, INT: 10, SAB: 13, CAR: 14,
    Armas: '',
    Ataques: 'Multiataque | Realiza un ataque de Mordisco y dos de Garras\nMordisco | +7 | 2d10+4 Perforante + 1d6 Fuego | 10 pies\nGarras | +7 | 2d6+4 Cortante | 5 pies\nAliento de Ceniza | 6d6 Fuego | CD 15 DES | Recarga 5-6 | Cono 30 pies | Mitad de daño con éxito; deja el área ligeramente oscura',
    Hechizos: '',
    AptitudMagica: '',
    Resistencias: '',
    Inmunidades: 'Fuego',
    Vulnerabilidades: 'Frío',
    Rasgos: 'Vuelo 60 pies. Resistencia legendaria (2/día).',
    AccionesLegendarias: 'Coletazo (1 acción): +7, 2d6+4 Contundente, derriba CD 15 FUE. Aleteo (2 acciones): CD 15 DES o 2d6 contundente y vuela mitad de velocidad.',
    AccionesGuarida: 'Iniciativa 20: Geyser de ceniza en radio 15 pies (CD 14 DES o 2d6 fuego y cegado hasta fin de turno).',
    Objetos: 'Escama de ceniza intacta | 2 | 120 po | Material de artesanía ígnea',
    Oro: 280,
    NotasPNJ: 'Guardián territorial de la forja hundida.',
  },
  {
    Nombre: 'Bram "El Yunque" Torren',
    Tipo: 'PNJ',
    Faccion: 'Gremio de Herreros',
    Cantidad: 1,
    PV: 27,
    CA: 14,
    Velocidad: 25,
    CR: '1/2',
    TipoCriatura: 'Humanoide',
    Tamano: 'Mediano',
    Raza: 'Enano',
    Sentidos: 'Visión en la oscuridad 60 pies, Percepción pasiva 13',
    Salvaciones: 'CON',
    Habilidades: 'Persuasión, Perspicacia, Historia',
    FUE: 15, DES: 10, CON: 14, INT: 11, SAB: 13, CAR: 12,
    Armas: 'Martillo de guerra | +4 | 1d8+2 Contundente | 5 pies | Versátil (1d10+2)',
    Ataques: '',
    Hechizos: '',
    AptitudMagica: '',
    Resistencias: 'Veneno',
    Inmunidades: '',
    Vulnerabilidades: '',
    Rasgos: 'Resistencia enana (ventaja contra veneno). Herrero maestro.',
    AccionesLegendarias: '',
    AccionesGuarida: '',
    Objetos: 'Poción de curación | 3 | 50 po | venta | Recupera 2d4+2 PG\nAceite de filo | 1 | 100 po | venta | +1 ataque y daño durante 1 hora\nAntorcha | 6 | 1 po | venta | Luz brillante 20 pies',
    Oro: 145,
    NotasPNJ: 'Voz grave y pausada. Herrero retirado que sospecha del culto local; ofrece 15% de descuento si el grupo recupera su cargamento de hierro frío.',
  },
];

function applyColumnWidths(ws, rows) {
  const keys = Object.keys(rows[0] || {});
  ws['!cols'] = keys.map(k => {
    if (k === 'Ataques' || k === 'Rasgos' || k === 'AccionesLegendarias' || k === 'AccionesGuarida' || k === 'Objetos' || k === 'NotasPNJ') return { wch: 44 };
    if (k === 'Armas' || k === 'Hechizos' || k === 'Sentidos' || k === 'Habilidades') return { wch: 30 };
    if (k === 'Nombre') return { wch: 24 };
    if (['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR', 'PV', 'CA', 'CR', 'Oro'].includes(k)) return { wch: 7 };
    return { wch: 15 };
  });
}

export async function downloadExcelTemplate() {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(TEMPLATE_EXAMPLE_ROWS);
  applyColumnWidths(ws, TEMPLATE_EXAMPLE_ROWS);
  XLSX.utils.book_append_sheet(wb, ws, 'Encuentro');

  const wsGuide = XLSX.utils.json_to_sheet(INSTRUCTIONS_ROWS);
  wsGuide['!cols'] = [{ wch: 36 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instrucciones');

  XLSX.writeFile(wb, 'plantilla_encuentro_dnd5e.xlsx');
}

export async function exportEncounterXlsx(creatures, { includePlayers = false, filename = 'encuentro_dnd5e.xlsx' } = {}) {
  const list = includePlayers ? creatures : creatures.filter(c => c.type !== 'player');
  if (list.length === 0) throw new Error('No hay criaturas para exportar con los filtros seleccionados.');

  const XLSX = await import('xlsx');
  const rows = creaturesToSpreadsheetRows(list);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  applyColumnWidths(ws, rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Encuentro');

  const wsGuide = XLSX.utils.json_to_sheet(INSTRUCTIONS_ROWS);
  wsGuide['!cols'] = [{ wch: 36 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instrucciones');

  XLSX.writeFile(wb, filename);
}

export function exportEncounterJson(creatures, { includePlayers = true, round = 1, turnIndex = -1, moduleData = null, filename = 'encuentro_dnd5e.json' } = {}) {
  const list = includePlayers ? creatures : creatures.filter(c => c.type !== 'player');
  if (list.length === 0 && !moduleData) throw new Error('No hay criaturas ni módulo para exportar con los filtros seleccionados.');

  const payload = includePlayers
    ? { creatures: list, round, turnIndex }
    : { encounterName: filename.replace(/\.json$/i, ''), creatures: list };

  if (moduleData) {
    payload.moduleData = moduleData;
  }

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', filename);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const AI_ENCOUNTER_PROMPT = `Genera un encuentro o grupo de monstruos/PNJs de D&D 5e en español devolviendo ÚNICAMENTE un bloque JSON válido (sin comentarios) con este esquema exacto:

{
  "encounterName": "Nombre del encuentro o escena",
  "creatures": [
    {
      "name": "Nombre de la criatura o PNJ",
      "type": "enemy | boss | neutral",
      "faction": "Nombre de la facción o bando (opcional)",
      "quantity": 1,
      "grouped": true,
      "maxHp": 45,
      "ac": 15,
      "speed": 30,
      "cr": "3",
      "monsterType": "humanoid | beast | undead | dragon | fiend | giant | monstrosity | elemental | construct | aberration | celestial | fae | plant | ooze",
      "size": "Diminuto | Pequeño | Mediano | Grande | Enorme | Gargantuesco",
      "tokenSize": 1,
      "race": "Humano | Enano | Elfo | Goblin | (opcional)",
      "senses": "Visión en la oscuridad 60 pies, Percepción pasiva 13",
      "savingThrowProfs": ["con", "wis"],
      "skillProfs": ["Percepción", "Sigilo"],
      "stats": { "str": 16, "dex": 12, "con": 14, "int": 10, "wis": 11, "cha": 10 },
      "weapons": [
        { "name": "Espada larga", "hit": "+5", "dmg": "1d8+3 Cortante", "range": "5 pies", "description": "Versátil (1d10+3)" }
      ],
      "attacks": [
        { "name": "Multiataque", "description": "Realiza dos ataques cuerpo a cuerpo." },
        { "name": "Aliento de Fuego", "dmg": "4d6 Fuego", "saveDc": "CD 14 DES", "recharge": "Recarga 5-6", "range": "Cono 15 pies", "description": "Mitad de daño si supera la salvación." }
      ],
      "spells": ["Escudo", "Bola de Fuego"],
      "spellcastingAbility": "int | wis | cha",
      "resistances": ["Fuego"],
      "immunities": ["Veneno"],
      "vulnerabilities": [],
      "actionDescription": "Rasgos pasivos o tácticas de combate.",
      "legendaryActionsText": "Solo para jefes (opcional).",
      "lairActionsText": "Solo para jefes con guarida (opcional).",
      "items": [
        { "name": "Poción de curación", "quantity": 2, "value": 50, "forSale": false, "description": "Recupera 2d4+2 PG" }
      ],
      "gold": 25,
      "backgroundLore": "Personalidad, referencia de voz, secretos o trasfondo (especialmente útil para PNJs y Jefes)."
    }
  ]
}

Reglas importantes:
- Separa armas equipadas en "weapons" y ataques naturales, multiataque o habilidades especiales en "attacks".
- Incluye TODOS los ataques y acciones de cada criatura (no omitas ninguno).
- Usa "tokenSize": 1 (Diminuto/Pequeño/Mediano), 2 (Grande), 3 (Enorme) o 4 (Gargantuesco).
- Para PNJs mercaderes o aliados usa "type": "neutral", añade su inventario/mercancía en "items" (con "forSale": true si venden) y su personalidad/voz en "backgroundLore".
- Usa tipos de daño en español: Ácido, Contundente, Cortante, Frío, Fuego, Fuerza, Necrótico, Perforante, Psíquico, Radiante, Relámpago, Trueno, Veneno.
- Si hay varias copias del mismo enemigo, usa "quantity" (ej. 3) y "grouped": true.

Descripción de los monstruos / PNJs que quiero que crees:
[ESCRIBE AQUÍ TU ENCUENTRO, PNJs, NIVEL DEL GRUPO Y AMBIENTACIÓN]`;

export function summarizeImportedCreature(c) {
  const weaponsCount = (c.weapons || []).filter(w => getEntryKind(w, c.type) === 'weapon').length;
  const attacksCount = (c.weapons || []).filter(w => getEntryKind(w, c.type) === 'attack').length;
  const spellsCount = (c.spells || []).length;
  return { weaponsCount, attacksCount, spellsCount };
}

export function normalizeKnownWeaponKind(weapons, creatureType) {
  return (weapons || []).map(w => ({
    ...w,
    kind: w.kind || (w.isSpell ? 'attack' : (isKnownWeaponName(w.name) ? 'weapon' : getEntryKind(w, creatureType))),
  }));
}

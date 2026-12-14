import { DAMAGE_TYPES } from '../constants/index.js';
import { getEntryKind, isKnownWeaponName } from './combatActions.js';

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
    items: Array.isArray(raw.items) ? raw.items : [],
    notes: Array.isArray(raw.notes) ? raw.notes : [],
    classResources: raw.classResources && typeof raw.classResources === 'object' ? raw.classResources : undefined,
    characterClass: raw.characterClass || '',
    characterSubclass: raw.characterSubclass || '',
    characterLevel: raw.characterLevel || 1,
    race: raw.race || '',
    background: raw.background || '',
    profBonus: raw.profBonus,
    savingThrowProfs: raw.savingThrowProfs,
    skillProfs: raw.skillProfs,
    armorProf: Array.isArray(raw.armorProf) ? raw.armorProf : undefined,
    weaponProf: Array.isArray(raw.weaponProf) ? raw.weaponProf : undefined,
    gold: raw.gold ?? 0,
    silver: raw.silver ?? 0,
    electrum: raw.electrum ?? 0,
    copper: raw.copper ?? 0,
    legRes: raw.legRes,
    legAct: raw.legAct,
    token: typeof raw.token === 'string' ? raw.token : '',
    tokenFrame: raw.tokenFrame || 'auto',
    tokenMode: raw.tokenMode || 'circle',
    backgroundLore: raw.backgroundLore || '',
    photoUrl: raw.photoUrl || '',
    customMechanics: Array.isArray(raw.customMechanics) ? raw.customMechanics : [],
    ...(Array.isArray(raw.specialFacets) ? { specialFacets: raw.specialFacets } : {}),
    ...(raw.specialFacet && typeof raw.specialFacet === 'object' ? { specialFacet: raw.specialFacet } : {}),
    ...(raw.groupId ? { groupId: raw.groupId, groupName: raw.groupName || '' } : {}),
    ...(typeof raw.inCombat === 'boolean' ? { inCombat: raw.inCombat } : {}),
    ...(raw.deathSaves && typeof raw.deathSaves === 'object' ? { deathSaves: raw.deathSaves } : {}),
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
      Cantidad: qty,
      Iniciativa: c.initiative ?? 0,
      PV: c.maxHp ?? 10,
      CA: c.ac ?? 10,
      Velocidad: c.speed ?? 30,
      CR: c.cr || '',
      TipoCriatura: c.monsterType || '',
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
    });
  }
  return rows;
}

const INSTRUCTIONS_ROWS = [
  { Campo: 'Nombre', Explicacion: 'Nombre de la criatura (obligatorio).' },
  { Campo: 'Tipo', Explicacion: 'Enemigo, Jefe, PNJ o PJ.' },
  { Campo: 'Cantidad', Explicacion: 'Número de copias (ej. 3 crea un grupo de 3 con iniciativa compartida).' },
  { Campo: 'PV / CA / Velocidad / CR', Explicacion: 'Puntos de golpe máximos, Clase de Armadura, pies de movimiento y Valor de Desafío.' },
  { Campo: 'TipoCriatura', Explicacion: 'Humanoide, Bestia, No-muerto, Dragón, Demonio, Gigante, Monstruo, Elemental, Constructo, Aberración, Celestial, Hada, Planta o Cieno.' },
  { Campo: 'FUE / DES / CON / INT / SAB / CAR', Explicacion: 'Puntuaciones de característica (1 a 30).' },
  { Campo: 'Armas', Explicacion: 'Una por línea (Alt+Enter en Excel) o separadas por ";". Formato: Nombre | +Atq | Daño | Alcance | Nota.' },
  { Campo: 'Ataques', Explicacion: 'Ataques naturales y acciones especiales. Una por línea o ";". Formato flexible: Nombre | +Atq | Daño | CD 14 DES | Recarga 5-6 | Cono 15 pies | Descripción.' },
  { Campo: 'Hechizos', Explicacion: 'Nombres en español separados por comas (ej. Bola de Fuego, Escudo, Paso Brumoso).' },
  { Campo: 'AptitudMagica', Explicacion: 'INT, SAB o CAR.' },
  { Campo: 'Resistencias / Inmunidades / Vulnerabilidades', Explicacion: 'Tipos de daño separados por coma (ej. Fuego, Frío, Veneno, Cortante).' },
  { Campo: 'Rasgos / AccionesLegendarias', Explicacion: 'Texto libre con habilidades pasivas, tácticas o acciones legendarias.' },
];

const TEMPLATE_EXAMPLE_ROWS = [
  {
    Nombre: 'Goblin Arquero',
    Tipo: 'Enemigo',
    Cantidad: 3,
    PV: 10,
    CA: 15,
    Velocidad: 30,
    CR: '1/4',
    TipoCriatura: 'Humanoide',
    FUE: 8, DES: 14, CON: 10, INT: 10, SAB: 8, CAR: 8,
    Armas: 'Arco corto | +4 | 1d6+2 Perforante | 80/320 pies\nCimitarra | +4 | 1d6+2 Cortante | 5 pies',
    Ataques: 'Huida Ágil | Acción adicional para Destrabarse o Esconderse en cada turno',
    Hechizos: '',
    AptitudMagica: '',
    Resistencias: '',
    Inmunidades: '',
    Vulnerabilidades: '',
    Rasgos: 'Visión en la oscuridad 60 pies.',
    AccionesLegendarias: '',
  },
  {
    Nombre: 'Mago del Culto',
    Tipo: 'Enemigo',
    Cantidad: 1,
    PV: 40,
    CA: 12,
    Velocidad: 30,
    CR: '3',
    TipoCriatura: 'Humanoide',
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
  },
  {
    Nombre: 'Draco de Ceniza',
    Tipo: 'Jefe',
    Cantidad: 1,
    PV: 110,
    CA: 17,
    Velocidad: 40,
    CR: '6',
    TipoCriatura: 'Dragón',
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
  },
];

function applyColumnWidths(ws, rows) {
  const keys = Object.keys(rows[0] || {});
  ws['!cols'] = keys.map(k => {
    if (k === 'Ataques' || k === 'Rasgos' || k === 'AccionesLegendarias') return { wch: 44 };
    if (k === 'Armas' || k === 'Hechizos') return { wch: 30 };
    if (k === 'Nombre') return { wch: 22 };
    if (['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR', 'PV', 'CA', 'CR'].includes(k)) return { wch: 6 };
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

export const AI_ENCOUNTER_PROMPT = `Genera un encuentro de D&D 5e en español devolviendo ÚNICAMENTE un bloque JSON válido (sin comentarios) con este esquema exacto:

{
  "encounterName": "Nombre del encuentro",
  "creatures": [
    {
      "name": "Nombre de la criatura",
      "type": "enemy | boss | neutral",
      "quantity": 1,
      "grouped": true,
      "maxHp": 45,
      "ac": 15,
      "speed": 30,
      "cr": "3",
      "monsterType": "humanoid | beast | undead | dragon | fiend | giant | monstrosity | elemental | construct | aberration | celestial | fae | plant | ooze",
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
      "legendaryActionsText": "Solo para jefes (opcional)."
    }
  ]
}

Reglas importantes:
- Separa armas equipadas en "weapons" y ataques naturales, multiataque o habilidades especiales en "attacks".
- Incluye TODOS los ataques y acciones de cada criatura (no omitas ninguno).
- Usa tipos de daño en español: Ácido, Contundente, Cortante, Frío, Fuego, Fuerza, Necrótico, Perforante, Psíquico, Radiante, Relámpago, Trueno, Veneno.
- Si hay varias copias del mismo enemigo, usa "quantity" (ej. 3) y "grouped": true.

Descripción del encuentro que quiero que crees:
[ESCRIBE AQUÍ TU ENCUENTRO, NIVEL DEL GRUPO Y AMBIENTACIÓN]`;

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

import { generateId } from './index.jsx';
import weaponsData from '../data/weapons.json';

const GENERAL_RESOURCES_KEY = 'dndTracker_GeneralResources';

export const WEAPON_MASTERIES = [
  'Partir',
  'Rozar',
  'Mellar',
  'Empujar',
  'Debilitar',
  'Ralentizar',
  'Derribar',
  'Hostigar',
];

const WEAPONS_BY_LOWER = Object.fromEntries(
  (Array.isArray(weaponsData) ? weaponsData : []).map(w => [String(w.name || '').toLowerCase(), w])
);

/**
 * Extracts structured weapon mechanics from a Shop item or Magic item so it arrives
 * pre-populated in Module Resources ready for editing and PJ combat rolls.
 */
export function parseWeaponDataFromCatalog(item) {
  if (!item) return {};
  const name = String(item.name || item.title || '').trim();
  const cat = String(item.category || item.type || '').toLowerCase();
  const desc = String(item.desc || item.content || '');
  const isWeaponByCat = cat.includes('arma') || cat.includes('weapon');
  const catalogMatch = WEAPONS_BY_LOWER[name.toLowerCase()] || null;
  if (!isWeaponByCat && !catalogMatch) return {};

  const dmgMatch = desc.match(/Daño:\s*([^.;]+)/i);
  const rangeMatch = desc.match(/\((\d+\/\d+)\)/);
  const isRanged = /munición|arco|ballesta|honda|ranged|distancia/i.test(`${name} ${desc}`);
  const isFinesse = /sutileza|finesse/i.test(desc);
  const isSimple = /simple/i.test(cat) || catalogMatch?.proficiency === 'simple';

  // Detect +1 / +2 / +3 in magic weapon names
  const bonusMatch = name.match(/\+(\d+)/);
  const magicBonus = bonusMatch ? Math.min(5, parseInt(bonusMatch[1], 10) || 0) : 0;

  return {
    isWeapon: true,
    weaponDmg: catalogMatch?.dmg || (dmgMatch ? dmgMatch[1].trim() : ''),
    weaponExtraDmg: '',
    weaponMagicBonus: magicBonus,
    weaponCategory: catalogMatch?.category || (isRanged ? 'ranged' : 'melee'),
    weaponProficiency: isSimple ? 'simple' : 'martial',
    weaponHitStat: isRanged ? 'dex' : isFinesse ? 'finesse' : 'str',
    weaponMastery: catalogMatch?.mastery || '',
    weaponRange: catalogMatch?.range || (rangeMatch ? rangeMatch[1] : ''),
    weaponChargesMax: 0,
    weaponChargesRecharge: '',
    weaponSpells: '',
  };
}

/**
 * Converts a Module/Session item resource with weapon stats into a full
 * creature.weapons entry ready for 1-click attack & damage dice rolls on the PJ sheet.
 */
export function buildCreatureWeaponFromResource(res) {
  if (!res) return null;
  const resName = String(res.title || res.name || '').trim();
  const resCategory = String(res.itemCategory || res.category || '').trim();
  const hasWeaponStats = Boolean(
    res.isWeapon
    || (res.weaponDmg && String(res.weaponDmg).trim())
    || (resCategory && /arma|weapon/i.test(resCategory))
  );
  if (!hasWeaponStats) return null;

  const parsedFallback = !res.weaponDmg
    ? parseWeaponDataFromCatalog({ name: resName, category: resCategory, desc: res.content || res.description })
    : {};

  const baseDmg = String(res.weaponDmg || parsedFallback.weaponDmg || '').trim();
  const extraDmg = String(res.weaponExtraDmg || '').trim();
  const dmg = [baseDmg, extraDmg].filter(Boolean).join(' + ');
  const magicBonus = parseInt(res.weaponMagicBonus ?? parsedFallback.weaponMagicBonus, 10) || 0;
  const maxCharges = parseInt(res.weaponChargesMax, 10) || 0;
  const rawDesc = String(res.content || res.description || '').trim();
  const spellsText = String(res.weaponSpells || '').trim();
  const fullDesc = [
    spellsText ? `Conjuros / Habilidades: ${spellsText}` : '',
    rawDesc,
  ].filter(Boolean).join('\n\n');

  return {
    kind: 'weapon',
    name: resName || 'Arma',
    dmg,
    hit: '',
    hitStat: res.weaponHitStat || parsedFallback.weaponHitStat || '',
    magicBonus,
    addModToDmg: true,
    category: res.weaponCategory || parsedFallback.weaponCategory || 'melee',
    proficiency: res.weaponProficiency || parsedFallback.weaponProficiency || 'martial',
    mastery: res.weaponMastery || parsedFallback.weaponMastery || null,
    range: res.weaponRange || parsedFallback.weaponRange || '',
    rarity: res.rarity || '',
    ...(maxCharges > 0
      ? {
          charges: {
            current: maxCharges,
            max: maxCharges,
            recharge: res.weaponChargesRecharge || 'al amanecer',
          },
        }
      : {}),
    description: fullDesc,
  };
}

export function loadGeneralCollection() {
  try {
    const raw = localStorage.getItem(GENERAL_RESOURCES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGeneralCollection(items) {
  try {
    localStorage.setItem(GENERAL_RESOURCES_KEY, JSON.stringify(items || []));
  } catch (err) {
    console.error('[generalResources] error saving collection:', err);
  }
}

export function addToGeneralCollection(resource) {
  const list = loadGeneralCollection();
  const now = Date.now();
  const entry = {
    type: 'description',
    subtype: 'place',
    title: '',
    content: '',
    imageUrl: '',
    localImageId: null,
    cr: '',
    ac: '',
    hp: '',
    monsterType: '',
    itemCategory: '',
    price: '',
    rarity: '',
    attunement: false,
    detectDc: '',
    disarmDc: '',
    damageOrEffect: '',
    difficulty: 'moderate',
    enemies: [],
    dmNotes: '',
    tags: '',
    ...resource,
    id: generateId(),
    sharedWith: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [entry, ...list];
  saveGeneralCollection(next);
  return { entry, list: next };
}

export function updateInGeneralCollection(id, fields) {
  const list = loadGeneralCollection();
  const next = list.map(item =>
    item.id !== id ? item : { ...item, ...fields, updatedAt: Date.now() }
  );
  saveGeneralCollection(next);
  return next;
}

export function removeFromGeneralCollection(id) {
  const list = loadGeneralCollection();
  const next = list.filter(item => item.id !== id);
  saveGeneralCollection(next);
  return next;
}

/**
 * Formats copper price (cp) from shopItems.js into a readable D&D coin string.
 */
export function formatCopperPrice(cp) {
  const n = Number(cp) || 0;
  if (n <= 0) return '';
  if (n >= 100 && n % 100 === 0) return `${n / 100} po`;
  if (n >= 10 && n % 10 === 0) return `${n / 10} pp`;
  return `${n} pc`;
}

/**
 * Option A (Bestiario -> Entidad): builds a full combat-ready creature payload
 * from a monsters.json / custom monster entry so the DM can add it directly as
 * an Enemigo ('enemy') or Jefe ('boss') in Entidades / VTT.
 */
export function buildCreatureFromMonster(m, role = 'enemy') {
  if (!m) return null;
  const maxHp = Math.max(1, parseInt(m.hp ?? m.maxHp, 10) || 10);
  const ac = Math.max(1, parseInt(m.ac, 10) || 10);
  const speed = Math.max(0, parseInt(m.speed, 10) || 30);
  const cleanDamageList = (arr) =>
    Array.isArray(arr)
      ? arr.filter(v => v && String(v).trim().toLowerCase() !== 'false')
      : [];
  const stats = m.stats
    ? {
        str: Number(m.stats.str) || 10,
        dex: Number(m.stats.dex) || 10,
        con: Number(m.stats.con) || 10,
        int: Number(m.stats.int) || 10,
        wis: Number(m.stats.wis) || 10,
        cha: Number(m.stats.cha) || 10,
      }
    : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

  return {
    name: m.name || 'Monstruo',
    type: role === 'boss' ? 'boss' : 'enemy',
    hp: maxHp,
    currentHp: maxHp,
    maxHp,
    tempHp: 0,
    ac,
    speed,
    cr: m.cr !== undefined && m.cr !== null ? String(m.cr) : '',
    monsterType: m.monsterType || '',
    size: m.size || '',
    tokenSize: m.tokenSize || 1,
    profBonus: m.profBonus || undefined,
    savingThrowProfs: m.savingThrowProfs ? { ...m.savingThrowProfs } : undefined,
    skillProfs: m.skillProfs ? { ...m.skillProfs } : undefined,
    stats,
    weapons: Array.isArray(m.weapons) ? m.weapons.map(w => ({ ...w })) : [],
    spells: Array.isArray(m.spells) ? [...m.spells] : [],
    spellcastingAbility: m.spellcastingAbility || '',
    actionDescription: m.actionDescription || '',
    legendaryActionsText: m.legendaryActionsText || '',
    lairActionsText: m.lairActionsText || '',
    legActCount: parseInt(m.legActCount, 10) || (role === 'boss' ? 3 : 0),
    legResCount: parseInt(m.legResCount, 10) || (role === 'boss' ? 3 : 0),
    token: m.token || '',
    tokenFrame: m.tokenFrame || 'auto',
    tokenMode: m.tokenMode || 'circle',
    customMechanics: Array.isArray(m.customMechanics) ? m.customMechanics.map(x => ({ ...x })) : [],
    resistances: cleanDamageList(m.resistances),
    immunities: cleanDamageList(m.immunities),
    vulnerabilities: cleanDamageList(m.vulnerabilities),
    conditions: [],
    initiative: '',
    template: m,
  };
}

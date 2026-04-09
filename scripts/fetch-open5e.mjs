/**
 * scripts/fetch-open5e.mjs
 *
 * Fetches all monsters and weapons from the open5e.com API, transforms them
 * into the app's format (translating damage types to Spanish), and merges
 * them with the existing hand-crafted Spanish entries.
 *
 * Usage:  node scripts/fetch-open5e.mjs
 */

import fs   from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR  = path.join(__dirname, '..', 'src', 'data');

// ---------------------------------------------------------------------------
// Damage-type translation table  (English → Spanish)
// ---------------------------------------------------------------------------
const DMG_TYPE = {
  'slashing':    'cortante',
  'piercing':    'perforante',
  'bludgeoning': 'contundente',
  'fire':        'fuego',
  'cold':        'frío',
  'lightning':   'relámpago',
  'thunder':     'trueno',
  'acid':        'ácido',
  'poison':      'veneno',
  'radiant':     'radiante',
  'necrotic':    'necrótico',
  'psychic':     'psíquico',
  'force':       'de fuerza',
};

// Longer phrases that appear in the comma-separated resistance/immunity strings
const PHRASE_MAP = [
  [/bludgeoning,\s*piercing,\s*and\s*slashing\s*from\s*nonmagical\s*(?:attacks\s*)?(?:that\s*aren'?t\s*silvered)?(?:weapons)?/i,
   'contundente, perforante y cortante de ataques no mágicos'],
  [/bludgeoning,\s*piercing,\s*and\s*slashing\s*from\s*nonmagical\s*weapons/i,
   'contundente, perforante y cortante de armas no mágicas'],
  [/bludgeoning,\s*piercing,\s*and\s*slashing\s*from\s*nonmagical/i,
   'contundente, perforante y cortante no mágico'],
  [/nonmagical\s*bludgeoning/i, 'contundente no mágico'],
  [/nonmagical\s*piercing/i,    'perforante no mágico'],
  [/nonmagical\s*slashing/i,    'cortante no mágico'],
];

function translateDamageString(raw) {
  if (!raw || !raw.trim()) return [];

  // Apply long-phrase replacements first to avoid splitting them
  let str = raw.trim();
  for (const [re, replacement] of PHRASE_MAP) {
    str = str.replace(re, replacement);
  }

  return str
    .split(/[;,]/)
    .map(part => {
      const t = part.trim().toLowerCase();
      return DMG_TYPE[t] ?? part.trim();
    })
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Proficiency bonus from CR
// ---------------------------------------------------------------------------
function profBonus(cr) {
  const n = parseFloat(cr) || 0;
  if (n <= 4)  return 2;
  if (n <= 8)  return 3;
  if (n <= 12) return 4;
  if (n <= 16) return 5;
  if (n <= 20) return 6;
  if (n <= 24) return 7;
  if (n <= 28) return 8;
  return 9;
}

// ---------------------------------------------------------------------------
// Format hit bonus as "+N" or "-N"
// ---------------------------------------------------------------------------
function fmtHit(n) {
  if (n === null || n === undefined) return '+0';
  return n >= 0 ? `+${n}` : `${n}`;
}

// ---------------------------------------------------------------------------
// Build dmg string from dice + bonus + type
// ---------------------------------------------------------------------------
function fmtDmg(dice, bonus, damageType) {
  const type = damageType ? (DMG_TYPE[damageType.toLowerCase()] ?? damageType) : '';
  const base  = dice || '';
  let   mod   = '';
  if (bonus && bonus > 0)  mod = `+${bonus}`;
  if (bonus && bonus < 0)  mod = `${bonus}`;
  return `${base}${mod}${type ? ' ' + type : ''}`.trim();
}

// ---------------------------------------------------------------------------
// Detect legendary resistance count from special_abilities
// ---------------------------------------------------------------------------
function legendaryResCount(specialAbilities) {
  if (!Array.isArray(specialAbilities)) return 0;
  for (const sa of specialAbilities) {
    if (/legendary resistance/i.test(sa.name || '')) {
      const match = (sa.desc || '').match(/(\d+)/);
      return match ? parseInt(match[1]) : 3;
    }
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Map one open5e monster → app creature template
// ---------------------------------------------------------------------------
function mapMonster(m) {
  const cr    = m.challenge_rating ?? '0';
  const crNum = parseFloat(cr) || 0;

  const hasLegendaryActions = Array.isArray(m.legendary_actions) && m.legendary_actions.length > 0;
  const legResCount          = legendaryResCount(m.special_abilities);
  const isLegendary          = hasLegendaryActions || legResCount > 0;
  const type = (crNum >= 17 || isLegendary) ? 'boss' : 'enemy';

  // Build weapons from actions that look like attacks
  const weapons = (m.actions || [])
    .filter(a => a.attack_bonus !== null && a.attack_bonus !== undefined)
    .map(a => ({
      name: a.name,
      hit:  fmtHit(a.attack_bonus),
      dmg:  fmtDmg(a.damage_dice, a.damage_bonus, a.damage_type),
    }));

  if (weapons.length === 0) {
    weapons.push({ name: 'Ataque', hit: '+0', dmg: '1 contundente' });
  }

  return {
    name:    m.name,
    type,
    cr:      String(cr),
    hp:      m.hit_points   ?? 1,
    ac:      m.armor_class  ?? 10,
    profBonus: profBonus(cr),
    ...(type === 'boss' && {
      legActCount: hasLegendaryActions ? m.legendary_actions.length : 3,
      legResCount: legResCount || 3,
    }),
    savingThrowProfs: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    stats: {
      str: m.strength     ?? 10,
      dex: m.dexterity    ?? 10,
      con: m.constitution ?? 10,
      int: m.intelligence ?? 10,
      wis: m.wisdom       ?? 10,
      cha: m.charisma     ?? 10,
    },
    weapons,
    resistances:     translateDamageString(m.damage_resistances),
    immunities:      translateDamageString(m.damage_immunities),
    vulnerabilities: translateDamageString(m.damage_vulnerabilities),
  };
}

// ---------------------------------------------------------------------------
// Map one open5e weapon → app weapon template
// ---------------------------------------------------------------------------
function mapWeapon(w) {
  const cat  = (w.category || '').toLowerCase();
  const dmgType = DMG_TYPE[(w.damage_type || '').toLowerCase()] ?? (w.damage_type || '');
  return {
    name:        w.name,
    dmg:         `${w.damage_dice || '1'} ${dmgType}`.trim(),
    category:    cat.includes('ranged') ? 'ranged' : 'melee',
    proficiency: cat.includes('martial') ? 'martial' : 'simple',
    mastery:     null,
  };
}

// ---------------------------------------------------------------------------
// Paginated fetch helper
// ---------------------------------------------------------------------------
async function fetchAll(startUrl) {
  const results = [];
  let url = startUrl;
  let page = 1;
  while (url) {
    process.stdout.write(`  page ${page}… `);
    const res  = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const data = await res.json();
    results.push(...(data.results ?? []));
    console.log(`(${data.results?.length ?? 0} items, total so far: ${results.length})`);
    url = data.next ?? null;
    page++;
  }
  return results;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  // --- Monsters ---
  console.log('\n🐉  Fetching monsters…');
  const rawMonsters = await fetchAll('https://api.open5e.com/v1/monsters/?limit=100');
  console.log(`  → ${rawMonsters.length} monsters fetched from open5e`);

  const existingMonstersRaw = await fs.readFile(path.join(DATA_DIR, 'monsters.json'), 'utf-8');
  const existingMonsters    = JSON.parse(existingMonstersRaw);
  const existingNames       = new Set(existingMonsters.map(m => m.name.toLowerCase()));

  const newMonsters = rawMonsters
    .filter(m => !existingNames.has((m.name || '').toLowerCase()))
    .map(mapMonster);

  const allMonsters = [...existingMonsters, ...newMonsters];
  await fs.writeFile(
    path.join(DATA_DIR, 'monsters.json'),
    JSON.stringify(allMonsters, null, 2),
    'utf-8',
  );
  console.log(`  ✓ monsters.json written (${existingMonsters.length} existing + ${newMonsters.length} new = ${allMonsters.length} total)`);

  // --- Weapons ---
  console.log('\n⚔️   Fetching weapons…');
  const rawWeapons = await fetchAll('https://api.open5e.com/v1/weapons/?limit=100');
  console.log(`  → ${rawWeapons.length} weapons fetched from open5e`);

  const existingWeaponsRaw = await fs.readFile(path.join(DATA_DIR, 'weapons.json'), 'utf-8');
  const existingWeapons    = JSON.parse(existingWeaponsRaw);
  const existingWNames     = new Set(existingWeapons.map(w => w.name.toLowerCase()));

  const newWeapons = rawWeapons
    .filter(w => !existingWNames.has((w.name || '').toLowerCase()))
    .map(mapWeapon);

  const allWeapons = [...existingWeapons, ...newWeapons];
  await fs.writeFile(
    path.join(DATA_DIR, 'weapons.json'),
    JSON.stringify(allWeapons, null, 2),
    'utf-8',
  );
  console.log(`  ✓ weapons.json written (${existingWeapons.length} existing + ${newWeapons.length} new = ${allWeapons.length} total)`);

  console.log('\n✅  Done!\n');
}

main().catch(err => { console.error(err); process.exit(1); });

import { CLASS_FEATURES } from '../data/classFeatures.js';
import { SUBCLASS_FEATURES } from '../data/subclassFeatures.js';
import { SKILLS, ARMOR_PROFS, WEAPON_PROFS } from '../constants/index.js';
import { getClassIconUrl } from '../icons/index.js';
import { getAllSpellsMap, normalizeSpellSearch } from './customSpells.js';
import { loadFactions } from './factions.js';

export const SHEET_TEMPLATES_STORAGE_KEY = 'dndTracker_SheetTemplates';
export const SHEET_BRANDING_STORAGE_KEY = 'dndTracker_SheetBranding';

export const DEFAULT_SHEET_BRANDING = {
  campaignTitle: '',
  motto: '',
  bannerLabel: 'Facción',
  bannerValue: '',
  showEmblem: false,
  emblemLabel: 'Emblema',
  emblemUrl: '',
  logoUrl: '',
  watermarkUrl: '',
  watermarkOpacity: 0.14,
  bottomOrnamentUrl: '',
  moduleBlockTitle: 'Progreso de Campaña',
  moduleRows: [
    { label: '', progress: 0 },
    { label: '', progress: 0 },
    { label: '', progress: 0 },
  ],
  moduleNotes: '',
};

// Swappable vintage engraving ornaments stored in /public/assets/sheet-ornaments/
export const SHEET_ORNAMENT_PATHS = {
  str: '/assets/sheet-ornaments/attr-str.jpg',
  dex: '/assets/sheet-ornaments/attr-dex.jpg',
  con: '/assets/sheet-ornaments/attr-con.jpg',
  int: '/assets/sheet-ornaments/attr-int.jpg',
  wis: '/assets/sheet-ornaments/attr-wis.jpg',
  cha: '/assets/sheet-ornaments/attr-cha.jpg',
  swords: '/assets/sheet-ornaments/spot-swords.jpg',
  backpack: '/assets/sheet-ornaments/spot-backpack.jpg',
  quill: '/assets/sheet-ornaments/spot-quill.jpg',
  bottomLaurel: '/assets/sheet-ornaments/bottom-laurel.svg',
  paperDoll: '/assets/sheet-ornaments/paper-doll.svg',
};

// True Stonehill-style arched double-line SVG frame for the 6 attribute columns
const SVG_ATTR_FRAME = `<svg class="orn-frame-svg" viewBox="0 0 120 220" preserveAspectRatio="none" aria-hidden="true">
  <path d="M12 4 H108 Q112 10 117 12 V190 Q114 202 60 216 Q6 202 3 190 V12 Q8 10 12 4 Z"
        fill="rgba(252,246,232,0.52)" stroke="var(--ink)" stroke-width="1.9" vector-effect="non-scaling-stroke"/>
  <path d="M14 8 H106 Q110 13 113 15 V188 Q110 198 60 211 Q10 198 7 188 V15 Q10 13 14 8 Z"
        fill="none" stroke="var(--accent)" stroke-width="0.95" opacity="0.88" vector-effect="non-scaling-stroke"/>
  <!-- Corner scroll curls -->
  <circle cx="11" cy="11" r="1.4" fill="var(--accent)" stroke="var(--ink)" stroke-width="0.6" vector-effect="non-scaling-stroke"/>
  <circle cx="109" cy="11" r="1.4" fill="var(--accent)" stroke="var(--ink)" stroke-width="0.6" vector-effect="non-scaling-stroke"/>
  <path d="M5 186 Q10 189 12 194 M115 186 Q110 189 108 194" fill="none" stroke="var(--ink)" stroke-width="0.85" vector-effect="non-scaling-stroke"/>
</svg>`;

// Hand-drawn concave-notched double-line cartouche frame for weapons, features, and bottom cards
const SVG_CARTOUCHE_FRAME = `<svg class="orn-frame-svg" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
  <path d="M10 3 H190 Q192 9 197 11 V109 Q192 111 190 117 H10 Q8 111 3 109 V11 Q8 9 10 3 Z"
        fill="rgba(252,246,232,0.48)" stroke="var(--ink)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
  <path d="M12.5 6.5 H187.5 Q189.5 11.5 193.5 13.5 V106.5 Q189.5 108.5 187.5 113.5 H12.5 Q10.5 108.5 6.5 106.5 V13.5 Q10.5 11.5 12.5 6.5 Z"
        fill="none" stroke="var(--accent)" stroke-width="0.8" opacity="0.82" vector-effect="non-scaling-stroke"/>
</svg>`;

// Sculpted ogee-crest HP center frame with top jewel stud
const SVG_HP_FRAME = `<svg class="orn-frame-svg" viewBox="0 0 220 92" preserveAspectRatio="none" aria-hidden="true">
  <path d="M16 10 Q60 10 110 3 Q160 10 204 10 Q210 16 216 20 V72 Q210 76 204 82 Q160 82 110 89 Q60 82 16 82 Q10 76 4 72 V20 Q10 16 16 10 Z"
        fill="rgba(253,248,236,0.68)" stroke="var(--ink)" stroke-width="2" vector-effect="non-scaling-stroke"/>
  <path d="M18 14 Q62 14 110 7.5 Q158 14 202 14 Q207 19 212 23 V69 Q207 73 202 78 Q158 78 110 84.5 Q62 78 18 78 Q13 73 8 69 V23 Q13 19 18 14 Z"
        fill="none" stroke="var(--accent)" stroke-width="0.9" opacity="0.9" vector-effect="non-scaling-stroke"/>
  <polygon points="110,1 116,7 110,13 104,7" fill="var(--ink)" stroke="var(--accent)" stroke-width="1"/>
</svg>`;

// Delicate engraved laurel wreath encircling the top-right EMBLEMA medallion
const SVG_LAUREL_WREATH = `<svg class="laurel-svg" viewBox="0 0 100 100" aria-hidden="true">
  <g fill="none" stroke="var(--ink)" stroke-linecap="round" stroke-linejoin="round">
    <path d="M48 92 C24 88 10 68 12 44 C13 28 21 16 32 10" stroke-width="1.4"/>
    <path d="M52 92 C76 88 90 68 88 44 C87 28 79 16 68 10" stroke-width="1.4"/>
    <g fill="#9e7f3f" fill-opacity="0.62" stroke-width="0.9">
      <ellipse cx="18" cy="70" rx="5.5" ry="2.4" transform="rotate(-48 18 70)"/>
      <ellipse cx="26" cy="77" rx="5.5" ry="2.4" transform="rotate(-12 26 77)"/>
      <ellipse cx="12" cy="57" rx="5.5" ry="2.4" transform="rotate(-68 12 57)"/>
      <ellipse cx="21" cy="61" rx="5.5" ry="2.4" transform="rotate(-24 21 61)"/>
      <ellipse cx="11" cy="43" rx="5.2" ry="2.2" transform="rotate(-84 11 43)"/>
      <ellipse cx="19" cy="45" rx="5.2" ry="2.2" transform="rotate(-38 19 45)"/>
      <ellipse cx="15" cy="29" rx="5" ry="2.1" transform="rotate(-108 15 29)"/>
      <ellipse cx="22" cy="31" rx="5" ry="2.1" transform="rotate(-55 22 31)"/>
      <ellipse cx="24" cy="18" rx="4.5" ry="2" transform="rotate(-125 24 18)"/>
      <ellipse cx="82" cy="70" rx="5.5" ry="2.4" transform="rotate(48 82 70)"/>
      <ellipse cx="74" cy="77" rx="5.5" ry="2.4" transform="rotate(12 74 77)"/>
      <ellipse cx="88" cy="57" rx="5.5" ry="2.4" transform="rotate(68 88 57)"/>
      <ellipse cx="79" cy="61" rx="5.5" ry="2.4" transform="rotate(24 79 61)"/>
      <ellipse cx="89" cy="43" rx="5.2" ry="2.2" transform="rotate(84 89 43)"/>
      <ellipse cx="81" cy="45" rx="5.2" ry="2.2" transform="rotate(38 81 45)"/>
      <ellipse cx="85" cy="29" rx="5" ry="2.1" transform="rotate(108 85 29)"/>
      <ellipse cx="78" cy="31" rx="5" ry="2.1" transform="rotate(55 78 31)"/>
      <ellipse cx="76" cy="18" rx="4.5" ry="2" transform="rotate(125 76 18)"/>
    </g>
    <circle cx="50" cy="92" r="2.2" fill="var(--accent)"/>
  </g>
</svg>`;

export function loadSheetBranding() {
  try {
    const raw = localStorage.getItem(SHEET_BRANDING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SHEET_BRANDING };
    const parsed = JSON.parse(raw);
  return {
      ...DEFAULT_SHEET_BRANDING,
      ...parsed,
      moduleRows: Array.isArray(parsed.moduleRows) && parsed.moduleRows.length > 0
        ? parsed.moduleRows
        : DEFAULT_SHEET_BRANDING.moduleRows,
    };
  } catch {
  return { ...DEFAULT_SHEET_BRANDING };
  }
}

export function saveSheetBranding(nextBranding) {
  const safe = { ...DEFAULT_SHEET_BRANDING, ...nextBranding };
  localStorage.setItem(SHEET_BRANDING_STORAGE_KEY, JSON.stringify(safe));
  return safe;
}

const SAVE_ABBR_ES = {
  STR: 'FUE', DEX: 'DES', CON: 'CON', INT: 'INT', WIS: 'SAB', CHA: 'CAR',
  FUE: 'FUE', DES: 'DES', SAB: 'SAB', CAR: 'CAR',
};

function capitalizeFirst(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function resolveSpellEntries(rawSpells) {
  if (!Array.isArray(rawSpells) || rawSpells.length === 0) return [];
  const allMap = getAllSpellsMap();
  const normalizedIndex = new Map();
  for (const [k, v] of Object.entries(allMap)) {
    normalizedIndex.set(normalizeSpellSearch(k), { name: k, ...v });
    if (v?.nameAlt) normalizedIndex.set(normalizeSpellSearch(v.nameAlt), { name: k, ...v });
  }

  return rawSpells.map(entry => {
    if (typeof entry === 'string') {
      const exact = allMap[entry];
      const found = exact ? { name: entry, ...exact } : normalizedIndex.get(normalizeSpellSearch(entry));
      if (!found) return { name: entry, level: 0, school: '', description: '' };
      const saveRaw = String(found.savingThrow || found.save || '').toUpperCase();
  return {
        ...found,
        name: entry,
        save: SAVE_ABBR_ES[saveRaw] || found.savingThrow || found.save || '—',
        desc: found.description || found.desc || '',
        prepared: true,
      };
    }
    if (entry && typeof entry === 'object') {
      const name = entry.name || 'Conjuro';
      const fallback = allMap[name] || normalizedIndex.get(normalizeSpellSearch(name)) || {};
      const merged = { ...fallback, ...entry };
      const saveRaw = String(merged.savingThrow || merged.save || '').toUpperCase();
  return {
        ...merged,
        name,
        level: Number(merged.level) || 0,
        save: SAVE_ABBR_ES[saveRaw] || merged.savingThrow || merged.save || '—',
        desc: merged.description || merged.desc || '',
        castingTime: merged.castingTime || merged.casting_time || '—',
        prepared: entry.prepared !== false,
      };
    }
    return null;
  }).filter(Boolean);
}

export const SPELLCASTING_ABILITY_BY_CLASS = {
  'Artificiero': 'int',
  'Bardo':       'cha',
  'Brujo':       'cha',
  'Clérigo':     'wis',
  'Druida':      'wis',
  'Explorador':  'wis',
  'Hechicero':   'cha',
  'Mago':        'int',
  'Paladín':     'cha',
};

export const HIT_DIE_BY_CLASS = {
  'Artificiero': 'd8',
  'Bárbaro':     'd12',
  'Bardo':       'd8',
  'Brujo':       'd8',
  'Clérigo':     'd8',
  'Druida':      'd8',
  'Explorador':  'd10',
  'Guerrero':    'd10',
  'Hechicero':   'd6',
  'Mago':        'd6',
  'Monje':       'd8',
  'Paladín':     'd10',
  'Pícaro':      'd8',
};

export const SAVING_THROW_PROFS_BY_CLASS = {
  'Artificiero': ['con', 'int'],
  'Bárbaro':     ['str', 'con'],
  'Bardo':       ['dex', 'cha'],
  'Brujo':       ['wis', 'cha'],
  'Clérigo':     ['wis', 'cha'],
  'Druida':      ['int', 'wis'],
  'Explorador':  ['str', 'dex'],
  'Guerrero':    ['str', 'con'],
  'Hechicero':   ['con', 'cha'],
  'Mago':        ['int', 'wis'],
  'Monje':       ['str', 'dex'],
  'Paladín':     ['wis', 'cha'],
  'Pícaro':      ['dex', 'int'],
};

const ABILITY_META = [
  { key: 'str', label: 'FUERZA',       img: SHEET_ORNAMENT_PATHS.str },
  { key: 'dex', label: 'DESTREZA',     img: SHEET_ORNAMENT_PATHS.dex },
  { key: 'con', label: 'CONSTITUCIÓN', img: SHEET_ORNAMENT_PATHS.con },
  { key: 'int', label: 'INTELIGENCIA', img: SHEET_ORNAMENT_PATHS.int },
  { key: 'wis', label: 'SABIDURÍA',    img: SHEET_ORNAMENT_PATHS.wis },
  { key: 'cha', label: 'CARISMA',      img: SHEET_ORNAMENT_PATHS.cha },
];

const SCHOOL_ES = {
  evocation: 'Evocación', abjuration: 'Abjuración', conjuration: 'Conjuración',
  illusion: 'Ilusión', transmutation: 'Transmutación', necromancy: 'Nigromancia',
  divination: 'Adivinación', enchantment: 'Encantamiento',
};

export function loadSheetTemplates() {
  try {
    const raw = localStorage.getItem(SHEET_TEMPLATES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
  return {};
  }
}

export function saveSheetTemplate(key, dataUrl) {
  const all = loadSheetTemplates();
  if (!dataUrl) delete all[key];
  else all[key] = dataUrl;
  localStorage.setItem(SHEET_TEMPLATES_STORAGE_KEY, JSON.stringify(all));
  return all;
}

export function templateKeyForClass(className) {
  return `class:${(className || 'default').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`;
}

export const SPELLS_TEMPLATE_KEY = 'spells:default';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function abilityMod(score) {
  const n = parseInt(score, 10);
  if (Number.isNaN(n)) return 0;
  return Math.floor((n - 10) / 2);
}

export function fmtMod(n) {
  const v = Number(n) || 0;
  return v >= 0 ? `+${v}` : `${v}`;
}

export function isSpellcaster(creature) {
  if (!creature) return false;
  if (Array.isArray(creature.spells) && creature.spells.length > 0) return true;
  const cls = creature.characterClass || '';
  if (SPELLCASTING_ABILITY_BY_CLASS[cls]) return true;
  const res = creature.classResources || {};
  if (Object.keys(res).some(k => k.startsWith('slot') || k === 'pactSlots' || k === 'cantrips')) return true;
  const sub = (creature.characterSubclass || creature.subclass || '').toLowerCase();
  if (sub.includes('mágico') || sub.includes('arcano')) return true;
  return false;
}

function getSpellSlotCounts(creature) {
  const slots = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const res = creature.classResources;
  if (res && typeof res === 'object' && !Array.isArray(res)) {
    for (let i = 1; i <= 9; i++) {
      const entry = res[`slot${i}`];
      if (entry && entry.max > 0) slots[i - 1] = entry.max;
    }
    if (res.pactSlots && res.pactSlots.max > 0) {
      const match = String(res.pactSlots.label || '').match(/(\d+)/);
      const lvl = match ? Math.min(9, Math.max(1, parseInt(match[1], 10))) : 1;
      slots[lvl - 1] = Math.max(slots[lvl - 1], res.pactSlots.max);
    }
  }
  return slots;
}

function getFeaturesForCreature(creature) {
  const cls = creature.characterClass || '';
  const sub = creature.characterSubclass || creature.subclass || '';
  const level = Math.max(1, parseInt(creature.characterLevel, 10) || 1);
  const items = [];

  const clsTable = CLASS_FEATURES[cls];
  if (clsTable) {
    Object.keys(clsTable)
      .map(Number)
      .filter(lv => lv <= level)
      .sort((a, b) => a - b)
      .forEach(lv => {
        (clsTable[lv] || []).forEach(f => {
          items.push({ level: lv, name: f.name, desc: f.desc, isSubclass: false });
        });
      });
  }

  const subTable = SUBCLASS_FEATURES?.[cls]?.[sub];
  if (subTable) {
    Object.keys(subTable)
      .map(Number)
      .filter(lv => lv <= level)
      .sort((a, b) => a - b)
      .forEach(lv => {
        (subTable[lv] || []).forEach(f => {
          items.push({ level: lv, name: f.name, desc: f.desc, isSubclass: true });
        });
      });
  }

  items.sort((a, b) => a.level - b.level || (a.isSubclass ? 1 : -1));
  return items;
}

function getAssetAbsoluteUrl(path) {
  if (!path) return '';
  if (path.startsWith('http') || path.startsWith('data:')) return path;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path.startsWith('/') ? '' : '/'}${path}`;
  }
  return path;
}

function getSavingThrowSet(creature) {
  const explicit = creature.saveProfs || creature.savingThrowProfs;
  if (explicit && typeof explicit === 'object') {
    if (Array.isArray(explicit)) return new Set(explicit);
    return new Set(Object.keys(explicit).filter(k => explicit[k]));
  }
  return new Set(SAVING_THROW_PROFS_BY_CLASS[creature.characterClass] || []);
}

function getClassResourceCards(creature) {
  const res = creature.classResources;
  if (!res || typeof res !== 'object' || Array.isArray(res)) return [];
  const skip = new Set(['cantrips', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8', 'slot9', 'pactSlots']);
  return Object.entries(res)
    .filter(([k, v]) => !skip.has(k) && v && (v.max > 0 || v.current > 0))
    .map(([, v]) => ({
      label: v.label || '',
      current: v.current ?? 0,
      max: v.max ?? 0,
      rest: v.restType === 'short' ? 'Corto' : v.restType === 'turn' ? 'Turno' : 'Largo',
    }));
}

function matchEquipmentSlots(items = []) {
  const slots = {
    head: '', armor: '', cloak: '', gloves: '', amulet: '', rings: '', belt: '', boots: '', shield: '',
  };
  const rules = [
    ['head',   /yelmo|casco|sombrero|capucha|tiara|corona|diadema|helm|hat|circlet|hood/i],
    ['armor',  /armadura|cota|coraza|peto|cuero|brigantina|placas|malla|túnica|tunica|armor|mail|plate|leather|robe/i],
    ['cloak',  /capa|manto|abrigo|cloak|mantle|cape/i],
    ['gloves', /guante|brazal|manopla|muñequera|glove|gauntlet|bracer/i],
    ['amulet', /amuleto|collar|colgante|medallón|medallon|amulet|necklace|pendant|periapt/i],
    ['rings',  /anillo|sello|sortija|ring|signet/i],
    ['belt',   /cinturón|cinturon|faja|belt|girdle|sash/i],
    ['boots',  /bota|greba|sandalia|zapato|boot|greave/i],
    ['shield', /escudo|foco|varita|bastón|baston|orbe|totem|tótem|shield|wand|staff|orb|rod/i],
  ];
  for (const it of items) {
    const name = typeof it === 'string' ? it : (it?.name || '');
    if (!name) continue;
    const explicitSlot = typeof it === 'object' ? String(it?.slot || '').toLowerCase() : '';
    if (explicitSlot && slots[explicitSlot] === '') {
      slots[explicitSlot] = name;
      continue;
    }
    for (const [key, rx] of rules) {
      if (!slots[key] && rx.test(name)) {
        slots[key] = name;
        break;
      }
    }
  }
  return slots;
}

export function extractSheetData(creature) {
  const c = creature || {};
  const level = Math.max(1, parseInt(c.characterLevel, 10) || 1);
  const pb = c.profBonus !== undefined && c.profBonus !== ''
    ? (parseInt(c.profBonus, 10) || 2)
    : (level >= 17 ? 6 : level >= 13 ? 5 : level >= 9 ? 4 : level >= 5 ? 3 : 2);
  const stats = c.stats || { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
  const skillProfs = c.skillProfs || {};
  const saveSet = getSavingThrowSet(c);

  const wisMod = abilityMod(stats.wis);
  const dexMod = abilityMod(stats.dex);
  const percProf = skillProfs.percepcion ?? skillProfs.perception;
  const passivePerception = 10 + wisMod + (percProf === 'expertise' ? pb * 2 : percProf ? pb : 0);
  const passiveInsight = 10 + wisMod + (skillProfs.perspicacia === 'expertise' ? pb * 2 : skillProfs.perspicacia ? pb : 0);
  const initMod = c.initiativeBonus !== undefined && c.initiativeBonus !== ''
    ? Number(c.initiativeBonus)
    : dexMod;

  const spellAbilityKey = SPELLCASTING_ABILITY_BY_CLASS[c.characterClass] || 'int';
  const spellAbilityMod = abilityMod(stats[spellAbilityKey]);
  const spellAttackBonus = spellAbilityMod + pb;
  const spellSaveDc = 8 + spellAbilityMod + pb;

  const spells = resolveSpellEntries(c.spells);
  const cantripsCount = spells.filter(s => (Number(s.level) || 0) === 0).length;
  const preparedCount = spells.filter(s => (Number(s.level) || 0) > 0 && s.prepared !== false).length;

  const feats = Array.isArray(c.feats)
    ? c.feats.map(f => (typeof f === 'string' ? f : f?.name || '')).filter(Boolean)
    : [];

  let faction = null;
  if (c.factionId) {
    try {
      const found = loadFactions().find(f => f.id === c.factionId);
      if (found) {
        faction = {
          name: found.name || 'Facción',
          color: found.color || '#1d2d44',
          iconImage: found.iconImage ? getAssetAbsoluteUrl(found.iconImage) : '',
        };
      }
    } catch { /* ignore */ }
  }

  const rawNotes = c.notes;
  let notesText = '';
  if (typeof rawNotes === 'string') {
    notesText = rawNotes.trim();
  } else if (Array.isArray(rawNotes)) {
    notesText = rawNotes
      .map(n => {
        if (typeof n === 'string') return n.trim();
        if (n && typeof n === 'object') {
          const t = n.title || n.label || '';
          const b = n.text || n.content || n.body || '';
          return [t, b].filter(Boolean).join(': ').trim();
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  } else if (rawNotes != null) {
    notesText = String(rawNotes).trim();
  }

  return {
    id: c.id || '',
    name: c.name || 'Personaje',
    tokenUrl: c.token ? getAssetAbsoluteUrl(c.token) : '',
    faction,
    race: capitalizeFirst(c.race || ''),
    background: capitalizeFirst(c.background || ''),
    alignment: capitalizeFirst(c.alignment || ''),
    characterClass: c.characterClass || '',
    subclass: c.characterSubclass || c.subclass || '',
    level,
    pb,
    ac: c.ac ?? '—',
    speed: c.speed ?? 30,
    initMod,
    maxHp: c.maxHp ?? 0,
    currentHp: c.currentHp ?? 0,
    tempHp: c.tempHp ?? 0,
    hitDie: HIT_DIE_BY_CLASS[c.characterClass] || 'd8',
    deathSaves: c.deathSaves || { successes: 0, failures: 0 },
    passivePerception,
    passiveInsight,
    stats,
    saveSet,
    skillProfs,
    weapons: Array.isArray(c.weapons) ? c.weapons : [],
    spells,
    cantripsCount,
    preparedCount,
    spellAbilityKey,
    spellAttackBonus,
    spellSaveDc,
    slotCounts: getSpellSlotCounts(c),
    features: getFeaturesForCreature(c),
    feats,
    racialTraits: c.racialTraits || '',
    languages: c.languages || '',
    tools: c.tools || c.otherProfs || '',
    notes: notesText,
    items: Array.isArray(c.items) ? c.items : [],
    coins: {
      gp: c.gold || 0,
      ep: c.electrum || 0,
      sp: c.silver || 0,
      cp: c.copper || 0,
    },
    armorProfs: Array.isArray(c.armorProf) ? c.armorProf : [],
    weaponProfs: Array.isArray(c.weaponProf) ? c.weaponProf : [],
    resistances: Array.isArray(c.resistances) ? c.resistances.filter(Boolean) : [],
    immunities: Array.isArray(c.immunities) ? c.immunities.filter(Boolean) : [],
    vulnerabilities: Array.isArray(c.vulnerabilities) ? c.vulnerabilities.filter(Boolean) : [],
    fightingStyle: typeof c.fightingStyle === 'string' ? c.fightingStyle.trim() : '',
    resourceCards: getClassResourceCards(c),
    companion: c.companion
      ? (typeof c.companion === 'string' ? c.companion : (c.companion.name || c.companion.species || ''))
      : '',
    concentrationSpell: typeof c.concentrationSpell === 'string' ? c.concentrationSpell.trim() : '',
    equipmentSlots: matchEquipmentSlots(Array.isArray(c.items) ? c.items : []),
    classIconUrl: c.characterClass ? getAssetAbsoluteUrl(getClassIconUrl(c.characterClass)) : '',
    isCaster: isSpellcaster(c),
  };
}

function renderAbilityColumn(data, meta) {
  const score = parseInt(data.stats?.[meta.key], 10);
  const safeScore = Number.isNaN(score) ? 10 : score;
  const mod = abilityMod(safeScore);
  const hasSave = data.saveSet.has(meta.key);
  const saveVal = mod + (hasSave ? data.pb : 0);
  const skills = SKILLS.filter(s => s.ability === meta.key);

  const skillRows = skills.map(s => {
    const rawProf = data.skillProfs?.[s.key];
    const isExp = rawProf === 'expertise';
    const prof = Boolean(rawProf);
    const val = mod + (isExp ? data.pb * 2 : prof ? data.pb : 0);
    return `
      <div class="st-skill ${prof ? 'is-prof' : ''}">
        <span class="st-dot ${isExp ? 'exp' : prof ? 'on' : ''}"></span>
        <span class="st-val">${fmtMod(val)}</span>
        <span class="st-lbl">${escapeHtml(s.label)}</span>
      </div>`;
  }).join('');

  return `
    <div class="attr-card orn-hosted">
      ${SVG_ATTR_FRAME}
      <div class="orn-inner">
        <div class="attr-title">${meta.label}</div>
        <div class="attr-dial-row">
          <div class="attr-score-circle">${safeScore}</div>
          <div class="attr-mod-wrap">
            <div class="attr-mod-circle">${fmtMod(mod)}</div>
            <div class="attr-mod-lbl">MOD.</div>
          </div>
        </div>
        <div class="attr-skills-list">
          <div class="st-skill is-save">
            <span class="st-dot ${hasSave ? 'on' : ''}"></span>
            <span class="st-val">${fmtMod(saveVal)}</span>
            <span class="st-lbl">Salvación</span>
          </div>
          ${skillRows}
        </div>
        <div class="attr-icon-wrap" aria-hidden="true">
          <img src="${escapeHtml(getAssetAbsoluteUrl(meta.img))}" class="etching-spot" alt="" />
        </div>
      </div>
    </div>`;
}

function renderMainPageHtml(data, opts = {}) {
  const {
    theme = 'parchment',
    customBgUrl = '',
    overlayOpacity = 1,
    includePortrait = true,
    includeEquipment = true,
    includeNotes = true,
    branding = DEFAULT_SHEET_BRANDING,
  } = opts;

  const isLight = theme === 'bw';
  const hasCustomBg = Boolean(customBgUrl);
  const bgUrl = isLight ? '' : (customBgUrl || getAssetAbsoluteUrl('/assets/sheet-parchment.jpg'));
  const pageCls = `sheet-page ${isLight ? 'theme-bw' : (hasCustomBg ? 'has-custom-bg' : 'has-parchment-asset')}`;

  const campaignTitle = branding.campaignTitle || data.characterClass || 'Crónica de Aventurero';
  const motto = branding.motto || (data.subclass ? `${data.characterClass} · ${data.subclass}` : (data.characterClass ? `${data.characterClass} · Nivel ${data.level}` : 'Fuerza · Honor · Destino'));
  const bannerLabel = branding.bannerLabel || 'Facción';
  const bannerValue = branding.bannerValue || data.faction?.name || data.subclass || '';
  const factionIconUrl = data.faction?.iconImage || '';
  const factionColor = data.faction?.color || '#1d2d44';
  const leftImageUrl = (includePortrait && data.tokenUrl) || branding.logoUrl || data.classIconUrl || '';
  const isLeftPortrait = Boolean(includePortrait && data.tokenUrl);
  const isLeftCustomLogo = !isLeftPortrait && Boolean(branding.logoUrl);
  const showEmblem = Boolean(branding.showEmblem);
  const emblemLabel = branding.emblemLabel || 'Emblema';
  const emblemUrl = branding.emblemUrl || '';
  const watermarkUrl = branding.watermarkUrl || '';
  const watermarkOpacity = Number(branding.watermarkOpacity) || 0.14;

  const dsSucc = Number(data.deathSaves?.successes) || 0;
  const dsFail = Number(data.deathSaves?.failures) || 0;
  const dsRow = (count, isDiamond = false) => [0, 1, 2].map(i => `<span class="ds-mark ${isDiamond ? 'diamond' : 'circle'} ${i < count ? 'on' : ''}"></span>`).join('');

  const weaponsRows = data.weapons.slice(0, 5).map(w => {
    const propParts = [];
    if (w.range) propParts.push(`Alc. ${w.range}`);
    if (w.properties) propParts.push(Array.isArray(w.properties) ? w.properties.join(', ') : w.properties);
    if (w.charges?.max > 0) propParts.push(`${w.charges.max} cargas`);
    if (w.selectedAmmoId) {
      const ammo = data.items.find(it => typeof it === 'object' && it?.id === w.selectedAmmoId);
      if (ammo) propParts.push(`${ammo.name || 'Mun.'} ×${ammo.qty ?? 1}`);
    }
    return `
    <tr>
      <td class="wt-name">${escapeHtml(w.name || '—')}</td>
      <td class="wt-hit">${escapeHtml(w.hit || w.atkBonus || '—')}</td>
      <td class="wt-dmg">${escapeHtml(w.dmg || w.damage || '—')}</td>
      <td class="wt-type">${escapeHtml(w.type || w.damageType || '')}</td>
      <td class="wt-prop">${escapeHtml(propParts.join(' · '))}</td>
    </tr>`;
  }).join('');
  const paddedWeaponRows = weaponsRows + '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>'.repeat(Math.max(0, 4 - Math.min(5, data.weapons.length)));

  const defParts = [];
  if (data.resistances.length) defParts.push(`<strong>Res.:</strong> ${escapeHtml(data.resistances.join(', '))}`);
  if (data.immunities.length) defParts.push(`<strong>Inm.:</strong> ${escapeHtml(data.immunities.join(', '))}`);
  if (data.vulnerabilities.length) defParts.push(`<strong>Vuln.:</strong> ${escapeHtml(data.vulnerabilities.join(', '))}`);
  const defensesLineHtml = defParts.length > 0 ? `<div class="def-strip">${defParts.join(' &nbsp;·&nbsp; ')}</div>` : '';

  const resStripHtml = data.resourceCards.length > 0
    ? `<div class="cls-res-strip">${data.resourceCards.slice(0, 4).map(r => `<span class="cls-res-pill"><strong>${escapeHtml(r.label)}:</strong> ____/${r.max}</span>`).join('')}</div>`
    : '';

  const companionHtml = data.companion
    ? `<div class="line-item"><strong>Compañero / Invocación:</strong> ${escapeHtml(data.companion)}</div>`
    : '';

  const fightingStyleHtml = data.fightingStyle
    ? `<div class="line-item"><strong>Estilo de Combate:</strong> ${escapeHtml(data.fightingStyle)}</div>`
    : '';

  // Summarize class features cleanly in the box (full text overflows neatly to Page 1b)
  const mainFeatures = data.features.slice(0, 5);
  const featSummaryHtml = mainFeatures.length > 0
    ? mainFeatures.map(f => `<div class="line-item"><strong>Nv.${f.level} ${escapeHtml(f.name)}:</strong> ${escapeHtml(String(f.desc || '').slice(0, 74))}${String(f.desc || '').length > 74 ? '…' : ''}</div>`).join('')
    : '<div class="line-empty">Sin rasgos de clase cargados todavía.</div>';

  const overflowCount = Math.max(0, data.features.length - 5);
  const profTextParts = [];
  if (data.armorProfs.length) profTextParts.push(`<strong>Armaduras:</strong> ${escapeHtml(data.armorProfs.join(', '))}`);
  if (data.weaponProfs.length) profTextParts.push(`<strong>Armas:</strong> ${escapeHtml(data.weaponProfs.join(', '))}`);
  if (data.tools) profTextParts.push(`<strong>Herramientas:</strong> ${escapeHtml(data.tools)}`);
  if (data.languages) profTextParts.push(`<strong>Idiomas:</strong> ${escapeHtml(data.languages)}`);

  const invText = includeEquipment
    ? data.items.slice(0, 8).map(it => typeof it === 'string' ? it : `${it.name || ''}${it.qty > 1 ? ` ×${it.qty}` : ''}`).filter(Boolean).join(' · ')
    : '';
  const coinsLine = includeEquipment
    ? `Oro ${data.coins.gp} · Elec ${data.coins.ep} · Plata ${data.coins.sp} · Cobre ${data.coins.cp}`
    : '';

  const modRows = (Array.isArray(branding.moduleRows) ? branding.moduleRows : DEFAULT_SHEET_BRANDING.moduleRows).slice(0, 4);
  const modRowsHtml = modRows.map(r => {
    const prog = Math.max(0, Math.min(5, parseInt(r.progress, 10) || 0));
    const diamonds = [0, 1, 2, 3, 4].map(i => `<span class="mod-diamond ${i < prog ? 'on' : ''}"></span>`).join('');
    return `<div class="mod-row"><span class="mod-row-lbl">${escapeHtml(r.label || '—')}</span><span class="mod-diamonds">${diamonds}</span></div>`;
  }).join('');

  return `
  <section class="${pageCls}">
    ${bgUrl ? `<img src="${escapeHtml(bgUrl)}" class="sheet-bg-img" style="opacity:${overlayOpacity}" alt="" />` : ''}
    ${watermarkUrl && !isLight ? `<img src="${escapeHtml(watermarkUrl)}" class="sheet-watermark" style="opacity:${watermarkOpacity}" alt="" />` : ''}
    <div class="sheet-content">
      <!-- 1. Editorial Crest Header -->
      <header class="st-header ${showEmblem ? 'with-emblem' : 'no-emblem'}">
        <div class="st-crest-col">
          ${leftImageUrl
            ? `<div class="st-crest-frame ${isLeftPortrait ? 'is-portrait' : ''}"><img src="${escapeHtml(leftImageUrl)}" class="${isLeftPortrait ? 'crest-portrait' : (isLeftCustomLogo ? 'crest-custom' : 'crest-icon')}" alt="" /></div>`
            : `<div class="st-crest-frame"><span class="crest-fallback">⚔</span></div>`}
        </div>

        <div class="st-title-col">
          <h1 class="st-campaign-title">${escapeHtml(campaignTitle)}</h1>
          <div class="st-motto-ribbon">${escapeHtml(motto)}</div>
          <div class="st-identity-row">
            <div class="id-field wide">
              <span class="id-lbl">NOMBRE</span>
              <span class="id-val">${escapeHtml(data.name)}</span>
            </div>
            <div class="id-field lvl">
              <span class="id-lbl">NIVEL</span>
              <span class="id-circle">${data.level}</span>
            </div>
          </div>
          <div class="st-identity-row small">
            <div class="id-field">
              <span class="id-lbl">ORIGEN</span>
              <span class="id-val">${escapeHtml(data.background || '—')}</span>
            </div>
            <div class="id-field">
              <span class="id-lbl">RAZA</span>
              <span class="id-val">${escapeHtml(data.race || '—')}</span>
            </div>
          </div>
        </div>

        <div class="st-right-badges ${showEmblem ? 'with-emblem' : 'no-emblem'}">
          ${factionIconUrl ? `
          <div class="st-pennant has-img-only" title="${escapeHtml(bannerValue || 'Facción')}">
            <img src="${escapeHtml(factionIconUrl)}" class="pennant-full-img" alt="${escapeHtml(bannerValue || '')}" />
          </div>` : `
          <div class="st-pennant" style="${theme === 'bw' ? '' : `background: linear-gradient(180deg, ${escapeHtml(factionColor)} 0%, #1a2433 100%);`}">
            <div class="pennant-cap">${escapeHtml(bannerLabel)}</div>
            <div class="pennant-body">${escapeHtml(bannerValue || '—')}</div>
          </div>`}
          ${showEmblem ? `
          <div class="st-emblem-wrap">
            <div class="emblem-lbl">${escapeHtml(emblemLabel)}</div>
            <div class="emblem-laurel-box">
              ${SVG_LAUREL_WREATH}
              <div class="emblem-ring">
                ${emblemUrl
                  ? `<img src="${escapeHtml(emblemUrl)}" class="emblem-portrait" alt="" />`
                  : `<span class="emblem-fallback">✦</span>`}
              </div>
            </div>
          </div>` : ''}
        </div>
      </header>

      <!-- 2. Combat Vitals Strip -->
      <section class="vitals-strip">
        <div class="vitals-row-top">
          <div class="vs-box shield">
            <div class="vs-lbl">CLASE DE ARMADURA</div>
            <div class="vs-val big">${escapeHtml(data.ac)}</div>
          </div>
          <div class="vs-box round">
            <div class="vs-lbl">INICIATIVA</div>
            <div class="vs-val">${fmtMod(data.initMod)}</div>
          </div>
          <div class="vs-box round">
            <div class="vs-lbl">VELOCIDAD</div>
            <div class="vs-val">${escapeHtml(data.speed)} <small>ft</small></div>
          </div>
          <div class="vs-hp-center orn-hosted">
            ${SVG_HP_FRAME}
            <div class="orn-inner hp-inner-pad">
              <div class="hp-top-lbl">PUNTOS DE GOLPE ACTUALES</div>
              <div class="hp-cur-val">&nbsp;</div>
              <div class="hp-divider"></div>
              <div class="hp-max-row"><span>PG MÁXIMOS:</span> <strong>${data.maxHp}</strong></div>
            </div>
          </div>
          <div class="vs-box round">
            <div class="vs-lbl">PUNTOS TEMP.</div>
            <div class="vs-val">&nbsp;</div>
          </div>
          <div class="vs-box hd">
            <div class="vs-lbl">DADOS DE GOLPE</div>
            <div class="vs-val">${data.level}<small>${data.hitDie}</small></div>
          </div>
          <div class="vs-ds">
            <div class="vs-lbl">SALV. MUERTE</div>
            <div class="ds-grid">${dsRow(dsSucc, true)}${dsRow(dsFail, false)}</div>
          </div>
        </div>
        <div class="vitals-row-sub">
          <div class="sub-strip-left">
            <span class="sub-lbl">BONIFICADOR POR COMPETENCIA</span>
            <span class="sub-circle">+${data.pb}</span>
          </div>
          <div class="sub-strip-right">
            <div class="pas-box"><span class="sub-lbl">PERCEPCIÓN PASIVA</span><strong>${data.passivePerception}</strong></div>
            <div class="pas-box"><span class="sub-lbl">PERSPICACIA PASIVA</span><strong>${data.passiveInsight}</strong></div>
          </div>
        </div>
      </section>

      <!-- 3. 6 Vertical Attribute Columns -->
      <section class="attr-grid">
        ${ABILITY_META.map(m => renderAbilityColumn(data, m)).join('')}
      </section>

      <!-- 4. Spellcasting Box + Wide Weapons Table -->
      <section class="weapons-row">
        <div class="spell-mini-box orn-hosted">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">CONJUROS</div>
            <div class="sm-line"><span>ATAQUE</span><strong>${data.isCaster ? fmtMod(data.spellAttackBonus) : '—'}</strong></div>
            <div class="sm-line"><span>CD SALV.</span><strong>${data.isCaster ? data.spellSaveDc : '—'}</strong></div>
            ${data.isCaster ? `<div class="sm-sub">${data.cantripsCount} trucos · ${data.preparedCount} prep.</div>` : `<div class="sm-sub">Sin magia</div>`}
          </div>
        </div>
        <div class="weapons-wide-box orn-hosted">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">ARMAS Y ATAQUES</div>
            <table class="st-weapons-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th style="text-align:center;">Ataque</th>
                  <th>Daño</th>
                  <th>Tipo</th>
                  <th>Propiedades</th>
                </tr>
              </thead>
              <tbody>${paddedWeaponRows}</tbody>
            </table>
            ${defensesLineHtml}
            ${resStripHtml}
          </div>
        </div>
      </section>

      <!-- 5. 3-Column Features / Species / Feats -->
      <section class="trio-row">
        <div class="scroll-panel orn-hosted">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">CARACTERÍSTICAS DE CLASE</div>
            <div class="panel-body">
              ${fightingStyleHtml}
              ${companionHtml}
              ${featSummaryHtml}
              ${overflowCount > 0 ? `<div class="line-more">+${overflowCount} rasgos más en la página siguiente →</div>` : ''}
            </div>
          </div>
        </div>
        <div class="scroll-panel orn-hosted">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">RASGOS DE ESPECIE</div>
            <div class="panel-body">
              ${data.racialTraits ? escapeHtml(data.racialTraits) : `<div class="line-empty">${escapeHtml(data.race || 'Sin rasgos registrados')}</div>`}
            </div>
          </div>
        </div>
        <div class="scroll-panel orn-hosted">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">DOTES</div>
            <div class="panel-body">
              ${data.feats.length > 0 ? data.feats.map(fn => `<div class="line-item">• ${escapeHtml(fn)}</div>`).join('') : '<div class="line-empty">Sin dotes registradas</div>'}
            </div>
          </div>
        </div>
      </section>

      <!-- 6. 4-Column Bottom: Profs / Inventory / Notes / Custom Module Block -->
      <section class="quad-row">
        <div class="scroll-panel orn-hosted has-spot">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">COMPETENCIAS Y HERRAMIENTAS</div>
            <div class="panel-body small">${profTextParts.length > 0 ? profTextParts.join('<br/>') : '<div class="line-empty">—</div>'}</div>
          </div>
          <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.swords))}" class="panel-spot etching-spot" alt="" />
        </div>
        <div class="scroll-panel orn-hosted has-spot">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">INVENTARIO</div>
            <div class="panel-body small">
              ${coinsLine ? `<div class="coins-pill">${coinsLine}</div>` : ''}
              ${invText ? escapeHtml(invText) : '<div class="line-empty">—</div>'}
            </div>
          </div>
          <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.backpack))}" class="panel-spot etching-spot" alt="" />
        </div>
        <div class="scroll-panel orn-hosted has-spot">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">NOTAS</div>
            <div class="panel-body small">${includeNotes && data.notes ? escapeHtml(data.notes) : '<div class="line-empty">—</div>'}</div>
          </div>
          <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.quill))}" class="panel-spot etching-spot" alt="" />
        </div>
        <div class="scroll-panel orn-hosted module-panel">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">${escapeHtml(branding.moduleBlockTitle || 'PROGRESO DE CAMPAÑA')}</div>
            <div class="panel-body small">
              ${modRowsHtml}
              ${branding.moduleNotes ? `<div class="mod-notes"><strong>Obs.:</strong> ${escapeHtml(branding.moduleNotes)}</div>` : ''}
            </div>
          </div>
        </div>
      </section>

      <!-- Bottom center colophon book & laurel ornament (swappable) -->
      <div class="bottom-colophon" aria-hidden="true">
        <img src="${escapeHtml(branding.bottomOrnamentUrl || getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.bottomLaurel))}" class="colophon-img etching-spot" alt="" />
      </div>
    </div>
  </section>`;
}

function renderOverflowPageHtml(data, opts = {}) {
  const { theme = 'parchment', customBgUrl = '', overlayOpacity = 1, branding = DEFAULT_SHEET_BRANDING } = opts;
  const extraFeatures = data.features.slice(5);
  if (extraFeatures.length === 0) return '';

  const isLight = theme === 'bw';
  const bgUrl = isLight ? '' : (customBgUrl || getAssetAbsoluteUrl('/assets/sheet-parchment.jpg'));
  const pageCls = `sheet-page ${isLight ? 'theme-bw' : (customBgUrl ? 'has-custom-bg' : 'has-parchment-asset')}`;

  return `
  <section class="${pageCls}">
    ${bgUrl ? `<img src="${escapeHtml(bgUrl)}" class="sheet-bg-img" style="opacity:${overlayOpacity}" alt="" />` : ''}
    ${branding.watermarkUrl && !isLight ? `<img src="${escapeHtml(branding.watermarkUrl)}" class="sheet-watermark" style="opacity:${Number(branding.watermarkOpacity) || 0.14}" alt="" />` : ''}
    <div class="sheet-content">
      <div class="overflow-hdr">
        <div class="overflow-title">${escapeHtml(data.name)} · Características Completas</div>
        <div class="overflow-sub">${escapeHtml(data.characterClass || 'Aventurero')} Nv.${data.level}${data.subclass ? ` · ${escapeHtml(data.subclass)}` : ''}</div>
      </div>
      <div class="overflow-grid">
        ${extraFeatures.map(f => `
          <div class="scroll-panel feat-overflow-card">
            <div class="panel-hdr">NV.${f.level} · ${escapeHtml(f.name)}</div>
            <div class="panel-body small">${escapeHtml(f.desc)}</div>
          </div>`).join('')}
      </div>
    </div>
  </section>`;
}

function renderSpellCard(spell) {
  if (!spell) {
    return `
      <div class="spell-card empty">
        <div class="spell-lvl-badge"><span>NIVEL</span><strong>&nbsp;</strong></div>
        <div class="spell-name">&nbsp;</div>
        <div class="spell-meta-grid">
          <div class="sm-item"><span>Rango</span><strong>&nbsp;</strong></div>
          <div class="sm-item"><span>Tiempo</span><strong>&nbsp;</strong></div>
          <div class="sm-item"><span>Salvación</span><strong>&nbsp;</strong></div>
          <div class="sm-item"><span>Duración</span><strong>&nbsp;</strong></div>
        </div>
        <div class="spell-effect"></div>
        <div class="spell-footer"><span class="prep-dot"></span> Preparado</div>
      </div>`;
  }

  const lvl = Number(spell.level) || 0;
  const school = SCHOOL_ES[String(spell.school || '').toLowerCase()] || spell.school || '';
  const comps = String(spell.components || '').toUpperCase();
  const hasV = comps.includes('V');
  const hasS = comps.includes('S') || comps.includes('G');
  const hasM = comps.includes('M');
  const isRitual = Boolean(spell.ritual);
  const isConc = Boolean(spell.concentration);
  const isPrep = spell.prepared !== false;
  const desc = spell.desc || spell.description || '';
  const saveLabel = spell.save || spell.savingThrow || '—';

  return `
    <div class="spell-card">
      <div class="spell-lvl-badge ${lvl === 0 ? 'cantrip' : ''}"><span>${lvl === 0 ? 'TRUCO' : 'NIVEL'}</span><strong>${lvl === 0 ? 'T' : lvl}</strong></div>
      <div class="spell-name">${escapeHtml(spell.name || 'Conjuro')}</div>
      <div class="spell-school">${escapeHtml(school)}${lvl === 0 ? ' · Truco' : ''}</div>
      <div class="spell-meta-grid">
        <div class="sm-item"><span>Rango</span><strong>${escapeHtml(spell.range || '—')}</strong></div>
        <div class="sm-item"><span>Tiempo</span><strong>${escapeHtml(spell.castingTime || spell.casting_time || '—')}</strong></div>
        <div class="sm-item"><span>Salvación</span><strong>${escapeHtml(saveLabel)}</strong></div>
        <div class="sm-item"><span>Duración</span><strong>${escapeHtml(spell.duration || '—')}</strong></div>
      </div>
      <div class="spell-flags">
        <span class="flag ${isRitual ? 'on' : ''}">R</span>
        <span class="flag ${isConc ? 'on' : ''}">C</span>
        <span class="flag-sep">·</span>
        <span class="flag ${hasV ? 'on' : ''}">V</span>
        <span class="flag ${hasS ? 'on' : ''}">G</span>
        <span class="flag ${hasM ? 'on' : ''}">M</span>
      </div>
      <div class="spell-effect">${escapeHtml(desc)}</div>
      <div class="spell-footer"><span class="prep-dot ${isPrep ? 'on' : ''}"></span> ${isPrep ? 'Preparado' : 'No preparado'}</div>
    </div>`;
}

function renderSpellPagesHtml(data, opts = {}) {
  if (!data.isCaster) return '';
  const { theme = 'parchment', customSpellsBgUrl = '', overlayOpacity = 1, branding = DEFAULT_SHEET_BRANDING } = opts;
  const isLight = theme === 'bw';
  const spellsBgUrl = isLight ? '' : (customSpellsBgUrl || getAssetAbsoluteUrl('/assets/sheet-parchment-spells.jpg'));
  const pageCls = `sheet-page spells-page ${isLight ? 'theme-bw' : (customSpellsBgUrl ? 'has-custom-bg' : 'has-parchment-asset')}`;

  const sortedSpells = [...data.spells].sort((a, b) => (Number(a.level) || 0) - (Number(b.level) || 0) || String(a.name || '').localeCompare(String(b.name || '')));
  const perPage = 12;
  const totalPages = Math.max(1, Math.ceil(sortedSpells.length / perPage));
  const pages = [];

  for (let p = 0; p < totalPages; p++) {
    const chunk = sortedSpells.slice(p * perPage, (p + 1) * perPage);
    while (chunk.length < perPage) chunk.push(null);

    const slotCols = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(lvl => {
      const max = data.slotCounts[lvl - 1] || 0;
      const dots = Array.from({ length: Math.min(4, Math.max(max, lvl <= 3 ? 3 : lvl <= 6 ? 2 : 1)) })
        .map((_, idx) => `<span class="slot-dot ${idx < max ? 'avail' : 'dim'}"></span>`)
        .join('');
      return `<div class="slot-col"><div class="slot-hdr">${lvl}º</div>${dots}</div>`;
    }).join('');

    pages.push(`
      <section class="${pageCls}">
        ${spellsBgUrl ? `<img src="${escapeHtml(spellsBgUrl)}" class="sheet-bg-img" style="opacity:${overlayOpacity}" alt="" />` : ''}
        ${branding.watermarkUrl && !isLight ? `<img src="${escapeHtml(branding.watermarkUrl)}" class="sheet-watermark" style="opacity:${(Number(branding.watermarkOpacity) || 0.14) * 0.75}" alt="" />` : ''}
        <div class="sheet-content">
          <header class="spells-header">
            <div class="scroll-panel sp-stats">
              <div class="sp-stat"><div class="sp-circle">${fmtMod(data.spellAttackBonus)}</div><div class="sp-lbl">ATAQUE</div></div>
              <div class="sp-stat"><div class="sp-circle">${data.spellSaveDc}</div><div class="sp-lbl">CD SALV.</div></div>
              <div class="sp-stat"><div class="sp-square">${data.cantripsCount}</div><div class="sp-lbl">TRUCOS</div></div>
              <div class="sp-stat"><div class="sp-square">${data.preparedCount}</div><div class="sp-lbl">PREP.</div></div>
            </div>
            <div class="scroll-panel sp-pouch">
              <div class="panel-hdr">GRIMORIO DE CONJUROS</div>
              <div class="sp-pouch-name">${escapeHtml(data.name)}</div>
              <div class="sp-pouch-sub">${escapeHtml(data.characterClass)} Nv.${data.level} · Página ${p + 1}/${totalPages}</div>
              ${data.concentrationSpell ? `<div class="sp-conc-tag">Conc.: ${escapeHtml(data.concentrationSpell)}</div>` : ''}
            </div>
            <div class="scroll-panel sp-slots">
              <div class="panel-hdr">ESPACIOS DE CONJURO</div>
              <div class="slots-grid">${slotCols}</div>
            </div>
          </header>
          <div class="spells-grid">${chunk.map(renderSpellCard).join('')}</div>
        </div>
      </section>`);
  }

  return pages.join('');
}

export const SHEET_FONTS_LINK = `<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=EB+Garamond:ital,wght@0,500;0,600;0,700;0,800;1,500&display=swap" rel="stylesheet" />`;

export const CHARACTER_SHEET_CSS = `
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; padding: 0; background: #231a13; font-family: 'EB Garamond', Georgia, serif; color: #201308; }
  .print-toolbar {
    position: sticky; top: 0; z-index: 50; background: #1c140e; color: #f2e0b6;
    padding: 10px 18px; display: flex; align-items: center; justify-content: space-between;
    border-bottom: 1px solid #8b6914; font-family: 'Cinzel', Georgia, serif;
  }
  .print-toolbar button { background: #d4a84b; color: #1c140e; border: none; border-radius: 6px; padding: 7px 14px; font-weight: 700; cursor: pointer; font-size: 13px; }
  .print-toolbar button.secondary { background: transparent; color: #f2e0b6; border: 1px solid #8b6914; margin-left: 8px; }
  .sheets-wrap { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 18px 0 36px; }

  .sheet-page {
    --ink: #2b1a0c;
    --ink-soft: #5c3f20;
    --accent: #8b6914;
    position: relative;
    width: 210mm;
    height: 297mm;
    background: #f2e6cb;
    box-shadow: 0 12px 38px rgba(0,0,0,0.55);
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .sheet-page::before {
    content: ''; position: absolute; inset: 3.5mm;
    border: 1.5px solid var(--ink);
    outline: 0.7px solid rgba(92, 63, 32, 0.55);
    outline-offset: -1.4mm;
    pointer-events: none; z-index: 3;
  }
  .sheet-page.theme-bw { --ink: #111; --ink-soft: #444; --accent: #333; background: #fff !important; box-shadow: 0 8px 26px rgba(0,0,0,0.35); }
  .sheet-page:last-child { page-break-after: auto; break-after: auto; }
  .sheet-bg-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; pointer-events: none; }
  .sheet-watermark { position: absolute; left: 50%; top: 54%; transform: translate(-50%, -50%); max-width: 78%; max-height: 70%; object-fit: contain; pointer-events: none; mix-blend-mode: multiply; filter: sepia(0.45) grayscale(0.25); }
  .sheet-content { position: relative; width: 100%; height: 100%; padding: 7.5mm 7.8mm; display: flex; flex-direction: column; gap: 2.8mm; }

  /* 1. Header */
  .st-header { display: grid; grid-template-columns: 27mm 1fr 22mm; gap: 3mm; align-items: start; }
  .st-header.with-emblem { grid-template-columns: 27mm 1fr 50mm; }
  .st-crest-frame { width: 25mm; height: 28mm; display: flex; align-items: center; justify-content: center; border: 1.6px solid var(--ink); border-radius: 4px 4px 50% 50%; background: rgba(244, 234, 210, 0.5); padding: 1.5mm; overflow: hidden; }
  .st-crest-frame.is-portrait { padding: 0; border-width: 2px; outline: 0.9px solid var(--accent); outline-offset: -1.1mm; background: #2b1a0c; }
  .crest-portrait { width: 100%; height: 100%; object-fit: cover; display: block; }
  .sheet-page.theme-bw .crest-portrait { filter: grayscale(1) contrast(1.1); }
  .crest-custom { width: 100%; height: 100%; object-fit: contain; }
  .crest-icon { width: 16mm; height: 16mm; object-fit: contain; filter: sepia(0.85) brightness(0.4) contrast(1.4); }
  .crest-fallback { font-size: 20pt; color: var(--ink); }

  .st-title-col { display: flex; flex-direction: column; gap: 1.4mm; min-width: 0; }
  .st-campaign-title { margin: 0; text-align: center; font-family: 'Cinzel', Georgia, serif; font-size: 16.5pt; font-weight: 800; letter-spacing: 1px; color: var(--ink); text-transform: uppercase; line-height: 1.05; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .st-motto-ribbon { margin: 0 auto; padding: 0.9mm 7mm; background: #1d2d44; color: #f4e6c6; font-family: 'Cinzel', Georgia, serif; font-size: 5.8pt; font-weight: 700; letter-spacing: 1.2px; text-transform: uppercase; clip-path: polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%); text-align: center; }
  .sheet-page.theme-bw .st-motto-ribbon { background: #222; color: #fff; }
  .st-identity-row { display: grid; grid-template-columns: 1fr 16mm; gap: 2.5mm; align-items: end; margin-top: 0.8mm; }
  .st-identity-row.small { grid-template-columns: 1fr 1fr; margin-top: 0.2mm; }
  .id-field { display: flex; align-items: baseline; gap: 1.5mm; border-bottom: 1px solid var(--ink-soft); padding-bottom: 0.6mm; min-width: 0; }
  .id-field.lvl { border-bottom: none; flex-direction: column; align-items: center; gap: 0.4mm; }
  .id-lbl { font-family: 'Cinzel', serif; font-size: 5pt; font-weight: 800; letter-spacing: 0.5px; color: var(--ink-soft); flex-shrink: 0; }
  .id-val { font-family: 'EB Garamond', serif; font-size: 10pt; font-weight: 700; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .id-circle { width: 10.5mm; height: 10.5mm; border: 1.6px solid var(--ink); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 10.5pt; font-weight: 800; background: rgba(252,246,232,0.72); }

  .st-right-badges { display: grid; grid-template-columns: 21mm; gap: 2mm; align-items: start; justify-content: end; }
  .st-right-badges.with-emblem { grid-template-columns: 20mm 1fr; }
  .st-pennant { border: 1.5px solid var(--ink); border-bottom: none; clip-path: polygon(0 0, 100% 0, 100% 84%, 50% 100%, 0 84%); background: linear-gradient(180deg, #1d2d44 0%, #2a3f5c 100%); color: #f4e6c6; text-align: center; min-height: 29mm; display: flex; flex-direction: column; align-items: center; padding: 1mm 1mm 4.2mm; gap: 0.8mm; }
  .sheet-page.theme-bw .st-pennant { background: #fff; color: #111; border: 1.5px solid #111; }
  .pennant-cap { width: 100%; font-family: 'Cinzel', serif; font-size: 4.3pt; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; border-bottom: 0.6px solid rgba(244,230,198,0.45); padding-bottom: 0.5mm; }
  .st-pennant.has-img-only { padding: 0; background: none; border: none; clip-path: none; display: flex; align-items: center; justify-content: center; height: 29mm; width: 21mm; mix-blend-mode: multiply; }
  .pennant-full-img { width: 100%; height: 100%; object-fit: contain; display: block; mix-blend-mode: multiply; }
  .sheet-page.theme-bw .pennant-full-img { filter: grayscale(1) contrast(1.1); }
  .pennant-body { flex: 1; display: flex; align-items: center; justify-content: center; font-family: 'EB Garamond', serif; font-size: 7pt; font-weight: 700; line-height: 1.05; word-break: break-word; }
  .st-emblem-wrap { display: flex; flex-direction: column; align-items: center; gap: 0.2mm; }
  .emblem-lbl { font-family: 'Cinzel', serif; font-size: 4.8pt; font-weight: 800; letter-spacing: 0.6px; color: var(--ink-soft); }
  .emblem-laurel-box { position: relative; width: 28mm; height: 28mm; display: flex; align-items: center; justify-content: center; }
  .laurel-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; }
  .emblem-ring { width: 20.5mm; height: 20.5mm; border-radius: 50%; border: 1.8px solid var(--ink); outline: 0.8px solid var(--accent); outline-offset: -0.9mm; overflow: hidden; display: flex; align-items: center; justify-content: center; background: rgba(252,246,232,0.82); position: relative; z-index: 1; }
  .emblem-portrait { width: 100%; height: 100%; object-fit: cover; }
  .emblem-icon { width: 12mm; height: 12mm; object-fit: contain; filter: sepia(0.85) brightness(0.4) contrast(1.4); }
  .emblem-fallback { font-family: 'Cinzel', serif; font-size: 16pt; font-weight: 800; color: var(--ink-soft); }

  /* Ornamental SVG frame host (no z-index stacking context so mix-blend-mode: multiply blends onto parchment!) */
  .orn-hosted { position: relative; border: none !important; outline: none !important; background: transparent !important; padding: 0 !important; min-height: 0; overflow: hidden; }
  .orn-frame-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .orn-inner { position: relative; display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 0; overflow: hidden; padding: 3.3mm 3.8mm 2.8mm; }
  .sheet-page.theme-bw .orn-frame-svg path { fill: #fff !important; stroke: #222 !important; }
  .sheet-page.theme-bw .etching-spot { filter: grayscale(1) contrast(1.25); }
  .etching-spot { mix-blend-mode: multiply; display: block; object-fit: contain; }

  .hp-inner-pad { align-items: center; justify-content: space-between; padding: 3mm 4mm 2.2mm; }
  .attr-card .orn-inner { padding: 2.2mm 2mm 4.6mm; }
  .attr-icon-wrap { margin-top: auto; display: flex; align-items: center; justify-content: center; padding-top: 0.6mm; height: 9.8mm; mix-blend-mode: multiply; }
  .attr-icon-wrap img { max-height: 9mm; max-width: 11mm; mix-blend-mode: multiply; }
  .panel-spot { position: absolute; bottom: 0.8mm; left: 50%; transform: translateX(-50%); width: 10mm; height: 10mm; pointer-events: none; mix-blend-mode: multiply; }
  .scroll-panel.has-spot .orn-inner { padding-bottom: 10.5mm; }
  .bottom-colophon { position: relative; height: 10.5mm; display: flex; align-items: center; justify-content: center; margin-top: -1mm; margin-bottom: -3mm; flex-shrink: 0; mix-blend-mode: multiply; }
  .colophon-img { height: 10.5mm; max-width: 68mm; mix-blend-mode: multiply; }

  /* 2. Vitals Strip */
  .vitals-strip { display: flex; flex-direction: column; gap: 1.8mm; }
  .vitals-row-top { display: grid; grid-template-columns: 22mm 19mm 19mm 1fr 19mm 19mm 24mm; gap: 2mm; align-items: stretch; }
  .vs-box { border: 1.5px solid var(--ink); background: rgba(252,246,232,0.48); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.2mm 1mm; text-align: center; }
  .vs-box.shield { border-radius: 4px 4px 50% 50%; }
  .vs-box.round { border-radius: 50%; }
  .vs-box.hd { border-radius: 6px; }
  .vs-lbl { font-family: 'Cinzel', serif; font-size: 4.3pt; font-weight: 800; letter-spacing: 0.3px; color: var(--ink-soft); line-height: 1.1; }
  .vs-val { font-family: 'Cinzel', serif; font-size: 12pt; font-weight: 800; color: var(--ink); margin-top: 0.5mm; }
  .vs-val.big { font-size: 14.5pt; }
  .vs-val small { font-size: 6.5pt; font-weight: 700; color: var(--ink-soft); }

  .vs-hp-center { border: 1.8px solid var(--ink); outline: 0.6px solid var(--accent); outline-offset: -1mm; border-radius: 5px; background: rgba(252,246,232,0.62); padding: 1.2mm 3mm; display: flex; flex-direction: column; align-items: center; justify-content: center; }
  .hp-top-lbl { font-family: 'Cinzel', serif; font-size: 4.8pt; font-weight: 800; letter-spacing: 0.5px; color: var(--ink-soft); }
  .hp-cur-val { font-family: 'Cinzel', serif; font-size: 18pt; font-weight: 800; line-height: 1.1; color: var(--ink); }
  .hp-divider { width: 85%; height: 0.7px; background: rgba(43,26,12,0.35); margin: 0.6mm 0; }
  .hp-max-row { font-family: 'Cinzel', serif; font-size: 5.5pt; color: var(--ink-soft); }
  .hp-max-row strong { color: var(--ink); font-size: 7pt; }

  .vs-ds { border: 1.4px solid var(--ink); border-radius: 5px; background: rgba(252,246,232,0.48); padding: 1.2mm 1.5mm; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 1mm; }
  .ds-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.2mm; }
  .ds-mark { width: 3.1mm; height: 3.1mm; border: 1.2px solid var(--ink); background: transparent; display: inline-block; }
  .ds-mark.circle { border-radius: 50%; }
  .ds-mark.diamond { transform: rotate(45deg); width: 2.7mm; height: 2.7mm; margin: 0.2mm; }
  .ds-mark.on { background: var(--ink); }

  .vitals-row-sub { display: flex; align-items: center; justify-content: space-between; gap: 3mm; }
  .sub-strip-left { display: flex; align-items: center; gap: 2mm; border: 1.3px solid var(--ink); border-radius: 4px; background: rgba(252,246,232,0.5); padding: 0.8mm 2.5mm; }
  .sub-lbl { font-family: 'Cinzel', serif; font-size: 4.8pt; font-weight: 800; letter-spacing: 0.4px; color: var(--ink-soft); }
  .sub-circle { width: 7.5mm; height: 7.5mm; border: 1.5px solid var(--ink); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 9pt; font-weight: 800; }
  .sub-strip-right { display: flex; gap: 2.5mm; }
  .pas-box { border: 1.3px solid var(--ink); border-radius: 4px; background: rgba(252,246,232,0.5); padding: 0.8mm 3mm; display: flex; align-items: center; gap: 2mm; }
  .pas-box strong { font-family: 'Cinzel', serif; font-size: 9.5pt; font-weight: 800; }

  /* 3. 6 Vertical Attribute Columns */
  .attr-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 2mm; }
  .attr-card { min-height: 58mm; }
  .attr-title { font-family: 'Cinzel', serif; font-size: 5.5pt; font-weight: 800; letter-spacing: 0.4px; text-align: center; color: var(--ink); border-bottom: 0.7px solid rgba(43,26,12,0.3); padding-bottom: 0.6mm; margin-bottom: 1.2mm; }
  .attr-dial-row { display: flex; align-items: center; justify-content: center; gap: 1.5mm; margin-bottom: 1.6mm; }
  .attr-score-circle { width: 11.5mm; height: 11.5mm; border: 1.7px solid var(--ink); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 13pt; font-weight: 800; background: rgba(255,251,240,0.72); }
  .attr-mod-wrap { display: flex; flex-direction: column; align-items: center; }
  .attr-mod-circle { width: 7.4mm; height: 7.4mm; border: 1.3px solid var(--ink); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 7.2pt; font-weight: 800; }
  .attr-mod-lbl { font-family: 'Cinzel', serif; font-size: 3.8pt; font-weight: 700; color: var(--ink-soft); margin-top: 0.3mm; }
  .attr-skills-list { flex: 1; display: flex; flex-direction: column; gap: 0.8mm; }
  .st-skill { display: flex; align-items: center; gap: 0.9mm; font-family: 'EB Garamond', serif; font-size: 6.8pt; line-height: 1.1; color: var(--ink); }
  .st-skill.is-save { font-weight: 800; border-bottom: 0.5px dashed rgba(43,26,12,0.28); padding-bottom: 0.6mm; margin-bottom: 0.4mm; }
  .st-skill.is-prof { font-weight: 800; }
  .st-dot { width: 2.1mm; height: 2.1mm; border: 1px solid var(--ink); border-radius: 50%; flex-shrink: 0; display: inline-block; }
  .st-dot.on { background: var(--ink); }
  .st-dot.exp { background: var(--accent); box-shadow: inset 0 0 0 0.45mm #f8f0dc; }
  .st-val { font-variant-numeric: tabular-nums; font-weight: 800; font-size: 6.6pt; min-width: 4mm; text-align: right; }
  .st-lbl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .attr-glyph { text-align: center; font-size: 9pt; opacity: 0.55; margin-top: 1mm; }

  /* 4. Spells mini + Wide Weapons */
  .weapons-row { display: grid; grid-template-columns: 40mm 1fr; gap: 2.5mm; align-items: stretch; flex-shrink: 0; min-height: 31mm; }
  .spell-mini-box, .weapons-wide-box, .scroll-panel {
    border: 1.5px solid var(--ink); outline: 0.55px solid rgba(92,63,32,0.4); outline-offset: -0.9mm;
    border-radius: 4px; background: rgba(252,246,232,0.48); padding: 1.6mm 2.2mm;
    display: flex; flex-direction: column;
  }
  .panel-hdr { font-family: 'Cinzel', serif; font-size: 5.5pt; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; text-align: center; color: var(--ink); border-bottom: 0.8px solid rgba(43,26,12,0.35); padding-bottom: 0.6mm; margin-bottom: 1.2mm; }
  .sm-line { display: flex; justify-content: space-between; align-items: baseline; font-family: 'Cinzel', serif; font-size: 5.2pt; font-weight: 700; color: var(--ink-soft); border-bottom: 0.6px solid rgba(43,26,12,0.25); padding: 1.2mm 0; }
  .sm-line strong { font-size: 10pt; color: var(--ink); }
  .sm-sub { margin-top: auto; text-align: center; font-size: 6.2pt; font-style: italic; color: var(--ink-soft); padding-top: 1mm; }

  .st-weapons-table { width: 100%; border-collapse: collapse; font-size: 7.2pt; }
  .st-weapons-table th { font-family: 'Cinzel', serif; font-size: 4.8pt; font-weight: 800; text-align: left; color: var(--ink-soft); padding: 0.6mm 1.2mm; border-bottom: 0.9px solid var(--ink); }
  .st-weapons-table td { padding: 1.3mm 1.2mm; border-bottom: 0.5px solid rgba(43,26,12,0.22); }
  .wt-name { font-weight: 800; }
  .wt-hit { font-family: 'Cinzel', serif; font-weight: 800; text-align: center; }
  .wt-dmg { font-variant-numeric: tabular-nums; font-weight: 700; }
  .wt-type { font-style: italic; color: var(--ink-soft); }
  .wt-prop { font-size: 6.4pt; color: var(--ink-soft); }

  .def-strip { margin-top: 1.2mm; padding-top: 0.9mm; border-top: 0.6px dashed rgba(43,26,12,0.3); font-family: 'EB Garamond', serif; font-size: 6.4pt; color: var(--ink); line-height: 1.2; }
  .cls-res-strip { margin-top: 1mm; display: flex; flex-wrap: wrap; gap: 1.4mm; }
  .cls-res-pill { font-family: 'Cinzel', serif; font-size: 4.5pt; color: var(--ink); border: 0.8px solid rgba(43,26,12,0.38); border-radius: 3px; padding: 0.45mm 1.3mm; background: rgba(254,249,236,0.55); }
  .eq-slot-val { font-family: 'EB Garamond', serif; font-size: 6pt; font-weight: 700; color: var(--ink); text-align: center; line-height: 1.1; margin-top: 0.8mm; word-break: break-word; overflow: hidden; }
  .sp-conc-tag { margin-top: 0.8mm; text-align: center; font-family: 'Cinzel', serif; font-size: 4.4pt; font-weight: 800; color: var(--ink); border-top: 0.6px dotted rgba(43,26,12,0.35); padding-top: 0.6mm; }

  /* 5. Trio Row & 6. Quad Row */
  .trio-row { flex: 1.05; min-height: 0; overflow: hidden; display: grid; grid-template-columns: 1.25fr 0.95fr 0.9fr; gap: 2.3mm; }
  .quad-row { flex: 1; min-height: 0; overflow: hidden; display: grid; grid-template-columns: 0.95fr 1.05fr 0.92fr 1.12fr; gap: 2.3mm; }
  .panel-body { flex: 1; min-height: 0; font-family: 'EB Garamond', serif; font-size: 6.7pt; line-height: 1.2; color: var(--ink); white-space: pre-wrap; overflow: hidden; }
  .panel-body.small { font-size: 6.5pt; line-height: 1.22; }
  .line-item { margin-bottom: 0.7mm; }
  .line-empty { color: var(--ink-soft); font-style: italic; opacity: 0.7; }
  .line-more { font-family: 'Cinzel', serif; font-size: 4.5pt; font-weight: 700; color: var(--ink-soft); margin-top: 0.8mm; text-align: center; }
  .coins-pill { font-family: 'Cinzel', serif; font-size: 5pt; font-weight: 700; text-align: center; border-bottom: 0.6px solid rgba(43,26,12,0.28); padding-bottom: 0.8mm; margin-bottom: 1mm; }

  .module-panel { border-width: 1.8px; }
  .mod-row { display: flex; align-items: center; justify-content: space-between; gap: 1.2mm; border-bottom: 0.5px dotted rgba(43,26,12,0.28); padding: 1.2mm 0; }
  .mod-row-lbl { font-size: 6.6pt; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mod-diamonds { display: flex; gap: 1.1mm; flex-shrink: 0; }
  .mod-diamond { width: 2.3mm; height: 2.3mm; border: 1px solid var(--ink); transform: rotate(45deg); display: inline-block; }
  .mod-diamond.on { background: var(--ink); }
  .mod-notes { margin-top: 1.5mm; font-size: 6.4pt; line-height: 1.25; }

  /* Overflow & Spell Pages */
  .overflow-hdr { text-align: center; margin-bottom: 2mm; }
  .overflow-title { font-family: 'Cinzel', serif; font-size: 13pt; font-weight: 800; color: var(--ink); }
  .overflow-sub { font-size: 8.5pt; font-style: italic; color: var(--ink-soft); }
  .overflow-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2.4mm; }
  .feat-overflow-card { min-height: 22mm; }

  .spells-header { display: grid; grid-template-columns: 1.15fr 1fr 1.15fr; gap: 2.2mm; min-height: 22mm; }
  .sp-stats { flex-direction: row; align-items: center; justify-content: space-around; gap: 1mm; }
  .sp-stat { display: flex; flex-direction: column; align-items: center; gap: 0.6mm; }
  .sp-circle { width: 9.5mm; height: 9.5mm; border: 1.6px solid var(--ink); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 9.5pt; font-weight: 800; background: rgba(255,251,240,0.7); }
  .sp-square { width: 9mm; height: 9mm; border: 1.5px solid var(--ink); border-radius: 3px; display: flex; align-items: center; justify-content: center; font-family: 'Cinzel', serif; font-size: 9.5pt; font-weight: 800; background: rgba(255,251,240,0.7); }
  .sp-lbl { font-family: 'Cinzel', serif; font-size: 4pt; font-weight: 800; color: var(--ink-soft); }
  .sp-pouch-name { font-family: 'Cinzel', serif; font-size: 9pt; font-weight: 800; text-align: center; margin-top: 1.5mm; }
  .sp-pouch-sub { font-size: 6.4pt; font-style: italic; text-align: center; color: var(--ink-soft); }
  .slots-grid { display: grid; grid-template-columns: repeat(9, 1fr); gap: 0.5mm; margin-top: 1mm; }
  .slot-col { display: flex; flex-direction: column; align-items: center; gap: 0.7mm; }
  .slot-hdr { font-family: 'Cinzel', serif; font-size: 4.8pt; font-weight: 800; }
  .slot-dot { width: 2.2mm; height: 2.2mm; border: 1px solid var(--ink); border-radius: 50%; }
  .slot-dot.avail { background: var(--ink); }
  .slot-dot.dim { opacity: 0.25; }

  .spells-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(4, 1fr); gap: 2mm; }
  .spell-card { position: relative; border: 1.5px solid var(--ink); outline: 0.55px solid rgba(92,63,32,0.4); outline-offset: -0.9mm; border-radius: 4px; background: rgba(252,246,232,0.48); padding: 1.6mm 2mm 1.4mm; display: flex; flex-direction: column; gap: 0.7mm; overflow: hidden; }
  .spell-lvl-badge { position: absolute; top: 1mm; right: 1mm; width: 6.8mm; height: 6.8mm; border: 1.3px solid var(--ink); border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 0.9; background: rgba(255,251,240,0.8); }
  .spell-lvl-badge.cantrip { border-style: dashed; }
  .spell-lvl-badge span { font-family: 'Cinzel', serif; font-size: 2.7pt; font-weight: 800; color: var(--ink-soft); }
  .spell-lvl-badge strong { font-family: 'Cinzel', serif; font-size: 6.4pt; font-weight: 800; }
  .spell-name { font-family: 'Cinzel', serif; font-size: 6.6pt; font-weight: 800; padding-right: 7.5mm; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .spell-school { font-size: 6pt; font-style: italic; color: var(--ink-soft); margin-top: -0.5mm; }
  .spell-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6mm; border-top: 0.6px solid rgba(43,26,12,0.28); border-bottom: 0.6px solid rgba(43,26,12,0.28); padding: 0.6mm 0; }
  .sm-item { font-size: 5.9pt; line-height: 1.12; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sm-item span { color: var(--ink-soft); margin-right: 0.8mm; }
  .spell-flags { display: flex; align-items: center; gap: 0.8mm; font-family: 'Cinzel', serif; font-size: 4.5pt; font-weight: 800; }
  .flag { width: 3.4mm; height: 3.4mm; border: 1px solid var(--ink-soft); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: var(--ink-soft); }
  .flag.on { background: var(--ink); color: #f6ead0; border-color: var(--ink); }
  .sheet-page.theme-bw .flag.on { color: #fff; }
  .flag-sep { color: var(--accent); }
  .spell-effect { flex: 1; min-height: 0; font-size: 6pt; line-height: 1.2; overflow: hidden; }
  .spell-footer { display: flex; align-items: center; gap: 1mm; font-family: 'Cinzel', serif; font-size: 4.4pt; font-weight: 700; color: var(--ink-soft); }
  .prep-dot { width: 2.3mm; height: 2.3mm; border: 1px solid var(--ink); border-radius: 50%; }
  .prep-dot.on { background: var(--ink); }

  /* Dedicated Equipment & Notes Pages */
  .subpage-header { text-align: center; flex-shrink: 0; margin-bottom: 1.5mm; }
  .subpage-title { font-family: 'Cinzel', Georgia, serif; font-size: 16pt; font-weight: 800; letter-spacing: 1px; color: var(--ink); text-transform: uppercase; line-height: 1.1; }
  .subpage-divider { display: flex; align-items: center; gap: 3mm; margin: 1.2mm 14mm 0.8mm; }
  .subpage-divider span { flex: 1; height: 0.7px; background: linear-gradient(90deg, transparent, var(--ink-soft), transparent); }
  .subpage-divider em { font-family: 'Cinzel', serif; font-style: normal; font-size: 7pt; font-weight: 700; letter-spacing: 0.8px; color: var(--ink); }
  .subpage-char { font-family: 'EB Garamond', serif; font-size: 8.5pt; font-style: italic; color: var(--ink-soft); }

  .eq-top-grid { flex: 1.55; min-height: 0; display: grid; grid-template-columns: 0.94fr 1.06fr; gap: 2.6mm; }
  .eq-doll-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1.15fr 1fr; gap: 1.6mm; align-items: stretch; }
  .eq-col { display: flex; flex-direction: column; justify-content: space-around; gap: 1.6mm; }
  .eq-center-col { display: flex; flex-direction: column; align-items: center; gap: 1.2mm; min-height: 0; }
  .paper-doll-svg { flex: 1; min-height: 0; width: 100%; max-height: 76mm; object-fit: contain; }
  .eq-slot { border: 1.1px solid var(--ink-soft); border-radius: 3px; background: rgba(254,249,236,0.52); min-height: 13mm; padding: 0.8mm 1mm; display: flex; flex-direction: column; }
  .eq-slot.small { min-height: 11mm; width: 100%; }
  .eq-slot-lbl { font-family: 'Cinzel', serif; font-size: 4pt; font-weight: 800; letter-spacing: 0.3px; color: var(--ink-soft); text-align: center; }

  .eq-weapons-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.8mm; margin-top: 2mm; flex-shrink: 0; }
  .eq-w-slot { border: 1.1px solid var(--ink-soft); border-radius: 3px; background: rgba(254,249,236,0.48); padding: 1mm 1mm 0.8mm; display: flex; flex-direction: column; align-items: center; gap: 0.6mm; }
  .eq-w-img { width: 11mm; height: 11mm; }
  .eq-w-name { font-family: 'EB Garamond', serif; font-size: 6pt; font-weight: 700; text-align: center; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; }

  .eq-inv-table { width: 100%; border-collapse: collapse; font-family: 'EB Garamond', serif; font-size: 7pt; }
  .eq-inv-table th { font-family: 'Cinzel', serif; font-size: 4.6pt; font-weight: 800; text-align: left; color: var(--ink-soft); padding: 0.8mm 1mm; border-bottom: 0.9px solid var(--ink); }
  .eq-inv-table td { height: 7.4mm; padding: 0.6mm 1mm; border-bottom: 0.55px solid rgba(43,26,12,0.28); vertical-align: middle; }
  .eq-inv-table.compact td { height: 6.8mm; }
  .eq-item-name { font-weight: 700; }
  .eq-item-notes { font-size: 6pt; font-style: italic; color: var(--ink-soft); }
  .eq-carry-row { margin-top: auto; display: flex; justify-content: space-between; align-items: baseline; padding-top: 1.5mm; font-family: 'Cinzel', serif; font-size: 5.5pt; font-weight: 700; color: var(--ink-soft); }
  .eq-carry-line { border-bottom: 0.9px solid var(--ink-soft); min-width: 28mm; text-align: right; color: var(--ink); }
  .eq-backpack-spot { position: absolute; right: 2.5mm; top: 9mm; width: 11mm; height: 11mm; opacity: 0.85; pointer-events: none; }

  .eq-mid-grid { flex: 0.85; min-height: 0; display: grid; grid-template-columns: 0.88fr 1.12fr; gap: 2.6mm; }
  .eq-coin-row { display: flex; align-items: center; gap: 2mm; padding: 1.6mm 0; border-bottom: 0.6px solid rgba(43,26,12,0.25); }
  .coin-tag { font-family: 'Cinzel', serif; font-size: 5.8pt; font-weight: 800; color: var(--ink-soft); width: 20mm; }
  .coin-val { font-family: 'Cinzel', serif; font-size: 9pt; font-weight: 800; color: var(--ink); flex: 1; border-bottom: 0.7px dotted rgba(43,26,12,0.4); min-height: 4.5mm; }
  .eq-other-panel { flex: 0.65; min-height: 0; }

  .notes-sheet-body { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; padding: 2mm 4mm; overflow: hidden; }
  .notes-prefilled { font-family: 'EB Garamond', serif; font-size: 9.5pt; line-height: 9.6mm; white-space: pre-wrap; color: var(--ink); position: relative; z-index: 1; }
  .ruled-lines { position: absolute; inset: 2mm 4mm; display: flex; flex-direction: column; justify-content: space-between; pointer-events: none; }
  .ruled-lines.small-gap { position: relative; inset: auto; flex: 1; }
  .ruled-line { height: 1px; border-bottom: 0.6px solid rgba(92, 63, 32, 0.36); width: 100%; }

  @media print {
    body { background: #fff; }
    .print-toolbar { display: none !important; }
    .sheets-wrap { padding: 0; gap: 0; }
    .sheet-page { box-shadow: none; margin: 0; }
  }
`;

// Minimal clean standing figure silhouette SVG for the Equipment paper-doll panel
const SVG_PAPER_DOLL = `<svg class="paper-doll-svg" viewBox="0 0 100 180" aria-hidden="true">
  <g fill="none" stroke="var(--ink-soft)" stroke-width="1.25" stroke-dasharray="2.4 2.2" opacity="0.72">
    <circle cx="50" cy="24" r="12"/>
    <path d="M44 36 L44 43 L28 50 L20 96 L28 100 L34 66 L35 102 L32 162 L44 162 L50 112 L56 162 L68 162 L65 102 L66 66 L72 100 L80 96 L72 50 L56 43 L56 36"/>
  </g>
</svg>`;

function renderEquipmentPageHtml(data, opts = {}) {
  const { theme = 'parchment', customBgUrl = '', overlayOpacity = 1, branding = DEFAULT_SHEET_BRANDING } = opts;
  const isLight = theme === 'bw';
  const bgUrl = isLight ? '' : (customBgUrl || getAssetAbsoluteUrl('/assets/sheet-parchment.jpg'));
  const pageCls = `sheet-page eq-page ${isLight ? 'theme-bw' : (customBgUrl ? 'has-custom-bg' : 'has-parchment-asset')}`;
  const campaignTitle = branding.campaignTitle || data.name || 'Crónica de Aventurero';
  const strScore = parseInt(data.stats?.str, 10);
  const carryCap = Number.isNaN(strScore) ? 150 : strScore * 15;

  const mainWeapon = data.weapons[0]?.name || '';
  const offWeapon = data.weapons[1]?.name || '';
  const eq = data.equipmentSlots || {};

  const itemList = Array.isArray(data.items) ? data.items : [];
  const totalInvRows = 14;
  const invRowsHtml = Array.from({ length: totalInvRows }).map((_, i) => {
    const it = itemList[i];
    if (!it) return '<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>';
    const name = typeof it === 'string' ? it : (it.name || '');
    const qty = typeof it === 'object' && it.qty ? it.qty : 1;
    const wt = typeof it === 'object' && it.weight ? `${it.weight}` : '';
    const noteParts = [];
    if (typeof it === 'object' && it.charges?.max > 0) noteParts.push(`${it.charges.current ?? it.charges.max}/${it.charges.max} cargas`);
    if (typeof it === 'object' && it.notes) noteParts.push(String(it.notes).slice(0, 22));
    return `<tr>
      <td class="eq-item-name">${escapeHtml(name)}</td>
      <td style="text-align:center;">${escapeHtml(qty)}</td>
      <td style="text-align:center;">${escapeHtml(wt)}</td>
      <td class="eq-item-notes">${escapeHtml(noteParts.join(' · '))}</td>
    </tr>`;
  }).join('');

  return `
  <section class="${pageCls}">
    ${bgUrl ? `<img src="${escapeHtml(bgUrl)}" class="sheet-bg-img" style="opacity:${overlayOpacity}" alt="" />` : ''}
    ${branding.watermarkUrl && !isLight ? `<img src="${escapeHtml(branding.watermarkUrl)}" class="sheet-watermark" style="opacity:${(Number(branding.watermarkOpacity) || 0.14) * 0.75}" alt="" />` : ''}
    <div class="sheet-content">
      <header class="subpage-header">
        <div class="subpage-title">${escapeHtml(campaignTitle)}</div>
        <div class="subpage-divider"><span></span><em>— Equipo, Inventario y Recursos —</em><span></span></div>
        <div class="subpage-char">${escapeHtml(data.name)}${data.characterClass ? ` · ${escapeHtml(data.characterClass)} Nv.${data.level}` : ''}</div>
      </header>

      <div class="eq-top-grid">
        <!-- Left: Equipment Paper-Doll -->
        <div class="orn-hosted eq-doll-panel">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">EQUIPO</div>
            <div class="eq-doll-grid">
              <div class="eq-col">
                <div class="eq-slot"><span class="eq-slot-lbl">ARMADURA</span><span class="eq-slot-val">${escapeHtml(eq.armor || '')}</span></div>
                <div class="eq-slot"><span class="eq-slot-lbl">GUANTES</span><span class="eq-slot-val">${escapeHtml(eq.gloves || '')}</span></div>
                <div class="eq-slot"><span class="eq-slot-lbl">ANILLOS</span><span class="eq-slot-val">${escapeHtml(eq.rings || '')}</span></div>
              </div>
              <div class="eq-center-col">
                <div class="eq-slot small"><span class="eq-slot-lbl">YELMO / SOMBRERO</span><span class="eq-slot-val">${escapeHtml(eq.head || '')}</span></div>
                <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.paperDoll))}" class="paper-doll-svg etching-spot" alt="" />
              </div>
              <div class="eq-col">
                <div class="eq-slot"><span class="eq-slot-lbl">CAPA / MANTO</span><span class="eq-slot-val">${escapeHtml(eq.cloak || '')}</span></div>
                <div class="eq-slot"><span class="eq-slot-lbl">AMULETO</span><span class="eq-slot-val">${escapeHtml(eq.amulet || '')}</span></div>
                <div class="eq-slot"><span class="eq-slot-lbl">CINTURÓN</span><span class="eq-slot-val">${escapeHtml(eq.belt || '')}</span></div>
                <div class="eq-slot"><span class="eq-slot-lbl">BOTAS</span><span class="eq-slot-val">${escapeHtml(eq.boots || '')}</span></div>
              </div>
            </div>
            <div class="eq-weapons-slots">
              <div class="eq-w-slot">
                <div class="eq-slot-lbl">ARMA PRINCIPAL</div>
                <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.str))}" class="eq-w-img etching-spot" alt="" />
                <div class="eq-w-name">${escapeHtml(mainWeapon)}</div>
              </div>
              <div class="eq-w-slot">
                <div class="eq-slot-lbl">ARMA SECUNDARIA</div>
                <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.dex))}" class="eq-w-img etching-spot" alt="" />
                <div class="eq-w-name">${escapeHtml(offWeapon)}</div>
              </div>
              <div class="eq-w-slot">
                <div class="eq-slot-lbl">ESCUDO / FOCO</div>
                <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.con))}" class="eq-w-img etching-spot" alt="" />
                <div class="eq-w-name">${escapeHtml(eq.shield || '')}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: Inventory Table -->
        <div class="orn-hosted eq-inv-panel">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">INVENTARIO</div>
            <table class="eq-inv-table">
              <thead>
                <tr>
                  <th>Objeto</th>
                  <th style="text-align:center; width:14mm;">Cant.</th>
                  <th style="text-align:center; width:14mm;">Peso</th>
                  <th style="width:28mm;">Notas</th>
                </tr>
              </thead>
              <tbody>${invRowsHtml}</tbody>
            </table>
            <div class="eq-carry-row">
              <span>Capacidad de carga</span>
              <span class="eq-carry-line">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; / <strong>${carryCap} lb</strong></span>
            </div>
          </div>
          <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.backpack))}" class="eq-backpack-spot etching-spot" alt="" />
        </div>
      </div>

      <!-- Middle: Coins & Materials -->
      <div class="eq-mid-grid">
        <div class="orn-hosted eq-coins-panel">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">MONEDAS Y RECURSOS</div>
            <div class="eq-coin-row"><span class="coin-tag">ORO</span><span class="coin-val">${data.coins.gp || ''}</span></div>
            <div class="eq-coin-row"><span class="coin-tag">ELECTRUM</span><span class="coin-val">${data.coins.ep || ''}</span></div>
            <div class="eq-coin-row"><span class="coin-tag">PLATA</span><span class="coin-val">${data.coins.sp || ''}</span></div>
            <div class="eq-coin-row"><span class="coin-tag">COBRE</span><span class="coin-val">${data.coins.cp || ''}</span></div>
            <div class="eq-coin-row"><span class="coin-tag">OTROS</span><span class="coin-val">&nbsp;</span></div>
          </div>
        </div>
        <div class="orn-hosted eq-mat-panel">
          ${SVG_CARTOUCHE_FRAME}
          <div class="orn-inner">
            <div class="panel-hdr">MATERIALES Y COMPONENTES</div>
            <table class="eq-inv-table compact">
              <thead><tr><th>Material</th><th style="text-align:center; width:16mm;">Cant.</th><th>Uso / Notas</th></tr></thead>
              <tbody>
                ${'<tr><td>&nbsp;</td><td></td><td></td></tr>'.repeat(5)}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Bottom: Others -->
      <div class="orn-hosted eq-other-panel has-spot">
        ${SVG_CARTOUCHE_FRAME}
        <div class="orn-inner">
          <div class="panel-hdr">OTROS</div>
          <div class="ruled-lines small-gap">${'<div class="ruled-line"></div>'.repeat(4)}</div>
        </div>
        <img src="${escapeHtml(getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.quill))}" class="panel-spot etching-spot" alt="" />
      </div>

      <div class="bottom-colophon" aria-hidden="true">
        <img src="${escapeHtml(branding.bottomOrnamentUrl || getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.bottomLaurel))}" class="colophon-img etching-spot" alt="" />
      </div>
    </div>
  </section>`;
}

function renderNotesPageHtml(data, opts = {}) {
  const { theme = 'parchment', customBgUrl = '', overlayOpacity = 1, branding = DEFAULT_SHEET_BRANDING, printNotesText = true } = opts;
  const isLight = theme === 'bw';
  const bgUrl = isLight ? '' : (customBgUrl || getAssetAbsoluteUrl('/assets/sheet-parchment.jpg'));
  const pageCls = `sheet-page notes-page ${isLight ? 'theme-bw' : (customBgUrl ? 'has-custom-bg' : 'has-parchment-asset')}`;
  const campaignTitle = branding.campaignTitle || data.name || 'Crónica de Aventurero';
  const noteText = printNotesText && data.notes ? String(data.notes).trim() : '';

  return `
  <section class="${pageCls}">
    ${bgUrl ? `<img src="${escapeHtml(bgUrl)}" class="sheet-bg-img" style="opacity:${overlayOpacity}" alt="" />` : ''}
    ${branding.watermarkUrl && !isLight ? `<img src="${escapeHtml(branding.watermarkUrl)}" class="sheet-watermark" style="opacity:${(Number(branding.watermarkOpacity) || 0.14) * 0.6}" alt="" />` : ''}
    <div class="sheet-content">
      <header class="subpage-header">
        <div class="subpage-title">${escapeHtml(campaignTitle)}</div>
        <div class="subpage-divider"><span></span><em>— Notas —</em><span></span></div>
        <div class="subpage-char">${escapeHtml(data.name)}${data.characterClass ? ` · ${escapeHtml(data.characterClass)} Nv.${data.level}` : ''}</div>
      </header>

      <div class="notes-sheet-body">
        ${noteText ? `<div class="notes-prefilled">${escapeHtml(noteText)}</div>` : ''}
        <div class="ruled-lines">${'<div class="ruled-line"></div>'.repeat(24)}</div>
      </div>

      <div class="bottom-colophon" aria-hidden="true">
        <img src="${escapeHtml(branding.bottomOrnamentUrl || getAssetAbsoluteUrl(SHEET_ORNAMENT_PATHS.bottomLaurel))}" class="colophon-img etching-spot" alt="" />
      </div>
    </div>
  </section>`;
}

export function buildCharacterSheetPagesHtml(creature, options = {}) {
  const data = extractSheetData(creature);
  const {
    includeSpells = data.isCaster,
    includeEquipmentPage = false,
    includeNotesPage = false,
    customBgUrl = '',
    customSpellsBgUrl = '',
    overlayOpacity = 1,
    theme = 'parchment',
    includePortrait = true,
    includeEquipment = true,
    includeNotes = true,
    branding = loadSheetBranding(),
  } = options;

  const mainPage = renderMainPageHtml(data, { theme, customBgUrl, overlayOpacity, includePortrait, includeEquipment, includeNotes, branding });
  const overflowPage = renderOverflowPageHtml(data, { theme, customBgUrl, overlayOpacity, branding });
  const equipmentPage = includeEquipmentPage
    ? renderEquipmentPageHtml(data, { theme, customBgUrl, overlayOpacity, branding })
    : '';
  const notesPage = includeNotesPage
    ? renderNotesPageHtml(data, { theme, customBgUrl, overlayOpacity, branding, printNotesText: includeNotes })
    : '';
  const spellPages = includeSpells && data.isCaster
    ? renderSpellPagesHtml(data, { theme, customSpellsBgUrl, overlayOpacity, branding })
    : '';

  return mainPage + overflowPage + spellPages + equipmentPage + notesPage;
}

export function openCharacterSheetPrintWindow(creatureOrList, options = {}) {
  const list = Array.isArray(creatureOrList) ? creatureOrList.filter(Boolean) : [creatureOrList].filter(Boolean);
  if (list.length === 0) return { ok: false, error: 'No hay personajes para exportar.' };

  const pagesHtml = list.map(c => buildCharacterSheetPagesHtml(c, options)).join('');
  const title = list.length === 1
    ? `Hoja de Personaje — ${list[0].name || 'Personaje'}`
    : `Hojas del Grupo (${list.length} personajes)`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  ${SHEET_FONTS_LINK}
  <style>${CHARACTER_SHEET_CSS}</style>
</head>
<body>
  <div class="print-toolbar">
    <div><strong>${escapeHtml(title)}</strong>${options.theme === 'bw' ? ' · Tinta ligera (B/N)' : ' · Pergamino'}</div>
    <div>
      <button onclick="window.print()">Imprimir / Guardar PDF</button>
      <button class="secondary" onclick="window.close()">Cerrar</button>
    </div>
  </div>
  <div class="sheets-wrap">
    ${pagesHtml}
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=980,height=900');
  if (!win) {
  return { ok: false, error: 'El navegador bloqueó la ventana emergente. Permite pop-ups para imprimir/exportar a PDF.' };
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}

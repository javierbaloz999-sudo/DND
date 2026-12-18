import tokenGalleryIndex from '../data/tokenGalleryIndex.json';

const GALLERY_ITEMS = tokenGalleryIndex?.items || [];

// Index items by category id for fast fallback
const ITEMS_BY_CAT = new Map();
for (const item of GALLERY_ITEMS) {
  const arr = ITEMS_BY_CAT.get(item.c);
  if (arr) arr.push(item);
  else ITEMS_BY_CAT.set(item.c, [item]);
}

/**
 * Spanish -> English D&D bestiary & archetype keywords for smart token matching.
 */
const ES_TO_EN_TERMS = [
  ['azotamentes', 'mind flayer'],
  ['contemplador', 'beholder'],
  ['cubo gelatinoso', 'gelatinous'],
  ['hombre lobo', 'werewolf'],
  ['licantropo', 'werewolf'],
  ['elfo oscuro', 'drow'],
  ['semielfo', 'half-elf'],
  ['semiorco', 'half-orc'],
  ['no-muerto', 'undead'],
  ['no muerto', 'undead'],
  ['esqueleto', 'skeleton'],
  ['zombi', 'zombie'],
  ['vampiro', 'vampire'],
  ['engendro vampirico', 'vampire'],
  ['momia', 'mummy'],
  ['fantasma', 'ghost'],
  ['espectro', 'wraith'],
  ['aparicion', 'specter'],
  ['necrofago', 'ghoul'],
  ['lich', 'lich'],
  ['dragon', 'dragon'],
  ['rojo', 'red'],
  ['negro', 'black'],
  ['azul', 'blue'],
  ['verde', 'green'],
  ['blanco', 'white'],
  ['dorado', 'gold'],
  ['plateado', 'silver'],
  ['bronce', 'bronze'],
  ['cobre', 'copper'],
  ['laton', 'brass'],
  ['lobo', 'wolf'],
  ['huargo', 'worg'],
  ['arana', 'spider'],
  ['oso', 'bear'],
  ['osolechuza', 'owlbear'],
  ['rata', 'rat'],
  ['murcielago', 'bat'],
  ['serpiente', 'snake'],
  ['vibora', 'snake'],
  ['cocodrilo', 'crocodile'],
  ['tiburon', 'shark'],
  ['aguila', 'eagle'],
  ['cuervo', 'raven'],
  ['halcon', 'hawk'],
  ['caballo', 'horse'],
  ['pantera', 'panther'],
  ['tigre', 'tiger'],
  ['leon', 'lion'],
  ['jabali', 'boar'],
  ['sapo', 'toad'],
  ['rana', 'frog'],
  ['escorpion', 'scorpion'],
  ['goblin', 'goblin'],
  ['trasgo', 'goblin'],
  ['osgo', 'bugbear'],
  ['hobgoblin', 'hobgoblin'],
  ['kobold', 'kobold'],
  ['orco', 'orc'],
  ['gnoll', 'gnoll'],
  ['ogro', 'ogre'],
  ['trol', 'troll'],
  ['gigante', 'giant'],
  ['demonio', 'demon'],
  ['diablo', 'devil'],
  ['diablillo', 'imp'],
  ['infernal', 'fiend'],
  ['angel', 'angel'],
  ['celestial', 'celestial'],
  ['elemental', 'elemental'],
  ['fuego', 'fire'],
  ['agua', 'water'],
  ['tierra', 'earth'],
  ['aire', 'air'],
  ['hielo', 'ice'],
  ['golem', 'golem'],
  ['armadura animada', 'animated armor'],
  ['gargola', 'gargoyle'],
  ['minotauro', 'minotaur'],
  ['centauro', 'centaur'],
  ['medusa', 'medusa'],
  ['arpia', 'harpy'],
  ['manticora', 'manticore'],
  ['grifo', 'griffon'],
  ['hidra', 'hydra'],
  ['quimera', 'chimera'],
  ['wyvern', 'wyvern'],
  ['basilisco', 'basilisk'],
  ['mimico', 'mimic'],
  ['mimeto', 'mimic'],
  ['bruja', 'hag'],
  ['saga', 'hag'],
  ['hada', 'faerie'],
  ['driade', 'dryad'],
  ['satiro', 'satyr'],
  ['sirena', 'mermaid'],
  ['triton', 'triton'],
  ['enano', 'dwarf'],
  ['elfo', 'elf'],
  ['gnomo', 'gnome'],
  ['mediano', 'halfling'],
  ['draconido', 'dragonborn'],
  ['tiefling', 'tiefling'],
  ['humano', 'human'],
  ['bandido', 'bandit'],
  ['maton', 'thug'],
  ['guardia', 'guard'],
  ['soldado', 'soldier'],
  ['caballero', 'knight'],
  ['paladin', 'paladin'],
  ['barbaro', 'barbarian'],
  ['berserker', 'berserker'],
  ['guerrero', 'fighter'],
  ['picaro', 'rogue'],
  ['asesino', 'assassin'],
  ['espia', 'spy'],
  ['explorador', 'ranger'],
  ['arquero', 'archer'],
  ['pirata', 'pirate'],
  ['marinero', 'sailor'],
  ['capitan', 'captain'],
  ['cultista', 'cultist'],
  ['sectario', 'cultist'],
  ['sacerdote', 'priest'],
  ['clerigo', 'cleric'],
  ['acolito', 'acolyte'],
  ['druida', 'druid'],
  ['mago', 'mage'],
  ['hechicero', 'sorcerer'],
  ['brujo', 'warlock'],
  ['nigromante', 'necromancer'],
  ['bardo', 'bard'],
  ['monje', 'monk'],
  ['noble', 'noble'],
  ['plebeyo', 'commoner'],
  ['mercader', 'merchant'],
  ['herrero', 'smith'],
  ['tabernero', 'tavern'],
  ['posadero', 'innkeeper'],
  ['vikingo', 'viking'],
  ['forjado', 'warforged'],
  ['planta', 'plant'],
  ['arbol', 'treant'],
  ['hongo', 'myconid'],
  ['djinni', 'djinni'],
  ['genio', 'genie'],
  ['efreeti', 'efreeti'],
];

/**
 * Fallback category mapping by D&D monster type (Spanish or English).
 */
const MONSTER_TYPE_TO_CATS = [
  { re: /aberraci|aberration/i, cats: ['abberations'] },
  { re: /bestia|beast/i, cats: ['beasts'] },
  { re: /celestial|angel/i, cats: ['celestials', 'angels'] },
  { re: /construct|golem/i, cats: ['golems-constructs-etc', 'warforged'] },
  { re: /drag[oó]n/i, cats: ['dragons'] },
  { re: /elemental/i, cats: ['elementals'] },
  { re: /fe[eé]ric|fey|hada/i, cats: ['fey', 'faeries'] },
  { re: /infernal|fiend|demon|diabl/i, cats: ['demons-and-devils', 'fiends'] },
  { re: /gigante|giant/i, cats: ['giants'] },
  { re: /no[- ]?muerto|undead/i, cats: ['undead-misc', 'vampires'] },
  { re: /planta|plant/i, cats: ['plant-creatures'] },
  { re: /monstruos|monstrosity/i, cats: ['miscellaneous-monsters', 'minotaurs'] },
  { re: /cieno|ooze/i, cats: ['abberations', 'miscellaneous-monsters'] },
  { re: /humanoide|humanoid/i, cats: ['warriors-fighters-rogues-rangers-e-t-c', 'humans', 'spellcasters-varied'] },
];

const STOP_WORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'en', 'con', 'por', 'para',
  'the', 'of', 'and', 'in', 'with', 'adult', 'adulto', 'young', 'joven', 'ancient', 'anciano',
  'giant', 'gigante', 'dire', 'mayor', 'menor', 'greater', 'lesser', 'elder', 'elite',
]);

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b\d+\b/g, ' ') // strip trailing numbers like "Goblin 2"
    .replace(/[^a-z\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function translateToEnglishTokens(rawName) {
  let text = normalizeText(rawName);
  if (!text) return [];
  const extras = [];
  for (const [es, en] of ES_TO_EN_TERMS) {
    if (text.includes(es)) {
      extras.push(...en.split(/\s+/));
    }
  }
  const baseWords = text
    .split(/[\s-]+/)
    .filter(w => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set([...extras, ...baseWords])];
}

function stableHash(str) {
  let h = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Resolves a matching WebP token from the 1,924-token gallery for any monster/NPC.
 * Uses `variantIndex` so groups (e.g. Goblin 1, Goblin 2, Goblin 3) automatically
 * get distinct token variants from the top candidates.
 */
export function resolveTokenForCreature(creature, variantIndex = null) {
  if (!creature || GALLERY_ITEMS.length === 0) return null;
  const rawName = String(creature.name || '').trim();
  if (!rawName) return null;

  const keywords = translateToEnglishTokens(rawName);
  const scored = [];

  if (keywords.length > 0) {
    for (const item of GALLERY_ITEMS) {
      const itemNorm = normalizeText(item.n);
      const catNorm = item.c.replace(/-/g, ' ');
      let score = 0;

      for (const kw of keywords) {
        if (itemNorm === kw) score += 12;
        else if (new RegExp(`\\b${kw}`).test(itemNorm)) score += 6;
        else if (itemNorm.includes(kw)) score += 3;
        else if (catNorm.includes(kw)) score += 2;
      }

      if (score > 0) {
        scored.push({ item, score });
      }
    }
  }

  let pool = [];
  if (scored.length > 0) {
    scored.sort((a, b) => b.score - a.score);
    const bestScore = scored[0].score;
    // Take top tier candidates so multiple copies of the same monster get visual variety
    pool = scored
      .filter(s => s.score >= Math.max(bestScore - 2, Math.ceil(bestScore * 0.7)))
      .slice(0, 12)
      .map(s => s.item);
  }

  // Level 2 fallback: match by monsterType -> gallery category
  if (pool.length === 0) {
    const typeHint = `${creature.monsterType || ''} ${creature.characterClass || ''} ${creature.race || ''}`;
    for (const rule of MONSTER_TYPE_TO_CATS) {
      if (rule.re.test(typeHint)) {
        for (const catId of rule.cats) {
          const list = ITEMS_BY_CAT.get(catId);
          if (list && list.length > 0) pool.push(...list);
        }
        if (pool.length > 0) break;
      }
    }
  }

  // Final fallback for generic enemies/NPCs without monsterType
  if (pool.length === 0) {
    const fallbackCat = creature.type === 'neutral'
      ? 'humans'
      : 'miscellaneous-monsters';
    pool = ITEMS_BY_CAT.get(fallbackCat) || GALLERY_ITEMS;
  }

  if (pool.length === 0) return null;

  // Deterministic index so groups (Goblin 1, 2, 3) get distinct variants
  const trailingNumMatch = rawName.match(/(\d+)\s*$/);
  const idxSeed = variantIndex !== null && variantIndex !== undefined
    ? Number(variantIndex)
    : trailingNumMatch
      ? Math.max(0, parseInt(trailingNumMatch[1], 10) - 1)
      : stableHash(creature.id || rawName);

  const chosen = pool[Math.abs(idxSeed) % pool.length];
  return {
    token: chosen.p,
    tokenFrame: 'none',
    tokenMode: 'circle',
  };
}

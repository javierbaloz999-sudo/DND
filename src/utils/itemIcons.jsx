import {
  GiBroadsword,
  GiBowArrow,
  GiCrossbow,
  GiDaggerRose,
  GiPlainDagger,
  GiBattleAxe,
  GiWarhammer,
  GiSpearHook,
  GiWizardStaff,
  GiOrbWand,
  GiMaceHead,
  GiFlail,
  GiWhip,
  GiSlingshot,
  GiQuiver,
  GiBreastplate,
  GiLeatherArmor,
  GiRobe,
  GiRoundShield,
  GiVikingHelmet,
  GiSteeltoeBoots,
  GiGloves,
  GiCape,
  GiHealthPotion,
  GiPotionBall,
  GiMagicPotion,
  GiRoundBottomFlask,
  GiPoisonBottle,
  GiScrollUnfurled,
  GiSpellBook,
  GiRing,
  GiNecklace,
  GiCrown,
  GiGems,
  GiCoins,
  GiGoldBar,
  GiKey,
  GiLockpicks,
  GiToolbox,
  GiAnvil,
  GiHerbsBundle,
  GiMushroomGills,
  GiFeather,
  GiBoneGnawer,
  GiCrystalGrowth,
  GiOre,
  GiRolledCloth,
  GiMeat,
  GiBread,
  GiBeerStein,
  GiCampfire,
  GiTorch,
  GiLantern,
  GiRopeCoil,
  GiKnapsack,
  GiChest,
  GiCompass,
  GiSpyglass,
  GiMusicalNotes,
  GiPanFlute,
  GiBombingRun,
  GiPowderBag,
  GiWolfTrap,
  GiCrystalBall,
  GiHourglass,
  GiScrollQuill,
  GiTreasureMap,
  GiHornedHelm,
} from 'react-icons/gi';

/**
 * Curated RPG icon registry powered by Game Icons (react-icons/gi).
 * Each entry has an id, Spanish label, category bucket, default tint, and component.
 */
export const ITEM_ICON_CATALOG = [
  // Armas
  { id: 'sword', label: 'Espada', bucket: 'weapon', color: '#cbd5e1', Icon: GiBroadsword },
  { id: 'dagger', label: 'Daga', bucket: 'weapon', color: '#94a3b8', Icon: GiPlainDagger },
  { id: 'dagger_ornate', label: 'Daga mágica', bucket: 'weapon', color: '#c084fc', Icon: GiDaggerRose },
  { id: 'bow', label: 'Arco', bucket: 'weapon', color: '#d97706', Icon: GiBowArrow },
  { id: 'crossbow', label: 'Ballesta', bucket: 'weapon', color: '#b45309', Icon: GiCrossbow },
  { id: 'axe', label: 'Hacha', bucket: 'weapon', color: '#cbd5e1', Icon: GiBattleAxe },
  { id: 'hammer', label: 'Martillo', bucket: 'weapon', color: '#cbd5e1', Icon: GiWarhammer },
  { id: 'mace', label: 'Maza', bucket: 'weapon', color: '#cbd5e1', Icon: GiMaceHead },
  { id: 'flail', label: 'Mangual', bucket: 'weapon', color: '#94a3b8', Icon: GiFlail },
  { id: 'spear', label: 'Lanza / Asta', bucket: 'weapon', color: '#d6d3d1', Icon: GiSpearHook },
  { id: 'whip', label: 'Látigo', bucket: 'weapon', color: '#a16207', Icon: GiWhip },
  { id: 'sling', label: 'Honda', bucket: 'weapon', color: '#ca8a04', Icon: GiSlingshot },
  { id: 'staff', label: 'Bastón', bucket: 'weapon', color: '#a855f7', Icon: GiWizardStaff },
  { id: 'wand', label: 'Varita', bucket: 'magic', color: '#c084fc', Icon: GiOrbWand },
  { id: 'quiver', label: 'Munición / Carcaj', bucket: 'ammo', color: '#d97706', Icon: GiQuiver },

  // Armaduras y equipo corporal
  { id: 'armor_plate', label: 'Armadura pesada', bucket: 'armor', color: '#94a3b8', Icon: GiBreastplate },
  { id: 'armor_leather', label: 'Armadura ligera', bucket: 'armor', color: '#b45309', Icon: GiLeatherArmor },
  { id: 'robe', label: 'Túnica / Ropa', bucket: 'armor', color: '#818cf8', Icon: GiRobe },
  { id: 'shield', label: 'Escudo', bucket: 'armor', color: '#cbd5e1', Icon: GiRoundShield },
  { id: 'helmet', label: 'Yelmo', bucket: 'armor', color: '#94a3b8', Icon: GiVikingHelmet },
  { id: 'horned_helm', label: 'Casco mágico', bucket: 'armor', color: '#f59e0b', Icon: GiHornedHelm },
  { id: 'boots', label: 'Botas', bucket: 'armor', color: '#a16207', Icon: GiSteeltoeBoots },
  { id: 'gloves', label: 'Guantes', bucket: 'armor', color: '#b45309', Icon: GiGloves },
  { id: 'cape', label: 'Capa', bucket: 'armor', color: '#ef4444', Icon: GiCape },

  // Pociones, aceites, venenos y consumibles
  { id: 'potion_health', label: 'Poción de curación', bucket: 'consumable', color: '#ef4444', Icon: GiHealthPotion },
  { id: 'potion_magic', label: 'Poción mágica', bucket: 'consumable', color: '#38bdf8', Icon: GiMagicPotion },
  { id: 'potion_ball', label: 'Elixir', bucket: 'consumable', color: '#a855f7', Icon: GiPotionBall },
  { id: 'flask', label: 'Aceite / Frasco', bucket: 'consumable', color: '#f59e0b', Icon: GiRoundBottomFlask },
  { id: 'poison', label: 'Veneno', bucket: 'consumable', color: '#22c55e', Icon: GiPoisonBottle },
  { id: 'bomb', label: 'Bomba / Fuego alquímico', bucket: 'consumable', color: '#f97316', Icon: GiBombingRun },
  { id: 'food_meat', label: 'Raciones / Carne', bucket: 'consumable', color: '#f97316', Icon: GiMeat },
  { id: 'food_bread', label: 'Pan / Víveres', bucket: 'consumable', color: '#eab308', Icon: GiBread },
  { id: 'drink', label: 'Bebida / Cerveza', bucket: 'consumable', color: '#f59e0b', Icon: GiBeerStein },

  // Pergaminos, magia y joyería
  { id: 'scroll', label: 'Pergamino', bucket: 'scroll', color: '#fde68a', Icon: GiScrollUnfurled },
  { id: 'spellbook', label: 'Grimorio / Libro', bucket: 'magic', color: '#818cf8', Icon: GiSpellBook },
  { id: 'ring', label: 'Anillo', bucket: 'magic', color: '#fbbf24', Icon: GiRing },
  { id: 'necklace', label: 'Amuleto / Collar', bucket: 'magic', color: '#38bdf8', Icon: GiNecklace },
  { id: 'crown', label: 'Corona / Diadema', bucket: 'magic', color: '#facc15', Icon: GiCrown },
  { id: 'orb', label: 'Orbe / Foco arcano', bucket: 'magic', color: '#c084fc', Icon: GiCrystalBall },
  { id: 'hourglass', label: 'Reliquia / Reloj', bucket: 'magic', color: '#f59e0b', Icon: GiHourglass },

  // Crafteo y materiales
  { id: 'herbs', label: 'Hierbas / Alquimia', bucket: 'craft', color: '#4ade80', Icon: GiHerbsBundle },
  { id: 'mushroom', label: 'Hongos / Ingredientes', bucket: 'craft', color: '#a3e635', Icon: GiMushroomGills },
  { id: 'ore', label: 'Mineral / Mena', bucket: 'craft', color: '#94a3b8', Icon: GiOre },
  { id: 'crystal', label: 'Cristal / Esencia', bucket: 'craft', color: '#38bdf8', Icon: GiCrystalGrowth },
  { id: 'cloth', label: 'Tela / Cuero / Piel', bucket: 'craft', color: '#d97706', Icon: GiRolledCloth },
  { id: 'feather', label: 'Pluma / Componente', bucket: 'craft', color: '#e2e8f0', Icon: GiFeather },
  { id: 'bone', label: 'Hueso / Trofeo', bucket: 'craft', color: '#e7e5e4', Icon: GiBoneGnawer },
  { id: 'powder', label: 'Polvo / Reactivo', bucket: 'craft', color: '#c084fc', Icon: GiPowderBag },
  { id: 'anvil', label: 'Forja / Herrería', bucket: 'craft', color: '#94a3b8', Icon: GiAnvil },

  // Herramientas, aventura y tesoro
  { id: 'toolbox', label: 'Herramientas', bucket: 'tool', color: '#d97706', Icon: GiToolbox },
  { id: 'lockpicks', label: 'Ganzúas', bucket: 'tool', color: '#94a3b8', Icon: GiLockpicks },
  { id: 'trap', label: 'Trampa / Cepo', bucket: 'tool', color: '#ef4444', Icon: GiWolfTrap },
  { id: 'key', label: 'Llave', bucket: 'misc', color: '#facc15', Icon: GiKey },
  { id: 'torch', label: 'Antorcha', bucket: 'tool', color: '#fb923c', Icon: GiTorch },
  { id: 'lantern', label: 'Linterna', bucket: 'tool', color: '#fbbf24', Icon: GiLantern },
  { id: 'campfire', label: 'Equipo de acampada', bucket: 'tool', color: '#f97316', Icon: GiCampfire },
  { id: 'rope', label: 'Cuerda', bucket: 'tool', color: '#d97706', Icon: GiRopeCoil },
  { id: 'compass', label: 'Brújula / Navegación', bucket: 'tool', color: '#f59e0b', Icon: GiCompass },
  { id: 'spyglass', label: 'Catalejo', bucket: 'tool', color: '#eab308', Icon: GiSpyglass },
  { id: 'map', label: 'Mapa / Carta', bucket: 'misc', color: '#fde68a', Icon: GiTreasureMap },
  { id: 'quill', label: 'Escritura / Nota', bucket: 'misc', color: '#e2e8f0', Icon: GiScrollQuill },
  { id: 'instrument', label: 'Instrumento musical', bucket: 'tool', color: '#f59e0b', Icon: GiPanFlute },
  { id: 'music', label: 'Partitura / Música', bucket: 'misc', color: '#c084fc', Icon: GiMusicalNotes },
  { id: 'gems', label: 'Gema / Joya', bucket: 'treasure', color: '#38bdf8', Icon: GiGems },
  { id: 'coins', label: 'Monedas / Bolsa', bucket: 'treasure', color: '#facc15', Icon: GiCoins },
  { id: 'goldbar', label: 'Lingote / Tesoro', bucket: 'treasure', color: '#fbbf24', Icon: GiGoldBar },
  { id: 'chest', label: 'Cofre / Contenedor', bucket: 'misc', color: '#d97706', Icon: GiChest },
  { id: 'knapsack', label: 'Mochila / Equipo', bucket: 'misc', color: '#b45309', Icon: GiKnapsack },
];

export const ITEM_ICON_BY_ID = Object.fromEntries(
  ITEM_ICON_CATALOG.map((entry) => [entry.id, entry])
);

export const ITEM_FILTER_BUCKETS = [
  { id: 'all', label: 'Todo', iconId: 'knapsack' },
  { id: 'weapon', label: 'Armas', iconId: 'sword' },
  { id: 'armor', label: 'Armaduras', iconId: 'armor_plate' },
  { id: 'ammo', label: 'Munición', iconId: 'quiver' },
  { id: 'consumable', label: 'Consumibles', iconId: 'potion_health' },
  { id: 'scroll', label: 'Pergaminos', iconId: 'scroll' },
  { id: 'magic', label: 'Magia', iconId: 'orb' },
  { id: 'craft', label: 'Crafteo', iconId: 'herbs' },
  { id: 'tool', label: 'Herramientas', iconId: 'toolbox' },
  { id: 'misc', label: 'Varios', iconId: 'gems' },
];

/**
 * BG3-inspired rarity palette (border, glow, badge, label).
 */
export const ITEM_RARITY_STYLES = {
  common: {
    key: 'common',
    label: 'Común',
    border: '#6b5a46',
    bg: 'radial-gradient(circle at 50% 35%, rgba(120,104,86,0.22), rgba(24,18,13,0.92))',
    glow: 'none',
    text: '#d6c7b2',
    badgeBg: 'rgba(107,90,70,0.35)',
  },
  uncommon: {
    key: 'uncommon',
    label: 'Poco común',
    border: '#22c55e',
    bg: 'radial-gradient(circle at 50% 35%, rgba(34,197,94,0.28), rgba(16,28,20,0.94))',
    glow: '0 0 10px rgba(34,197,94,0.28)',
    text: '#86efac',
    badgeBg: 'rgba(22,163,74,0.32)',
  },
  rare: {
    key: 'rare',
    label: 'Raro',
    border: '#3b82f6',
    bg: 'radial-gradient(circle at 50% 35%, rgba(59,130,246,0.32), rgba(15,23,42,0.94))',
    glow: '0 0 12px rgba(59,130,246,0.35)',
    text: '#93c5fd',
    badgeBg: 'rgba(37,99,235,0.34)',
  },
  very_rare: {
    key: 'very_rare',
    label: 'Muy raro',
    border: '#a855f7',
    bg: 'radial-gradient(circle at 50% 35%, rgba(168,85,247,0.34), rgba(28,16,40,0.94))',
    glow: '0 0 14px rgba(168,85,247,0.40)',
    text: '#d8b4fe',
    badgeBg: 'rgba(147,51,234,0.35)',
  },
  legendary: {
    key: 'legendary',
    label: 'Legendario',
    border: '#f59e0b',
    bg: 'radial-gradient(circle at 50% 35%, rgba(245,158,11,0.36), rgba(36,24,10,0.94))',
    glow: '0 0 16px rgba(245,158,11,0.45)',
    text: '#fde68a',
    badgeBg: 'rgba(217,119,6,0.36)',
  },
  artifact: {
    key: 'artifact',
    label: 'Artefacto',
    border: '#ef4444',
    bg: 'radial-gradient(circle at 50% 35%, rgba(239,68,68,0.36), rgba(38,14,14,0.95))',
    glow: '0 0 16px rgba(239,68,68,0.48)',
    text: '#fca5a5',
    badgeBg: 'rgba(220,38,38,0.38)',
  },
};

export function normalizeItemRarity(rarityRaw) {
  const s = String(rarityRaw || '').trim().toLowerCase();
  if (!s) return 'common';
  if (s.includes('artefact') || s.includes('artifact')) return 'artifact';
  if (s.includes('legend')) return 'legendary';
  if (s.includes('muy rar') || s.includes('very rare') || s === 'very_rare') return 'very_rare';
  if (s.includes('raro') || s.includes('rare')) return 'rare';
  if (s.includes('poco') || s.includes('uncommon')) return 'uncommon';
  return 'common';
}

export function getItemRarityStyle(item) {
  const key = normalizeItemRarity(item?.rarity);
  return ITEM_RARITY_STYLES[key] || ITEM_RARITY_STYLES.common;
}

/**
 * Ordered keyword rules: checked against item name + category + kind.
 * First match wins, so more specific rules go first.
 */
const KEYWORD_ICON_RULES = [
  // Armas específicas
  { re: /\b(ballesta|crossbow)\b/i, iconId: 'crossbow' },
  { re: /\b(arco|bow|longbow|shortbow)\b/i, iconId: 'bow' },
  { re: /\b(flecha|flechas|virote|virotes|carcaj|munici[oó]n|arrow|bolt|quiver|balas? de honda)\b/i, iconId: 'quiver' },
  { re: /\b(daga|pu[ñn]al|cuchillo|estilete|dagger|knife)\b/i, iconId: 'dagger' },
  { re: /\b(hacha|alabarda|guja|axe|halberd|glaive)\b/i, iconId: 'axe' },
  { re: /\b(martillo|mazo|maul|hammer|warhammer)\b/i, iconId: 'hammer' },
  { re: /\b(maza|clava|garrote|porra|mace|club)\b/i, iconId: 'mace' },
  { re: /\b(mangual|lucero del alba|flail|morningstar)\b/i, iconId: 'flail' },
  { re: /\b(lanza|jabalina|tridente|pica|spear|javelin|trident|pike)\b/i, iconId: 'spear' },
  { re: /\b(l[aá]tigo|whip)\b/i, iconId: 'whip' },
  { re: /\b(honda|sling)\b/i, iconId: 'sling' },
  { re: /\b(bast[oó]n|cayado|vara|b[aá]culo|staff|quarterstaff|rod)\b/i, iconId: 'staff' },
  { re: /\b(varita|wand)\b/i, iconId: 'wand' },
  { re: /\b(espada|cimitarra|estoqu?e|sable|mandoble|espada corta|espada larga|katana|sword|rapier|scimitar|greatsword|blade|hoja)\b/i, iconId: 'sword' },

  // Armaduras y equipo
  { re: /\b(escudo|rodela|broquel|shield|buckler)\b/i, iconId: 'shield' },
  { re: /\b(yelmo|casco|helm|helmet)\b/i, iconId: 'helmet' },
  { re: /\b(bota|botas|grebas|calzado|boots?)\b/i, iconId: 'boots' },
  { re: /\b(guante|guantes|guantelete|brazal|brazales|gloves?|gauntlets?|bracers?)\b/i, iconId: 'gloves' },
  { re: /\b(capa|manto|cloak|cape|mantle)\b/i, iconId: 'cape' },
  { re: /\b(t[uú]nica|vestidura|ropa|disfraz|robe|vestments?|clothes?)\b/i, iconId: 'robe' },
  { re: /\b(cuero|tachonad|pieles|leather|hide)\b/i, iconId: 'armor_leather' },
  { re: /\b(armadura|cota|placas|coraza|malla|loriga|armor|plate|mail|breastplate)\b/i, iconId: 'armor_plate' },

  // Pociones, venenos y alquimia
  { re: /\b(veneno|toxina|ponzo[ñn]a|taggit|poison|venom)\b/i, iconId: 'poison' },
  { re: /\b(curaci[oó]n|sanaci[oó]n|salud|vida|healing|health)\b/i, iconId: 'potion_health' },
  { re: /\b(vial arcano|poci[oó]n|elixir|brebaje|ant[ií]doto|potion|antitoxin)\b/i, iconId: 'potion_magic' },
  { re: /\b(fuego alqu[ií]mico|bomba|explosivo|p[oó]lvora|alchemist|bomb|grenade)\b/i, iconId: 'bomb' },
  { re: /\b(frasco|aceite|[aá]cido|agua bendita|vial|flask|oil|acid|holy water)\b/i, iconId: 'flask' },

  // Magia, pergaminos y joyería
  { re: /\b(pergamino|scroll)\b/i, iconId: 'scroll' },
  { re: /\b(grimorio|libro de conjuros|libro|tomo|manual|diario|spellbook|book|tome)\b/i, iconId: 'spellbook' },
  { re: /\b(anillo|sortija|sello|ring)\b/i, iconId: 'ring' },
  { re: /\b(amuleto|collar|colgante|talism[aá]n|medall[oó]n|periapt|amulet|necklace|pendant|brooch)\b/i, iconId: 'necklace' },
  { re: /\b(corona|diadema|tiara|circlet|crown)\b/i, iconId: 'crown' },
  { re: /\b(orbe|esfera|foco arcano|bola de cristal|orb|crystal ball|focus)\b/i, iconId: 'orb' },
  { re: /\b(reloj|arena|hourglass)\b/i, iconId: 'hourglass' },

  // Crafteo y materiales
  { re: /\b(hierba|hierbas|planta|ra[ií]z|hoja|flor|bot[aá]nic|herbs?|root)\b/i, iconId: 'herbs' },
  { re: /\b(hongo|seta|espora|mushroom|fungus)\b/i, iconId: 'mushroom' },
  { re: /\b(mineral|mena|hierro|acero|mithril|adamant|cobre|plata|ore|ingot|lingote|metal)\b/i, iconId: 'ore' },
  { re: /\b(cristal|fragmento|esencia|residuo|crystal|shard|essence)\b/i, iconId: 'crystal' },
  { re: /\b(tela|seda|pa[ñn]o|piel|cuero crudo|pelaje|lana|cloth|silk|pelt|fur)\b/i, iconId: 'cloth' },
  { re: /\b(pluma|ala|feather|wing)\b/i, iconId: 'feather' },
  { re: /\b(hueso|colmillo|garra|cuerno|escama|diente|cr[aá]neo|bone|fang|claw|scale|horn)\b/i, iconId: 'bone' },
  { re: /\b(polvo|ceniza|sal|azufre|reactivo|dust|powder|ash|reagent)\b/i, iconId: 'powder' },
  { re: /\b(craft|crafteo|forja|herrer[ií]a|ingrediente|material|componente)\b/i, iconId: 'anvil' },

  // Comida y bebida
  { re: /\b(raci[oó]n|raciones|carne|cecina|queso|rations?|meat|jerky)\b/i, iconId: 'food_meat' },
  { re: /\b(pan|galleta|fruta|v[ií]veres|comida|bread|food)\b/i, iconId: 'food_bread' },
  { re: /\b(cerveza|vino|hidromiel|odre|cantimplora|bebida|ale|wine|waterskin|mead)\b/i, iconId: 'drink' },

  // Herramientas y exploración
  { re: /\b(ganz[uú]a|ladr[oó]n|thieves|lockpick)\b/i, iconId: 'lockpicks' },
  { re: /\b(trampa|cepo|abrojo|caltrop|trap)\b/i, iconId: 'trap' },
  { re: /\b(llave|key)\b/i, iconId: 'key' },
  { re: /\b(antorcha|torch)\b/i, iconId: 'torch' },
  { re: /\b(linterna|farol|l[aá]mpara|vela|lantern|lamp|candle)\b/i, iconId: 'lantern' },
  { re: /\b(tienda|saco de dormir|yesquero|campamento|tent|bedroll|tinderbox)\b/i, iconId: 'campfire' },
  { re: /\b(cuerda|soga|cadena|garfio|rope|chain|grappling)\b/i, iconId: 'rope' },
  { re: /\b(br[uú]jula|astrolabio|navegaci[oó]n|compass)\b/i, iconId: 'compass' },
  { re: /\b(catalejo|lupa|lente|spyglass|magnifying)\b/i, iconId: 'spyglass' },
  { re: /\b(mapa|carta n[aá]utica|plano|map)\b/i, iconId: 'map' },
  { re: /\b(pluma de escribir|tinta|papel|carta|nota|sobre|ink|paper|quill|letter)\b/i, iconId: 'quill' },
  { re: /\b(la[uú]d|flauta|lira|cuerno|tambor|instrumento|lute|flute|lyre|drum|horn)\b/i, iconId: 'instrument' },
  { re: /\b(kit|herramienta|utensilio|palanca|pala|pico|martillo de|tools?|kit|crowbar)\b/i, iconId: 'toolbox' },

  // Tesoros y contenedores
  { re: /\b(gema|diamante|rub[ií]|zafiro|esmeralda|perla|joya|gem|diamond|ruby|emerald|sapphire|pearl)\b/i, iconId: 'gems' },
  { re: /\b(moneda|bolsa de|oro|tesoro|coin|pouch|gold)\b/i, iconId: 'coins' },
  { re: /\b(cofre|ba[uú]l|caja|barril|chest|box|crate)\b/i, iconId: 'chest' },
  { re: /\b(mochila|alforja|saco|morral|bolsa|backpack|bag|sack)\b/i, iconId: 'knapsack' },
];

/**
 * Resolves the best RPG icon entry for any item/resource object.
 */
export function resolveItemIconEntry(item) {
  if (!item) return ITEM_ICON_BY_ID.knapsack;

  // 1. Explicit manual override
  if (item.icon && ITEM_ICON_BY_ID[item.icon]) {
    return ITEM_ICON_BY_ID[item.icon];
  }

  // 2. Keyword match on name/title first (more specific than broad category)
  const titleText = String(item.name || item.title || '').trim();
  for (const rule of KEYWORD_ICON_RULES) {
    if (rule.re.test(titleText)) {
      return ITEM_ICON_BY_ID[rule.iconId] || ITEM_ICON_BY_ID.knapsack;
    }
  }

  // 3. Category / kind fallback
  const catText = [item.itemCategory, item.category, item.itemKind, item.type]
    .filter(Boolean)
    .join(' ');
  for (const rule of KEYWORD_ICON_RULES) {
    if (rule.re.test(catText)) {
      return ITEM_ICON_BY_ID[rule.iconId] || ITEM_ICON_BY_ID.knapsack;
    }
  }

  // 4. Broad category fallbacks
  const lowerCat = catText.toLowerCase();
  if (item.isWeapon || lowerCat.includes('arma') || lowerCat.includes('weapon')) {
    return ITEM_ICON_BY_ID.sword;
  }
  if (lowerCat.includes('armadura') || lowerCat.includes('armor')) {
    return ITEM_ICON_BY_ID.armor_plate;
  }
  if (lowerCat.includes('poci') || lowerCat.includes('consum')) {
    return ITEM_ICON_BY_ID.potion_magic;
  }
  if (lowerCat.includes('mágic') || lowerCat.includes('magic') || lowerCat.includes('wondrous')) {
    return ITEM_ICON_BY_ID.orb;
  }
  if (lowerCat.includes('herramienta') || lowerCat.includes('tool')) {
    return ITEM_ICON_BY_ID.toolbox;
  }
  if (lowerCat.includes('tesoro') || lowerCat.includes('gem')) {
    return ITEM_ICON_BY_ID.gems;
  }

  return ITEM_ICON_BY_ID.knapsack;
}

/**
 * Returns the filter bucket id ('weapon' | 'armor' | 'ammo' | 'consumable' | 'scroll' | 'magic' | 'craft' | 'tool' | 'misc')
 * for an item, used by the BG3 inventory, shop, and catalog filter tabs.
 */
export function resolveItemBucket(item) {
  const catText = `${item?.itemCategory || ''} ${item?.category || ''} ${item?.type || ''}`.toLowerCase();
  const titleText = String(item?.name || item?.title || '').toLowerCase();
  if (/pergamino|scroll/.test(catText) || /\b(pergamino|scroll)\b/.test(titleText)) return 'scroll';
  if (/munici|ammunition|ammo/.test(catText)) return 'ammo';
  if (/aceite|venen|poci|consum|comida|bebida/.test(catText)) return 'consumable';

  const entry = resolveItemIconEntry(item);
  if (!entry) return 'misc';
  if (entry.bucket === 'potion' || entry.bucket === 'consumable') return 'consumable';
  if (entry.bucket === 'treasure') return 'misc';
  return entry.bucket || 'misc';
}

/**
 * Compact reusable RPG icon renderer (renders custom image if available, else Game Icon).
 */
export function ItemRpgIcon({ item, size = 20, className = '', showRarityTint = false }) {
  const entry = resolveItemIconEntry(item);
  const rarity = getItemRarityStyle(item);
  const IconComp = entry.Icon;
  const imgSrc = item?.cardImage || item?.imageUrl || '';

  if (imgSrc) {
    return (
      <img
        src={imgSrc}
        alt={item?.name || item?.title || 'Objeto'}
        className={`object-cover rounded ${className}`}
        style={{
          width: size,
          height: size,
          objectPosition: `50% ${typeof item?.imagePosY === 'number' ? item.imagePosY : 50}%`,
        }}
      />
    );
  }

  return (
    <IconComp
      size={size}
      className={className}
      style={{
        color: showRarityTint && rarity.key !== 'common' ? rarity.text : entry.color,
        filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))',
      }}
    />
  );
}

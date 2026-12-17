import { useState, useMemo } from 'react';
import weaponsData from '../data/open5e_weapons.json';
import magicData from '../data/open5e_magicitems.json';
import srdMagicEs from '../data/srd_magicitems_es.json';
import srdEquipmentEs from '../data/srd_equipment_es.json';
import spellsData from '../data/spells.json';
import { MAGIC_ITEMS_ES } from '../data/magicItemsEs.js';
import { SHOP_ITEMS } from '../data/shopItems.js';
import { OPEN5E_DAMAGE_TYPE_ES, OPEN5E_CATEGORY_ES, OPEN5E_PROPERTY_ES } from '../constants/index.js';
import { formatCopperPrice, parseWeaponDataFromCatalog } from '../utils/generalResourcesStore.js';
import {
  ITEM_FILTER_BUCKETS,
  ItemRpgIcon,
  getItemRarityStyle,
  resolveItemBucket,
  resolveItemIconEntry,
} from '../utils/itemIcons.jsx';

const RARITY_ORDER = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];
const RARITY_ES_MAP = {
  'common': 'Común',
  'uncommon': 'Poco común',
  'rare': 'Raro',
  'very rare': 'Muy raro',
  'legendary': 'Legendario',
  'artifact': 'Artefacto',
};

const RARITY_ES_TO_RAW = {
  'común': 'common',
  'poco común': 'uncommon',
  'infrecuente': 'uncommon',
  'raro': 'rare',
  'muy raro': 'very rare',
  'legendario': 'legendary',
  'artefacto': 'artifact',
};

const SOURCE_TABS = [
  { id: 'es',      label: 'Catálogo (ES)',  icon: 'ph-book-open-text' },
  { id: 'scrolls', label: 'Pergaminos',     icon: 'ph-scroll' },
  { id: 'packs',   label: 'Packs rápidos',  icon: 'ph-package' },
  { id: 'open5e',  label: 'Compendio (EN)', icon: 'ph-globe' },
];

/**
 * Scroll pricing, rarity, save DC and attack bonus by spell level (0..9),
 * following balanced Sane Magical Prices + DMG 5e/2024 rules.
 */
const SCROLL_TIERS = [
  { level: 0, label: 'Truco',   rarity: '',           rarityRaw: 'common',    dc: 13, atk: '+5',  gp: 15 },
  { level: 1, label: 'Nivel 1', rarity: '',           rarityRaw: 'common',    dc: 13, atk: '+5',  gp: 60 },
  { level: 2, label: 'Nivel 2', rarity: 'Poco común', rarityRaw: 'uncommon',  dc: 13, atk: '+5',  gp: 120 },
  { level: 3, label: 'Nivel 3', rarity: 'Poco común', rarityRaw: 'uncommon',  dc: 15, atk: '+7',  gp: 200 },
  { level: 4, label: 'Nivel 4', rarity: 'Raro',       rarityRaw: 'rare',      dc: 15, atk: '+7',  gp: 320 },
  { level: 5, label: 'Nivel 5', rarity: 'Raro',       rarityRaw: 'rare',      dc: 17, atk: '+9',  gp: 640 },
  { level: 6, label: 'Nivel 6', rarity: 'Muy raro',   rarityRaw: 'very rare', dc: 17, atk: '+9',  gp: 1280 },
  { level: 7, label: 'Nivel 7', rarity: 'Muy raro',   rarityRaw: 'very rare', dc: 18, atk: '+10', gp: 2560 },
  { level: 8, label: 'Nivel 8', rarity: 'Muy raro',   rarityRaw: 'very rare', dc: 18, atk: '+10', gp: 5120 },
  { level: 9, label: 'Nivel 9', rarity: 'Legendario', rarityRaw: 'legendary', dc: 19, atk: '+11', gp: 10240 },
];

function buildScrollItemFromSpell(spellName, spellObj) {
  const lvl = Math.min(9, Math.max(0, Number(spellObj?.level) || 0));
  const tier = SCROLL_TIERS[lvl] || SCROLL_TIERS[1];
  const priceStr = `${tier.gp.toLocaleString('es-ES')} po`;
  const metaParts = [
    `${tier.label}${spellObj?.school ? ` · ${spellObj.school}` : ''}`,
    `CD ${tier.dc} / Ataque ${tier.atk}`,
    spellObj?.castingTime ? `Lanzamiento: ${spellObj.castingTime}` : '',
    spellObj?.range ? `Alcance: ${spellObj.range}` : '',
    spellObj?.duration ? `Duración: ${spellObj.duration}` : '',
  ].filter(Boolean);
  const fullDesc = `${metaParts.join(' · ')}\n\n${spellObj?.description || 'Se consume al lanzar el conjuro.'}`;

  return {
    _key: `scr_${lvl}_${spellName}`,
    _isEs: true,
    _bucket: 'scroll',
    _spellLevel: lvl,
    _spellSchool: spellObj?.school || '',
    name: `Pergamino: ${spellName}`,
    category: `Pergamino (${tier.label})`,
    itemCategory: 'Pergamino',
    rarity: tier.rarity,
    rarityRaw: tier.rarityRaw,
    value: tier.gp,
    price: priceStr,
    weight: 0,
    description: fullDesc,
    requiresAttunement: false,
    icon: 'scroll',
  };
}

function buildGenericScrollItem(level) {
  const lvl = Math.min(9, Math.max(0, Number(level) || 0));
  const tier = SCROLL_TIERS[lvl] || SCROLL_TIERS[1];
  const priceStr = `${tier.gp.toLocaleString('es-ES')} po`;
  return {
    _key: `scr_generic_${lvl}`,
    _isEs: true,
    _bucket: 'scroll',
    _spellLevel: lvl,
    name: `Pergamino de conjuro (${tier.label})`,
    category: 'Pergamino',
    itemCategory: 'Pergamino',
    rarity: tier.rarity,
    rarityRaw: tier.rarityRaw,
    value: tier.gp,
    price: priceStr,
    weight: 0,
    description: `Permite lanzar un conjuro de ${tier.label.toLowerCase()} sin gastar espacio (CD ${tier.dc}, ataque ${tier.atk}). Se consume al usarlo.`,
    requiresAttunement: false,
    icon: 'scroll',
  };
}

function buildAllScrollsNormalized() {
  return Object.entries(spellsData || {})
    .map(([name, obj]) => buildScrollItemFromSpell(name, obj))
    .sort((a, b) => a._spellLevel - b._spellLevel || a.name.localeCompare(b.name, 'es'));
}

/**
 * Curated 1-click merchant / adventurer packs backed by real PHB prices from SHOP_ITEMS.
 */
const QUICK_PACKS = [
  {
    id: 'blacksmith',
    name: 'Pack Herrero / Armería',
    icon: 'ph-hammer',
    desc: 'Armas comunes, escudos y armaduras estándar con precios del PHB.',
    items: [
      { name: 'Daga', qty: 4 },
      { name: 'Espada larga', qty: 2 },
      { name: 'Hacha de batalla', qty: 2 },
      { name: 'Maza', qty: 2 },
      { name: 'Lanza', qty: 3 },
      { name: 'Arco corto', qty: 2 },
      { name: 'Escudo', qty: 3 },
      { name: 'Armadura de cuero', qty: 2 },
      { name: 'Cota de malla', qty: 1 },
    ],
  },
  {
    id: 'alchemist',
    name: 'Pack Alquimista / Boticario',
    icon: 'ph-flask',
    desc: 'Pociones de curación, aceites, frascos y consumibles básicos.',
    items: [
      { name: 'Poción de curación', qty: 4 },
      { name: 'Aceite (frasco)', qty: 5 },
      { name: 'Botella de vidrio', qty: 4 },
      { name: 'Antorcha', qty: 6 },
      { name: 'Botella de tinta', qty: 2 },
    ],
  },
  {
    id: 'general',
    name: 'Pack Tienda General',
    icon: 'ph-storefront',
    desc: 'Provisiones, cuerdas, linternas y equipo esencial de viaje.',
    items: [
      { name: 'Raciones (1 día)', qty: 10 },
      { name: 'Antorcha', qty: 10 },
      { name: 'Cuerda (50 pies)', qty: 3 },
      { name: 'Mochila', qty: 2 },
      { name: 'Saco de dormir', qty: 3 },
      { name: 'Tienda de campaña', qty: 2 },
      { name: 'Linterna de capucha', qty: 2 },
      { name: 'Palanca', qty: 2 },
      { name: 'Ganzúas', qty: 1 },
    ],
  },
  {
    id: 'arcane',
    name: 'Pack Tienda Arcana / Escriba',
    icon: 'ph-magic-wand',
    desc: 'Focos arcanos, pergaminos, libros y tinta para lanzadores de conjuros.',
    items: [
      { name: 'Cristal de foco arcano', qty: 2 },
      { name: 'Símbolo sagrado', qty: 2 },
      { name: 'Druidico (rama/tótem)', qty: 2 },
      { name: 'Pergamino (hoja)', qty: 10 },
      { name: 'Libro en blanco', qty: 2 },
      { name: 'Botella de tinta', qty: 3 },
      { name: 'Pluma', qty: 5 },
    ],
  },
  {
    id: 'tavern',
    name: 'Pack Taberna / Posada',
    icon: 'ph-beer-stein',
    desc: 'Víveres, raciones y equipo de descanso para viajeros.',
    items: [
      { name: 'Raciones (1 día)', qty: 12 },
      { name: 'Antorcha', qty: 6 },
      { name: 'Aceite (frasco)', qty: 4 },
      { name: 'Saco de dormir', qty: 2 },
      { name: 'Cubo', qty: 2 },
    ],
  },
];

function parseGp(costStr) {
  if (!costStr) return 0;
  const gp = String(costStr).match(/([\d,]+)\s*gp/i);
  if (gp) return parseInt(gp[1].replace(/,/g, ''), 10) || 0;
  const sp = String(costStr).match(/([\d,]+)\s*sp/i);
  if (sp) return Math.round(((parseInt(sp[1].replace(/,/g, ''), 10) || 0) / 10) * 100) / 100;
  const cp = String(costStr).match(/([\d,]+)\s*cp/i);
  if (cp) return Math.round(((parseInt(cp[1].replace(/,/g, ''), 10) || 0) / 100) * 100) / 100;
  return 0;
}

function formatOpen5eCostEs(costStr) {
  if (!costStr) return '';
  return String(costStr)
    .replace(/\bgp\b/gi, 'po')
    .replace(/\bsp\b/gi, 'pp')
    .replace(/\bep\b/gi, 'pe')
    .replace(/\bcp\b/gi, 'pc')
    .trim();
}

function parseLbs(weightStr) {
  if (!weightStr) return 0;
  const m = String(weightStr).match(/([\d.]+)/);
  return m ? parseFloat(m[1]) : 0;
}

function detectRarityFromDesc(name = '', desc = '') {
  const text = `${name} ${desc}`.toLowerCase();
  if (/\b(legendario|legendary)\b/.test(text)) return { rarity: 'Legendario', rarityRaw: 'legendary' };
  if (/\b(muy raro|very rare)\b/.test(text)) return { rarity: 'Muy raro', rarityRaw: 'very rare' };
  if (/\b(raro|rare|\+2)\b/.test(text)) return { rarity: 'Raro', rarityRaw: 'rare' };
  if (/\b(infrecuente|poco com[uú]n|uncommon|\+1)\b/.test(text)) return { rarity: 'Poco común', rarityRaw: 'uncommon' };
  return { rarity: '', rarityRaw: 'common' };
}

function translateOpen5eItemType(typeRaw = '') {
  const t = String(typeRaw || '').trim();
  const low = t.toLowerCase();
  if (!low) return 'Objeto mágico';
  if (low === 'wondrous item') return 'Objeto maravilloso';
  if (low === 'potion') return 'Poción';
  if (low === 'scroll') return 'Pergamino';
  if (low === 'ring') return 'Anillo';
  if (low === 'staff') return 'Bastón';
  if (low === 'wand') return 'Varita';
  if (low === 'rod') return 'Vara';
  if (low === 'ammunition') return 'Munición';
  if (low.startsWith('weapon')) return t.replace(/^weapon/i, 'Arma');
  if (low.startsWith('armor')) return t.replace(/^armor/i, 'Armadura');
  return t;
}

function buildPhbNormalized() {
  const seenNames = new Set();
  const base = SHOP_ITEMS.map((it, idx) => {
    seenNames.add(String(it.name || '').trim().toLowerCase());
    const priceStr = formatCopperPrice(it.basePrice) || '';
    const valueGp = Math.round(((Number(it.basePrice) || 0) / 100) * 100) / 100;
    const weaponMeta = parseWeaponDataFromCatalog(it);
    const { rarity, rarityRaw } = detectRarityFromDesc(it.name, it.desc);
    const item = {
      _key: `phb_${idx}_${it.name}`,
      name: it.name,
      category: it.category || 'Equipo',
      itemCategory: it.category || 'Equipo',
      rarity,
      rarityRaw,
      value: valueGp,
      price: priceStr,
      weight: Number(it.weight) || 0,
      description: it.desc || '',
      requiresAttunement: false,
      ...weaponMeta,
    };
    return { ...item, _bucket: resolveItemBucket(item) };
  });

  const extraEs = srdEquipmentEs
    .filter(e => !seenNames.has(String(e.name || '').trim().toLowerCase()))
    .map((e, idx) => {
      const weaponMeta = parseWeaponDataFromCatalog({ name: e.name, category: e.category, desc: e.desc });
      const item = {
        _key: `srdeq_${idx}_${e.name}`,
        name: e.name,
        category: e.category || 'Equipo',
        itemCategory: e.category || 'Equipo',
        rarity: '',
        rarityRaw: 'common',
        value: Number(e.value) || 0,
        price: e.price || '',
        weight: Number(e.weight) || 0,
        description: e.desc || '',
        requiresAttunement: false,
        ...weaponMeta,
      };
      return { ...item, _bucket: resolveItemBucket(item) };
    });

  return [...base, ...extraEs];
}

function buildWeaponsNormalized() {
  return weaponsData.map((w, idx) => {
    const parts = [];
    const dtEs = w.damage_type ? (OPEN5E_DAMAGE_TYPE_ES[w.damage_type.toLowerCase()] || w.damage_type) : '';
    const dmgFull = w.damage_dice ? `${w.damage_dice}${dtEs ? ' ' + dtEs : ''}` : '';
    if (dmgFull) {
      parts.push(`Daño: ${dmgFull}`);
    }
    const propsArr = Array.isArray(w.properties) ? w.properties : [];
    if (propsArr.length) {
      const propsEs = propsArr.map(p => OPEN5E_PROPERTY_ES[p.toLowerCase()] || p);
      parts.push(`Propiedades: ${propsEs.join(', ')}`);
    }
    const catEs = w.category ? (OPEN5E_CATEGORY_ES[w.category] || w.category) : 'Arma';
    if (catEs) parts.push(catEs);

    const lowerCat = String(w.category || '').toLowerCase();
    const propsJoined = propsArr.join(' ').toLowerCase();
    const isRanged = lowerCat.includes('ranged') || /ammunition|range/.test(propsJoined);
    const isFinesse = /finesse/.test(propsJoined);
    const isSimple = lowerCat.includes('simple');
    const rangeMatch = propsJoined.match(/\((\d+\/\d+)\)/);

    const item = {
      _key: `w_${w.slug || idx}`,
      name: w.name,
      category: catEs,
      itemCategory: catEs,
      rarity: '',
      rarityRaw: 'common',
      value: parseGp(w.cost),
      price: formatOpen5eCostEs(w.cost),
      weight: parseLbs(w.weight),
      description: parts.join(' · '),
      requiresAttunement: false,
      isWeapon: true,
      weaponDmg: dmgFull,
      weaponCategory: isRanged ? 'ranged' : 'melee',
      weaponProficiency: isSimple ? 'simple' : 'martial',
      weaponHitStat: isRanged ? 'dex' : isFinesse ? 'finesse' : 'str',
      weaponRange: rangeMatch ? rangeMatch[1] : '',
      weaponMastery: '',
    };
    return { ...item, _bucket: resolveItemBucket(item) };
  });
}

function parseEsPriceToGp(priceStr) {
  if (!priceStr) return 0;
  const cleaned = String(priceStr).replace(/\./g, '').replace(/,/g, '');
  const m = cleaned.match(/(\d+)\s*po/i);
  return m ? parseInt(m[1], 10) || 0 : parseGp(priceStr);
}

function buildCatalogPartitions() {
  const phbEs = buildPhbNormalized().map(it => ({ ...it, _isEs: true }));

  const coveredEnNames = new Set();
  const seenEsNames = new Set(phbEs.map(it => String(it.name || '').trim().toLowerCase()));
  const curatedByEn = new Map();
  for (const m of MAGIC_ITEMS_ES) {
    if (m.enName) curatedByEn.set(m.enName.trim().toLowerCase(), m);
  }

  // 1. Spanish SRD Magic Items with Sane Magical Prices
  const srdEsList = srdMagicEs
    .filter(m => !seenEsNames.has(String(m.name || '').trim().toLowerCase()))
    .map((m, idx) => {
      const enLow = String(m.enName || '').trim().toLowerCase();
      if (enLow) coveredEnNames.add(enLow);
      seenEsNames.add(String(m.name || '').trim().toLowerCase());
      const handCurated = enLow ? curatedByEn.get(enLow) : null;
      const rRaw = m.rarityRaw || RARITY_ES_TO_RAW[String(m.rarity || '').trim().toLowerCase()] || 'common';
      const item = {
        _key: `srdm_${idx}_${m.name}`,
        _isEs: true,
        name: m.name,
        category: m.category || 'Objeto maravilloso',
        itemCategory: m.category || 'Objeto maravilloso',
        rarity: rRaw === 'common' ? '' : (m.rarity || ''),
        rarityRaw: rRaw,
        value: Number(m.value) || 0,
        price: m.price || '',
        weight: Number(m.weight) || Number(handCurated?.weight) || 0,
        description: m.desc || handCurated?.desc || '',
        requiresAttunement: Boolean(m.requiresAttunement),
        icon: handCurated?.icon || '',
        ...(handCurated?.isWeapon
          ? {
              isWeapon: true,
              weaponDmg: handCurated.weaponDmg || '',
              weaponExtraDmg: handCurated.weaponExtraDmg || '',
              weaponMagicBonus: handCurated.weaponMagicBonus || 0,
              weaponCategory: handCurated.weaponCategory || 'melee',
              weaponProficiency: handCurated.weaponProficiency || 'martial',
              weaponHitStat: handCurated.weaponHitStat || 'str',
              weaponRange: handCurated.weaponRange || '',
              weaponMastery: handCurated.weaponMastery || '',
            }
          : {}),
      };
      return { ...item, _bucket: resolveItemBucket(item) };
    });

  // 2. Additional curated Spanish magic items not already in srdMagicEs
  const extraCuratedEs = MAGIC_ITEMS_ES
    .filter(m => (!m.enName || !coveredEnNames.has(m.enName.trim().toLowerCase())) && !seenEsNames.has(String(m.name || '').trim().toLowerCase()))
    .map((m, idx) => {
      if (m.enName) coveredEnNames.add(m.enName.trim().toLowerCase());
      seenEsNames.add(String(m.name || '').trim().toLowerCase());
      const rRaw = RARITY_ES_TO_RAW[String(m.rarity || '').trim().toLowerCase()] || 'common';
      const item = {
        _key: `mes_${idx}_${m.name}`,
        _isEs: true,
        name: m.name,
        category: m.category || 'Objeto maravilloso',
        itemCategory: m.category || 'Objeto maravilloso',
        rarity: rRaw === 'common' ? '' : (m.rarity || ''),
        rarityRaw: rRaw,
        value: parseEsPriceToGp(m.price),
        price: m.price || '',
        weight: Number(m.weight) || 0,
        description: m.desc || '',
        requiresAttunement: Boolean(m.requiresAttunement),
        icon: m.icon || '',
        ...(m.isWeapon
          ? {
              isWeapon: true,
              weaponDmg: m.weaponDmg || '',
              weaponExtraDmg: m.weaponExtraDmg || '',
              weaponMagicBonus: m.weaponMagicBonus || 0,
              weaponCategory: m.weaponCategory || 'melee',
              weaponProficiency: m.weaponProficiency || 'martial',
              weaponHitStat: m.weaponHitStat || 'str',
              weaponRange: m.weaponRange || '',
              weaponMastery: m.weaponMastery || '',
            }
          : {}),
      };
      return { ...item, _bucket: resolveItemBucket(item) };
    });

  // 3. Remaining extended Open5e compendium (weapons + magic items in English)
  const open5eWeapons = buildWeaponsNormalized().map(it => ({ ...it, _isEs: false }));
  const open5eMagicRest = magicData
    .filter(m => !coveredEnNames.has(String(m.name || '').trim().toLowerCase()))
    .map((m, idx) => {
      const rLow = String(m.rarity || 'common').trim().toLowerCase();
      const rarityEs = RARITY_ES_MAP[rLow] || m.rarity || '';
      const catEs = translateOpen5eItemType(m.type);
      const item = {
        _key: `m_${m.slug || idx}`,
        _isEs: false,
        name: m.name,
        category: catEs,
        itemCategory: catEs,
        rarity: rLow === 'common' ? '' : rarityEs,
        rarityRaw: rLow,
        value: parseGp(m.cost),
        price: formatOpen5eCostEs(m.cost),
        weight: parseLbs(m.weight),
        description: m.desc || '',
        requiresAttunement: Boolean(m.requires_attunement),
      };
      return { ...item, _bucket: resolveItemBucket(item) };
    });

  return {
    allEs: [...phbEs, ...srdEsList, ...extraCuratedEs],
    open5eEn: [...open5eWeapons, ...open5eMagicRest],
  };
}

const PHB_BY_NAME = Object.fromEntries(
  buildPhbNormalized().map(it => [it.name.toLowerCase(), it])
);

const PAGE_SIZE = 24;

export default function Open5eItemPickerModal({
  onSelect,
  onSelectMany,
  onClose,
  defaultForSale = false,
  showForSaleOption = false,
  title = 'Catálogo de Objetos',
}) {
  const [activeTab, setActiveTab] = useState('es');
  const [bucketFilter, setBucketFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [expandedKey, setExpandedKey] = useState(null);
  const [markForSale, setMarkForSale] = useState(Boolean(defaultForSale));

  // Scrolls tab state (level filter + random stock range generator)
  const [scrollLevelFilter, setScrollLevelFilter] = useState('all'); // 'all' | 0..9
  const [randMinLvl, setRandMinLvl] = useState(1);
  const [randMaxLvl, setRandMaxLvl] = useState(3);
  const [randCount, setRandCount] = useState(4);
  const [randToast, setRandToast] = useState('');

  // Multi-select cart: { [item._key]: { item, qty } }
  const [cart, setCart] = useState({});

  const { allEs, open5eEn } = useMemo(() => buildCatalogPartitions(), []);
  const allScrolls = useMemo(() => buildAllScrollsNormalized(), []);

  const dataset = activeTab === 'es'
    ? allEs
    : activeTab === 'scrolls'
      ? allScrolls
      : open5eEn;

  const bucketCounts = useMemo(() => {
    if (activeTab === 'packs' || activeTab === 'scrolls') return { all: 0 };
    const counts = { all: dataset.length };
    for (const it of dataset) {
      counts[it._bucket] = (counts[it._bucket] || 0) + 1;
    }
    return counts;
  }, [activeTab, dataset]);

  const filtered = useMemo(() => {
    if (activeTab === 'packs') return [];
    const q = search.toLowerCase().trim();
    return dataset.filter(item => {
      if (activeTab === 'scrolls') {
        if (scrollLevelFilter !== 'all' && item._spellLevel !== Number(scrollLevelFilter)) return false;
      } else {
        if (bucketFilter !== 'all' && item._bucket !== bucketFilter) return false;
        if (rarityFilter && item.rarityRaw !== rarityFilter) return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category} ${item._spellSchool || ''} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, dataset, bucketFilter, rarityFilter, scrollLevelFilter, search]);

  const addRandomScrollsToCart = (minLvl, maxLvl, count) => {
    const lo = Math.min(minLvl, maxLvl);
    const hi = Math.max(minLvl, maxLvl);
    const pool = allScrolls.filter(s => s._spellLevel >= lo && s._spellLevel <= hi);
    if (pool.length === 0) return;

    const n = Math.max(1, Math.min(30, parseInt(count, 10) || 1));
    const chosen = [];
    for (let i = 0; i < n; i++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      chosen.push(pick);
    }

    setCart(prev => {
      const next = { ...prev };
      for (const item of chosen) {
        const existing = next[item._key];
        next[item._key] = { item, qty: (existing?.qty || 0) + 1 };
      }
      return next;
    });

    const lblLo = SCROLL_TIERS[lo]?.label || `Nv.${lo}`;
    const lblHi = SCROLL_TIERS[hi]?.label || `Nv.${hi}`;
    setRandToast(
      `🎲 Añadidos ${n} pergamino${n === 1 ? '' : 's'} al azar (${lo === hi ? lblLo : `${lblLo} – ${lblHi}`})`
    );
    setTimeout(() => setRandToast(''), 2600);
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const cartEntries = useMemo(() => Object.values(cart), [cart]);
  const totalCartUnits = useMemo(
    () => cartEntries.reduce((sum, e) => sum + e.qty, 0),
    [cartEntries]
  );

  const addToCart = (item, delta = 1) => {
    setCart(prev => {
      const curr = prev[item._key];
      const nextQty = (curr?.qty || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item._key];
        return copy;
      }
      return { ...prev, [item._key]: { item, qty: nextQty } };
    });
  };

  const addPackToCart = (pack) => {
    setCart(prev => {
      const next = { ...prev };
      for (const spec of pack.items) {
        const match = PHB_BY_NAME[spec.name.toLowerCase()];
        if (!match) continue;
        const existing = next[match._key];
        next[match._key] = {
          item: match,
          qty: (existing?.qty || 0) + (spec.qty || 1),
        };
      }
      return next;
    });
  };

  const toExportPayload = (item, qty = 1) => {
    const iconEntry = resolveItemIconEntry(item);
    return {
      name: item.name,
      quantity: qty,
      value: item.value || 0,
      price: item.price || '',
      weight: item.weight || 0,
      description: item.description || '',
      category: item.category || 'Equipo',
      itemCategory: item.itemCategory || item.category || 'Equipo',
      rarity: item.rarity || '',
      icon: iconEntry?.id || '',
      ...(item.isWeapon
        ? {
            isWeapon: true,
            weaponDmg: item.weaponDmg || '',
            weaponExtraDmg: item.weaponExtraDmg || '',
            weaponCategory: item.weaponCategory || 'melee',
            weaponProficiency: item.weaponProficiency || 'martial',
            weaponHitStat: item.weaponHitStat || 'str',
            weaponMastery: item.weaponMastery || '',
            weaponRange: item.weaponRange || '',
            weaponMagicBonus: item.weaponMagicBonus || 0,
          }
        : {}),
      ...(showForSaleOption ? { forSale: Boolean(markForSale) } : {}),
    };
  };

  const handleConfirmImport = () => {
    if (cartEntries.length === 0) return;
    const payloads = cartEntries.map(({ item, qty }) => toExportPayload(item, qty));
    if (typeof onSelectMany === 'function') {
      onSelectMany(payloads);
    } else if (typeof onSelect === 'function') {
      payloads.forEach(p => onSelect(p));
    }
    onClose?.();
  };

  const handleQuickSingleImport = (item) => {
    const payload = toExportPayload(item, 1);
    if (typeof onSelectMany === 'function') {
      onSelectMany([payload]);
    } else if (typeof onSelect === 'function') {
      onSelect(payload);
    }
    onClose?.();
  };

  const switchTab = (id) => {
    setActiveTab(id);
    setBucketFilter('all');
    setRarityFilter('');
    setSearch('');
    setPage(1);
    setExpandedKey(null);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#18110c] border-2 border-[#c9a227]/70 rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden text-[#f3ead8]"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#8b6914]/45 bg-gradient-to-r from-[#26190f] via-[#1f150d] to-[#26190f]">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-fill ph-treasure-chest text-[#f5d07a] text-lg"></i>
            <span className="text-base font-bold text-[#f5d07a] font-cinzel truncate">{title}</span>
            <span className="text-[9.5px] text-[#c9a96e] bg-[#2a1d13] border border-[#8b6914]/40 px-2 py-0.5 rounded-full font-bold hidden sm:inline">
              Precios PHB + Open5e · Iconos RPG
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/40 text-[#e8d4a8] flex items-center justify-center transition-colors"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        {/* Source Tabs */}
        <div className="flex items-center gap-1.5 px-4 pt-3 pb-2 overflow-x-auto border-b border-[#8b6914]/25 bg-[#140e0a]">
          {SOURCE_TABS.map(t => {
            const active = activeTab === t.id;
            const tabCount = t.id === 'es'
              ? allEs.length
              : t.id === 'scrolls'
                ? allScrolls.length
                : t.id === 'open5e'
                  ? open5eEn.length
                  : QUICK_PACKS.length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTab(t.id)}
                className={`flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-lg border whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#c9a227]/20 text-[#f5d07a] border-[#c9a227]/75 shadow-sm'
                    : 'bg-[#1e150e] text-[#c9a96e] border-[#8b6914]/30 hover:text-[#f3ead8]'
                }`}
              >
                <i className={`ph-bold ${t.icon} text-xs`}></i>
                <span>{t.label}</span>
                <span className="text-[9.5px] opacity-75">({tabCount})</span>
              </button>
            );
          })}
        </div>

        {/* Filters bar (hidden on Packs tab) */}
        {activeTab !== 'packs' && (
          <div className="px-4 py-2.5 flex flex-col gap-2 border-b border-[#8b6914]/25 bg-[#140e0a]/60">
            {/* Random Scroll Stock Generator (Scrolls tab) */}
            {activeTab === 'scrolls' && (
              <div className="rounded-xl p-2.5 bg-[#1e150e] border border-[#c9a227]/45 flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#f5d07a] flex items-center gap-1">
                  <i className="ph-bold ph-dice-five text-sm"></i>
                  Surtir al azar:
                </span>
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-[#c9a96e] text-[10.5px]">De</span>
                  <select
                    value={randMinLvl}
                    onChange={e => {
                      const v = parseInt(e.target.value, 10);
                      setRandMinLvl(v);
                      if (v > randMaxLvl) setRandMaxLvl(v);
                    }}
                    className="bg-[#100b07] border border-[#8b6914]/45 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-[#f3ead8]"
                  >
                    {SCROLL_TIERS.map(t => (
                      <option key={t.level} value={t.level}>{t.label} ({t.gp} po)</option>
                    ))}
                  </select>
                  <span className="text-[#c9a96e] text-[10.5px]">a</span>
                  <select
                    value={randMaxLvl}
                    onChange={e => {
                      const v = parseInt(e.target.value, 10);
                      setRandMaxLvl(v);
                      if (v < randMinLvl) setRandMinLvl(v);
                    }}
                    className="bg-[#100b07] border border-[#8b6914]/45 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-[#f3ead8]"
                  >
                    {SCROLL_TIERS.map(t => (
                      <option key={t.level} value={t.level}>{t.label} ({t.gp} po)</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[#c9a96e] text-[10.5px]">Cant.</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={randCount}
                    onChange={e => setRandCount(Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1)))}
                    className="w-12 text-center bg-[#100b07] border border-[#8b6914]/45 rounded-md px-1 py-0.5 text-[11px] font-bold text-[#f5d07a]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => addRandomScrollsToCart(randMinLvl, randMaxLvl, randCount)}
                  className="ml-auto px-3 py-1 rounded-lg bg-gradient-to-r from-[#8b6914] to-[#c9a227] hover:brightness-110 text-[#18110c] text-[11px] font-extrabold flex items-center gap-1 shadow-sm"
                >
                  <i className="ph-bold ph-shuffle text-xs"></i>
                  <span>Generar ({randCount})</span>
                </button>
                {randToast && (
                  <div className="w-full text-[10.5px] font-bold text-[#86efac]">
                    {randToast}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[180px]">
                <i className="ph-bold ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[#c9a227] text-xs pointer-events-none"></i>
                <input
                  autoFocus
                  type="text"
                  placeholder={activeTab === 'scrolls' ? 'Buscar conjuro en español (ej. Bola de fuego, Curar heridas)...' : 'Buscar por nombre, categoría o descripción...'}
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(1); }}
                  className="w-full bg-[#100b07] border border-[#8b6914]/45 rounded-lg text-xs pl-8 pr-7 py-1.5 text-[#f3ead8] placeholder-[#8a6d50] focus:border-[#f5d07a] focus:outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => { setSearch(''); setPage(1); }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a08060] hover:text-white text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>

              {activeTab !== 'scrolls' && (
                <select
                  value={rarityFilter}
                  onChange={e => { setRarityFilter(e.target.value); setPage(1); }}
                  className="bg-[#100b07] border border-[#8b6914]/45 rounded-lg text-xs px-2.5 py-1.5 text-[#f3ead8] focus:border-[#f5d07a] focus:outline-none"
                >
                  <option value="">Todas las rarezas</option>
                  {RARITY_ORDER.map(r => (
                    <option key={r} value={r}>{RARITY_ES_MAP[r]}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Scrolls level chips + generic scroll quick add OR RPG Category chips */}
            {activeTab === 'scrolls' ? (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => { setScrollLevelFilter('all'); setPage(1); }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                    scrollLevelFilter === 'all'
                      ? 'bg-[#c9a227]/25 text-[#f5d07a] border-[#c9a227]/70'
                      : 'bg-[#1e150e] hover:bg-[#2a1d13] text-[#c9a96e] border-[#8b6914]/30'
                  }`}
                >
                  Todos ({allScrolls.length})
                </button>
                {SCROLL_TIERS.map(t => {
                  const active = scrollLevelFilter === String(t.level);
                  return (
                    <button
                      key={t.level}
                      type="button"
                      onClick={() => { setScrollLevelFilter(String(t.level)); setPage(1); }}
                      title={`${t.label} · ${t.gp} po · CD ${t.dc} / ${t.atk}`}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                        active
                          ? 'bg-[#c9a227]/25 text-[#f5d07a] border-[#c9a227]/70'
                          : 'bg-[#1e150e] hover:bg-[#2a1d13] text-[#c9a96e] border-[#8b6914]/30'
                      }`}
                    >
                      {t.level === 0 ? 'Truco' : `Nv.${t.level}`} · <span className="text-[#fde68a]">{t.gp} po</span>
                    </button>
                  );
                })}
                {scrollLevelFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => addToCart(buildGenericScrollItem(Number(scrollLevelFilter)), 1)}
                    className="ml-auto px-2 py-0.5 rounded-md bg-[#1a5c2a] hover:bg-[#237a38] text-white text-[10px] font-bold flex items-center gap-1"
                    title="Añadir un pergamino genérico de este nivel sin conjuro fijo"
                  >
                    <i className="ph-bold ph-plus text-[9px]"></i>
                    <span>Genérico Nv.{scrollLevelFilter}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1 flex-wrap">
                {ITEM_FILTER_BUCKETS.map(b => {
                  const count = bucketCounts[b.id] || 0;
                  if (b.id !== 'all' && count === 0) return null;
                  const active = bucketFilter === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => { setBucketFilter(b.id); setPage(1); }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                        active
                          ? 'bg-[#c9a227]/25 text-[#f5d07a] border-[#c9a227]/70'
                          : 'bg-[#1e150e] hover:bg-[#2a1d13] text-[#c9a96e] border-[#8b6914]/30'
                      }`}
                    >
                      <span>{b.label}</span>
                      <span className="text-[9px] opacity-75">{count}</span>
                    </button>
                  );
                })}
                <span className="ml-auto text-[10px] text-[#a08060]">
                  {filtered.length} resultados
                </span>
              </div>
            )}
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 custom-scrollbar">
          {activeTab === 'packs' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {QUICK_PACKS.map(pack => (
                <div
                  key={pack.id}
                  className="rounded-xl p-3 bg-[#1e150e] border border-[#8b6914]/45 hover:border-[#c9a227]/75 flex flex-col gap-2 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-8 h-8 rounded-lg bg-[#2c1a0e] border border-[#c9a227]/55 flex items-center justify-center text-[#f5d07a]">
                        <i className={`ph-bold ${pack.icon} text-base`}></i>
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[#f5e6c8]">{pack.name}</div>
                        <div className="text-[10px] text-[#b89b72]">{pack.items.length} tipos de objetos</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addPackToCart(pack)}
                      className="px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#237a38] text-white text-[10.5px] font-bold flex items-center gap-1 flex-shrink-0 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-xs"></i>
                      <span>Añadir lote</span>
                    </button>
                  </div>
                  <p className="text-[10.5px] text-[#c9a96e]">{pack.desc}</p>
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-[#8b6914]/20">
                    {pack.items.map(spec => {
                      const match = PHB_BY_NAME[spec.name.toLowerCase()];
                      return (
                        <span
                          key={spec.name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#120c08] border border-[#8b6914]/30 text-[9.5px] text-[#e8d4a8]"
                        >
                          {match && <ItemRpgIcon item={match} size={11} />}
                          <span>{spec.name}</span>
                          <span className="text-[#f5d07a] font-bold">×{spec.qty}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : pageItems.length === 0 ? (
            <div className="py-12 text-center text-[#8a6d50] text-xs">
              No se encontraron objetos con ese filtro.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {pageItems.map(item => {
                const rarity = getItemRarityStyle(item);
                const inCartQty = cart[item._key]?.qty || 0;
                const isExpanded = expandedKey === item._key;

                return (
                  <div
                    key={item._key}
                    className={`rounded-xl border transition-all overflow-hidden ${
                      inCartQty > 0
                        ? 'bg-[#241b11] border-[#f5d07a]/80 shadow-sm'
                        : 'bg-[#1b130d] border-[#8b6914]/30 hover:border-[#c9a227]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 p-2">
                      {/* RPG Icon Slot */}
                      <button
                        type="button"
                        onClick={() => setExpandedKey(isExpanded ? null : item._key)}
                        title="Ver descripción"
                        className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform hover:scale-105"
                        style={{
                          background: rarity.bg,
                          border: `1.5px solid ${rarity.border}`,
                        }}
                      >
                        <ItemRpgIcon
                          item={item}
                          size={22}
                          showRarityTint={rarity.key !== 'common'}
                        />
                      </button>

                      {/* Info */}
                      <div
                        className="flex-1 min-w-0 cursor-pointer"
                        onClick={() => setExpandedKey(isExpanded ? null : item._key)}
                      >
                        <div className="text-xs font-bold text-[#f5e6c8] truncate flex items-center gap-1.5">
                          <span className="truncate">{item.name}</span>
                          {item._isEs && (
                            <span className="px-1 py-px rounded bg-[#1a5c2a]/45 border border-[#4ade80]/45 text-[8px] font-extrabold text-[#bbf7d0] flex-shrink-0">
                              ES
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[10px]">
                          {rarity.key !== 'common' && (
                            <span
                              className="px-1 py-px rounded text-[8.5px] font-bold border"
                              style={{
                                background: rarity.badgeBg,
                                borderColor: rarity.border,
                                color: rarity.text,
                              }}
                            >
                              {rarity.label}
                            </span>
                          )}
                          <span className="text-[#b89b72] truncate max-w-[115px]">{item.category}</span>
                          {item.price ? (
                            <span className="font-bold text-[#fde68a]">{item.price}</span>
                          ) : (
                            <span className="text-[#8a6d50] italic text-[9px]">Sin precio</span>
                          )}
                        </div>
                      </div>

                      {/* Multi-select qty controls */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {inCartQty > 0 ? (
                          <>
                            <button
                              type="button"
                              onClick={() => addToCart(item, -1)}
                              className="w-6 h-6 rounded-md bg-[#3a1a1a] hover:bg-[#5a2424] text-[#fca5a5] font-bold text-xs flex items-center justify-center"
                            >
                              −
                            </button>
                            <span className="min-w-[1.5rem] text-center text-xs font-extrabold text-[#f5d07a]">
                              {inCartQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(item, 1)}
                              className="w-6 h-6 rounded-md bg-[#1a5c2a] hover:bg-[#237a38] text-white font-bold text-xs flex items-center justify-center"
                            >
                              +
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => addToCart(item, 1)}
                              title="Añadir al lote de importación"
                              className="px-2 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#1a5c2a] border border-[#c9a227]/50 hover:border-[#4ade80]/60 text-[#f5d07a] hover:text-white text-[10.5px] font-bold transition-colors flex items-center gap-0.5"
                            >
                              <i className="ph-bold ph-plus text-[10px]"></i>
                              <span>Añadir</span>
                            </button>
                            {totalCartUnits === 0 && (
                              <button
                                type="button"
                                onClick={() => handleQuickSingleImport(item)}
                                title="Importar solo este y cerrar"
                                className="p-1 rounded-md text-[#a08060] hover:text-[#f5d07a] hover:bg-[#2c1a0e] transition-colors"
                              >
                                <i className="ph-bold ph-arrow-bend-down-right text-xs"></i>
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-3 pb-2.5 pt-1.5 border-t border-[#8b6914]/20 bg-[#120c08] text-[10.5px] text-[#d6c7b2] space-y-1">
                        {item.requiresAttunement && (
                          <div className="text-[9.5px] font-bold text-[#c084fc]">
                            ✦ Requiere sintonización
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed max-h-32 overflow-y-auto custom-scrollbar">
                          {item.description || 'Sin descripción adicional.'}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pagination (when > 1 page) */}
        {activeTab !== 'packs' && totalPages > 1 && (
          <div className="px-4 py-1.5 border-t border-[#8b6914]/25 bg-[#140e0a] flex items-center justify-between text-[11px] text-[#c9a96e]">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-0.5 rounded bg-[#221710] hover:bg-[#2f2015] disabled:opacity-35 border border-[#8b6914]/35 font-bold"
            >
              ← Anterior
            </button>
            <span>Página {page} de {totalPages}</span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-0.5 rounded bg-[#221710] hover:bg-[#2f2015] disabled:opacity-35 border border-[#8b6914]/35 font-bold"
            >
              Siguiente →
            </button>
          </div>
        )}

        {/* Footer Cart Bar */}
        <div className="px-4 py-2.5 border-t border-[#8b6914]/45 bg-[#20160f] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            {showForSaleOption && (
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#86efac] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={markForSale}
                  onChange={e => setMarkForSale(e.target.checked)}
                  className="accent-[#1a5c2a] w-3.5 h-3.5"
                />
                <span>Marcar como “En venta”</span>
              </label>
            )}
            {cartEntries.length > 0 ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-[#f5d07a]">
                  {cartEntries.length} {cartEntries.length === 1 ? 'tipo' : 'tipos'} ({totalCartUnits} uds.)
                </span>
                <button
                  type="button"
                  onClick={() => setCart({})}
                  className="text-[10.5px] text-[#fca5a5] hover:underline"
                >
                  Vaciar
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-[#a08060]">
                Selecciona uno o varios objetos (o un Pack rápido) para importar en lote.
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] text-[#e8d4a8] border border-[#8b6914]/40 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={cartEntries.length === 0}
              onClick={handleConfirmImport}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#1a5c2a] to-[#237a38] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold border border-[#4ade80]/45 shadow-md flex items-center gap-1.5"
            >
              <i className="ph-bold ph-download-simple text-sm"></i>
              <span>Importar ({totalCartUnits})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

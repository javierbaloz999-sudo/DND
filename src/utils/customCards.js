import { createModuleCompendium } from './customMonsters.js';
import { loadCustomWeapons, loadWeaponModules } from './customWeapons.js';

const GENERAL_ITEMS_KEY = 'dndTracker_CustomItemCards';
const MODULES_KEY       = 'dndTracker_ModuleCompendiums';
const LAST_DEST_KEY     = 'dndTracker_LastItemCardDest';

const safeRead = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const safeWrite = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error guardando ${key}:`, err);
  }
};

export const CARD_ITEM_KINDS = [
  { id: 'weapon',   label: 'Arma',               defaultSubtitle: 'Arma'               },
  { id: 'wondrous', label: 'Objeto maravilloso', defaultSubtitle: 'Objeto maravilloso' },
  { id: 'armor',    label: 'Armadura / Escudo',  defaultSubtitle: 'Armadura'           },
  { id: 'ring',     label: 'Anillo',             defaultSubtitle: 'Anillo'             },
  { id: 'wand',     label: 'Bastón / Varita',    defaultSubtitle: 'Varita'             },
  { id: 'potion',   label: 'Poción',             defaultSubtitle: 'Poción'             },
  { id: 'scroll',   label: 'Pergamino',          defaultSubtitle: 'Pergamino'          },
  { id: 'other',    label: 'Otro objeto',        defaultSubtitle: 'Objeto'             },
];

export const CARD_RARITIES = [
  '',
  'Común',
  'Poco común',
  'Raro',
  'Muy raro',
  'Legendario',
  'Artefacto',
];

export const RARITY_BADGE_CLS = {
  'Común':      'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/35',
  'Poco común': 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35',
  'Raro':       'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35',
  'Muy raro':   'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35',
  'Legendario': 'bg-[#c2410c]/15 text-[#c2410c] border-[#c2410c]/35',
  'Artefacto':  'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35',
};

export function hasRichCardData(entry) {
  if (!entry) return false;
  return Boolean(
    entry.cardImage ||
    entry.rarity ||
    entry.requiresAttunement ||
    entry.lore?.trim() ||
    entry.quote?.trim() ||
    (entry.charges && Number(entry.charges.max) > 0) ||
    (Array.isArray(entry.levels) && entry.levels.length > 0) ||
    (Array.isArray(entry.traits) && entry.traits.length > 0)
  );
}

export function buildCardSubtitle(card) {
  const kindObj = CARD_ITEM_KINDS.find(k => k.id === card?.itemKind) || CARD_ITEM_KINDS[1];
  let baseType = (card?.subtitle || '').trim();
  if (!baseType) {
    if (card?.itemKind === 'weapon' && (card?.proficiency || card?.category)) {
      const profLabel = card.proficiency === 'simple' ? 'simple' : (card.proficiency === 'martial' ? 'marcial' : '');
      const catLabel = card.category === 'ranged' ? 'a distancia' : (card.category === 'melee' ? 'cuerpo a cuerpo' : '');
      baseType = ['Arma', profLabel, catLabel].filter(Boolean).join(' ');
    } else {
      baseType = kindObj.defaultSubtitle;
    }
  }
  const parts = [baseType];
  if (card?.rarity) parts.push(card.rarity);
  let line = parts.join(', ');
  if (card?.requiresAttunement) {
    const note = (card?.attunementNote || '').trim();
    line += note ? ` (requiere vinculación ${note})` : ' (requiere vinculación)';
  }
  return line;
}

export function normalizeItemCardEntry(item) {
  const cleanName = String(item?.name || '').trim() || 'Objeto sin nombre';
  return {
    id: item?.id || `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    isCustom: true,
    itemKind: item?.itemKind || 'wondrous',
    name: cleanName,
    subtitle: String(item?.subtitle || '').trim(),
    rarity: String(item?.rarity || '').trim(),
    requiresAttunement: Boolean(item?.requiresAttunement),
    attunementNote: String(item?.attunementNote || '').trim(),
    cardImage: item?.cardImage || '',
    imageAspect: ['16/7', '4/3', '1/1'].includes(item?.imageAspect) ? item.imageAspect : '16/7',
    imageFrame: ['solid', 'none'].includes(item?.imageFrame) ? item.imageFrame : 'soft',
    imagePosY: typeof item?.imagePosY === 'number' ? item.imagePosY : 50,
    lore: String(item?.lore || '').trim(),
    quote: String(item?.quote || '').trim(),
    showCombatStats: item?.showCombatStats !== false,
    currentLevel: Number.isFinite(Number(item?.currentLevel)) ? Math.max(0, parseInt(item.currentLevel, 10)) : 0,
    printUnlockedOnly: Boolean(item?.printUnlockedOnly),
    levels: Array.isArray(item?.levels)
      ? item.levels
          .filter(l => l && (String(l.levelLabel || '').trim() || String(l.title || '').trim() || String(l.text || '').trim()))
          .map((l, i) => ({
            id: l.id || `lv_${i}_${Date.now()}`,
            levelLabel: String(l.levelLabel || `Nivel ${i + 1}`).trim(),
            title: String(l.title || '').trim(),
            text: String(l.text || '').trim(),
          }))
      : [],
    charges: item?.charges && Number(item.charges.max) > 0
      ? {
          max: Math.max(1, parseInt(item.charges.max, 10) || 1),
          current: Math.max(0, Math.min(parseInt(item.charges.max, 10) || 1, parseInt(item.charges.current ?? item.charges.max, 10) || 0)),
          recharge: String(item.charges.recharge || '').trim(),
        }
      : null,
    description: String(item?.description || '').trim(),
    traits: Array.isArray(item?.traits)
      ? item.traits
          .filter(t => t && (String(t.title || '').trim() || String(t.text || '').trim()))
          .map((t, i) => ({
            id: t.id || `tr_${i}_${Date.now()}`,
            title: String(t.title || '').trim(),
            text: String(t.text || '').trim(),
          }))
      : [],
    // Optional weapon/equipment fields
    dmg: String(item?.dmg || '').trim(),
    hit: item?.hit !== undefined && item?.hit !== null ? String(item.hit).trim() : '',
    magicBonus: parseInt(item?.magicBonus, 10) || 0,
    hitStat: item?.hitStat || '',
    addModToDmg: item?.addModToDmg !== false,
    range: String(item?.range || '').trim(),
    category: item?.category === 'ranged' ? 'ranged' : 'melee',
    proficiency: item?.proficiency === 'simple' ? 'simple' : 'martial',
    mastery: item?.mastery || null,
    value: item?.value ?? 0,
    weight: item?.weight ?? 0,
  };
}

// ── General custom item cards ────────────────────────────────────────────────

export function loadCustomItemCards() {
  const parsed = safeRead(GENERAL_ITEMS_KEY, []);
  return Array.isArray(parsed) ? parsed.filter(c => c && c.name) : [];
}

export function saveItemCardToCompendium(item) {
  const existing = loadCustomItemCards();
  const entry = normalizeItemCardEntry(item);
  const idx = existing.findIndex(x => x.name.toLowerCase() === entry.name.toLowerCase());
  let updated = false;
  let nextList;
  if (idx >= 0) {
    updated = true;
    nextList = existing.map((x, i) => (i === idx ? { ...entry, id: x.id } : x));
  } else {
    nextList = [entry, ...existing];
  }
  safeWrite(GENERAL_ITEMS_KEY, nextList);
  setLastItemCardDest({ scope: 'general', moduleId: null });
  return { entry, updated };
}

export function deleteCustomItemCard(idOrName) {
  const existing = loadCustomItemCards();
  const nextList = existing.filter(x => x.id !== idOrName && x.name !== idOrName);
  safeWrite(GENERAL_ITEMS_KEY, nextList);
  return nextList;
}

// ── Shared module folders (items[] inside dndTracker_ModuleCompendiums) ─────

export function loadCardModules() {
  const parsed = safeRead(MODULES_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(m => m && m.id && m.name)
    .map(m => ({
      ...m,
      monsters: Array.isArray(m.monsters) ? m.monsters : [],
      weapons: Array.isArray(m.weapons) ? m.weapons : [],
      items: Array.isArray(m.items) ? m.items : [],
    }));
}

export function getLastItemCardDest() {
  const parsed = safeRead(LAST_DEST_KEY, { scope: 'general', moduleId: null });
  return parsed && typeof parsed === 'object' ? parsed : { scope: 'general', moduleId: null };
}

export function setLastItemCardDest(dest) {
  safeWrite(LAST_DEST_KEY, dest);
}

export function saveItemCardToModule(item, moduleId, newModuleName = '') {
  let modules = loadCardModules();
  let targetId = moduleId;

  if (!targetId && newModuleName.trim()) {
    const created = createModuleCompendium(newModuleName);
    if (!created) return null;
    modules = loadCardModules();
    targetId = created.id;
  }

  const modIdx = modules.findIndex(m => m.id === targetId);
  if (modIdx < 0) return null;

  const entry = {
    ...normalizeItemCardEntry(item),
    moduleId: targetId,
  };

  const targetMod = modules[modIdx];
  const existingIdx = targetMod.items.findIndex(
    x => x.name.toLowerCase() === entry.name.toLowerCase()
  );

  let updated = false;
  let nextItems;
  if (existingIdx >= 0) {
    updated = true;
    nextItems = targetMod.items.map((x, i) => (i === existingIdx ? { ...entry, id: x.id } : x));
  } else {
    nextItems = [entry, ...targetMod.items];
  }

  const nextModules = modules.map((m, i) =>
    i === modIdx ? { ...m, items: nextItems } : m
  );
  safeWrite(MODULES_KEY, nextModules);
  setLastItemCardDest({ scope: 'module', moduleId: targetId });
  return { entry, updated, moduleName: targetMod.name, moduleId: targetId };
}

export function deleteItemCardFromModule(moduleId, idOrName) {
  const modules = loadCardModules();
  const nextModules = modules.map(m =>
    m.id !== moduleId
      ? m
      : { ...m, items: m.items.filter(x => x.id !== idOrName && x.name !== idOrName) }
  );
  safeWrite(MODULES_KEY, nextModules);
  return nextModules;
}

/**
 * Collects all saved printable cards (both weapons and magic items) grouped by source
 * so the Print Sheet builder can pick any combination to print on A4 / Letter.
 */
export function loadAllSavedPrintableCards() {
  const groups = [];
  const generalWeapons = loadCustomWeapons().map(w => ({ ...w, itemKind: w.itemKind || 'weapon', _source: 'Mis Propios (Armas)' }));
  const generalItems = loadCustomItemCards().map(it => ({ ...it, _source: 'Mis Propios (Objetos)' }));
  if (generalWeapons.length > 0 || generalItems.length > 0) {
    groups.push({
      id: 'general',
      label: 'Mis Propios',
      cards: [...generalWeapons, ...generalItems],
    });
  }

  const mods = loadCardModules();
  for (const mod of mods) {
    const cards = [
      ...(mod.weapons || []).map(w => ({ ...w, itemKind: w.itemKind || 'weapon', _source: mod.name })),
      ...(mod.items || []).map(it => ({ ...it, _source: mod.name })),
    ];
    if (cards.length > 0) {
      groups.push({
        id: mod.id,
        label: `Módulo: ${mod.name}`,
        cards,
      });
    }
  }
  return groups;
}

/**
 * Compresses an uploaded or pasted image into a crisp landscape data URL (~760px wide)
 * suitable for localStorage persistence and high-DPI card PNG/PDF printing.
 */
export function compressCardImage(fileOrBlob, maxWidth = 840) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        try {
          let out = canvas.toDataURL('image/webp', 0.86);
          if (!out.startsWith('data:image/webp')) {
            out = canvas.toDataURL('image/jpeg', 0.86);
          }
          resolve(out);
        } catch {
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

export { loadWeaponModules };

import { createModuleCompendium } from './customMonsters.js';

const GENERAL_WEAPONS_KEY = 'dndTracker_CustomWeapons';
const MODULES_KEY         = 'dndTracker_ModuleCompendiums';
const LAST_DEST_KEY       = 'dndTracker_LastWeaponCompendiumDest';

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

export function normalizeWeaponEntry(weapon) {
  const cleanName = String(weapon?.name || '').trim() || 'Arma sin nombre';
  return {
    id: weapon?.id || `wep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    isCustom: true,
    itemKind: weapon?.itemKind || 'weapon',
    name: cleanName,
    dmg: String(weapon?.dmg || '').trim(),
    hit: weapon?.hit !== undefined && weapon?.hit !== null ? String(weapon.hit).trim() : '',
    magicBonus: parseInt(weapon?.magicBonus, 10) || 0,
    hitStat: weapon?.hitStat || '',
    addModToDmg: weapon?.addModToDmg !== false,
    range: String(weapon?.range || '').trim(),
    description: String(weapon?.description || '').trim(),
    category: weapon?.category === 'ranged' ? 'ranged' : 'melee',
    proficiency: weapon?.proficiency === 'simple' ? 'simple' : 'martial',
    mastery: weapon?.mastery || null,
    // Printable card fields
    subtitle: String(weapon?.subtitle || '').trim(),
    rarity: String(weapon?.rarity || '').trim(),
    requiresAttunement: Boolean(weapon?.requiresAttunement),
    attunementNote: String(weapon?.attunementNote || '').trim(),
    cardImage: weapon?.cardImage || '',
    imageAspect: ['16/7', '4/3', '1/1'].includes(weapon?.imageAspect) ? weapon.imageAspect : '16/7',
    imageFrame: ['solid', 'none'].includes(weapon?.imageFrame) ? weapon.imageFrame : 'soft',
    imagePosY: typeof weapon?.imagePosY === 'number' ? weapon.imagePosY : 50,
    lore: String(weapon?.lore || '').trim(),
    quote: String(weapon?.quote || '').trim(),
    showCombatStats: weapon?.showCombatStats !== false,
    currentLevel: Number.isFinite(Number(weapon?.currentLevel)) ? Math.max(0, parseInt(weapon.currentLevel, 10)) : 0,
    printUnlockedOnly: Boolean(weapon?.printUnlockedOnly),
    levels: Array.isArray(weapon?.levels)
      ? weapon.levels
          .filter(l => l && (String(l.levelLabel || '').trim() || String(l.title || '').trim() || String(l.text || '').trim()))
          .map((l, i) => ({
            id: l.id || `lv_${i}_${Date.now()}`,
            levelLabel: String(l.levelLabel || `Nivel ${i + 1}`).trim(),
            title: String(l.title || '').trim(),
            text: String(l.text || '').trim(),
          }))
      : [],
    charges: weapon?.charges && Number(weapon.charges.max) > 0
      ? {
          max: Math.max(1, parseInt(weapon.charges.max, 10) || 1),
          current: Math.max(0, Math.min(parseInt(weapon.charges.max, 10) || 1, parseInt(weapon.charges.current ?? weapon.charges.max, 10) || 0)),
          recharge: String(weapon.charges.recharge || '').trim(),
        }
      : null,
    traits: Array.isArray(weapon?.traits)
      ? weapon.traits
          .filter(t => t && (String(t.title || '').trim() || String(t.text || '').trim()))
          .map((t, i) => ({
            id: t.id || `tr_${i}_${Date.now()}`,
            title: String(t.title || '').trim(),
            text: String(t.text || '').trim(),
          }))
      : [],
  };
}

// ── General custom weapons compendium ────────────────────────────────────────

export function loadCustomWeapons() {
  const parsed = safeRead(GENERAL_WEAPONS_KEY, []);
  return Array.isArray(parsed) ? parsed.filter(w => w && w.name) : [];
}

export function saveWeaponToCompendium(weapon) {
  const existing = loadCustomWeapons();
  const entry = normalizeWeaponEntry(weapon);
  const idx = existing.findIndex(w => w.name.toLowerCase() === entry.name.toLowerCase());
  let updated = false;
  let nextList;
  if (idx >= 0) {
    updated = true;
    nextList = existing.map((w, i) => (i === idx ? { ...entry, id: w.id } : w));
  } else {
    nextList = [entry, ...existing];
  }
  safeWrite(GENERAL_WEAPONS_KEY, nextList);
  setLastWeaponCompendiumDest({ scope: 'general', moduleId: null });
  return { entry, updated };
}

export function deleteCustomWeapon(idOrName) {
  const existing = loadCustomWeapons();
  const nextList = existing.filter(w => w.id !== idOrName && w.name !== idOrName);
  safeWrite(GENERAL_WEAPONS_KEY, nextList);
  return nextList;
}

// ── Shared Module Folders (dndTracker_ModuleCompendiums) ─────────────────────

export function loadWeaponModules() {
  const parsed = safeRead(MODULES_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(m => m && m.id && m.name)
    .map(m => ({
      ...m,
      monsters: Array.isArray(m.monsters) ? m.monsters : [],
      weapons: Array.isArray(m.weapons) ? m.weapons : [],
    }));
}

export function getLastWeaponCompendiumDest() {
  const parsed = safeRead(LAST_DEST_KEY, { scope: 'general', moduleId: null });
  return parsed && typeof parsed === 'object' ? parsed : { scope: 'general', moduleId: null };
}

export function setLastWeaponCompendiumDest(dest) {
  safeWrite(LAST_DEST_KEY, dest);
}

export function createWeaponModule(name) {
  const created = createModuleCompendium(name);
  if (!created) return null;
  const modules = loadWeaponModules();
  return modules.find(m => m.id === created.id) || { ...created, weapons: [] };
}

export function saveWeaponToModule(weapon, moduleId, newModuleName = '') {
  let modules = loadWeaponModules();
  let targetId = moduleId;

  if (!targetId && newModuleName.trim()) {
    const created = createWeaponModule(newModuleName);
    if (!created) return null;
    modules = loadWeaponModules();
    targetId = created.id;
  }

  const modIdx = modules.findIndex(m => m.id === targetId);
  if (modIdx < 0) return null;

  const entry = {
    ...normalizeWeaponEntry(weapon),
    moduleId: targetId,
  };

  const targetMod = modules[modIdx];
  const existingIdx = targetMod.weapons.findIndex(
    w => w.name.toLowerCase() === entry.name.toLowerCase()
  );

  let updated = false;
  let nextWeapons;
  if (existingIdx >= 0) {
    updated = true;
    nextWeapons = targetMod.weapons.map((w, i) =>
      i === existingIdx ? { ...entry, id: w.id } : w
    );
  } else {
    nextWeapons = [entry, ...targetMod.weapons];
  }

  const nextModules = modules.map((m, i) =>
    i === modIdx ? { ...m, weapons: nextWeapons } : m
  );
  safeWrite(MODULES_KEY, nextModules);
  setLastWeaponCompendiumDest({ scope: 'module', moduleId: targetId });
  return { entry, updated, moduleName: targetMod.name, moduleId: targetId };
}

export function deleteWeaponFromModule(moduleId, weaponIdOrName) {
  const modules = loadWeaponModules();
  const nextModules = modules.map(m =>
    m.id !== moduleId
      ? m
      : { ...m, weapons: m.weapons.filter(w => w.id !== weaponIdOrName && w.name !== weaponIdOrName) }
  );
  safeWrite(MODULES_KEY, nextModules);
  return nextModules;
}

export function deleteWeaponModule(moduleId) {
  const modules = loadWeaponModules();
  const next = modules.filter(m => m.id !== moduleId);
  safeWrite(MODULES_KEY, next);
  return next;
}

export function exportWeaponModule(mod) {
  if (!mod) return;
  const payload = {
    format: 'dnd-module-weapons-v1',
    name: mod.name,
    exportedAt: new Date().toISOString(),
    weapons: mod.weapons || [],
  };
  const safeFile = mod.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase() || 'modulo';
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', `armas_${safeFile}.json`);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function importWeaponModuleFromJson(jsonText, fallbackName = 'Módulo Importado') {
  const data = JSON.parse(jsonText);
  let modName = fallbackName;
  let rawWeapons = [];

  if (Array.isArray(data)) {
    rawWeapons = data;
  } else if (data && Array.isArray(data.weapons)) {
    modName = String(data.name || fallbackName).trim() || fallbackName;
    rawWeapons = data.weapons;
  } else {
    throw new Error('El archivo no contiene una lista válida de armas.');
  }

  const normalized = rawWeapons
    .filter(w => w && w.name)
    .map(w => normalizeWeaponEntry(w));

  if (normalized.length === 0) {
    throw new Error('El archivo no contiene armas válidas.');
  }

  const modules = loadWeaponModules();
  const existingIdx = modules.findIndex(m => m.name.toLowerCase() === modName.toLowerCase());

  let targetMod;
  let nextModules;
  if (existingIdx >= 0) {
    const existing = modules[existingIdx];
    const merged = [...existing.weapons];
    for (const w of normalized) {
      const wIdx = merged.findIndex(x => x.name.toLowerCase() === w.name.toLowerCase());
      const tagged = { ...w, moduleId: existing.id };
      if (wIdx >= 0) merged[wIdx] = { ...tagged, id: merged[wIdx].id };
      else merged.unshift(tagged);
    }
    targetMod = { ...existing, weapons: merged };
    nextModules = modules.map((m, i) => (i === existingIdx ? targetMod : m));
  } else {
    const newId = `mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    targetMod = {
      id: newId,
      name: modName,
      monsters: [],
      weapons: normalized.map(w => ({ ...w, moduleId: newId })),
    };
    nextModules = [targetMod, ...modules];
  }

  safeWrite(MODULES_KEY, nextModules);
  return { modules: nextModules, importedModule: targetMod, count: normalized.length };
}

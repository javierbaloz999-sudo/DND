const GENERAL_KEY = 'dndTracker_CustomMonsters';
const MODULES_KEY = 'dndTracker_ModuleCompendiums';
const LAST_DEST_KEY = 'dndTracker_LastCompendiumDest';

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

// ── General custom compendium ────────────────────────────────────────────────

export function loadCustomMonsters() {
  const parsed = safeRead(GENERAL_KEY, []);
  return Array.isArray(parsed) ? parsed : [];
}

export function creatureToMonsterEntry(creature) {
  const rawName = String(creature.name || 'Monstruo sin nombre').trim();
  const useGroupBase = Boolean(creature.groupName && /\s+\d+$/.test(rawName));
  const cleanName = (useGroupBase ? creature.groupName : rawName)
    .replace(/\s+\(copia\)$/i, '')
    .trim();

  const nonEmptyWeapons = (creature.weapons || [])
    .filter(w => (w.name && w.name.trim()) || (w.dmg && w.dmg.trim()))
    .map(w => ({ ...w }));

  const crStr = creature.cr !== undefined && creature.cr !== null && String(creature.cr).trim() !== ''
    ? String(creature.cr).trim()
    : '';

  return {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    isCustom: true,
    name: cleanName,
    type: creature.type === 'player' ? 'neutral' : (creature.type || 'enemy'),
    cr: crStr,
    hp: Math.max(1, parseInt(creature.maxHp, 10) || 10),
    ac: Math.max(0, parseInt(creature.ac, 10) || 10),
    speed: creature.speed ?? 30,
    monsterType: creature.monsterType || '',
    profBonus: creature.profBonus ?? 2,
    stats: creature.stats ? { ...creature.stats } : { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
    savingThrowProfs: creature.savingThrowProfs ? { ...creature.savingThrowProfs } : {},
    resistances: [...(creature.resistances || [])],
    immunities: [...(creature.immunities || [])],
    vulnerabilities: [...(creature.vulnerabilities || [])],
    weapons: nonEmptyWeapons,
    spells: [...(creature.spells || [])],
    spellcastingAbility: creature.spellcastingAbility || '',
    characterClass: creature.characterClass || '',
    characterSubclass: creature.characterSubclass || '',
    characterLevel: creature.characterLevel || 1,
    race: creature.race || '',
    background: creature.background || '',
    classResources: creature.classResources ? JSON.parse(JSON.stringify(creature.classResources)) : {},
    actionDescription: creature.actionDescription || '',
    legendaryActionsText: creature.legendaryActionsText || '',
    lairActionsText: creature.lairActionsText || '',
    legActCount: Array.isArray(creature.legAct) ? creature.legAct.length : 3,
    legResCount: Array.isArray(creature.legRes) ? creature.legRes.length : 3,
    token: creature.token || '',
    tokenFrame: creature.tokenFrame || 'auto',
    tokenMode: creature.tokenMode || 'circle',
    customMechanics: Array.isArray(creature.customMechanics)
      ? JSON.parse(JSON.stringify(creature.customMechanics))
      : [],
    ...(Array.isArray(creature.specialFacets)
      ? { specialFacets: JSON.parse(JSON.stringify(creature.specialFacets)) }
      : {}),
    ...(creature.specialFacet && typeof creature.specialFacet === 'object'
      ? { specialFacet: { ...creature.specialFacet } }
      : {}),
  };
}

export function saveCreatureToCompendium(creature) {
  const existing = loadCustomMonsters();
  const entry = creatureToMonsterEntry(creature);
  const idx = existing.findIndex(m => m.name.toLowerCase() === entry.name.toLowerCase());
  let updated = false;
  let nextList;
  if (idx >= 0) {
    updated = true;
    nextList = existing.map((m, i) => (i === idx ? { ...entry, id: m.id } : m));
  } else {
    nextList = [entry, ...existing];
  }
  safeWrite(GENERAL_KEY, nextList);
  setLastCompendiumDest({ scope: 'general', moduleId: null });
  return { entry, updated };
}

export function deleteCustomMonster(idOrName) {
  const existing = loadCustomMonsters();
  const nextList = existing.filter(m => m.id !== idOrName && m.name !== idOrName);
  safeWrite(GENERAL_KEY, nextList);
  return nextList;
}

// ── Module / Folder compendiums ──────────────────────────────────────────────

export function loadModuleCompendiums() {
  const parsed = safeRead(MODULES_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(m => m && m.id && m.name).map(m => ({
    ...m,
    monsters: Array.isArray(m.monsters) ? m.monsters : [],
    weapons: Array.isArray(m.weapons) ? m.weapons : [],
    items: Array.isArray(m.items) ? m.items : [],
  }));
}

export function getLastCompendiumDest() {
  const parsed = safeRead(LAST_DEST_KEY, { scope: 'general', moduleId: null });
  return parsed && typeof parsed === 'object' ? parsed : { scope: 'general', moduleId: null };
}

export function setLastCompendiumDest(dest) {
  safeWrite(LAST_DEST_KEY, dest);
}

export function createModuleCompendium(name) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const existing = loadModuleCompendiums();
  const duplicate = existing.find(m => m.name.toLowerCase() === clean.toLowerCase());
  if (duplicate) return duplicate;

  const created = {
    id: `mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: clean,
    monsters: [],
    weapons: [],
    items: [],
  };
  safeWrite(MODULES_KEY, [created, ...existing]);
  return created;
}

export function deleteModuleCompendium(moduleId) {
  const existing = loadModuleCompendiums();
  const next = existing.filter(m => m.id !== moduleId);
  safeWrite(MODULES_KEY, next);
  return next;
}

export function saveCreatureToModule(creature, moduleId, newModuleName = '') {
  let modules = loadModuleCompendiums();
  let targetId = moduleId;

  if (!targetId && newModuleName.trim()) {
    const created = createModuleCompendium(newModuleName);
    if (!created) return null;
    modules = loadModuleCompendiums();
    targetId = created.id;
  }

  const modIdx = modules.findIndex(m => m.id === targetId);
  if (modIdx < 0) return null;

  const entry = {
    ...creatureToMonsterEntry(creature),
    moduleId: targetId,
  };

  const targetMod = modules[modIdx];
  const existingIdx = targetMod.monsters.findIndex(
    m => m.name.toLowerCase() === entry.name.toLowerCase()
  );

  let updated = false;
  let nextMonsters;
  if (existingIdx >= 0) {
    updated = true;
    nextMonsters = targetMod.monsters.map((m, i) =>
      i === existingIdx ? { ...entry, id: m.id } : m
    );
  } else {
    nextMonsters = [entry, ...targetMod.monsters];
  }

  const nextModules = modules.map((m, i) =>
    i === modIdx ? { ...m, monsters: nextMonsters } : m
  );
  safeWrite(MODULES_KEY, nextModules);
  setLastCompendiumDest({ scope: 'module', moduleId: targetId });
  return { entry, updated, moduleName: targetMod.name, moduleId: targetId };
}

export function deleteMonsterFromModule(moduleId, monsterIdOrName) {
  const modules = loadModuleCompendiums();
  const nextModules = modules.map(m =>
    m.id !== moduleId
      ? m
      : { ...m, monsters: m.monsters.filter(x => x.id !== monsterIdOrName && x.name !== monsterIdOrName) }
  );
  safeWrite(MODULES_KEY, nextModules);
  return nextModules;
}

export function exportModuleCompendium(mod) {
  if (!mod) return;
  const payload = {
    format: 'dnd-module-compendium-v1',
    name: mod.name,
    exportedAt: new Date().toISOString(),
    monsters: mod.monsters || [],
    ...(Array.isArray(mod.weapons) && mod.weapons.length > 0 ? { weapons: mod.weapons } : {}),
    ...(Array.isArray(mod.items) && mod.items.length > 0 ? { items: mod.items } : {}),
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
  a.setAttribute('download', `compendio_${safeFile}.json`);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function importModuleCompendiumFromJson(jsonText, fallbackName = 'Módulo Importado') {
  const data = JSON.parse(jsonText);
  let modName = fallbackName;
  let rawMonsters = [];

  if (Array.isArray(data)) {
    rawMonsters = data;
  } else if (data && Array.isArray(data.monsters)) {
    modName = String(data.name || fallbackName).trim() || fallbackName;
    rawMonsters = data.monsters;
  } else {
    throw new Error('El archivo no contiene una lista válida de monstruos.');
  }

  const normalized = rawMonsters
    .filter(m => m && m.name)
    .map(m => ({
      ...m,
      id: m.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      isCustom: true,
      type: m.type || 'enemy',
      hp: Math.max(1, parseInt(m.hp, 10) || 10),
      ac: Math.max(0, parseInt(m.ac, 10) || 10),
    }));

  if (normalized.length === 0) {
    throw new Error('No se encontraron monstruos válidos en el archivo.');
  }

  const existing = loadModuleCompendiums();
  const sameIdx = existing.findIndex(m => m.name.toLowerCase() === modName.toLowerCase());

  let targetMod;
  let nextModules;
  if (sameIdx >= 0) {
    // Merge by name (new entries override duplicates by name)
    const cur = existing[sameIdx];
    const byName = new Map(cur.monsters.map(m => [m.name.toLowerCase(), m]));
    for (const m of normalized) {
      byName.set(m.name.toLowerCase(), { ...m, moduleId: cur.id });
    }
    targetMod = { ...cur, monsters: Array.from(byName.values()) };
    nextModules = existing.map((m, i) => (i === sameIdx ? targetMod : m));
  } else {
    const newId = `mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    targetMod = {
      id: newId,
      name: modName,
      monsters: normalized.map(m => ({ ...m, moduleId: newId })),
    };
    nextModules = [targetMod, ...existing];
  }

  safeWrite(MODULES_KEY, nextModules);
  return { modules: nextModules, importedModule: targetMod, count: normalized.length };
}

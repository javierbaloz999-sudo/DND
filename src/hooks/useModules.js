import { useState, useEffect, useCallback, useRef } from 'react';
import { generateId } from '../utils/index.jsx';
import { cleanupStagingForResource } from '../utils/vttStagingStore.js';
import {
  compressImageFile,
  storeOriginalImageFile,
  saveLocalImage,
  deleteLocalImage,
  getLocalImagesMap,
  saveLocalImagesBatch,
} from '../utils/moduleImageStore.js';

const STORAGE_KEY = 'dndTracker_Modules';
const ACTIVE_MODULE_KEY = 'dndTracker_ActiveModuleId';
const MODULES_UPDATED_EVENT = 'dnd-modules-updated';

const today = () => new Date().toISOString().split('T')[0];

export const RESOURCE_TYPES = [
  { id: 'map',         label: 'Mapa / Escenario', icon: 'ph-map-trifold',     badgeCls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'item',        label: 'Objeto / Tesoro',  icon: 'ph-backpack',        badgeCls: 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35' },
  { id: 'hazard',      label: 'Peligro / Trampa', icon: 'ph-warning-octagon', badgeCls: 'bg-[#9b1c1c]/15 text-[#9b1c1c] border-[#9b1c1c]/35' },
  { id: 'description', label: 'Lore / Pista',     icon: 'ph-scroll',          badgeCls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
  { id: 'encounter',   label: 'Encuentro',        icon: 'ph-swords',          badgeCls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35' },
  // Legacy types kept for backward-compatible rendering of older saved modules
  { id: 'monster',     label: 'Monstruo (Legado)',icon: 'ph-skull',           badgeCls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35', legacy: true },
  { id: 'character',   label: 'Personaje',        icon: 'ph-user-circle',     badgeCls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35', legacy: true },
];

// The 5 unified D&D 5.5 (2024) resource types shared across General, Module, and Session containers
export const MODULE_RESOURCE_TYPES = RESOURCE_TYPES.filter(t => !t.legacy);

export const ITEM_SUBTYPES = [
  { id: 'gear',       label: 'Equipo y Servicios' },
  { id: 'magic',      label: 'Objeto Mágico' },
  { id: 'consumable', label: 'Consumible / Pergamino' },
  { id: 'treasure',   label: 'Tesoro / Arte' },
];

export const HAZARD_SUBTYPES = [
  { id: 'trap_mech',     label: 'Trampa mecánica' },
  { id: 'trap_magic',    label: 'Trampa mágica' },
  { id: 'environmental', label: 'Peligro ambiental' },
  { id: 'puzzle',        label: 'Acertijo / Reto' },
];

export const DESCRIPTION_SUBTYPES = [
  { id: 'place',    label: 'Lugar / Ambiente' },
  { id: 'document', label: 'Documento / Carta' },
  { id: 'clue',     label: 'Pista / Rumor' },
  { id: 'faction',  label: 'Facción / Historia' },
  { id: 'other',    label: 'Otro' },
];

export const CHARACTER_ATTITUDES = [
  { id: 'hostile',     label: 'Hostil',       cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  { id: 'unfriendly',  label: 'Desfavorable', cls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35' },
  { id: 'neutral',     label: 'Neutral',      cls: 'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/35' },
  { id: 'friendly',    label: 'Favorable',    cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'ally',        label: 'Aliado',       cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
];

// D&D 5.5 (2024 DMG) Encounter difficulty tiers
export const ENCOUNTER_DIFFICULTIES = [
  { id: 'low',      label: 'Bajo',     cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'moderate', label: 'Moderado', cls: 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35' },
  { id: 'high',     label: 'Alto',     cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  { id: 'social',   label: 'Social',   cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
];

// Backward-compatible difficulty lookup (maps 2014 easy/medium/hard/deadly to 2024 tiers)
export const ENCOUNTER_DIFFICULTY_MAP = {
  low:      ENCOUNTER_DIFFICULTIES[0],
  moderate: ENCOUNTER_DIFFICULTIES[1],
  high:     ENCOUNTER_DIFFICULTIES[2],
  social:   ENCOUNTER_DIFFICULTIES[3],
  easy:     ENCOUNTER_DIFFICULTIES[0],
  medium:   ENCOUNTER_DIFFICULTIES[1],
  hard:     ENCOUNTER_DIFFICULTIES[2],
  deadly:   ENCOUNTER_DIFFICULTIES[2],
};

export const SESSION_STATUSES = [
  { id: 'planned',     label: 'Planificada', cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
  { id: 'in_progress', label: 'En curso',    cls: 'bg-[#8b6914]/20 text-[#6b4c2a] border-[#8b6914]/45' },
  { id: 'completed',   label: 'Jugada',      cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
];

export const SCENE_TEMPLATES = [
  {
    id: 'blank',
    label: 'Bloque en blanco',
    icon: 'ph-squares-four',
    defaultTitle: '',
    defaultDuration: 45,
    defaultReadAloud: '',
    defaultChecks: [],
  },
  {
    id: 'tavern',
    label: 'Taberna / Tienda',
    icon: 'ph-beer-stein',
    defaultTitle: 'La Taberna',
    defaultDuration: 45,
    defaultReadAloud: 'Al abrir la puerta, el cálido aroma a pan recién horneado, cerveza especiada y madera húmeda envuelve al grupo mientras el murmullo de los parroquianos llena el salón.',
    defaultChecks: [
      { skill: 'Perspicacia', dc: '13', note: 'Notar a un parroquiano observando al grupo desde el rincón' },
    ],
  },
  {
    id: 'exploration',
    label: 'Exploración / Lugar',
    icon: 'ph-compass',
    defaultTitle: 'Exploración del lugar',
    defaultDuration: 45,
    defaultReadAloud: 'El camino se abre ante ustedes revelando señales recientes de paso y detalles que llaman la atención en el entorno.',
    defaultChecks: [
      { skill: 'Percepción', dc: '14', note: 'Detectar un detalle oculto o pista en el terreno' },
      { skill: 'Investigación', dc: '13', note: 'Examinar el mecanismo o rastro de cerca' },
    ],
  },
  {
    id: 'combat',
    label: 'Encuentro de Combate',
    icon: 'ph-swords',
    defaultTitle: 'Encuentro de combate',
    defaultDuration: 60,
    defaultReadAloud: 'De pronto, el silencio se rompe: siluetas hostiles emergen tomando posiciones alrededor del grupo.',
    defaultChecks: [
      { skill: 'Percepción', dc: '15', note: 'Evitar ser sorprendidos antes de la iniciativa' },
    ],
  },
  {
    id: 'social',
    label: 'Escena Social / Intriga',
    icon: 'ph-chats-circle',
    defaultTitle: 'Conversación clave',
    defaultDuration: 30,
    defaultReadAloud: 'Su interlocutor los recibe midiendo cada palabra, con una mirada que sugiere que sabe más de lo que dice.',
    defaultChecks: [
      { skill: 'Persuasión', dc: '14', note: 'Conseguir información adicional o un trato favorable' },
    ],
  },
];

function createEmptyModule(name = 'Nuevo Módulo') {
  const now = Date.now();
  return {
    id: generateId(),
    name,
    system: 'D&D 5e',
    setting: '',
    description: '',
    players: [],
    resources: [],
    sessions: [],
    createdAt: now,
    updatedAt: now,
  };
}

function createEmptyResource(type = 'description') {
  const now = Date.now();
  const defaultSubtype = type === 'item'
    ? 'gear'
    : type === 'hazard'
    ? 'trap_mech'
    : 'place';
  return {
    id: generateId(),
    type,
    subtype: defaultSubtype,
    title: '',
    content: '',
    imageUrl: '',
    localImageId: null,
    // Item fields (Objetos y Tesoros)
    price: '',
    rarity: '',
    attunement: false,
    itemCategory: '',
    // Hazard / Trap fields (Peligros y Trampas - DMG 2024)
    detectDc: '',
    disarmDc: '',
    damageOrEffect: '',
    // Legacy character fields
    role: '',
    attitude: 'neutral',
    dialogue: '',
    // Encounter fields (D&D 5.5)
    difficulty: 'moderate',
    enemies: [],
    dmNotes: '',
    tags: '',
    sharedWith: [],
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeResource(r) {
  if (!r) return r;
  if (r.type === 'dialogue') {
    return {
      ...r,
      type: 'character',
      role: r.role || '',
      attitude: r.attitude || 'neutral',
      dialogue: r.dialogue || r.content || '',
      title: r.title || r.speaker || '',
      content: r.speaker ? `Personaje: ${r.speaker}` : '',
    };
  }
  if (r.type === 'note') {
    return {
      ...r,
      type: 'description',
      subtype: r.subtype || 'other',
    };
  }
  return r;
}

function createEmptySession(sessionNumber) {
  const now = Date.now();
  return {
    id: generateId(),
    sessionNumber,
    title: '',
    date: today(),
    status: 'planned',
    objective: '',
    scenes: [],
    linkedResourceIds: [],
    linkedCreatureIds: [],
    dmNotes: '',
    createdAt: now,
    updatedAt: now,
  };
}

function readStoredModules() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.map(m => ({
          ...m,
          resources: (m.resources || []).map(normalizeResource),
        }))
      : [];
  } catch {
    return [];
  }
}

function pickActiveModule(list) {
  if (!list || list.length === 0) return null;
  const savedId = localStorage.getItem(ACTIVE_MODULE_KEY);
  if (savedId) {
    const found = list.find(m => m.id === savedId);
    if (found) return found;
  }
  // Prefer a module that already has players or resources
  const populated = list.find(
    m => (m.players || []).length > 0 || (m.resources || []).length > 0
  );
  return populated || list[0];
}

/**
 * Reads the active module + all its local IndexedDB images for unified JSON export
 * from Combate's Importar/Exportar modal.
 */
export async function getActiveModuleExportBundle() {
  const list = readStoredModules();
  const active = pickActiveModule(list);
  if (!active) return null;
  const imageIds = (active.resources || []).map(r => r.localImageId).filter(Boolean);
  const images = await getLocalImagesMap(imageIds);
  return {
    format: 'dnd-module-v1',
    module: active,
    images,
  };
}

/**
 * Restores a module + its local IndexedDB images from an imported JSON bundle,
 * making it the active module across the app.
 */
export async function restoreModuleFromBundle(bundle) {
  if (!bundle || !bundle.module) return null;
  const src = bundle.module;
  const srcImages = bundle.images || {};

  // Preserve all other modules; only replace images of a module sharing the same ID
  const targetId = src.id || generateId();
  const existing = readStoredModules();
  const replaced = existing.find(m => m.id === targetId);
  if (replaced) {
    (replaced.resources || []).forEach(r => {
      if (r.localImageId) deleteLocalImage(r.localImageId).catch(() => {});
    });
  }

  const imageIdMap = {};
  const remappedImages = {};
  Object.entries(srcImages).forEach(([oldId, payload]) => {
    const newId = `img_${generateId()}`;
    imageIdMap[oldId] = newId;
    remappedImages[newId] = { ...payload, id: newId };
  });

  await saveLocalImagesBatch(remappedImages);

  const now = Date.now();
  const importedMod = {
    ...src,
    id: targetId,
    resources: (src.resources || []).map(r => {
      const normalized = normalizeResource(r);
      return {
        ...normalized,
        localImageId: normalized.localImageId
          ? (imageIdMap[normalized.localImageId] || null)
          : null,
      };
    }),
    createdAt: src.createdAt || now,
    updatedAt: now,
  };

  const nextModules = replaced
    ? existing.map(m => (m.id === targetId ? importedMod : m))
    : [importedMod, ...existing];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(nextModules));
  localStorage.setItem(ACTIVE_MODULE_KEY, importedMod.id);
  window.dispatchEvent(new CustomEvent(MODULES_UPDATED_EVENT));

  return {
    moduleId: importedMod.id,
    name: importedMod.name || 'Módulo importado',
    resourceCount: (importedMod.resources || []).length,
    sessionCount: (importedMod.sessions || []).length,
    imageCount: Object.keys(remappedImages).length,
  };
}

export function useModules() {
  const [modules, setModules] = useState(() => {
    const loaded = readStoredModules();
    if (loaded.length > 0) return loaded;
    return [createEmptyModule('Mi Módulo')];
  });

  const instanceIdRef = useRef(generateId());
  const didMountRef = useRef(false);

  // Refresh state if a module was updated externally (e.g. from VTT or Importar/Exportar)
  useEffect(() => {
    const onUpdated = (e) => {
      if (e?.detail?.sourceId === instanceIdRef.current) return;
      const loaded = readStoredModules();
      setModules(loaded.length > 0 ? loaded : [createEmptyModule('Mi Módulo')]);
    };
    window.addEventListener(MODULES_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(MODULES_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(modules));
      if (didMountRef.current) {
        window.dispatchEvent(new CustomEvent(MODULES_UPDATED_EVENT, {
          detail: { sourceId: instanceIdRef.current },
        }));
      }
    } catch (err) {
      console.error('Error saving modules to localStorage:', err);
    }
    didMountRef.current = true;
  }, [modules]);

  const mutateModule = useCallback((moduleId, updater) => {
    setModules(prev =>
      prev.map(m => (m.id !== moduleId ? m : { ...updater(m), updatedAt: Date.now() }))
    );
  }, []);

  // ── Modules CRUD ──────────────────────────────────────────────────────────
  const addModule = useCallback((name = 'Nuevo Módulo') => {
    const mod = createEmptyModule(name);
    setModules(prev => [mod, ...prev]);
    return mod.id;
  }, []);

  const updateModule = useCallback((moduleId, fields) => {
    mutateModule(moduleId, m => ({ ...m, ...fields }));
  }, [mutateModule]);

  const removeModule = useCallback((moduleId) => {
    setModules(prev => {
      const target = prev.find(m => m.id === moduleId);
      if (target) {
        (target.resources || []).forEach(r => {
          if (r.localImageId) deleteLocalImage(r.localImageId).catch(() => {});
        });
      }
      return prev.filter(m => m.id !== moduleId);
    });
  }, []);

  // ── Module Players ────────────────────────────────────────────────────────
  const addPlayerFromCombat = useCallback((moduleId, creature) => {
    mutateModule(moduleId, m => {
      const nextExcluded = (m.excludedCombatPlayerIds || []).filter(id => id !== creature.id);
      const alreadyLinked = (m.players || []).some(
        p => p.combatCreatureId && p.combatCreatureId === creature.id
      );
      if (alreadyLinked) {
        return nextExcluded.length === (m.excludedCombatPlayerIds || []).length
          ? m
          : { ...m, excludedCombatPlayerIds: nextExcluded };
      }
      const newPlayer = {
        id: generateId(),
        name: creature.name || 'Personaje',
        playerName: '',
        characterClass: creature.characterClass || '',
        level: (creature.characterLevel ?? creature.level) ? String(creature.characterLevel ?? creature.level) : '',
        combatCreatureId: creature.id,
        source: 'combat',
      };
      return {
        ...m,
        players: [...(m.players || []), newPlayer],
        excludedCombatPlayerIds: nextExcluded,
      };
    });
  }, [mutateModule]);

  const syncCombatPlayers = useCallback((moduleId, combatPlayers = []) => {
    if (!moduleId) return;
    setModules(prev => {
      const idx = prev.findIndex(m => m.id === moduleId);
      if (idx === -1) return prev;
      const m = prev[idx];
      const incoming = Array.isArray(combatPlayers) ? combatPlayers : [];
      const incomingMap = new Map(incoming.map(c => [c.id, c]));
      const currentPlayers = m.players || [];
      const currentExcluded = m.excludedCombatPlayerIds || [];

      const nextExcluded = currentExcluded.filter(id => incomingMap.has(id));
      const excludedSet = new Set(nextExcluded);

      let changed = nextExcluded.length !== currentExcluded.length;
      const nextPlayers = [];
      const seenCombatIds = new Set();

      for (const p of currentPlayers) {
        if (!p.combatCreatureId) {
          nextPlayers.push(p);
          continue;
        }
        const match = incomingMap.get(p.combatCreatureId);
        if (!match) {
          changed = true;
          continue;
        }
        seenCombatIds.add(p.combatCreatureId);
        const nextName = match.name || p.name || 'Personaje';
        const nextClass = match.characterClass || '';
        const nextLevel = (match.characterLevel ?? match.level) ? String(match.characterLevel ?? match.level) : '';
        if (
          p.name !== nextName ||
          (p.characterClass || '') !== nextClass ||
          (p.level || '') !== nextLevel
        ) {
          changed = true;
          nextPlayers.push({ ...p, name: nextName, characterClass: nextClass, level: nextLevel });
        } else {
          nextPlayers.push(p);
        }
      }

      for (const c of incoming) {
        if (!c?.id || seenCombatIds.has(c.id) || excludedSet.has(c.id)) continue;
        changed = true;
        nextPlayers.push({
          id: generateId(),
          name: c.name || 'Personaje',
          playerName: '',
          characterClass: c.characterClass || '',
          level: (c.characterLevel ?? c.level) ? String(c.characterLevel ?? c.level) : '',
          combatCreatureId: c.id,
          source: 'combat',
        });
      }

      if (!changed) return prev;
      const next = prev.slice();
      next[idx] = {
        ...m,
        players: nextPlayers,
        excludedCombatPlayerIds: nextExcluded,
        updatedAt: Date.now(),
      };
      return next;
    });
  }, []);

  const addManualPlayer = useCallback((moduleId, { name, playerName = '', characterClass = '', level = '' }) => {
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    mutateModule(moduleId, m => ({
      ...m,
      players: [
        ...(m.players || []),
        {
          id: generateId(),
          name: trimmed,
          playerName: playerName.trim(),
          characterClass: characterClass.trim(),
          level: level ? String(level).trim() : '',
          combatCreatureId: null,
          source: 'manual',
        },
      ],
    }));
  }, [mutateModule]);

  const updateModulePlayer = useCallback((moduleId, playerId, fields) => {
    mutateModule(moduleId, m => ({
      ...m,
      players: (m.players || []).map(p => (p.id !== playerId ? p : { ...p, ...fields })),
    }));
  }, [mutateModule]);

  const removeModulePlayer = useCallback((moduleId, playerId) => {
    mutateModule(moduleId, m => {
      const target = (m.players || []).find(p => p.id === playerId);
      const currentExcluded = m.excludedCombatPlayerIds || [];
      const nextExcluded =
        target?.combatCreatureId && !currentExcluded.includes(target.combatCreatureId)
          ? [...currentExcluded, target.combatCreatureId]
          : currentExcluded;
      return {
        ...m,
        players: (m.players || []).filter(p => p.id !== playerId),
        excludedCombatPlayerIds: nextExcluded,
        resources: (m.resources || []).map(r => ({
          ...r,
          sharedWith: (r.sharedWith || []).filter(id => id !== playerId),
        })),
      };
    });
  }, [mutateModule]);

  // ── Module Resources ──────────────────────────────────────────────────────
  const addResource = useCallback((moduleId, type = 'description') => {
    const res = createEmptyResource(type);
    mutateModule(moduleId, m => ({
      ...m,
      resources: [res, ...(m.resources || [])],
    }));
    return res.id;
  }, [mutateModule]);

  const addResourceWithData = useCallback((moduleId, data = {}) => {
    const base = createEmptyResource(data.type || 'description');
    const res = {
      ...base,
      ...data,
      id: generateId(),
      sharedWith: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    mutateModule(moduleId, m => ({
      ...m,
      resources: [res, ...(m.resources || [])],
    }));
    return res.id;
  }, [mutateModule]);

  const importNpcAsCharacter = useCallback((moduleId, npc) => {
    const attitudeMap = ['hostile', 'unfriendly', 'neutral', 'friendly', 'ally'];
    const res = {
      ...createEmptyResource('character'),
      title: npc.name || 'PNJ sin nombre',
      attitude: attitudeMap[npc.attitude] || 'neutral',
      content: npc.voiceRef ? `Referencia de voz: ${npc.voiceRef}` : '',
      dmNotes: npc.notes || '',
      tags: npc.tags || '',
      sourceNpcId: npc.id || null,
    };
    mutateModule(moduleId, m => ({
      ...m,
      resources: [res, ...(m.resources || [])],
    }));
    return res.id;
  }, [mutateModule]);

  const updateResource = useCallback((moduleId, resourceId, fields) => {
    mutateModule(moduleId, m => ({
      ...m,
      resources: (m.resources || []).map(r =>
        r.id !== resourceId ? r : { ...r, ...fields, updatedAt: Date.now() }
      ),
    }));
  }, [mutateModule]);

  const removeResource = useCallback((moduleId, resourceId) => {
    let removedType = '';
    setModules(prev => prev.map(m => {
      if (m.id !== moduleId) return m;
      const target = (m.resources || []).find(r => r.id === resourceId);
      if (target) removedType = target.type || '';
      if (target?.localImageId) {
        deleteLocalImage(target.localImageId).catch(() => {});
      }
      return {
        ...m,
        resources: (m.resources || []).filter(r => r.id !== resourceId),
        sessions: (m.sessions || []).map(s => ({
          ...s,
          linkedResourceIds: (s.linkedResourceIds || []).filter(id => id !== resourceId),
          scenes: (s.scenes || []).map(sc => ({
            ...sc,
            resourceIds: (sc.resourceIds || []).filter(id => id !== resourceId),
          })),
        })),
        updatedAt: Date.now(),
      };
    }));
    queueMicrotask(() => {
      cleanupStagingForResource(resourceId, removedType);
    });
  }, []);

  const setResourceLocalImage = useCallback(async (moduleId, resourceId, file, { compress = false } = {}) => {
    const processed = compress
      ? await compressImageFile(file)
      : await storeOriginalImageFile(file);
    const newImageId = `img_${generateId()}`;
    await saveLocalImage(newImageId, processed);

    mutateModule(moduleId, m => ({
      ...m,
      resources: (m.resources || []).map(r => {
        if (r.id !== resourceId) return r;
        if (r.localImageId && r.localImageId !== newImageId) {
          deleteLocalImage(r.localImageId).catch(() => {});
        }
        return {
          ...r,
          localImageId: newImageId,
          updatedAt: Date.now(),
        };
      }),
    }));

    return { id: newImageId, ...processed };
  }, [mutateModule]);

  const clearResourceLocalImage = useCallback((moduleId, resourceId) => {
    mutateModule(moduleId, m => ({
      ...m,
      resources: (m.resources || []).map(r => {
        if (r.id !== resourceId) return r;
        if (r.localImageId) {
          deleteLocalImage(r.localImageId).catch(() => {});
        }
        return { ...r, localImageId: null, updatedAt: Date.now() };
      }),
    }));
  }, [mutateModule]);

  // ── Export & Import full module (including local IndexedDB images) ────────
  const exportModule = useCallback(async (moduleId) => {
    const mod = modules.find(m => m.id === moduleId);
    if (!mod) throw new Error('Módulo no encontrado.');

    const imageIds = (mod.resources || []).map(r => r.localImageId).filter(Boolean);
    const images = await getLocalImagesMap(imageIds);

    const bundle = {
      format: 'dnd-module-v1',
      exportedAt: Date.now(),
      module: mod,
      images,
    };

    const slug = (mod.name || 'modulo')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'modulo';

    const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.dndmod.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    return { name: mod.name, imageCount: Object.keys(images).length };
  }, [modules]);

  const importModule = useCallback(async (file) => {
    const text = await file.text();
    let bundle;
    try {
      bundle = JSON.parse(text);
    } catch {
      throw new Error('El archivo no es un JSON válido.');
    }

    if (!bundle || bundle.format !== 'dnd-module-v1' || !bundle.module) {
      throw new Error('El archivo no corresponde a un módulo exportado de esta aplicación.');
    }

    const src = bundle.module;
    const srcImages = bundle.images || {};

    // Remap image IDs so importing never overwrites existing local images
    const imageIdMap = {};
    const remappedImages = {};
    Object.entries(srcImages).forEach(([oldId, payload]) => {
      const newId = `img_${generateId()}`;
      imageIdMap[oldId] = newId;
      remappedImages[newId] = { ...payload, id: newId };
    });

    await saveLocalImagesBatch(remappedImages);

    const newModuleId = generateId();
    const now = Date.now();

    const importedMod = {
      ...src,
      id: newModuleId,
      resources: (src.resources || []).map(r => {
        const normalized = normalizeResource(r);
        return {
          ...normalized,
          localImageId: normalized.localImageId
            ? (imageIdMap[normalized.localImageId] || null)
            : null,
        };
      }),
      createdAt: src.createdAt || now,
      updatedAt: now,
    };

    setModules(prev => [importedMod, ...prev]);

    return {
      moduleId: newModuleId,
      name: importedMod.name || 'Módulo importado',
      imageCount: Object.keys(remappedImages).length,
    };
  }, []);

  // ── Module Sessions ───────────────────────────────────────────────────────
  const addSession = useCallback((moduleId) => {
    let createdId = null;
    mutateModule(moduleId, m => {
      const nextNum = (m.sessions || []).reduce((max, s) => Math.max(max, s.sessionNumber || 0), 0) + 1;
      const session = createEmptySession(nextNum);
      createdId = session.id;
      return {
        ...m,
        sessions: [...(m.sessions || []), session],
      };
    });
    return createdId;
  }, [mutateModule]);

  const updateSession = useCallback((moduleId, sessionId, fields) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s =>
        s.id !== sessionId ? s : { ...s, ...fields, updatedAt: Date.now() }
      ),
    }));
  }, [mutateModule]);

  const removeSession = useCallback((moduleId, sessionId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).filter(s => s.id !== sessionId),
    }));
  }, [mutateModule]);

  const addScene = useCallback((moduleId, sessionId, titleOrOpts = '') => {
    const opts = typeof titleOrOpts === 'string' ? { title: titleOrOpts } : (titleOrOpts || {});
    const tpl = SCENE_TEMPLATES.find(t => t.id === opts.template) || SCENE_TEMPLATES[0];
    const scene = {
      id: generateId(),
      title: opts.title !== undefined ? opts.title : tpl.defaultTitle,
      template: tpl.id,
      durationMin: opts.durationMin ?? tpl.defaultDuration,
      readAloud: opts.readAloud !== undefined ? opts.readAloud : tpl.defaultReadAloud,
      checks: (opts.checks || tpl.defaultChecks || []).map(ch => ({
        id: generateId(),
        skill: ch.skill || 'Percepción',
        dc: ch.dc || '14',
        note: ch.note || '',
      })),
      mood: opts.mood || '',
      connectedSceneIds: opts.connectedSceneIds || [],
      notes: opts.notes || '',
      done: false,
      resourceIds: opts.resourceIds || [],
      creatureIds: opts.creatureIds || [],
    };
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s =>
        s.id !== sessionId ? s : { ...s, scenes: [...(s.scenes || []), scene], updatedAt: Date.now() }
      ),
    }));
    return scene.id;
  }, [mutateModule]);

  const carryOverPendingScenes = useCallback((moduleId, fromSessionId) => {
    let createdSessionId = null;
    mutateModule(moduleId, m => {
      const source = (m.sessions || []).find(s => s.id === fromSessionId);
      if (!source) return m;
      const pending = (source.scenes || []).filter(sc => !sc.done);
      if (pending.length === 0) return m;

      const nextNum = (m.sessions || []).reduce((max, s) => Math.max(max, s.sessionNumber || 0), 0) + 1;
      const newSess = createEmptySession(nextNum);
      createdSessionId = newSess.id;

      // Remap scene IDs so connectedSceneIds between pending scenes stay intact
      const idMap = new Map();
      pending.forEach(sc => idMap.set(sc.id, generateId()));

      const copiedResourceIds = new Set();
      const copiedCreatureIds = new Set();
      const copiedScenes = pending.map(sc => {
        (sc.resourceIds || []).forEach(rid => copiedResourceIds.add(rid));
        (sc.creatureIds || []).forEach(cid => copiedCreatureIds.add(cid));
        return {
          ...sc,
          id: idMap.get(sc.id),
          done: false,
          connectedSceneIds: (sc.connectedSceneIds || [])
            .map(cid => idMap.get(cid))
            .filter(Boolean),
        };
      });

      newSess.title = `Continuación de Sesión #${source.sessionNumber}`;
      newSess.scenes = copiedScenes;
      newSess.linkedResourceIds = [...copiedResourceIds];
      newSess.linkedCreatureIds = [...copiedCreatureIds];

      return {
        ...m,
        sessions: [...(m.sessions || []), newSess],
      };
    });
    return createdSessionId;
  }, [mutateModule]);

  const toggleSceneResource = useCallback((moduleId, sessionId, sceneId, resourceId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s => {
        if (s.id !== sessionId) return s;
        let added = false;
        const nextScenes = (s.scenes || []).map(sc => {
          if (sc.id !== sceneId) return sc;
          const current = sc.resourceIds || [];
          const exists = current.includes(resourceId);
          if (!exists) added = true;
          return {
            ...sc,
            resourceIds: exists
              ? current.filter(id => id !== resourceId)
              : [...current, resourceId],
            ...(exists && Array.isArray(sc.containers)
              ? {
                  containers: sc.containers.map(c => ({
                    ...c,
                    containerResourceId: c.containerResourceId === resourceId ? '' : c.containerResourceId,
                    itemIds: (c.itemIds || []).filter(id => id !== resourceId),
                  })),
                }
              : {}),
          };
        });
        const currentLinked = s.linkedResourceIds || [];
        const nextLinked =
          added && !currentLinked.includes(resourceId)
            ? [...currentLinked, resourceId]
            : currentLinked;
        return {
          ...s,
          scenes: nextScenes,
          linkedResourceIds: nextLinked,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, [mutateModule]);

  const toggleSceneCreature = useCallback((moduleId, sessionId, sceneId, creatureId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s => {
        if (s.id !== sessionId) return s;
        let added = false;
        const nextScenes = (s.scenes || []).map(sc => {
          if (sc.id !== sceneId) return sc;
          const current = sc.creatureIds || [];
          const exists = current.includes(creatureId);
          if (!exists) added = true;
          return {
            ...sc,
            creatureIds: exists
              ? current.filter(id => id !== creatureId)
              : [...current, creatureId],
          };
        });
        const currentLinked = s.linkedCreatureIds || [];
        const nextLinked =
          added && !currentLinked.includes(creatureId)
            ? [...currentLinked, creatureId]
            : currentLinked;
        return {
          ...s,
          scenes: nextScenes,
          linkedCreatureIds: nextLinked,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, [mutateModule]);

  const moveScene = useCallback((moduleId, sessionId, sceneId, direction) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s => {
        if (s.id !== sessionId) return s;
        const list = [...(s.scenes || [])];
        const idx = list.findIndex(sc => sc.id === sceneId);
        if (idx < 0) return s;
        const targetIdx = idx + direction;
        if (targetIdx < 0 || targetIdx >= list.length) return s;
        const [moved] = list.splice(idx, 1);
        list.splice(targetIdx, 0, moved);
        return { ...s, scenes: list, updatedAt: Date.now() };
      }),
    }));
  }, [mutateModule]);

  const updateScene = useCallback((moduleId, sessionId, sceneId, fields) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s =>
        s.id !== sessionId
          ? s
          : {
              ...s,
              scenes: (s.scenes || []).map(sc => (sc.id !== sceneId ? sc : { ...sc, ...fields })),
              updatedAt: Date.now(),
            }
      ),
    }));
  }, [mutateModule]);

  const removeScene = useCallback((moduleId, sessionId, sceneId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s =>
        s.id !== sessionId
          ? s
          : {
              ...s,
              scenes: (s.scenes || []).filter(sc => sc.id !== sceneId),
              updatedAt: Date.now(),
            }
      ),
    }));
  }, [mutateModule]);

  const toggleLinkedResource = useCallback((moduleId, sessionId, resourceId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s => {
        if (s.id !== sessionId) return s;
        const current = s.linkedResourceIds || [];
        const inScene = (s.scenes || []).some(sc => (sc.resourceIds || []).includes(resourceId));
        const exists = current.includes(resourceId) || inScene;
        return {
          ...s,
          linkedResourceIds: exists
            ? current.filter(id => id !== resourceId)
            : [...current, resourceId],
          scenes: exists
            ? (s.scenes || []).map(sc => ({
                ...sc,
                resourceIds: (sc.resourceIds || []).filter(id => id !== resourceId),
              }))
            : s.scenes,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, [mutateModule]);

  const toggleLinkedCreature = useCallback((moduleId, sessionId, creatureId) => {
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s => {
        if (s.id !== sessionId) return s;
        const current = s.linkedCreatureIds || [];
        const inScene = (s.scenes || []).some(sc => (sc.creatureIds || []).includes(creatureId));
        const exists = current.includes(creatureId) || inScene;
        return {
          ...s,
          linkedCreatureIds: exists
            ? current.filter(id => id !== creatureId)
            : [...current, creatureId],
          scenes: exists
            ? (s.scenes || []).map(sc => ({
                ...sc,
                creatureIds: (sc.creatureIds || []).filter(id => id !== creatureId),
              }))
            : s.scenes,
          updatedAt: Date.now(),
        };
      }),
    }));
  }, [mutateModule]);

  return {
    modules,
    addModule,
    updateModule,
    removeModule,
    addPlayerFromCombat,
    syncCombatPlayers,
    addManualPlayer,
    updateModulePlayer,
    removeModulePlayer,
    addResource,
    addResourceWithData,
    importNpcAsCharacter,
    updateResource,
    removeResource,
    setResourceLocalImage,
    clearResourceLocalImage,
    exportModule,
    importModule,
    addSession,
    updateSession,
    removeSession,
    addScene,
    updateScene,
    removeScene,
    carryOverPendingScenes,
    toggleSceneResource,
    toggleSceneCreature,
    moveScene,
    toggleLinkedResource,
    toggleLinkedCreature,
  };
}

import { useState, useEffect, useCallback } from 'react';
import { generateId } from '../utils/index.jsx';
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
  { id: 'map',         label: 'Mapa / Plano', icon: 'ph-map-trifold', badgeCls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'description', label: 'Descripción',  icon: 'ph-scroll',      badgeCls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
  { id: 'character',   label: 'Personaje',    icon: 'ph-user-circle', badgeCls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35' },
  { id: 'encounter',   label: 'Encuentro',    icon: 'ph-swords',      badgeCls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
];

export const DESCRIPTION_SUBTYPES = [
  { id: 'place',    label: 'Lugar' },
  { id: 'item',     label: 'Objeto / Ítem' },
  { id: 'trap',     label: 'Trampa / Acertijo' },
  { id: 'document', label: 'Documento / Pista' },
  { id: 'other',    label: 'Otro' },
];

export const CHARACTER_ATTITUDES = [
  { id: 'hostile',     label: 'Hostil',       cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  { id: 'unfriendly',  label: 'Desfavorable', cls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35' },
  { id: 'neutral',     label: 'Neutral',      cls: 'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/35' },
  { id: 'friendly',    label: 'Favorable',    cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'ally',        label: 'Aliado',       cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
];

export const ENCOUNTER_DIFFICULTIES = [
  { id: 'easy',   label: 'Fácil',   cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'medium', label: 'Medio',   cls: 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35' },
  { id: 'hard',   label: 'Difícil', cls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35' },
  { id: 'deadly', label: 'Mortal',  cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  { id: 'social', label: 'Social',  cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
];

export const SESSION_STATUSES = [
  { id: 'planned',     label: 'Planificada', cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
  { id: 'in_progress', label: 'En curso',    cls: 'bg-[#8b6914]/20 text-[#6b4c2a] border-[#8b6914]/45' },
  { id: 'completed',   label: 'Jugada',      cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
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
  return {
    id: generateId(),
    type,
    subtype: 'place',       // For 'description'
    title: '',
    content: '',
    imageUrl: '',
    localImageId: null,
    role: '',               // For 'character' (occupation / faction)
    attitude: 'neutral',    // For 'character'
    dialogue: '',           // For 'character' (key quotes / dialogue)
    difficulty: 'medium',   // For 'encounter'
    enemies: [],            // For 'encounter': [{ id, name, count, hp, ac }]
    dmNotes: '',
    tags: '',
    sharedWith: [],         // Ready for Phase 2 (Firebase real-time player sharing)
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

  // Clean up previous active module's local images if replacing
  const existing = readStoredModules();
  existing.forEach(m => {
    (m.resources || []).forEach(r => {
      if (r.localImageId) deleteLocalImage(r.localImageId).catch(() => {});
    });
  });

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
    id: src.id || generateId(),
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

  localStorage.setItem(STORAGE_KEY, JSON.stringify([importedMod]));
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

  // Refresh state if a module was imported from Combate's Importar/Exportar modal
  useEffect(() => {
    const onUpdated = () => {
      const loaded = readStoredModules();
      setModules(loaded.length > 0 ? loaded : [createEmptyModule('Mi Módulo')]);
    };
    window.addEventListener(MODULES_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(MODULES_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(modules));
    } catch (err) {
      console.error('Error saving modules to localStorage:', err);
    }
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
      const alreadyLinked = (m.players || []).some(
        p => p.combatCreatureId && p.combatCreatureId === creature.id
      );
      if (alreadyLinked) return m;
      const newPlayer = {
        id: generateId(),
        name: creature.name || 'Personaje',
        playerName: '',
        characterClass: creature.characterClass || '',
        level: (creature.characterLevel ?? creature.level) ? String(creature.characterLevel ?? creature.level) : '',
        combatCreatureId: creature.id,
        source: 'combat',
      };
      return { ...m, players: [...(m.players || []), newPlayer] };
    });
  }, [mutateModule]);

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
    mutateModule(moduleId, m => ({
      ...m,
      players: (m.players || []).filter(p => p.id !== playerId),
      resources: (m.resources || []).map(r => ({
        ...r,
        sharedWith: (r.sharedWith || []).filter(id => id !== playerId),
      })),
    }));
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
    mutateModule(moduleId, m => {
      const target = (m.resources || []).find(r => r.id === resourceId);
      if (target?.localImageId) {
        deleteLocalImage(target.localImageId).catch(() => {});
      }
      return {
        ...m,
        resources: (m.resources || []).filter(r => r.id !== resourceId),
        sessions: (m.sessions || []).map(s => ({
          ...s,
          linkedResourceIds: (s.linkedResourceIds || []).filter(id => id !== resourceId),
        })),
      };
    });
  }, [mutateModule]);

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

  const addScene = useCallback((moduleId, sessionId, title = '') => {
    const scene = { id: generateId(), title, notes: '', done: false };
    mutateModule(moduleId, m => ({
      ...m,
      sessions: (m.sessions || []).map(s =>
        s.id !== sessionId ? s : { ...s, scenes: [...(s.scenes || []), scene], updatedAt: Date.now() }
      ),
    }));
    return scene.id;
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
        const exists = current.includes(resourceId);
        return {
          ...s,
          linkedResourceIds: exists
            ? current.filter(id => id !== resourceId)
            : [...current, resourceId],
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
    addManualPlayer,
    updateModulePlayer,
    removeModulePlayer,
    addResource,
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
    toggleLinkedResource,
  };
}

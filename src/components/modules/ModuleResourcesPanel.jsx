import { useState, useEffect, useMemo, useRef } from 'react';
import { generateId, getTypeIcon } from '../../utils/index.jsx';
import TokenAvatar from '../TokenAvatar.jsx';
import {
  getLocalImage,
  getLocalImagesMap,
  compressImageFile,
  storeOriginalImageFile,
  saveLocalImage,
  deleteLocalImage,
  formatBytes,
} from '../../utils/moduleImageStore.js';
import {
  loadGeneralCollection,
  addToGeneralCollection,
  updateInGeneralCollection,
  removeFromGeneralCollection,
  buildCreatureFromMonster,
} from '../../utils/generalResourcesStore.js';
import { GRID_TYPES, hasCustomMapConfig, formatScaleLabel } from '../../utils/mapGrid.js';
import GeneralResourcesColumn from './GeneralResourcesColumn.jsx';
import ItemWeaponStatsEditor from './ItemWeaponStatsEditor.jsx';
import ItemContainerFieldsEditor from './ItemContainerFieldsEditor.jsx';
import ResourceShareBar from './ResourceShareBar.jsx';
import MapCanvasView from './MapCanvasView.jsx';
import MapEditorModal from './MapEditorModal.jsx';
import {
  RESOURCE_TYPES,
  MODULE_RESOURCE_TYPES,
  ITEM_SUBTYPES,
  HAZARD_SUBTYPES,
  DESCRIPTION_SUBTYPES,
  ENCOUNTER_DIFFICULTIES,
  ENCOUNTER_DIFFICULTY_MAP,
} from '../../hooks/useModules.js';

const MODULE_TYPES = MODULE_RESOURCE_TYPES;
const TYPE_META = Object.fromEntries(RESOURCE_TYPES.map(t => [t.id, t]));
const SUBTYPE_META = Object.fromEntries(DESCRIPTION_SUBTYPES.map(s => [s.id, s]));
const ITEM_SUBTYPE_META = Object.fromEntries(ITEM_SUBTYPES.map(s => [s.id, s]));
const HAZARD_SUBTYPE_META = Object.fromEntries(HAZARD_SUBTYPES.map(s => [s.id, s]));
const DIFFICULTY_META = ENCOUNTER_DIFFICULTY_MAP;

const TYPE_ACCENT = {
  map:         '#1a5c2a',
  item:        '#8b6914',
  hazard:      '#9b1c1c',
  description: '#1a3a6b',
  encounter:   '#7a3c10',
  monster:     '#7a1c1c',
};

const ACCORDION_TYPES = [
  ...MODULE_RESOURCE_TYPES.map(t => ({
    ...t,
    groupLabel:
      t.id === 'map'
        ? 'Mapas / Escenarios'
        : t.id === 'item'
        ? 'Objetos / Tesoros'
        : t.id === 'hazard'
        ? 'Peligros / Trampas'
        : t.id === 'description'
        ? 'Lore / Pistas'
        : 'Encuentros',
    sessionLabel: t.id === 'map' ? 'Escenas (Mapas)' : t.label,
  })),
  ...RESOURCE_TYPES.filter(t => t.id === 'monster').map(t => ({
    ...t,
    groupLabel: 'Monstruos (Legado)',
    sessionLabel: 'Monstruos (Legado)',
  })),
];

const ENTITY_ACCORDION_TYPES = [
  { id: 'entity:enemy',   creatureType: 'enemy',   groupLabel: 'Enemigos', roleLabel: 'Enemigo', icon: 'ph-skull',         accent: '#7a1c1c', badgeCls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  { id: 'entity:neutral', creatureType: 'neutral', groupLabel: 'PNJ',      roleLabel: 'PNJ',     icon: 'ph-person-simple', accent: '#1a5c2a', badgeCls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35' },
  { id: 'entity:boss',    creatureType: 'boss',    groupLabel: 'Jefes',    roleLabel: 'Jefe',    icon: 'ph-crown-simple',  accent: '#4a1c6b', badgeCls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35' },
];

const DEFAULT_OPEN_GROUPS = {
  ...Object.fromEntries(ACCORDION_TYPES.map(t => [t.id, true])),
  ...Object.fromEntries(ENTITY_ACCORDION_TYPES.map(t => [t.id, true])),
};

export default function ModuleResourcesPanel({
  module,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onAddResource,
  onAddResourceWithData = null,
  onAddSession = null,
  onUpdateResource,
  onRemoveResource,
  onSetLocalImage,
  onClearLocalImage,
  onToggleLinkedResource = null,
  onToggleLinkedCreature = null,
  selectedSessionId = null,
  onSelectSessionId = null,
  onOpenTacticalMap = null,
  allModules = [],
  onLaunchEncounterToCombat = null,
  entityRosterView = null,
  onOpenShop = null,
  onCreateCombatCreature = null,
  allCreatures = [],
  onOpenCreatureSheet = null,
  onRemoveCreature = null,
  onOpenAddEntity = null,
  onOpenCharCreator = null,
}) {
  // 'containers' (3-column board) | 'entities' (PJ, Enemigos, PNJ, Jefes roster)
  const [boardView, setBoardView] = useState('containers');
  const [moduleFilterType, setModuleFilterType] = useState('all');
  const [moduleSearch, setModuleSearch] = useState('');
  const [targetSessionIdLocal, setTargetSessionIdLocal] = useState(null);
  const targetSessionId = onSelectSessionId ? selectedSessionId : targetSessionIdLocal;
  const setTargetSessionId = onSelectSessionId || setTargetSessionIdLocal;
  const [openModGroups, setOpenModGroups] = useState(DEFAULT_OPEN_GROUPS);
  const [openSessGroups, setOpenSessGroups] = useState(DEFAULT_OPEN_GROUPS);

  // Personal reusable General Collection (Column 1 -> Colección)
  const [generalCollection, setGeneralCollection] = useState(() => loadGeneralCollection());
  const [toastMsg, setToastMsg] = useState('');

  // Resource editor modal state ('module' | 'general')
  const [editingId, setEditingId] = useState(null);
  const [editingScope, setEditingScope] = useState('module');
  const [openSharePanel, setOpenSharePanel] = useState(false);
  const [openSessionsPanel, setOpenSessionsPanel] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState(null);
  const [mapEditorOpen, setMapEditorOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [localImgData, setLocalImgData] = useState(null);
  const [localThumbs, setLocalThumbs] = useState({});
  const [uploadingImg, setUploadingImg] = useState(false);
  const [compressOnUpload, setCompressOnUpload] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [clearEnemiesOnLaunch, setClearEnemiesOnLaunch] = useState(false);
  const fileInputRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(prev => (prev === msg ? '' : prev));
    }, 2600);
  };

  const resources = module.resources || [];
  const sessions = module.sessions || [];
  const activeSession = sessions.find(s => s.id === targetSessionId) || sessions[sessions.length - 1] || null;
  const activeSessionLinkedSet = useMemo(() => {
    const set = new Set(activeSession?.linkedResourceIds || []);
    (activeSession?.scenes || []).forEach(sc => {
      (sc.resourceIds || []).forEach(rid => set.add(rid));
    });
    return set;
  }, [activeSession]);

  const activeSessionLinkedCreatureSet = useMemo(() => {
    const set = new Set(activeSession?.linkedCreatureIds || []);
    (activeSession?.scenes || []).forEach(sc => {
      (sc.creatureIds || []).forEach(cid => set.add(cid));
    });
    return set;
  }, [activeSession]);

  const moduleResources = useMemo(
    () => resources.filter(r => r.type !== 'character'),
    [resources]
  );

  const moduleSourceIds = useMemo(() => {
    const set = new Set();
    moduleResources.forEach(r => {
      if (r.sourceCompendiumId) set.add(r.sourceCompendiumId);
    });
    return set;
  }, [moduleResources]);

  const resourceSessionsMap = useMemo(() => {
    const map = new Map();
    sessions.forEach(s => {
      (s.linkedResourceIds || []).forEach(rid => {
        if (!map.has(rid)) map.set(rid, []);
        map.get(rid).push(s);
      });
    });
    return map;
  }, [sessions]);

  const moduleEntities = useMemo(
    () => (allCreatures || []).filter(c => c && c.type !== 'player'),
    [allCreatures]
  );

  const filteredModuleEntities = useMemo(() => {
    if (moduleFilterType !== 'all' && !moduleFilterType.startsWith('entity:')) return [];
    const q = moduleSearch.trim().toLowerCase();
    return moduleEntities.filter(c => {
      if (moduleFilterType.startsWith('entity:') && `entity:${c.type}` !== moduleFilterType) return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.monsterType || '').toLowerCase().includes(q) ||
        String(c.cr || '').toLowerCase().includes(q) ||
        (c.race || '').toLowerCase().includes(q) ||
        (c.characterClass || '').toLowerCase().includes(q) ||
        (c.actionDescription || '').toLowerCase().includes(q)
      );
    });
  }, [moduleEntities, moduleFilterType, moduleSearch]);

  const filteredModuleResources = useMemo(() => {
    if (moduleFilterType.startsWith('entity:')) return [];
    const q = moduleSearch.trim().toLowerCase();
    return moduleResources.filter(r => {
      if (moduleFilterType !== 'all' && r.type !== moduleFilterType) return false;
      if (!q) return true;
      return (
        (r.title || '').toLowerCase().includes(q) ||
        (r.content || '').toLowerCase().includes(q) ||
        (r.tags || '').toLowerCase().includes(q) ||
        (r.itemCategory || '').toLowerCase().includes(q)
      );
    });
  }, [moduleResources, moduleFilterType, moduleSearch]);

  const sessionResources = useMemo(() => {
    if (!activeSession) return [];
    return moduleResources.filter(r => activeSessionLinkedSet.has(r.id));
  }, [activeSession, moduleResources, activeSessionLinkedSet]);

  const sessionCreatures = useMemo(() => {
    if (!activeSession) return [];
    return moduleEntities.filter(c => activeSessionLinkedCreatureSet.has(c.id));
  }, [activeSession, moduleEntities, activeSessionLinkedCreatureSet]);

  const availableMaps = useMemo(() => {
    const srcModules = (allModules && allModules.length > 0) ? allModules : [module].filter(Boolean);
    const list = [];
    for (const mod of srcModules) {
      for (const res of (mod?.resources || [])) {
        if (res?.type === 'map' && (res.localImageId || res.imageId || res.imageUrl)) {
          list.push({
            id: res.id,
            title: res.title || 'Mapa sin título',
            moduleName: mod.name || 'Módulo',
            sameModule: mod.id === module?.id,
            resource: { ...res, moduleId: mod.id, moduleName: mod.name || 'Módulo' },
          });
        }
      }
    }
    return list.sort((a, b) => (b.sameModule ? 1 : 0) - (a.sameModule ? 1 : 0));
  }, [allModules, module]);

  // Load thumbnail previews for local images (both module and custom general collection)
  const localImageIdsKey = useMemo(
    () => [
      ...moduleResources.map(r => r.localImageId),
      ...generalCollection.map(r => r.localImageId),
    ].filter(Boolean).sort().join(','),
    [moduleResources, generalCollection]
  );

  useEffect(() => {
    let cancelled = false;
    const ids = localImageIdsKey ? localImageIdsKey.split(',') : [];
    if (ids.length === 0) {
      setLocalThumbs({});
      return;
    }
    getLocalImagesMap(ids)
      .then(map => {
        if (cancelled) return;
        const next = {};
        for (const [id, entry] of Object.entries(map || {})) {
          if (entry?.dataUrl) next[id] = entry.dataUrl;
        }
        setLocalThumbs(next);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [localImageIdsKey]);

  const isEditingGeneral = editingScope === 'general';
  const selected = isEditingGeneral
    ? (generalCollection.find(r => r.id === editingId) || null)
    : (resources.find(r => r.id === editingId) || null);

  const openModuleEditor = (id) => {
    setEditingScope('module');
    setEditingId(id);
  };

  const openGeneralEditor = (id) => {
    setEditingScope('general');
    setEditingId(id);
  };

  const handleUpdateSelected = (fields) => {
    if (!selected) return;
    if (isEditingGeneral) {
      const next = updateInGeneralCollection(selected.id, fields);
      setGeneralCollection(next);
    } else {
      onUpdateResource(module.id, selected.id, fields);
    }
  };

  useEffect(() => {
    setOpenSharePanel(false);
    setOpenSessionsPanel(false);
    setImgError(false);
  }, [editingId]);

  useEffect(() => {
    let cancelled = false;
    setUploadError('');
    if (!selected?.localImageId) {
      setLocalImgData(null);
      return;
    }
    getLocalImage(selected.localImageId)
      .then(data => {
        if (!cancelled) setLocalImgData(data);
      })
      .catch(() => {
        if (!cancelled) setLocalImgData(null);
      });
    return () => { cancelled = true; };
  }, [selected?.id, selected?.localImageId]);

  const handleCreateModuleResource = (type) => {
    const newId = onAddResource(module.id, type);
    openModuleEditor(newId);
    if (moduleFilterType !== 'all' && moduleFilterType !== type) {
      setModuleFilterType('all');
    }
  };

  const handleInstantiateMonster = (monster, role = 'enemy') => {
    if (!monster || !onCreateCombatCreature) return;
    const payload = buildCreatureFromMonster(monster, role);
    if (!payload) return;
    onCreateCombatCreature(payload);
    const groupKey = role === 'boss' ? 'entity:boss' : 'entity:enemy';
    setOpenModGroups(prev => ({ ...prev, [groupKey]: true }));
    showToast(`"${payload.name}" creado como ${role === 'boss' ? 'Jefe' : 'Enemigo'} (${payload.maxHp} PV) en Recursos y Entidades.`);
  };

  const handleCreateGeneralResource = (type) => {
    const { entry, list } = addToGeneralCollection({ type });
    setGeneralCollection(list);
    openGeneralEditor(entry.id);
  };

  const handleAddFromGeneral = (resourceData) => {
    if (onAddResourceWithData) {
      onAddResourceWithData(module.id, resourceData);
      showToast(`"${resourceData.title || 'Recurso'}" añadido al Módulo.`);
    }
  };

  const handleSaveToGeneralCollection = (res) => {
    const { list } = addToGeneralCollection({
      type: res.type,
      subtype: res.subtype,
      title: res.title,
      content: res.content,
      imageUrl: res.imageUrl,
      localImageId: res.localImageId || null,
      mapConfig: res.mapConfig || null,
      cr: res.cr,
      ac: res.ac,
      hp: res.hp,
      monsterType: res.monsterType,
      itemCategory: res.itemCategory,
      price: res.price,
      rarity: res.rarity,
      weight: res.weight,
      isContainer: Boolean(res.isContainer),
      containerSlots: res.containerSlots ?? '',
      containerMaxWeight: res.containerMaxWeight ?? '',
      difficulty: res.difficulty,
      enemies: res.enemies,
      dmNotes: res.dmNotes,
      tags: res.tags,
    });
    setGeneralCollection(list);
    showToast(`"${res.title || 'Recurso'}" guardado en Recursos Generales.`);
  };

  const handleRemoveFromGeneralCollection = (id) => {
    const next = removeFromGeneralCollection(id);
    setGeneralCollection(next);
    if (isEditingGeneral && editingId === id) setEditingId(null);
  };

  const handleToggleInActiveSession = (resourceId) => {
    if (!onToggleLinkedResource) return;
    let sid = activeSession?.id;
    if (!sid && onAddSession) {
      sid = onAddSession(module.id);
      setTargetSessionId(sid);
    }
    if (!sid) return;
    onToggleLinkedResource(module.id, sid, resourceId);
  };

  const handleToggleCreatureInActiveSession = (creatureId) => {
    if (!onToggleLinkedCreature) return;
    let sid = activeSession?.id;
    if (!sid && onAddSession) {
      sid = onAddSession(module.id);
      setTargetSessionId(sid);
    }
    if (!sid) return;
    onToggleLinkedCreature(module.id, sid, creatureId);
  };

  const handleCreateSession = () => {
    if (!onAddSession) return;
    const newId = onAddSession(module.id);
    if (newId) setTargetSessionId(newId);
  };

  const handleLocalFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selected) return;
    setUploadingImg(true);
    setUploadError('');
    setImgError(false);
    try {
      let saved;
      if (isEditingGeneral) {
        const processed = compressOnUpload
          ? await compressImageFile(file)
          : await storeOriginalImageFile(file);
        const imgId = generateId();
        saved = await saveLocalImage(imgId, processed);
        if (selected.localImageId) {
          deleteLocalImage(selected.localImageId).catch(() => {});
        }
        handleUpdateSelected({ localImageId: imgId });
      } else if (onSetLocalImage) {
        saved = await onSetLocalImage(module.id, selected.id, file, { compress: compressOnUpload });
      }
      if (saved) {
        setLocalImgData(saved);
        if (saved?.id && saved?.dataUrl) {
          setLocalThumbs(prev => ({ ...prev, [saved.id]: saved.dataUrl }));
        }
      }
    } catch (err) {
      setUploadError(err?.message || 'No se pudo procesar la imagen.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleClearLocalImage = () => {
    if (!selected) return;
    if (isEditingGeneral) {
      if (selected.localImageId) deleteLocalImage(selected.localImageId).catch(() => {});
      handleUpdateSelected({ localImageId: null });
      setLocalImgData(null);
    } else if (onClearLocalImage) {
      onClearLocalImage(module.id, selected.id);
      setLocalImgData(null);
    }
  };

  const handleDelete = (id) => {
    if (isEditingGeneral && editingId === id) {
      handleRemoveFromGeneralCollection(id);
      return;
    }
    onRemoveResource(module.id, id);
    if (!isEditingGeneral && editingId === id) setEditingId(null);
  };

  const addEnemyRow = () => {
    if (!selected) return;
    const next = [
      ...(selected.enemies || []),
      { id: generateId(), name: '', count: 1, hp: '', ac: '' },
    ];
    handleUpdateSelected({ enemies: next });
  };

  const updateEnemyRow = (enemyId, fields) => {
    if (!selected) return;
    const next = (selected.enemies || []).map(e =>
      e.id !== enemyId ? e : { ...e, ...fields }
    );
    handleUpdateSelected({ enemies: next });
  };

  const removeEnemyRow = (enemyId) => {
    if (!selected) return;
    const next = (selected.enemies || []).filter(e => e.id !== enemyId);
    handleUpdateSelected({ enemies: next });
  };

  const activeImageSrc = localImgData?.dataUrl || selected?.imageUrl || '';

  return (
    <div className="flex flex-col gap-3">
      {/* Slim top view switch: 3-Column Containers vs Entities Roster */}
      <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl px-3 py-2 shadow-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBoardView('containers')}
            className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 border ${
              boardView === 'containers'
                ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914] shadow-sm'
                : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-columns text-sm"></i>
            <span>Contenedores (Generales → Módulo → Sesión)</span>
          </button>

          <button
            type="button"
            onClick={() => setBoardView('entities')}
            className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 border ${
              boardView === 'entities'
                ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914] shadow-sm'
                : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-users-three text-sm"></i>
            <span>Entidades (PJ / Enemigos / PNJ / Jefes)</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {toastMsg && (
            <span className="text-[11px] font-bold text-[#1a5c2a] bg-[#1a5c2a]/15 border border-[#1a5c2a]/35 px-2.5 py-1 rounded-lg flex items-center gap-1">
              <i className="ph-bold ph-check-circle text-xs"></i>
              {toastMsg}
            </span>
          )}

          {boardView === 'entities' && (
            <>
              {onOpenAddEntity && (
                <button
                  type="button"
                  onClick={onOpenAddEntity}
                  className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] shadow-sm transition-colors"
                >
                  <i className="ph-bold ph-plus-circle text-xs"></i>
                  <span>Nueva Entidad</span>
                </button>
              )}
              {onOpenCharCreator && (
                <button
                  type="button"
                  onClick={onOpenCharCreator}
                  className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] shadow-sm transition-colors"
                >
                  <i className="ph-bold ph-sparkle text-xs text-[#f2c96d]"></i>
                  <span>Crear PJ (Asistente)</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {boardView === 'entities' ? (
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#f0e6cc]/70 p-3 shadow-sm">
          {entityRosterView}
        </div>
      ) : (
        /* 3-COLUMN CONTAINER BOARD */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* COLUMN 1 (LEFT): GENERAL RESOURCES (COMPENDIUM) */}
          <div className="lg:col-span-4 min-w-0">
            <GeneralResourcesColumn
              moduleSourceIds={moduleSourceIds}
              customCollection={generalCollection}
              localThumbs={localThumbs}
              onAddToModule={handleAddFromGeneral}
              onInstantiateMonster={onCreateCombatCreature ? handleInstantiateMonster : null}
              onCreateGeneralResource={handleCreateGeneralResource}
              onEditGeneralResource={openGeneralEditor}
              onRemoveFromCollection={handleRemoveFromGeneralCollection}
              onOpenShop={onOpenShop}
            />
          </div>

          {/* COLUMN 2 (CENTER): MODULE RESOURCES */}
          <div className="lg:col-span-4 min-w-0 bg-[#f0e6cc] border border-[#8b6914]/35 rounded-xl shadow-sm flex flex-col h-[70vh] overflow-hidden">
            <div className="p-3 border-b border-[#8b6914]/25 flex flex-col gap-2 bg-[#e8d4a8]/45">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-[#8b6914] text-[#faf4e8] text-[10px] font-bold inline-flex items-center justify-center flex-shrink-0">
                    2
                  </span>
                  <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                    Recursos del Módulo
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {(filteredModuleResources.length > 0 || filteredModuleEntities.length > 0) && moduleFilterType === 'all' && !moduleSearch.trim() && (() => {
                    const visibleIds = [
                      ...ENTITY_ACCORDION_TYPES
                        .filter(et => filteredModuleEntities.some(c => c.type === et.creatureType))
                        .map(et => et.id),
                      ...ACCORDION_TYPES
                        .filter(rt => filteredModuleResources.some(r => r.type === rt.id))
                        .map(rt => rt.id),
                    ];
                    const anyOpen = visibleIds.some(id => openModGroups[id] !== false);
                    return visibleIds.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const nextState = {};
                          visibleIds.forEach(id => { nextState[id] = !anyOpen; });
                          setOpenModGroups(prev => ({ ...prev, ...nextState }));
                        }}
                        className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/30 transition-colors"
                        title={anyOpen ? 'Contraer todos los grupos' : 'Expandir todos los grupos'}
                      >
                        {anyOpen ? 'Contraer' : 'Expandir'}
                      </button>
                    ) : null;
                  })()}
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
                    {moduleResources.length + moduleEntities.length}
                  </span>
                </div>
              </div>

              {/* Quick create buttons for Module container */}
              <div className="flex flex-wrap gap-1">
                {MODULE_TYPES.map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleCreateModuleResource(t.id)}
                    className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2 py-1 rounded-lg transition-colors flex items-center gap-1"
                    title={`Crear nuevo ${t.label} en este módulo`}
                  >
                    <i className={`ph-bold ${t.icon} text-[10px]`}></i>
                    <span>
                      + {t.id === 'map' ? 'Mapa' : t.id === 'item' ? 'Objeto' : t.id === 'hazard' ? 'Peligro' : t.id === 'description' ? 'Lore/Pista' : t.label}
                    </span>
                  </button>
                ))}
                {onOpenAddEntity && (
                  <button
                    type="button"
                    onClick={onOpenAddEntity}
                    className="text-[10px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-2 py-1 rounded-lg transition-colors flex items-center gap-1"
                    title="Crear nuevo Enemigo, PNJ o Jefe"
                  >
                    <i className="ph-bold ph-user-plus text-[10px]"></i>
                    <span>+ Entidad</span>
                  </button>
                )}
              </div>

              {/* Filter pills + Search */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setModuleFilterType('all')}
                  className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md border transition-colors ${
                    moduleFilterType === 'all'
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                  }`}
                >
                  Todos ({moduleResources.length + moduleEntities.length})
                </button>
                {MODULE_TYPES.map(t => {
                  const cnt = moduleResources.filter(r => r.type === t.id).length;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setModuleFilterType(t.id)}
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md border transition-colors ${
                        moduleFilterType === t.id
                          ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                          : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      {t.id === 'map' ? 'Mapas' : t.id === 'item' ? 'Objetos' : t.label} ({cnt})
                    </button>
                  );
                })}
                {ENTITY_ACCORDION_TYPES.map(et => {
                  const cnt = moduleEntities.filter(c => c.type === et.creatureType).length;
                  return (
                    <button
                      key={et.id}
                      type="button"
                      onClick={() => setModuleFilterType(et.id)}
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md border transition-colors ${
                        moduleFilterType === et.id
                          ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                          : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      {et.groupLabel} ({cnt})
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={e => setModuleSearch(e.target.value)}
                  placeholder="Filtrar recursos del módulo..."
                  className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-7 pr-7 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
                />
                {moduleSearch && (
                  <button
                    type="button"
                    onClick={() => setModuleSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b6914] hover:text-[#2c1a0e]"
                  >
                    <i className="ph-bold ph-x text-xs"></i>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-2">
              {filteredModuleResources.length === 0 && filteredModuleEntities.length === 0 ? (
                <div className="p-6 text-center">
                  <i className="ph-bold ph-package text-2xl text-[#8b6914]/50 mb-1 block"></i>
                  <p className="text-xs text-[#6b4c2a]">
                    {moduleResources.length === 0 && moduleEntities.length === 0
                      ? 'Este módulo todavía no tiene recursos ni entidades.'
                      : 'Sin resultados para este filtro.'}
                  </p>
                  <p className="text-[10px] text-[#8b6914] mt-1">
                    Pasa monstruos o equipo desde Recursos Generales o crea mapas, descripciones y entidades arriba.
                  </p>
                </div>
              ) : (
                <>
                {ENTITY_ACCORDION_TYPES.map(et => {
                  const group = filteredModuleEntities.filter(c => c.type === et.creatureType);
                  if (group.length === 0) return null;
                  const forceOpen = Boolean(moduleSearch.trim()) || moduleFilterType !== 'all';
                  const isOpen = forceOpen || openModGroups[et.id] !== false;

                  return (
                    <div
                      key={et.id}
                      className="rounded-lg border border-[#8b6914]/30 border-l-[3px] bg-[#faf4e8]/55 overflow-hidden flex-shrink-0"
                      style={{ borderLeftColor: et.accent }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenModGroups(prev => ({ ...prev, [et.id]: prev[et.id] === false }))}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 bg-[#e8d4a8]/45 hover:bg-[#e8d4a8]/70 transition-colors text-left"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <i className={`ph-bold ${isOpen ? 'ph-caret-down' : 'ph-caret-right'} text-[11px] text-[#6b4c2a] flex-shrink-0`}></i>
                          <i className={`ph-bold ${et.icon} text-xs flex-shrink-0`} style={{ color: et.accent }}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {et.groupLabel}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a] flex-shrink-0">
                            {group.length}
                          </span>
                        </span>

                        {onOpenAddEntity && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={e => {
                              e.stopPropagation();
                              setOpenModGroups(prev => ({ ...prev, [et.id]: true }));
                              onOpenAddEntity();
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenModGroups(prev => ({ ...prev, [et.id]: true }));
                                onOpenAddEntity();
                              }
                            }}
                            title={`Crear nueva entidad (${et.roleLabel})`}
                            className="w-5 h-5 rounded inline-flex items-center justify-center bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] flex-shrink-0 transition-colors"
                          >
                            <i className="ph-bold ph-plus text-[10px]"></i>
                          </span>
                        )}
                      </button>

                      {isOpen && (
                        <div className="p-1.5 flex flex-col gap-1.5 border-t border-[#8b6914]/20">
                          {group.map(c => {
                            const subline = [c.monsterType, c.race, c.characterClass].filter(Boolean).join(' · ');
                            const inActiveSession = activeSessionLinkedCreatureSet.has(c.id);
                            return (
                              <div
                                key={c.id}
                                className="bg-[#faf4e8] border border-[#8b6914]/25 hover:border-[#8b6914]/55 rounded-lg p-2 transition-colors flex items-center justify-between gap-2"
                              >
                                <div
                                  className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                  onClick={() => (onOpenCreatureSheet ? onOpenCreatureSheet(c.id) : setBoardView('entities'))}
                                >
                                  <div className="flex-shrink-0">
                                    {c.token ? (
                                      <TokenAvatar
                                        token={c.token}
                                        tokenFrame={c.tokenFrame || 'auto'}
                                        tokenMode={c.tokenMode || 'circle'}
                                        creatureType={c.type}
                                        name={c.name}
                                        size="sm"
                                      />
                                    ) : (
                                      <span className="inline-flex scale-90">
                                        {getTypeIcon(c.type, c.characterClass, c.monsterType)}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <span className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${et.badgeCls}`}>
                                        <i className={`ph-bold ${et.icon} text-[9px]`}></i>
                                        {et.roleLabel}
                                      </span>
                                      {c.cr && (
                                        <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c]/15 text-[#7a1c1c]">
                                          VD {c.cr}
                                        </span>
                                      )}
                                      <span className="text-[8.5px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                        CA {c.ac ?? 0}
                                      </span>
                                      <span className="text-[8.5px] font-semibold px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]">
                                        PV {c.currentHp ?? 0}/{c.maxHp ?? 0}
                                      </span>
                                    </div>
                                    <div className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1 truncate">
                                      {c.name || 'Sin nombre'}
                                    </div>
                                    {subline && (
                                      <div className="text-[10px] text-[#6b4c2a] truncate">
                                        {subline}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                                  {onToggleLinkedCreature && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleCreatureInActiveSession(c.id)}
                                      className={`text-[10px] font-bold px-2 py-1.5 rounded-lg transition-colors flex items-center gap-1 shadow-sm border ${
                                        inActiveSession
                                          ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a] hover:bg-[#134520]'
                                          : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                      }`}
                                      title={
                                        inActiveSession
                                          ? 'Quitar de la sesión activa (se mantiene en el Módulo)'
                                          : 'Pasar al contenedor de la sesión activa'
                                      }
                                    >
                                      <span>{inActiveSession ? 'En sesión' : 'Sesión'}</span>
                                      <i className={`ph-bold ${inActiveSession ? 'ph-check' : 'ph-arrow-right'} text-[10px]`}></i>
                                    </button>
                                  )}
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => (onOpenCreatureSheet ? onOpenCreatureSheet(c.id) : setBoardView('entities'))}
                                      className="text-[10px] text-[#6b4c2a] hover:text-[#1a3a6b] p-1"
                                      title="Abrir ficha de entidad"
                                    >
                                      <i className="ph-bold ph-pencil-simple text-xs"></i>
                                    </button>
                                    {onRemoveCreature && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (window.confirm(`¿Eliminar "${c.name || 'esta entidad'}"?`)) {
                                            onRemoveCreature(c.id);
                                          }
                                        }}
                                        className="text-[10px] text-[#a08060] hover:text-[#7a1c1c] p-1"
                                        title="Eliminar entidad"
                                      >
                                        <i className="ph-bold ph-trash text-xs"></i>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {ACCORDION_TYPES.map(rt => {
                  const group = filteredModuleResources.filter(r => r.type === rt.id);
                  if (group.length === 0) return null;
                  const forceOpen = Boolean(moduleSearch.trim()) || moduleFilterType !== 'all';
                  const isOpen = forceOpen || openModGroups[rt.id] !== false;
                  const accent = TYPE_ACCENT[rt.id] || '#8b6914';

                  return (
                    <div
                      key={rt.id}
                      className="rounded-lg border border-[#8b6914]/30 border-l-[3px] bg-[#faf4e8]/55 overflow-hidden flex-shrink-0"
                      style={{ borderLeftColor: accent }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenModGroups(prev => ({ ...prev, [rt.id]: prev[rt.id] === false }))}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 bg-[#e8d4a8]/45 hover:bg-[#e8d4a8]/70 transition-colors text-left"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <i className={`ph-bold ${isOpen ? 'ph-caret-down' : 'ph-caret-right'} text-[11px] text-[#6b4c2a] flex-shrink-0`}></i>
                          <i className={`ph-bold ${rt.icon} text-xs flex-shrink-0`} style={{ color: accent }}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {rt.groupLabel}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a] flex-shrink-0">
                            {group.length}
                          </span>
                        </span>

                        {!rt.legacy && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={e => {
                              e.stopPropagation();
                              setOpenModGroups(prev => ({ ...prev, [rt.id]: true }));
                              handleCreateModuleResource(rt.id);
                            }}
                            onKeyDown={e => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                setOpenModGroups(prev => ({ ...prev, [rt.id]: true }));
                                handleCreateModuleResource(rt.id);
                              }
                            }}
                            title={`Crear nuevo ${rt.label}`}
                            className="w-5 h-5 rounded inline-flex items-center justify-center bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex-shrink-0 transition-colors"
                          >
                            <i className="ph-bold ph-plus text-[10px]"></i>
                          </span>
                        )}
                      </button>

                      {isOpen && (
                        <div className="p-1.5 flex flex-col gap-1.5 border-t border-[#8b6914]/20">
                          {group.map(r => {
                            const meta = TYPE_META[r.type] || TYPE_META.description;
                            const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
                            const inActiveSession = activeSessionLinkedSet.has(r.id);
                            const liveSharedCount = sessionActive
                              ? (sessionSharedResources?.[r.id]?.targetCreatureIds?.length || 0)
                              : 0;

                            return (
                              <div
                                key={r.id}
                                className={`bg-[#faf4e8] border rounded-lg p-2 transition-colors flex flex-col gap-1.5 ${
                                  editingId === r.id
                                    ? 'border-[#8b6914] shadow-sm'
                                    : 'border-[#8b6914]/25 hover:border-[#8b6914]/55'
                                }`}
                              >
                                {thumbSrc && r.type === 'map' && (
                                  <div
                                    onClick={() => openModuleEditor(r.id)}
                                    className="w-full h-20 rounded-md overflow-hidden border border-[#8b6914]/25 bg-black/20 cursor-pointer"
                                  >
                                    <img src={thumbSrc} alt={r.title || 'Mapa'} className="w-full h-full object-cover" loading="lazy" />
                                  </div>
                                )}

                                <div className="flex items-start justify-between gap-2">
                                  <div
                                    className="flex items-start gap-2 flex-1 min-w-0 cursor-pointer"
                                    onClick={() => openModuleEditor(r.id)}
                                  >
                                    {thumbSrc && r.type !== 'map' && (
                                      <img
                                        src={thumbSrc}
                                        alt={r.title || 'Recurso'}
                                        className="w-10 h-10 rounded-md object-cover flex-shrink-0 border border-[#8b6914]/25"
                                        loading="lazy"
                                      />
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-1 flex-wrap">
                                        <span className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${meta.badgeCls}`}>
                                          <i className={`ph-bold ${meta.icon} text-[9px]`}></i>
                                          {meta.id === 'map' ? 'Mapa' : meta.id === 'item' ? 'Objeto' : meta.label}
                                        </span>
                                        {r.type === 'monster' && r.cr && (
                                          <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c]/15 text-[#7a1c1c]">
                                            VD {r.cr}
                                          </span>
                                        )}
                                        {r.type === 'item' && (r.price || r.rarity) && (
                                          <span className="text-[8.5px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                            {r.price || r.rarity}
                                          </span>
                                        )}
                                        {liveSharedCount > 0 && (
                                          <span className="inline-flex items-center gap-1 text-[8.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a]">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]"></span>
                                            {liveSharedCount}
                                          </span>
                                        )}
                                      </div>

                                      <div className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1 truncate">
                                        {r.title || 'Sin título'}
                                      </div>

                                      {r.type === 'monster' && (r.ac || r.hp) && (
                                        <div className="text-[10px] text-[#7a1c1c] font-semibold truncate">
                                          {[r.ac ? `CA ${r.ac}` : '', r.hp ? `PV ${r.hp}` : '', r.monsterType || ''].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                      {r.type === 'encounter' && (r.enemies || []).length > 0 && (
                                        <div className="text-[10px] text-[#7a1c1c] truncate">
                                          {(r.enemies || []).map(e => `${e.count || 1}x ${e.name || 'Enemigo'}`).join(', ')}
                                        </div>
                                      )}
                                      {r.content && (
                                        <p className="text-[10px] text-[#6b4c2a] line-clamp-1 mt-0.5">
                                          {r.content}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  {/* Actions: Edit, Save to General, Move to Session */}
                                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleInActiveSession(r.id)}
                                      className={`text-[10px] font-bold px-2 py-1.5 rounded-lg transition-colors flex items-center gap-1 shadow-sm border ${
                                        inActiveSession
                                          ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a] hover:bg-[#134520]'
                                          : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                      }`}
                                      title={
                                        inActiveSession
                                          ? 'Quitar de la sesión activa (se mantiene en el Módulo)'
                                          : 'Pasar al contenedor de la sesión activa'
                                      }
                                    >
                                      <span>{inActiveSession ? 'En sesión' : 'Sesión'}</span>
                                      <i className={`ph-bold ${inActiveSession ? 'ph-check' : 'ph-arrow-right'} text-[10px]`}></i>
                                    </button>

                                    <div className="flex items-center gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() => openModuleEditor(r.id)}
                                        className="text-[10px] text-[#6b4c2a] hover:text-[#1a3a6b] p-1"
                                        title="Editar o compartir recurso"
                                      >
                                        <i className="ph-bold ph-pencil-simple text-xs"></i>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveToGeneralCollection(r)}
                                        className="text-[10px] text-[#6b4c2a] hover:text-[#8b6914] p-1"
                                        title="Guardar copia en Recursos Generales"
                                      >
                                        <i className="ph-bold ph-bookmark-simple text-xs"></i>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onRemoveResource(module.id, r.id)}
                                        className="text-[10px] text-[#a08060] hover:text-[#7a1c1c] p-1"
                                        title="Eliminar recurso del Módulo"
                                      >
                                        <i className="ph-bold ph-trash text-xs"></i>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                </>
              )}
            </div>
          </div>

          {/* COLUMN 3 (RIGHT): SESSION RESOURCES CONTAINER */}
          <div className="lg:col-span-4 min-w-0 bg-[#f0e6cc] border border-[#8b6914]/35 rounded-xl shadow-sm flex flex-col h-[70vh] overflow-hidden">
            <div className="p-3 border-b border-[#8b6914]/25 flex flex-col gap-2 bg-[#e8d4a8]/45">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-[#1a5c2a] text-[#faf4e8] text-[10px] font-bold inline-flex items-center justify-center flex-shrink-0">
                    3
                  </span>
                  <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                    Recursos de la Sesión
                  </h4>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  {activeSession && (sessionResources.length + sessionCreatures.length) > 0 && (() => {
                    const visibleIds = [
                      ...ENTITY_ACCORDION_TYPES
                        .filter(et => sessionCreatures.some(c => c.type === et.creatureType))
                        .map(et => et.id),
                      ...ACCORDION_TYPES
                        .filter(rt => sessionResources.some(r => r.type === rt.id))
                        .map(rt => rt.id),
                    ];
                    const anyOpen = visibleIds.some(id => openSessGroups[id] !== false);
                    return visibleIds.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const nextState = {};
                          visibleIds.forEach(id => { nextState[id] = !anyOpen; });
                          setOpenSessGroups(prev => ({ ...prev, ...nextState }));
                        }}
                        className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/30 transition-colors"
                        title={anyOpen ? 'Contraer todos los grupos' : 'Expandir todos los grupos'}
                      >
                        {anyOpen ? 'Contraer' : 'Expandir'}
                      </button>
                    ) : null;
                  })()}
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                    {sessionResources.length + sessionCreatures.length} listos
                  </span>
                </div>
              </div>

              {/* Session picker inside Column 3 */}
              <div className="flex items-center gap-1.5">
                {sessions.length > 0 ? (
                  <select
                    value={activeSession?.id || ''}
                    onChange={e => setTargetSessionId(e.target.value)}
                    className="flex-1 min-w-0 text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer"
                  >
                    {sessions.map(s => (
                      <option key={s.id} value={s.id}>
                        #{s.sessionNumber} · {s.title || `Sesión ${s.sessionNumber}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="flex-1 text-[11px] text-[#8b6914] italic">
                    Crea una sesión para llenar su contenedor
                  </span>
                )}

                {onAddSession && (
                  <button
                    type="button"
                    onClick={handleCreateSession}
                    className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2 py-1.5 rounded-lg transition-colors flex items-center gap-1 flex-shrink-0"
                    title="Crear nueva sesión"
                  >
                    <i className="ph-bold ph-plus text-[10px]"></i>
                    <span>Sesión</span>
                  </button>
                )}

                {activeSession && onOpenTacticalMap && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstMap = sessionResources.find(r => r.type === 'map') || null;
                      onOpenTacticalMap(firstMap, activeSession.id);
                    }}
                    className="text-[10px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-2 py-1.5 rounded-lg transition-colors flex items-center gap-1 flex-shrink-0"
                    title="Abrir esta sesión en el VTT"
                  >
                    <i className="ph-bold ph-map-trifold text-xs"></i>
                    <span>VTT</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-2.5">
              {!activeSession ? (
                <div className="p-6 text-center">
                  <i className="ph-bold ph-calendar-plus text-2xl text-[#8b6914]/50 mb-1 block"></i>
                  <p className="text-xs text-[#6b4c2a]">
                    Aún no hay una sesión creada.
                  </p>
                  <p className="text-[10px] text-[#8b6914] mt-1">
                    Pulsa "+ Sesión" arriba o pasa un recurso desde el Módulo para crear la primera.
                  </p>
                </div>
              ) : sessionResources.length === 0 && sessionCreatures.length === 0 ? (
                <div className="p-6 text-center">
                  <i className="ph-bold ph-shopping-bag-open text-2xl text-[#8b6914]/50 mb-1 block"></i>
                  <p className="text-xs text-[#6b4c2a]">
                    El contenedor de <strong>#{activeSession.sessionNumber} {activeSession.title || `Sesión ${activeSession.sessionNumber}`}</strong> está vacío.
                  </p>
                  <p className="text-[10px] text-[#8b6914] mt-1">
                    Pulsa "Sesión →" en cualquier recurso o entidad del Módulo para prepararlo para hoy.
                  </p>
                </div>
              ) : (
                <>
                {ENTITY_ACCORDION_TYPES.map(et => {
                  const group = sessionCreatures.filter(c => c.type === et.creatureType);
                  if (group.length === 0) return null;
                  const isOpen = openSessGroups[et.id] !== false;
                  return (
                    <div
                      key={et.id}
                      className="rounded-lg border border-[#8b6914]/30 border-l-[3px] bg-[#faf4e8]/55 overflow-hidden flex-shrink-0"
                      style={{ borderLeftColor: et.accent }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenSessGroups(prev => ({ ...prev, [et.id]: prev[et.id] === false }))}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 bg-[#e8d4a8]/45 hover:bg-[#e8d4a8]/70 transition-colors text-left"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <i className={`ph-bold ${isOpen ? 'ph-caret-down' : 'ph-caret-right'} text-[11px] text-[#6b4c2a] flex-shrink-0`}></i>
                          <i className={`ph-bold ${et.icon} text-xs flex-shrink-0`} style={{ color: et.accent }}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {et.groupLabel}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a] flex-shrink-0">
                            {group.length}
                          </span>
                        </span>
                      </button>

                      {isOpen && (
                        <div className="p-1.5 flex flex-col gap-1.5 border-t border-[#8b6914]/20">
                          {group.map(c => (
                            <div
                              key={c.id}
                              className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm"
                            >
                              <div
                                className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                onClick={() => (onOpenCreatureSheet ? onOpenCreatureSheet(c.id) : setBoardView('entities'))}
                              >
                                <div className="flex-shrink-0">
                                  {c.token ? (
                                    <TokenAvatar
                                      token={c.token}
                                      tokenFrame={c.tokenFrame || 'auto'}
                                      tokenMode={c.tokenMode || 'circle'}
                                      creatureType={c.type}
                                      name={c.name}
                                      size="sm"
                                    />
                                  ) : (
                                    <span className="inline-flex scale-90">
                                      {getTypeIcon(c.type, c.characterClass, c.monsterType)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                                    {c.name || 'Sin nombre'}
                                  </div>
                                  <div className="text-[10px] text-[#6b4c2a] truncate">
                                    {[c.cr ? `VD ${c.cr}` : '', `CA ${c.ac ?? 0}`, `PV ${c.currentHp ?? 0}/${c.maxHp ?? 0}`].filter(Boolean).join(' · ')}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => (onOpenCreatureSheet ? onOpenCreatureSheet(c.id) : setBoardView('entities'))}
                                  className="text-[#6b4c2a] hover:text-[#1a3a6b] p-1"
                                  title="Abrir ficha de entidad"
                                >
                                  <i className="ph-bold ph-pencil-simple text-xs"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onToggleLinkedCreature?.(module.id, activeSession.id, c.id)}
                                  className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                                  title="Quitar de esta sesión (sigue en el Módulo)"
                                >
                                  <i className="ph-bold ph-x text-xs"></i>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {ACCORDION_TYPES.map(rt => {
                  const group = sessionResources.filter(r => r.type === rt.id);
                  if (group.length === 0) return null;
                  const isOpen = openSessGroups[rt.id] !== false;
                  const accent = TYPE_ACCENT[rt.id] || '#8b6914';
                  return (
                    <div
                      key={rt.id}
                      className="rounded-lg border border-[#8b6914]/30 border-l-[3px] bg-[#faf4e8]/55 overflow-hidden flex-shrink-0"
                      style={{ borderLeftColor: accent }}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenSessGroups(prev => ({ ...prev, [rt.id]: prev[rt.id] === false }))}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 bg-[#e8d4a8]/45 hover:bg-[#e8d4a8]/70 transition-colors text-left"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <i className={`ph-bold ${isOpen ? 'ph-caret-down' : 'ph-caret-right'} text-[11px] text-[#6b4c2a] flex-shrink-0`}></i>
                          <i className={`ph-bold ${rt.icon} text-xs flex-shrink-0`} style={{ color: accent }}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {rt.sessionLabel}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a] flex-shrink-0">
                            {group.length}
                          </span>
                        </span>
                      </button>

                      {isOpen && (
                        <div className="p-1.5 flex flex-col gap-1.5 border-t border-[#8b6914]/20">
                          {group.map(r => {
                            const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
                            const liveCount = sessionActive
                              ? (sessionSharedResources?.[r.id]?.targetCreatureIds?.length || 0)
                              : 0;
                            return (
                              <div
                                key={r.id}
                                className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg p-2 flex items-center justify-between gap-2 shadow-sm"
                              >
                                <div
                                  className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                  onClick={() => openModuleEditor(r.id)}
                                >
                                  {thumbSrc && (
                                    <img
                                      src={thumbSrc}
                                      alt={r.title || 'Recurso'}
                                      className="w-10 h-10 rounded-md object-cover flex-shrink-0 border border-[#8b6914]/25"
                                    />
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                                        {r.title || 'Sin título'}
                                      </span>
                                      {liveCount > 0 && (
                                        <span
                                          className="w-2 h-2 rounded-full bg-[#22c55e] flex-shrink-0"
                                          title={`Visible en ${liveCount} ${liveCount === 1 ? 'celular' : 'celulares'}`}
                                        ></span>
                                      )}
                                    </div>
                                    {r.type === 'monster' && (r.cr || r.hp || r.ac) && (
                                      <div className="text-[10px] text-[#7a1c1c] truncate">
                                        {[r.cr ? `VD ${r.cr}` : '', r.ac ? `CA ${r.ac}` : '', r.hp ? `PV ${r.hp}` : ''].filter(Boolean).join(' · ')}
                                      </div>
                                    )}
                                    {r.type === 'item' && (r.price || r.itemCategory) && (
                                      <div className="text-[10px] text-[#8b6914] truncate">
                                        {[r.itemCategory, r.price].filter(Boolean).join(' · ')}
                                      </div>
                                    )}
                                    {r.type !== 'monster' && r.type !== 'item' && r.content && (
                                      <div className="text-[10px] text-[#6b4c2a] truncate">
                                        {r.content}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 flex-shrink-0">
                                  {r.type === 'map' && onOpenTacticalMap && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenTacticalMap({ ...r, moduleId: module?.id, moduleName: module?.name }, activeSession.id)}
                                      className="text-[10px] font-bold px-2 py-1 rounded-md bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8]"
                                      title="Abrir esta escena en el VTT"
                                    >
                                      VTT
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openModuleEditor(r.id)}
                                    className="text-[#6b4c2a] hover:text-[#1a3a6b] p-1"
                                    title="Ver, editar o enviar a celulares"
                                  >
                                    <i className="ph-bold ph-pencil-simple text-xs"></i>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onToggleLinkedResource?.(module.id, activeSession.id, r.id)}
                                    className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                                    title="Quitar de esta sesión (sigue guardado en el Módulo)"
                                  >
                                    <i className="ph-bold ph-x text-xs"></i>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RESOURCE EDITOR MODAL (Full-featured editor without cramping the 3 columns) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setEditingId(null)}
        >
          <div
            className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto custom-scrollbar p-4 md:p-5 shadow-2xl flex flex-col gap-3.5"
            onClick={e => e.stopPropagation()}
          >
            {/* Header row */}
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isEditingGeneral
                        ? 'bg-[#3d2512] text-[#f2c96d] border-[#d4a84b]/60'
                        : 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35'
                    }`}
                  >
                    {isEditingGeneral ? 'Recurso General (Global)' : 'Recurso del Módulo'}
                  </span>
                  <select
                    value={selected.type}
                    onChange={e => handleUpdateSelected({ type: e.target.value })}
                    className="text-[10px] font-bold bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
                  >
                    {MODULE_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>

                  {selected.type === 'item' && (
                    <select
                      value={selected.subtype || 'gear'}
                      onChange={e => handleUpdateSelected({ subtype: e.target.value })}
                      className="text-[10px] font-bold bg-white/80 border border-[#8b6914]/40 rounded px-2 py-1 text-[#6b4c2a] focus:outline-none cursor-pointer"
                    >
                      {ITEM_SUBTYPES.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  )}

                  {selected.type === 'hazard' && (
                    <select
                      value={selected.subtype || 'trap_mech'}
                      onChange={e => handleUpdateSelected({ subtype: e.target.value })}
                      className="text-[10px] font-bold bg-white/80 border border-[#9b1c1c]/40 rounded px-2 py-1 text-[#9b1c1c] focus:outline-none cursor-pointer"
                    >
                      {HAZARD_SUBTYPES.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  )}

                  {selected.type === 'description' && (
                    <select
                      value={selected.subtype || 'place'}
                      onChange={e => handleUpdateSelected({ subtype: e.target.value })}
                      className="text-[10px] font-bold bg-white/80 border border-[#1a3a6b]/35 rounded px-2 py-1 text-[#1a3a6b] focus:outline-none cursor-pointer"
                    >
                      {DESCRIPTION_SUBTYPES.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  )}

                  {selected.type === 'encounter' && (
                    <select
                      value={DIFFICULTY_META[selected.difficulty]?.id || 'moderate'}
                      onChange={e => handleUpdateSelected({ difficulty: e.target.value })}
                      className="text-[10px] font-bold bg-white/80 border border-[#7a1c1c]/35 rounded px-2 py-1 text-[#7a1c1c] focus:outline-none cursor-pointer"
                    >
                      {ENCOUNTER_DIFFICULTIES.map(d => (
                        <option key={d.id} value={d.id}>Dificultad 5.5: {d.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                <input
                  type="text"
                  value={selected.title}
                  onChange={e => handleUpdateSelected({ title: e.target.value })}
                  placeholder={
                    selected.type === 'map'
                      ? 'Nombre del mapa o escenario (ej. Cueva de Cragmaw)...'
                      : selected.type === 'hazard'
                      ? 'Nombre del peligro o trampa (ej. Foso con pinchos, Gas venenoso)...'
                      : selected.type === 'item'
                      ? 'Nombre del objeto, tesoro o pergamino...'
                      : selected.type === 'encounter'
                      ? 'Nombre del encuentro (ej. Emboscada Goblin)...'
                      : 'Título del lugar, pista o documento...'
                  }
                  className="font-cinzel font-bold text-lg bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] w-full pb-1"
                />
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleDelete(selected.id)}
                  className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1.5 rounded-lg hover:bg-[#7a1c1c]/10"
                  title="Eliminar recurso del módulo"
                >
                  <i className="ph-bold ph-trash text-base"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors p-1.5 rounded-lg hover:bg-[#8b6914]/15"
                  title="Cerrar editor"
                >
                  <i className="ph-bold ph-x text-lg"></i>
                </button>
              </div>
            </div>

            {/* Collapsible pills for Share to Phones & Assign to Sessions (Module resources only) */}
            {!isEditingGeneral && (() => {
              const liveCount = sessionActive
                ? (sessionSharedResources?.[selected.id]?.targetCreatureIds?.length || 0)
                : 0;
              const plannedShareCount = (selected.sharedWith || []).length;
              const assignedSessions = resourceSessionsMap.get(selected.id) || [];

              return (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenSharePanel(v => !v);
                        setOpenSessionsPanel(false);
                      }}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                        openSharePanel
                          ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                          : liveCount > 0
                          ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35'
                          : plannedShareCount > 0
                          ? 'bg-[#b45309]/15 text-[#92400e] border-[#b45309]/40'
                          : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className="ph-bold ph-device-mobile text-xs"></i>
                      <span>
                        {liveCount > 0
                          ? `En celular (${liveCount})`
                          : plannedShareCount > 0
                          ? `Celulares (${plannedShareCount})`
                          : 'Compartir a celulares'}
                      </span>
                      <i className={`ph-bold ${openSharePanel ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                    </button>

                    {onToggleLinkedResource && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenSessionsPanel(v => !v);
                          setOpenSharePanel(false);
                        }}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                          openSessionsPanel
                            ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                            : assignedSessions.length > 0
                            ? 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/40'
                            : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                        }`}
                      >
                        <i className="ph-bold ph-calendar-check text-xs"></i>
                        <span>
                          {assignedSessions.length > 0
                            ? `Sesiones (${assignedSessions.map(s => `#${s.sessionNumber}`).join(', ')})`
                            : 'Asignar a sesiones'}
                        </span>
                        <i className={`ph-bold ${openSessionsPanel ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                      </button>
                    )}
                  </div>

                  {openSharePanel && (
                    <ResourceShareBar
                      module={module}
                      resource={selected}
                      sessionActive={sessionActive}
                      sessionId={sessionId}
                      sessionPlayerUrls={sessionPlayerUrls}
                      sessionSharedResources={sessionSharedResources}
                      onUpdateResource={onUpdateResource}
                    />
                  )}

                  {openSessionsPanel && onToggleLinkedResource && (
                    <div className="bg-[#f0e6cc]/65 border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                          <i className="ph-bold ph-calendar-check text-[#8b6914] text-xs"></i>
                          Asignar a sesiones (precarga en el VTT)
                        </span>
                        <span className="text-[9.5px] text-[#8b6914]">
                          {assignedSessions.length} asignadas
                        </span>
                      </div>
                      {sessions.length === 0 ? (
                        <p className="text-[11px] text-[#8b6914] italic">
                          Crea una sesión primero para asignar este recurso.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {sessions.map(s => {
                            const isLinked = (s.linkedResourceIds || []).includes(selected.id);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => onToggleLinkedResource(module.id, s.id, selected.id)}
                                className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1.5 ${
                                  isLinked
                                    ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914] font-bold'
                                    : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                }`}
                              >
                                <i className={`ph-bold ${isLinked ? 'ph-check-square' : 'ph-square'} text-xs`}></i>
                                <span>#{s.sessionNumber} {s.title || `Sesión ${s.sessionNumber}`}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Hazard / Trap structured fields (D&D 5.5 DMG 2024) */}
            {selected.type === 'hazard' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#7a1c1c]/8 border border-[#9b1c1c]/30 rounded-xl p-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">CD Detección (Percepción / Inv.)</label>
                  <input
                    type="text"
                    value={selected.detectDc || ''}
                    onChange={e => handleUpdateSelected({ detectDc: e.target.value })}
                    placeholder="Ej. 14"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">CD Desarme / Salvación</label>
                  <input
                    type="text"
                    value={selected.disarmDc || ''}
                    onChange={e => handleUpdateSelected({ disarmDc: e.target.value })}
                    placeholder="Ej. DES 15 o Herr. ladrón 13"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">Daño / Efecto</label>
                  <input
                    type="text"
                    value={selected.damageOrEffect || ''}
                    onChange={e => handleUpdateSelected({ damageOrEffect: e.target.value })}
                    placeholder="Ej. 2d10 perforante + Derribado"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Monster quick stats (legacy resources) */}
            {selected.type === 'monster' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#f0e6cc]/70 border border-[#7a1c1c]/25 rounded-xl p-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">VD (CR)</label>
                  <input
                    type="text"
                    value={selected.cr || ''}
                    onChange={e => handleUpdateSelected({ cr: e.target.value })}
                    placeholder="Ej. 1/4, 2"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">CA</label>
                  <input
                    type="text"
                    value={selected.ac || ''}
                    onChange={e => handleUpdateSelected({ ac: e.target.value })}
                    placeholder="Ej. 15"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">PV</label>
                  <input
                    type="text"
                    value={selected.hp || ''}
                    onChange={e => handleUpdateSelected({ hp: e.target.value })}
                    placeholder="Ej. 27"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">Tipo</label>
                  <input
                    type="text"
                    value={selected.monsterType || ''}
                    onChange={e => handleUpdateSelected({ monsterType: e.target.value })}
                    placeholder="Ej. beast, undead"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Item / Equipment / Spell fields (customizable per module) */}
            {selected.type === 'item' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[#f0e6cc]/70 border border-[#8b6914]/30 rounded-xl p-3">
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Categoría</label>
                    <input
                      type="text"
                      value={selected.itemCategory || ''}
                      onChange={e => handleUpdateSelected({ itemCategory: e.target.value })}
                      placeholder="Ej. Arma, Poción, Conjuro..."
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Precio</label>
                    <input
                      type="text"
                      value={selected.price || ''}
                      onChange={e => handleUpdateSelected({ price: e.target.value })}
                      placeholder="Ej. 50 po"
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Rareza (opcional)</label>
                    <input
                      type="text"
                      value={selected.rarity || ''}
                      onChange={e => handleUpdateSelected({ rarity: e.target.value })}
                      placeholder="Ej. Poco común, Raro..."
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                    />
                  </div>
                </div>
                <ItemContainerFieldsEditor
                  resource={selected}
                  onChange={handleUpdateSelected}
                />
                <ItemWeaponStatsEditor
                  resource={selected}
                  onChange={handleUpdateSelected}
                />
              </div>
            )}

            {/* Encounter enemies & launch */}
            {selected.type === 'encounter' && (
              <>
                <div className="bg-[#f0e6cc]/70 border border-[#7a1c1c]/25 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[9px] uppercase font-bold text-[#7a1c1c] tracking-wider flex items-center gap-1">
                      <i className="ph-bold ph-skull"></i>
                      Enemigos / Criaturas del encuentro
                    </label>
                    <button
                      type="button"
                      onClick={addEnemyRow}
                      className="text-[10px] font-bold bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8] px-2 py-0.5 rounded flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[9px]"></i> Añadir enemigo
                    </button>
                  </div>

                  {(selected.enemies || []).length === 0 ? (
                    <p className="text-[11px] text-[#8b6914] italic">
                      Añade las criaturas que aparecerán en este encuentro (cantidad, nombre, PV y CA).
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {(selected.enemies || []).map(enemy => (
                        <div key={enemy.id} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-[#faf4e8] border border-[#8b6914]/25 rounded-lg p-1.5">
                          <input
                            type="number"
                            min="1"
                            max="99"
                            value={enemy.count ?? 1}
                            onChange={e => updateEnemyRow(enemy.id, { count: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                            className="w-12 text-center text-xs font-bold bg-white/80 border border-[#8b6914]/30 rounded py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <span className="text-[10px] text-[#8b6914] font-bold">x</span>
                          <input
                            type="text"
                            value={enemy.name || ''}
                            onChange={e => updateEnemyRow(enemy.id, { name: e.target.value })}
                            placeholder="Ej. Goblin arquero"
                            className="flex-1 min-w-[120px] text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={enemy.hp || ''}
                            onChange={e => updateEnemyRow(enemy.id, { hp: e.target.value })}
                            placeholder="PV"
                            className="w-14 text-center text-xs bg-white/80 border border-[#8b6914]/30 rounded px-1.5 py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={enemy.ac || ''}
                            onChange={e => updateEnemyRow(enemy.id, { ac: e.target.value })}
                            placeholder="CA"
                            className="w-14 text-center text-xs bg-white/80 border border-[#8b6914]/30 rounded px-1.5 py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeEnemyRow(enemy.id)}
                            className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                          >
                            <i className="ph-bold ph-x text-xs"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {!isEditingGeneral && (
                <div className="bg-[#e8f0f8]/75 border border-[#1a3a6b]/30 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[9.5px] uppercase font-bold text-[#1a3a6b] tracking-wider flex items-center gap-1.5">
                      <i className="ph-bold ph-map-trifold text-xs"></i>
                      Mapa táctico y lanzamiento a Combate
                    </label>
                    {selected.linkedMapId && onOpenTacticalMap && (() => {
                      const linked = availableMaps.find(m => m.id === selected.linkedMapId);
                      return linked ? (
                        <button
                          type="button"
                          onClick={() => onOpenTacticalMap(linked.resource)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                        >
                          <i className="ph-bold ph-arrow-square-out text-[10px]"></i>
                          Solo abrir mapa
                        </button>
                      ) : null;
                    })()}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <select
                      value={selected.linkedMapId || ''}
                      onChange={e => onUpdateResource(module.id, selected.id, { linkedMapId: e.target.value || '' })}
                      className="flex-1 bg-white/90 border border-[#1a3a6b]/35 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none"
                    >
                      <option value="">(Sin mapa táctico vinculado)</option>
                      {availableMaps.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.sameModule ? m.title : `${m.moduleName} · ${m.title}`}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5c3317] cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={clearEnemiesOnLaunch}
                        onChange={e => setClearEnemiesOnLaunch(e.target.checked)}
                        className="accent-[#7a1c1c]"
                      />
                      Reemplazar enemigos previos
                    </label>
                  </div>

                  {onLaunchEncounterToCombat && (
                    <div className="flex items-center gap-2 flex-wrap pt-0.5">
                      <button
                        type="button"
                        onClick={() => onLaunchEncounterToCombat(selected, { openMap: false, clearPrevEnemies: clearEnemiesOnLaunch })}
                        disabled={(selected.enemies || []).filter(e => (e?.name || '').trim()).length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8] text-xs font-bold transition-colors disabled:opacity-40 shadow-sm"
                      >
                        <i className="ph-bold ph-swords text-sm"></i>
                        <span>Enviar a Combate</span>
                      </button>
                      {selected.linkedMapId && (
                        <button
                          type="button"
                          onClick={() => onLaunchEncounterToCombat(selected, { openMap: true, clearPrevEnemies: clearEnemiesOnLaunch })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-white text-xs font-bold transition-colors shadow-sm"
                        >
                          <i className="ph-bold ph-map-trifold text-sm"></i>
                          <span>Lanzar Combate + Mapa</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                )}
              </>
            )}

            {/* Image upload / URL / Grid & Encuadre */}
            <div className="bg-[#f0e6cc]/55 border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  {selected.type === 'map'
                    ? 'Imagen del mapa / plano / dibujo'
                    : 'Imagen del recurso (opcional)'}
                </label>

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLocalFileChange}
                    className="hidden"
                  />
                  <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6b4c2a] bg-[#faf4e8] border border-[#8b6914]/30 px-2 py-1 rounded-lg cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={compressOnUpload}
                      onChange={e => setCompressOnUpload(e.target.checked)}
                      className="accent-[#1a3a6b] w-3 h-3 cursor-pointer"
                    />
                    <span>Comprimir al subir</span>
                  </label>
                  <button
                    type="button"
                    disabled={uploadingImg}
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] disabled:opacity-50 text-[#f2e0b6] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                  >
                    <i className={`ph-bold ${uploadingImg ? 'ph-spinner animate-spin' : 'ph-upload-simple'}`}></i>
                    <span>{uploadingImg ? 'Guardando...' : 'Subir desde PC'}</span>
                  </button>
                  {selected.localImageId && (
                    <button
                      type="button"
                      onClick={handleClearLocalImage}
                      className="text-[10px] font-bold bg-[#faf4e8] hover:bg-[#7a1c1c]/10 text-[#7a1c1c] border border-[#7a1c1c]/30 px-2 py-1 rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-trash text-[10px]"></i>
                      Quitar local
                    </button>
                  )}
                  {activeImageSrc && (
                    <button
                      type="button"
                      onClick={() => setMapEditorOpen(true)}
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors border ${
                        hasCustomMapConfig(selected.mapConfig)
                          ? 'bg-[#8b6914] hover:bg-[#6b4c2a] text-[#faf4e8] border-[#8b6914]'
                          : 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/45'
                      }`}
                    >
                      <i className="ph-bold ph-grid-four"></i>
                      <span>Grid y Encuadre</span>
                    </button>
                  )}
                </div>
              </div>

              {localImgData && (
                <div className="text-[10px] text-[#1a5c2a] flex flex-wrap items-center gap-1.5">
                  <i className="ph-bold ph-hard-drive"></i>
                  <span>
                    Guardada en tu PC ({formatBytes(localImgData.sizeBytes)}
                    {localImgData.width && localImgData.height ? `, ${localImgData.width}×${localImgData.height} px` : ''})
                  </span>
                </div>
              )}

              {uploadError && (
                <div className="text-[11px] text-[#7a1c1c] flex items-center gap-1">
                  <i className="ph-bold ph-warning-circle"></i>
                  <span>{uploadError}</span>
                </div>
              )}

              <input
                type="url"
                value={selected.imageUrl || ''}
                onChange={e => {
                  setImgError(false);
                  handleUpdateSelected({ imageUrl: e.target.value });
                }}
                placeholder="O pega un enlace URL de imagen (https://ejemplo.com/imagen.jpg)"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none"
              />

              {activeImageSrc && (
                <div className="mt-1 rounded-lg overflow-hidden border border-[#8b6914]/30 bg-[#2c1a0e]/5">
                  {imgError ? (
                    <div className="p-4 text-center text-xs text-[#7a1c1c]">
                      No se pudo cargar la vista previa de ese enlace.
                    </div>
                  ) : (
                    <>
                      <MapCanvasView
                        src={activeImageSrc}
                        mapConfig={selected.mapConfig || null}
                        alt={selected.title || 'Vista previa del recurso'}
                        title={selected.title || 'mapa'}
                        maxHeightClass="max-h-72"
                        onError={() => setImgError(true)}
                        onClick={() => setZoomImageUrl(activeImageSrc)}
                      />
                      {hasCustomMapConfig(selected.mapConfig) && (
                        <div className="px-2.5 py-1 bg-[#e8d4a8]/70 border-t border-[#8b6914]/25 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6b4c2a]">
                          <span className="flex items-center gap-1.5 font-semibold">
                            <i className="ph-bold ph-sliders text-[#8b6914]"></i>
                            {selected.mapConfig?.grid?.type && selected.mapConfig.grid.type !== 'none'
                              ? `${GRID_TYPES.find(g => g.id === selected.mapConfig.grid.type)?.label || 'Grid'} · ${selected.mapConfig.grid.columns} cols · ${formatScaleLabel(selected.mapConfig.grid)}`
                              : 'Encuadre personalizado activo'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMapEditorOpen(true)}
                            className="font-bold text-[#1a3a6b] hover:underline"
                          >
                            Editar
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Main content */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                {selected.type === 'description'
                  ? 'Descripción visible / Texto para los jugadores'
                  : selected.type === 'monster'
                  ? 'Ataques, rasgos y reglas adaptadas para este módulo'
                  : selected.type === 'item'
                  ? 'Propiedades, efectos y descripción del objeto'
                  : selected.type === 'encounter'
                  ? 'Terreno, tácticas y desarrollo del encuentro'
                  : 'Descripción o leyenda del mapa'}
              </label>
              <textarea
                value={selected.content || ''}
                onChange={e => handleUpdateSelected({ content: e.target.value })}
                placeholder="Escribe los detalles del recurso..."
                rows={selected.type === 'map' ? 3 : 5}
                className={`w-full rounded p-2.5 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar ${
                  selected.type === 'description'
                    ? 'bg-[#f5ead4] border-l-4 border border-[#8b6914]/40 border-l-[#8b6914] italic'
                    : 'bg-white/70 border border-[#8b6914]/30'
                }`}
              />
            </div>

            {/* Private DM notes */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-1 tracking-wider">
                <i className="ph-bold ph-lock-simple mr-1"></i>
                Notas privadas del DM (nunca se envían a celulares)
              </label>
              <textarea
                value={selected.dmNotes || ''}
                onChange={e => handleUpdateSelected({ dmNotes: e.target.value })}
                placeholder="CDs, secretos, botín o variantes exclusivas de este módulo..."
                rows={3}
                className="w-full bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
              />
            </div>

            {/* Tags */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Etiquetas (opcional)
              </label>
              <input
                type="text"
                value={selected.tags || ''}
                onChange={e => handleUpdateSelected({ tags: e.target.value })}
                placeholder="Ej. bosque, mazmorra, pista, jefe"
                className="w-full text-xs bg-white/70 border border-[#8b6914]/30 rounded px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative w-full max-w-6xl h-[88vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <MapCanvasView
              src={zoomImageUrl}
              mapConfig={selected?.mapConfig || null}
              alt={selected?.title || 'Vista ampliada'}
              title={selected?.title || 'mapa'}
              interactive={true}
              showDownload={true}
              onClose={() => setZoomImageUrl(null)}
            />
          </div>
        </div>
      )}

      {/* Map Studio Modal */}
      {mapEditorOpen && selected && activeImageSrc && (
        <MapEditorModal
          imageSrc={activeImageSrc}
          initialConfig={selected.mapConfig || null}
          title={selected.title || 'Mapa'}
          onSave={nextConfig => {
            handleUpdateSelected({ mapConfig: nextConfig });
            setMapEditorOpen(false);
          }}
          onClose={() => setMapEditorOpen(false)}
        />
      )}
    </div>
  );
}

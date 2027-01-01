import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { generateId } from '../../utils/index.jsx';
import { getLocalImage, getLocalImagesMap } from '../../utils/moduleImageStore.js';
import { loadMusicMoods } from '../../utils/spotifyService.js';
import TokenAvatar from '../TokenAvatar.jsx';
import { useFactions, FACTION_COLORS } from '../../utils/factions.js';
import { FACET_ICON_PRESETS } from '../CustomMechanicsPanel.jsx';

const TokenEditorModal = lazy(() => import('../TokenEditorModal.jsx'));
import ResourceShareBar from './ResourceShareBar.jsx';
const SessionResourceAddModal = lazy(() => import('./SessionResourceAddModal.jsx'));
import QuickGiveItemModal from './QuickGiveItemModal.jsx';
import ItemWeaponStatsEditor from './ItemWeaponStatsEditor.jsx';
import ItemContainerFieldsEditor from './ItemContainerFieldsEditor.jsx';
import CheckConsequencesEditor from './CheckConsequencesEditor.jsx';
import SessionFlowGraph from './SessionFlowGraph.jsx';
import SessionMapPlanner from './SessionMapPlanner.jsx';
import SessionResourcesDrawer from './SessionResourcesDrawer.jsx';
import TacticalPlanBanner from './TacticalPlanBanner.jsx';
const EncounterGeneratorModal = lazy(() => import('../EncounterGeneratorModal.jsx'));
import { interpolateScale, evaluateEncounterBudget2024 } from '../../data/tacticalEncountersData.js';
import {
  VTT_PROP_MAP,
  TACTICAL_TREAT_TO_PROP_KIND,
  TACTICAL_HAZARD_TO_PROP_KIND,
} from '../../utils/vttProps.js';
import {
  readAllStagingStores,
  computeScenePlacementStats,
  getZoneHazardId,
  cleanupStagingForContainer,
  loadBoardsStore,
  saveBoardsStore,
  loadMapPinsStore,
  saveMapPinsStore,
  loadCheckZonesStore,
  saveCheckZonesStore,
  loadVttPropsStore,
  saveVttPropsStore,
  notifyVttStoresUpdated,
  VTT_STORES_UPDATED_EVENT,
} from '../../utils/vttStagingStore.js';
import { DND_CHECK_GROUPS, ALL_DND_CHECK_VALUES } from '../../constants/dndChecks.js';
import { getCreatureForSaleItems } from '../../utils/merchantInventory.js';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';
import {
  RESOURCE_TYPES,
  MODULE_RESOURCE_TYPES,
  SESSION_STATUSES,
  SCENE_TEMPLATES,
  DESCRIPTION_SUBTYPES,
  HAZARD_SUBTYPES,
  ITEM_SUBTYPES,
  ENCOUNTER_DIFFICULTIES,
  ENCOUNTER_DIFFICULTY_MAP,
} from '../../hooks/useModules.js';

function formatDurationTotal(minutes) {
  const total = Math.max(0, Math.round(minutes || 0));
  if (total === 0) return '0 min';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

const MODULE_TYPES = MODULE_RESOURCE_TYPES;
const TYPE_META = Object.fromEntries(RESOURCE_TYPES.map(t => [t.id, t]));
const STATUS_META = Object.fromEntries(SESSION_STATUSES.map(s => [s.id, s]));
const SUBTYPE_META = Object.fromEntries(DESCRIPTION_SUBTYPES.map(s => [s.id, s]));
const HAZARD_SUBTYPE_META = Object.fromEntries(HAZARD_SUBTYPES.map(s => [s.id, s]));
const ITEM_SUBTYPE_META = Object.fromEntries(ITEM_SUBTYPES.map(s => [s.id, s]));
const DIFFICULTY_META = ENCOUNTER_DIFFICULTY_MAP;

const RESOURCE_ACCORDIONS = [
  { id: 'map',         label: 'Mapas y Escenarios', icon: 'ph-map-trifold',     accentBorder: 'border-l-[#22c55e]', iconCls: 'text-[#1a5c2a]' },
  { id: 'item',        label: 'Objetos y Tesoros',  icon: 'ph-backpack',        accentBorder: 'border-l-[#d4a84b]', iconCls: 'text-[#8b6914]' },
  { id: 'hazard',      label: 'Peligros y Trampas', icon: 'ph-warning-octagon', accentBorder: 'border-l-[#ef4444]', iconCls: 'text-[#9b1c1c]' },
  { id: 'description', label: 'Lore, Pistas y Docs',icon: 'ph-scroll',          accentBorder: 'border-l-[#3b82f6]', iconCls: 'text-[#1a3a6b]' },
  { id: 'encounter',   label: 'Encuentros',         icon: 'ph-swords',          accentBorder: 'border-l-[#f97316]', iconCls: 'text-[#9a3412]' },
];

const CREATURE_ACCORDIONS = [
  { id: 'player',  label: 'PJs',      subtitle: 'Personajes Jugadores', icon: 'ph-shield-star',   accentBorder: 'border-l-[#38bdf8]', iconCls: 'text-[#1a3a6b]' },
  { id: 'neutral', label: 'PNJ',      subtitle: 'Aliados / Neutrales',  icon: 'ph-person-simple', accentBorder: 'border-l-[#22c55e]', iconCls: 'text-[#1a5c2a]' },
  { id: 'enemy',   label: 'Enemigos', subtitle: 'Hostiles',             icon: 'ph-skull',         accentBorder: 'border-l-[#ef4444]', iconCls: 'text-[#7a1c1c]' },
  { id: 'boss',    label: 'Jefes',    subtitle: 'Bosses',               icon: 'ph-crown-simple',  accentBorder: 'border-l-[#a855f7]', iconCls: 'text-[#4a1c6b]' },
];

const CREATURE_ROLE_META = {
  neutral: { label: 'PNJ',     cls: 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35' },
  enemy:   { label: 'Enemigo', cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35' },
  boss:    { label: 'Jefe',    cls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35' },
  player:  { label: 'PJ',      cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35' },
};

export default function ModuleSessionsPanel({
  module,
  allCreatures = [],
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onUpdateResource,
  onAddResource = null,
  onAddResourceWithData = null,
  onRemoveResource = null,
  onSetLocalImage = null,
  onClearLocalImage = null,
  onAddSession,
  onUpdateSession,
  onRemoveSession,
  onAddScene,
  onUpdateScene,
  onRemoveScene,
  onCarryOverPendingScenes = null,
  onToggleSceneResource,
  onToggleSceneCreature,
  onMoveScene,
  onToggleLinkedResource,
  onToggleLinkedCreature = null,
  selectedSessionId = null,
  onSelectSessionId = null,
  onOpenCreatureSheet = null,
  combatPlayers = [],
  partyTreasury = null,
  onGiveItemToPlayer = null,
  onAddPartyItem = null,
  onSpendPartyCoins = null,
  onUpdateCreature = null,
  onSendLogEntry = null,
  rollLog = [],
  onOpenTacticalSession = null,
}) {
  const [selectedIdLocal, setSelectedIdLocal] = useState(null);
  const selectedId = onSelectSessionId ? selectedSessionId : selectedIdLocal;
  const setSelectedId = onSelectSessionId || setSelectedIdLocal;
  const [activeSceneId, setActiveSceneId] = useState(null);
  const [dragOverSceneId, setDragOverSceneId] = useState(null);
  const [showSessionNotes, setShowSessionNotes] = useState(false);
  const [giveItemResource, setGiveItemResource] = useState(null);
  const [giveItemMerchantId, setGiveItemMerchantId] = useState('');
  const [openMerchantShopKey, setOpenMerchantShopKey] = useState(null);
  const [checkDraftByScene, setCheckDraftByScene] = useState({});
  const [expandedCheckKey, setExpandedCheckKey] = useState(null);
  const [openExitPickerSceneId, setOpenExitPickerSceneId] = useState(null);
  const [containerModalState, setContainerModalState] = useState(null);
  const [sessionToast, setSessionToast] = useState('');
  const [stagingRevision, setStagingRevision] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(() => {
    try {
      return localStorage.getItem('dndTracker_SessionsMapExpanded') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('dndTracker_SessionsMapExpanded', mapExpanded ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [mapExpanded]);
  const [onlyUnplaced, setOnlyUnplaced] = useState(false);
  const [blockRightTab, setBlockRightTab] = useState('all'); // 'all' | 'chars' | 'items' | 'clues' | 'checks' | 'exits'
  const [highlightedTarget, setHighlightedTarget] = useState(null);
  const [drawingZoneRequest, setDrawingZoneRequest] = useState(null);
  const [activeBlockMapId, setActiveBlockMapId] = useState(null);
  const [tacticalWorkshopOpen, setTacticalWorkshopOpen] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);

  useEffect(() => {
    const onStoresUpdated = () => setStagingRevision(v => v + 1);
    window.addEventListener(VTT_STORES_UPDATED_EVENT, onStoresUpdated);
    return () => window.removeEventListener(VTT_STORES_UPDATED_EVENT, onStoresUpdated);
  }, []);

  const musicMoods = useMemo(() => loadMusicMoods(), []);

  const showSessionToast = (msg) => {
    setSessionToast(msg);
    setTimeout(() => setSessionToast(prev => (prev === msg ? '' : prev)), 2800);
  };

  const openNewContainerModal = (sc, presetRes = null) => {
    setContainerModalState({
      sceneId: sc.id,
      editingContainerId: null,
      title: presetRes?.title || '',
      containerResourceId: presetRes?.id || '',
      maxSlots: presetRes?.containerSlots ?? '',
      maxWeight: presetRes?.containerMaxWeight ?? '',
      itemIds: [],
    });
  };

  const openEditContainerModal = (sc, ctr) => {
    setContainerModalState({
      sceneId: sc.id,
      editingContainerId: ctr.id,
      title: ctr.title || '',
      containerResourceId: ctr.containerResourceId || '',
      maxSlots: ctr.maxSlots ?? '',
      maxWeight: ctr.maxWeight ?? '',
      itemIds: [...(ctr.itemIds || [])],
    });
  };

  const handleSaveContainerModal = () => {
    if (!containerModalState || !selected) return;
    const sc = scenes.find(s => s.id === containerModalState.sceneId);
    if (!sc) return;
    const cleanTitle = (containerModalState.title || '').trim() || 'Contenedor';
    const selectedIds = new Set(containerModalState.itemIds || []);
    const existingList = Array.isArray(sc.containers) ? sc.containers : [];
    // Ensure items assigned to this container are removed from any other container in the same scene
    const cleanedOthers = existingList
      .filter(c => c.id !== containerModalState.editingContainerId)
      .map(c => ({
        ...c,
        itemIds: (c.itemIds || []).filter(id => !selectedIds.has(id)),
      }));
    const nextEntry = {
      id: containerModalState.editingContainerId || `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      containerResourceId: containerModalState.containerResourceId || '',
      maxSlots: containerModalState.maxSlots === '' ? '' : Number(containerModalState.maxSlots),
      maxWeight: containerModalState.maxWeight === '' ? '' : Number(containerModalState.maxWeight),
      itemIds: Array.from(selectedIds),
    };
    const nextContainers = containerModalState.editingContainerId
      ? existingList.map(c => (
          c.id === containerModalState.editingContainerId
            ? nextEntry
            : { ...c, itemIds: (c.itemIds || []).filter(id => !selectedIds.has(id)) }
        ))
      : [...cleanedOthers, nextEntry];
    onUpdateScene?.(module.id, selected.id, sc.id, { containers: nextContainers });
    setContainerModalState(null);
    showSessionToast(`Contenedor "${cleanTitle}" guardado.`);
  };

  const handleDeleteContainer = (sc, containerId) => {
    if (!selected) return;
    const nextContainers = (sc.containers || []).filter(c => c.id !== containerId);
    onUpdateScene?.(module.id, selected.id, sc.id, { containers: nextContainers });
    cleanupStagingForContainer(containerId);
    setStagingRevision(v => v + 1);
  };

  const handleRemoveItemFromContainer = (sc, containerId, itemId) => {
    if (!selected) return;
    const nextContainers = (sc.containers || []).map(c => (
      c.id === containerId
        ? { ...c, itemIds: (c.itemIds || []).filter(id => id !== itemId) }
        : c
    ));
    onUpdateScene?.(module.id, selected.id, sc.id, { containers: nextContainers });
  };

  // Left palette state (VTT Tokens-style accordions)
  const { factions, addFaction, updateFaction, removeFaction, getFactionById } = useFactions();
  const [paletteTab, setPaletteTab] = useState('resources'); // 'resources' | 'creatures'
  const [charGroupMode, setCharGroupMode] = useState('role'); // 'faction' | 'role'
  const [charScope, setCharScope] = useState('all'); // 'all' | 'session'
  const [openFactionAccordions, setOpenFactionAccordions] = useState({});
  const [dragOverFactionId, setDragOverFactionId] = useState(null);
  const [factionFormMode, setFactionFormMode] = useState(null); // null | 'new' | factionId
  const [facDraftName, setFacDraftName] = useState('');
  const [facDraftColor, setFacDraftColor] = useState(FACTION_COLORS[0].hex);
  const [facDraftIcon, setFacDraftIcon] = useState('ph-flag-banner');
  const [facDraftImage, setFacDraftImage] = useState('');
  const [facDraftFrame, setFacDraftFrame] = useState('gold');
  const [facDraftMode, setFacDraftMode] = useState('circle');
  const [facImageEditorOpen, setFacImageEditorOpen] = useState(false);
  const [paletteSearch, setPaletteSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [blockPickerTarget, setBlockPickerTarget] = useState(null); // null | { kind: 'resource' | 'creature', id }
  const [openResAccordions, setOpenResAccordions] = useState({
    map: true,
    item: true,
    hazard: true,
    description: true,
    encounter: true,
  });
  const [openCharAccordions, setOpenCharAccordions] = useState({
    player: true,
    neutral: true,
    enemy: true,
    boss: true,
  });

  // Quick preview / edit / add-picker modal state
  const [previewResourceId, setPreviewResourceId] = useState(null);
  const [editingResourceId, setEditingResourceId] = useState(null);
  const [addModalType, setAddModalType] = useState(null);
  const [previewLocalSrc, setPreviewLocalSrc] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [localThumbs, setLocalThumbs] = useState({});
  const quickFileRef = useRef(null);

  const sessions = module.sessions || [];
  const resources = module.resources || [];
  const linkableResources = useMemo(
    () => resources.filter(r => r.type !== 'character'),
    [resources]
  );
  const previewResource = resources.find(r => r.id === previewResourceId) || null;
  const editingResource = resources.find(r => r.id === editingResourceId) || null;

  const selected = sessions.find(s => s.id === selectedId) || sessions[sessions.length - 1] || null;
  const scenes = selected?.scenes || [];
  const effectiveActiveSceneId = scenes.some(sc => sc.id === activeSceneId)
    ? activeSceneId
    : (scenes[0]?.id || null);

  const localImageIdsKey = useMemo(
    () => resources.map(r => r.localImageId).filter(Boolean).sort().join(','),
    [resources]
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

  useEffect(() => {
    let cancelled = false;
    if (!previewResource?.localImageId) {
      setPreviewLocalSrc('');
      return;
    }
    getLocalImage(previewResource.localImageId)
      .then(data => {
        if (!cancelled) setPreviewLocalSrc(data?.dataUrl || '');
      })
      .catch(() => {
        if (!cancelled) setPreviewLocalSrc('');
      });
    return () => { cancelled = true; };
  }, [previewResource?.id, previewResource?.localImageId]);

  const sessionLinkedResourceSet = useMemo(() => {
    const set = new Set(selected?.linkedResourceIds || []);
    scenes.forEach(sc => {
      (sc.resourceIds || []).forEach(rid => set.add(rid));
    });
    return set;
  }, [selected, scenes]);

  const linkedResources = useMemo(() => {
    if (!selected) return [];
    return linkableResources.filter(r => sessionLinkedResourceSet.has(r.id));
  }, [selected, linkableResources, sessionLinkedResourceSet]);

  // Map resourceId/creatureId -> list of scene numbers (1-based) where it is used
  const resourceBlockBadges = useMemo(() => {
    const map = new Map();
    scenes.forEach((sc, idx) => {
      (sc.resourceIds || []).forEach(rid => {
        if (!map.has(rid)) map.set(rid, []);
        map.get(rid).push(idx + 1);
      });
    });
    return map;
  }, [scenes]);

  const creatureBlockBadges = useMemo(() => {
    const map = new Map();
    scenes.forEach((sc, idx) => {
      (sc.creatureIds || []).forEach(cid => {
        if (!map.has(cid)) map.set(cid, []);
        map.get(cid).push(idx + 1);
      });
    });
    return map;
  }, [scenes]);

  const sessionLinkedCreatureSet = useMemo(() => {
    const set = new Set(selected?.linkedCreatureIds || []);
    scenes.forEach(sc => {
      (sc.creatureIds || []).forEach(cid => set.add(cid));
    });
    return set;
  }, [selected, scenes]);

  const filteredPaletteResources = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return linkedResources.filter(r => {
      if (!q) return true;
      return (
        (r.title || '').toLowerCase().includes(q) ||
        (r.content || '').toLowerCase().includes(q) ||
        (r.tags || '').toLowerCase().includes(q) ||
        (r.itemCategory || '').toLowerCase().includes(q)
      );
    });
  }, [linkedResources, paletteSearch]);

  const allModuleEntities = useMemo(
    () => (allCreatures || []).filter(Boolean),
    [allCreatures]
  );

  const linkedCreatures = useMemo(() => {
    if (!selected) return [];
    return allModuleEntities.filter(c => c.type === 'player' || sessionLinkedCreatureSet.has(c.id));
  }, [selected, allModuleEntities, sessionLinkedCreatureSet]);

  const paletteCreatures = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    const source = charScope === 'session' ? linkedCreatures : allModuleEntities;
    return source.filter(c => {
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.characterClass || '').toLowerCase().includes(q) ||
        (c.monsterType || '').toLowerCase().includes(q)
      );
    });
  }, [charScope, linkedCreatures, allModuleEntities, paletteSearch]);

  const handleCreateSessionResource = (type) => {
    if (!selected || !onAddResource) return;
    const newId = onAddResource(module.id, type);
    if (!newId) return;
    onToggleLinkedResource?.(module.id, selected.id, newId);
    if (effectiveActiveSceneId) {
      onToggleSceneResource?.(module.id, selected.id, effectiveActiveSceneId, newId);
    }
    setOpenResAccordions(prev => ({ ...prev, [type]: true }));
    setAddModalType(null);
    setEditingResourceId(newId);
  };

  const handleImportModuleResourceToSession = (resourceId, openEditorAfter = false) => {
    if (!selected || !resourceId) return;
    const alreadyLinked = (selected.linkedResourceIds || []).includes(resourceId);
    if (!alreadyLinked) {
      onToggleLinkedResource?.(module.id, selected.id, resourceId);
    }
    if (effectiveActiveSceneId) {
      const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);
      const alreadyInBlock = (activeSceneObj?.resourceIds || []).includes(resourceId);
      if (!alreadyInBlock) {
        onToggleSceneResource?.(module.id, selected.id, effectiveActiveSceneId, resourceId);
      }
    }
    if (addModalType) {
      setOpenResAccordions(prev => ({ ...prev, [addModalType]: true }));
    }
    if (openEditorAfter) {
      setAddModalType(null);
      setEditingResourceId(resourceId);
    }
  };

  const handleImportGeneralResourceToSession = (payload, openEditorAfter = false) => {
    if (!selected || !onAddResourceWithData) return;
    const newId = onAddResourceWithData(module.id, payload);
    if (!newId) return;
    onToggleLinkedResource?.(module.id, selected.id, newId);
    if (effectiveActiveSceneId) {
      onToggleSceneResource?.(module.id, selected.id, effectiveActiveSceneId, newId);
    }
    const targetType = payload?.type || addModalType || 'description';
    setOpenResAccordions(prev => ({ ...prev, [targetType]: true }));
    if (openEditorAfter) {
      setAddModalType(null);
      setEditingResourceId(newId);
    }
  };

  const handleQuickImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editingResource || !onSetLocalImage) return;
    setUploadingImg(true);
    try {
      const saved = await onSetLocalImage(module.id, editingResource.id, file, { compress: false });
      if (saved?.id && saved?.dataUrl) {
        setLocalThumbs(prev => ({ ...prev, [saved.id]: saved.dataUrl }));
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleRemoveFromSession = (resourceId) => {
    if (!selected || !resourceId || !onToggleLinkedResource) return;
    if (sessionLinkedResourceSet.has(resourceId)) {
      onToggleLinkedResource(module.id, selected.id, resourceId);
    }
    if (previewResourceId === resourceId) setPreviewResourceId(null);
    if (editingResourceId === resourceId) setEditingResourceId(null);
  };

  const toggleAllAccordions = (open) => {
    if (paletteTab === 'resources') {
      setOpenResAccordions({ map: open, item: open, hazard: open, description: open, encounter: open });
    } else if (charGroupMode === 'faction') {
      const next = { unassigned: open };
      factions.forEach(f => { next[f.id] = open; });
      setOpenFactionAccordions(next);
    } else {
      setOpenCharAccordions({ player: open, neutral: open, enemy: open, boss: open });
    }
  };

  const handleAddSession = () => {
    const newId = onAddSession(module.id);
    if (newId) setSelectedId(newId);
    setPickerOpen(false);
  };

  const handleRemoveSession = (id) => {
    onRemoveSession(module.id, id);
    if (selected?.id === id) setSelectedId(null);
  };

  const handleCreateSceneBlock = (templateId = 'blank') => {
    if (!selected) return;
    const newSceneId = onAddScene(module.id, selected.id, { template: templateId });
    if (newSceneId) setActiveSceneId(newSceneId);
  };

  const handleDuplicateSceneBlock = (sceneId) => {
    if (!selected) return;
    const src = scenes.find(s => s.id === sceneId);
    if (!src) return;
    const newSceneId = onAddScene(module.id, selected.id, {
      title: `${src.title || 'Bloque'} (copia)`,
      template: src.template || 'blank',
      durationMin: src.durationMin ?? 45,
      readAloud: src.readAloud || '',
      notes: src.notes || '',
      mood: src.mood || '',
      resourceIds: [...(src.resourceIds || [])],
      creatureIds: [...(src.creatureIds || [])],
      connectedSceneIds: [...(src.connectedSceneIds || [])],
      checks: (src.checks || []).map(ch => ({ ...ch, id: generateId() })),
    });
    if (newSceneId) {
      if (src.containers?.length || src.tacticalPlan) {
        onUpdateScene?.(module.id, selected.id, newSceneId, {
          ...(src.containers?.length ? { containers: src.containers.map(c => ({ ...c, id: `ctr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, itemIds: [...(c.itemIds || [])] })) } : {}),
          ...(src.tacticalPlan ? { tacticalPlan: JSON.parse(JSON.stringify(src.tacticalPlan)) } : {}),
        });
      }
      setActiveSceneId(newSceneId);
      showSessionToast(`Bloque "${src.title || 'Bloque'}" duplicado.`);
    }
  };

  const handleEnsureInBlock = (kind, id) => {
    if (!selected || !activeSceneObj || !id) return;
    if (kind === 'creature') {
      if (!sessionLinkedCreatureSet.has(id) && onToggleLinkedCreature) {
        onToggleLinkedCreature(module.id, selected.id, id);
      }
      if (!(activeSceneObj.creatureIds || []).includes(id)) {
        onToggleSceneCreature?.(module.id, selected.id, activeSceneObj.id, id);
      }
      return;
    }
    if (kind === 'resource') {
      if (!(selected.linkedResourceIds || []).includes(id)) {
        onToggleLinkedResource?.(module.id, selected.id, id);
      }
      if (!(activeSceneObj.resourceIds || []).includes(id)) {
        onToggleSceneResource?.(module.id, selected.id, activeSceneObj.id, id);
      }
    }
  };

  const handleCarryOverPending = () => {
    if (!selected || !onCarryOverPendingScenes) return;
    const pendingCount = scenes.filter(sc => !sc.done).length;
    if (pendingCount === 0) return;
    const newSessId = onCarryOverPendingScenes(module.id, selected.id);
    if (newSessId) {
      setSelectedId(newSessId);
      showSessionToast(`Se pasaron ${pendingCount} bloque${pendingCount > 1 ? 's' : ''} pendiente${pendingCount > 1 ? 's' : ''} a la nueva sesión.`);
    }
  };

  const handleAddCheckToScene = (sc) => {
    const draft = checkDraftByScene[sc.id] || { skill: 'Percepción', dc: '14', note: '' };
    if (!draft.skill.trim() && !draft.note.trim()) return;
    const nextChecks = [
      ...(sc.checks || []),
      { id: generateId(), skill: draft.skill.trim() || 'Prueba', dc: draft.dc || '14', note: draft.note.trim() },
    ];
    onUpdateScene(module.id, selected.id, sc.id, { checks: nextChecks });
    setCheckDraftByScene(prev => ({ ...prev, [sc.id]: { skill: 'Percepción', dc: '14', note: '' } }));
  };

  const handleRemoveCheckFromScene = (sc, checkId) => {
    const nextChecks = (sc.checks || []).filter(c => c.id !== checkId);
    onUpdateScene(module.id, selected.id, sc.id, { checks: nextChecks });
  };

  const handleUpdateCheckInScene = (sc, checkId, patch) => {
    const nextChecks = (sc.checks || []).map(c => (c.id === checkId ? { ...c, ...patch } : c));
    onUpdateScene(module.id, selected.id, sc.id, { checks: nextChecks });
  };

  const handleToggleExitConnection = (sc, targetSceneId) => {
    const current = sc.connectedSceneIds || [];
    const exists = current.includes(targetSceneId);
    const next = exists ? current.filter(id => id !== targetSceneId) : [...current, targetSceneId];
    onUpdateScene(module.id, selected.id, sc.id, { connectedSceneIds: next });
  };

  const handlePlayMood = (moodId) => {
    if (!moodId) return;
    window.dispatchEvent(new CustomEvent('dnd-activate-music-mood', { detail: { moodId } }));
    const m = musicMoods.find(x => x.id === moodId);
    showSessionToast(`Ambiente activado: ${m?.label || moodId}`);
  };

  const handleSendReadAloud = (sc) => {
    if (!onSendLogEntry || !(sc.readAloud || '').trim()) return;
    onSendLogEntry({
      id: `readaloud_${Date.now()}`,
      kind: 'chat',
      name: `DM · ${sc.title || 'Escena'}`,
      text: sc.readAloud.trim(),
      ts: Date.now(),
    });
    showSessionToast('Texto enviado al Chat / Game Log.');
  };

  const totalEstimatedMin = scenes.reduce((sum, sc) => sum + (Number(sc.durationMin) || 0), 0);
  const pendingBlocksCount = scenes.filter(sc => !sc.done).length;

  useEffect(() => {
    setBlockPickerTarget(null);
  }, [selected?.id]);

  const assignToTargetBlock = (kind, itemId, explicitSceneId = null) => {
    if (!selected) return;
    let targetId = explicitSceneId || effectiveActiveSceneId;
    if (!targetId) {
      targetId = onAddScene(module.id, selected.id, 'Escena 1');
      setActiveSceneId(targetId);
    }
    if (!targetId) return;
    if (kind === 'resource') {
      onToggleSceneResource?.(module.id, selected.id, targetId, itemId);
    } else if (kind === 'creature') {
      onToggleSceneCreature?.(module.id, selected.id, targetId, itemId);
    }
  };

  const handleAssignButtonClick = (kind, itemId) => {
    if (!selected) return;
    if (scenes.length <= 1) {
      assignToTargetBlock(kind, itemId);
      return;
    }
    setBlockPickerTarget(prev =>
      prev && prev.kind === kind && prev.id === itemId ? null : { kind, id: itemId }
    );
  };

  const renderInlineBlockPicker = (kind, itemId) => {
    if (
      !blockPickerTarget ||
      blockPickerTarget.kind !== kind ||
      blockPickerTarget.id !== itemId ||
      scenes.length <= 1
    ) {
      return null;
    }
    const isInScene = (sc) =>
      kind === 'resource'
        ? (sc.resourceIds || []).includes(itemId)
        : (sc.creatureIds || []).includes(itemId);
    const allSelected = scenes.every(isInScene);

    const handleToggleAll = () => {
      scenes.forEach(sc => {
        const present = isInScene(sc);
        if (allSelected ? present : !present) {
          assignToTargetBlock(kind, itemId, sc.id);
        }
      });
    };

    return (
      <div
        className="px-2 py-1.5 bg-[#e8d4a8]/45 border-t border-[#8b6914]/25 flex flex-col gap-1"
        onClick={e => e.stopPropagation()}
        onMouseDown={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#5c3317]">
            Asignar a bloques:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-[9.5px] font-bold text-[#1a3a6b] hover:underline"
            >
              {allSelected ? 'Quitar todos' : 'Todos'}
            </button>
            <button
              type="button"
              onClick={() => setBlockPickerTarget(null)}
              className="text-[#6b4c2a] hover:text-[#2c1a0e] p-0.5"
              title="Cerrar selector de bloques"
            >
              <i className="ph-bold ph-x text-[10px]"></i>
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-1 max-h-36 overflow-y-auto custom-scrollbar">
          {scenes.map((sc, idx) => {
            const checked = isInScene(sc);
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => assignToTargetBlock(kind, itemId, sc.id)}
                className={`w-full text-left px-2 py-1 rounded-md border text-[10.5px] font-semibold flex items-center gap-1.5 transition-colors ${
                  checked
                    ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40'
                    : 'bg-[#faf4e8] hover:bg-[#e8d4a8]/70 text-[#2c1a0e] border-[#8b6914]/25'
                }`}
              >
                <i className={`ph-bold ${checked ? 'ph-check-square' : 'ph-square'} text-xs flex-shrink-0`}></i>
                <span className="truncate">
                  #{idx + 1} · {sc.title || `Escena ${idx + 1}`}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const handleDragStart = (e, kind, id) => {
    e.dataTransfer.setData('application/json', JSON.stringify({ kind, id }));
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const openNewFactionForm = () => {
    const nextColor = FACTION_COLORS[factions.length % FACTION_COLORS.length]?.hex || FACTION_COLORS[0].hex;
    setFactionFormMode('new');
    setFacDraftName('');
    setFacDraftColor(nextColor);
    setFacDraftIcon('ph-flag-banner');
    setFacDraftImage('');
    setFacDraftFrame('gold');
    setFacDraftMode('circle');
    setCharGroupMode('faction');
  };

  const openEditFactionForm = (fac) => {
    if (!fac) return;
    setFactionFormMode(fac.id);
    setFacDraftName(fac.name || '');
    setFacDraftColor(fac.color || FACTION_COLORS[0].hex);
    setFacDraftIcon(fac.icon || 'ph-flag-banner');
    setFacDraftImage(fac.iconImage || '');
    setFacDraftFrame(fac.iconFrame || 'gold');
    setFacDraftMode(fac.iconMode || 'circle');
  };

  const handleSaveFactionForm = (e) => {
    e.preventDefault();
    const clean = facDraftName.trim();
    if (!clean) return;
    if (factionFormMode === 'new') {
      const created = addFaction({
        name: clean,
        color: facDraftColor,
        icon: facDraftIcon,
        iconImage: facDraftImage,
        iconFrame: facDraftFrame,
        iconMode: facDraftMode,
      });
      if (created) {
        setOpenFactionAccordions(prev => ({ ...prev, [created.id]: true }));
        showToast(`Facción "${created.name}" creada — arrastra PNJs sobre ella`);
      }
    } else if (factionFormMode) {
      updateFaction(factionFormMode, {
        name: clean,
        color: facDraftColor,
        icon: facDraftIcon,
        iconImage: facDraftImage,
        iconFrame: facDraftFrame,
        iconMode: facDraftMode,
      });
      showToast(`Facción "${clean}" actualizada`);
    }
    setFactionFormMode(null);
  };

  const handleDropOnFaction = (e, targetFactionId) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFactionId(null);
    if (!onUpdateCreature) return;
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (!raw) return;
      const { kind, id } = JSON.parse(raw);
      if (kind !== 'creature' || !id) return;
      const nextFacId = targetFactionId === 'unassigned' ? null : targetFactionId;
      onUpdateCreature(id, { factionId: nextFacId });
      const creatureObj = allCreatures.find(c => c.id === id);
      const targetFac = nextFacId ? getFactionById(nextFacId) : null;
      if (creatureObj) {
        showToast(
          targetFac
            ? `${creatureObj.name} → ${targetFac.name}`
            : `${creatureObj.name} movido a Sin facción`
        );
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const handleDropOnScene = (e, sceneId) => {
    e.preventDefault();
    setDragOverSceneId(null);
    try {
      const raw = e.dataTransfer.getData('application/json');
      if (!raw) return;
      const { kind, id } = JSON.parse(raw);
      if (kind && id) {
        setActiveSceneId(sceneId);
        assignToTargetBlock(kind, id, sceneId);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  const activeSceneIndex = scenes.findIndex(sc => sc.id === effectiveActiveSceneId);
  const activeSceneObj = activeSceneIndex >= 0 ? scenes[activeSceneIndex] : (scenes[0] || null);
  const moduleMaps = useMemo(
    () => resources.filter(r => r.type === 'map'),
    [resources]
  );

  // Live staging stats for every block + portal connections for SessionFlowGraph
  const { allStores, blockStatsById, portalLinksBySceneId } = useMemo(() => {
    const stores = readAllStagingStores();
    const mapIdsSet = new Set(moduleMaps.map(m => m.id));
    const statsById = {};
    const portalMap = {};
    scenes.forEach(sc => {
      const scMapIds = (sc.resourceIds || []).filter(rid => mapIdsSet.has(rid));
      const st = computeScenePlacementStats(sc, scMapIds, stores, resources);
      statsById[sc.id] = { ...st, hasMap: scMapIds.length > 0, mapIds: scMapIds };
      // Resolve portal targetMapIds -> target scene IDs
      const linkedSceneIds = new Set();
      st.portalTargetMapIds.forEach(tMid => {
        scenes.forEach(other => {
          if (other.id !== sc.id && (other.resourceIds || []).includes(tMid)) {
            linkedSceneIds.add(other.id);
          }
        });
      });
      portalMap[sc.id] = Array.from(linkedSceneIds);
    });
    return { allStores: stores, blockStatsById: statsById, portalLinksBySceneId: portalMap };
  }, [scenes, resources, moduleMaps, stagingRevision]);

  const activeBlockStats = activeSceneObj ? blockStatsById[activeSceneObj.id] : null;
  const activeBlockMapIds = activeBlockStats?.mapIds || [];
  const activeStageMapId = activeBlockMapIds.includes(activeBlockMapId)
    ? activeBlockMapId
    : (activeBlockMapIds[0] || null);

  const makeStageDragProps = (kind, id) => ({
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData('application/x-dnd-stage', JSON.stringify({ kind, id }));
      e.dataTransfer.effectAllowed = 'copyMove';
    },
    onMouseEnter: () => setHighlightedTarget({ kind: kind === 'item' || kind === 'description' ? 'resource' : kind, id }),
    onMouseLeave: () => setHighlightedTarget(null),
  });

  const handleStageToMap = (kind, id) => {
    if (!activeStageMapId || !id) {
      showSessionToast('Asigna primero un mapa a este bloque.');
      return;
    }
    // Slight deterministic offset so repeated clicks don't stack directly on top of each other
    const jitter = () => 0.35 + ((Math.random() * 0.3));
    const px = Number(jitter().toFixed(3));
    const py = Number(jitter().toFixed(3));

    if (kind === 'creature') {
      const c = allCreatures.find(x => x.id === id);
      const boards = loadBoardsStore();
      const cur = boards[activeStageMapId] || {};
      boards[activeStageMapId] = {
        ...cur,
        [id]: { ...(cur[id] || {}), x: cur[id]?.x ?? px, y: cur[id]?.y ?? py, size: cur[id]?.size || 1, hidden: cur[id]?.hidden ?? false },
      };
      saveBoardsStore(boards);
      notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['boards'] });
      setStagingRevision(v => v + 1);
      showSessionToast(`${c?.name || 'Personaje'} ubicado en el mapa.`);
      return;
    }
    if (kind === 'container') {
      const ctr = (activeSceneObj?.containers || []).find(x => x.id === id);
      const pins = loadMapPinsStore();
      const list = Array.isArray(pins[activeStageMapId]) ? pins[activeStageMapId] : [];
      if (!list.some(p => p.containerId === id)) {
        pins[activeStageMapId] = [
          ...list,
          { id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, kind: 'object', label: ctr?.title || 'Contenedor', icon: 'ph-package', x: px, y: py, containerId: id, visibleTo: [] },
        ];
        saveMapPinsStore(pins);
        notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['pins'] });
        setStagingRevision(v => v + 1);
      }
      showSessionToast(`Contenedor "${ctr?.title || 'Contenedor'}" ubicado en el mapa.`);
      return;
    }
    if (kind === 'item' || kind === 'description') {
      const res = resources.find(x => x.id === id);
      if (res?.tacticalPropKind && VTT_PROP_MAP.has(res.tacticalPropKind)) {
        const meta = VTT_PROP_MAP.get(res.tacticalPropKind);
        const propsStore = loadVttPropsStore();
        const list = Array.isArray(propsStore[activeStageMapId]) ? propsStore[activeStageMapId] : [];
        if (!list.some(p => p.resourceId === id)) {
          propsStore[activeStageMapId] = [
            ...list,
            {
              id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: meta.id,
              resourceId: id,
              isHazardResource: res.type === 'hazard',
              name: meta.name,
              title: res.title || meta.name,
              message: res.content || meta.defaultMessage || '',
              diceExpr: res.tacticalDiceExpr || '',
              dc: res.tacticalDc ?? null,
              damageType: res.tacticalDamageType || '',
              radiusFt: res.tacticalRadiusFt ?? null,
              lockedDc: res.tacticalLockedDc ?? null,
              x: px,
              y: py,
              hidden: false,
            },
          ];
          saveVttPropsStore(propsStore);
          notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['props'] });
          setStagingRevision(v => v + 1);
        }
        showSessionToast(`Objeto gráfico "${res.title || meta.name}" ubicado en el mapa.`);
        return;
      }
      const isItem = kind === 'item';
      const pins = loadMapPinsStore();
      const list = Array.isArray(pins[activeStageMapId]) ? pins[activeStageMapId] : [];
      if (!list.some(p => p.resourceId === id)) {
        pins[activeStageMapId] = [
          ...list,
          {
            id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: isItem ? 'object' : 'note',
            label: res?.title || (isItem ? 'Objeto' : 'Pista'),
            icon: isItem ? 'ph-package' : 'ph-scroll',
            notes: !isItem ? (res?.content || '') : '',
            x: px,
            y: py,
            resourceId: id,
            visibleTo: [],
          },
        ];
        saveMapPinsStore(pins);
        notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['pins'] });
        setStagingRevision(v => v + 1);
      }
      showSessionToast(`"${res?.title || 'Elemento'}" ubicado en el mapa.`);
      return;
    }
    if (kind === 'hazard') {
      const res = resources.find(x => x.id === id);
      if (res?.tacticalPropKind && VTT_PROP_MAP.has(res.tacticalPropKind)) {
        const meta = VTT_PROP_MAP.get(res.tacticalPropKind);
        const propsStore = loadVttPropsStore();
        const list = Array.isArray(propsStore[activeStageMapId]) ? propsStore[activeStageMapId] : [];
        if (!list.some(p => p.resourceId === id)) {
          propsStore[activeStageMapId] = [
            ...list,
            {
              id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              kind: meta.id,
              resourceId: id,
              isHazardResource: true,
              name: meta.name,
              title: res.title || meta.name,
              message: res.content || meta.defaultMessage || '',
              diceExpr: res.tacticalDiceExpr || '',
              dc: res.tacticalDc ?? null,
              damageType: res.tacticalDamageType || '',
              radiusFt: res.tacticalRadiusFt ?? null,
              lockedDc: res.tacticalLockedDc ?? null,
              x: px,
              y: py,
              hidden: false,
            },
          ];
          saveVttPropsStore(propsStore);
          notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['props'] });
          setStagingRevision(v => v + 1);
        }
        showSessionToast(`Objeto de peligro "${res.title || meta.name}" ubicado en el mapa.`);
        return;
      }
      const zones = loadCheckZonesStore();
      const list = Array.isArray(zones[activeStageMapId]) ? zones[activeStageMapId] : [];
      if (!list.some(z => z.zoneType === 'hazard' && getZoneHazardId(z) === id)) {
        zones[activeStageMapId] = [
          ...list,
          {
            id: `hz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            zoneType: 'hazard',
            hazardId: id,
            hazardResourceId: id,
            resourceId: id,
            title: res?.title || 'Peligro',
            label: res?.title || 'Peligro',
            detectDc: res?.detectDc || '',
            disarmDc: res?.disarmDc || '',
            dc: res?.detectDc || res?.disarmDc || '',
            damageOrEffect: res?.damageOrEffect || '',
            note: res?.content || '',
            notes: res?.content || '',
            dmNotes: res?.dmNotes || '',
            triggered: false,
            shape: 'circle',
            cx: px,
            cy: py,
            r: 0.075,
            visibleTo: [],
          },
        ];
        saveCheckZonesStore(zones);
        notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['zones'] });
        setStagingRevision(v => v + 1);
      }
      showSessionToast(`Peligro "${res?.title || 'Peligro'}" ubicado en el mapa.`);
      return;
    }
    if (kind === 'check') {
      const chk = (activeSceneObj?.checks || []).find(x => x.id === id);
      const zones = loadCheckZonesStore();
      const list = Array.isArray(zones[activeStageMapId]) ? zones[activeStageMapId] : [];
      if (!list.some(z => z.zoneType !== 'hazard' && z.checkId === id)) {
        zones[activeStageMapId] = [
          ...list,
          {
            id: `cz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            zoneType: 'check',
            checkId: id,
            label: `${chk?.skill || 'Prueba'} CD ${chk?.dc || 12}`,
            skill: chk?.skill || 'Percepción',
            dc: chk?.dc || 12,
            note: chk?.note || '',
            shape: 'circle',
            cx: px,
            cy: py,
            r: 0.075,
            visibleTo: [],
          },
        ];
        saveCheckZonesStore(zones);
        notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['zones'] });
        setStagingRevision(v => v + 1);
      }
      showSessionToast(`Prueba "${chk?.skill || 'Prueba'} CD ${chk?.dc || 12}" ubicada en el mapa.`);
    }
  };

  const handleSetAmbushEnemiesHidden = (hideFlag) => {
    if (!activeStageMapId) {
      showSessionToast('Asigna primero un mapa a este bloque.');
      return;
    }
    const boards = loadBoardsStore();
    const board = { ...(boards[activeStageMapId] || {}) };
    const byId = new Map((allCreatures || []).map(c => [c.id, c]));
    let changed = 0;
    Object.keys(board).forEach(cid => {
      const c = byId.get(cid);
      if (!c) return;
      if (c.type === 'enemy' || c.type === 'boss') {
        if (Boolean(board[cid]?.hidden) !== Boolean(hideFlag)) {
          board[cid] = { ...board[cid], hidden: Boolean(hideFlag) };
          changed += 1;
        }
      }
    });
    if (changed > 0) {
      boards[activeStageMapId] = board;
      saveBoardsStore(boards);
      notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['boards'] });
      setStagingRevision(v => v + 1);
    }
    showSessionToast(
      changed > 0
        ? (hideFlag ? `${changed} enemigo${changed === 1 ? '' : 's'} oculto${changed === 1 ? '' : 's'} para emboscada.` : `${changed} enemigo${changed === 1 ? '' : 's'} revelado${changed === 1 ? '' : 's'}.`)
        : (hideFlag ? 'No había enemigos visibles para ocultar.' : 'No había enemigos ocultos.')
    );
  };

  const ambushStats = useMemo(() => {
    if (!activeStageMapId) return { totalEnemies: 0, hiddenEnemies: 0 };
    const board = allStores?.boards?.[activeStageMapId] || {};
    const byId = new Map((allCreatures || []).map(c => [c.id, c]));
    let totalEnemies = 0;
    let hiddenEnemies = 0;
    Object.entries(board).forEach(([cid, entry]) => {
      const c = byId.get(cid);
      if (!c) return;
      if (c.type === 'enemy' || c.type === 'boss') {
        totalEnemies += 1;
        if (entry?.hidden) hiddenEnemies += 1;
      }
    });
    return { totalEnemies, hiddenEnemies };
  }, [activeStageMapId, allStores, allCreatures]);

  const handlePlaceMissingCreatures = (onlyEnemiesHidden = false) => {
    if (!activeStageMapId || !activeSceneObj) {
      showSessionToast('Asigna primero un mapa a este bloque.');
      return;
    }
    const boards = loadBoardsStore();
    const board = { ...(boards[activeStageMapId] || {}) };
    const byId = new Map((allCreatures || []).map(c => [c.id, c]));
    const isAmbush = activeSceneObj.tacticalPlan?.combatType?.id === 'ambush';
    const candidates = (activeSceneObj.creatureIds || [])
      .filter(cid => !board[cid])
      .map(cid => byId.get(cid))
      .filter(c => c && (!onlyEnemiesHidden || c.type === 'enemy' || c.type === 'boss'));
    if (candidates.length === 0) {
      showSessionToast('No hay criaturas faltantes por ubicar.');
      return;
    }
    candidates.forEach((c, idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const x = Number(Math.min(0.88, Math.max(0.12, 0.22 + col * 0.12)).toFixed(3));
      const y = Number(Math.min(0.86, Math.max(0.14, 0.22 + row * 0.12)).toFixed(3));
      const hide = (onlyEnemiesHidden || isAmbush) && (c.type === 'enemy' || c.type === 'boss');
      board[c.id] = { x, y, size: 1, hidden: hide };
    });
    boards[activeStageMapId] = board;
    saveBoardsStore(boards);
    notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['boards'] });
    setStagingRevision(v => v + 1);
    showSessionToast(
      onlyEnemiesHidden
        ? `${candidates.length} enemigo${candidates.length === 1 ? '' : 's'} ubicado${candidates.length === 1 ? '' : 's'} y oculto${candidates.length === 1 ? '' : 's'}.`
        : `${candidates.length} personaje${candidates.length === 1 ? '' : 's'} ubicado${candidates.length === 1 ? '' : 's'} en el mapa.`
    );
  };

  const unplacedEnemyCount = useMemo(() => {
    if (!activeStageMapId || !activeSceneObj) return 0;
    const board = allStores?.boards?.[activeStageMapId] || {};
    const byId = new Map((allCreatures || []).map(c => [c.id, c]));
    return (activeSceneObj.creatureIds || []).filter(cid => {
      const c = byId.get(cid);
      return c && (c.type === 'enemy' || c.type === 'boss') && !board[cid];
    }).length;
  }, [activeStageMapId, activeSceneObj, allStores, allCreatures]);

  const handleApplyTacticalEncounterToScene = (payload) => {
    if (!selected || !activeSceneObj) return;
    const lv = payload?.partyLevel || 3;
    const scaling = payload?.scaling || { dc: 12, highDc: 13, hit: '+4', light: '1d6', medium: '2d6', heavy: '3d6' };
    const opts = payload?.options || { autoPlaceProps: true, hideAmbushEnemies: true, addPuzzleCheck: true };
    const createdIds = [];
    let updatedCount = 0;
    const autoPropsToPlace = [];
    const blockResIds = new Set(activeSceneObj.resourceIds || []);
    const findExistingTacticalRes = (sourceId) =>
      resources.find(r => r.tacticalSourceId === sourceId && (blockResIds.has(r.id) || (selected.linkedResourceIds || []).includes(r.id)));

    if (onAddResourceWithData) {
      // 1. Environmental Hazards (idempotent via tacticalSourceId)
      (payload?.hazards || []).forEach(hz => {
        const scaledRule = interpolateScale(hz.init20Rule, lv);
        const propKind = TACTICAL_HAZARD_TO_PROP_KIND[hz.id] || '';
        const meta = propKind ? VTT_PROP_MAP.get(propKind) : null;
        const fields = {
          type: 'hazard',
          subtype: 'environmental',
          tacticalSourceId: hz.id,
          title: hz.label,
          detectDc: String(scaling.dc || 12),
          damageOrEffect: meta?.diceExpr || scaling.medium || '2d6',
          content: `${scaledRule}${hz.escalation ? `\nEscalada: ${hz.escalation}` : ''}`,
          dmNotes: hz.mapIdea || '',
          tags: propKind ? 'tactico, peligro, prop' : 'tactico, peligro',
          imageUrl: meta?.iconUrl || '',
          ...(propKind
            ? {
                tacticalPropKind: propKind,
                tacticalDc: Number(scaling.dc) || meta?.dc || 12,
                tacticalDiceExpr: meta?.diceExpr || scaling.medium || '2d6',
                tacticalDamageType: meta?.damageType || 'Veneno',
                tacticalRadiusFt: meta?.radiusFt || 10,
                tacticalLockedDc: meta?.lockedDc ?? null,
              }
            : {}),
        };
        const existing = findExistingTacticalRes(hz.id);
        let resId = null;
        if (existing) {
          onUpdateResource?.(module.id, existing.id, fields);
          resId = existing.id;
          updatedCount += 1;
        } else {
          resId = onAddResourceWithData(module.id, fields);
          if (resId) createdIds.push(resId);
        }
        if (resId && !blockResIds.has(resId)) {
          if (!(selected.linkedResourceIds || []).includes(resId)) {
            onToggleLinkedResource?.(module.id, selected.id, resId);
          }
          onToggleSceneResource?.(module.id, selected.id, activeSceneObj.id, resId);
        }
        if (resId && meta && opts.autoPlaceProps !== false) {
          autoPropsToPlace.push({
            kind: meta.id,
            resourceId: resId,
            isHazardResource: true,
            name: meta.name,
            title: hz.label,
            message: scaledRule,
            dc: Number(scaling.dc) || meta.dc || 12,
            diceExpr: meta.diceExpr || scaling.medium || '2d6',
            damageType: meta.damageType || 'Veneno',
            radiusFt: meta.radiusFt || 10,
            lockedDc: meta.lockedDc ?? null,
          });
        }
      });

      // 2. Map Treats -> real graphic Item resources linked to top-down VTT Props (idempotent via tacticalSourceId)
      (payload?.treats || []).forEach(tr => {
        const scaledRule = interpolateScale(tr.rule, lv);
        const propKind = TACTICAL_TREAT_TO_PROP_KIND[tr.id] || '';
        const meta = propKind ? VTT_PROP_MAP.get(propKind) : null;
        const scaledDice = tr.id === 'treat_oil_barrels' || tr.id === 'treat_forge_hammer' || tr.id === 'treat_siege_weapon'
          ? (scaling.heavy || meta?.diceExpr || '3d6')
          : tr.id === 'treat_brazier_coal'
            ? (scaling.light || meta?.diceExpr || '1d6')
            : (scaling.medium || meta?.diceExpr || '2d6');
        const effectiveDc = tr.id === 'treat_forge_hammer' ? (scaling.highDc || 13) : (scaling.dc || 12);
        const fields = {
          type: 'item',
          subtype: 'tactical_prop',
          tacticalSourceId: tr.id,
          title: tr.label,
          content: scaledRule,
          dmNotes: tr.mapIdea || '',
          tags: 'tactico, objeto, prop',
          imageUrl: meta?.iconUrl || '',
          ...(propKind
            ? {
                tacticalPropKind: propKind,
                tacticalDc: Number(effectiveDc),
                tacticalDiceExpr: meta?.interactionKind === 'explosive' ? scaledDice : '',
                tacticalDamageType: meta?.damageType || 'Contundente',
                tacticalRadiusFt: meta?.radiusFt || 10,
                tacticalLockedDc: meta?.lockedDc ?? null,
              }
            : {}),
        };
        const existing = findExistingTacticalRes(tr.id);
        let resId = null;
        if (existing) {
          onUpdateResource?.(module.id, existing.id, fields);
          resId = existing.id;
          updatedCount += 1;
        } else {
          resId = onAddResourceWithData(module.id, fields);
          if (resId) createdIds.push(resId);
        }
        if (resId && !blockResIds.has(resId)) {
          if (!(selected.linkedResourceIds || []).includes(resId)) {
            onToggleLinkedResource?.(module.id, selected.id, resId);
          }
          onToggleSceneResource?.(module.id, selected.id, activeSceneObj.id, resId);
        }
        if (resId && meta && opts.autoPlaceProps !== false) {
          autoPropsToPlace.push({
            kind: meta.id,
            resourceId: resId,
            isHazardResource: false,
            name: meta.name,
            title: tr.label,
            message: scaledRule,
            dc: Number(effectiveDc),
            diceExpr: meta.interactionKind === 'explosive' ? scaledDice : '',
            damageType: meta.damageType || 'Contundente',
            radiusFt: meta.radiusFt || 10,
            lockedDc: meta.lockedDc ?? null,
          });
        }
      });
    }

    // 3. Auto-place OR update existing graphic props in-place (preserving user-dragged x, y!)
    let placedPropCount = 0;
    if (activeStageMapId && autoPropsToPlace.length > 0 && opts.autoPlaceProps !== false) {
      const propsStore = loadVttPropsStore();
      const nextList = Array.isArray(propsStore[activeStageMapId]) ? [...propsStore[activeStageMapId]] : [];
      autoPropsToPlace.forEach((pr, idx) => {
        const existingIdx = nextList.findIndex(p => p.resourceId === pr.resourceId);
        if (existingIdx >= 0) {
          nextList[existingIdx] = {
            ...nextList[existingIdx],
            title: pr.title,
            message: pr.message,
            dc: pr.dc,
            diceExpr: pr.diceExpr,
            damageType: pr.damageType,
            radiusFt: pr.radiusFt,
            lockedDc: pr.lockedDc,
          };
        } else {
          const col = idx % 4;
          const row = Math.floor(idx / 4);
          const x = Number(Math.min(0.86, Math.max(0.14, 0.30 + col * 0.13)).toFixed(3));
          const y = Number(Math.min(0.82, Math.max(0.18, 0.34 + row * 0.14)).toFixed(3));
          nextList.push({
            ...pr,
            id: `prop_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
            x,
            y,
            hidden: false,
          });
          placedPropCount += 1;
        }
      });
      propsStore[activeStageMapId] = nextList;
      saveVttPropsStore(propsStore);
      notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['props'] });
    }

    // 4. Structured Tactical Plan (combatType, clocks, Init 20 events, themes)
    const ct = payload?.combatType || null;
    const clocks = [];
    const init20Events = [];

    (payload?.hazards || []).forEach(hz => {
      init20Events.push({
        id: `ev_${hz.id}`,
        label: hz.label,
        icon: hz.icon || 'ph-fire',
        color: hz.color || '#ef4444',
        rule: interpolateScale(hz.init20Rule, lv),
        escalation: hz.escalation || '',
      });
      if (hz.id === 'haz_dam_break') {
        clocks.push({ id: `clk_${hz.id}`, label: 'Ruptura de la represa', value: 0, max: 3 });
      }
      if (hz.id === 'haz_iron_throne') {
        clocks.push({ id: `clk_${hz.id}`, label: 'Extracción contrarreloj', value: 0, max: 5 });
      }
    });

    if (ct?.id === 'targeted_strike') {
      clocks.push({ id: 'clk_targeted_strike', label: 'Objetivo clave (huida / alarma / ritual)', value: 0, max: 4 });
    }
    if (ct?.id === 'horde') {
      clocks.push({ id: 'clk_horde_wave', label: 'Llegada de 2a oleada por flanco', value: 0, max: 2 });
    }
    if (ct?.id === 'boss_battle') {
      init20Events.unshift({
        id: 'ev_boss_lair',
        label: 'Acción de Guarida del Jefe',
        icon: 'ph-crown',
        color: '#ef4444',
        rule: 'En Iniciativa 20 el jefe ejecuta una acción ambiental de su guarida para romper la posición del grupo.',
        escalation: 'Al bajar del 50% de PG activa la 2a fase.',
      });
      clocks.push({ id: 'clk_boss_phase2', label: '2a Fase del Jefe (50% PG)', value: 0, max: 2 });
    }

    const tacticalPlan = {
      partyLevel: lv,
      scaling,
      combatType: ct
        ? { id: ct.id, label: ct.label, icon: ct.icon, color: ct.color, objective: ct.objective, tacticTip: ct.tacticTip }
        : null,
      themes: (payload?.themes || []).map(th => ({
        id: th.id,
        label: th.label,
        icon: th.icon,
        color: th.color,
        howToRun: th.howToRun || '',
        counterplay: th.counterplay || '',
      })),
      clocks,
      init20Events,
      updatedAt: Date.now(),
    };

    // 5. Combat Type automated scene mechanics (Ambush hide + checks, Puzzle check)
    let nextChecks = Array.isArray(activeSceneObj.checks) ? [...activeSceneObj.checks] : [];
    let hiddenCount = 0;

    if (ct?.id === 'ambush' && opts.hideAmbushEnemies !== false) {
      if (activeStageMapId) {
        const boards = loadBoardsStore();
        const board = { ...(boards[activeStageMapId] || {}) };
        const byId = new Map((allCreatures || []).map(c => [c.id, c]));
        Object.keys(board).forEach(cid => {
          const c = byId.get(cid);
          if (c && (c.type === 'enemy' || c.type === 'boss') && !board[cid]?.hidden) {
            board[cid] = { ...board[cid], hidden: true };
            hiddenCount += 1;
          }
        });
        if (hiddenCount > 0) {
          boards[activeStageMapId] = board;
          saveBoardsStore(boards);
          notifyVttStoresUpdated({ source: 'sessions', mapId: activeStageMapId, keys: ['boards'] });
        }
      }
      if (!nextChecks.some(ch => ch.tacticalTag === 'ambush_detect')) {
        nextChecks.push({
          id: `chk_${Date.now()}_amb`,
          tacticalTag: 'ambush_detect',
          skill: 'Percepción',
          dc: String(scaling.dc || 12),
          note: 'Detectar enemigos ocultos antes de la emboscada',
          onSuccess: [
            { id: `ef_${Date.now()}_1`, type: 'text', visibility: 'private', text: 'Detectas movimiento en las sombras antes del ataque sorpresa.' },
          ],
          onFailure: [
            { id: `ef_${Date.now()}_2`, type: 'text', visibility: 'public', text: 'Emboscada: los enemigos atacan con ventaja en el primer asalto.' },
          ],
        });
      }
    }

    if (ct?.id === 'puzzle' && opts.addPuzzleCheck !== false && !nextChecks.some(ch => ch.tacticalTag === 'puzzle_clue')) {
      nextChecks.push({
        id: `chk_${Date.now()}_puz`,
        tacticalTag: 'puzzle_clue',
        skill: 'Investigación',
        dc: String(scaling.dc || 12),
        note: 'Descubrir la pista o mecánica clave del combate-puzle',
        onSuccess: [
          { id: `ef_${Date.now()}_3`, type: 'text', visibility: 'public', text: 'Identificas el mecanismo o punto débil del encuentro.' },
        ],
        onFailure: [
          { id: `ef_${Date.now()}_4`, type: 'text', visibility: 'private', text: 'Todavía no logras descifrar el patrón del entorno.' },
        ],
      });
    }

    // 6. Replace previous [Taller Táctico ...] section in DM notes (no stacking duplicates!)
    const summaryLines = [];
    if (ct) summaryLines.push(`Tipo de combate: ${ct.label}`);
    if ((payload?.themes || []).length > 0) summaryLines.push(`Temas tácticos: ${payload.themes.map(t => t.label).join(', ')}`);
    if ((payload?.hazards || []).length > 0) summaryLines.push(`Peligros ambientales: ${payload.hazards.map(h => h.label).join(', ')}`);
    if ((payload?.treats || []).length > 0) summaryLines.push(`Objetos del mapa: ${payload.treats.map(t => t.label).join(', ')}`);
    const header = `[Taller Táctico · Niv. ${lv}]`;
    const blockSummary = `${header}\n${summaryLines.map(l => `- ${l}`).join('\n')}`;
    const cleanedNotes = (activeSceneObj.notes || '')
      .replace(/\n*\[Taller Táctico[^\]]*\][\s\S]*?(?=\n\n(?!- )|$)/g, '')
      .trim();

    onUpdateScene?.(module.id, selected.id, activeSceneObj.id, {
      tacticalPlan,
      checks: nextChecks,
      notes: summaryLines.length > 0
        ? (cleanedNotes ? `${cleanedNotes}\n\n${blockSummary}` : blockSummary)
        : cleanedNotes,
    });

    setStagingRevision(v => v + 1);
    setBlockRightTab('all');

    const details = [];
    if (createdIds.length > 0) details.push(`${createdIds.length} nuevos`);
    if (updatedCount > 0) details.push(`${updatedCount} actualizados`);
    if (placedPropCount > 0) details.push(`${placedPropCount} en mapa`);
    if (hiddenCount > 0) details.push(`${hiddenCount} enemigos ocultos`);
    showSessionToast(`Taller aplicado: ${details.length ? details.join(', ') : 'plan actualizado'}.`);
  };

  const renderPlacementBadge = (isPlaced) => (
    <span
      className={`text-[8.5px] font-bold px-1.5 py-0.2 rounded-full border flex-shrink-0 inline-flex items-center gap-0.5 ${
        isPlaced
          ? 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/50'
          : 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/30'
      }`}
    >
      <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-map-pin'} text-[8px]`} />
      {isPlaced ? 'En mapa' : 'Sin ubicar'}
    </span>
  );

  return (
    <div className="flex flex-col gap-3.5 w-full">
      {/* Compact top Session selector bar (with inline title + Objetivo/Notas toggle) */}
      <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl px-3 py-2 shadow-sm flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {sessions.length > 0 ? (
              <select
                value={selected?.id || ''}
                onChange={e => { setSelectedId(e.target.value); setPickerOpen(false); }}
                className="text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer max-w-[210px]"
              >
                {sessions.map(s => {
                  const status = STATUS_META[s.status] || STATUS_META.planned;
                  return (
                    <option key={s.id} value={s.id}>
                      #{s.sessionNumber} · {s.title || `Sesión ${s.sessionNumber}`} ({status.label})
                    </option>
                  );
                })}
              </select>
            ) : (
              <span className="text-xs text-[#8b6914] italic">Ninguna creada todavía</span>
            )}

            {selected && (
              <input
                type="text"
                value={selected.title || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { title: e.target.value })}
                placeholder="Título del día de juego..."
                className="font-cinzel font-bold text-sm bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] flex-1 min-w-[140px] max-w-[280px] pb-0.5"
              />
            )}

            <button
              type="button"
              onClick={handleAddSession}
              className="text-[11px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-2.5 py-1 rounded-lg hover:bg-[#0f2548] transition-colors flex items-center gap-1 shadow-sm flex-shrink-0"
              title="Crear nueva sesión"
            >
              <i className="ph-bold ph-plus text-xs"></i>
              <span className="hidden sm:inline">Nueva</span>
            </button>
          </div>

          {selected && (
            <div className="flex flex-wrap items-center gap-1.5">
              {sessionToast && (
                <span className="text-[10px] font-bold text-[#1a5c2a] bg-[#1a5c2a]/15 border border-[#1a5c2a]/35 px-2 py-0.5 rounded-lg">
                  {sessionToast}
                </span>
              )}
              {totalEstimatedMin > 0 && (
                <span
                  className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-[#8b6914]/15 text-[#6b4c2a] border border-[#8b6914]/35 flex items-center gap-1"
                  title="Duración estimada sumando todos los bloques de esta sesión"
                >
                  <i className="ph-bold ph-clock text-xs text-[#8b6914]"></i>
                  <span>~{formatDurationTotal(totalEstimatedMin)}</span>
                </span>
              )}
              {pendingBlocksCount > 0 && onCarryOverPendingScenes && (
                <button
                  type="button"
                  onClick={handleCarryOverPending}
                  className="text-[10.5px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#1a3a6b] border border-[#1a3a6b]/35 px-2 py-1 rounded-lg transition-colors flex items-center gap-1"
                  title="Crear la siguiente sesión llevando automáticamente los bloques que quedaron sin jugar"
                >
                  <i className="ph-bold ph-arrow-fat-lines-right text-xs"></i>
                  <span>Pendientes ({pendingBlocksCount})</span>
                </button>
              )}
              <input
                type="date"
                value={selected.date || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { date: e.target.value })}
                className="text-[10.5px] bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1 text-[#6b4c2a] focus:outline-none focus:border-[#d4a84b]"
              />
              <select
                value={selected.status || 'planned'}
                onChange={e => onUpdateSession(module.id, selected.id, { status: e.target.value })}
                className="text-[10.5px] font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
              >
                {SESSION_STATUSES.map(st => (
                  <option key={st.id} value={st.id}>{st.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowSessionNotes(v => !v)}
                className={`text-[10.5px] font-bold px-2 py-1 rounded-lg border transition-colors flex items-center gap-1 ${
                  showSessionNotes
                    ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                    : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                }`}
                title="Mostrar u ocultar objetivo y notas generales de la sesión"
              >
                <i className="ph-bold ph-notebook text-xs"></i>
                <span className="hidden xl:inline">Notas</span>
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(v => !v)}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1 shadow-sm ${
                  drawerOpen
                    ? 'bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]'
                    : 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/45'
                }`}
                title="Mostrar u ocultar el cajón flotante de Recursos de la Sesión"
              >
                <i className="ph-bold ph-package text-xs text-[#8b6914]"></i>
                <span>Recursos ({linkedResources.length + linkedCreatures.length})</span>
              </button>
              {onOpenTacticalSession && (
                <button
                  type="button"
                  onClick={() => {
                    const firstMap = linkedResources.find(r => r.type === 'map') || null;
                    onOpenTacticalSession(selected, firstMap, effectiveActiveSceneId || null);
                  }}
                  className="text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                  title="Abrir el Tablero Táctico precargado con esta sesión"
                >
                  <i className="ph-bold ph-map-trifold text-xs"></i>
                  <span>Abrir en VTT</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRemoveSession(selected.id)}
                className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1 rounded-lg hover:bg-[#7a1c1c]/10"
                title="Eliminar esta sesión"
              >
                <i className="ph-bold ph-trash text-sm"></i>
              </button>
            </div>
          )}
        </div>

        {selected && showSessionNotes && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#8b6914]/20">
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Objetivo o gancho de la sesión
              </label>
              <textarea
                value={selected.objective || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { objective: e.target.value })}
                placeholder="¿Qué debería ocurrir hoy o cuál es el punto de partida?"
                rows={2}
                className="w-full bg-white/70 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
              />
            </div>
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Notas generales de mesa
              </label>
              <textarea
                value={selected.dmNotes || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { dmNotes: e.target.value })}
                placeholder="Decisiones de los jugadores, botín pendiente, recordatorios..."
                rows={2}
                className="w-full bg-white/70 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
              />
            </div>
          </div>
        )}
      </div>

      {!selected ? (
        <div className="bg-[#faf4e8]/60 border border-dashed border-[#8b6914]/30 rounded-xl p-10 text-center">
          <i className="ph-bold ph-calendar-blank text-2xl text-[#8b6914]/50 mb-2 block"></i>
          <p className="text-xs text-[#6b4c2a]">
            Crea tu primera sesión para empezar a armar tus bloques y escenas del día de juego.
          </p>
        </div>
      ) : (
        /* Block-focused planning studio: Flow Graph + floating Session Resources drawer + full-width Active Block */
        <div className="flex flex-col gap-2.5">
          {/* Visual Flow Strip / Diagram of Blocks */}
          <SessionFlowGraph
            scenes={scenes}
            activeSceneId={effectiveActiveSceneId}
            blockStatsById={blockStatsById}
            portalLinksBySceneId={portalLinksBySceneId}
            templates={SCENE_TEMPLATES}
            onSelectScene={(id) => {
              setActiveSceneId(id);
              setDrawingZoneRequest(null);
            }}
            onAddSceneTemplate={(tplId) => handleCreateSceneBlock(tplId)}
            onDuplicateScene={handleDuplicateSceneBlock}
            onMoveScene={(id, dir) => onMoveScene?.(module.id, selected.id, id, dir)}
            onDeleteScene={(id) => onRemoveScene?.(module.id, selected.id, id)}
          />

          {/* FLOATING LEFT DRAWER (memoized so hover highlights never re-render it) */}
          {drawerOpen && (
            <SessionResourcesDrawer
              onClose={() => setDrawerOpen(false)}
              moduleId={module.id}
              sessionId={selected.id}
              paletteTab={paletteTab}
              setPaletteTab={setPaletteTab}
              pickerOpen={pickerOpen}
              setPickerOpen={setPickerOpen}
              paletteSearch={paletteSearch}
              setPaletteSearch={setPaletteSearch}
              charGroupMode={charGroupMode}
              setCharGroupMode={setCharGroupMode}
              charScope={charScope}
              setCharScope={setCharScope}
              openResAccordions={openResAccordions}
              setOpenResAccordions={setOpenResAccordions}
              openCharAccordions={openCharAccordions}
              setOpenCharAccordions={setOpenCharAccordions}
              openFactionAccordions={openFactionAccordions}
              setOpenFactionAccordions={setOpenFactionAccordions}
              toggleAllAccordions={toggleAllAccordions}
              dragOverFactionId={dragOverFactionId}
              setDragOverFactionId={setDragOverFactionId}
              handleDropOnFaction={handleDropOnFaction}
              factions={factions}
              removeFaction={removeFaction}
              getFactionById={getFactionById}
              factionFormMode={factionFormMode}
              setFactionFormMode={setFactionFormMode}
              openNewFactionForm={openNewFactionForm}
              openEditFactionForm={openEditFactionForm}
              handleSaveFactionForm={handleSaveFactionForm}
              facDraftName={facDraftName}
              setFacDraftName={setFacDraftName}
              facDraftColor={facDraftColor}
              setFacDraftColor={setFacDraftColor}
              facDraftIcon={facDraftIcon}
              setFacDraftIcon={setFacDraftIcon}
              facDraftImage={facDraftImage}
              setFacDraftImage={setFacDraftImage}
              setFacImageEditorOpen={setFacImageEditorOpen}
              linkedResources={linkedResources}
              linkedCreatures={linkedCreatures}
              linkableResources={linkableResources}
              allModuleEntities={allModuleEntities}
              filteredPaletteResources={filteredPaletteResources}
              paletteCreatures={paletteCreatures}
              sessionLinkedResourceSet={sessionLinkedResourceSet}
              sessionLinkedCreatureSet={sessionLinkedCreatureSet}
              resourceBlockBadges={resourceBlockBadges}
              creatureBlockBadges={creatureBlockBadges}
              scenes={scenes}
              effectiveActiveSceneId={effectiveActiveSceneId}
              activeSceneIndex={activeSceneIndex}
              blockPickerTarget={blockPickerTarget}
              localThumbs={localThumbs}
              resourceAccordions={RESOURCE_ACCORDIONS}
              creatureAccordions={CREATURE_ACCORDIONS}
              typeMeta={TYPE_META}
              onAddResource={onAddResource}
              setAddModalType={setAddModalType}
              onToggleLinkedResource={onToggleLinkedResource}
              onToggleLinkedCreature={onToggleLinkedCreature}
              handleRemoveFromSession={handleRemoveFromSession}
              handleAssignButtonClick={handleAssignButtonClick}
              handleDragStart={handleDragStart}
              renderInlineBlockPicker={renderInlineBlockPicker}
              setPreviewResourceId={setPreviewResourceId}
              setEditingResourceId={setEditingResourceId}
              onOpenCreatureSheet={onOpenCreatureSheet}
            />
          )}

          {/* RIGHT / CENTER WORKSPACE: Full-width Active Block Planning Studio */}
          <div className="w-full flex flex-col gap-3">
            {/* Modular Scene Blocks List (single active block focus) */}
            {scenes.length === 0 ? (
              <div className="bg-[#faf4e8]/70 border-2 border-dashed border-[#8b6914]/35 rounded-xl p-10 text-center flex flex-col items-center gap-2">
                <i className="ph-bold ph-squares-four text-3xl text-[#8b6914]/50"></i>
                <p className="text-sm font-cinzel font-bold text-[#2c1a0e]">
                  Construye tu sesión por bloques modulares
                </p>
                <p className="text-xs text-[#6b4c2a] max-w-md">
                  Por ejemplo: Bloque 1 &ldquo;La Taberna el Pony Feliz&rdquo; (con su mapa, nota en la puerta, Helga la Tabernera y menú de comida) y Bloque 2 &ldquo;La Plaza Principal&rdquo;.
                </p>
                <div className="flex flex-wrap justify-center gap-1.5 mt-2">
                  {SCENE_TEMPLATES.map(tpl => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleCreateSceneBlock(tpl.id)}
                      className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                    >
                      <i className={`ph-bold ${tpl.icon} text-xs text-[#f2c96d]`}></i>
                      <span>+ {tpl.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                {scenes.filter(sc => sc.id === (activeSceneObj?.id || scenes[0]?.id)).map((sc) => {
                  const idx = scenes.findIndex(x => x.id === sc.id);
                  const isActiveBlock = true;
                  const isDragOver = sc.id === dragOverSceneId;
                  const blockResources = (sc.resourceIds || [])
                    .map(id => linkableResources.find(r => r.id === id))
                    .filter(Boolean);
                  const blockCreatures = (sc.creatureIds || [])
                    .map(id => allCreatures.find(c => c.id === id))
                    .filter(Boolean);

                  const blockMaps = blockResources.filter(r => r.type === 'map');
                  const blockDescriptions = blockResources.filter(r => r.type === 'description');
                  const blockItems = blockResources.filter(r => r.type === 'item');
                  const blockHazards = blockResources.filter(r => r.type === 'hazard');
                  const blockMonsters = blockResources.filter(r => r.type === 'monster');
                  const blockEncounters = blockResources.filter(r => r.type === 'encounter');
                  const isEmptyBlock = blockResources.length === 0 && blockCreatures.length === 0;

                  return (
                    <div
                      key={sc.id}
                      id={`session-block-${sc.id}`}
                      onClick={() => setActiveSceneId(sc.id)}
                      onDragOver={e => { e.preventDefault(); setDragOverSceneId(sc.id); }}
                      onDragLeave={() => setDragOverSceneId(prev => (prev === sc.id ? null : prev))}
                      onDrop={e => handleDropOnScene(e, sc.id)}
                      className={`rounded-xl border-2 transition-all shadow-sm overflow-hidden ${
                        isDragOver
                          ? 'border-[#d4a84b] bg-[#e8d4a8]/40 ring-2 ring-[#d4a84b]/40'
                          : isActiveBlock
                          ? 'border-[#8b6914] bg-[#faf4e8]'
                          : sc.done
                          ? 'border-[#1a5c2a]/35 bg-[#1a5c2a]/5'
                          : 'border-[#8b6914]/30 bg-[#faf4e8]'
                      }`}
                    >
                      {/* Block Header */}
                      <div className="px-3.5 py-2.5 bg-[#f0e6cc]/80 border-b border-[#8b6914]/25 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                          <input
                            type="checkbox"
                            checked={Boolean(sc.done)}
                            onChange={e => onUpdateScene(module.id, selected.id, sc.id, { done: e.target.checked })}
                            onClick={e => e.stopPropagation()}
                            className="accent-[#1a5c2a] cursor-pointer w-4 h-4"
                            title="Marcar bloque como jugado"
                          />
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#3d2512] text-[#f2c96d] flex-shrink-0">
                            #{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={sc.title}
                            onChange={e => onUpdateScene(module.id, selected.id, sc.id, { title: e.target.value })}
                            placeholder="Nombre del bloque (ej. La Taberna el Pony Feliz)..."
                            className={`flex-1 font-cinzel font-bold text-sm bg-transparent focus:outline-none border-b border-transparent focus:border-[#d4a84b] ${
                              sc.done ? 'line-through text-[#6b4c2a]' : 'text-[#2c1a0e]'
                            }`}
                          />
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0 flex-wrap">
                          {/* Duration (min) */}
                          <label
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#faf4e8] border border-[#8b6914]/30 text-[10px] font-bold text-[#6b4c2a]"
                            onClick={e => e.stopPropagation()}
                            title="Duración estimada en minutos"
                          >
                            <i className="ph-bold ph-clock text-[#8b6914]"></i>
                            <input
                              type="number"
                              min="0"
                              max="600"
                              step="5"
                              value={sc.durationMin ?? 45}
                              onChange={e => onUpdateScene(module.id, selected.id, sc.id, { durationMin: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                              className="w-10 bg-transparent text-center focus:outline-none text-[#2c1a0e]"
                            />
                            <span>m</span>
                          </label>

                          {/* Music Mood selector + quick Play */}
                          {musicMoods.length > 0 && (
                            <div
                              className="inline-flex items-center gap-0.5 bg-[#faf4e8] border border-[#8b6914]/30 rounded-md pl-1.5 pr-0.5 py-0.5"
                              onClick={e => e.stopPropagation()}
                            >
                              <i className="ph-bold ph-music-notes text-[#1a5c2a] text-[10px]"></i>
                              <select
                                value={sc.mood || ''}
                                onChange={e => onUpdateScene(module.id, selected.id, sc.id, { mood: e.target.value })}
                                className="text-[10px] font-bold bg-transparent text-[#2c1a0e] focus:outline-none cursor-pointer max-w-[95px]"
                                title="Ambiente musical (Spotify DJ) para este bloque"
                              >
                                <option value="">Sin música</option>
                                {musicMoods.map(m => (
                                  <option key={m.id} value={m.id}>{m.label}</option>
                                ))}
                              </select>
                              {sc.mood && (
                                <button
                                  type="button"
                                  onClick={() => handlePlayMood(sc.mood)}
                                  className="px-1 py-0.2 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] text-[9px]"
                                  title="Reproducir ambiente musical ahora"
                                >
                                  <i className="ph-bold ph-play"></i>
                                </button>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              setTacticalWorkshopOpen(true);
                            }}
                            className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] text-[#f2d08b] border border-[#d4a84b]/60 flex items-center gap-1 shadow-sm"
                            title="Abrir Taller de Encuentros Tácticos para este bloque"
                          >
                            <i className="ph-bold ph-lightning text-xs text-[#d4a84b]"></i>
                            <span>Taller Táctico</span>
                          </button>
                          {(() => {
                            const hostiles = blockCreatures.filter(c => c.type === 'enemy' || c.type === 'boss');
                            const fallbackRows = hostiles.length > 0
                              ? hostiles
                              : blockEncounters.flatMap(enc => (Array.isArray(enc.enemies) ? enc.enemies : []));
                            if (fallbackRows.length === 0) return null;
                            const dmg = evaluateEncounterBudget2024({ players: combatPlayers, enemies: fallbackRows });
                            if (dmg.totalXp <= 0) return null;
                            const pillCls = dmg.tier.tone === 'emerald'
                              ? 'bg-[#14532d]/85 border-[#4ade80]/55 text-[#bbf7d0]'
                              : dmg.tier.tone === 'amber'
                                ? 'bg-[#78350f]/85 border-[#fbbf24]/55 text-[#fde68a]'
                                : dmg.tier.tone === 'orange'
                                  ? 'bg-[#7c2d12]/85 border-[#fb923c]/55 text-[#ffedd5]'
                                  : 'bg-[#7f1d1d]/85 border-[#f87171]/60 text-[#fecaca]';
                            return (
                              <span
                                className={`text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-lg border inline-flex items-center gap-1 ${pillCls}`}
                                title={`Presupuesto XP DMG 2024 (${dmg.partyCount} PJs, sin multiplicadores 2014): Baja ${dmg.budgets.low} · Moderada ${dmg.budgets.moderate} · Alta ${dmg.budgets.high} XP`}
                              >
                                <i className="ph-bold ph-scales text-[10px]"></i>
                                <span>{dmg.tier.label} · {dmg.totalXp.toLocaleString('es-ES')} / {dmg.budgets.high.toLocaleString('es-ES')} XP</span>
                              </span>
                            );
                          })()}
                          {blockMaps.length > 0 && onOpenTacticalSession && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onOpenTacticalSession(selected, blockMaps[0], sc.id);
                              }}
                              className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] flex items-center gap-1"
                              title="Abrir el escenario de este bloque en el VTT"
                            >
                              <i className="ph-bold ph-map-trifold text-xs"></i>
                              <span>VTT</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={e => { e.stopPropagation(); onMoveScene?.(module.id, selected.id, sc.id, -1); }}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Subir bloque"
                          >
                            <i className="ph-bold ph-arrow-up text-xs"></i>
                          </button>
                          <button
                            type="button"
                            disabled={idx === scenes.length - 1}
                            onClick={e => { e.stopPropagation(); onMoveScene?.(module.id, selected.id, sc.id, 1); }}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Bajar bloque"
                          >
                            <i className="ph-bold ph-arrow-down text-xs"></i>
                          </button>
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); onRemoveScene(module.id, selected.id, sc.id); }}
                            className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                            title="Eliminar bloque"
                          >
                            <i className="ph-bold ph-trash text-xs"></i>
                          </button>
                        </div>
                      </div>

                      {/* Active Block Body: spacious full-width 2-column studio */}
                      <div className="p-2.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                        {/* LEFT: Large Interactive Map Staging Planner + Plan Banner + Read-Aloud + DM Notes */}
                        <div className={`${mapExpanded ? 'lg:col-span-12' : 'lg:col-span-8 xl:col-span-9'} flex flex-col gap-2.5 min-w-0`}>
                          {blockMaps.length > 0 ? (
                            <SessionMapPlanner
                              isExpanded={mapExpanded}
                              onToggleExpand={() => setMapExpanded(v => !v)}
                              blockMaps={blockMaps}
                              allModuleMaps={moduleMaps}
                              activeMapId={activeStageMapId}
                              onSelectMapId={setActiveBlockMapId}
                              activeScene={sc}
                              allScenes={scenes}
                              allCreatures={allCreatures}
                              moduleResources={resources}
                              players={combatPlayers}
                              activeModuleId={module.id}
                              highlightedTarget={highlightedTarget}
                              drawingZoneRequest={drawingZoneRequest}
                              onClearDrawingZoneRequest={() => setDrawingZoneRequest(null)}
                              onUpdateResource={onUpdateResource}
                              onUpdateScene={(mid, sid, scid, patch) => onUpdateScene?.(mid, sid, scid, patch)}
                              onOpenCreatureSheet={onOpenCreatureSheet}
                              onOpenInVtt={(m) => onOpenTacticalSession?.(selected, m, sc.id)}
                              onStagingChanged={() => setStagingRevision(v => v + 1)}
                              onAddPortalExitScene={(targetSceneId) => {
                                const cur = Array.isArray(sc.connectedSceneIds) ? sc.connectedSceneIds : [];
                                if (!cur.includes(targetSceneId)) {
                                  onUpdateScene?.(module.id, selected.id, sc.id, {
                                    connectedSceneIds: [...cur, targetSceneId],
                                  });
                                }
                              }}
                              onEnsureInBlock={handleEnsureInBlock}
                              onToast={showSessionToast}
                            />
                          ) : (
                            <div className="rounded-xl border-2 border-dashed border-[#8b6914]/45 bg-[#1a120a]/90 text-[#f2e0b6] p-6 flex flex-col items-center gap-3 text-center">
                              <i className="ph-bold ph-map-trifold text-4xl text-[#d4a84b]/70" />
                              <div>
                                <p className="font-cinzel font-bold text-sm text-[#f2d08b]">
                                  Este bloque todavía no tiene plano asignado
                                </p>
                                <p className="text-xs text-[#c9a96e] mt-0.5 max-w-md">
                                  Elige un plano de tu módulo o sube uno nuevo para posicionar enemigos, objetos, trampas, pruebas, muros y portales directamente aquí.
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAddModalType('map')}
                                  className="px-3 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] text-xs font-black flex items-center gap-1.5 shadow-sm"
                                >
                                  <i className="ph-bold ph-plus-circle" />
                                  Crear / subir plano
                                </button>
                                {moduleMaps.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setMapPickerOpen(v => !v)}
                                    className="px-3 py-1.5 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/55 text-[#f2e0b6] text-xs font-bold flex items-center gap-1.5"
                                  >
                                    <i className="ph-bold ph-images" />
                                    Elegir del módulo ({moduleMaps.length})
                                  </button>
                                )}
                              </div>
                              {mapPickerOpen && moduleMaps.length > 0 && (
                                <div className="w-full max-w-xl grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#8b6914]/30">
                                  {moduleMaps.map(m => {
                                    const tSrc = (m.localImageId && localThumbs[m.localImageId]) || m.imageUrl || '';
                                    return (
                                      <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => {
                                          if (!(selected.linkedResourceIds || []).includes(m.id)) {
                                            onToggleLinkedResource?.(module.id, selected.id, m.id);
                                          }
                                          onToggleSceneResource?.(module.id, selected.id, sc.id, m.id);
                                          setMapPickerOpen(false);
                                          showSessionToast(`Plano "${m.title || 'Mapa'}" asignado al bloque.`);
                                        }}
                                        className="rounded-lg overflow-hidden border border-[#8b6914]/45 hover:border-[#f2c96d] bg-[#120b05] text-left transition-colors"
                                      >
                                        {tSrc ? (
                                          <img src={tSrc} alt={m.title} className="w-full h-20 object-cover" />
                                        ) : (
                                          <div className="w-full h-20 flex items-center justify-center text-[#8b6914]">
                                            <i className="ph-bold ph-map-trifold text-xl" />
                                          </div>
                                        )}
                                        <div className="px-2 py-1 text-[10.5px] font-bold truncate text-[#f2e0b6]">
                                          {m.title || 'Mapa'}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Tactical Encounter Plan Banner (Ambush bar, Clocks, Init 20, Themes) */}
                          {sc.tacticalPlan && (
                            <TacticalPlanBanner
                              plan={sc.tacticalPlan}
                              ambushStats={ambushStats}
                              unplacedEnemyCount={unplacedEnemyCount}
                              hasMap={Boolean(activeStageMapId)}
                              onPlaceHiddenEnemies={() => handlePlaceMissingCreatures(true)}
                              onToggleHideEnemies={() => handleSetAmbushEnemiesHidden(true)}
                              onRevealAllEnemies={() => handleSetAmbushEnemiesHidden(false)}
                              onUpdatePlan={(nextPlan) => onUpdateScene?.(module.id, selected.id, sc.id, { tacticalPlan: nextPlan })}
                              onClearPlan={() => onUpdateScene?.(module.id, selected.id, sc.id, { tacticalPlan: null })}
                              onOpenWorkshop={() => setTacticalWorkshopOpen(true)}
                              onSendLogEntry={onSendLogEntry}
                            />
                          )}
                        </div>

                        {/* RIGHT: Sleek Tabbed Elements Panel (hidden when map is expanded) */}
                        {!mapExpanded && (
                        <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-2 min-w-0 lg:max-h-[78vh] lg:overflow-y-auto lg:pr-1 custom-scrollbar">
                          {/* Element Category Tabs + Sin ubicar filter */}
                          <div className="sticky top-0 z-10 bg-[#faf4e8]/95 backdrop-blur-sm pb-1.5 border-b border-[#8b6914]/25 flex flex-col gap-1.5">
                            <div className="flex flex-wrap gap-1">
                              {[
                                { id: 'all',    label: 'Todo' },
                                { id: 'chars',  label: `PJ/PNJ (${blockCreatures.length})` },
                                { id: 'items',  label: `Obj. (${blockItems.length})` },
                                { id: 'clues',  label: `Pistas (${blockDescriptions.length})` },
                                { id: 'checks', label: `CDs (${blockHazards.length + (sc.checks || []).length})` },
                                { id: 'script', label: 'Guion' },
                                { id: 'exits',  label: 'Salidas' },
                              ].map(tab => (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() => setBlockRightTab(tab.id)}
                                  className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ${
                                    blockRightTab === tab.id
                                      ? 'bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]'
                                      : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                  }`}
                                >
                                  {tab.label}
                                </button>
                              ))}
                            </div>
                            {activeStageMapId && activeBlockStats && activeBlockStats.total > activeBlockStats.placed && (
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setOnlyUnplaced(v => !v)}
                                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                                    onlyUnplaced
                                      ? 'bg-[#7a1c1c] text-[#fee2e2] border-[#ef4444]/60'
                                      : 'bg-[#faf4e8] text-[#7a1c1c] border-[#7a1c1c]/35 hover:bg-[#7a1c1c]/10'
                                  }`}
                                >
                                  <i className="ph-bold ph-map-pin-line text-[9px]" />
                                  Sin ubicar ({activeBlockStats.total - activeBlockStats.placed})
                                </button>
                                {onlyUnplaced && (
                                  <button
                                    type="button"
                                    onClick={() => setOnlyUnplaced(false)}
                                    className="text-[9.5px] font-bold text-[#6b4c2a] hover:underline"
                                  >
                                    Ver todos
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Guion / Read-Aloud & DM Notes tab right beside the map (no vertical scroll needed!) */}
                          {blockRightTab === 'script' && (
                            <div className="flex flex-col gap-2.5">
                              <div className="rounded-lg bg-[#f5ead4] border border-[#8b6914]/35 border-l-4 border-l-[#8b6914] p-2.5 flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[9.5px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                                    <i className="ph-bold ph-megaphone text-[#8b6914]"></i>
                                    Leer en voz alta
                                  </span>
                                  {onSendLogEntry && (sc.readAloud || '').trim() && (
                                    <button
                                      type="button"
                                      onClick={e => { e.stopPropagation(); handleSendReadAloud(sc); }}
                                      className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex items-center gap-1"
                                    >
                                      <i className="ph-bold ph-paper-plane-tilt text-[9px]"></i>
                                      <span>Al Chat</span>
                                    </button>
                                  )}
                                </div>
                                <textarea
                                  value={sc.readAloud || ''}
                                  onChange={e => onUpdateScene(module.id, selected.id, sc.id, { readAloud: e.target.value })}
                                  placeholder="Lo que describes a los jugadores al entrar..."
                                  rows={6}
                                  className="w-full text-xs italic bg-transparent text-[#2c1a0e] focus:outline-none custom-scrollbar"
                                />
                              </div>
                              <div className="rounded-lg bg-white/80 border border-[#8b6914]/30 p-2.5 flex flex-col gap-1.5">
                                <span className="text-[9.5px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                                  <i className="ph-bold ph-lock-simple text-[#8b6914]"></i>
                                  Notas privadas del DM
                                </span>
                                <textarea
                                  value={sc.notes || ''}
                                  onChange={e => onUpdateScene(module.id, selected.id, sc.id, { notes: e.target.value })}
                                  placeholder="Secretos, consecuencias, resumen del Taller Táctico..."
                                  rows={10}
                                  className="w-full text-xs bg-transparent text-[#2c1a0e] focus:outline-none custom-scrollbar"
                                />
                              </div>
                            </div>
                          )}
                          {blockMaps.length > 0 && (
                            <p className="text-[10px] text-[#6b4c2a] italic -mt-1 flex items-center gap-1">
                              <i className="ph-bold ph-hand-grabbing text-[#8b6914]" />
                              Arrastra cualquier tarjeta al plano o usa <strong>+ Al mapa</strong>.
                            </p>
                          )}

                          {isEmptyBlock ? (
                            <div className="border border-dashed border-[#8b6914]/35 rounded-lg p-4 text-center text-[11px] text-[#8b6914] flex flex-col items-center gap-2">
                              <span>Este bloque aún no tiene personajes, objetos ni pistas.</span>
                              <button
                                type="button"
                                onClick={() => setDrawerOpen(true)}
                                className="px-2.5 py-1 rounded-lg bg-[#1a3a6b] text-[#f2e0b6] text-[10.5px] font-bold"
                              >
                                Abrir Recursos de Sesión
                              </button>
                            </div>
                          ) : null}

                          <div className="flex flex-col gap-3">
                            {/* Personajes en esta escena */}
                            {blockCreatures.length > 0 && (blockRightTab === 'all' || blockRightTab === 'chars') && (() => {
                              const unplacedCrs = blockCreatures.filter(c => !activeBlockStats?.placedCreatureIds?.has(c.id));
                              const visibleCrs = onlyUnplaced ? unplacedCrs : blockCreatures;
                              if (visibleCrs.length === 0) return null;
                              return (
                              <div className="space-y-2 pt-1 border-t border-[#8b6914]/15">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                                    <i className="ph-bold ph-users text-[#8b6914] text-xs"></i>
                                    <span>Personajes presentes ({visibleCrs.length})</span>
                                  </div>
                                  {activeStageMapId && unplacedCrs.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handlePlaceMissingCreatures(false)}
                                      className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#dcfce7] inline-flex items-center gap-1"
                                      title="Ubicar todos los personajes del bloque que aún no están en el mapa"
                                    >
                                      <i className="ph-bold ph-map-pin-plus text-[9px]" />
                                      Ubicar faltantes ({unplacedCrs.length})
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                  {visibleCrs.map(c => {
                                    const roleMeta = CREATURE_ROLE_META[c.type] || CREATURE_ROLE_META.neutral;
                                    const initials = (c.name || '?').slice(0, 2).toUpperCase();
                                    const merchantStock = c.isMerchant ? getCreatureForSaleItems(c) : [];
                                    const shopKey = `${sc.id}_${c.id}`;
                                    const isShopOpen = openMerchantShopKey === shopKey;
                                    const isPlaced = Boolean(activeBlockStats?.placedCreatureIds?.has(c.id));
                                    return (
                                      <div
                                        key={c.id}
                                        {...makeStageDragProps('creature', c.id)}
                                        className="flex flex-col gap-1.5 px-2.5 py-2 rounded-xl bg-[#f0e6cc]/65 border border-[#8b6914]/35 hover:border-[#d4a84b] cursor-grab active:cursor-grabbing transition-colors"
                                      >
                                      <div className="flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() => onOpenCreatureSheet?.(c.id)}
                                          className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-[#1a3a6b]"
                                          title="Abrir ficha completa"
                                        >
                                          {c.token ? (
                                            <TokenAvatar
                                              token={c.token}
                                              tokenFrame={c.tokenFrame}
                                              tokenMode={c.tokenMode}
                                              creatureType={c.type}
                                              name={c.name}
                                              size="sm"
                                            />
                                          ) : (
                                            <span className="w-7 h-7 rounded-full bg-[#3d2512] text-[#f2e0b6] text-[10px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                              {initials}
                                            </span>
                                          )}
                                          <div className="min-w-0 flex-1">
                                            <div className="text-xs font-bold text-[#2c1a0e] truncate">{c.name}</div>
                                            <span className={`inline-block mt-0.5 text-[8.5px] font-bold px-1.5 py-0.2 rounded-full border ${roleMeta.cls}`}>
                                              {roleMeta.label}
                                            </span>
                                          </div>
                                        </button>
                                        <div className="flex items-center gap-1 flex-shrink-0">
                                          {c.isMerchant && (
                                            <button
                                              type="button"
                                              onClick={() => setOpenMerchantShopKey(isShopOpen ? null : shopKey)}
                                              className={`text-[9.5px] font-bold px-2 py-1 rounded-lg border inline-flex items-center gap-1 transition-colors ${
                                                isShopOpen
                                                  ? 'bg-[#8b6914] text-white border-[#8b6914]'
                                                  : 'bg-[#d4a84b]/20 hover:bg-[#d4a84b]/35 text-[#5c3a00] border-[#8b6914]/45'
                                              }`}
                                              title={merchantStock.length > 0 ? 'Ver tienda de este mercader' : 'Mercader sin artículos configurados aún (configúralos en su Perfil)'}
                                            >
                                              <i className="ph-bold ph-storefront text-[11px]"></i>
                                              <span>{merchantStock.length > 0 ? `Tienda (${merchantStock.length})` : 'Mercader'}</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => onToggleSceneCreature?.(module.id, selected.id, sc.id, c.id)}
                                            className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                                            title="Quitar personaje de este bloque"
                                          >
                                            <i className="ph-bold ph-x text-xs"></i>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#8b6914]/15">
                                        {renderPlacementBadge(isPlaced)}
                                        {activeStageMapId && !isPlaced && (
                                          <button
                                            type="button"
                                            onClick={() => handleStageToMap('creature', c.id)}
                                            className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#dcfce7]"
                                          >
                                            + Al mapa
                                          </button>
                                        )}
                                      </div>
                                      </div>
                                    );
                                  })}
                                </div>
                                {blockCreatures.map(c => {
                                  const shopKey = `${sc.id}_${c.id}`;
                                  if (openMerchantShopKey !== shopKey || !c.isMerchant) return null;
                                  const stock = getCreatureForSaleItems(c);
                                  return (
                                    <div key={`shop_${c.id}`} className="mt-1.5 p-2.5 rounded-xl bg-[#f0e6cc]/80 border border-[#8b6914]/40 space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="text-[10px] font-bold uppercase text-[#5c3a00] flex items-center gap-1.5">
                                          <i className="ph-bold ph-storefront text-[#8b6914]"></i>
                                          <span>Tienda de {c.name}</span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => onOpenCreatureSheet?.(c.id, 'perfil')}
                                          className="text-[10px] font-bold text-[#1a3a6b] hover:underline"
                                        >
                                          Editar tienda / regateo
                                        </button>
                                      </div>
                                      {c.haggleNote && (
                                        <p className="text-[10.5px] italic text-[#6b4c2a]">
                                          Actitud: {c.haggleNote}
                                        </p>
                                      )}
                                      {stock.length === 0 ? (
                                        <p className="text-[10.5px] italic text-[#8b6914]">
                                          Este mercader todavía no tiene artículos. Abre su ficha (Perfil) para añadirle ítems.
                                        </p>
                                      ) : (
                                        <div className="flex flex-wrap gap-1.5">
                                          {stock.map(item => (
                                            <button
                                              key={item.id}
                                              type="button"
                                              onClick={() => {
                                                setGiveItemMerchantId(c.id);
                                                setGiveItemResource({
                                                  id: item.id,
                                                  title: item.title,
                                                  price: item.price || item.subtitle || '',
                                                  subtitle: item.subtitle || item.price || '',
                                                  content: item.content || item.description || '',
                                                  description: item.description || item.content || '',
                                                  itemCategory: item.itemCategory || item.category || '',
                                                  rarity: item.rarity || '',
                                                  icon: item.icon || '',
                                                });
                                              }}
                                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#2e6b3e] hover:text-white border border-[#8b6914]/35 text-xs text-[#2c1a0e] transition-colors"
                                              title="Vender, regatear o entregar este artículo"
                                            >
                                              <span className="w-4 h-4 rounded bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                                <ItemRpgIcon item={item} size={11} />
                                              </span>
                                              <span className="font-semibold">{item.title}</span>
                                              {(Number(item.quantity) || 1) > 1 && (
                                                <span className="text-[9.5px] font-bold opacity-80">×{item.quantity}</span>
                                              )}
                                              {(item.price || item.subtitle) && (
                                                <span className="text-[10px] font-bold opacity-80">
                                                  {item.price || item.subtitle}
                                                </span>
                                              )}
                                            </button>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                              );
                            })()}

                            {/* Peligros y Trampas (DMG 2024) */}
                            {blockHazards.length > 0 && (blockRightTab === 'all' || blockRightTab === 'checks') && (
                              <div className="space-y-1.5">
                                <div className="text-[9.5px] uppercase font-bold text-[#9b1c1c] flex items-center gap-1">
                                  <i className="ph-bold ph-warning-octagon"></i>
                                  <span>Peligros y Trampas ({blockHazards.length})</span>
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                  {blockHazards.filter(hz => !onlyUnplaced || !(activeBlockStats?.placedHazardIds?.has(hz.id) || activeBlockStats?.placedResourceIds?.has(hz.id))).map(hz => {
                                    const isPlaced = Boolean(activeBlockStats?.placedHazardIds?.has(hz.id) || activeBlockStats?.placedResourceIds?.has(hz.id));
                                    return (
                                    <div
                                      key={hz.id}
                                      {...makeStageDragProps('hazard', hz.id)}
                                      className="p-2.5 rounded-lg bg-[#7a1c1c]/8 border border-[#9b1c1c]/35 hover:border-[#ef4444] cursor-grab active:cursor-grabbing flex flex-col gap-1"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewResourceId(hz.id)}
                                          className="flex items-center gap-2 min-w-0 font-bold text-xs text-[#2c1a0e] hover:text-[#9b1c1c] text-left"
                                        >
                                          {hz.tacticalPropKind && VTT_PROP_MAP.has(hz.tacticalPropKind) && (
                                            <span className="w-8 h-8 rounded-lg bg-[#1a120a] p-0.5 border border-[#8b6914]/50 flex items-center justify-center flex-shrink-0 shadow-sm">
                                              <img
                                                src={VTT_PROP_MAP.get(hz.tacticalPropKind).iconUrl}
                                                alt=""
                                                className="vtt-prop-icon w-full h-full object-contain"
                                              />
                                            </span>
                                          )}
                                          <span className="truncate">{hz.title || 'Peligro / Trampa'}</span>
                                          {hz.tacticalPropKind && VTT_PROP_MAP.has(hz.tacticalPropKind) && (
                                            <span className="text-[8px] px-1 py-0.2 rounded bg-[#d4a84b]/25 border border-[#8b6914]/45 text-[#5c3317] flex-shrink-0">
                                              Prop gráfico
                                            </span>
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onToggleSceneResource?.(module.id, selected.id, sc.id, hz.id)}
                                          className="text-[#a08060] hover:text-[#7a1c1c]"
                                          title="Quitar de este bloque"
                                        >
                                          <i className="ph-bold ph-x text-xs"></i>
                                        </button>
                                      </div>
                                      <div className="flex flex-wrap gap-1 text-[9.5px] font-bold">
                                        {hz.detectDc && (
                                          <span className="px-1.5 py-0.5 rounded bg-[#faf4e8] border border-[#9b1c1c]/30 text-[#9b1c1c]">
                                            Detectar CD {hz.detectDc}
                                          </span>
                                        )}
                                        {hz.disarmDc && (
                                          <span className="px-1.5 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 text-[#6b4c2a]">
                                            Desarme/Salv. {hz.disarmDc}
                                          </span>
                                        )}
                                        {hz.damageOrEffect && (
                                          <span className="px-1.5 py-0.5 rounded bg-[#9b1c1c]/15 text-[#7a1c1c]">
                                            {hz.damageOrEffect}
                                          </span>
                                        )}
                                      </div>
                                      {hz.content && (
                                        <p className="text-[10.5px] text-[#6b4c2a] line-clamp-2">{hz.content}</p>
                                      )}
                                      <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-[#9b1c1c]/20">
                                        {renderPlacementBadge(isPlaced)}
                                        {activeStageMapId && (
                                          <div className="flex items-center gap-1">
                                            {!isPlaced && (
                                              <button
                                                type="button"
                                                onClick={() => handleStageToMap('hazard', hz.id)}
                                                className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#5f1414] text-white"
                                              >
                                                + Al mapa
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => setDrawingZoneRequest({ zoneType: 'hazard', shape: 'circle', hazardResource: hz })}
                                              className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#9b1c1c]/40 text-[#9b1c1c]"
                                              title="Dibujar círculo rojo en el mapa"
                                            >
                                              ◯
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setDrawingZoneRequest({ zoneType: 'hazard', shape: 'rect', hazardResource: hz })}
                                              className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#9b1c1c]/40 text-[#9b1c1c]"
                                              title="Dibujar cuadrado rojo en el mapa"
                                            >
                                              □
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setDrawingZoneRequest({ zoneType: 'hazard', shape: 'freehand', hazardResource: hz })}
                                              className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#9b1c1c]/40 text-[#9b1c1c]"
                                              title="Dibujar forma libre roja en el mapa"
                                            >
                                              ✎
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Descripciones / Notas / Pistas */}
                            {blockDescriptions.length > 0 && (blockRightTab === 'all' || blockRightTab === 'clues') && (
                              <div className="space-y-1.5">
                                <div className="text-[9.5px] uppercase font-bold text-[#6b4c2a] flex items-center gap-1">
                                  <i className="ph-bold ph-scroll text-[#1a3a6b]"></i>
                                  <span>Descripciones y Pistas ({blockDescriptions.length})</span>
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                  {blockDescriptions.filter(d => !onlyUnplaced || !activeBlockStats?.placedResourceIds?.has(d.id)).map(d => {
                                    const liveCount = sessionActive
                                      ? (sessionSharedResources?.[d.id]?.targetCreatureIds?.length || 0)
                                      : 0;
                                    const isPlaced = Boolean(activeBlockStats?.placedResourceIds?.has(d.id));
                                    return (
                                      <div
                                        key={d.id}
                                        {...makeStageDragProps('description', d.id)}
                                        className="bg-[#f0e6cc]/65 border border-[#8b6914]/35 hover:border-[#d4a84b] cursor-grab active:cursor-grabbing rounded-lg p-2 flex flex-col gap-1.5"
                                      >
                                      <div className="flex items-start justify-between gap-2">
                                        <div
                                          className="flex-1 min-w-0 cursor-pointer"
                                          onClick={() => setPreviewResourceId(d.id)}
                                        >
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                                              {d.title || 'Sin título'}
                                            </span>
                                            {liveCount > 0 && (
                                              <span className="w-2 h-2 rounded-full bg-[#22c55e] flex-shrink-0" title="En celular"></span>
                                            )}
                                          </div>
                                          {d.content && (
                                            <p className="text-[10px] text-[#6b4c2a] line-clamp-1 mt-0.5">
                                              {d.content}
                                            </p>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-0.5 flex-shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewResourceId(d.id)}
                                            className="text-[10px] font-bold text-[#1a3a6b] hover:underline px-1"
                                            title="Ver o enviar a celulares"
                                          >
                                            <i className="ph-bold ph-paper-plane-tilt"></i>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onToggleSceneResource?.(module.id, selected.id, sc.id, d.id)}
                                            className="text-[#a08060] hover:text-[#7a1c1c] p-0.5"
                                          >
                                            <i className="ph-bold ph-x text-[10px]"></i>
                                          </button>
                                        </div>
                                      </div>
                                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#8b6914]/15">
                                        {renderPlacementBadge(isPlaced)}
                                        {activeStageMapId && !isPlaced && (
                                          <button
                                            type="button"
                                            onClick={() => handleStageToMap('description', d.id)}
                                            className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6]"
                                          >
                                            + Al mapa
                                          </button>
                                        )}
                                      </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Objetos y Tesoros (con agrupación en contenedores, sin botones de venta/entrega) */}
                            {(blockItems.length > 0 || (sc.containers || []).length > 0) && (blockRightTab === 'all' || blockRightTab === 'items') && (() => {
                              const sceneContainers = Array.isArray(sc.containers) ? sc.containers : [];
                              const groupedItemIdSet = new Set();
                              const usedAsContainerResSet = new Set();
                              sceneContainers.forEach(c => {
                                (c.itemIds || []).forEach(id => groupedItemIdSet.add(id));
                                if (c.containerResourceId) usedAsContainerResSet.add(c.containerResourceId);
                              });
                              const looseItems = blockItems.filter(it => !groupedItemIdSet.has(it.id) && !usedAsContainerResSet.has(it.id));

                              return (
                                <div className="space-y-2.5 pt-1 border-t border-[#8b6914]/15">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                                      <i className="ph-bold ph-backpack text-[#8b6914] text-xs"></i>
                                      <span>Objetos y Tesoros ({blockItems.length})</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => openNewContainerModal(sc)}
                                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/40 inline-flex items-center gap-1 transition-colors"
                                      title="Agrupar objetos de esta escena dentro de un contenedor (cofre, ropero, bolsa...)"
                                    >
                                      <i className="ph-bold ph-package text-xs text-[#8b6914]"></i>
                                      <span>Agrupar en contenedor</span>
                                    </button>
                                  </div>

                                  {/* Contenedores de esta escena */}
                                  {sceneContainers.length > 0 && (
                                    <div className="space-y-2">
                                      {sceneContainers.map(ctr => {
                                        const contained = (ctr.itemIds || [])
                                          .map(id => blockItems.find(it => it.id === id) || resources.find(r => r.id === id))
                                          .filter(Boolean);
                                        const totalWeight = contained.reduce((sum, it) => sum + (Number(it.weight) || 0), 0);
                                        const maxSlots = ctr.maxSlots !== '' && ctr.maxSlots !== undefined ? Number(ctr.maxSlots) : null;
                                        const maxWeight = ctr.maxWeight !== '' && ctr.maxWeight !== undefined ? Number(ctr.maxWeight) : null;
                                        const overSlots = maxSlots !== null && contained.length > maxSlots;
                                        const overWeight = maxWeight !== null && totalWeight > maxWeight;

                                        return (
                                          <div
                                            key={ctr.id}
                                            {...makeStageDragProps('container', ctr.id)}
                                            className="rounded-xl border border-[#8b6914]/45 hover:border-[#d4a84b] bg-[#f0e6cc]/45 overflow-hidden cursor-grab active:cursor-grabbing"
                                          >
                                            <div className="px-3 py-2 bg-[#f0e6cc]/65 border-b border-[#8b6914]/25 flex items-center justify-between gap-2 flex-wrap">
                                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                                <span className="w-6 h-6 rounded-lg bg-[#3d2512] text-[#f2c96d] inline-flex items-center justify-center flex-shrink-0">
                                                  <i className="ph-bold ph-package text-xs"></i>
                                                </span>
                                                <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                                                  {ctr.title || 'Contenedor'}
                                                </span>
                                                <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border ${
                                                  overSlots
                                                    ? 'bg-[#7a1c1c]/15 text-[#9b1c1c] border-[#9b1c1c]/40'
                                                    : 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/30'
                                                }`}>
                                                  {contained.length}{maxSlots !== null ? ` / ${maxSlots}` : ''} esp.
                                                </span>
                                                {(maxWeight !== null || totalWeight > 0) && (
                                                  <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border ${
                                                    overWeight
                                                      ? 'bg-[#7a1c1c]/15 text-[#9b1c1c] border-[#9b1c1c]/40'
                                                      : 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/30'
                                                  }`}>
                                                    {totalWeight}{maxWeight !== null ? ` / ${maxWeight}` : ''} lb
                                                  </span>
                                                )}
                                              </div>
                                              <div className="flex items-center gap-1 flex-shrink-0">
                                                {renderPlacementBadge(Boolean(activeBlockStats?.placedContainerIds?.has(ctr.id)))}
                                                {activeStageMapId && !activeBlockStats?.placedContainerIds?.has(ctr.id) && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleStageToMap('container', ctr.id)}
                                                    className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a] text-[#dcfce7]"
                                                  >
                                                    + Mapa
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => openEditContainerModal(sc, ctr)}
                                                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/35 inline-flex items-center gap-1"
                                                  title="Editar contenedor o agregar/quitar objetos"
                                                >
                                                  <i className="ph-bold ph-pencil-simple text-[10px]"></i>
                                                  <span>Editar</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteContainer(sc, ctr.id)}
                                                  className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                                  title="Desagrupar contenedor (los objetos quedan sueltos en la escena)"
                                                >
                                                  <i className="ph-bold ph-trash text-xs"></i>
                                                </button>
                                              </div>
                                            </div>

                                            <div className="p-2">
                                              {contained.length === 0 ? (
                                                <p className="text-[10.5px] italic text-[#8b6914] px-1">
                                                  Contenedor vacío. Pulsa <strong>Editar</strong> para meter objetos de la escena.
                                                </p>
                                              ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                  {contained.map(it => (
                                                    <div
                                                      key={it.id}
                                                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/25"
                                                    >
                                                      <button
                                                        type="button"
                                                        onClick={() => setPreviewResourceId(it.id)}
                                                        className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-[#1a3a6b]"
                                                      >
                                                        <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                                          <ItemRpgIcon item={it} size={12} />
                                                        </span>
                                                        <div className="min-w-0 flex-1">
                                                          <div className="text-[11px] font-bold text-[#2c1a0e] truncate">
                                                            {it.title || 'Objeto'}
                                                          </div>
                                                          <div className="text-[9.5px] text-[#8b6914] flex items-center gap-1.5">
                                                            {it.price && <span>{it.price}</span>}
                                                            {Number(it.weight) > 0 && <span>{it.weight} lb</span>}
                                                          </div>
                                                        </div>
                                                      </button>
                                                      <button
                                                        type="button"
                                                        onClick={() => handleRemoveItemFromContainer(sc, ctr.id, it.id)}
                                                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded text-[#8b6914] hover:text-[#7a1c1c] hover:bg-[#7a1c1c]/10"
                                                        title="Sacar de este contenedor"
                                                      >
                                                        Sacar
                                                      </button>
                                                    </div>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  {/* Objetos sueltos (no agrupados en contenedor) */}
                                  {looseItems.length > 0 && (
                                    <div className="grid grid-cols-1 gap-2">
                                      {looseItems.filter(it => !onlyUnplaced || !activeBlockStats?.placedResourceIds?.has(it.id)).map(it => {
                                        const isPlaced = Boolean(activeBlockStats?.placedResourceIds?.has(it.id));
                                        return (
                                        <div
                                          key={it.id}
                                          {...makeStageDragProps('item', it.id)}
                                          className="flex flex-col gap-1.5 px-2.5 py-2 rounded-xl bg-[#f0e6cc]/65 border border-[#8b6914]/35 hover:border-[#d4a84b] cursor-grab active:cursor-grabbing transition-colors"
                                        >
                                        <div className="flex items-center justify-between gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewResourceId(it.id)}
                                            className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-[#1a3a6b]"
                                          >
                                            {it.tacticalPropKind && VTT_PROP_MAP.has(it.tacticalPropKind) ? (
                                              <span className="w-8 h-8 rounded-lg bg-[#1a120a] p-0.5 border border-[#8b6914]/50 flex items-center justify-center flex-shrink-0 shadow-sm">
                                                <img
                                                  src={VTT_PROP_MAP.get(it.tacticalPropKind).iconUrl}
                                                  alt=""
                                                  className="vtt-prop-icon w-full h-full object-contain"
                                                />
                                              </span>
                                            ) : (
                                              <span className="w-6 h-6 rounded-lg bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                                <ItemRpgIcon item={it} size={14} />
                                              </span>
                                            )}
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-bold text-[#2c1a0e] truncate flex items-center gap-1.5">
                                                <span className="truncate">{it.title || 'Objeto'}</span>
                                                {it.tacticalPropKind && VTT_PROP_MAP.has(it.tacticalPropKind) && (
                                                  <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35 flex-shrink-0">
                                                    Prop gráfico
                                                  </span>
                                                )}
                                                {it.isContainer && (
                                                  <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/20 text-[#6b4c2a] border border-[#8b6914]/35 flex-shrink-0">
                                                    Contenedor
                                                  </span>
                                                )}
                                              </div>
                                              <div className="flex items-center gap-2 text-[10px] font-bold text-[#8b6914]">
                                                {it.price && <span>{it.price}</span>}
                                                {Number(it.weight) > 0 && <span>{it.weight} lb</span>}
                                                {it.isContainer && (it.containerSlots || it.containerMaxWeight) && (
                                                  <span className="font-normal text-[#6b4c2a]">
                                                    {[
                                                      it.containerSlots ? `${it.containerSlots} esp.` : '',
                                                      it.containerMaxWeight ? `máx ${it.containerMaxWeight} lb` : '',
                                                    ].filter(Boolean).join(' · ')}
                                                  </span>
                                                )}
                                              </div>
                                            </div>
                                          </button>
                                          <div className="flex items-center gap-1 flex-shrink-0">
                                            {it.isContainer && (
                                              <button
                                                type="button"
                                                onClick={() => openNewContainerModal(sc, it)}
                                                className="text-[9.5px] font-bold px-2 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/35 inline-flex items-center gap-1"
                                                title="Usar este objeto como contenedor para agrupar otros ítems"
                                              >
                                                <i className="ph-bold ph-package text-[11px]"></i>
                                                <span>Llenar</span>
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => onToggleSceneResource?.(module.id, selected.id, sc.id, it.id)}
                                              className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                                              title="Quitar de este bloque"
                                            >
                                              <i className="ph-bold ph-x text-xs"></i>
                                            </button>
                                          </div>
                                        </div>
                                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#8b6914]/15">
                                          {renderPlacementBadge(isPlaced)}
                                          {activeStageMapId && !isPlaced && (
                                            <button
                                              type="button"
                                              onClick={() => handleStageToMap('item', it.id)}
                                              className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#8b6914] hover:bg-[#6b4c2a] text-[#faf4e8]"
                                            >
                                              + Al mapa
                                            </button>
                                          )}
                                        </div>
                                        </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Monstruos y Encuentros */}
                            {(blockMonsters.length > 0 || blockEncounters.length > 0) && blockRightTab === 'all' && (
                              <div className="space-y-1.5">
                                <div className="text-[9.5px] uppercase font-bold text-[#7a1c1c] flex items-center gap-1">
                                  <i className="ph-bold ph-swords"></i>
                                  <span>Monstruos y Encuentros ({blockMonsters.length + blockEncounters.length})</span>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {[...blockMonsters, ...blockEncounters].map(m => (
                                    <div
                                      key={m.id}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#7a1c1c]/10 border border-[#7a1c1c]/30 text-xs"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => setPreviewResourceId(m.id)}
                                        className="font-semibold text-[#2c1a0e] hover:text-[#7a1c1c] flex items-center gap-1"
                                      >
                                        <i className={`ph-bold ${m.type === 'monster' ? 'ph-skull' : 'ph-swords'} text-[#7a1c1c]`}></i>
                                        <span>{m.title || 'Sin título'}</span>
                                        {m.cr && <span className="text-[10px] text-[#7a1c1c]">(VD {m.cr})</span>}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onToggleSceneResource?.(module.id, selected.id, sc.id, m.id)}
                                        className="text-[#a08060] hover:text-[#7a1c1c]"
                                      >
                                        <i className="ph-bold ph-x text-[10px]"></i>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>

                        {/* Skill Checks / CDs */}
                        {(blockRightTab === 'all' || blockRightTab === 'checks') && (
                        <div className="flex flex-col gap-1.5 pt-1 border-t border-[#8b6914]/20" onClick={e => e.stopPropagation()}>
                          <div className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                            <i className="ph-bold ph-dice-twenty text-[#8b6914]"></i>
                            <span>Pruebas y CDs rápidas</span>
                          </div>
                          {(sc.checks || []).length > 0 && (
                            <div className="space-y-1.5">
                              {(sc.checks || []).filter(ch => !onlyUnplaced || !activeBlockStats?.placedCheckIds?.has(ch.id)).map(ch => {
                                const checkKey = `${sc.id}_${ch.id}`;
                                const isExpanded = expandedCheckKey === checkKey;
                                const totalEffects = (ch.onSuccess?.length || 0) + (ch.onFailure?.length || 0);
                                const isCheckPlaced = Boolean(activeBlockStats?.placedCheckIds?.has(ch.id));
                                return (
                                  <div
                                    key={ch.id}
                                    {...makeStageDragProps('check', ch.id)}
                                    className="rounded-xl bg-[#f0e6cc]/65 border border-[#8b6914]/35 hover:border-[#38bdf8] cursor-grab active:cursor-grabbing px-2.5 py-1.5 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <div className="flex items-center gap-1.5 min-w-0 flex-1 text-[11px] text-[#2c1a0e]">
                                        <strong className="text-[#1a3a6b] flex-shrink-0">{ch.skill} CD {ch.dc}</strong>
                                        {ch.note && <span className="truncate">· {ch.note}</span>}
                                      </div>
                                      <div className="flex items-center gap-1.5 flex-shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => setExpandedCheckKey(isExpanded ? null : checkKey)}
                                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 transition-colors ${
                                            isExpanded || totalEffects > 0
                                              ? 'bg-[#faf4e8] border-[#8b6914]/50 text-[#5c3317]'
                                              : 'bg-[#faf4e8]/70 border-[#8b6914]/30 text-[#6b4c2a] hover:bg-[#e8d4a8]'
                                          }`}
                                          title="Configurar qué sucede si superan o fallan esta prueba"
                                        >
                                          <i className="ph-bold ph-sparkle text-[10px] text-[#8b6914]"></i>
                                          <span>
                                            {totalEffects > 0 ? `Consecuencias (${totalEffects})` : '+ Consecuencias'}
                                          </span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveCheckFromScene(sc, ch.id)}
                                          className="text-[#a08060] hover:text-[#7a1c1c] p-0.5"
                                          title="Eliminar prueba"
                                        >
                                          <i className="ph-bold ph-x text-[10px]"></i>
                                        </button>
                                      </div>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-[#8b6914]/15">
                                      {renderPlacementBadge(isCheckPlaced)}
                                      {activeStageMapId && (
                                        <div className="flex items-center gap-1">
                                          {!isCheckPlaced && (
                                            <button
                                              type="button"
                                              onClick={() => handleStageToMap('check', ch.id)}
                                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#dbeafe]"
                                            >
                                              + Al mapa
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setDrawingZoneRequest({ zoneType: 'check', shape: 'circle', check: ch })}
                                            className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#1a3a6b]/40 text-[#1a3a6b]"
                                            title="Dibujar círculo azul en el mapa"
                                          >
                                            ◯
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setDrawingZoneRequest({ zoneType: 'check', shape: 'rect', check: ch })}
                                            className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#1a3a6b]/40 text-[#1a3a6b]"
                                            title="Dibujar cuadrado azul en el mapa"
                                          >
                                            □
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setDrawingZoneRequest({ zoneType: 'check', shape: 'freehand', check: ch })}
                                            className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#faf4e8] border border-[#1a3a6b]/40 text-[#1a3a6b]"
                                            title="Dibujar forma libre azul en el mapa"
                                          >
                                            ✎
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {isExpanded && (
                                      <CheckConsequencesEditor
                                        check={ch}
                                        resources={resources}
                                        containers={sc.containers || []}
                                        creatures={allCreatures}
                                        onChange={patch => handleUpdateCheckInScene(sc, ch.id, patch)}
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                            {(() => {
                              const currentSkill = (checkDraftByScene[sc.id]?.skill) ?? 'Percepción';
                              const hasCustom = Boolean(currentSkill && !ALL_DND_CHECK_VALUES.has(currentSkill));
                              return (
                                <select
                                  value={currentSkill}
                                  onChange={e => setCheckDraftByScene(prev => ({
                                    ...prev,
                                    [sc.id]: { ...(prev[sc.id] || { dc: '14', note: '' }), skill: e.target.value },
                                  }))}
                                  className="w-44 text-[11px] font-semibold bg-[#faf4e8] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] cursor-pointer"
                                  title="Selecciona una prueba oficial de D&D"
                                >
                                  {hasCustom && <option value={currentSkill}>{currentSkill}</option>}
                                  {DND_CHECK_GROUPS.map(group => (
                                    <optgroup key={group.label} label={group.label}>
                                      {group.options.map(opt => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </optgroup>
                                  ))}
                                </select>
                              );
                            })()}
                            <input
                              type="number"
                              min="1"
                              max="35"
                              value={(checkDraftByScene[sc.id]?.dc) ?? '14'}
                              onChange={e => setCheckDraftByScene(prev => ({
                                ...prev,
                                [sc.id]: { ...(prev[sc.id] || { skill: 'Percepción', note: '' }), dc: e.target.value },
                              }))}
                              placeholder="CD"
                              className="w-14 text-center text-[11px] font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded px-1 py-1 text-[#2c1a0e]"
                            />
                            <input
                              type="text"
                              value={(checkDraftByScene[sc.id]?.note) ?? ''}
                              onChange={e => setCheckDraftByScene(prev => ({
                                ...prev,
                                [sc.id]: { ...(prev[sc.id] || { skill: 'Percepción', dc: '14' }), note: e.target.value },
                              }))}
                              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCheckToScene(sc); } }}
                              placeholder="Qué descubren o qué ocurre en esta zona..."
                              className="flex-1 min-w-[140px] text-[11px] bg-[#faf4e8] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddCheckToScene(sc)}
                              className="text-[10px] font-bold px-2.5 py-1 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex-shrink-0"
                            >
                              + CD
                            </button>
                          </div>
                        </div>
                        )}

                        {/* Non-linear Paths / Exits to other Blocks */}
                        {scenes.length > 1 && (blockRightTab === 'all' || blockRightTab === 'exits') && (
                          <div className="flex flex-col gap-1.5 pt-1 border-t border-[#8b6914]/20" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                                <i className="ph-bold ph-signpost text-[#8b6914]"></i>
                                Caminos / Salidas desde este bloque
                              </span>
                              <button
                                type="button"
                                onClick={() => setOpenExitPickerSceneId(prev => (prev === sc.id ? null : sc.id))}
                                className="text-[10px] font-bold text-[#1a3a6b] hover:underline"
                              >
                                {openExitPickerSceneId === sc.id ? 'Cerrar' : '+ Conectar bloque'}
                              </button>
                            </div>

                            {openExitPickerSceneId === sc.id && (
                              <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-[#f0e6cc]/70 border border-[#8b6914]/30">
                                {scenes.map((other, oIdx) => {
                                  if (other.id === sc.id) return null;
                                  const isLinked = (sc.connectedSceneIds || []).includes(other.id);
                                  return (
                                    <button
                                      key={other.id}
                                      type="button"
                                      onClick={() => handleToggleExitConnection(sc, other.id)}
                                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border transition-colors ${
                                        isLinked
                                          ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                                          : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                      }`}
                                    >
                                      {isLinked ? '✓ ' : '+ '}#{oIdx + 1} {other.title || `Bloque ${oIdx + 1}`}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {(sc.connectedSceneIds || []).length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {(sc.connectedSceneIds || []).map(targetId => {
                                  const tIdx = scenes.findIndex(x => x.id === targetId);
                                  const targetBlock = scenes[tIdx];
                                  if (!targetBlock) return null;
                                  return (
                                    <button
                                      key={targetId}
                                      type="button"
                                      onClick={() => {
                                        setActiveSceneId(targetId);
                                        document.getElementById(`session-block-${targetId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                      }}
                                      className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-[#8b6914]/15 hover:bg-[#8b6914]/30 text-[#6b4c2a] border border-[#8b6914]/35 inline-flex items-center gap-1 transition-colors"
                                    >
                                      <i className="ph-bold ph-arrow-right text-[10px]"></i>
                                      <span>#{tIdx + 1} {targetBlock.title || `Bloque ${tIdx + 1}`}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Taller de Encuentros Tácticos integrado en Sesiones */}
      {tacticalWorkshopOpen && activeSceneObj && (
        <Suspense fallback={null}>
          <EncounterGeneratorModal
            players={combatPlayers}
            creatures={allCreatures}
            sceneContext={{
              sceneTitle: activeSceneObj.title || `Bloque ${activeSceneIndex + 1}`,
              sceneCreatureIds: activeSceneObj.creatureIds || [],
            }}
            onApplyToScene={handleApplyTacticalEncounterToScene}
            onUpdateCreature={onUpdateCreature}
            onSendLogEntry={onSendLogEntry}
            onClose={() => setTacticalWorkshopOpen(false)}
          />
        </Suspense>
      )}

      {/* Quick Give / Charge Item modal */}
      {giveItemResource && (
        <QuickGiveItemModal
          itemResource={giveItemResource}
          players={combatPlayers}
          merchants={allCreatures.filter(c => c.isMerchant)}
          initialMerchantId={giveItemMerchantId}
          rollLog={rollLog}
          partyTreasury={partyTreasury}
          onGiveItemToPlayer={onGiveItemToPlayer}
          onAddPartyItem={onAddPartyItem}
          onSpendPartyCoins={onSpendPartyCoins}
          onUpdateCreature={onUpdateCreature}
          onSendLogEntry={onSendLogEntry}
          onClose={() => {
            setGiveItemResource(null);
            setGiveItemMerchantId('');
          }}
        />
      )}

      {/* Unified Create / Import from Module / Import from General modal */}
      {addModalType && selected && (
        <Suspense fallback={null}>
          <SessionResourceAddModal
            type={addModalType}
            sessionNumber={selected.sessionNumber}
            moduleResources={linkableResources}
            sessionLinkedIds={new Set(selected.linkedResourceIds || [])}
            onCreateBlank={handleCreateSessionResource}
            onImportFromModule={handleImportModuleResourceToSession}
            onImportFromGeneral={handleImportGeneralResourceToSession}
            onClose={() => setAddModalType(null)}
          />
        </Suspense>
      )}

      {/* Quick resource editor modal (create/edit session-specific resources without leaving Sesiones) */}
      {editingResource && onUpdateResource && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingResourceId(null)}
        >
          <div
            className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto custom-scrollbar p-5 shadow-2xl flex flex-col gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2.5">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                    Recurso de Sesión #{selected?.sessionNumber}
                  </span>
                  <select
                    value={editingResource.type}
                    onChange={e => onUpdateResource(module.id, editingResource.id, { type: e.target.value })}
                    className="text-[10px] font-bold bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-0.5 text-[#2c1a0e] focus:outline-none cursor-pointer"
                  >
                    {MODULE_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={editingResource.title || ''}
                  onChange={e => onUpdateResource(module.id, editingResource.id, { title: e.target.value })}
                  placeholder="Título del recurso (ej. Nota en la puerta de la taberna, Cerveza especiada)..."
                  className="font-cinzel font-bold text-lg bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] w-full pb-1"
                  autoFocus
                />
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {onToggleLinkedResource && (
                  <button
                    type="button"
                    onClick={() => handleRemoveFromSession(editingResource.id)}
                    className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                    title="Quitar de esta sesión (sigue guardado en el Módulo)"
                  >
                    <i className="ph-bold ph-trash text-base"></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingResourceId(null)}
                  className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
                  title="Listo"
                >
                  <i className="ph-bold ph-x text-lg"></i>
                </button>
              </div>
            </div>

            {editingResource.type === 'item' && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Categoría</label>
                    <input
                      type="text"
                      value={editingResource.itemCategory || ''}
                      onChange={e => onUpdateResource(module.id, editingResource.id, { itemCategory: e.target.value })}
                      placeholder="Comida, Arma, Poción..."
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Precio</label>
                    <input
                      type="text"
                      value={editingResource.price || ''}
                      onChange={e => onUpdateResource(module.id, editingResource.id, { price: e.target.value })}
                      placeholder="Ej. 4 pc, 5 po"
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Rareza</label>
                    <input
                      type="text"
                      value={editingResource.rarity || ''}
                      onChange={e => onUpdateResource(module.id, editingResource.id, { rarity: e.target.value })}
                      placeholder="Opcional"
                      className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                    />
                  </div>
                </div>
                <ItemContainerFieldsEditor
                  resource={editingResource}
                  onChange={fields => onUpdateResource?.(module.id, editingResource.id, fields)}
                />
                <ItemWeaponStatsEditor
                  resource={editingResource}
                  onChange={fields => onUpdateResource?.(module.id, editingResource.id, fields)}
                />
              </div>
            )}

            {editingResource.type === 'hazard' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">CD Detección</label>
                  <input
                    type="text"
                    value={editingResource.detectDc || ''}
                    onChange={e => onUpdateResource?.(module.id, editingResource.id, { detectDc: e.target.value })}
                    placeholder="Ej. 14"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">CD Desarme / Salvación</label>
                  <input
                    type="text"
                    value={editingResource.disarmDc || ''}
                    onChange={e => onUpdateResource?.(module.id, editingResource.id, { disarmDc: e.target.value })}
                    placeholder="Ej. DES 15"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#9b1c1c] block mb-0.5">Daño / Efecto</label>
                  <input
                    type="text"
                    value={editingResource.damageOrEffect || ''}
                    onChange={e => onUpdateResource?.(module.id, editingResource.id, { damageOrEffect: e.target.value })}
                    placeholder="Ej. 2d10 perforante"
                    className="w-full text-xs bg-white/80 border border-[#9b1c1c]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
              </div>
            )}

            {editingResource.type === 'monster' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">VD (CR)</label>
                  <input
                    type="text"
                    value={editingResource.cr || ''}
                    onChange={e => onUpdateResource(module.id, editingResource.id, { cr: e.target.value })}
                    placeholder="Ej. 1/4"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">CA</label>
                  <input
                    type="text"
                    value={editingResource.ac || ''}
                    onChange={e => onUpdateResource(module.id, editingResource.id, { ac: e.target.value })}
                    placeholder="Ej. 14"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">PV</label>
                  <input
                    type="text"
                    value={editingResource.hp || ''}
                    onChange={e => onUpdateResource(module.id, editingResource.id, { hp: e.target.value })}
                    placeholder="Ej. 22"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-0.5">Tipo</label>
                  <input
                    type="text"
                    value={editingResource.monsterType || ''}
                    onChange={e => onUpdateResource(module.id, editingResource.id, { monsterType: e.target.value })}
                    placeholder="Ej. humanoide"
                    className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
                  />
                </div>
              </div>
            )}

            {/* Quick image upload / URL */}
            <div className="bg-[#f0e6cc]/60 border border-[#8b6914]/25 rounded-lg p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a]">Imagen / Mapa (opcional)</label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={quickFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleQuickImageUpload}
                    className="hidden"
                  />
                  {onSetLocalImage && (
                    <button
                      type="button"
                      disabled={uploadingImg}
                      onClick={() => quickFileRef.current?.click()}
                      className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2.5 py-1 rounded-lg flex items-center gap-1"
                    >
                      <i className={`ph-bold ${uploadingImg ? 'ph-spinner animate-spin' : 'ph-upload-simple'}`}></i>
                      <span>{uploadingImg ? 'Guardando...' : 'Subir desde PC'}</span>
                    </button>
                  )}
                  {editingResource.localImageId && onClearLocalImage && (
                    <button
                      type="button"
                      onClick={() => onClearLocalImage(module.id, editingResource.id)}
                      className="text-[10px] font-bold text-[#7a1c1c] border border-[#7a1c1c]/30 px-2 py-1 rounded-lg"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
              <input
                type="url"
                value={editingResource.imageUrl || ''}
                onChange={e => onUpdateResource(module.id, editingResource.id, { imageUrl: e.target.value })}
                placeholder="O pega un enlace URL de imagen..."
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e]"
              />
              {((editingResource.localImageId && localThumbs[editingResource.localImageId]) || editingResource.imageUrl) && (
                <img
                  src={(editingResource.localImageId && localThumbs[editingResource.localImageId]) || editingResource.imageUrl}
                  alt={editingResource.title || 'Vista previa'}
                  className="w-full max-h-48 object-contain rounded border border-[#8b6914]/25 bg-black/15"
                />
              )}
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">
                Descripción / Contenido visible
              </label>
              <textarea
                value={editingResource.content || ''}
                onChange={e => onUpdateResource(module.id, editingResource.id, { content: e.target.value })}
                placeholder="Detalles, texto de la nota, descripción del objeto o ataques..."
                rows={4}
                className="w-full bg-white/75 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
              />
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-1">
                <i className="ph-bold ph-lock-simple mr-1"></i> Notas privadas del DM
              </label>
              <textarea
                value={editingResource.dmNotes || ''}
                onChange={e => onUpdateResource(module.id, editingResource.id, { dmNotes: e.target.value })}
                placeholder="Secretos, CDs o recordatorios solo para el DM..."
                rows={2}
                className="w-full bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setEditingResourceId(null)}
                className="text-xs font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-4 py-1.5 rounded-lg shadow-sm"
              >
                Guardar y cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick resource preview & live share modal */}
      {previewResource && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewResourceId(null)}
        >
          <div
            className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto custom-scrollbar p-5 shadow-2xl flex flex-col gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${(TYPE_META[previewResource.type] || TYPE_META.description).badgeCls}`}>
                    <i className={`ph-bold ${(TYPE_META[previewResource.type] || TYPE_META.description).icon}`}></i>
                    {(TYPE_META[previewResource.type] || TYPE_META.description).label}
                  </span>
                  {previewResource.type === 'description' && SUBTYPE_META[previewResource.subtype] && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                      {SUBTYPE_META[previewResource.subtype].label}
                    </span>
                  )}
                  {previewResource.price && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                      {previewResource.price}
                    </span>
                  )}
                  {previewResource.type === 'encounter' && DIFFICULTY_META[previewResource.difficulty] && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${DIFFICULTY_META[previewResource.difficulty].cls}`}>
                      {DIFFICULTY_META[previewResource.difficulty].label}
                    </span>
                  )}
                </div>
                <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e] mt-1">
                  {previewResource.title || 'Sin título'}
                </h3>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {onUpdateResource && (
                  <button
                    type="button"
                    onClick={() => {
                      const idToEdit = previewResource.id;
                      setPreviewResourceId(null);
                      setEditingResourceId(idToEdit);
                    }}
                    className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex items-center gap-1"
                    title="Editar este recurso"
                  >
                    <i className="ph-bold ph-pencil-simple text-xs"></i>
                    <span>Editar</span>
                  </button>
                )}
                {onToggleLinkedResource && (
                  <button
                    type="button"
                    onClick={() => handleRemoveFromSession(previewResource.id)}
                    className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8] flex items-center gap-1"
                    title="Quitar de esta sesión (sigue guardado en el Módulo)"
                  >
                    <i className="ph-bold ph-trash text-xs"></i>
                    <span>Quitar de sesión</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewResourceId(null)}
                  className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
                >
                  <i className="ph-bold ph-x text-lg"></i>
                </button>
              </div>
            </div>

            {onUpdateResource && (
              <ResourceShareBar
                module={module}
                resource={previewResource}
                sessionActive={sessionActive}
                sessionId={sessionId}
                sessionPlayerUrls={sessionPlayerUrls}
                sessionSharedResources={sessionSharedResources}
                onUpdateResource={onUpdateResource}
              />
            )}

            {previewResource.type === 'encounter' && (previewResource.enemies || []).length > 0 && (
              <div className="p-3 rounded-lg bg-[#f0e6cc]/70 border border-[#7a1c1c]/25">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1.5">
                  Enemigos del encuentro
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {previewResource.enemies.map(e => (
                    <span
                      key={e.id}
                      className="text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded px-2 py-0.5 text-[#2c1a0e]"
                    >
                      <strong>{e.count || 1}x</strong> {e.name || 'Enemigo'}
                      {(e.hp || e.ac) && (
                        <span className="text-[10px] text-[#6b4c2a] ml-1">
                          ({[e.hp ? `PV ${e.hp}` : '', e.ac ? `CA ${e.ac}` : ''].filter(Boolean).join(', ')})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(previewLocalSrc || previewResource.imageUrl) && (
              <img
                src={previewLocalSrc || previewResource.imageUrl}
                alt={previewResource.title || 'Recurso'}
                className="w-full max-h-96 object-contain rounded-lg border border-[#8b6914]/30 bg-[#1a120b]/10"
              />
            )}

            {previewResource.content && (
              <div
                className={`p-3 rounded-lg text-xs text-[#2c1a0e] whitespace-pre-wrap ${
                  previewResource.type === 'description'
                    ? 'bg-[#f5ead4] border-l-4 border-[#8b6914] italic'
                    : 'bg-white/70 border border-[#8b6914]/20'
                }`}
              >
                {previewResource.content}
              </div>
            )}

            {previewResource.dmNotes && (
              <div className="p-3 rounded-lg bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 text-xs text-[#2c1a0e] whitespace-pre-wrap">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1">
                  <i className="ph-bold ph-lock-simple mr-1"></i> Notas privadas del DM
                </div>
                {previewResource.dmNotes}
              </div>
            )}
          </div>
        </div>
      )}
      {containerModalState && (() => {
        const modalScene = scenes.find(s => s.id === containerModalState.sceneId);
        if (!modalScene) return null;
        const sceneItems = (modalScene.resourceIds || [])
          .map(id => resources.find(r => r.id === id))
          .filter(r => r && r.type === 'item' && r.id !== containerModalState.containerResourceId);
        const containerTemplates = resources.filter(r => r.type === 'item' && r.isContainer);
        const chosenSet = new Set(containerModalState.itemIds || []);
        const chosenItems = sceneItems.filter(it => chosenSet.has(it.id));
        const totalWeight = chosenItems.reduce((sum, it) => sum + (Number(it.weight) || 0), 0);
        const maxSlots = containerModalState.maxSlots !== '' ? Number(containerModalState.maxSlots) : null;
        const maxWeight = containerModalState.maxWeight !== '' ? Number(containerModalState.maxWeight) : null;
        const overSlots = maxSlots !== null && chosenItems.length > maxSlots;
        const overWeight = maxWeight !== null && totalWeight > maxWeight;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setContainerModalState(null)}
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-lg w-full p-4 shadow-2xl flex flex-col gap-3 max-h-[88vh] overflow-y-auto custom-scrollbar"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
                <div>
                  <div className="text-[9.5px] uppercase font-bold text-[#8b6914] tracking-wider flex items-center gap-1">
                    <i className="ph-bold ph-package"></i>
                    {containerModalState.editingContainerId ? 'Editar contenedor de escena' : 'Agrupar objetos en contenedor'}
                  </div>
                  <h3 className="font-cinzel font-bold text-base text-[#2c1a0e]">
                    {modalScene.title || 'Bloque de escena'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setContainerModalState(null)}
                  className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
                >
                  <i className="ph-bold ph-x text-lg"></i>
                </button>
              </div>

              {containerTemplates.length > 0 && (
                <div>
                  <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a] block mb-1">
                    Usar un objeto contenedor del módulo (opcional)
                  </label>
                  <select
                    value={containerModalState.containerResourceId || ''}
                    onChange={e => {
                      const rid = e.target.value;
                      const found = containerTemplates.find(t => t.id === rid);
                      setContainerModalState(prev => ({
                        ...prev,
                        containerResourceId: rid,
                        title: found ? (found.title || prev.title) : prev.title,
                        maxSlots: found ? (found.containerSlots ?? '') : prev.maxSlots,
                        maxWeight: found ? (found.containerMaxWeight ?? '') : prev.maxWeight,
                        itemIds: (prev.itemIds || []).filter(id => id !== rid),
                      }));
                    }}
                    className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] font-semibold focus:outline-none focus:border-[#8b6914]"
                  >
                    <option value="">Contenedor personalizado (ropero, cofre, caja...)</option>
                    {containerTemplates.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.title || 'Contenedor'}{t.containerSlots ? ` (${t.containerSlots} esp.)` : ''}{t.containerMaxWeight ? ` (máx ${t.containerMaxWeight} lb)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-3">
                  <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                    Nombre del contenedor
                  </label>
                  <input
                    type="text"
                    value={containerModalState.title}
                    onChange={e => setContainerModalState(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="Ej. Cofre de roble, Ropero del posadero, Monedero caído..."
                    className="w-full text-xs font-bold bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                    Espacios máx.
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={containerModalState.maxSlots}
                    onChange={e => setContainerModalState(prev => ({ ...prev, maxSlots: e.target.value === '' ? '' : Math.max(1, Number(e.target.value)) }))}
                    placeholder="Sin límite"
                    className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                    Peso máximo (lb)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={containerModalState.maxWeight}
                    onChange={e => setContainerModalState(prev => ({ ...prev, maxWeight: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) }))}
                    placeholder="Sin límite"
                    className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e]"
                  />
                </div>
              </div>

              {/* Capacity summary */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#f0e6cc]/70 border border-[#8b6914]/30 text-[10.5px]">
                <span className={overSlots ? 'font-bold text-[#9b1c1c]' : 'font-semibold text-[#6b4c2a]'}>
                  Espacios: {chosenItems.length}{maxSlots !== null ? ` / ${maxSlots}` : ''}
                </span>
                <span className={overWeight ? 'font-bold text-[#9b1c1c]' : 'font-semibold text-[#6b4c2a]'}>
                  Peso total: {totalWeight}{maxWeight !== null ? ` / ${maxWeight}` : ''} lb
                </span>
              </div>
              {(overSlots || overWeight) && (
                <p className="text-[10.5px] font-semibold text-[#9b1c1c]">
                  Aviso: se supera la capacidad configurada para este contenedor (aún puedes guardarlo si lo deseas).
                </p>
              )}

              {/* Checkable list of scene objects */}
              <div className="space-y-1.5">
                <div className="text-[9.5px] uppercase font-bold text-[#6b4c2a]">
                  Selecciona los objetos de esta escena que van dentro ({chosenItems.length})
                </div>
                {sceneItems.length === 0 ? (
                  <p className="text-xs italic text-[#8b6914]">
                    Aún no hay objetos sueltos en este bloque de escena.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1 pr-1">
                    {sceneItems.map(it => {
                      const checked = chosenSet.has(it.id);
                      return (
                        <label
                          key={it.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#1a5c2a]/15 border-[#1a5c2a]/50'
                              : 'bg-[#f0e6cc]/45 border-[#8b6914]/25 hover:border-[#8b6914]/50'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setContainerModalState(prev => {
                                  const next = new Set(prev.itemIds || []);
                                  if (next.has(it.id)) next.delete(it.id);
                                  else next.add(it.id);
                                  return { ...prev, itemIds: Array.from(next) };
                                });
                              }}
                              className="accent-[#1a5c2a]"
                            />
                            <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                              <ItemRpgIcon item={it} size={12} />
                            </span>
                            <span className="text-xs font-bold text-[#2c1a0e] truncate">
                              {it.title || 'Objeto'}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#8b6914] flex-shrink-0">
                            {[it.price, Number(it.weight) > 0 ? `${it.weight} lb` : ''].filter(Boolean).join(' · ')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#8b6914]/25">
                <button
                  type="button"
                  onClick={() => setContainerModalState(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e8d4a8]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveContainerModal}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] text-xs font-bold shadow-sm transition-colors"
                >
                  Guardar contenedor
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {facImageEditorOpen && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={facDraftName.trim() || 'Facción'}
            creatureType="neutral"
            initialToken={facDraftImage}
            initialFrame={facDraftFrame}
            initialMode={facDraftMode}
            titleLabel="Símbolo / Emblema de Facción"
            saveLabel="Usar símbolo"
            removeLabel="Quitar imagen"
            outputSize={128}
            onSave={({ token, tokenFrame, tokenMode }) => {
              setFacDraftImage(token);
              setFacDraftFrame(tokenFrame);
              setFacDraftMode(tokenMode);
              setFacImageEditorOpen(false);
            }}
            onRemove={() => {
              setFacDraftImage('');
              setFacImageEditorOpen(false);
            }}
            onClose={() => setFacImageEditorOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

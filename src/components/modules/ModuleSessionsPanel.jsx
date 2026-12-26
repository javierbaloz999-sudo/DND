import { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { generateId } from '../../utils/index.jsx';
import { getLocalImage, getLocalImagesMap } from '../../utils/moduleImageStore.js';
import { loadMusicMoods } from '../../utils/spotifyService.js';
import TokenAvatar from '../TokenAvatar.jsx';
import { useFactions, FACTION_COLORS } from '../../utils/factions.js';
import { FACET_ICON_PRESETS } from '../CustomMechanicsPanel.jsx';

const TokenEditorModal = lazy(() => import('../TokenEditorModal.jsx'));
import ResourceShareBar from './ResourceShareBar.jsx';
import SessionResourceAddModal from './SessionResourceAddModal.jsx';
import QuickGiveItemModal from './QuickGiveItemModal.jsx';
import ItemWeaponStatsEditor from './ItemWeaponStatsEditor.jsx';
import ItemContainerFieldsEditor from './ItemContainerFieldsEditor.jsx';
import CheckConsequencesEditor from './CheckConsequencesEditor.jsx';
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
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [giveItemResource, setGiveItemResource] = useState(null);
  const [giveItemMerchantId, setGiveItemMerchantId] = useState('');
  const [openMerchantShopKey, setOpenMerchantShopKey] = useState(null);
  const [checkDraftByScene, setCheckDraftByScene] = useState({});
  const [expandedCheckKey, setExpandedCheckKey] = useState(null);
  const [openExitPickerSceneId, setOpenExitPickerSceneId] = useState(null);
  const [containerModalState, setContainerModalState] = useState(null);
  const [sessionToast, setSessionToast] = useState('');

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
    setTemplateMenuOpen(false);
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

  return (
    <div className="flex flex-col gap-3.5 w-full">
      {/* Compact top Session selector bar */}
      <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-cinzel font-bold text-[#2c1a0e]">
            <i className="ph-bold ph-calendar-check text-[#8b6914] text-sm"></i>
            <span>Sesión activa:</span>
          </div>

          {sessions.length > 0 ? (
            <select
              value={selected?.id || ''}
              onChange={e => { setSelectedId(e.target.value); setPickerOpen(false); }}
              className="text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer max-w-[300px]"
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

          <button
            type="button"
            onClick={handleAddSession}
            className="text-xs font-bold bg-[#1a3a6b] text-[#f2e0b6] px-3 py-1.5 rounded-lg hover:bg-[#0f2548] transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <i className="ph-bold ph-plus text-xs"></i>
            <span>Nueva sesión</span>
          </button>
        </div>

        {selected && (
          <div className="flex flex-wrap items-center gap-2">
            {totalEstimatedMin > 0 && (
              <span
                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#8b6914]/15 text-[#6b4c2a] border border-[#8b6914]/35 flex items-center gap-1"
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
                className="text-[11px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#1a3a6b] border border-[#1a3a6b]/35 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1"
                title="Crear la siguiente sesión llevando automáticamente los bloques que quedaron sin jugar"
              >
                <i className="ph-bold ph-arrow-fat-lines-right text-xs"></i>
                <span>Pasar pendientes ({pendingBlocksCount})</span>
              </button>
            )}
            <input
              type="date"
              value={selected.date || ''}
              onChange={e => onUpdateSession(module.id, selected.id, { date: e.target.value })}
              className="text-[11px] bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1 text-[#6b4c2a] focus:outline-none focus:border-[#d4a84b]"
            />
            <select
              value={selected.status || 'planned'}
              onChange={e => onUpdateSession(module.id, selected.id, { status: e.target.value })}
              className="text-[11px] font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2.5 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
            >
              {SESSION_STATUSES.map(st => (
                <option key={st.id} value={st.id}>{st.label}</option>
              ))}
            </select>
            {onOpenTacticalSession && (
              <button
                type="button"
                onClick={() => {
                  const firstMap = linkedResources.find(r => r.type === 'map') || null;
                  onOpenTacticalSession(selected, firstMap);
                }}
                className="text-xs font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                title="Abrir el Tablero Táctico precargado con esta sesión"
              >
                <i className="ph-bold ph-map-trifold text-xs"></i>
                <span>Abrir en VTT</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleRemoveSession(selected.id)}
              className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1.5 rounded-lg hover:bg-[#7a1c1c]/10"
              title="Eliminar esta sesión"
            >
              <i className="ph-bold ph-trash text-sm"></i>
            </button>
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
        /* 2-Column Modular Session Builder: Left = Available Session Resources & NPCs, Right = Modular Scene Blocks */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Available Resources & Characters for this Session */}
          <div className="lg:col-span-4 bg-[#f0e6cc] border border-[#8b6914]/35 rounded-xl shadow-sm flex flex-col lg:h-[72vh] overflow-hidden">
            <div className="p-3 border-b border-[#8b6914]/25 bg-[#e8d4a8]/45 flex flex-col gap-2 flex-shrink-0">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
                  <i className="ph-bold ph-package text-[#8b6914]"></i>
                  <span>Disponibles para hoy</span>
                </h4>
                {paletteTab === 'resources' ? (
                  <button
                    type="button"
                    onClick={() => setPickerOpen(o => !o)}
                    className="text-[10px] font-bold text-[#1a3a6b] hover:underline flex items-center gap-1"
                  >
                    <i className={`ph-bold ${pickerOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                    <span>{pickerOpen ? 'Cerrar' : 'Del Módulo'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {onToggleLinkedCreature && (
                      <button
                        type="button"
                        onClick={() => setPickerOpen(o => !o)}
                        className="text-[10px] font-bold text-[#1a3a6b] hover:underline flex items-center gap-1"
                      >
                        <i className={`ph-bold ${pickerOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                        <span>{pickerOpen ? 'Cerrar' : 'Del Módulo'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => (factionFormMode ? setFactionFormMode(null) : openNewFactionForm())}
                      className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] shadow-sm transition-colors inline-flex items-center gap-1"
                      title="Crear una nueva facción con título, color y símbolo"
                    >
                      <i className={`ph-bold ${factionFormMode ? 'ph-x' : 'ph-plus-circle'} text-xs`}></i>
                      <span>{factionFormMode ? 'Cerrar' : 'Facción'}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Palette Tabs: Resources of Session vs Characters (PNJ/Enemies/Bosses) */}
              <div className="grid grid-cols-2 gap-1 bg-[#faf4e8] p-0.5 rounded-lg border border-[#8b6914]/30">
                <button
                  type="button"
                  onClick={() => setPaletteTab('resources')}
                  className={`text-[11px] font-bold py-1 rounded-md transition-colors flex items-center justify-center gap-1 ${
                    paletteTab === 'resources'
                      ? 'bg-[#3d2512] text-[#f2e0b6]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className="ph-bold ph-map-trifold text-xs"></i>
                  <span>Recursos ({linkedResources.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteTab('creatures')}
                  className={`text-[11px] font-bold py-1 rounded-md transition-colors flex items-center justify-center gap-1 ${
                    paletteTab === 'creatures'
                      ? 'bg-[#3d2512] text-[#f2e0b6]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className="ph-bold ph-users text-xs"></i>
                  <span>Personajes ({linkedCreatures.length})</span>
                </button>
              </div>

              {/* Quick pull from Module resources */}
              {pickerOpen && paletteTab === 'resources' && (
                <div className="p-2 bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg max-h-36 overflow-y-auto custom-scrollbar">
                  <div className="text-[9.5px] font-bold uppercase text-[#6b4c2a] mb-1.5">
                    Añadir recursos del Módulo a esta sesión:
                  </div>
                  {linkableResources.length === 0 ? (
                    <p className="text-[10.5px] text-[#8b6914] italic">
                      No hay recursos en el Módulo todavía.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {linkableResources.map(r => {
                        const meta = TYPE_META[r.type] || TYPE_META.description;
                        const isLinked = sessionLinkedResourceSet.has(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onToggleLinkedResource?.(module.id, selected.id, r.id)}
                            className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors flex items-center gap-1 ${
                              isLinked
                                ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                            }`}
                          >
                            <i className={`ph-bold ${isLinked ? 'ph-check' : meta.icon} text-[9px]`}></i>
                            <span className="truncate max-w-[140px]">{r.title || 'Sin título'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Quick pull from Module entities (PNJ, Enemigos, Jefes) */}
              {pickerOpen && paletteTab === 'creatures' && (
                <div className="p-2 bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg max-h-40 overflow-y-auto custom-scrollbar">
                  <div className="text-[9.5px] font-bold uppercase text-[#6b4c2a] mb-1.5">
                    Añadir personajes del Módulo a esta sesión:
                  </div>
                  {allModuleEntities.length === 0 ? (
                    <p className="text-[10.5px] text-[#8b6914] italic">
                      No hay Enemigos, PNJ ni Jefes en el Módulo todavía.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {allModuleEntities.map(c => {
                        const isLinked = sessionLinkedCreatureSet.has(c.id);
                        const roleIcon = c.type === 'boss' ? 'ph-crown-simple' : c.type === 'enemy' ? 'ph-skull' : 'ph-person-simple';
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onToggleLinkedCreature?.(module.id, selected.id, c.id)}
                            className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors flex items-center gap-1 ${
                              isLinked
                                ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                            }`}
                          >
                            <i className={`ph-bold ${isLinked ? 'ph-check' : roleIcon} text-[9px]`}></i>
                            <span className="truncate max-w-[140px]">{c.name || 'Sin nombre'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Search + Expand/Collapse all */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
                  <input
                    type="text"
                    value={paletteSearch}
                    onChange={e => setPaletteSearch(e.target.value)}
                    placeholder={paletteTab === 'resources' ? 'Buscar recurso...' : 'Buscar personaje...'}
                    className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-7 pr-2.5 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => toggleAllAccordions(true)}
                  className="p-1.5 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/30 text-[#6b4c2a]"
                  title="Expandir todas las categorías"
                >
                  <i className="ph-bold ph-arrows-out-line-vertical text-xs"></i>
                </button>
                <button
                  type="button"
                  onClick={() => toggleAllAccordions(false)}
                  className="p-1.5 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/30 text-[#6b4c2a]"
                  title="Contraer todas las categorías"
                >
                  <i className="ph-bold ph-arrows-in-line-vertical text-xs"></i>
                </button>
              </div>

              {paletteTab === 'creatures' && (
                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-1 bg-[#faf4e8] p-0.5 rounded-lg border border-[#8b6914]/35">
                    <button
                      type="button"
                      onClick={() => setCharGroupMode('faction')}
                      className={`py-1 rounded-md text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                        charGroupMode === 'faction'
                          ? 'bg-[#d4a84b] text-[#1a0e05] shadow-sm'
                          : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className="ph-bold ph-flag-banner text-xs"></i>
                      <span>Por Facciones ({factions.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCharGroupMode('role')}
                      className={`py-1 rounded-md text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                        charGroupMode === 'role'
                          ? 'bg-[#d4a84b] text-[#1a0e05] shadow-sm'
                          : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className="ph-bold ph-users text-xs"></i>
                      <span>Por Rol</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-[#faf4e8]/75 p-0.5 rounded-lg border border-[#8b6914]/25">
                    <button
                      type="button"
                      onClick={() => setCharScope('all')}
                      className={`py-0.5 rounded text-[10px] font-bold transition-colors ${
                        charScope === 'all'
                          ? 'bg-[#3d2512] text-[#f2e0b6]'
                          : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                      }`}
                      title="Ver todos los personajes del módulo para clasificarlos en facciones"
                    >
                      Todos del módulo ({allModuleEntities.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCharScope('session')}
                      className={`py-0.5 rounded text-[10px] font-bold transition-colors ${
                        charScope === 'session'
                          ? 'bg-[#3d2512] text-[#f2e0b6]'
                          : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                      }`}
                      title="Ver solo los personajes añadidos a esta sesión"
                    >
                      Solo sesión ({linkedCreatures.length})
                    </button>
                  </div>
                </div>
              )}

              <div className="text-[10px] text-[#6b4c2a] flex items-center gap-1">
                <i className="ph-bold ph-hand-grabbing text-[#8b6914]"></i>
                <span>
                  {scenes.length > 1 ? (
                    <>
                      Arrastra a cualquier bloque o pulsa <strong>+</strong> para elegir en qué bloque o bloques incluirlo.
                    </>
                  ) : (
                    <>
                      Arrastra a una facción para clasificar, o pulsa <strong>+</strong> para añadir a{' '}
                      <strong>{activeSceneIndex >= 0 ? `Bloque #${activeSceneIndex + 1}` : 'un nuevo bloque'}</strong>.
                    </>
                  )}
                </span>
              </div>

              {/* Inline Create / Edit Faction form with Title, Color & Symbol/Image */}
              {paletteTab === 'creatures' && factionFormMode && (
                <form
                  onSubmit={handleSaveFactionForm}
                  className="p-2.5 rounded-xl bg-[#faf4e8] border-2 border-[#8b6914]/55 shadow-sm flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317]">
                      {factionFormMode === 'new' ? 'Nueva Facción' : 'Editar Facción'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFactionFormMode(null)}
                      className="text-[#6b4c2a] hover:text-[#2c1a0e]"
                    >
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFacImageEditorOpen(true)}
                      title="Subir y recortar imagen para el símbolo de la facción"
                      className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border-2 overflow-hidden transition-transform hover:scale-105"
                      style={{
                        borderColor: facDraftColor,
                        backgroundColor: facDraftImage ? `${facDraftColor}20` : facDraftColor,
                        color: '#ffffff',
                      }}
                    >
                      {facDraftImage ? (
                        <img src={facDraftImage} alt="Símbolo" className="w-full h-full object-cover" />
                      ) : (
                        <i className={`ph-bold ${facDraftIcon} text-base`}></i>
                      )}
                    </button>
                    <input
                      type="text"
                      value={facDraftName}
                      onChange={e => setFacDraftName(e.target.value)}
                      placeholder="Nombre (ej. Leones Azules, Culto...)"
                      className="flex-1 min-w-0 text-xs font-bold bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      autoFocus
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1 flex-wrap">
                      {FACTION_COLORS.map(col => (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => setFacDraftColor(col.hex)}
                          title={col.label}
                          className={`w-4 h-4 rounded-full transition-transform ${
                            facDraftColor === col.hex ? 'ring-2 ring-[#2c1a0e] scale-110' : 'opacity-75 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: col.hex }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFacImageEditorOpen(true)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] text-[10px] font-bold transition-colors"
                    >
                      <i className="ph-bold ph-crop text-[11px]"></i>
                      {facDraftImage ? 'Cambiar imagen' : 'Subir imagen'}
                    </button>
                  </div>

                  <div className="grid grid-cols-10 gap-1">
                    {FACET_ICON_PRESETS.map(p => {
                      const selected = !facDraftImage && facDraftIcon === p.icon;
                      return (
                        <button
                          key={p.icon}
                          type="button"
                          onClick={() => { setFacDraftIcon(p.icon); setFacDraftImage(''); }}
                          title={p.label}
                          className={`h-6 rounded border flex items-center justify-center transition-all ${
                            selected ? 'ring-2 ring-offset-1 scale-105' : 'text-[#2c1a0e] bg-[#faf4e8] hover:bg-[#e8d4a8]'
                          }`}
                          style={selected
                            ? { backgroundColor: facDraftColor, color: '#fff', borderColor: facDraftColor }
                            : { borderColor: `${facDraftColor}77` }
                          }
                        >
                          <i className={`ph-bold ${p.icon} text-xs`}></i>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setFactionFormMode(null)}
                      className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-[#6b4c2a] hover:bg-[#e8d4a8]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!facDraftName.trim()}
                      className="px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] text-[10.5px] font-bold shadow-sm transition-colors"
                    >
                      {factionFormMode === 'new' ? 'Crear Facción' : 'Guardar cambios'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Scrollable Accordion Folders (VTT Tokens style — block layout so accordions never shrink/clip) */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 pb-12 space-y-2">
              {paletteTab === 'resources' ? (
                RESOURCE_ACCORDIONS.map(acc => {
                  const group = filteredPaletteResources.filter(r => r.type === acc.id);
                  const isOpen = Boolean(openResAccordions[acc.id] || paletteSearch.trim());

                  return (
                    <div
                      key={acc.id}
                      className={`rounded-xl border border-[#8b6914]/30 border-l-4 ${acc.accentBorder} bg-[#faf4e8] overflow-hidden shadow-sm`}
                    >
                      <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors">
                        <button
                          type="button"
                          onClick={() => setOpenResAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                          className="flex items-center gap-2 flex-1 text-left min-w-0"
                        >
                          <i className={`ph-bold ${acc.icon} ${acc.iconCls} text-sm flex-shrink-0`}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {acc.label}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
                            {group.length}
                          </span>
                        </button>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {onAddResource && (
                            <button
                              type="button"
                              onClick={() => setAddModalType(acc.id)}
                              className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex items-center gap-0.5"
                              title={`Crear o importar ${acc.label} para esta sesión`}
                            >
                              <i className="ph-bold ph-plus text-[9px]"></i>
                              <span>Crear</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOpenResAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                            className="p-0.5 text-[#6b4c2a]"
                          >
                            <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                          {group.length === 0 ? (
                            <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                              Sin recursos aquí. Pulsa &ldquo;+ Crear&rdquo; arriba o &ldquo;+ Del Módulo&rdquo;.
                            </p>
                          ) : (
                            group.map(r => {
                              const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
                              const usedInBlocks = resourceBlockBadges.get(r.id) || [];
                              const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);
                              const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.resourceIds || []).includes(r.id));

                              const isPickerOpenForItem = Boolean(
                                scenes.length > 1 &&
                                blockPickerTarget?.kind === 'resource' &&
                                blockPickerTarget?.id === r.id
                              );
                              const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                              return (
                                <div
                                  key={r.id}
                                  className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                                    isPickerOpenForItem
                                      ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                      : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                                  }`}
                                >
                                  <div
                                    draggable
                                    onDragStart={e => handleDragStart(e, 'resource', r.id)}
                                    className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                                  >
                                    <div
                                      className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                      onClick={() => setPreviewResourceId(r.id)}
                                    >
                                      {thumbSrc && (
                                        <img
                                          src={thumbSrc}
                                          alt={r.title || 'Recurso'}
                                          className="w-8 h-8 rounded object-cover flex-shrink-0 border border-[#8b6914]/25"
                                        />
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                                          {r.title || 'Sin título'}
                                        </div>
                                        <div className="flex items-center gap-1 flex-wrap">
                                          {r.price && (
                                            <span className="text-[9px] font-bold text-[#8b6914]">{r.price}</span>
                                          )}
                                          {r.cr && (
                                            <span className="text-[9px] font-bold text-[#7a1c1c]">VD {r.cr}</span>
                                          )}
                                          {usedInBlocks.map(bNum => (
                                            <span
                                              key={bNum}
                                              className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                              title={`Usado en Bloque #${bNum}`}
                                            >
                                              B{bNum}
                                            </span>
                                          ))}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-0.5 flex-shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setEditingResourceId(r.id)}
                                        className="p-1 text-[#6b4c2a] hover:text-[#1a3a6b]"
                                        title="Editar recurso"
                                      >
                                        <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                                      </button>
                                      {onToggleLinkedResource && (
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveFromSession(r.id)}
                                          className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                          title="Quitar de esta sesión (sigue guardado en el Módulo)"
                                        >
                                          <i className="ph-bold ph-trash text-[11px]"></i>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleAssignButtonClick('resource', r.id)}
                                        className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors inline-flex items-center gap-0.5 ${
                                          btnActive
                                            ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                            : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                        }`}
                                        title={
                                          scenes.length > 1
                                            ? 'Elegir en qué bloques incluir este recurso'
                                            : isInActiveBlock
                                            ? 'Quitar del bloque activo'
                                            : 'Añadir al bloque activo'
                                        }
                                      >
                                        <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                        {scenes.length > 1 && usedInBlocks.length > 0 && (
                                          <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  {renderInlineBlockPicker('resource', r.id)}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              ) : charGroupMode === 'faction' ? (
                (() => {
                  const sortByInSession = (arr) =>
                    [...arr].sort((a, b) => {
                      const aScore = (sessionLinkedCreatureSet.has(a.id) ? 2 : 0) + ((creatureBlockBadges.get(a.id)?.length || 0) > 0 ? 1 : 0);
                      const bScore = (sessionLinkedCreatureSet.has(b.id) ? 2 : 0) + ((creatureBlockBadges.get(b.id)?.length || 0) > 0 ? 1 : 0);
                      return bScore - aScore;
                    });

                  const facIds = new Set(factions.map(f => f.id));
                  const sections = [
                    ...factions.map(fac => ({
                      id: fac.id,
                      label: fac.name,
                      color: fac.color || '#8b6914',
                      icon: fac.icon || 'ph-flag-banner',
                      iconImage: fac.iconImage || '',
                      items: sortByInSession(paletteCreatures.filter(c => c.factionId === fac.id)),
                    })),
                    {
                      id: 'unassigned',
                      label: 'Sin facción',
                      color: '#64748b',
                      icon: 'ph-users',
                      iconImage: '',
                      items: sortByInSession(paletteCreatures.filter(c => !c.factionId || !facIds.has(c.factionId))),
                    },
                  ];

                  const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);

                  return sections.map(sec => {
                    const inSessionCount = sec.items.filter(c => sessionLinkedCreatureSet.has(c.id)).length;
                    const isOpen = paletteSearch.trim()
                      ? sec.items.length > 0
                      : (openFactionAccordions[sec.id] !== undefined ? Boolean(openFactionAccordions[sec.id]) : false);
                    const isDropTarget = dragOverFactionId === sec.id;
                    const facObj = sec.id !== 'unassigned' ? factions.find(f => f.id === sec.id) : null;

                    return (
                      <div
                        key={sec.id}
                        onDragOver={e => {
                          e.preventDefault();
                          if (dragOverFactionId !== sec.id) setDragOverFactionId(sec.id);
                        }}
                        onDragLeave={e => {
                          if (!e.currentTarget.contains(e.relatedTarget)) {
                            setDragOverFactionId(prev => (prev === sec.id ? null : prev));
                          }
                        }}
                        onDrop={e => handleDropOnFaction(e, sec.id)}
                        className={`rounded-xl border border-l-4 overflow-hidden shadow-sm transition-all ${
                          isDropTarget
                            ? 'ring-2 ring-offset-1 bg-[#f0e6cc] border-[#d4a84b]'
                            : 'border-[#8b6914]/30 bg-[#faf4e8]'
                        }`}
                        style={{
                          borderLeftColor: sec.color,
                          ...(isDropTarget ? { boxShadow: `0 0 0 2px ${sec.color}88` } : {}),
                        }}
                      >
                        <div className="w-full flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors">
                          <button
                            type="button"
                            onClick={() => setOpenFactionAccordions(prev => ({ ...prev, [sec.id]: !isOpen }))}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            {sec.iconImage ? (
                              <img src={sec.iconImage} alt={sec.label} className="w-5 h-5 rounded-full object-cover flex-shrink-0 border" style={{ borderColor: sec.color }} />
                            ) : (
                              <span
                                className="w-5 h-5 rounded-full inline-flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: sec.color, color: '#ffffff', border: '1px solid rgba(255,255,255,0.22)' }}
                              >
                                <i className={`ph-bold ${sec.icon} text-[11px]`}></i>
                              </span>
                            )}
                            <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                              {sec.label}
                            </span>
                            <span
                              className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]"
                              title={inSessionCount > 0 ? `${inSessionCount} participan en esta sesión de ${sec.items.length} totales` : `${sec.items.length} totales`}
                            >
                              {inSessionCount > 0 ? `${inSessionCount}/${sec.items.length}` : sec.items.length}
                            </span>
                          </button>
                          <div className="flex items-center gap-0.5 flex-shrink-0">
                            {isDropTarget && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a] text-white mr-1">
                                Soltar aquí
                              </span>
                            )}
                            {facObj && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditFactionForm(facObj)}
                                  className="p-1 text-[#6b4c2a] hover:text-[#1a3a6b] rounded"
                                  title="Editar título, color o símbolo de la facción"
                                >
                                  <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`¿Eliminar la facción "${facObj.name}"? Sus personajes pasarán a "Sin facción".`)) {
                                      removeFaction(facObj.id);
                                    }
                                  }}
                                  className="p-1 text-[#a08060] hover:text-[#7a1c1c] rounded"
                                  title="Eliminar facción"
                                >
                                  <i className="ph-bold ph-trash text-[11px]"></i>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setOpenFactionAccordions(prev => ({ ...prev, [sec.id]: !isOpen }))}
                              className="p-1 text-[#6b4c2a]"
                            >
                              <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                            {sec.items.length === 0 ? (
                              <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                                Sin personajes en esta sesión. Pulsa &ldquo;+ Del Módulo&rdquo; arriba o pásalos desde Recursos.
                              </p>
                            ) : (
                              sec.items.map(c => {
                                const usedInBlocks = creatureBlockBadges.get(c.id) || [];
                                const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.creatureIds || []).includes(c.id));
                                const initials = (c.name || '?').slice(0, 2).toUpperCase();

                                const isPickerOpenForItem = Boolean(
                                  scenes.length > 1 &&
                                  blockPickerTarget?.kind === 'creature' &&
                                  blockPickerTarget?.id === c.id
                                );
                                const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                                return (
                                  <div
                                    key={c.id}
                                    className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                                      isPickerOpenForItem
                                        ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                        : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                                    }`}
                                  >
                                    <div
                                      draggable
                                      onDragStart={e => handleDragStart(e, 'creature', c.id)}
                                      className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                                    >
                                      <div
                                        className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                        onClick={() => onOpenCreatureSheet?.(c.id)}
                                      >
                                        {c.token ? (
                                          <TokenAvatar
                                            token={c.token}
                                            tokenFrame={c.tokenFrame}
                                            tokenMode={c.tokenMode}
                                            creatureType={c.type}
                                            name={c.name}
                                            size="badge"
                                          />
                                        ) : (
                                          <span className="w-6 h-6 rounded-full bg-[#3d2512] text-[#f2e0b6] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                            {initials}
                                          </span>
                                        )}
                                        <div className="flex-1 min-w-0">
                                          <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate flex items-center gap-1">
                                            <span className="truncate">{c.name}</span>
                                          </div>
                                          {usedInBlocks.length > 0 ? (
                                            <div className="flex items-center gap-1">
                                              {usedInBlocks.map(bNum => (
                                                <span
                                                  key={bNum}
                                                  className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                                >
                                                  B{bNum}
                                                </span>
                                              ))}
                                            </div>
                                          ) : sessionLinkedCreatureSet.has(c.id) ? (
                                            <span className="inline-block text-[8px] font-bold px-1 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                              En sesión
                                            </span>
                                          ) : null}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-0.5 flex-shrink-0">
                                        {onToggleLinkedCreature && (
                                          <button
                                            type="button"
                                            onClick={() => onToggleLinkedCreature(module.id, selected.id, c.id)}
                                            className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                            title="Quitar de esta sesión (sigue en el Módulo)"
                                          >
                                            <i className="ph-bold ph-trash text-[11px]"></i>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleAssignButtonClick('creature', c.id)}
                                          className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors flex-shrink-0 inline-flex items-center gap-0.5 ${
                                            btnActive
                                              ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                              : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                          }`}
                                          title={
                                            scenes.length > 1
                                              ? 'Elegir en qué bloques incluir este personaje'
                                              : isInActiveBlock
                                              ? 'Quitar del bloque activo'
                                              : 'Añadir al bloque activo'
                                          }
                                        >
                                          <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                          {scenes.length > 1 && usedInBlocks.length > 0 && (
                                            <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                          )}
                                        </button>
                                      </div>
                                    </div>
                                    {renderInlineBlockPicker('creature', c.id)}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  });
                })()
              ) : (
                CREATURE_ACCORDIONS.map(acc => {
                  const group = paletteCreatures
                    .filter(c => c.type === acc.id)
                    .sort((a, b) => {
                      const aScore = (sessionLinkedCreatureSet.has(a.id) ? 2 : 0) + ((creatureBlockBadges.get(a.id)?.length || 0) > 0 ? 1 : 0);
                      const bScore = (sessionLinkedCreatureSet.has(b.id) ? 2 : 0) + ((creatureBlockBadges.get(b.id)?.length || 0) > 0 ? 1 : 0);
                      return bScore - aScore;
                    });
                  const inSessionCount = group.filter(c => sessionLinkedCreatureSet.has(c.id)).length;
                  const isOpen = Boolean(openCharAccordions[acc.id] || paletteSearch.trim());

                  return (
                    <div
                      key={acc.id}
                      className={`rounded-xl border border-[#8b6914]/30 border-l-4 ${acc.accentBorder} bg-[#faf4e8] overflow-hidden shadow-sm`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenCharAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors text-left"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <i className={`ph-bold ${acc.icon} ${acc.iconCls} text-sm flex-shrink-0`}></i>
                          <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                            {acc.label}
                          </span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]" title={inSessionCount > 0 ? `${inSessionCount} participan en esta sesión de ${group.length} totales` : `${group.length} totales`}>
                            {inSessionCount > 0 ? `${inSessionCount}/${group.length}` : group.length}
                          </span>
                        </div>
                        <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#6b4c2a]`}></i>
                      </button>

                      {isOpen && (
                        <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                          {group.length === 0 ? (
                            <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                              Sin personajes en esta sesión. Pulsa &ldquo;+ Del Módulo&rdquo; arriba o pásalos desde Recursos.
                            </p>
                          ) : (
                            group.map(c => {
                              const usedInBlocks = creatureBlockBadges.get(c.id) || [];
                              const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);
                              const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.creatureIds || []).includes(c.id));
                              const initials = (c.name || '?').slice(0, 2).toUpperCase();

                              const isPickerOpenForItem = Boolean(
                                scenes.length > 1 &&
                                blockPickerTarget?.kind === 'creature' &&
                                blockPickerTarget?.id === c.id
                              );
                              const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                              return (
                                <div
                                  key={c.id}
                                  className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                                    isPickerOpenForItem
                                      ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                      : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                                  }`}
                                >
                                  <div
                                    draggable
                                    onDragStart={e => handleDragStart(e, 'creature', c.id)}
                                    className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                                  >
                                    <div
                                      className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                      onClick={() => onOpenCreatureSheet?.(c.id)}
                                    >
                                      {c.token ? (
                                        <TokenAvatar
                                          token={c.token}
                                          tokenFrame={c.tokenFrame}
                                          tokenMode={c.tokenMode}
                                          creatureType={c.type}
                                          name={c.name}
                                          size="badge"
                                        />
                                      ) : (
                                        <span className="w-6 h-6 rounded-full bg-[#3d2512] text-[#f2e0b6] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                          {initials}
                                        </span>
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate flex items-center gap-1">
                                          {(() => {
                                            const fac = getFactionById(c.factionId);
                                            return fac ? (
                                              <span
                                                className="w-2 h-2 rounded-full flex-shrink-0"
                                                style={{ backgroundColor: fac.color }}
                                                title={`Facción: ${fac.name}`}
                                              />
                                            ) : null;
                                          })()}
                                          <span className="truncate">{c.name}</span>
                                        </div>
                                        {usedInBlocks.length > 0 ? (
                                          <div className="flex items-center gap-1">
                                            {usedInBlocks.map(bNum => (
                                              <span
                                                key={bNum}
                                                className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                              >
                                                B{bNum}
                                              </span>
                                            ))}
                                          </div>
                                        ) : sessionLinkedCreatureSet.has(c.id) ? (
                                          <span className="inline-block text-[8px] font-bold px-1 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                            En sesión
                                          </span>
                                        ) : null}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-0.5 flex-shrink-0">
                                      {onToggleLinkedCreature && (
                                        <button
                                          type="button"
                                          onClick={() => onToggleLinkedCreature(module.id, selected.id, c.id)}
                                          className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                          title="Quitar de esta sesión (sigue en el Módulo)"
                                        >
                                          <i className="ph-bold ph-trash text-[11px]"></i>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleAssignButtonClick('creature', c.id)}
                                        className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors flex-shrink-0 inline-flex items-center gap-0.5 ${
                                          btnActive
                                            ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                            : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                        }`}
                                        title={
                                          scenes.length > 1
                                            ? 'Elegir en qué bloques incluir este personaje'
                                            : isInActiveBlock
                                            ? 'Quitar del bloque activo'
                                            : 'Añadir personaje al bloque activo'
                                        }
                                      >
                                        <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                        {scenes.length > 1 && usedInBlocks.length > 0 && (
                                          <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  {renderInlineBlockPicker('creature', c.id)}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT / CENTER WORKSPACE: Modular Session Blocks */}
          <div className="lg:col-span-8 flex flex-col gap-3.5">
            {/* Session Title + Notes Toggle + Add Block */}
            <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3.5 shadow-sm flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <span className="text-xs font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-2 py-1 rounded-lg flex-shrink-0">
                    #{selected.sessionNumber}
                  </span>
                  <input
                    type="text"
                    value={selected.title || ''}
                    onChange={e => onUpdateSession(module.id, selected.id, { title: e.target.value })}
                    placeholder="Título del día de juego (ej. Llegada a Phandalin)..."
                    className="font-cinzel font-bold text-base bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] w-full pb-0.5"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 relative">
                  {sessionToast && (
                    <span className="text-[10.5px] font-bold text-[#1a5c2a] bg-[#1a5c2a]/15 border border-[#1a5c2a]/35 px-2 py-1 rounded-lg">
                      {sessionToast}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSessionNotes(v => !v)}
                    className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition-colors flex items-center gap-1 ${
                      showSessionNotes
                        ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                        : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                    }`}
                  >
                    <i className="ph-bold ph-notebook text-xs"></i>
                    <span>Objetivo / Notas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTemplateMenuOpen(v => !v)}
                    className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <i className="ph-bold ph-plus-circle text-sm"></i>
                    <span>Nuevo Bloque</span>
                    <i className="ph-bold ph-caret-down text-[10px]"></i>
                  </button>

                  {templateMenuOpen && (
                    <div
                      className="absolute right-0 top-full mt-1.5 z-30 w-56 bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl shadow-xl p-1.5 flex flex-col gap-1"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="text-[9px] uppercase font-bold text-[#8b6914] px-2 pt-1 pb-0.5 tracking-wider">
                        Elige plantilla de bloque
                      </div>
                      {SCENE_TEMPLATES.map(tpl => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleCreateSceneBlock(tpl.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[#e8d4a8] text-xs font-bold text-[#2c1a0e] flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <i className={`ph-bold ${tpl.icon} text-[#8b6914]`}></i>
                            <span>{tpl.label}</span>
                          </span>
                          <span className="text-[9.5px] font-normal text-[#6b4c2a]">{tpl.defaultDuration}m</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {showSessionNotes && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#8b6914]/20">
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                      Objetivo o gancho de la sesión
                    </label>
                    <textarea
                      value={selected.objective || ''}
                      onChange={e => onUpdateSession(module.id, selected.id, { objective: e.target.value })}
                      placeholder="¿Qué debería ocurrir hoy o cuál es el punto de partida?"
                      rows={3}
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
                      rows={3}
                      className="w-full bg-white/70 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none custom-scrollbar"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Modular Scene Blocks List */}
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
                {scenes.map((sc, idx) => {
                  const isActiveBlock = sc.id === effectiveActiveSceneId;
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

                          {isActiveBlock && (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914] text-[#faf4e8]">
                              Activo
                            </span>
                          )}
                          {blockMaps.length > 0 && onOpenTacticalSession && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onOpenTacticalSession(selected, blockMaps[0]);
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

                      {/* Block Body */}
                      <div className="p-3.5 flex flex-col gap-3">
                        {isEmptyBlock ? (
                          <div className="border border-dashed border-[#8b6914]/35 rounded-lg p-4 text-center text-[11px] text-[#8b6914]">
                            Arrastra recursos o personajes desde la columna izquierda hasta aquí (o pulsa <strong>+</strong> mientras este bloque esté activo).
                          </div>
                        ) : (
                          <div className="flex flex-col gap-3">
                            {/* Escenario (Mapas / Planos — vista amplia para preparación) */}
                            {blockMaps.length > 0 && (
                              <div className="space-y-2">
                                <div className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                                  <i className="ph-bold ph-map-trifold text-[#1a5c2a] text-xs"></i>
                                  <span>Escenarios y Planos ({blockMaps.length})</span>
                                </div>
                                <div className={`grid gap-3 ${blockMaps.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
                                  {blockMaps.map(m => {
                                    const thumbSrc = (m.localImageId && localThumbs[m.localImageId]) || m.imageUrl || '';
                                    return (
                                      <div
                                        key={m.id}
                                        className="group relative rounded-xl overflow-hidden border-2 border-[#8b6914]/35 hover:border-[#d4a84b] bg-[#1a1008] shadow-sm transition-all"
                                      >
                                        <div
                                          onClick={() => setPreviewResourceId(m.id)}
                                          className={`w-full cursor-pointer overflow-hidden relative ${
                                            blockMaps.length === 1 ? 'h-48 sm:h-56' : 'h-44 sm:h-48'
                                          }`}
                                          title="Clic para ampliar y ver detalles del plano"
                                        >
                                          {thumbSrc ? (
                                            <img
                                              src={thumbSrc}
                                              alt={m.title || 'Mapa'}
                                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                                            />
                                          ) : (
                                            <div className="w-full h-full bg-[#24160b] flex flex-col items-center justify-center gap-1.5 text-[#a08060]">
                                              <i className="ph-bold ph-map-trifold text-3xl text-[#8b6914]/60"></i>
                                              <span className="text-[11px]">Sin imagen de plano</span>
                                            </div>
                                          )}
                                          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none" />
                                        </div>

                                        {/* Remove button top-right */}
                                        <button
                                          type="button"
                                          onClick={() => onToggleSceneResource?.(module.id, selected.id, sc.id, m.id)}
                                          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/65 hover:bg-[#7a1c1c] text-[#f2e0b6] hover:text-white flex items-center justify-center transition-colors border border-white/15"
                                          title="Quitar plano de este bloque"
                                        >
                                          <i className="ph-bold ph-x text-xs"></i>
                                        </button>

                                        {/* Bottom overlay bar: Title + Actions */}
                                        <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-center justify-between gap-2">
                                          <button
                                            type="button"
                                            onClick={() => setPreviewResourceId(m.id)}
                                            className="min-w-0 flex-1 text-left font-cinzel font-bold text-sm text-[#f2e0b6] hover:text-[#fde68a] truncate drop-shadow"
                                          >
                                            {m.title || 'Mapa sin título'}
                                          </button>
                                          <div className="flex items-center gap-1.5 flex-shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => setPreviewResourceId(m.id)}
                                              className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-black/65 hover:bg-black/85 text-[#f2e0b6] border border-[#d4a84b]/40 inline-flex items-center gap-1 transition-colors"
                                              title="Ver plano ampliado / compartir a celulares"
                                            >
                                              <i className="ph-bold ph-magnifying-glass-plus text-xs"></i>
                                              <span>Ver</span>
                                            </button>
                                            {onOpenTacticalSession && (
                                              <button
                                                type="button"
                                                onClick={() => onOpenTacticalSession(selected, m)}
                                                className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] border border-[#4ade80]/40 inline-flex items-center gap-1 shadow transition-colors"
                                                title="Abrir este plano en el VTT"
                                              >
                                                <i className="ph-bold ph-map-pin-area text-xs"></i>
                                                <span>Abrir VTT</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Personajes en esta escena (tarjetas limpias y uniformes) */}
                            {blockCreatures.length > 0 && (
                              <div className="space-y-2 pt-1 border-t border-[#8b6914]/15">
                                <div className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                                  <i className="ph-bold ph-users text-[#8b6914] text-xs"></i>
                                  <span>Personajes presentes ({blockCreatures.length})</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {blockCreatures.map(c => {
                                    const roleMeta = CREATURE_ROLE_META[c.type] || CREATURE_ROLE_META.neutral;
                                    const initials = (c.name || '?').slice(0, 2).toUpperCase();
                                    const merchantStock = c.isMerchant ? getCreatureForSaleItems(c) : [];
                                    const shopKey = `${sc.id}_${c.id}`;
                                    const isShopOpen = openMerchantShopKey === shopKey;
                                    return (
                                      <div
                                        key={c.id}
                                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#f0e6cc]/55 border border-[#8b6914]/30 hover:border-[#8b6914]/60 transition-colors"
                                      >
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
                                          onClick={() => onOpenCreatureSheet?.(c.id)}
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
                            )}

                            {/* Peligros y Trampas (DMG 2024) */}
                            {blockHazards.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-[9.5px] uppercase font-bold text-[#9b1c1c] flex items-center gap-1">
                                  <i className="ph-bold ph-warning-octagon"></i>
                                  <span>Peligros y Trampas ({blockHazards.length})</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {blockHazards.map(hz => (
                                    <div
                                      key={hz.id}
                                      className="p-2.5 rounded-lg bg-[#7a1c1c]/8 border border-[#9b1c1c]/35 flex flex-col gap-1"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewResourceId(hz.id)}
                                          className="font-bold text-xs text-[#2c1a0e] hover:text-[#9b1c1c] text-left truncate"
                                        >
                                          {hz.title || 'Peligro / Trampa'}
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
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Descripciones / Notas / Pistas */}
                            {blockDescriptions.length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-[9.5px] uppercase font-bold text-[#6b4c2a] flex items-center gap-1">
                                  <i className="ph-bold ph-scroll text-[#1a3a6b]"></i>
                                  <span>Descripciones y Pistas ({blockDescriptions.length})</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {blockDescriptions.map(d => {
                                    const liveCount = sessionActive
                                      ? (sessionSharedResources?.[d.id]?.targetCreatureIds?.length || 0)
                                      : 0;
                                    return (
                                      <div
                                        key={d.id}
                                        className="bg-[#f0e6cc]/55 border border-[#8b6914]/30 rounded-lg p-2 flex items-start justify-between gap-2"
                                      >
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
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Objetos y Tesoros (con agrupación en contenedores, sin botones de venta/entrega) */}
                            {(blockItems.length > 0 || (sc.containers || []).length > 0) && (() => {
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
                                            className="rounded-xl border border-[#8b6914]/45 bg-[#f0e6cc]/45 overflow-hidden"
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
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {looseItems.map(it => (
                                        <div
                                          key={it.id}
                                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#f0e6cc]/55 border border-[#8b6914]/30 hover:border-[#8b6914]/60 transition-colors"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => setPreviewResourceId(it.id)}
                                            className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-[#1a3a6b]"
                                          >
                                            <span className="w-6 h-6 rounded-lg bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                              <ItemRpgIcon item={it} size={14} />
                                            </span>
                                            <div className="min-w-0 flex-1">
                                              <div className="text-xs font-bold text-[#2c1a0e] truncate flex items-center gap-1.5">
                                                <span className="truncate">{it.title || 'Objeto'}</span>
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
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })()}

                            {/* Monstruos y Encuentros */}
                            {(blockMonsters.length > 0 || blockEncounters.length > 0) && (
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
                        )}

                        {/* Read-Aloud Narrative Box */}
                        <div className="rounded-lg bg-[#f5ead4] border border-[#8b6914]/35 border-l-4 border-l-[#8b6914] p-2.5 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                              <i className="ph-bold ph-megaphone text-[#8b6914]"></i>
                              Texto para leer en voz alta
                            </span>
                            {onSendLogEntry && (sc.readAloud || '').trim() && (
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); handleSendReadAloud(sc); }}
                                className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex items-center gap-1"
                                title="Enviar este texto narrativo al Chat / Game Log"
                              >
                                <i className="ph-bold ph-paper-plane-tilt text-[9px]"></i>
                                <span>Enviar al Chat</span>
                              </button>
                            )}
                          </div>
                          <textarea
                            value={sc.readAloud || ''}
                            onChange={e => onUpdateScene(module.id, selected.id, sc.id, { readAloud: e.target.value })}
                            placeholder="Lo que describes a los jugadores al entrar en esta escena..."
                            rows={2}
                            className="w-full text-xs italic bg-transparent text-[#2c1a0e] focus:outline-none custom-scrollbar"
                          />
                        </div>

                        {/* Skill Checks / CDs */}
                        <div className="flex flex-col gap-1.5" onClick={e => e.stopPropagation()}>
                          <div className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                            <i className="ph-bold ph-dice-twenty text-[#8b6914]"></i>
                            <span>Pruebas y CDs rápidas</span>
                          </div>
                          {(sc.checks || []).length > 0 && (
                            <div className="space-y-1.5">
                              {(sc.checks || []).map(ch => {
                                const checkKey = `${sc.id}_${ch.id}`;
                                const isExpanded = expandedCheckKey === checkKey;
                                const totalEffects = (ch.onSuccess?.length || 0) + (ch.onFailure?.length || 0);
                                return (
                                  <div
                                    key={ch.id}
                                    className="rounded-xl bg-[#f0e6cc]/55 border border-[#8b6914]/30 px-2.5 py-1.5 space-y-1.5"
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

                        {/* Non-linear Paths / Exits to other Blocks */}
                        {scenes.length > 1 && (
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

                        {/* Quick DM notes for this modular block */}
                        <textarea
                          value={sc.notes || ''}
                          onChange={e => onUpdateScene(module.id, selected.id, sc.id, { notes: e.target.value })}
                          placeholder="Notas privadas del DM (secretos, consecuencias, recordatorios...)"
                          rows={2}
                          className="w-full text-xs bg-white/70 border border-[#8b6914]/25 rounded-lg p-2 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] custom-scrollbar"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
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

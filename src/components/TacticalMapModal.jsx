import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  getGridStrokeDasharray,
  measureMapDistance,
  measureMovementWithTerrain,
  measureWaypointPathWithTerrain,
  isPointInSpellArea,
  checkPathAgainstWalls,
  clampPointToFirstWall,
  findPathAroundWalls,
  formatScaleLabel,
  fitRectToBounds,
  TOKEN_SIZES,
  getTokenDiameterPx,
  snapPointToGrid,
  snapPointToGridVertex,
  getCellPolygon,
  parseCellKey,
  cellKey,
  getAllVisibleCellKeys,
  getOccupiedCellKeys,
  traceBrushCellKeys,
  expandCellKeysByBrushSize,
  getRectCellKeys,
  computeVisibleCellKeys,
  getCreatureDarkvisionFt,
  getCreatureVisionProfile,
  computeCreatureVisionCells,
  collectMapLightSources,
  computeIlluminatedCellMap,
  computeCreatureEffectiveVisibleCells,
} from '../utils/mapGrid.js';
import { computeCroppedStageMetrics } from './modules/MapCanvasView.jsx';
const MapEditorModal = lazy(() => import('./modules/MapEditorModal.jsx'));
import VttViewBoundsOverlay, { computeDefaultBoundsAroundPlayers, clampViewBounds } from './vtt/VttViewBoundsOverlay.jsx';
import VttTokenActionMenu from './vtt/VttTokenActionMenu.jsx';
import VttTurnEconomyBar from './vtt/VttTurnEconomyBar.jsx';
import VttExamineTooltip from './vtt/VttExamineTooltip.jsx';
import VttEffectsOverlay, { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import { VttTurnRuneRing, VttTokenFrame, VttTokenHpArc, VttTokenGroundShadow } from './vtt/VttTokenVisuals.jsx';
import VttWeatherCanvas, { WEATHER_PRESETS } from './vtt/VttWeatherCanvas.jsx';
import VttSceneTransition from './vtt/VttSceneTransition.jsx';
import { playVttSfx, isVttSfxMuted, setVttSfxMuted } from '../utils/vttAudio.js';
import { VTT_PROP_TYPES, VTT_PROP_MAP, loadVttPropsStore, saveVttPropsStore } from '../utils/vttProps.js';
import ShoveModal from './ShoveModal.jsx';
import ReactionPromptModal, { getCounterspellSlots } from './ReactionPromptModal.jsx';
import { getLocalImage, saveLocalImage, storeOriginalImageFile, compressDataUrlForShare } from '../utils/moduleImageStore.js';
import ExpandableDetails from './ExpandableDetails.jsx';
import SpellTargetModal from './SpellTargetModal.jsx';
import WeaponAttackModal from './WeaponAttackModal.jsx';
import {
  parseWeaponRangeFt,
  parseCreatureSpeedFt,
  parseWeaponHitBonus,
  computeAttackAdvantageFromConditions,
  getMaxAttacksPerAction,
  spendAttackActionEconomy,
  computeHitProbabilityPct,
  computeLineOfSightAndCover,
} from '../utils/vttWeaponAttack.js';
import { computeWeaponRolls } from '../utils/weaponMath.js';
import { getExhaustionPenalty } from '../utils/combatHelpers.js';
import HealthOrb from './HealthOrb.jsx';
import { rollQuickInitiative, getCreatureInitiativeDetails } from '../hooks/useCombatLogic.js';
import TokenAvatar from './TokenAvatar.jsx';
import OrnamentalEmblem from './OrnamentalEmblem.jsx';
import {
  AREA_TOOLS,
  DM_BRUSH_TOOLS,
  WALL_TOOLS,
  AURA_COLORS,
  AURA_RADII,
  TacticalCellLayersSvg,
  TacticalTerrainLegend,
  TacticalWallsOverlaySvg,
  SpellAreaOverlaySvg,
  TokenAurasOverlaySvg,
  PinnedAreasOverlaySvg,
  MapPingOverlaySvg,
} from './TacticalOverlaysSvg.jsx';
import { CONDITIONS, PROF_BONUS } from '../constants/index.js';
import { ConditionIcon, PinRpgIcon } from './RpgStatusIcons.jsx';
import { rollDice } from '../utils/dice.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import VttGameLogTab from './vtt/VttGameLogTab.jsx';
import VttInitiativeBar from './vtt/VttInitiativeBar.jsx';
import VttOnMapTab from './vtt/VttOnMapTab.jsx';
import VttTokensTab from './vtt/VttTokensTab.jsx';
import VttScenesTab from './vtt/VttScenesTab.jsx';
import VttCombatDrawer from './vtt/VttCombatDrawer.jsx';
import { VttQuickDrawSvg, VttQuickDrawBar } from './vtt/VttQuickDrawLayer.jsx';
import { VttMultiSelectSvg, VttMultiSelectBar } from './vtt/VttMultiSelectLayer.jsx';
import { VttLightingSvg, VttLightingBar } from './vtt/VttLightingLayer.jsx';
import { VttPropsPicker, VttPropEditModal } from './vtt/VttPropsPicker.jsx';
const VttContainerModal = lazy(() => import('./vtt/VttContainerModal.jsx'));
import VttMapEventsPanel from './vtt/VttMapEventsPanel.jsx';
import VttMapStateOverlay, { VttMapStateImageLayer } from './vtt/VttMapStateOverlay.jsx';
import { getMapState, saveMapState } from '../utils/vttMapStates.js';
import { loadVttShortcuts } from '../utils/vttShortcuts.js';
import { VTT_STORES_UPDATED_EVENT, notifyVttStoresUpdated, getZoneHazardId } from '../utils/vttStagingStore.js';
import { filterRollLogForPlayer } from '../utils/playerPrivacy.js';
import { stripObsidianWikilinks } from '../utils/obsidianImport.js';

import {
  VttPinEditorModal,
  VttPinPlayPopover,
  PIN_KIND_MAP,
  loadMapPinsStore,
  saveMapPinsStore,
} from './vtt/VttPinEditorModal.jsx';
import {
  loadCheckZonesStore,
  saveCheckZonesStore,
  VttCheckZonesOverlaySvg,
  VttCheckZonePopover,
} from './vtt/VttCheckZonesOverlay.jsx';
import {
  loadHubMapId,
  saveHubMapId,
  loadSceneTree,
  saveSceneTree,
  loadSceneMeta,
  saveSceneMeta,
  autodetectSceneTreeFromPortals,
  computePlayerLocations,
  getPlayersInPortalTarget,
  computeSceneBreadcrumb,
  VttPartyOverviewPopover,
  VttPortalPromptModal,
} from './vtt/VttPartyNavigation.jsx';
import VttSceneTreeView from './vtt/VttSceneTreeView.jsx';
import { loadMusicMoods, loadSpotifyAuth, playSpotifyUri } from '../utils/spotifyService.js';
import { useFactions, getFactionRelation, getCreatureDiplomacyNode } from '../utils/factions.js';
const FactionDiplomacyModal = lazy(() => import('./vtt/FactionDiplomacyModal.jsx'));
import ResourceShareBar from './modules/ResourceShareBar.jsx';
const QuickGiveItemModal = lazy(() => import('./modules/QuickGiveItemModal.jsx'));
import { formatCoinsSummary } from '../hooks/usePartyTreasury.js';
import {
  collectKnownQuests,
  loadMapJournalEntries,
  upsertMapJournalEntry,
  removeMapJournalEntry,
} from '../utils/journalUtils.js';

function carveWallsForDoor(existingWalls, door) {
  const result = [];
  const tol = 0.015;
  const minPiece = 0.004;
  for (const w of existingWalls || []) {
    if (!w || w.kind === 'door') {
      result.push(w);
      continue;
    }
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const L = Math.hypot(dx, dy);
    if (L <= minPiece) {
      result.push(w);
      continue;
    }
    const ux = dx / L;
    const uy = dy / L;
    const dist1 = Math.abs((door.x1 - w.x1) * (-uy) + (door.y1 - w.y1) * ux);
    const dist2 = Math.abs((door.x2 - w.x1) * (-uy) + (door.y2 - w.y1) * ux);
    if (dist1 > tol || dist2 > tol) {
      result.push(w);
      continue;
    }
    const t1 = ((door.x1 - w.x1) * ux + (door.y1 - w.y1) * uy) / L;
    const t2 = ((door.x2 - w.x1) * ux + (door.y2 - w.y1) * uy) / L;
    const ovStart = Math.max(0, Math.min(t1, t2));
    const ovEnd = Math.min(1, Math.max(t1, t2));
    if (ovEnd - ovStart <= 0.002) {
      result.push(w);
      continue;
    }
    if (ovStart * L > minPiece) {
      result.push({
        ...w,
        id: `${w.id}_a_${Math.random().toString(36).slice(2, 5)}`,
        x2: w.x1 + dx * ovStart,
        y2: w.y1 + dy * ovStart,
      });
    }
    if ((1 - ovEnd) * L > minPiece) {
      result.push({
        ...w,
        id: `${w.id}_b_${Math.random().toString(36).slice(2, 5)}`,
        x1: w.x1 + dx * ovEnd,
        y1: w.y1 + dy * ovEnd,
      });
    }
  }
  result.push(door);
  return result;
}

const ZERO_SPEED_CONDS = ['Agarrado', 'Apresado', 'Paralizado', 'Aturdido', 'Petrificado', 'Inconsciente'];

function getCreatureMovementStats(creatureObj, eco, slowPenaltyFt = 0) {
  const conds = Array.isArray(creatureObj?.conditions) ? creatureObj.conditions : [];
  const immobilized = conds.some(c => ZERO_SPEED_CONDS.includes(c));
  const rawSpeed = parseCreatureSpeedFt(creatureObj);
  const exhPen = conds.includes('Agotado')
    ? Math.max(1, Math.min(6, Number(creatureObj?.exhaustionLevel) || 1)) * 5
    : 0;
  const slowPen = Math.max(0, Number(slowPenaltyFt) || 0);
  const baseFt = immobilized ? 0 : Math.max(0, rawSpeed - exhPen - slowPen);
  const bonusFt = Math.max(0, Math.round(Number(eco?.bonusMoveFt) || 0));
  const maxFt = (eco?.dashed ? baseFt * 2 : baseFt) + bonusFt;
  const usedFt = Math.max(0, Number(eco?.moveUsedFt) || 0);
  const remFt = Math.max(0, Math.round((maxFt - usedFt) * 10) / 10);
  return { immobilized, baseFt, bonusFt, maxFt, usedFt, remFt };
}

const DRAWER_TABS = [
  { id: 'general',  label: 'General',  icon: 'ph-identification-card' },
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword' },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand' },
  { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap' },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user' },
  { id: 'diario',   label: 'Diario',   icon: 'ph-book-open-text' },
];

const SAVE_STATS = [
  { key: 'str', label: 'FUE' },
  { key: 'dex', label: 'DES' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'SAB' },
  { key: 'cha', label: 'CAR' },
];

const MODULES_STORAGE_KEY = 'dndTracker_Modules';
const BOARDS_STORAGE_KEY  = 'dndTracker_TacticalBoards';
const LAYERS_STORAGE_KEY  = 'dndTracker_TacticalCellLayers';
const PINNED_AREAS_KEY    = 'dndTracker_TacticalPinnedAreas';
const WALLS_STORAGE_KEY   = 'dndTracker_TacticalWalls';
const VIEWS_STORAGE_KEY   = 'dndTracker_TacticalBoardViews';
const LAST_MAP_KEY        = 'dndTracker_LastTacticalMap';

function loadWallsStore() {
  try {
    const raw = localStorage.getItem(WALLS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveWallsStore(store) {
  try {
    localStorage.setItem(WALLS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function loadCellLayersStore() {
  try {
    const raw = localStorage.getItem(LAYERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCellLayersStore(store) {
  try {
    localStorage.setItem(LAYERS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function loadPinnedAreasStore() {
  try {
    const raw = localStorage.getItem(PINNED_AREAS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePinnedAreasStore(store) {
  try {
    localStorage.setItem(PINNED_AREAS_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function loadBoardViewsStore() {
  try {
    const raw = localStorage.getItem(VIEWS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBoardViewsStore(store) {
  try {
    localStorage.setItem(VIEWS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

const TYPE_RING = {
  player:  { border: '#38bdf8', bg: '#0c4a6e', text: '#e0f2fe', label: 'PJ' },
  enemy:   { border: '#ef4444', bg: '#7f1d1d', text: '#fee2e2', label: 'Enemigo' },
  boss:    { border: '#c084fc', bg: '#4c1d95', text: '#f3e8ff', label: 'Jefe' },
  neutral: { border: '#d4a84b', bg: '#5c3317', text: '#fef3c7', label: 'Neutral' },
};

function loadAllModuleMaps() {
  try {
    const raw = localStorage.getItem(MODULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed?.modules || []);
    const maps = [];
    for (const mod of list) {
      for (const res of (mod?.resources || [])) {
        if (res?.type === 'map' && (res.localImageId || res.imageId || res.imageUrl)) {
          maps.push({
            id: res.id,
            moduleId: mod.id,
            moduleName: mod.name || 'Módulo',
            title: res.title || 'Mapa sin título',
            imageId: res.localImageId || res.imageId || null,
            imageUrl: res.imageUrl || '',
            mapConfig: res.mapConfig || null,
            pinnedToModule: Boolean(res.pinnedToModule),
          });
        }
      }
    }
    return maps;
  } catch {
    return [];
  }
}

function loadBoardsStore() {
  try {
    const raw = localStorage.getItem(BOARDS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveBoardsStore(store) {
  try {
    localStorage.setItem(BOARDS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function buildPublicPins(pinsList = [], mapsList = []) {
  const safeMaps = Array.isArray(mapsList) ? mapsList : [];
  return (Array.isArray(pinsList) ? pinsList : [])
    .filter(p => p && Array.isArray(p.visibleTo) && p.visibleTo.length > 0)
    .map(p => {
      const isPortal = p.kind === 'portal';
      const targetTitle = isPortal
        ? (safeMaps.find(m => m.id === p.targetMapId)?.title || 'Otra escena')
        : '';
      return {
        id: p.id,
        kind: p.kind || 'note',
        label: p.label || '',
        icon: p.icon || '',
        x: p.x ?? 0.5,
        y: p.y ?? 0.5,
        description: isPortal ? '' : (p.description || ''),
        triggered: Boolean(p.triggered),
        containerId: p.containerId || '',
        resourceId: p.resourceId || '',
        ...(isPortal ? {
          targetMapId: p.targetMapId || '',
          targetMapTitle: targetTitle,
          allowPlayerUse: Boolean(p.allowPlayerUse),
        } : {}),
        visibleTo: [...p.visibleTo],
      };
    });
}

function buildPublicZones(zonesList = []) {
  return (Array.isArray(zonesList) ? zonesList : [])
    .filter(z => z && Array.isArray(z.visibleTo) && z.visibleTo.length > 0)
    .map(z => ({
      id: z.id,
      zoneType: z.zoneType || 'check',
      shape: z.shape || 'circle',
      ...(z.cx !== undefined ? { cx: z.cx } : {}),
      ...(z.cy !== undefined ? { cy: z.cy } : {}),
      ...(z.r !== undefined ? { r: z.r } : {}),
      ...(z.x !== undefined ? { x: z.x } : {}),
      ...(z.y !== undefined ? { y: z.y } : {}),
      ...(z.w !== undefined ? { w: z.w } : {}),
      ...(z.h !== undefined ? { h: z.h } : {}),
      ...(Array.isArray(z.points) ? { points: z.points } : {}),
      title: z.zoneType === 'hazard' ? (z.title || 'Peligro') : (z.skill || 'Zona'),
      note: z.zoneType === 'hazard' ? (z.note || '') : '',
      triggered: Boolean(z.triggered),
      visibleTo: [...z.visibleTo],
    }));
}

function mergeVisibleTo(current = [], toAdd = []) {
  const cur = Array.isArray(current) ? current : [];
  const add = Array.isArray(toAdd) ? toAdd : [];
  if (cur.includes('all') || add.includes('all')) return ['all'];
  return Array.from(new Set([...cur, ...add].filter(Boolean)));
}

function buildPublicProps(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter(p => {
      if (!p || !p.id) return false;
      const meta = VTT_PROP_MAP.get(p.kind);
      const isHidden = p.hidden ?? Boolean(meta?.hiddenForPlayers);
      return !isHidden;
    })
    .map(p => {
      const isLocked = Boolean(!p.unlocked && p.lockedDc);
      return {
        id: p.id,
        kind: p.kind,
        name: p.name || '',
        title: p.title || '',
        message: p.message || '',
        activated: Boolean(p.activated),
        opened: Boolean(p.opened),
        isLocked,
        resourceId: p.resourceId || '',
        scale: Number(p.scale) || 1,
        ...(p.lightFt != null ? { lightFt: Number(p.lightFt) } : {}),
        ...(p.extinguished ? { extinguished: true } : {}),
        ...(p.lit === false ? { lit: false } : {}),
        ...(p.unlocked ? { unlocked: true } : {}),
        ...(!isLocked && p.contents && typeof p.contents === 'object' ? { contents: p.contents } : {}),
        x: p.x,
        y: p.y,
      };
    });
}

function buildLightingConfig(explObj) {
  const level = ['day', 'dim', 'night', 'darkness'].includes(explObj?.ambientLevel)
    ? explObj.ambientLevel
    : 'day';
  const extraLights = Array.isArray(explObj?.extraLights) ? explObj.extraLights : [];
  const torches = explObj?.torches && typeof explObj.torches === 'object' ? explObj.torches : {};
  return { ambientLevel: level, extraLights, torches };
}

function buildPublicTokens(placementsMap, creaturesList = []) {
  const byId = new Map((creaturesList || []).map(c => [c.id, c]));
  const out = {};
  Object.entries(placementsMap || {}).forEach(([id, entry]) => {
    if (!entry || entry.hidden) return;
    const c = byId.get(id);
    if (!c) return; // Never publish orphaned tokens for deleted creatures
    if (c.type !== 'player' && !c.controlledBy && (c.conditions || []).some(cd => /^invisible$/i.test(String(cd).trim()))) return;
    out[id] = {
      x: entry.x,
      y: entry.y,
      size: entry.size || 1,
      speed: Number(c.speed ?? 30),
      groupId: c.groupId || null,
      controlledBy: c.controlledBy || null,
      aura: entry.aura || null,
    };
  });
  return out;
}

function groupCreaturesForSidebar(list) {
  const items = [];
  const groupBuckets = new Map();
  for (const c of list) {
    if (c.groupId) {
      let bucket = groupBuckets.get(c.groupId);
      if (!bucket) {
        bucket = {
          kind: 'group',
          groupId: c.groupId,
          groupName: c.groupName || c.name,
          leadType: c.type || 'enemy',
          members: [],
        };
        groupBuckets.set(c.groupId, bucket);
        items.push(bucket);
      }
      bucket.members.push(c);
    } else {
      items.push({ kind: 'single', creature: c });
    }
  }
  return items;
}

/**
 * Fullscreen Interactive Tactical Battleboard Modal (DM)
 * - Loads any map from Modules (preserving crop, rotation & square/hex grid)
 * - Places, drags, resizes (1×1..4×4), snaps and hides/reveals creature tokens
 * - Measures movement distance live in ft/m while dragging a token
 * - Highlights active combat turn and marks defeated (0 HP) creatures
 */
export default function TacticalMapModal({
  isVisible = true,
  creatures = [],
  round = 1,
  turnIndex = -1,
  onNextTurn = null,
  onPrevTurn = null,
  initialMapId = null,
  initialResource = null, // optional direct resource object when opened from Modules
  initialSessionId = null, // optional pre-selected session from Modules > Sesiones
  initialSceneBlockId = null, // optional pre-selected scene block from Modules > Sesiones
  autoPlaceNonce = 0,
  openNonce = 0,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  tacticalBoard = null,
  onPublishBoard = null,
  onSyncBoardTokens = null,
  onSyncBoardLayers = null,
  onSyncBoardPinnedAreas = null,
  onSyncBoardWalls = null,
  onSyncBoardProps = null,
  onSendBoardPing = null,
  onSendBoardVfx = null,
  onSetBoardSettings = null,
  onStopBoard = null,
  rollLog = [],
  onSendLogEntry = null,
  onClearRolls = null,
  onAddCreature = null,
  onSelectCreature = null,
  combatActions = null, // { onApplyHpChange, onToggleCondition, onUpdate, onUpdateWeapon, ... }
  onNavigateView = null,
  onSwitchToCombat = null,
  onClose,
  partyTreasury = null,
  onAddPartyCoins = null,
  onOpenTreasury = null,
  onOpenDmScreen = null,
  onOpenAoeModal = null,
  onGiveItemToPlayer = null,
  onAddPartyItem = null,
  onSpendPartyCoins = null,
  onUpdateCreature = null,
  musicOpen = false,
  onToggleMusic = null,
}) {
  const [mapsRefreshTick, setMapsRefreshTick] = useState(0);
  const [gridEditorOpen, setGridEditorOpen] = useState(false);
  const [renamingMap, setRenamingMap] = useState(false);
  const [renameMapDraft, setRenameMapDraft] = useState('');
  const creatureMap = useMemo(() => new Map(creatures.map(c => [c.id, c])), [creatures]);

  const allMaps = useMemo(() => {
    const list = loadAllModuleMaps();
    if (initialResource && !list.some(m => m.id === initialResource.id)) {
      list.unshift({
        id: initialResource.id,
        moduleId: initialResource.moduleId || '',
        moduleName: initialResource.moduleName || 'Módulo',
        title: initialResource.title || 'Mapa',
        imageId: initialResource.localImageId || initialResource.imageId || null,
        imageUrl: initialResource.imageUrl || '',
        mapConfig: initialResource.mapConfig || null,
      });
    }
    return list;
  }, [initialResource, isVisible, mapsRefreshTick]);

  const [selectedMapId, setSelectedMapId] = useState(() => {
    if (initialMapId && allMaps.some(m => m.id === initialMapId)) return initialMapId;
    if (initialResource?.id) return initialResource.id;
    const saved = localStorage.getItem(LAST_MAP_KEY);
    if (saved && allMaps.some(m => m.id === saved)) return saved;
    return allMaps[0]?.id || '';
  });

  // Sync selected map if DM opens a specific map from Modules while already mounted
  useEffect(() => {
    const targetId = initialMapId || initialResource?.id || null;
    if (targetId && allMaps.some(m => m.id === targetId)) {
      setSelectedMapId(targetId);
    }
  }, [initialMapId, initialResource?.id, allMaps, openNonce]);

  const activeMap = useMemo(
    () => allMaps.find(m => m.id === selectedMapId) || allMaps[0] || null,
    [allMaps, selectedMapId]
  );

  // Load full-res image from IndexedDB (or fallback to imageUrl)
  const [imageSrc, setImageSrc] = useState('');
  const [loadingImg, setLoadingImg] = useState(false);

  useEffect(() => {
    if (!activeMap) {
      setImageSrc('');
      return;
    }
    try { localStorage.setItem(LAST_MAP_KEY, activeMap.id); } catch { /* ignore */ }
    let cancelled = false;
    if (activeMap.imageId) {
      setLoadingImg(true);
      getLocalImage(activeMap.imageId)
        .then(rec => {
          if (!cancelled) setImageSrc(rec?.dataUrl || activeMap.imageUrl || '');
        })
        .catch(() => {
          if (!cancelled) setImageSrc(activeMap.imageUrl || '');
        })
        .finally(() => {
          if (!cancelled) setLoadingImg(false);
        });
    } else {
      setImageSrc(activeMap.imageUrl || '');
      setLoadingImg(false);
    }
    return () => { cancelled = true; };
  }, [activeMap]);

  // Persistent token positions per map: { [creatureId]: { x, y, size, hidden, aura } }
  const [boardsStore, setBoardsStore] = useState(() => loadBoardsStore());
  const [layersStore, setLayersStore] = useState(() => loadCellLayersStore());
  const [pinnedAreasStore, setPinnedAreasStore] = useState(() => loadPinnedAreasStore());
  const [wallsStore, setWallsStore] = useState(() => loadWallsStore());
  const [showWallsToPlayers, setShowWallsToPlayers] = useState(false);
  const [localShowToAbsent, setLocalShowToAbsent] = useState(false);
  const [showWallsDm, setShowWallsDm] = useState(true);
  const [wallSnapToVertex, setWallSnapToVertex] = useState(true);
  const [climbDc, setClimbDc] = useState(15); // Reference Athletics DC for climbable walls (DM-only)
  const [draftWall, setDraftWall] = useState(null); // { x1, y1, x2, y2, kind }
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [activePing, setActivePing] = useState(null);
  const pingTimerRef = useRef(null);
  const lastRemotePingIdRef = useRef(null);
  const [pinLabelInput, setPinLabelInput] = useState('');
  const [aoeDmgInput, setAoeDmgInput] = useState('');
  const [auraEditorOpen, setAuraEditorOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, normX, normY, creatureId, cellK, coord }
  const [ctxHpInput, setCtxHpInput] = useState('');
  const [ctxSubmenu, setCtxSubmenu] = useState(null); // null | 'conditions' | 'clues'
  const [vttMode, setVttMode] = useState('play'); // 'play' | 'design' | 'structure'
  const [playerPreview, setPlayerPreview] = useState(false);
  const [previewPlayerId, setPreviewPlayerId] = useState('');
  const previewLiveVisibleCellsRef = useRef(null);
  const [fullscreenVtt, setFullscreenVtt] = useState(() => {
    try {
      return localStorage.getItem('dndTracker_VttImmersive') === '1';
    } catch {
      return false;
    }
  });

  const [weatherStore, setWeatherStore] = useState(() => {
    try {
      const raw = localStorage.getItem('dndTracker_VttWeather');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const activeWeather = activeMap?.id ? (weatherStore[activeMap.id] || 'none') : 'none';
  const handleSetMapWeather = useCallback((weatherId) => {
    if (!activeMap?.id) return;
    setWeatherStore(prev => {
      const next = { ...prev, [activeMap.id]: weatherId };
      try {
        localStorage.setItem('dndTracker_VttWeather', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [activeMap?.id]);

  useEffect(() => {
    try {
      localStorage.setItem('dndTracker_VttImmersive', fullscreenVtt ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [fullscreenVtt]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!isVisible) return;
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== 'I' && e.key !== 'i') return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setFullscreenVtt(v => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVisible]);
  const [mapPinsStore, setMapPinsStore] = useState(() => loadMapPinsStore());
  const [checkZonesStore, setCheckZonesStore] = useState(() => loadCheckZonesStore());
  const [drawingCheckZone, setDrawingCheckZone] = useState(null); // { check, shape: 'circle'|'rect'|'freehand', existingZoneId? }
  const [checkZoneDrag, setCheckZoneDrag] = useState(null); // { startX, startY, curX, curY, points }
  const [draggingCheckZone, setDraggingCheckZone] = useState(null); // { id, startClientX, startClientY, startNormX, startNormY, dx, dy, moved }
  const [activeCheckZone, setActiveCheckZone] = useState(null);
  const [editingPin, setEditingPin] = useState(null); // pin draft for VttPinEditorModal
  const [activePlayPin, setActivePlayPin] = useState(null); // pin open in VttPinPlayPopover
  const [previewInspectedPin, setPreviewInspectedPin] = useState(null); // pin inspected in Vista PJ
  const [draggingPin, setDraggingPin] = useState(null); // { id, startClientX, startClientY, curX, curY, moved }
  const [draggingProp, setDraggingProp] = useState(null); // { id, startClientX, startClientY, curX, curY, moved }
  const draggingPropRef = useRef(null);
  draggingPropRef.current = draggingProp;
  const [pickingSpawnForPin, setPickingSpawnForPin] = useState(null); // { sourceMapId, pinDraft }
  const [portalToast, setPortalToast] = useState('');
  const [portalPrompt, setPortalPrompt] = useState(null); // { pin, isReturnJump }
  const [showPinsInPlay, setShowPinsInPlay] = useState(true);
  const [lastPortalOrigin, setLastPortalOrigin] = useState(null); // { mapId, title, spawnX, spawnY }
  const [hubMapId, setHubMapId] = useState(() => loadHubMapId());
  const [sceneTree, setSceneTree] = useState(() => loadSceneTree());
  const [sceneMeta, setSceneMeta] = useState(() => loadSceneMeta());
  const lastNonStructureModeRef = useRef('play');
  const sessionCameraRef = useRef({}); // mapId -> { zoom, pan }
  const musicMoods = useMemo(() => loadMusicMoods(), [isVisible]);
  const [explorationStore, setExplorationStore] = useState(() => {
    try {
      const raw = localStorage.getItem('dndTracker_TacticalExploration');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [partyOverviewOpen, setPartyOverviewOpen] = useState(false);
  const [mapJournalIds, setMapJournalIds] = useState(() => new Set(loadMapJournalEntries().map(e => e.id)));
  const knownQuests = useMemo(() => collectKnownQuests(creatures), [creatures, mapJournalIds]);
  const {
    factions, addFaction, updateFaction, removeFaction, getFactionById,
    factionRelations, setFactionRelation, replaceFactionRelations,
  } = useFactions();
  const [diplomacyOpen, setDiplomacyOpen] = useState(false);

  const playerCreatures = useMemo(
    () => (creatures || []).filter(c => c?.type === 'player'),
    [creatures]
  );

  const playerLocations = useMemo(
    () => computePlayerLocations(playerCreatures, boardsStore, allMaps, activeMap?.id, hubMapId),
    [playerCreatures, boardsStore, allMaps, activeMap?.id, hubMapId]
  );

  const splitScenesCount = useMemo(
    () => new Set(playerCreatures.map(p => playerLocations.get(p.id)?.mapId).filter(Boolean)).size,
    [playerCreatures, playerLocations]
  );

  const handleSelectPreviewPlayer = useCallback((nextId) => {
    setPreviewPlayerId(nextId);
    setSelectedCreatureId(nextId);
    setPreviewInspectedPin(null);
    const loc = playerLocations.get(nextId);
    if (loc?.mapId && loc.mapId !== activeMap?.id) {
      setSelectedMapId(loc.mapId);
    }
  }, [playerLocations, activeMap?.id]);

  const handleTogglePlayerPreview = useCallback(() => {
    if (playerPreview) {
      setPlayerPreview(false);
      return;
    }
    const currentSimId = previewPlayerId || playerCreatures[0]?.id || '';
    const currentSimLoc = currentSimId ? playerLocations.get(currentSimId) : null;
    let nextSimId = currentSimId;
    if (currentSimLoc?.mapId && currentSimLoc.mapId === activeMap?.id) {
      setPreviewPlayerId(currentSimId);
    } else {
      const pjOnActiveMap = playerCreatures.find(p => playerLocations.get(p.id)?.mapId === activeMap?.id);
      if (pjOnActiveMap) {
        nextSimId = pjOnActiveMap.id;
        setPreviewPlayerId(pjOnActiveMap.id);
      } else if (currentSimId) {
        setPreviewPlayerId(currentSimId);
        if (currentSimLoc?.mapId && currentSimLoc.mapId !== activeMap?.id) {
          setSelectedMapId(currentSimLoc.mapId);
        }
      }
    }
    // Reset DM tools/selections so Vista PJ starts cleanly as the player
    setTool('move');
    setOpenFlyout(null);
    setOpenMenu(null);
    setContextMenu(null);
    setActionMenuCreatureId(null);
    setActivePropId(null);
    if (nextSimId) setSelectedCreatureId(nextSimId);
    setPlayerPreview(true);
  }, [playerPreview, previewPlayerId, playerCreatures, playerLocations, activeMap?.id]);

  const sceneBreadcrumb = useMemo(
    () => computeSceneBreadcrumb(hubMapId, activeMap?.id, allMaps, mapPinsStore, sceneTree),
    [hubMapId, activeMap?.id, allMaps, mapPinsStore, sceneTree]
  );

  const handleSetSceneParent = useCallback((childId, parentId) => {
    setSceneTree(prev => {
      const next = { ...prev };
      if (!parentId) {
        delete next[childId];
      } else {
        next[childId] = parentId;
      }
      saveSceneTree(next);
      return next;
    });
  }, []);

  const handleAutodetectSceneTree = useCallback(() => {
    const detected = autodetectSceneTreeFromPortals(allMaps, mapPinsStore, hubMapId || activeMap?.id || '');
    setSceneTree(detected);
    saveSceneTree(detected);
    const count = Object.keys(detected).length;
    setPortalToast(count > 0 ? `Estructura detectada (${count} conexión${count > 1 ? 'es' : ''})` : 'No se encontraron portales para enlazar');
    setTimeout(() => setPortalToast(''), 3000);
  }, [allMaps, mapPinsStore, hubMapId, activeMap?.id]);

  const handleClearSceneTree = useCallback(() => {
    setSceneTree({});
    saveSceneTree({});
  }, []);

  const handleUpdateSceneMeta = useCallback((mapId, patch) => {
    if (!mapId || !patch) return;
    setSceneMeta(prev => {
      const cur = prev[mapId] || {};
      const next = { ...prev, [mapId]: { ...cur, ...patch } };
      saveSceneMeta(next);
      return next;
    });
  }, []);

  const triggerSceneAtmosphere = useCallback((mapId) => {
    if (!mapId) return;
    const meta = sceneMeta[mapId];
    if (!meta?.moodId) return;
    const mood = musicMoods.find(m => m.id === meta.moodId);
    if (!mood?.uri) return;
    const auth = loadSpotifyAuth();
    if (!auth?.accessToken) return;
    playSpotifyUri(mood.uri, '', true).catch(() => {
      // Silently ignore if no active Spotify device is playing
    });
  }, [sceneMeta, musicMoods]);

  const handleMakeMainScene = useCallback((mapId) => {
    if (!mapId) return;
    setHubMapId(mapId);
    saveHubMapId(mapId);
    // Re-root the branch so `mapId` becomes the top root (inverting ancestor links along its chain)
    setSceneTree(prev => {
      const next = { ...prev };
      const chain = [];
      const seen = new Set();
      let cur = mapId;
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        chain.push(cur);
        cur = next[cur] || '';
      }
      // chain = [mapId, oldParent, oldGrandParent, ...]
      delete next[mapId];
      for (let i = 1; i < chain.length; i += 1) {
        next[chain[i]] = chain[i - 1];
      }
      saveSceneTree(next);
      return next;
    });
    const m = allMaps.find(x => x.id === mapId);
    setPortalToast(`Escena Principal: ${m?.title || 'Mapa'}`);
    setTimeout(() => setPortalToast(''), 2600);
  }, [allMaps]);

  const toggleHubMap = useCallback((mapId) => {
    setHubMapId(prev => {
      const next = prev === mapId ? '' : mapId;
      saveHubMapId(next);
      return next;
    });
  }, []);

  // Move a single creature (usually a PJ) cleanly to another scene's entrance (removing it from other scenes)
  const handleMoveCreatureToScene = useCallback((creatureId, targetMapId, opts = {}) => {
    if (!creatureId || !targetMapId) return;
    const targetMap = allMaps.find(m => m.id === targetMapId);
    const creature = creatures.find(c => c.id === creatureId);
    if (!targetMap || !creature) return;

    // Look for a portal from current scene -> targetMapId to use its exact spawn point
    const curPins = activeMap?.id ? (mapPinsStore[activeMap.id] || []) : [];
    const matchingPortal = curPins.find(p => p?.kind === 'portal' && p.targetMapId === targetMapId);
    const baseX = typeof opts.spawnX === 'number'
      ? opts.spawnX
      : (typeof matchingPortal?.spawnX === 'number' ? matchingPortal.spawnX : 0.5);
    const baseY = typeof opts.spawnY === 'number'
      ? opts.spawnY
      : (typeof matchingPortal?.spawnY === 'number' ? matchingPortal.spawnY : 0.5);

    setBoardsStore(prev => {
      const nextStore = { ...prev };
      let prevTok = null;
      // Remove this creature from other scenes so PJs never exist in 2 scenes at once
      if (creature.type === 'player') {
        for (const mid of Object.keys(nextStore)) {
          if (mid === targetMapId) continue;
          if (nextStore[mid]?.[creatureId]) {
            if (!prevTok) prevTok = nextStore[mid][creatureId];
            const copy = { ...nextStore[mid] };
            delete copy[creatureId];
            nextStore[mid] = copy;
          }
        }
      } else if (activeMap?.id && nextStore[activeMap.id]?.[creatureId]) {
        prevTok = nextStore[activeMap.id][creatureId];
        const copy = { ...nextStore[activeMap.id] };
        delete copy[creatureId];
        nextStore[activeMap.id] = copy;
      }

      const targetPlacements = { ...(nextStore[targetMapId] || {}) };
      // Nudge slightly if another token is right on top of (baseX, baseY)
      const occupied = Object.entries(targetPlacements).filter(([id]) => id !== creatureId).map(([, pos]) => pos);
      const offsets = [[0, 0], [0.045, 0], [-0.045, 0], [0, 0.045], [0, -0.045], [0.045, 0.045], [-0.045, 0.045]];
      let chosenX = baseX;
      let chosenY = baseY;
      for (const [ox, oy] of offsets) {
        const cx = Math.max(0.04, Math.min(0.96, baseX + ox));
        const cy = Math.max(0.04, Math.min(0.96, baseY + oy));
        if (!occupied.some(o => Math.hypot((o.x ?? 0) - cx, (o.y ?? 0) - cy) < 0.025)) {
          chosenX = cx;
          chosenY = cy;
          break;
        }
      }

      targetPlacements[creatureId] = {
        ...(prevTok || targetPlacements[creatureId] || {}),
        x: chosenX,
        y: chosenY,
        size: prevTok?.size || targetPlacements[creatureId]?.size || 1,
        hidden: false,
      };
      nextStore[targetMapId] = targetPlacements;
      saveBoardsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: targetMapId, keys: ['boards'] });

      // Keep live board synced if either active or target map is currently live
      if (tacticalBoard?.active && tacticalBoard?.mapId && onSyncBoardTokens) {
        const liveId = tacticalBoard.mapId;
        if (liveId === targetMapId || liveId === activeMap?.id) {
          onSyncBoardTokens(buildPublicTokens(nextStore[liveId] || {}, creatures));
        }
      }
      return nextStore;
    });

    setPortalToast(`🚪 ${creature.name} → ${targetMap.title}`);
    setTimeout(() => setPortalToast(''), 3000);
  }, [allMaps, creatures, activeMap?.id, mapPinsStore, tacticalBoard?.active, tacticalBoard?.mapId, onSyncBoardTokens]);

  // Gather ALL player creatures onto the currently viewed scene in clean formation
  const handleGatherAllPlayersHere = useCallback(() => {
    if (!activeMap?.id || playerCreatures.length === 0) return;
    const targetId = activeMap.id;
    const offsets = [
      [0, 0], [0.045, 0], [-0.045, 0], [0, 0.045], [0, -0.045],
      [0.045, 0.045], [-0.045, 0.045], [0.045, -0.045], [-0.045, -0.045],
    ];
    setBoardsStore(prev => {
      const nextStore = { ...prev };
      const targetPlacements = { ...(nextStore[targetId] || {}) };
      playerCreatures.forEach((pj, idx) => {
        let prevTok = targetPlacements[pj.id] || null;
        for (const mid of Object.keys(nextStore)) {
          if (mid === targetId) continue;
          if (nextStore[mid]?.[pj.id]) {
            if (!prevTok) prevTok = nextStore[mid][pj.id];
            const copy = { ...nextStore[mid] };
            delete copy[pj.id];
            nextStore[mid] = copy;
          }
        }
        if (!targetPlacements[pj.id]) {
          const [ox, oy] = offsets[idx % offsets.length];
          targetPlacements[pj.id] = {
            ...(prevTok || {}),
            x: Math.max(0.04, Math.min(0.96, 0.5 + ox)),
            y: Math.max(0.04, Math.min(0.96, 0.5 + oy)),
            size: prevTok?.size || 1,
            hidden: false,
          };
        }
      });
      nextStore[targetId] = targetPlacements;
      saveBoardsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: targetId, keys: ['boards'] });
      if (tacticalBoard?.active && tacticalBoard?.mapId === targetId && onSyncBoardTokens) {
        onSyncBoardTokens(buildPublicTokens(targetPlacements, creatures));
      }
      return nextStore;
    });
    setPortalToast(`🧲 Todos los PJs reunidos en ${activeMap.title}`);
    setTimeout(() => setPortalToast(''), 3000);
  }, [activeMap?.id, activeMap?.title, playerCreatures, tacticalBoard?.active, tacticalBoard?.mapId, onSyncBoardTokens, creatures]);
  const mapPins = useMemo(
    () => (activeMap?.id ? (mapPinsStore[activeMap.id] || []) : []),
    [mapPinsStore, activeMap?.id]
  );

  const updateMapPins = useCallback((updater, mapIdOverride = null) => {
    const mid = mapIdOverride || activeMap?.id;
    if (!mid) return;
    setMapPinsStore(prev => {
      const cur = prev[mid] || [];
      const nextList = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [mid]: nextList };
      saveMapPinsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: mid, keys: ['pins'] });
      if (tacticalBoard?.active && tacticalBoard?.mapId === mid && onSetBoardSettings) {
        onSetBoardSettings({ publicPins: buildPublicPins(nextList, allMaps) });
      }
      return nextStore;
    });
  }, [activeMap?.id, tacticalBoard?.active, tacticalBoard?.mapId, onSetBoardSettings, allMaps]);

  // Place or focus a scene resource (item or clue/description) as an interactive pin on the active map
  const handlePlaceResourcePin = useCallback((res) => {
    if (!res || !activeMap?.id) return;
    const existing = (mapPinsStore[activeMap.id] || []).find(p => p.resourceId === res.id);
    if (existing) {
      setShowPinsInPlay(true);
      setActivePlayPin(existing);
      return;
    }
    const isItem = res.type === 'item';
    const curCount = (mapPinsStore[activeMap.id] || []).length;
    const x = Math.min(0.86, Math.max(0.14, 0.45 + (curCount % 4) * 0.055));
    const y = Math.min(0.86, Math.max(0.14, 0.45 + Math.floor(curCount / 4) * 0.065));
    const newPin = {
      id: `pin_res_${res.id}_${Date.now()}`,
      kind: isItem ? 'object' : 'note',
      resourceId: res.id,
      resourceType: res.type,
      label: res.title || (isItem ? 'Objeto' : 'Pista'),
      icon: isItem ? 'ph-package' : 'ph-magnifying-glass',
      x,
      y,
      description: res.content || res.description || '',
      dcCheck: res.detectDc ? `Percepción/Inv. CD ${res.detectDc}` : '',
      category: isItem ? 'loot' : 'clue',
      triggered: false,
    };
    updateMapPins(list => [...list, newPin]);
    setShowPinsInPlay(true);
    setPortalToast(
      isItem
        ? `Objeto colocado en la escena: ${newPin.label} (arrástralo para ubicarlo)`
        : `Pista colocada en la escena: ${newPin.label} (arrástrala para ubicarla)`
    );
    setTimeout(() => setPortalToast(''), 3000);
  }, [activeMap?.id, mapPinsStore, updateMapPins]);

  const handleRemoveResourcePin = useCallback((resourceId) => {
    if (!resourceId || !activeMap?.id) return;
    updateMapPins(list => list.filter(p => p.resourceId !== resourceId));
  }, [activeMap?.id, updateMapPins]);

  // Place or focus a scene container (holding multiple items) as an interactive pin on the active map
  const handlePlaceContainerPin = useCallback((ctr, containedItems = []) => {
    if (!ctr || !activeMap?.id) return;
    const existing = (mapPinsStore[activeMap.id] || []).find(p => p.containerId === ctr.id);
    if (existing) {
      setShowPinsInPlay(true);
      setActivePlayPin(existing);
      return;
    }
    const curCount = (mapPinsStore[activeMap.id] || []).length;
    const x = Math.min(0.86, Math.max(0.14, 0.45 + (curCount % 4) * 0.055));
    const y = Math.min(0.86, Math.max(0.14, 0.45 + Math.floor(curCount / 4) * 0.065));
    const newPin = {
      id: `pin_ctr_${ctr.id}_${Date.now()}`,
      kind: 'object',
      containerId: ctr.id,
      containedResourceIds: [...(ctr.itemIds || [])],
      deliveredItems: {},
      maxSlots: ctr.maxSlots ?? '',
      maxWeight: ctr.maxWeight ?? '',
      label: ctr.title || 'Contenedor',
      icon: 'ph-package',
      x,
      y,
      description: containedItems.length > 0
        ? `Contiene ${containedItems.length} objeto${containedItems.length === 1 ? '' : 's'}.`
        : 'Contenedor vacío.',
      dcCheck: '',
      category: 'loot',
      triggered: false,
    };
    updateMapPins(list => [...list, newPin]);
    setShowPinsInPlay(true);
    setPortalToast(`Contenedor colocado en la escena: ${newPin.label} (arrástralo para ubicarlo)`);
    setTimeout(() => setPortalToast(''), 3000);
  }, [activeMap?.id, mapPinsStore, updateMapPins]);

  const handleRemoveContainerPin = useCallback((containerId) => {
    if (!containerId || !activeMap?.id) return;
    updateMapPins(list => list.filter(p => p.containerId !== containerId));
  }, [activeMap?.id, updateMapPins]);

  const checkZones = useMemo(
    () => (activeMap?.id ? (checkZonesStore[activeMap.id] || []) : []),
    [checkZonesStore, activeMap?.id]
  );

  const updateCheckZones = useCallback((updater, mapIdOverride = null) => {
    const mid = mapIdOverride || activeMap?.id;
    if (!mid) return;
    setCheckZonesStore(prev => {
      const cur = prev[mid] || [];
      const nextList = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [mid]: nextList };
      saveCheckZonesStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: mid, keys: ['zones'] });
      if (tacticalBoard?.active && tacticalBoard?.mapId === mid && onSetBoardSettings) {
        onSetBoardSettings({ publicZones: buildPublicZones(nextList) });
      }
      return nextStore;
    });
  }, [activeMap?.id, tacticalBoard?.active, tacticalBoard?.mapId, onSetBoardSettings]);

  const handleStartDrawCheckZone = useCallback((check, shape = 'circle', existingZoneId = null) => {
    if (!check || !activeMap?.id) return;
    setShowPinsInPlay(true);
    setActiveCheckZone(null);
    setDrawingCheckZone({ zoneType: 'check', check, shape, existingZoneId });
  }, [activeMap?.id]);

  const handleStartDrawHazardZone = useCallback((hazard, shape = 'circle', existingZoneId = null) => {
    if (!hazard || !activeMap?.id) return;
    setShowPinsInPlay(true);
    setActiveCheckZone(null);
    setDrawingCheckZone({ zoneType: 'hazard', hazard, shape, existingZoneId });
  }, [activeMap?.id]);

  const handleRemoveCheckZone = useCallback((idOrCheckId) => {
    if (!idOrCheckId || !activeMap?.id) return;
    updateCheckZones(list => list.filter(z => z.id !== idOrCheckId && z.checkId !== idOrCheckId && getZoneHazardId(z) !== idOrCheckId));
  }, [activeMap?.id, updateCheckZones]);

  const handleSavePortalLinkFromTree = useCallback((parentMapId, childMapId, { fromX, fromY, toX, toY, label, bidirectional }) => {
    if (!parentMapId || !childMapId) return;
    const parentMap = allMaps.find(m => m.id === parentMapId);
    const childMap = allMaps.find(m => m.id === childMapId);
    let outPinId = `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    // 1. Create or update outgoing portal on parentMap
    updateMapPins(list => {
      const idx = list.findIndex(p => p.kind === 'portal' && p.targetMapId === childMapId);
      if (idx >= 0) {
        outPinId = list[idx].id;
        return list.map((p, i) =>
          i === idx
            ? {
                ...p,
                label: label || p.label || childMap?.title || 'Ir a escena',
                x: fromX,
                y: fromY,
                spawnX: toX,
                spawnY: toY,
              }
            : p
        );
      }
      return [
        ...list,
        {
          id: outPinId,
          kind: 'portal',
          label: label || childMap?.title || 'Ir a escena',
          icon: 'ph-door-open',
          x: fromX,
          y: fromY,
          targetMapId: childMapId,
          spawnX: toX,
          spawnY: toY,
          autoMovePlayers: true,
          autoProjectPlayers: true,
          description: '',
          dcCheck: '',
          triggered: false,
        },
      ];
    }, parentMapId);

    // 2. Optionally create or update paired return portal on childMap
    if (bidirectional) {
      updateMapPins(list => {
        const idx = list.findIndex(
          p => p.kind === 'portal' && (p.pairedPinId === outPinId || p.targetMapId === parentMapId)
        );
        const returnLabel = `Salir a ${parentMap?.title || 'escena anterior'}`;
        if (idx >= 0) {
          return list.map((p, i) =>
            i === idx
              ? {
                  ...p,
                  x: toX,
                  y: toY,
                  spawnX: fromX,
                  spawnY: fromY,
                  targetMapId: parentMapId,
                  pairedPinId: outPinId,
                }
              : p
          );
        }
        return [
          ...list,
          {
            id: `pin_${Date.now()}_ret_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'portal',
            label: returnLabel,
            icon: 'ph-door-open',
            x: toX,
            y: toY,
            targetMapId: parentMapId,
            spawnX: fromX,
            spawnY: fromY,
            autoMovePlayers: true,
            autoProjectPlayers: true,
            pairedPinId: outPinId,
            description: '',
            dcCheck: '',
            triggered: false,
          },
        ];
      }, childMapId);
    }

    setPortalToast(
      bidirectional
        ? `Waypoints guardados: ${parentMap?.title || 'Origen'} ↔ ${childMap?.title || 'Destino'}`
        : `Waypoint guardado: ${parentMap?.title || 'Origen'} → ${childMap?.title || 'Destino'}`
    );
    setTimeout(() => setPortalToast(''), 3000);
  }, [allMaps, updateMapPins]);

  const handleSwitchVttMode = useCallback((nextMode) => {
    if (nextMode === 'play' || nextMode === 'design') {
      lastNonStructureModeRef.current = nextMode;
    }
    setVttMode(nextMode);
    setOpenFlyout(null);
    setContextMenu(null);
    if (nextMode !== 'play') {
      setPlayerPreview(false);
    }
    if (nextMode === 'play') {
      setDraftWall(null);
      setPickingSpawnForPin(null);
      setTool(cur => (['move', 'ruler', 'ping', 'fog', 'cone', 'circle', 'ray', 'cube'].includes(cur) ? cur : 'move'));
    }
  }, []);
  const placements = useMemo(
    () => (activeMap?.id ? (boardsStore[activeMap.id] || {}) : {}),
    [boardsStore, activeMap?.id]
  );
  const placementsRef = useRef(placements);
  placementsRef.current = placements;
  const lastDmWriteByCreatureRef = useRef({});
  const cellLayers = useMemo(
    () => (activeMap?.id ? (layersStore[activeMap.id] || {}) : {}),
    [layersStore, activeMap?.id]
  );
  const cellLayersRef = useRef(cellLayers);
  cellLayersRef.current = cellLayers;
  const pinnedAreas = useMemo(
    () => (activeMap?.id ? (pinnedAreasStore[activeMap.id] || []) : []),
    [pinnedAreasStore, activeMap?.id]
  );
  const walls = useMemo(
    () => (activeMap?.id ? (wallsStore[activeMap.id] || []) : []),
    [wallsStore, activeMap?.id]
  );
  const wallsRef = useRef(walls);
  wallsRef.current = walls;

  const isThisMapLive = Boolean(
    sessionActive && tacticalBoard?.active && activeMap?.id && tacticalBoard?.mapId === activeMap.id
  );
  const allowPlayerMove = Boolean(tacticalBoard?.allowPlayerMove);
  const effectiveShowToAbsent = isThisMapLive
    ? Boolean(tacticalBoard?.showMapToAbsentPlayers)
    : localShowToAbsent;

  // Live bidirectional sync with Modulos -> Sesiones (SessionMapPlanner)
  // Also pushes updates straight to Firestore when the edited map is currently live!
  useEffect(() => {
    const onStoresUpdated = (e) => {
      if (e?.detail?.source === 'vtt') return;
      const keys = Array.isArray(e?.detail?.keys) ? new Set(e.detail.keys) : null;
      const refreshAll = !keys;
      const mapIdChanged = !e?.detail?.mapId || e.detail.mapId === activeMap?.id;
      const pushLive = Boolean(isThisMapLive && activeMap?.id && mapIdChanged);

      if (refreshAll || keys.has('boards')) {
        const nextBoards = loadBoardsStore();
        setBoardsStore(nextBoards);
        if (activeMap?.id) {
          placementsRef.current = nextBoards[activeMap.id] || {};
          if (pushLive && onSyncBoardTokens) {
            onSyncBoardTokens(buildPublicTokens(nextBoards[activeMap.id] || {}, creatures));
          }
        }
      }
      if (refreshAll || keys.has('layers')) {
        const nextLayers = loadCellLayersStore();
        setLayersStore(nextLayers);
        if (activeMap?.id) {
          cellLayersRef.current = nextLayers[activeMap.id] || {};
          if (pushLive && onSyncBoardLayers) {
            onSyncBoardLayers(nextLayers[activeMap.id] || {});
          }
        }
      }
      if (refreshAll || keys.has('walls')) {
        const nextWalls = loadWallsStore();
        setWallsStore(nextWalls);
        if (activeMap?.id) {
          wallsRef.current = nextWalls[activeMap.id] || [];
          if (pushLive && onSyncBoardWalls) {
            onSyncBoardWalls(nextWalls[activeMap.id] || []);
          }
        }
      }
      const nextPinsChanged = refreshAll || keys.has('pins');
      const nextZonesChanged = refreshAll || keys.has('zones');
      let nextPins = null;
      let nextZones = null;
      if (nextPinsChanged) {
        nextPins = loadMapPinsStore();
        setMapPinsStore(nextPins);
      }
      if (nextZonesChanged) {
        nextZones = loadCheckZonesStore();
        setCheckZonesStore(nextZones);
      }
      if (pushLive && onSetBoardSettings && (nextPinsChanged || nextZonesChanged)) {
        const patch = {};
        if (nextPinsChanged && nextPins) patch.publicPins = buildPublicPins(nextPins[activeMap.id] || [], allMaps);
        if (nextZonesChanged && nextZones) patch.publicZones = buildPublicZones(nextZones[activeMap.id] || []);
        onSetBoardSettings(patch);
      }
      if (refreshAll || keys.has('props')) {
        const nextProps = loadVttPropsStore();
        setVttPropsStore(nextProps);
        if (pushLive && onSyncBoardProps) {
          onSyncBoardProps(buildPublicProps(nextProps[activeMap.id] || []));
        }
      }
    };
    window.addEventListener(VTT_STORES_UPDATED_EVENT, onStoresUpdated);
    return () => window.removeEventListener(VTT_STORES_UPDATED_EVENT, onStoresUpdated);
  }, [
    activeMap?.id,
    isThisMapLive,
    creatures,
    allMaps,
    onSyncBoardTokens,
    onSyncBoardLayers,
    onSyncBoardWalls,
    onSyncBoardProps,
    onSetBoardSettings,
  ]);

  const updateWalls = useCallback((updater, { syncNow = true } = {}) => {
    if (!activeMap?.id) return;
    const cur = wallsRef.current || [];
    const nextList = typeof updater === 'function' ? updater(cur) : updater;
    wallsRef.current = nextList;
    setWallsStore(prev => {
      const nextStore = { ...prev, [activeMap.id]: nextList };
      saveWallsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: activeMap.id, keys: ['walls'] });
      return nextStore;
    });
    if (syncNow && isThisMapLive && onSyncBoardWalls) {
      onSyncBoardWalls(nextList);
    }
  }, [activeMap?.id, isThisMapLive, onSyncBoardWalls]);

  const updatePinnedAreas = useCallback((updater) => {
    if (!activeMap?.id) return;
    setPinnedAreasStore(prev => {
      const cur = prev[activeMap.id] || [];
      const nextList = typeof updater === 'function' ? updater(cur) : updater;
      const nextStore = { ...prev, [activeMap.id]: nextList };
      savePinnedAreasStore(nextStore);
      if (isThisMapLive && onSyncBoardPinnedAreas) {
        onSyncBoardPinnedAreas(nextList);
      }
      return nextStore;
    });
  }, [activeMap?.id, isThisMapLive, onSyncBoardPinnedAreas]);

  const showPingLocal = useCallback((ping) => {
    if (!ping) return;
    clearTimeout(pingTimerRef.current);
    setActivePing(ping);
    pingTimerRef.current = setTimeout(() => setActivePing(null), 2500);
  }, []);

  useEffect(() => () => clearTimeout(pingTimerRef.current), []);

  // Show incoming shared pings from players
  useEffect(() => {
    const p = tacticalBoard?.lastPing;
    if (!isThisMapLive || !p || !p.id) return;
    if (lastRemotePingIdRef.current === p.id) return;
    lastRemotePingIdRef.current = p.id;
    if (Date.now() - (p.ts || 0) < 6000) {
      showPingLocal(p);
    }
  }, [isThisMapLive, tacticalBoard?.lastPing, showPingLocal]);

  const updateCellLayers = useCallback((updater, { syncNow = true } = {}) => {
    if (!activeMap?.id) return;
    const cur = cellLayersRef.current || {};
    const nextMapLayers = typeof updater === 'function' ? updater(cur) : updater;
    cellLayersRef.current = nextMapLayers;
    setLayersStore(prev => {
      const nextStore = { ...prev, [activeMap.id]: nextMapLayers };
      saveCellLayersStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: activeMap.id, keys: ['layers'] });
      return nextStore;
    });
    if (syncNow && isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(nextMapLayers);
    }
  }, [activeMap?.id, isThisMapLive, onSyncBoardLayers]);

  const updatePlacements = useCallback((updater, { skipCloudSync = false, touchedIds = null } = {}) => {
    if (!activeMap?.id) return;
    const cur = placementsRef.current || {};
    const nextMapBoard = typeof updater === 'function' ? updater(cur) : updater;
    placementsRef.current = nextMapBoard;
    setBoardsStore(prev => {
      const nextStore = { ...prev, [activeMap.id]: nextMapBoard };
      saveBoardsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: activeMap.id, keys: ['boards'] });
      return nextStore;
    });
    if (!skipCloudSync && isThisMapLive && onSyncBoardTokens) {
      const now = Date.now();
      const ids = touchedIds || Object.keys(nextMapBoard || {});
      ids.forEach(cid => { lastDmWriteByCreatureRef.current[cid] = now; });
      onSyncBoardTokens(buildPublicTokens(nextMapBoard, creatures));
    }
  }, [activeMap?.id, isThisMapLive, onSyncBoardTokens, creatures]);

  // Receive player self-moves from Firestore when this map is live (per-creature debounce so other players' moves are never dropped)
  useEffect(() => {
    if (!isThisMapLive || !tacticalBoard?.tokens || !activeMap?.id) return;
    const now = Date.now();
    setBoardsStore(prev => {
      const cur = prev[activeMap.id] || {};
      let changed = false;
      const next = { ...cur };
      Object.entries(tacticalBoard.tokens).forEach(([cid, remotePos]) => {
        const local = cur[cid];
        if (!local || local.hidden) return;
        const lastDmTs = lastDmWriteByCreatureRef.current[cid] || 0;
        if (now - lastDmTs < 900) return;
        const dx = Math.abs((local.x ?? 0) - (remotePos.x ?? 0));
        const dy = Math.abs((local.y ?? 0) - (remotePos.y ?? 0));
        if (dx > 0.001 || dy > 0.001) {
          next[cid] = { ...local, x: remotePos.x, y: remotePos.y };
          changed = true;
        }
      });
      if (!changed) return prev;
      const nextStore = { ...prev, [activeMap.id]: next };
      saveBoardsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: activeMap.id, keys: ['boards'] });
      return nextStore;
    });
  }, [isThisMapLive, tacticalBoard?.tokens, activeMap?.id]);

  // Keep published token metadata (speed, groupId, controlledBy) in sync if DM edits them while live
  const metaSyncSigRef = useRef('');
  useEffect(() => {
    if (!isThisMapLive || !onSyncBoardTokens) return;
    const pub = buildPublicTokens(placementsRef.current, creatures);
    const sig = Object.entries(pub)
      .map(([id, t]) => `${id}:${t.speed}:${t.groupId || ''}:${t.controlledBy || ''}`)
      .sort()
      .join('|');
    if (metaSyncSigRef.current && metaSyncSigRef.current !== sig) {
      onSyncBoardTokens(pub);
    }
    metaSyncSigRef.current = sig;
  }, [isThisMapLive, creatures, onSyncBoardTokens]);

  const handleProjectToPlayers = async () => {
    if (!activeMap || !imageSrc || !onPublishBoard || publishing) return;
    setPublishing(true);
    setPublishError('');
    try {
      const cloudImageUrl = imageSrc.startsWith('data:image/')
        ? await compressDataUrlForShare(imageSrc, { maxDimension: 1400, maxBytes: 520 * 1024 })
        : imageSrc;
      const res = await onPublishBoard({
        mapId: activeMap.id,
        title: activeMap.title,
        imageUrl: cloudImageUrl,
        mapConfig: activeMap.mapConfig || null,
        allowPlayerMove: tacticalBoard?.allowPlayerMove !== undefined ? Boolean(tacticalBoard.allowPlayerMove) : true,
        tokens: buildPublicTokens(placements, creatures),
        cellLayers,
        pinnedAreas,
        walls,
        publicPins: buildPublicPins(mapPins, allMaps),
        publicZones: buildPublicZones(checkZones),
        props: buildPublicProps(vttPropsStore[activeMap.id] || []),
        showWallsToPlayers,
        showMapToAbsentPlayers: effectiveShowToAbsent,
        viewBounds: explorationCfg.enabled ? activeViewBounds : null,
        visionConfig: explorationCfg.enabled
          ? {
              dynamic: explorationCfg.dynamicVision,
              lighting: explorationCfg.lighting,
              radiusCells: explorationCfg.radiusCells,
              torches: explorationCfg.torches,
              resetNonce: explorationCfg.resetNonce,
            }
          : null,
        lightingConfig: buildLightingConfig(explorationCfg),
      });
      if (res && res.ok === false) {
        setPublishError(res.error || 'No se pudo proyectar el mapa.');
      }
    } catch (err) {
      setPublishError(err?.message || 'Error al proyectar el mapa.');
    } finally {
      setPublishing(false);
    }
  };

  // AboveVTT-style scene toggle: project ANY map from Módulos to players without forcing the DM off their current scene
  const handleTogglePlayersMap = async (targetMap) => {
    if (!targetMap || !sessionActive || !onPublishBoard || publishing) return;
    if (tacticalBoard?.active && tacticalBoard?.mapId === targetMap.id) {
      onStopBoard?.();
      return;
    }
    setPublishing(true);
    setPublishError('');
    try {
      let src = targetMap.imageUrl || '';
      if (targetMap.imageId) {
        const localImg = await getLocalImage(targetMap.imageId);
        if (localImg?.dataUrl) src = localImg.dataUrl;
      }
      if (!src) {
        setPublishError('Esa escena no tiene imagen cargada.');
        return;
      }
      const cloudImageUrl = src.startsWith('data:image/')
        ? await compressDataUrlForShare(src, { maxDimension: 1400, maxBytes: 520 * 1024 })
        : src;
      const targetPlacements = boardsStore[targetMap.id] || {};
      const targetLayers = layersStore[targetMap.id] || {};
      const targetPinned = pinnedAreasStore[targetMap.id] || [];
      const targetWalls = wallsStore[targetMap.id] || [];
      const targetExpl = explorationStore[targetMap.id] || null;
      const targetViewBounds = targetExpl?.enabled
        ? (targetExpl.viewBounds
          ? clampViewBounds(targetExpl.viewBounds)
          : computeDefaultBoundsAroundPlayers(playerCreatures.map(p => targetPlacements[p.id]).filter(Boolean)))
        : null;
      const res = await onPublishBoard({
        mapId: targetMap.id,
        title: targetMap.title,
        imageUrl: cloudImageUrl,
        mapConfig: targetMap.mapConfig || null,
        allowPlayerMove: tacticalBoard?.allowPlayerMove !== undefined ? Boolean(tacticalBoard.allowPlayerMove) : true,
        tokens: buildPublicTokens(targetPlacements, creatures),
        cellLayers: targetLayers,
        pinnedAreas: targetPinned,
        walls: targetWalls,
        publicPins: buildPublicPins(mapPinsStore[targetMap.id] || [], allMaps),
        publicZones: buildPublicZones(checkZonesStore[targetMap.id] || []),
        props: buildPublicProps(vttPropsStore[targetMap.id] || []),
        showWallsToPlayers,
        showMapToAbsentPlayers: localShowToAbsent,
        viewBounds: targetViewBounds,
        visionConfig: targetExpl?.enabled
          ? {
              dynamic: targetExpl.dynamicVision !== false,
              lighting: targetExpl.lighting === 'dark' ? 'dark' : 'bright',
              radiusCells: Number(targetExpl.radiusCells) || 6,
              torches: targetExpl.torches && typeof targetExpl.torches === 'object' ? targetExpl.torches : {},
              resetNonce: Number(targetExpl.resetNonce) || 0,
            }
          : null,
        lightingConfig: buildLightingConfig(targetExpl),
      });
      if (res && res.ok === false) {
        setPublishError(res.error || 'No se pudo proyectar el mapa.');
      }
    } catch (err) {
      setPublishError(err?.message || 'Error al proyectar el mapa.');
    } finally {
      setPublishing(false);
    }
  };

  // Execute a Portal pin in Play mode: move chosen PJs to destination spawn, switch DM scene, and project if desired
  const handleActivatePortal = async (pin, { isReturnJump = false, selectedPlayerIds = null, projectToPlayers = undefined } = {}) => {
    const targetMap = allMaps.find(m => m.id === pin?.targetMapId);
    if (!targetMap) {
      setPortalToast('La escena destino ya no existe.');
      setTimeout(() => setPortalToast(''), 3000);
      return;
    }

    if (!isReturnJump && activeMap?.id && activeMap.id !== targetMap.id) {
      setLastPortalOrigin({
        mapId: activeMap.id,
        title: activeMap.title || 'Escena anterior',
        spawnX: typeof pin.x === 'number' ? pin.x : 0.5,
        spawnY: typeof pin.y === 'number' ? pin.y : 0.5,
      });
    } else if (isReturnJump) {
      setLastPortalOrigin(null);
    }

    let updatedTargetPlacements = { ...(boardsStore[targetMap.id] || {}) };
    let movedCount = 0;

    const shouldMoveAny = Array.isArray(selectedPlayerIds)
      ? selectedPlayerIds.length > 0
      : (pin.autoMovePlayers !== false);

    if (shouldMoveAny) {
      const currentPlacements = boardsStore[activeMap?.id] || {};
      const allPjs = creatures.filter(c => c.type === 'player');
      let toMove;
      if (Array.isArray(selectedPlayerIds)) {
        const chosenSet = new Set(selectedPlayerIds);
        toMove = allPjs.filter(c => chosenSet.has(c.id));
      } else {
        const activePlayers = allPjs.filter(c => Boolean(currentPlacements[c.id]));
        toMove = activePlayers.length > 0 ? activePlayers : allPjs;
      }

      const baseX = typeof pin.spawnX === 'number' ? pin.spawnX : 0.5;
      const baseY = typeof pin.spawnY === 'number' ? pin.spawnY : 0.5;
      const offsets = [
        [0, 0], [0.045, 0], [-0.045, 0], [0, 0.045], [0, -0.045],
        [0.045, 0.045], [-0.045, 0.045], [0.045, -0.045], [-0.045, -0.045],
      ];

      const movedIdSet = new Set(toMove.map(p => p.id));
      toMove.forEach((pj, idx) => {
        const [ox, oy] = offsets[idx % offsets.length];
        // Find previous token appearance from any scene
        let prevTok = currentPlacements[pj.id] || updatedTargetPlacements[pj.id] || null;
        if (!prevTok) {
          for (const mid of Object.keys(boardsStore)) {
            if (boardsStore[mid]?.[pj.id]) {
              prevTok = boardsStore[mid][pj.id];
              break;
            }
          }
        }
        updatedTargetPlacements[pj.id] = {
          ...(prevTok || {}),
          x: Math.max(0.04, Math.min(0.96, baseX + ox)),
          y: Math.max(0.04, Math.min(0.96, baseY + oy)),
          size: prevTok?.size || 1,
          hidden: false,
        };
        movedCount += 1;
      });

      if (movedCount > 0) {
        setBoardsStore(prev => {
          const nextStore = { ...prev };
          // Remove moved PJs from all other scenes so they never duplicate
          for (const mid of Object.keys(nextStore)) {
            if (mid === targetMap.id) continue;
            const board = nextStore[mid];
            if (!board) continue;
            let touched = false;
            const copy = { ...board };
            movedIdSet.forEach(pid => {
              if (copy[pid]) {
                delete copy[pid];
                touched = true;
              }
            });
            if (touched) nextStore[mid] = copy;
          }
          nextStore[targetMap.id] = updatedTargetPlacements;
          saveBoardsStore(nextStore);
          notifyVttStoresUpdated({ source: 'vtt', mapId: targetMap.id, keys: ['boards'] });
          return nextStore;
        });
      }
    }

    setSelectedMapId(targetMap.id);
    // Trigger linked Spotify mood automatically when transitioning with PJs (not Ctrl-peek)
    if (!Array.isArray(selectedPlayerIds) || selectedPlayerIds.length > 0 || projectToPlayers !== false) {
      triggerSceneAtmosphere(targetMap.id);
    }
    setPortalToast(
      movedCount > 0
        ? `Entrando a ${targetMap.title} (${movedCount} PJ${movedCount > 1 ? 's' : ''} movidos)`
        : `Cambiando a ${targetMap.title}`
    );
    setTimeout(() => setPortalToast(''), 3500);

    const shouldProject = typeof projectToPlayers === 'boolean'
      ? projectToPlayers
      : (pin.autoProjectPlayers !== false);

    if (sessionActive && shouldProject && onPublishBoard && !publishing) {
      setPublishing(true);
      setPublishError('');
      try {
        let src = targetMap.imageUrl || '';
        if (targetMap.imageId) {
          const localImg = await getLocalImage(targetMap.imageId);
          if (localImg?.dataUrl) src = localImg.dataUrl;
        }
        if (src) {
          const cloudImageUrl = src.startsWith('data:image/')
            ? await compressDataUrlForShare(src, { maxDimension: 1400, maxBytes: 520 * 1024 })
            : src;
          const targetLayers = layersStore[targetMap.id] || {};
          const targetPinned = pinnedAreasStore[targetMap.id] || [];
          const targetWalls = wallsStore[targetMap.id] || [];
          const targetExpl = explorationStore[targetMap.id] || null;
          const targetViewBounds = targetExpl?.enabled
            ? (targetExpl.viewBounds
              ? clampViewBounds(targetExpl.viewBounds)
              : computeDefaultBoundsAroundPlayers(playerCreatures.map(p => updatedTargetPlacements[p.id]).filter(Boolean)))
            : null;
          await onPublishBoard({
            mapId: targetMap.id,
            title: targetMap.title,
            imageUrl: cloudImageUrl,
            mapConfig: targetMap.mapConfig || null,
            allowPlayerMove: tacticalBoard?.allowPlayerMove !== undefined ? Boolean(tacticalBoard.allowPlayerMove) : true,
            tokens: buildPublicTokens(updatedTargetPlacements, creatures),
            cellLayers: targetLayers,
            pinnedAreas: targetPinned,
            walls: targetWalls,
            publicPins: buildPublicPins(mapPinsStore[targetMap.id] || [], allMaps),
            publicZones: buildPublicZones(checkZonesStore[targetMap.id] || []),
            props: buildPublicProps(vttPropsStore[targetMap.id] || []),
            showWallsToPlayers,
            showMapToAbsentPlayers: localShowToAbsent,
            viewBounds: targetViewBounds,
            visionConfig: targetExpl?.enabled
              ? {
                  dynamic: targetExpl.dynamicVision !== false,
                  lighting: targetExpl.lighting === 'dark' ? 'dark' : 'bright',
                  radiusCells: Number(targetExpl.radiusCells) || 6,
                  torches: targetExpl.torches && typeof targetExpl.torches === 'object' ? targetExpl.torches : {},
                  resetNonce: Number(targetExpl.resetNonce) || 0,
                }
              : null,
            lightingConfig: buildLightingConfig(targetExpl),
          });
        }
      } catch (err) {
        setPublishError(err?.message || 'Error al proyectar la escena destino.');
      } finally {
        setPublishing(false);
      }
    }
  };

  const handleSpawnModuleNpc = (npc) => {
    if (!onAddCreature) return;
    const created = onAddCreature({
      name: npc.title || 'PNJ',
      type: 'neutral',
      hp: '10',
      ac: '10',
      initiative: '0',
      quantity: '1',
      actionDescription: [npc.role, npc.content].filter(Boolean).join(' — '),
    });
    if (Array.isArray(created) && created[0]) {
      placeCreature(created[0].id);
    }
  };

  const handleDeployModuleEncounter = (enc) => {
    if (!onAddCreature || !Array.isArray(enc.enemies)) return;
    const newIds = [];
    for (const enemy of enc.enemies) {
      const name = (enemy.name || '').trim();
      if (!name) continue;
      const created = onAddCreature({
        name,
        type: 'enemy',
        hp: String(enemy.hp || '10'),
        ac: String(enemy.ac || '12'),
        initiative: '0',
        quantity: String(enemy.count || 1),
      });
      if (Array.isArray(created)) {
        created.forEach(c => newIds.push(c.id));
      }
    }
    if (newIds.length > 0) {
      placeCreatureGroup(newIds);
    }
  };

  // Map & viewport geometry
  const cfg = useMemo(() => normalizeMapConfig(activeMap?.mapConfig), [activeMap?.mapConfig]);
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [availSize, setAvailSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [mapLocked, setMapLocked] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showTerrainLayers, setShowTerrainLayers] = useState(true);
  const [savedFlash, setSavedFlash] = useState(false);
  const savedFlashTimerRef = useRef(null);
  const [tool, setTool] = useState('move'); // 'move' | 'ruler'|'circle'|'cone'|'cube'|'ray' | 'fog'|'difficult'|'cover-half'|'cover-three'|'elevation'|'eraser' | 'ping'
  const [brushSize, setBrushSize] = useState(1); // 1 | 2 | 3
  const [brushShape, setBrushShape] = useState('free'); // 'free' | 'rect'
  const [brushMode, setBrushMode] = useState('auto'); // 'auto' | 'paint' | 'erase'
  const [brushRect, setBrushRect] = useState(null); // { p1, p2, paintMode }
  const [openFlyout, setOpenFlyout] = useState(null); // null | 'measure' | 'fog' | 'terrain' | 'walls'
  const [lastAreaTool, setLastAreaTool] = useState('ruler');
  const [lastTerrainTool, setLastTerrainTool] = useState('difficult');
  const [lastWallTool, setLastWallTool] = useState('wall');
  const paletteRef = useRef(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [ctrlPressed, setCtrlPressed] = useState(false);
  const [dmUndoCount, setDmUndoCount] = useState(0);
  const dmUndoStackRef = useRef([]);
  const [elevationValue, setElevationValue] = useState(10);
  const [openMenu, setOpenMenu] = useState(null); // null | 'view' | 'live'
  const menuBarRef = useRef(null);
  const [ruler, setRuler] = useState(null); // { kind, p1, p2 }
  const [selectedCreatureId, setSelectedCreatureId] = useState(null);
  const [combatDrawerId, setCombatDrawerId] = useState(null);
  const [quickDrawOpen, setQuickDrawOpen] = useState(false);
  const [quickDrawStrokes, setQuickDrawStrokes] = useState([]);
  const [quickDrawMode, setQuickDrawMode] = useState('freehand');
  const [quickDrawColor, setQuickDrawColor] = useState('#f5d07a');
  const [quickDrawSize, setQuickDrawSize] = useState(5.5);
  const [multiSelectOpen, setMultiSelectOpen] = useState(false);
  const [multiSelectedIds, setMultiSelectedIds] = useState([]);
  const [marqueeBox, setMarqueeBox] = useState(null);
  const [lightingOpen, setLightingOpen] = useState(false);
  const [placingLight, setPlacingLight] = useState(false);
  const [newLightRadiusFt, setNewLightRadiusFt] = useState(30);
  const [editingPropId, setEditingPropId] = useState(null);
  const [openContainerPropId, setOpenContainerPropId] = useState(null);
  const [mapEventsOpen, setMapEventsOpen] = useState(false);
  const [mapState, setMapState] = useState({ layers: [], events: [] });
  const [layerDataUrls, setLayerDataUrls] = useState({});
  const [paintingEventId, setPaintingEventId] = useState(null);
  const [highlightedEventId, setHighlightedEventId] = useState(null);
  const [previewLayerId, setPreviewLayerId] = useState(null);
  const [stateBPreviewOpacity, setStateBPreviewOpacity] = useState(0);
  useEffect(() => {
    const id = activeMap?.id;
    setPaintingEventId(null);
    setHighlightedEventId(null);
    setPreviewLayerId(null);
    setStateBPreviewOpacity(0);
    if (!id) {
      setMapState({ layers: [], events: [] });
      setLayerDataUrls({});
      return;
    }
    const st = getMapState(id);
    setMapState(st);
    let alive = true;
    Promise.all(
      (st.layers || []).map(async (layer) => {
        if (!layer.imageId) return [layer.id, ''];
        try {
          const rec = await getLocalImage(layer.imageId);
          return [layer.id, rec?.dataUrl || ''];
        } catch {
          return [layer.id, ''];
        }
      })
    ).then((entries) => {
      if (!alive) return;
      const nextMap = {};
      for (const [lid, url] of entries) {
        if (url) nextMap[lid] = url;
      }
      setLayerDataUrls(nextMap);
    });
    return () => { alive = false; };
  }, [activeMap?.id]);
  const handleChangeMapState = useCallback((next) => {
    setMapState(next);
    if (activeMap?.id) saveMapState(activeMap.id, next);
  }, [activeMap?.id]);
  const handleUpdateLayerDataUrl = useCallback((layerId, url) => {
    setLayerDataUrls(prev => {
      const next = { ...prev };
      if (url) next[layerId] = url;
      else delete next[layerId];
      return next;
    });
  }, []);
  const [vttShortcuts, setVttShortcuts] = useState(() => loadVttShortcuts());
  useEffect(() => {
    const onUpdate = (e) => {
      setVttShortcuts(e?.detail || loadVttShortcuts());
    };
    window.addEventListener('dnd-vtt-shortcuts-updated', onUpdate);
    return () => window.removeEventListener('dnd-vtt-shortcuts-updated', onUpdate);
  }, []);
  const [actionMenuCreatureId, setActionMenuCreatureId] = useState(null);
  const [placingCreatureId, setPlacingCreatureId] = useState(null);
  const [pendingSpellAoe, setPendingSpellAoe] = useState(null); // { spellName, areaKind, sizeFt, areaLabel, saveAbility, dc, dice, damageType }
  const [pendingSpellTarget, setPendingSpellTarget] = useState(null); // { spellName, mode, maxTargets, repeatable, autoHit, ignoreWalls, ..., casterPos, selections }
  const [spellTargetModalConfig, setSpellTargetModalConfig] = useState(null);
  const [pendingWeaponAttack, setPendingWeaponAttack] = useState(null); // { attackerId, weapon, rangeInfo, speedFt, attackerPos, hoveredTargetId, proposedApproach }
  const [weaponAttackModalState, setWeaponAttackModalState] = useState(null);
  const [turnEconomy, setTurnEconomy] = useState({}); // { [creatureId]: { action, bonus, reaction, moveUsedFt, dashed, dodged } }
  const turnEconomyRef = useRef({});
  turnEconomyRef.current = turnEconomy;
  const [masteryEffects, setMasteryEffects] = useState({ vex: {}, sap: {}, slowFt: {} });
  const masteryEffectsRef = useRef({ vex: {}, sap: {}, slowFt: {} });
  masteryEffectsRef.current = masteryEffects;
  const [helpBuffs, setHelpBuffs] = useState({}); // { [beneficiaryId]: { helperId, helperName, ts } }
  const helpBuffsRef = useRef({});
  helpBuffsRef.current = helpBuffs;
  const [pendingPhysicalAction, setPendingPhysicalAction] = useState(null); // { kind: 'shove'|'throw_potion'|'jump'|'help', actorId, actorPos, rangeFt, potionItem?, diceExpr?, hoverPt? }
  const [shoveModalState, setShoveModalState] = useState(null); // { attacker, target }
  const [reactionPrompt, setReactionPrompt] = useState(null); // { kind: 'opportunity_attack' | 'counterspell', ... }
  const [floatingTexts, setFloatingTexts] = useState([]); // BG3 Floating Combat Text popups over tokens
  const [tokenPulseById, setTokenPulseById] = useState({}); // { [creatureId]: 'hit' | 'heal' }
  const [hoveredExamineId, setHoveredExamineId] = useState(null);
  const [turnStartNotice, setTurnStartNotice] = useState(null); // { creatureId, name, isDying, hazards, concentration }
  const [turnBanner, setTurnBanner] = useState(null); // { id, name, round, type }
  const [newRoundPrompt, setNewRoundPrompt] = useState(null); // { round } | null
  const pendingInitResetTurnRef = useRef(false);
  const prevRoundStateRef = useRef({ round, active: turnIndex >= 0 });
  const [sfxMuted, setSfxMuted] = useState(() => isVttSfxMuted());
  const [shiftHeld, setShiftHeld] = useState(false);
  const [vttPropsStore, setVttPropsStore] = useState(() => loadVttPropsStore());
  const [placingPropKind, setPlacingPropKind] = useState(null); // null | prop type id
  const [activePropId, setActivePropId] = useState(null);
  const [propsMenuOpen, setPropsMenuOpen] = useState(false);
  const turnBannerTimerRef = useRef(null);
  const pausedCombatRef = useRef(null);
  const examineTimerRef = useRef(null);
  const prevHpByIdRef = useRef(new Map());
  const prevCondsByIdRef = useRef(new Map());

  const pushFloatingText = useCallback((creatureId, text, tone = 'status') => {
    const pos = placementsRef.current?.[creatureId];
    if (!pos || !text) return;
    const id = `ft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const jitterX = (Math.random() - 0.5) * 0.014;
    const jitterY = tone === 'crit' || tone === 'reaction' ? -0.02 : 0;
    setFloatingTexts(prev => [...prev.slice(-14), { id, creatureId, x: pos.x + jitterX, y: pos.y + jitterY, text, tone }]);
    setTimeout(() => {
      setFloatingTexts(prev => prev.filter(f => f.id !== id));
    }, 1650);
    if (isThisMapLive && onSendBoardVfx) {
      onSendBoardVfx({ id, kind: 'float_text', creatureId, x: pos.x, y: pos.y, text, tone });
    }
  }, [isThisMapLive, onSendBoardVfx]);

  // Mirror local VFX events (slash, projectile, AoE, heal, shield, jump, move_trail) to live online players
  const vfxLiveRef = useRef({ live: false, send: null });
  vfxLiveRef.current = { live: Boolean(isThisMapLive), send: onSendBoardVfx };
  useEffect(() => {
    const onVfx = (ev) => {
      const { live, send } = vfxLiveRef.current;
      if (!live || typeof send !== 'function') return;
      const d = ev?.detail;
      if (!d || !d.kind || d._fromRemote) return;
      send({
        id: d.id || `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: d.kind,
        fromId: d.fromId || null,
        toId: d.toId || null,
        targetId: d.targetId || null,
        fromPos: d.fromPos || null,
        toPos: d.toPos || null,
        pos: d.pos || null,
        damageType: d.damageType || '',
        crit: Boolean(d.crit),
        miss: Boolean(d.miss),
        color: d.color || '',
        radiusPx: d.radiusPx || null,
        points: Array.isArray(d.points) ? d.points.slice(0, 8) : null,
      });
    };
    window.addEventListener('dnd-vtt-vfx', onVfx);
    return () => window.removeEventListener('dnd-vtt-vfx', onVfx);
  }, []);

  const triggerTokenPulse = useCallback((creatureId, kind) => {
    setTokenPulseById(prev => ({ ...prev, [creatureId]: kind }));
    setTimeout(() => {
      setTokenPulseById(prev => {
        if (prev[creatureId] !== kind) return prev;
        const copy = { ...prev };
        delete copy[creatureId];
        return copy;
      });
    }, 520);
  }, []);

  useEffect(() => {
    const onFloatEvent = (ev) => {
      const d = ev?.detail;
      if (!d?.creatureId || !d?.text) return;
      pushFloatingText(d.creatureId, d.text, d.tone || 'status');
    };
    window.addEventListener('dnd-vtt-float-text', onFloatEvent);
    return () => window.removeEventListener('dnd-vtt-float-text', onFloatEvent);
  }, [pushFloatingText]);

  useEffect(() => {
    const prevMap = prevHpByIdRef.current;
    const prevConds = prevCondsByIdRef.current;
    const nextMap = new Map();
    const nextConds = new Map();
    (creatures || []).forEach(c => {
      if (!c) return;
      const curHp = Number(c.currentHp ?? 0);
      nextMap.set(c.id, curHp);
      const curCondList = Array.isArray(c.conditions) ? c.conditions : [];
      nextConds.set(c.id, new Set(curCondList));
      if (prevMap.has(c.id)) {
        const prevHp = prevMap.get(c.id);
        const delta = curHp - prevHp;
        if (delta !== 0 && placementsRef.current?.[c.id]) {
          pushFloatingText(
            c.id,
            delta < 0 ? `${delta} PG` : `+${delta} PG`,
            delta < 0 ? 'damage' : 'heal'
          );
          triggerTokenPulse(c.id, delta < 0 ? 'hit' : 'heal');
          if (delta > 0) {
            emitVttVfx({ kind: 'heal', targetId: c.id });
          }
        }
      }
      if (prevConds.has(c.id) && placementsRef.current?.[c.id]) {
        const oldSet = prevConds.get(c.id);
        curCondList.forEach(cond => {
          if (cond && !oldSet.has(cond)) {
            pushFloatingText(c.id, String(cond).toUpperCase(), 'status');
          }
        });
      }
    });
    prevHpByIdRef.current = nextMap;
    prevCondsByIdRef.current = nextConds;
  }, [creatures, pushFloatingText, triggerTokenPulse]);
  const [drawerTab, setDrawerTab] = useState('combate');
  const [drawerHpInput, setDrawerHpInput] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('dndTracker_VttSidebarOpen');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch { /* ignore */ }
    return true;
  });
  const toggleSidebarOpen = (nextVal) => {
    setSidebarOpen(prev => {
      const resolved = typeof nextVal === 'boolean' ? nextVal : !prev;
      try { localStorage.setItem('dndTracker_VttSidebarOpen', String(resolved)); } catch { /* ignore */ }
      return resolved;
    });
  };
  const [rightTab, setRightTab] = useState('tokens'); // 'log' | 'tokens' | 'scenes' | 'groups'
  const [selectedSessionId, setSelectedSessionId] = useState(initialSessionId || 'all');
  const [selectedSceneBlockId, setSelectedSceneBlockId] = useState(null);
  const readActiveModuleSnap = useCallback(() => {
    try {
      const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
      const savedId = localStorage.getItem('dndTracker_ActiveModuleId');
      return (
        (savedId && list.find(m => m.id === savedId)) ||
        list.find(m => (m.players || []).length > 0 || (m.resources || []).length > 0) ||
        list[0] ||
        null
      );
    } catch {
      return null;
    }
  }, []);
  const [activeModuleSnap, setActiveModuleSnap] = useState(() => readActiveModuleSnap());

  useEffect(() => {
    if (isVisible) {
      setActiveModuleSnap(readActiveModuleSnap());
    }
  }, [isVisible, readActiveModuleSnap]);

  useEffect(() => {
    const onUpdated = () => {
      setActiveModuleSnap(readActiveModuleSnap());
      setMapsRefreshTick(t => t + 1);
    };
    window.addEventListener('dnd-modules-updated', onUpdated);
    return () => window.removeEventListener('dnd-modules-updated', onUpdated);
  }, [readActiveModuleSnap]);

  // Keep live players' mapConfig in sync when grid/crop changes from VTT or SessionMapPlanner
  const lastSyncedMapConfigRef = useRef('');
  useEffect(() => {
    if (!isThisMapLive || !activeMap?.id || !onSetBoardSettings) return;
    const cfgJson = JSON.stringify(activeMap.mapConfig || null);
    const sig = `${activeMap.id}:${cfgJson}`;
    if (!lastSyncedMapConfigRef.current || !lastSyncedMapConfigRef.current.startsWith(`${activeMap.id}:`)) {
      lastSyncedMapConfigRef.current = sig;
      return;
    }
    if (lastSyncedMapConfigRef.current !== sig) {
      lastSyncedMapConfigRef.current = sig;
      onSetBoardSettings({ mapConfig: activeMap.mapConfig || null });
    }
  }, [isThisMapLive, activeMap?.id, activeMap?.mapConfig, onSetBoardSettings]);

  useEffect(() => {
    if (!initialSessionId) return;
    const snap = readActiveModuleSnap();
    const targetSess = (snap?.sessions || []).find(s => s.id === initialSessionId);
    setSelectedSessionId(initialSessionId);
    if (targetSess && (targetSess.scenes || []).length > 0) {
      const explicitBlock = initialSceneBlockId
        ? targetSess.scenes.find(sc => sc.id === initialSceneBlockId)
        : null;
      const matchingBlock = explicitBlock
        || (initialMapId ? targetSess.scenes.find(sc => (sc.resourceIds || []).includes(initialMapId)) : null);
      setSelectedSceneBlockId((matchingBlock || targetSess.scenes[0]).id);
    }
  }, [initialSessionId, initialSceneBlockId, initialMapId, openNonce, readActiveModuleSnap]);
  const [vttPreviewResourceId, setVttPreviewResourceId] = useState(null);
  const [vttPreviewLocalSrc, setVttPreviewLocalSrc] = useState('');
  const [vttGiveItemResource, setVttGiveItemResource] = useState(null);
  const [vttGiveMerchantId, setVttGiveMerchantId] = useState('');
  const [vttGivePinId, setVttGivePinId] = useState('');
  const [vttGiveContainerItemId, setVttGiveContainerItemId] = useState('');

  const moduleSessions = activeModuleSnap?.sessions || [];
  const selectedModuleSession = useMemo(
    () => (selectedSessionId === 'all' ? null : moduleSessions.find(s => s.id === selectedSessionId) || null),
    [selectedSessionId, moduleSessions]
  );

  const sessionBlocks = selectedModuleSession?.scenes || [];
  const activeSceneBlock = useMemo(() => {
    if (!selectedModuleSession || sessionBlocks.length === 0) return null;
    return sessionBlocks.find(sc => sc.id === selectedSceneBlockId) || sessionBlocks[0] || null;
  }, [selectedModuleSession, sessionBlocks, selectedSceneBlockId]);

  const activeSessionResourceIds = useMemo(() => {
    if (!selectedModuleSession) return null;
    if (activeSceneBlock && (activeSceneBlock.resourceIds || []).length > 0) {
      return new Set(activeSceneBlock.resourceIds);
    }
    return new Set(selectedModuleSession.linkedResourceIds || []);
  }, [selectedModuleSession, activeSceneBlock]);

  const activeBlockCreatureIds = useMemo(() => {
    if (!activeSceneBlock) return null;
    return new Set(activeSceneBlock.creatureIds || []);
  }, [activeSceneBlock]);

  const handleActivateSceneBlock = useCallback((block) => {
    if (!block) return;
    setSelectedSceneBlockId(block.id);
    const blockResIds = new Set(block.resourceIds || []);
    const blockMap = allMaps.find(m => blockResIds.has(m.id));
    if (blockMap) {
      setSelectedMapId(blockMap.id);
    }
  }, [allMaps]);

  const handleProjectSceneBlock = useCallback((block, primaryMap) => {
    if (!block || !primaryMap) return;
    setSelectedSceneBlockId(block.id);
    handleTogglePlayersMap(primaryMap);
  }, [handleTogglePlayersMap]);

  const pendingBlockPlaceRef = useRef(null);
  const placeCreatureGroupRef = useRef(null);

  const handleLaunchFullSceneBlock = useCallback((block, primaryMap) => {
    if (!block) return;
    setSelectedSceneBlockId(block.id);
    if (block.mood) {
      window.dispatchEvent(new CustomEvent('dnd-activate-music-mood', { detail: { moodId: block.mood } }));
    }
    const blockIds = Array.isArray(block.creatureIds) ? block.creatureIds : [];
    const targetMapId = primaryMap?.id || activeMap?.id || null;
    if (primaryMap && primaryMap.id !== activeMap?.id) {
      if (blockIds.length > 0) {
        pendingBlockPlaceRef.current = { mapId: primaryMap.id, creatureIds: blockIds };
      }
      setSelectedMapId(primaryMap.id);
    } else if (blockIds.length > 0 && targetMapId) {
      const unplaced = blockIds.filter(cid => !placementsRef.current?.[cid]);
      if (unplaced.length > 0) {
        placeCreatureGroupRef.current?.(unplaced);
      }
    }
  }, [activeMap?.id]);

  // Execute deferred block token placement once the destination map has finished switching
  useEffect(() => {
    const pending = pendingBlockPlaceRef.current;
    if (!pending || !activeMap?.id || pending.mapId !== activeMap.id) return;
    pendingBlockPlaceRef.current = null;
    const unplaced = (pending.creatureIds || []).filter(cid => !placementsRef.current?.[cid]);
    if (unplaced.length > 0) {
      placeCreatureGroupRef.current?.(unplaced);
    }
  }, [activeMap?.id]);

  const handleSendBlockReadAloud = useCallback((block) => {
    if (!onSendLogEntry || !(block?.readAloud || '').trim()) return;
    onSendLogEntry({
      id: `readaloud_${Date.now()}`,
      kind: 'chat',
      name: `DM · ${block.title || 'Escena'}`,
      text: block.readAloud.trim(),
      ts: Date.now(),
    });
  }, [onSendLogEntry]);

  const sessionMapIdSet = useMemo(() => {
    const ids = new Set();
    if (!selectedModuleSession) return ids;
    (selectedModuleSession.linkedResourceIds || []).forEach(id => ids.add(id));
    (selectedModuleSession.scenes || selectedModuleSession.blocks || []).forEach(b => {
      (b.resourceIds || []).forEach(id => ids.add(id));
    });
    return ids;
  }, [selectedModuleSession]);

  const handleToggleMapRecurring = useCallback((mapId) => {
    if (!mapId) return;
    try {
      const raw = localStorage.getItem(MODULES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isArr = Array.isArray(parsed);
      const list = isArr ? parsed : (parsed?.modules || []);
      let changed = false;
      const nextList = list.map(mod => ({
        ...mod,
        resources: (mod?.resources || []).map(res => {
          if (res?.id !== mapId) return res;
          changed = true;
          return { ...res, pinnedToModule: !res.pinnedToModule };
        }),
      }));
      if (!changed) return;
      localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(isArr ? nextList : { ...parsed, modules: nextList }));
      window.dispatchEvent(new Event('dnd-modules-updated'));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleBlockCreature = useCallback((creatureId) => {
    if (!creatureId || !activeModuleSnap?.id || !selectedModuleSession?.id || !activeSceneBlock?.id) return;
    try {
      const raw = localStorage.getItem(MODULES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isArr = Array.isArray(parsed);
      const list = isArr ? parsed : (parsed?.modules || []);
      let changed = false;
      const nextList = list.map(mod => {
        if (mod?.id !== activeModuleSnap.id) return mod;
        return {
          ...mod,
          sessions: (mod.sessions || []).map(ses => {
            if (ses?.id !== selectedModuleSession.id) return ses;
            return {
              ...ses,
              scenes: (ses.scenes || []).map(sc => {
                if (sc?.id !== activeSceneBlock.id) return sc;
                changed = true;
                const cur = sc.creatureIds || [];
                const exists = cur.includes(creatureId);
                return {
                  ...sc,
                  creatureIds: exists ? cur.filter(id => id !== creatureId) : [...cur, creatureId],
                };
              }),
            };
          }),
        };
      });
      if (!changed) return;
      localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(isArr ? nextList : { ...parsed, modules: nextList }));
      window.dispatchEvent(new Event('dnd-modules-updated'));
    } catch {
      // ignore storage errors
    }
  }, [activeModuleSnap?.id, selectedModuleSession?.id, activeSceneBlock?.id]);

  // Update a scene block's structured Tactical Encounter Plan (clocks, etc.) live from VttScenesTab
  const handleUpdateBlockTacticalPlan = useCallback((blockId, nextPlan) => {
    if (!blockId || !activeModuleSnap?.id || !selectedModuleSession?.id) return;
    try {
      const raw = localStorage.getItem(MODULES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isArr = Array.isArray(parsed);
      const list = isArr ? parsed : (parsed?.modules || []);
      let changed = false;
      const nextList = list.map(mod => {
        if (mod?.id !== activeModuleSnap.id) return mod;
        return {
          ...mod,
          sessions: (mod.sessions || []).map(ses => {
            if (ses?.id !== selectedModuleSession.id) return ses;
            return {
              ...ses,
              scenes: (ses.scenes || []).map(sc => {
                if (sc?.id !== blockId) return sc;
                changed = true;
                return { ...sc, tacticalPlan: nextPlan };
              }),
            };
          }),
        };
      });
      if (!changed) return;
      localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(isArr ? nextList : { ...parsed, modules: nextList }));
      window.dispatchEvent(new Event('dnd-modules-updated'));
    } catch {
      // ignore storage errors
    }
  }, [activeModuleSnap?.id, selectedModuleSession?.id]);

  // Hide or reveal all placed enemy/boss tokens on the active map (for Ambush encounters)
  const handleSetAmbushEnemiesHidden = useCallback((hideFlag) => {
    const byId = new Map((creatures || []).map(c => [c.id, c]));
    updatePlacements(cur => {
      let changed = false;
      const next = { ...cur };
      Object.keys(next).forEach(cid => {
        const c = byId.get(cid);
        if (!c) return;
        if (c.type === 'enemy' || c.type === 'boss') {
          if (Boolean(next[cid]?.hidden) !== Boolean(hideFlag)) {
            next[cid] = { ...next[cid], hidden: Boolean(hideFlag) };
            changed = true;
          }
        }
      });
      return changed ? next : cur;
    });
  }, [creatures, updatePlacements]);

  // Edit scene block DM notes live from inside VttScenesTab without leaving the VTT
  const handleUpdateBlockNotes = useCallback((blockId, nextNotes) => {
    if (!blockId || !activeModuleSnap?.id || !selectedModuleSession?.id) return;
    try {
      const raw = localStorage.getItem(MODULES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isArr = Array.isArray(parsed);
      const list = isArr ? parsed : (parsed?.modules || []);
      let changed = false;
      const nextList = list.map(mod => {
        if (mod?.id !== activeModuleSnap.id) return mod;
        return {
          ...mod,
          sessions: (mod.sessions || []).map(ses => {
            if (ses?.id !== selectedModuleSession.id) return ses;
            return {
              ...ses,
              scenes: (ses.scenes || []).map(sc => {
                if (sc?.id !== blockId) return sc;
                changed = true;
                return { ...sc, notes: String(nextNotes ?? '') };
              }),
            };
          }),
        };
      });
      if (!changed) return;
      localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(isArr ? nextList : { ...parsed, modules: nextList }));
      window.dispatchEvent(new Event('dnd-modules-updated'));
    } catch {
      // ignore storage errors
    }
  }, [activeModuleSnap?.id, selectedModuleSession?.id]);

  const visibleMaps = useMemo(() => {
    if (!selectedModuleSession) return allMaps;
    return allMaps.filter(m => sessionMapIdSet.has(m.id));
  }, [allMaps, selectedModuleSession, sessionMapIdSet]);

  const groupedMaps = useMemo(() => {
    const activeModId = activeModuleSnap?.id || null;
    const sessionMaps = selectedModuleSession
      ? allMaps.filter(m => sessionMapIdSet.has(m.id))
      : [];
    const sessIds = new Set(sessionMaps.map(m => m.id));
    const activeModuleMaps = allMaps.filter(m =>
      !sessIds.has(m.id) && (!activeModId || m.moduleId === activeModId)
    );
    const activeModIds = new Set(activeModuleMaps.map(m => m.id));
    const otherModuleMaps = allMaps.filter(m => !sessIds.has(m.id) && !activeModIds.has(m.id));
    const groupCount = [sessionMaps, activeModuleMaps, otherModuleMaps].filter(g => g.length > 0).length;
    return { sessionMaps, activeModuleMaps, otherModuleMaps, hasGroups: groupCount > 1 };
  }, [allMaps, selectedModuleSession, sessionMapIdSet, activeModuleSnap?.id]);

  const vttPreviewResource = useMemo(
    () => (activeModuleSnap?.resources || []).find(r => r.id === vttPreviewResourceId) || null,
    [activeModuleSnap, vttPreviewResourceId]
  );

  useEffect(() => {
    let cancelled = false;
    if (!vttPreviewResource?.localImageId) {
      setVttPreviewLocalSrc('');
      return;
    }
    getLocalImage(vttPreviewResource.localImageId)
      .then(data => { if (!cancelled) setVttPreviewLocalSrc(data?.dataUrl || ''); })
      .catch(() => { if (!cancelled) setVttPreviewLocalSrc(''); });
    return () => { cancelled = true; };
  }, [vttPreviewResource?.id, vttPreviewResource?.localImageId]);

  const handleUpdateVttModuleResource = useCallback((modId, resId, fields) => {
    setActiveModuleSnap(prev => {
      if (!prev || prev.id !== modId) return prev;
      const nextMod = {
        ...prev,
        resources: (prev.resources || []).map(r => (r.id !== resId ? r : { ...r, ...fields, updatedAt: Date.now() })),
        updatedAt: Date.now(),
      };
      try {
        const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
        const updatedList = list.map(m => (m.id === modId ? nextMod : m));
        localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(updatedList));
        window.dispatchEvent(new CustomEvent('dnd-modules-updated'));
      } catch {
        // ignore storage errors
      }
      return nextMod;
    });
  }, []);

  const handleSaveGridFromVtt = useCallback((nextMapConfig) => {
    if (!activeMap?.id) return;
    try {
      const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
      let changed = false;
      const updatedList = list.map(mod => {
        const hasRes = (mod.resources || []).some(r => r.id === activeMap.id);
        if (!hasRes) return mod;
        changed = true;
        return {
          ...mod,
          resources: (mod.resources || []).map(r =>
            r.id === activeMap.id ? { ...r, mapConfig: nextMapConfig, updatedAt: Date.now() } : r
          ),
          updatedAt: Date.now(),
        };
      });
      if (changed) {
        localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(updatedList));
        window.dispatchEvent(new CustomEvent('dnd-modules-updated'));
      }
    } catch {
      // ignore storage errors
    }
    setActiveModuleSnap(prev => {
      if (!prev) return prev;
      const hasRes = (prev.resources || []).some(r => r.id === activeMap.id);
      if (!hasRes) return prev;
      return {
        ...prev,
        resources: (prev.resources || []).map(r =>
          r.id === activeMap.id ? { ...r, mapConfig: nextMapConfig, updatedAt: Date.now() } : r
        ),
        updatedAt: Date.now(),
      };
    });
    setMapsRefreshTick(t => t + 1);
    setGridEditorOpen(false);
    setPortalToast('Cuadrícula y encuadre actualizados');
    setTimeout(() => setPortalToast(''), 2800);
  }, [activeMap?.id]);

  const handleRenameActiveMap = useCallback(() => {
    const nextTitle = renameMapDraft.trim();
    if (!activeMap?.id || !nextTitle) {
      setRenamingMap(false);
      return;
    }
    try {
      const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
      let changed = false;
      const updatedList = list.map(mod => {
        const hasRes = (mod.resources || []).some(r => r.id === activeMap.id);
        if (!hasRes) return mod;
        changed = true;
        return {
          ...mod,
          resources: (mod.resources || []).map(r =>
            r.id === activeMap.id ? { ...r, title: nextTitle, updatedAt: Date.now() } : r
          ),
          updatedAt: Date.now(),
        };
      });
      if (changed) {
        localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(updatedList));
        window.dispatchEvent(new CustomEvent('dnd-modules-updated'));
      }
    } catch {
      // ignore storage errors
    }
    setActiveModuleSnap(prev => {
      if (!prev) return prev;
      const hasRes = (prev.resources || []).some(r => r.id === activeMap.id);
      if (!hasRes) return prev;
      return {
        ...prev,
        resources: (prev.resources || []).map(r =>
          r.id === activeMap.id ? { ...r, title: nextTitle, updatedAt: Date.now() } : r
        ),
        updatedAt: Date.now(),
      };
    });
    setMapsRefreshTick(t => t + 1);
    setRenamingMap(false);
  }, [activeMap?.id, renameMapDraft]);

  const handleImportNewMapFromTree = useCallback(async (file, parentMapId = null) => {
    if (!file) return;
    try {
      const payload = await storeOriginalImageFile(file);
      const now = Date.now();
      const imageId = `img_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const resId = `res_${now}_${Math.random().toString(36).slice(2, 7)}`;
      await saveLocalImage(imageId, payload);

      const cleanTitle = (file.name || 'Mapa nuevo').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Mapa nuevo';
      const newResource = {
        id: resId,
        type: 'map',
        title: cleanTitle,
        localImageId: imageId,
        imageUrl: '',
        mapConfig: null,
        notes: '',
        createdAt: now,
        updatedAt: now,
      };

      const list = JSON.parse(localStorage.getItem(MODULES_STORAGE_KEY) || '[]');
      const targetModId = activeModuleSnap?.id || list[0]?.id || null;
      let updatedList;
      let nextActiveMod = null;

      if (targetModId && list.some(m => m.id === targetModId)) {
        updatedList = list.map(mod => {
          if (mod.id !== targetModId) return mod;
          const nextSessions = selectedSessionId && selectedSessionId !== 'all'
            ? (mod.sessions || []).map(s =>
                s.id === selectedSessionId
                  ? { ...s, linkedResourceIds: Array.from(new Set([...(s.linkedResourceIds || []), resId])) }
                  : s
              )
            : (mod.sessions || []);
          nextActiveMod = {
            ...mod,
            resources: [...(mod.resources || []), newResource],
            sessions: nextSessions,
            updatedAt: now,
          };
          return nextActiveMod;
        });
      } else {
        const newMod = {
          id: `mod_${now}`,
          name: 'Módulo 1',
          description: '',
          players: [],
          resources: [newResource],
          sessions: [],
          createdAt: now,
          updatedAt: now,
        };
        updatedList = [newMod, ...list];
        nextActiveMod = newMod;
      }

      localStorage.setItem(MODULES_STORAGE_KEY, JSON.stringify(updatedList));
      window.dispatchEvent(new CustomEvent('dnd-modules-updated'));
      if (nextActiveMod) setActiveModuleSnap(nextActiveMod);

      if (parentMapId) {
        handleSetSceneParent(resId, parentMapId);
      }

      setMapsRefreshTick(t => t + 1);
      setPortalToast(`Mapa "${cleanTitle}" importado`);
      setTimeout(() => setPortalToast(''), 3000);
    } catch (err) {
      setPortalToast(err?.message || 'No se pudo importar la imagen del mapa');
      setTimeout(() => setPortalToast(''), 3500);
    }
  }, [activeModuleSnap?.id, selectedSessionId, handleSetSceneParent]);

  const handleSessionFilterChange = (nextId) => {
    setSelectedSessionId(nextId);
    if (nextId !== 'all') {
      const targetSess = moduleSessions.find(s => s.id === nextId);
      const firstBlock = (targetSess?.scenes || [])[0] || null;
      setSelectedSceneBlockId(firstBlock ? firstBlock.id : null);
      const blockResIds = new Set(firstBlock?.resourceIds || []);
      const firstBlockMap = allMaps.find(m => blockResIds.has(m.id));
      if (firstBlockMap) {
        setSelectedMapId(firstBlockMap.id);
        return;
      }
      const linkedIds = new Set(targetSess?.linkedResourceIds || []);
      const sessMaps = allMaps.filter(m => linkedIds.has(m.id));
      if (sessMaps.length > 0 && !sessMaps.some(m => m.id === selectedMapId)) {
        setSelectedMapId(sessMaps[0].id);
      }
    } else {
      setSelectedSceneBlockId(null);
    }
  };
  const [linkMode, setLinkMode] = useState(false);
  const [linkSelectedIds, setLinkSelectedIds] = useState([]);
  const [linkAnchorId, setLinkAnchorId] = useState(null);
  const [linkGroupName, setLinkGroupName] = useState('');
  const [initRollToast, setInitRollToast] = useState('');

  const handleRollNonPlayerInitiatives = () => {
    const placedIds = placedCreatures.map(c => c.id);
    if (combatActions?.onStartCombatFromMap) {
      combatActions.onStartCombatFromMap(placedIds);
      const nonPlayers = (placedIds.length > 0 ? placedCreatures : creatures)
        .filter(c => c.type !== 'player').length;
      setInitRollToast(
        placedIds.length > 0
          ? `⚔️ Combate iniciado con ${placedIds.length} peanas (${nonPlayers} iniciativas tiradas)`
          : `⚔️ Combate iniciado (${nonPlayers} iniciativas tiradas)`
      );
      if (placedIds.length > 0) setRightTab('onmap');
      window.setTimeout(() => setInitRollToast(''), 3000);
      return;
    }
    if (!combatActions?.onUpdate) return;
    const playerGroupIds = new Set(
      creatures.filter(c => c.type === 'player' && c.groupId).map(c => c.groupId)
    );
    const rolledGroups = new Set();
    let count = 0;

    for (const c of creatures) {
      if (c.type === 'player') continue;
      if (c.groupId && playerGroupIds.has(c.groupId)) continue;
      if (c.groupId) {
        if (rolledGroups.has(c.groupId)) continue;
        rolledGroups.add(c.groupId);
        const val = rollQuickInitiative(c.stats);
        combatActions.onUpdateGroupInitiative?.(c.groupId, val);
        count += 1;
      } else {
        combatActions.onUpdate(c.id, { initiative: rollQuickInitiative(c.stats) });
        count += 1;
      }
    }

    if (count > 0) {
      setInitRollToast(`🎲 Iniciativas tiradas (${count})`);
      window.setTimeout(() => setInitRollToast(''), 2500);
    }
  };
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [distanceUnit] = useDistanceUnit();

  // Active drag state for a token: { creatureId, startX, startY, curX, curY, size }
  const [draggingToken, setDraggingToken] = useState(null);
  const panDragRef = useRef(null);
  const viewportRef = useRef(null);
  const mapBoxRef = useRef(null);
  const imgRef = useRef(null);

  // Remember live zoom/pan per map in this session so returning to a scene restores your exact camera
  useEffect(() => {
    if (activeMap?.id) {
      sessionCameraRef.current[activeMap.id] = { zoom, pan };
    }
  }, [activeMap?.id, zoom, pan]);

  // Restore saved view config (zoom, pan, snap, lock, grid, labels) whenever map changes
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNatSize({ w: img.naturalWidth, h: img.naturalHeight });
    } else {
      setNatSize({ w: 0, h: 0 });
    }
    setRuler(null);
    setDraggingToken(null);
    setActionMenuCreatureId(null);
    const sessionCam = activeMap?.id ? sessionCameraRef.current[activeMap.id] : null;
    const savedView = activeMap?.id ? loadBoardViewsStore()[activeMap.id] : null;
    if (sessionCam) {
      setZoom(Number(sessionCam.zoom) || 1);
      setPan(sessionCam.pan && typeof sessionCam.pan.x === 'number' ? sessionCam.pan : { x: 0, y: 0 });
    } else if (savedView) {
      setZoom(Number(savedView.zoom) || 1);
      setPan(savedView.pan && typeof savedView.pan.x === 'number' ? savedView.pan : { x: 0, y: 0 });
    } else {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
    if (savedView) {
      if (typeof savedView.snapEnabled === 'boolean') setSnapEnabled(savedView.snapEnabled);
      if (typeof savedView.mapLocked === 'boolean') setMapLocked(savedView.mapLocked);
      if (typeof savedView.showGrid === 'boolean') setShowGrid(savedView.showGrid);
      if (typeof savedView.showLabels === 'boolean') setShowLabels(savedView.showLabels);
      if (typeof savedView.showWallsToPlayers === 'boolean') setShowWallsToPlayers(savedView.showWallsToPlayers);
      if (typeof savedView.showWallsDm === 'boolean') setShowWallsDm(savedView.showWallsDm);
    }
  }, [imageSrc, activeMap?.id]);

  const handleSaveBoardConfig = () => {
    if (!activeMap?.id) return;
    // Persist token positions & sizes
    saveBoardsStore(boardsStore);
    saveCellLayersStore(layersStore);
    saveWallsStore(wallsStore);
    notifyVttStoresUpdated({ source: 'vtt', mapId: activeMap.id, keys: ['boards', 'layers', 'walls'] });
    // Persist view settings for this map
    const views = loadBoardViewsStore();
    views[activeMap.id] = {
      zoom,
      pan,
      snapEnabled,
      mapLocked,
      showGrid,
      showLabels,
      showWallsToPlayers,
      showWallsDm,
      savedAt: Date.now(),
    };
    saveBoardViewsStore(views);
    if (isThisMapLive && onSyncBoardTokens) {
      onSyncBoardTokens(buildPublicTokens(placements, creatures));
    }
    if (isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(cellLayers);
    }
    if (isThisMapLive && onSyncBoardWalls) {
      onSyncBoardWalls(walls);
    }
    clearTimeout(savedFlashTimerRef.current);
    setSavedFlash(true);
    savedFlashTimerRef.current = setTimeout(() => setSavedFlash(false), 2000);
  };

  useEffect(() => {
    if (!openMenu && !openFlyout) return undefined;
    const onDown = (e) => {
      if (openMenu && menuBarRef.current && !menuBarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
      if (openFlyout && paletteRef.current && !paletteRef.current.contains(e.target)) {
        setOpenFlyout(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenFlyout(null);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu, openFlyout]);

  const selectTool = useCallback((nextTool) => {
    setTool(nextTool);
    setDraftWall(null);
    if (AREA_TOOLS.some(t => t.id === nextTool)) setLastAreaTool(nextTool);
    if (['difficult', 'cover-half', 'cover-three', 'elevation', 'eraser'].includes(nextTool)) {
      setLastTerrainTool(nextTool);
    }
    if (WALL_TOOLS.some(t => t.id === nextTool)) {
      setLastWallTool(nextTool);
      setShowWallsDm(true);
    }
    setOpenFlyout(null);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setAvailSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sidebarOpen, combatDrawerId]);

  const pushDmUndo = useCallback((entry) => {
    if (!entry) return;
    dmUndoStackRef.current = [...dmUndoStackRef.current.slice(-24), entry];
    setDmUndoCount(dmUndoStackRef.current.length);
  }, []);

  const cloneTurnEconomy = useCallback((eco) => {
    const out = {};
    Object.entries(eco || {}).forEach(([k, v]) => {
      if (v && typeof v === 'object') out[k] = { ...v };
    });
    return out;
  }, []);

  const handleDmUndo = useCallback(() => {
    const stack = dmUndoStackRef.current;
    if (!stack || stack.length === 0) return;
    const last = stack[stack.length - 1];
    dmUndoStackRef.current = stack.slice(0, -1);
    setDmUndoCount(dmUndoStackRef.current.length);
    if (last.kind === 'layers') {
      updateCellLayers(last.prevLayers || {}, { syncNow: true });
    } else if (last.kind === 'placements') {
      updatePlacements(last.prevPlacements || {}, { touchedIds: last.touchedIds || null });
      if (last.prevTurnEconomy) {
        const restored = cloneTurnEconomy(last.prevTurnEconomy);
        turnEconomyRef.current = restored;
        setTurnEconomy(restored);
        setReactionPrompt(null);
        setWeaponAttackModalState(prev => (prev?.isReaction ? null : prev));
      }
    } else if (last.kind === 'walls') {
      updateWalls(last.prevWalls || [], { syncNow: true });
    }
  }, [updateCellLayers, updatePlacements, updateWalls, cloneTurnEconomy]);

  // Clear DM undo stack when switching maps
  useEffect(() => {
    dmUndoStackRef.current = [];
    setDmUndoCount(0);
    setBrushRect(null);
    setDraftWall(null);
  }, [activeMap?.id]);

  // Hold Space to pan + Hold Alt to highlight shortcuts + Ctrl+Z DM Undo + Photoshop-style tool shortcuts (2nd press opens flyout, Shift cycles, 1-5 picks flyout item, [ ] resizes brush)
  useEffect(() => {
    if (!isVisible) return undefined;
    const isTypingTarget = (el) => {
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };
    const AREA_IDS = AREA_TOOLS.map(a => a.id);
    const TERRAIN_IDS = ['difficult', 'cover-half', 'cover-three', 'elevation', 'eraser'];
    const WALL_IDS = ['wall', 'door', 'climbable', 'wall-eraser'];
    const BRUSH_STEPS = [
      { shape: 'free', size: 1 },
      { shape: 'free', size: 2 },
      { shape: 'free', size: 3 },
      { shape: 'rect', size: 1 },
    ];

    const onKeyDown = (e) => {
      if (e.key === 'Alt') {
        setAltPressed(true);
        return;
      }
      if (e.key === 'Control' || e.key === 'Meta') {
        setCtrlPressed(true);
        return;
      }
      if (isTypingTarget(e.target)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'w' && draggingToken) {
        e.preventDefault();
        setDraggingToken(prev => {
          if (!prev) return null;
          const pt = { x: prev.curX, y: prev.curY };
          const wps = prev.waypoints || [];
          const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
          if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
          return { ...prev, moved: true, waypoints: [...wps, pt] };
        });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (dmUndoStackRef.current.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          handleDmUndo();
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (playerPreview && ['f', 't', 'b', 'p', 'g', 'c', 'o', 'm', 'arrowleft', 'arrowright'].includes(k)) {
          return;
        }

        // Number keys 1..5 select an option directly when a flyout is open
        if (openFlyout && /^[1-5]$/.test(k)) {
          const idx = parseInt(k, 10) - 1;
          if (openFlyout === 'measure' && AREA_IDS[idx]) {
            e.preventDefault();
            selectTool(AREA_IDS[idx]);
            return;
          }
          if (openFlyout === 'terrain' && TERRAIN_IDS[idx]) {
            e.preventDefault();
            selectTool(TERRAIN_IDS[idx]);
            return;
          }
          if (openFlyout === 'walls' && WALL_IDS[idx]) {
            e.preventDefault();
            selectTool(WALL_IDS[idx]);
            return;
          }
          if (openFlyout === 'fog') {
            e.preventDefault();
            if (idx === 0) selectTool('fog');
            else if (idx === 1) { handleCoverAllFog(); setOpenFlyout(null); }
            else if (idx === 2) { handleRevealAllFog(); setOpenFlyout(null); }
            return;
          }
        }

        // Brush size cycling with [ / ] (or - / +) while a brush is active
        if ((k === '[' || k === ']' || k === '-' || k === '+' || k === '=') && (DM_BRUSH_TOOLS.some(b => b.id === tool) || tool === 'eraser')) {
          e.preventDefault();
          const curIdx = brushShape === 'rect' ? 3 : Math.max(0, Math.min(2, brushSize - 1));
          const delta = (k === ']' || k === '+' || k === '=') ? 1 : -1;
          const next = BRUSH_STEPS[(curIdx + delta + BRUSH_STEPS.length) % BRUSH_STEPS.length];
          setBrushShape(next.shape);
          setBrushSize(next.size);
          return;
        }

        if (k === vttShortcuts.move) {
          e.preventDefault();
          if (e.shiftKey && vttMode !== 'structure') {
            handleTogglePlayerPreview();
          } else {
            setQuickDrawOpen(false);
            setPlacingLight(false);
            setPropsMenuOpen(false);
            selectTool('move');
          }
        } else if (k === vttShortcuts.draw) {
          e.preventDefault();
          setMultiSelectOpen(false);
          setLightingOpen(false);
          setPlacingLight(false);
          setPropsMenuOpen(false);
          setQuickDrawOpen(o => !o);
        } else if (k === vttShortcuts.light) {
          e.preventDefault();
          setQuickDrawOpen(false);
          setMultiSelectOpen(false);
          setPropsMenuOpen(false);
          setLightingOpen(o => {
            if (o) setPlacingLight(false);
            return !o;
          });
        } else if (k === vttShortcuts.objects && vttMode === 'design') {
          e.preventDefault();
          setQuickDrawOpen(false);
          setMultiSelectOpen(false);
          setLightingOpen(false);
          setPlacingLight(false);
          setPropsMenuOpen(o => !o);
        } else if (k === vttShortcuts.measure) {
          e.preventDefault();
          if (e.shiftKey) {
            const cur = AREA_IDS.indexOf(tool);
            const next = AREA_IDS[(cur + 1) % AREA_IDS.length];
            selectTool(next);
          } else if (AREA_IDS.includes(tool)) {
            setOpenFlyout(f => (f === 'measure' ? null : 'measure'));
          } else {
            selectTool(lastAreaTool);
          }
        } else if (k === vttShortcuts.fog && cfg.grid.type !== 'none') {
          e.preventDefault();
          if (tool === 'fog') {
            setOpenFlyout(f => (f === 'fog' ? null : 'fog'));
          } else {
            selectTool('fog');
          }
        } else if (k === vttShortcuts.terrain && cfg.grid.type !== 'none') {
          e.preventDefault();
          if (e.shiftKey) {
            const cur = TERRAIN_IDS.indexOf(tool);
            const next = TERRAIN_IDS[(cur + 1) % TERRAIN_IDS.length];
            selectTool(next);
          } else if (TERRAIN_IDS.includes(tool)) {
            setOpenFlyout(f => (f === 'terrain' ? null : 'terrain'));
          } else {
            selectTool(lastTerrainTool);
          }
        } else if (k === vttShortcuts.walls && vttMode === 'design') {
          e.preventDefault();
          if (e.shiftKey) {
            const cur = WALL_IDS.indexOf(tool);
            const next = WALL_IDS[(cur + 1) % WALL_IDS.length];
            selectTool(next);
          } else if (WALL_IDS.includes(tool)) {
            setOpenFlyout(f => (f === 'walls' ? null : 'walls'));
          } else {
            selectTool(lastWallTool);
          }
        } else if (k === vttShortcuts.pin && vttMode === 'design') {
          e.preventDefault();
          selectTool(tool === 'pin' ? 'move' : 'pin');
        } else if (k === vttShortcuts.grid && vttMode === 'design' && imageSrc) {
          e.preventDefault();
          setGridEditorOpen(v => !v);
        } else if (k === vttShortcuts.lock) {
          e.preventDefault();
          setMapLocked(v => !v);
        } else if (k === vttShortcuts.toggleTerrain && cfg.grid.type !== 'none') {
          e.preventDefault();
          setShowTerrainLayers(v => !v);
        } else if (k === vttShortcuts.toggleWalls) {
          e.preventDefault();
          setShowWallsDm(v => !v);
        } else if (k === 'm') {
          e.preventDefault();
          if (vttMode === 'structure') {
            handleSwitchVttMode(lastNonStructureModeRef.current || 'play');
          } else {
            handleSwitchVttMode('structure');
          }
        } else if (k === vttShortcuts.centerParty && vttMode !== 'structure') {
          e.preventDefault();
          handleCenterOnParty();
        } else if (e.key === 'ArrowRight' && onNextTurn) {
          e.preventDefault();
          onNextTurn();
        } else if (e.key === 'ArrowLeft' && onPrevTurn) {
          e.preventDefault();
          onPrevTurn();
        }
      }
    };
    const onKeyUp = (e) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (e.key === 'Alt') setAltPressed(false);
      if (e.key === 'Control' || e.key === 'Meta') setCtrlPressed(false);
    };
    const onBlur = () => {
      setSpacePressed(false);
      setAltPressed(false);
      setCtrlPressed(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isVisible, vttMode, playerPreview, tool, openFlyout, brushSize, brushShape, selectTool, handleDmUndo, draggingToken, lastAreaTool, lastTerrainTool, lastWallTool, cfg.grid.type, onNextTurn, onPrevTurn, vttShortcuts]); // eslint-disable-line react-hooks/exhaustive-deps

  // Non-passive wheel zoom centered on cursor position (clamped to map bounds when locked)
  const zoomPanRef = useRef({ zoom: 1, pan: { x: 0, y: 0 }, mapLocked: true, clampLockedPan: null });
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      // Allow scrollable overlays (e.g. Orden de Iniciativa) to scroll normally instead of zooming
      if (e.target instanceof Element && e.target.closest('[data-vtt-no-zoom]')) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);
      const { zoom: oldZoom, pan: oldPan, mapLocked: locked, clampLockedPan: clampFn } = zoomPanRef.current;
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      const nextZoom = Math.max(0.6, Math.min(4.5, +(oldZoom * factor).toFixed(3)));
      if (nextZoom === oldZoom) return;
      const ratio = nextZoom / oldZoom;
      const rawPan = {
        x: Math.round(cx - (cx - oldPan.x) * ratio),
        y: Math.round(cy - (cy - oldPan.y) * ratio),
      };
      setZoom(nextZoom);
      setPan(locked && clampFn ? clampFn(rawPan, nextZoom) : rawPan);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Listen for "Castear" from any AoE SpellCard inside the combat drawer
  const combatDrawerIdRef = useRef(null);
  combatDrawerIdRef.current = combatDrawerId;
  const isVisibleRef = useRef(isVisible);
  isVisibleRef.current = isVisible;
  const playerPreviewRef = useRef(playerPreview);
  playerPreviewRef.current = playerPreview;
  const cfgGridRef = useRef(null);
  const refHRef = useRef(562.5);
  const creaturesRef = useRef(creatures);
  creaturesRef.current = creatures;
  const activeMapIdRef = useRef(activeMap?.id || null);
  activeMapIdRef.current = activeMap?.id || null;
  useEffect(() => {
    const onCastSpellAoe = (e) => {
      const detail = e?.detail;
      if (!detail?.areaKind || !detail?.sizeFt) return;
      if (!isVisibleRef.current || !activeMapIdRef.current) return;
      detail.handled = true;
      const cid = detail.casterId || combatDrawerIdRef.current || null;
      const casterPos = cid ? placementsRef.current?.[cid] : null;
      const casterPt = casterPos ? { x: casterPos.x, y: casterPos.y } : null;
      const isSelfOrDirectional = detail.rangeFt === 0 || detail.areaKind === 'cone' || detail.areaKind === 'ray';
      const origin = isSelfOrDirectional && casterPt ? casterPt : null;
      setPendingSpellAoe({ ...detail, casterPos: casterPt, origin });
      setPendingSpellTarget(null);
      setTool(detail.areaKind);
      setRuler(null);
      setCombatDrawerId(null);
      setOpenFlyout(null);
    };
    const onCastSpellTarget = (e) => {
      const detail = e?.detail;
      if (!detail?.spellName) return;
      if (!isVisibleRef.current || !activeMapIdRef.current) return;
      detail.handled = true;
      const cid = detail.casterId || combatDrawerIdRef.current || null;
      const casterPos = cid ? placementsRef.current?.[cid] : null;
      const casterPt = casterPos ? { x: casterPos.x, y: casterPos.y } : null;
      if (detail.mode === 'self') {
        detail.onConfirmCast?.();
        const casterObj = cid ? creaturesRef.current?.find(c => c.id === cid) : null;
        if (casterObj) {
          setSpellTargetModalConfig({
            ...detail,
            targets: [{ creature: casterObj, count: 1 }],
          });
        }
        return;
      }
      setPendingSpellTarget({ ...detail, casterPos: casterPt, selections: {} });
      setPendingSpellAoe(null);
      setRuler(null);
      setTool('move');
      setCombatDrawerId(null);
      setOpenFlyout(null);
    };
    const onAttackWeaponTarget = (e) => {
      const detail = e?.detail;
      if (!detail?.attackerId || !detail?.weapon) return;
      if (!isVisibleRef.current || !activeMapIdRef.current) return;
      const attackerObj = creaturesRef.current?.find(c => c.id === detail.attackerId);
      const attackerEntry = placementsRef.current?.[detail.attackerId];
      if (!attackerObj || !attackerEntry) return;
      detail.handled = true;
      setPendingWeaponAttack({
        attackerId: detail.attackerId,
        weapon: detail.weapon,
        rangeInfo: parseWeaponRangeFt(detail.weapon),
        speedFt: parseCreatureSpeedFt(attackerObj),
        attackerPos: { x: attackerEntry.x, y: attackerEntry.y, size: attackerEntry.size || 1 },
        hoveredTargetId: null,
        proposedApproach: null,
      });
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setActionMenuCreatureId(null);
      setRuler(null);
      setTool('move');
      setCombatDrawerId(null);
      setOpenFlyout(null);
    };
    const onSpendTurnEconomy = (e) => {
      const { creatureId, kind, feet, dash, disengage, dodge, ready, spentSpellSlot } = e?.detail || {};
      if (!creatureId || !kind) return;
      setSelectedCreatureId(creatureId);
      setTurnEconomy(prev => {
        const cur = prev[creatureId] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false, disengaged: false, dodged: false, readied: false, spellSlotSpent: false, shieldAcBonus: 0 };
        if (kind === 'move') {
          return { ...prev, [creatureId]: { ...cur, moveUsedFt: (cur.moveUsedFt || 0) + (Number(feet) || 0) } };
        }
        if (kind === 'shield') {
          return { ...prev, [creatureId]: { ...cur, reaction: false, shieldAcBonus: 5 } };
        }
        if (kind === 'attack_action') {
          const actorObj = (creaturesRef.current || []).find(c => c.id === creatureId);
          const maxAtk = Number(e?.detail?.maxAttacks) || getMaxAttacksPerAction(actorObj);
          const nextEco = spendAttackActionEconomy(cur, maxAtk, Boolean(e?.detail?.isReaction));
          if (nextEco.attacksRemaining > 0) {
            pushFloatingText(creatureId, `ATAQUE EXTRA (${nextEco.attacksRemaining} rest.)`, 'status');
          }
          return { ...prev, [creatureId]: nextEco };
        }
        if (dash && (cur.action === false || cur.dashed)) {
          return prev;
        }
        if (dash) {
          pushFloatingText(creatureId, 'CORRER (×2 MOV)', 'status');
        } else if (disengage) {
          pushFloatingText(creatureId, 'DESTRABARSE', 'status');
        } else if (dodge) {
          pushFloatingText(creatureId, 'ESQUIVANDO', 'status');
        } else if (ready) {
          pushFloatingText(creatureId, 'PREPARADO', 'status');
        }
        return {
          ...prev,
          [creatureId]: {
            ...cur,
            [kind]: false,
            ...(kind === 'action' ? { attacksRemaining: 0 } : {}),
            ...(dash ? { action: false, attacksRemaining: 0, dashed: true } : {}),
            ...(disengage ? { action: false, attacksRemaining: 0, disengaged: true } : {}),
            ...(dodge ? { action: false, attacksRemaining: 0, dodged: true } : {}),
            ...(ready ? { action: false, attacksRemaining: 0, readied: true } : {}),
            ...(spentSpellSlot ? { spellSlotSpent: true } : {}),
          },
        };
      });
    };
    const onSetTokenAura = (e) => {
      const { creatureId, radiusFt, label, color } = e?.detail || {};
      const r = Math.max(5, Math.min(120, Number(radiusFt) || 0));
      if (!creatureId || !r) return;
      updatePlacements(cur => {
        const entry = cur[creatureId];
        if (!entry) return cur;
        return {
          ...cur,
          [creatureId]: {
            ...entry,
            aura: { radiusFt: r, color: color || '#f5d07a', label: label || 'Emanación' },
          },
        };
      }, { touchedIds: [creatureId] });
      pushFloatingText(creatureId, `EMANACIÓN ${r} FT`, 'status');
    };
    const onPhysicalAction = (e) => {
      const detail = e?.detail;
      if (!detail?.kind || !detail?.actorId) return;
      if (!isVisibleRef.current || !activeMapIdRef.current) return;
      const actorEntry = placementsRef.current?.[detail.actorId];
      if (!actorEntry) return;
      if (detail.kind === 'hide') {
        const actorObj = (creaturesRef.current || []).find(c => c.id === detail.actorId);
        if (!actorObj) return;
        const isCunningRogue = /picaro|rogue/i.test(String(actorObj.characterClass || '')) && (Number(actorObj.characterLevel) || 1) >= 2;
        const ecoKind = isCunningRogue ? 'bonus' : 'action';
        window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
          detail: { creatureId: actorObj.id, kind: ecoKind },
        }));
        const dexScore = Number(actorObj.stats?.dex) || 10;
        const dexMod = Math.floor((dexScore - 10) / 2);
        const pb = Number(actorObj.profBonus) || (Math.floor(((Number(actorObj.characterLevel) || 1) - 1) / 4) + 2);
        const sp = actorObj.skillProfs;
        const stealthProfVal = Array.isArray(sp)
          ? sp.some(s => /sigilo|stealth/i.test(String(s)))
          : (sp?.stealth || sp?.sigilo || false);
        const stealthBonus = stealthProfVal === 'expertise' ? pb * 2 : (stealthProfVal ? pb : 0);
        const stealthMod = dexMod + stealthBonus - getExhaustionPenalty(actorObj);
        // Compute highest Passive Perception among nearby visible hostile creatures (<= 120 ft, LoS clear)
        const curWalls = wallsRef.current || [];
        const curGrid = cfgGridRef.current;
        const scaleFtHide = curGrid?.scaleUnit === 'm'
          ? (Number(curGrid.scaleValue) || 1.5) * 3.28084
          : (Number(curGrid?.scaleValue) || 5);
        let highestPP = 10;
        (creaturesRef.current || []).forEach(other => {
          if (!other || other.id === actorObj.id) return;
          const oPos = placementsRef.current?.[other.id];
          if (!oPos || oPos.hidden) return;
          if (!areCreaturesHostile(actorObj, other) || isCreatureIncapacitated(other)) return;
          if (curGrid) {
            const dFt = measureMapDistance(actorEntry, oPos, curGrid, 1000, refHRef.current || 562.5).cells * scaleFtHide;
            if (dFt > 120.5) return;
          }
          if (curWalls.length > 0 && checkPathAgainstWalls([actorEntry, oPos], curWalls).blocked) return;
          const wisMod = Math.floor(((Number(other.stats?.wis) || 10) - 10) / 2);
          const oPb = Number(other.profBonus) || (Math.floor(((Number(other.characterLevel) || 1) - 1) / 4) + 2);
          const osp = other.skillProfs;
          const percProf = Array.isArray(osp)
            ? osp.some(s => /percep/i.test(String(s)))
            : (osp?.perception || osp?.percepcion || false);
          const pp = 10 + wisMod + (percProf === 'expertise' ? oPb * 2 : (percProf ? oPb : 0));
          if (pp > highestPP) highestPP = pp;
        });
        const modStr = stealthMod >= 0 ? `+${stealthMod}` : `${stealthMod}`;
        const hidePv = Boolean(playerPreviewRef.current);
        const hideDc = 15; // D&D 2024 PHB Hide rule: DC 15 Stealth check grants Invisible
        rollDice(`1d20${modStr}`, `Sigilo (CD 15 · 2024) · ${actorObj.name}`, (tot) => {
          const total = Number(tot) || 10;
          const success = total >= hideDc;
          if (success) {
            playVttSfx('stealth');
            const curConds = Array.isArray(actorObj.conditions) ? actorObj.conditions : [];
            if (!curConds.includes('Invisible')) {
              combatActions?.onToggleCondition?.(actorObj.id, 'Invisible');
            }
            pushFloatingText(actorObj.id, `OCULTO (CD ${total})`, 'reaction');
            const ppNote = !hidePv && highestPP > total ? ` · aviso DM: PP enemiga ${highestPP}` : '';
            onSendLogEntry?.({
              id: `hide_${Date.now()}`,
              kind: 'chat',
              name: actorObj.name,
              text: `🥷 **Sigilo (${total} vs CD 15 · 2024)**: ${actorObj.name} se oculta (**Invisible**, CD para detectar: **${total}**${ppNote}).`,
              ts: Date.now(),
            });
          } else {
            pushFloatingText(actorObj.id, `DESCUBIERTO (${total})`, 'miss');
            onSendLogEntry?.({
              id: `hide_${Date.now()}`,
              kind: 'chat',
              name: actorObj.name,
              text: `👁️ **Sigilo (${total} vs CD 15 · 2024)**: ${actorObj.name} no logra ocultarse.`,
              ts: Date.now(),
            });
          }
        }, null, { force: true, skipLog: true });
        return;
      }
      setPendingPhysicalAction({
        ...detail,
        actorPos: { x: actorEntry.x, y: actorEntry.y },
        rangeFt: Number(detail.rangeFt) || (detail.kind === 'shove' || detail.kind === 'help' ? 5 : detail.kind === 'jump' ? 15 : 20),
      });
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setPendingWeaponAttack(null);
      setActionMenuCreatureId(null);
      setCombatDrawerId(null);
      setTool('move');
    };
    const onClearSpellAoe = () => {
      setRuler(null);
      setPendingSpellAoe(null);
      setPendingSpellTarget(null);
      setPendingWeaponAttack(null);
      setPendingPhysicalAction(null);
    };
    window.addEventListener('dnd-cast-spell-aoe', onCastSpellAoe);
    window.addEventListener('dnd-cast-spell-target', onCastSpellTarget);
    window.addEventListener('dnd-attack-weapon-target', onAttackWeaponTarget);
    window.addEventListener('dnd-spend-turn-economy', onSpendTurnEconomy);
    window.addEventListener('dnd-set-token-aura', onSetTokenAura);
    window.addEventListener('dnd-physical-action', onPhysicalAction);
    window.addEventListener('dnd-clear-spell-aoe', onClearSpellAoe);
    return () => {
      window.removeEventListener('dnd-cast-spell-aoe', onCastSpellAoe);
      window.removeEventListener('dnd-cast-spell-target', onCastSpellTarget);
      window.removeEventListener('dnd-attack-weapon-target', onAttackWeaponTarget);
      window.removeEventListener('dnd-spend-turn-economy', onSpendTurnEconomy);
      window.removeEventListener('dnd-set-token-aura', onSetTokenAura);
      window.removeEventListener('dnd-physical-action', onPhysicalAction);
      window.removeEventListener('dnd-clear-spell-aoe', onClearSpellAoe);
    };
  }, []);

  // Keyboard Escape: close context menu -> close open menu/flyout -> exit active tool -> clear multi-selection -> close combat drawer -> return to combat
  useEffect(() => {
    if (!isVisible) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (
          weaponAttackModalState
          || spellTargetModalConfig
          || reactionPrompt
          || shoveModalState
          || diplomacyOpen
          || gridEditorOpen
          || previewInspectedPin
          || document.querySelector('[role="dialog"]')
        ) {
          return;
        }
        if (pendingPhysicalAction) {
          setPendingPhysicalAction(null);
        } else if (pendingWeaponAttack) {
          setPendingWeaponAttack(null);
        } else if (pendingSpellTarget) {
          setPendingSpellTarget(null);
        } else if (pendingSpellAoe) {
          setPendingSpellAoe(null);
          setRuler(null);
          setTool('move');
        } else if (placingCreatureId) {
          setPlacingCreatureId(null);
        } else if (contextMenu) {
          setContextMenu(null);
        } else if (draftWall) {
          setDraftWall(null);
        } else if (openFlyout) {
          setOpenFlyout(null);
        } else if (openMenu) {
          setOpenMenu(null);
        } else if (tool !== 'move') {
          setTool('move');
        } else if (linkSelectedIds.length > 0 || linkMode) {
          setLinkMode(false);
          setLinkSelectedIds([]);
          setLinkGroupName('');
        } else if (combatDrawerId) {
          setCombatDrawerId(null);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, onClose, weaponAttackModalState, spellTargetModalConfig, reactionPrompt, shoveModalState, diplomacyOpen, gridEditorOpen, previewInspectedPin, pendingPhysicalAction, pendingWeaponAttack, pendingSpellTarget, pendingSpellAoe, placingCreatureId, contextMenu, draftWall, openFlyout, openMenu, tool, combatDrawerId, linkSelectedIds.length, linkMode]);

  const metrics = useMemo(
    () => computeCroppedStageMetrics(natSize.w, natSize.h, cfg),
    [natSize.w, natSize.h, cfg]
  );

  const refW = 1000;
  const refH = useMemo(() => {
    const h = refW / (metrics.aspect || 1);
    return Number.isFinite(h) && h > 10 ? h : 562.5;
  }, [metrics.aspect]);
  cfgGridRef.current = cfg.grid;
  refHRef.current = refH;

  const fittedBox = useMemo(() => {
    const maxW = Math.max(240, (availSize.w || 900) - 24);
    const maxH = Math.max(200, (availSize.h || 600) - 24);
    return fitRectToBounds(maxW, maxH, metrics.aspect);
  }, [availSize.w, availSize.h, metrics.aspect]);

  // Clamp pan within the map's edges when mapLocked is active so zoom in/out never drifts off-center
  const clampLockedPan = useCallback((rawPan, targetZoom) => {
    const vp = viewportRef.current;
    const vpW = vp?.clientWidth || availSize.w || 0;
    const vpH = vp?.clientHeight || availSize.h || 0;
    const fw = fittedBox.width || 0;
    const fh = fittedBox.height || 0;
    if (!vpW || !vpH || !fw || !fh || targetZoom <= 1) {
      return { x: 0, y: 0 };
    }
    const maxPanX = Math.max(0, Math.round((fw * targetZoom - vpW) / 2));
    const maxPanY = Math.max(0, Math.round((fh * targetZoom - vpH) / 2));
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, Math.round(rawPan.x))),
      y: Math.max(-maxPanY, Math.min(maxPanY, Math.round(rawPan.y))),
    };
  }, [availSize.w, availSize.h, fittedBox.width, fittedBox.height]);

  zoomPanRef.current = { zoom, pan, mapLocked, clampLockedPan };

  const effectiveGrid = showGrid && cfg.grid.type !== 'none' ? cfg.grid : null;
  const gridGeom = useMemo(
    () => (effectiveGrid ? buildGridGeometry(effectiveGrid, refW, refH) : null),
    [effectiveGrid, refW, refH]
  );

  const activeCreature = turnIndex >= 0 ? (creatures[turnIndex] || null) : null;
  const activeCreatureId = activeCreature?.id || null;
  const activeGroupId = activeCreature?.groupId || null;

  // In Vista PJ, default to the active turn PJ whenever entering Vista PJ or advancing to a PJ's turn
  useEffect(() => {
    if (!playerPreview || turnIndex < 0) return;
    if (activeCreature && activeCreature.type === 'player') {
      setPreviewPlayerId(activeCreature.id);
    }
  }, [playerPreview, turnIndex, activeCreature?.id, activeCreature?.type]);

  const handleGrantMoveFeet = useCallback((cid, deltaOrClear) => {
    if (!cid) return;
    const isClear = deltaOrClear === 'clear' || deltaOrClear === null;
    const delta = isClear ? 0 : Math.round(Number(deltaOrClear) || 0);
    if (!isClear && delta <= 0) return;

    const prevMap = turnEconomyRef.current || {};
    const cur = prevMap[cid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false, disengaged: false, shieldAcBonus: 0 };
    const nextBonus = isClear ? 0 : Math.max(0, (Number(cur.bonusMoveFt) || 0) + delta);
    const nextMap = {
      ...prevMap,
      [cid]: { ...cur, bonusMoveFt: nextBonus },
    };
    turnEconomyRef.current = nextMap;
    setTurnEconomy(nextMap);

    if (isThisMapLive && onSetBoardSettings) {
      const byId = {};
      Object.entries(nextMap).forEach(([k, v]) => {
        const b = Math.max(0, Math.round(Number(v?.bonusMoveFt) || 0));
        if (b > 0) byId[k] = b;
      });
      onSetBoardSettings({
        turnBonusMoveFt: Object.keys(byId).length > 0 ? { round, turnIndex, byId } : null,
      });
    }

    const targetObj = (creaturesRef.current || []).find(c => c.id === cid);
    const targetName = targetObj?.name || 'Personaje';
    if (!isClear && delta > 0) {
      pushFloatingText(cid, `+${delta} ft (DM)`, 'heal');
      onSendLogEntry?.({
        id: `dmmove_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: 'DM',
        text: `🥾 **DM** otorga **+${delta} ft** de movimiento extra a **${targetName}** en este turno.`,
        ts: Date.now(),
      });
    }
  }, [isThisMapLive, onSetBoardSettings, round, turnIndex, pushFloatingText, onSendLogEntry]);

  const syncHelpBuffsToBoard = useCallback((nextMap) => {
    if (isThisMapLive && onSetBoardSettings) {
      onSetBoardSettings({
        helpBuffs: Object.keys(nextMap).length > 0 ? nextMap : null,
      });
    }
  }, [isThisMapLive, onSetBoardSettings]);

  const grantHelpBuff = useCallback((beneficiaryId, helperObj) => {
    if (!beneficiaryId) return;
    const nextMap = {
      ...(helpBuffsRef.current || {}),
      [beneficiaryId]: {
        helperId: helperObj?.id || '',
        helperName: helperObj?.name || 'Aliado',
        ts: Date.now(),
      },
    };
    helpBuffsRef.current = nextMap;
    setHelpBuffs(nextMap);
    syncHelpBuffsToBoard(nextMap);
  }, [syncHelpBuffsToBoard]);

  const consumeHelpBuff = useCallback((beneficiaryId) => {
    if (!beneficiaryId) return;
    const prevMap = helpBuffsRef.current || {};
    if (!prevMap[beneficiaryId]) return;
    const nextMap = { ...prevMap };
    delete nextMap[beneficiaryId];
    helpBuffsRef.current = nextMap;
    setHelpBuffs(nextMap);
    syncHelpBuffsToBoard(nextMap);
  }, [syncHelpBuffsToBoard]);

  // Auto-reset BG3 Turn Economy whenever turnIndex / activeCreatureId changes
  useEffect(() => {
    const hadAnyBonus = Object.values(turnEconomyRef.current || {}).some(v => (Number(v?.bonusMoveFt) || 0) > 0);
    if (hadAnyBonus && isThisMapLive && onSetBoardSettings) {
      onSetBoardSettings({ turnBonusMoveFt: null });
    }
    if (turnIndex < 0) {
      setTurnEconomy({});
      setMasteryEffects({ vex: {}, sap: {}, slowFt: {} });
      masteryEffectsRef.current = { vex: {}, sap: {}, slowFt: {} };
      setNewRoundPrompt(null);
      pendingInitResetTurnRef.current = false;
      prevRoundStateRef.current = { round, active: false };
      if (Object.keys(helpBuffsRef.current || {}).length > 0) {
        helpBuffsRef.current = {};
        setHelpBuffs({});
        syncHelpBuffsToBoard({});
      }
      return;
    }
    if (prevRoundStateRef.current.active && round > prevRoundStateRef.current.round && !playerPreview) {
      setNewRoundPrompt({ round });
    }
    prevRoundStateRef.current = { round, active: true };
    // Expire unused Help buffs granted by the creature whose turn is starting (D&D 5e/5.5 rule)
    if (activeCreatureId) {
      const prevHelp = helpBuffsRef.current || {};
      const expiredKeys = Object.entries(prevHelp)
        .filter(([, b]) => b?.helperId && b.helperId === activeCreatureId)
        .map(([k]) => k);
      if (expiredKeys.length > 0) {
        const nextHelp = { ...prevHelp };
        expiredKeys.forEach(k => delete nextHelp[k]);
        helpBuffsRef.current = nextHelp;
        setHelpBuffs(nextHelp);
        syncHelpBuffsToBoard(nextHelp);
      }
    }
    // Snap selection to the newly active turn creature so the Turn Economy bar follows the active turn by default
    if (activeCreatureId) {
      setSelectedCreatureId(activeCreatureId);
    }
    const idsToReset = new Set();
    if (activeCreatureId) idsToReset.add(activeCreatureId);
    if (activeGroupId) {
      (creaturesRef.current || []).forEach(c => {
        if (c.groupId === activeGroupId) idsToReset.add(c.id);
      });
    }
    if (idsToReset.size === 0) return;
    setTurnEconomy(prev => {
      const next = { ...prev };
      idsToReset.forEach(id => {
        next[id] = { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false, disengaged: false, dodged: false, readied: false, spellSlotSpent: false, shieldAcBonus: 0 };
      });
      return next;
    });
    // Clear Sap and Slow mastery effects targeting the creature whose turn starts
    setMasteryEffects(prev => {
      const nextSap = { ...(prev.sap || {}) };
      const nextSlow = { ...(prev.slowFt || {}) };
      let changed = false;
      idsToReset.forEach(id => {
        if (nextSap[id]) { delete nextSap[id]; changed = true; }
        if (nextSlow[id]) { delete nextSlow[id]; changed = true; }
      });
      if (!changed) return prev;
      const updated = { ...prev, sap: nextSap, slowFt: nextSlow };
      masteryEffectsRef.current = updated;
      return updated;
    });

    // BG3 Start-of-turn automation: Death Save prompt for 0 HP PJ, Hazard Zone warning, Concentration reminder
    if (activeCreatureId) {
      const curC = (creaturesRef.current || []).find(c => c.id === activeCreatureId);
      if (curC) {
        const pos = placementsRef.current?.[curC.id];
        const isEnemyTurn = curC.type !== 'player';
        const isHiddenInPreview = playerPreview && isEnemyTurn && (() => {
          if (!pos || pos.hidden) return true;
          const liveVis = previewLiveVisibleCellsRef.current;
          if (liveVis && cfg.grid.type !== 'none') {
            const occ = getOccupiedCellKeys(pos.x, pos.y, pos.size || 1, cfg.grid, refW, refH);
            if (occ.length > 0 && !occ.some(k => liveVis.has(k))) return true;
          }
          return false;
        })();
        // Cinematic non-blocking Turn Banner (1.45s) + subtle tabletop turn drum SFX
        playVttSfx('turn');
        if (turnBannerTimerRef.current) clearTimeout(turnBannerTimerRef.current);
        const bId = `tb_${Date.now()}`;
        setTurnBanner({
          id: bId,
          name: isHiddenInPreview ? 'Enemigo' : curC.name,
          round,
          type: curC.type,
        });
        turnBannerTimerRef.current = setTimeout(() => {
          setTurnBanner(prev => (prev?.id === bId ? null : prev));
        }, 1500);
        const isDying = curC.type === 'player'
          && Number(curC.currentHp ?? 1) <= 0
          && (curC.deathSaves?.successes || 0) < 3
          && (curC.deathSaves?.failures || 0) < 3;
        const insideHazards = [];
        if (pos && Array.isArray(checkZones) && (!playerPreview || curC.type === 'player')) {
          checkZones.forEach(z => {
            if (!z) return;
            const inCircle = z.shape === 'circle' && Math.hypot(pos.x - z.cx, pos.y - z.cy) <= (z.r || 0.04);
            const inRect = z.shape !== 'circle' && pos.x >= z.x && pos.x <= z.x + z.w && pos.y >= z.y && pos.y <= z.y + z.h;
            if (inCircle || inRect) insideHazards.push(z.label || z.title || 'Zona de peligro');
          });
        }
        const conds = Array.isArray(curC.conditions) ? curC.conditions : [];
        const hasConc = curC.concentrationSpell || curC.concentration || conds.some(cd => /concentraci/i.test(cd));
        const showNotice = (!playerPreview || curC.type === 'player') && (isDying || insideHazards.length > 0 || hasConc);
        if (showNotice) {
          setTurnStartNotice({
            creatureId: curC.id,
            name: curC.name,
            isDying,
            hazards: insideHazards,
            concentration: typeof curC.concentrationSpell === 'string' && curC.concentrationSpell
              ? curC.concentrationSpell
              : (typeof curC.concentration === 'string' && curC.concentration ? curC.concentration : hasConc),
          });
        } else {
          setTurnStartNotice(null);
        }
      } else {
        setTurnStartNotice(null);
      }
    } else {
      setTurnStartNotice(null);
    }
  }, [turnIndex, round, activeCreatureId, activeGroupId]);

  // Clear concentration prompt immediately if the creature loses Concentración (e.g. via Aturdido/Paralizado)
  useEffect(() => {
    if (!turnStartNotice?.concentration) return;
    const cObj = creatureMap.get(turnStartNotice.creatureId);
    const stillConc = Boolean(cObj && (cObj.conditions || []).some(cd => /concentraci/i.test(String(cd))));
    if (!stillConc) {
      setTurnStartNotice(prev => {
        if (!prev || prev.creatureId !== turnStartNotice.creatureId) return prev;
        if (prev.isDying || (prev.hazards && prev.hazards.length > 0)) {
          return { ...prev, concentration: '' };
        }
        return null;
      });
    }
  }, [creatures, creatureMap, turnStartNotice]);

  // Hold Shift to preview BG3/DOS2 red hostile enemy sight zones on the map
  useEffect(() => {
    if (!isVisible) return undefined;
    const onDown = (e) => {
      if (e.key === 'Shift') {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
        setShiftHeld(true);
      }
    };
    const onUp = (e) => {
      if (e.key === 'Shift') setShiftHeld(false);
    };
    const onBlur = () => setShiftHeld(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isVisible]);

  const mapProps = useMemo(
    () => (activeMap?.id ? (vttPropsStore[activeMap.id] || []) : []),
    [vttPropsStore, activeMap?.id]
  );

  const updateMapProps = useCallback((updater) => {
    const mid = activeMapIdRef.current;
    if (!mid) return;
    setVttPropsStore(prev => {
      const curList = prev[mid] || [];
      const nextList = typeof updater === 'function' ? updater(curList) : updater;
      const nextStore = { ...prev, [mid]: nextList };
      saveVttPropsStore(nextStore);
      notifyVttStoresUpdated({ source: 'vtt', mapId: mid, keys: ['props'] });
      if (isThisMapLive && onSyncBoardProps) {
        onSyncBoardProps(buildPublicProps(nextList));
      }
      return nextStore;
    });
  }, [isThisMapLive, onSyncBoardProps]);

  const getHighGroundBonus = useCallback((fromPos, toPos, isRanged) => {
    if (!isRanged || !fromPos || !toPos || cfg.grid.type === 'none') return 0;
    const sFrom = snapPointToGrid(fromPos.x, fromPos.y, cfg.grid, refW, refH, 1);
    const sTo = snapPointToGrid(toPos.x, toPos.y, cfg.grid, refW, refH, 1);
    const fromElev = cellLayers[cellKey(sFrom.col, sFrom.row)]?.elevation ? 1 : 0;
    const toElev = cellLayers[cellKey(sTo.col, sTo.row)]?.elevation ? 1 : 0;
    if (fromElev > toElev) return 2;
    if (fromElev < toElev) return -2;
    return 0;
  }, [cfg.grid, refW, refH, cellLayers]);

  const detonateVttProp = useCallback((prop) => {
    if (!prop) return;
    const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
    const scaleFt = cfg.grid?.scaleUnit === 'm'
      ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
      : (Number(cfg.grid?.scaleValue) || 5);
    const effectiveRadFt = Number(prop.radiusFt) || meta.radiusFt || 15;
    const effectiveDice = prop.diceExpr || meta.diceExpr || '';
    const effectiveDc = Number(prop.dc) || meta.dc || 13;
    const effectiveDmgType = prop.damageType || meta.damageType || 'Fuego';
    const effectiveTitle = prop.title || meta.name;

    // Collect this prop + any chained powder/oil barrels inside its blast radius!
    const explodedIds = new Set(meta.keepAfterDetonate ? [] : [prop.id]);
    const queue = [prop];
    while (queue.length > 0) {
      const cur = queue.shift();
      const curMeta = VTT_PROP_MAP.get(cur.kind) || meta;
      const curRad = Number(cur.radiusFt) || curMeta.radiusFt || 15;
      for (const other of mapProps) {
        if (other.id === cur.id || explodedIds.has(other.id)) continue;
        if (other.kind !== 'powder_barrel' && other.kind !== 'oil_barrel') continue;
        const dFt = measureMapDistance(cur, other, cfg.grid, refW, refH).cells * scaleFt;
        if (dFt <= curRad + 1) {
          explodedIds.add(other.id);
          queue.push(other);
        }
      }
    }

    // Visual explosion + sound
    emitVttVfx({ kind: 'aoe_burst', centerPos: { x: prop.x, y: prop.y }, damageType: effectiveDmgType });
    if (explodedIds.size > 0) {
      updateMapProps(cur => cur.filter(p => !explodedIds.has(p.id)));
      setActivePropId(null);
    }

    // Optional difficult terrain puddle (oil / water / collapsed rubble)
    if (meta.leavesDifficult && cfg.grid.type !== 'none') {
      const centerSnap = snapPointToGrid(prop.x, prop.y, cfg.grid, refW, refH, 1);
      const puddleKeys = computeVisibleCellKeys(prop, Math.max(1, Math.round(effectiveRadFt / scaleFt)), cfg.grid, refW, refH, walls);
      puddleKeys.add(cellKey(centerSnap.col, centerSnap.row));
      updateCellLayers(cur => {
        const next = { ...cur };
        puddleKeys.forEach(k => { next[k] = { ...(next[k] || {}), difficult: true }; });
        return next;
      }, { syncNow: true });
    }

    // Find all placed creatures within blast radius (not blocked by solid wall)
    const hitCreatures = (creaturesRef.current || []).filter(c => {
      const pos = placementsRef.current?.[c.id];
      if (!pos) return false;
      const dFt = measureMapDistance(prop, pos, cfg.grid, refW, refH).cells * scaleFt;
      if (dFt > effectiveRadFt + 0.8) return false;
      if (walls.length > 0 && checkPathAgainstWalls([prop, pos], walls).blocked) return false;
      return true;
    });

    const chainCount = explodedIds.size;
    onSendLogEntry?.({
      id: `prop_${Date.now()}`,
      kind: 'chat',
      name: 'DM',
      text: `${meta.emoji} **${effectiveTitle}** se activa${chainCount > 1 ? ` (reacción en cadena ×${chainCount})` : ''}${hitCreatures.length > 0 ? `: alcanza a ${hitCreatures.map(c => c.name).join(', ')}` : ''}.`,
      ts: Date.now(),
    });

    if (effectiveDice && hitCreatures.length > 0 && onOpenAoeModal) {
      onOpenAoeModal(hitCreatures, {
        title: `${effectiveTitle}${chainCount > 1 ? ` (×${chainCount})` : ''}`,
        ability: meta.saveAbility || 'dex',
        dc: effectiveDc,
        diceExpr: effectiveDice,
        damageType: effectiveDmgType,
      });
    }
  }, [cfg.grid, refW, refH, mapProps, walls, updateMapProps, updateCellLayers, onSendLogEntry, onOpenAoeModal]);

  const clientToNorm = useCallback((clientX, clientY) => {
    const el = mapBoxRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0.005, Math.min(0.995, (clientX - rect.left) / rect.width)),
      y: Math.max(0.005, Math.min(0.995, (clientY - rect.top) / rect.height)),
    };
  }, []);

  // Drag-to-reposition pins in Design mode
  useEffect(() => {
    if (!draggingPin) return;
    const onMove = (ev) => {
      const p = clientToNorm(ev.clientX, ev.clientY);
      if (!p) return;
      const dist = Math.hypot(ev.clientX - draggingPin.startClientX, ev.clientY - draggingPin.startClientY);
      setDraggingPin(prev => (prev ? { ...prev, curX: p.x, curY: p.y, moved: prev.moved || dist > 5 } : null));
    };
    const onUp = () => {
      setDraggingPin(prev => {
        if (!prev) return null;
        if (prev.moved) {
          updateMapPins(list => list.map(item => (
            item.id === prev.id ? { ...item, x: prev.curX, y: prev.curY } : item
          )));
        } else {
          const found = mapPins.find(item => item.id === prev.id);
          if (found) {
            if (prev.mode === 'design') setEditingPin(found);
            else setActivePlayPin(found);
          }
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingPin, clientToNorm, updateMapPins, mapPins]);

  // Drag-to-reposition VTT objects/notes in Design mode
  const isDraggingProp = Boolean(draggingProp);
  useEffect(() => {
    if (!isDraggingProp) return;
    const onMove = (ev) => {
      const cur = draggingPropRef.current;
      if (!cur) return;
      const p = clientToNorm(ev.clientX, ev.clientY);
      if (!p) return;
      const dist = Math.hypot(ev.clientX - cur.startClientX, ev.clientY - cur.startClientY);
      const next = { ...cur, curX: p.x, curY: p.y, moved: cur.moved || dist > 8 };
      draggingPropRef.current = next;
      setDraggingProp(next);
    };
    const onUp = () => {
      const cur = draggingPropRef.current;
      draggingPropRef.current = null;
      setDraggingProp(null);
      if (!cur) return;
      if (cur.moved) {
        updateMapProps(list => list.map(item => (
          item.id === cur.id ? { ...item, x: cur.curX, y: cur.curY } : item
        )));
      } else {
        setActivePropId(prevId => (prevId === cur.id ? null : cur.id));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDraggingProp, clientToNorm, updateMapProps]);

  // Cancel Check Zone drawing with Escape
  useEffect(() => {
    if (!drawingCheckZone) return;
    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        setDrawingCheckZone(null);
        setCheckZoneDrag(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawingCheckZone]);

  // Drag-to-draw Skill Check Zone (circle, rect, freehand) on the VTT map
  useEffect(() => {
    if (!checkZoneDrag || !drawingCheckZone) return;
    const onMove = (ev) => {
      const p = clientToNorm(ev.clientX, ev.clientY);
      if (!p) return;
      setCheckZoneDrag(prev => {
        if (!prev) return null;
        if (drawingCheckZone.shape === 'freehand') {
          const pts = prev.points || [];
          const last = pts[pts.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 0.006) {
            return { ...prev, curX: p.x, curY: p.y, points: [...pts, p] };
          }
          return { ...prev, curX: p.x, curY: p.y };
        }
        return { ...prev, curX: p.x, curY: p.y };
      });
    };
    const onUp = () => {
      setCheckZoneDrag(prev => {
        if (!prev) return null;
        const { check, shape, existingZoneId } = drawingCheckZone;
        let geom = null;
        if (shape === 'circle') {
          const r = Math.hypot(prev.curX - prev.startX, prev.curY - prev.startY);
          if (r >= 0.012) {
            geom = { shape: 'circle', cx: prev.startX, cy: prev.startY, r };
          }
        } else if (shape === 'rect') {
          const x = Math.min(prev.startX, prev.curX);
          const y = Math.min(prev.startY, prev.curY);
          const w = Math.abs(prev.curX - prev.startX);
          const h = Math.abs(prev.curY - prev.startY);
          if (w >= 0.015 && h >= 0.015) {
            geom = { shape: 'rect', x, y, w, h };
          }
        } else if (shape === 'freehand') {
          const pts = prev.points || [];
          if (pts.length >= 3) {
            geom = { shape: 'freehand', points: pts };
          }
        }

        if (geom) {
          if (drawingCheckZone.zoneType === 'hazard' && drawingCheckZone.hazard) {
            const hz = drawingCheckZone.hazard;
            const newZone = {
              id: existingZoneId || `hz_${hz.id}_${Date.now()}`,
              zoneType: 'hazard',
              hazardId: hz.id,
              hazardResourceId: hz.id,
              resourceId: hz.id,
              title: hz.title || 'Peligro / Trampa',
              label: hz.title || 'Peligro / Trampa',
              detectDc: hz.detectDc || '',
              disarmDc: hz.disarmDc || '',
              dc: hz.detectDc || hz.disarmDc || '',
              damageOrEffect: hz.damageOrEffect || '',
              note: hz.content || '',
              notes: hz.content || '',
              dmNotes: hz.dmNotes || '',
              triggered: false,
              ...geom,
            };
            updateCheckZones(list => [
              ...list.filter(z => z.id !== existingZoneId && getZoneHazardId(z) !== hz.id),
              newZone,
            ]);
            setDrawingCheckZone(null);
            setPortalToast(`Zona de peligro colocada: ${newZone.title}`);
            setTimeout(() => setPortalToast(''), 2800);
          } else {
            const newZone = {
              id: existingZoneId || `cz_${check.id}_${Date.now()}`,
              zoneType: 'check',
              checkId: check.id,
              skill: check.skill || 'Percepción',
              dc: check.dc || '14',
              note: check.note || '',
              triggered: false,
              ...geom,
            };
            updateCheckZones(list => [
              ...list.filter(z => z.id !== existingZoneId && z.checkId !== check.id),
              newZone,
            ]);
            setDrawingCheckZone(null);
            setPortalToast(`Zona de prueba colocada: ${newZone.skill} CD ${newZone.dc}`);
            setTimeout(() => setPortalToast(''), 2800);
          }
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [checkZoneDrag, drawingCheckZone, clientToNorm, updateCheckZones]);

  // Hold left-click & drag to reposition any existing Skill Check Zone (short click opens its menu)
  useEffect(() => {
    if (!draggingCheckZone) return;
    const onMove = (ev) => {
      const p = clientToNorm(ev.clientX, ev.clientY);
      if (!p) return;
      const dist = Math.hypot(ev.clientX - draggingCheckZone.startClientX, ev.clientY - draggingCheckZone.startClientY);
      setDraggingCheckZone(prev => {
        if (!prev) return null;
        return {
          ...prev,
          dx: p.x - prev.startNormX,
          dy: p.y - prev.startNormY,
          moved: prev.moved || dist > 5,
        };
      });
    };
    const onUp = () => {
      setDraggingCheckZone(prev => {
        if (!prev) return null;
        if (prev.moved) {
          updateCheckZones(list => list.map(z => {
            if (z.id !== prev.id) return z;
            if (z.shape === 'circle') {
              return {
                ...z,
                cx: Math.max(0.02, Math.min(0.98, (z.cx || 0.5) + prev.dx)),
                cy: Math.max(0.02, Math.min(0.98, (z.cy || 0.5) + prev.dy)),
              };
            }
            if (z.shape === 'rect') {
              return {
                ...z,
                x: Math.max(0, Math.min(1 - (z.w || 0.05), (z.x || 0) + prev.dx)),
                y: Math.max(0, Math.min(1 - (z.h || 0.05), (z.y || 0) + prev.dy)),
              };
            }
            if (z.shape === 'freehand' && Array.isArray(z.points)) {
              return {
                ...z,
                points: z.points.map(pt => ({
                  x: Math.max(0.005, Math.min(0.995, pt.x + prev.dx)),
                  y: Math.max(0.005, Math.min(0.995, pt.y + prev.dy)),
                })),
              };
            }
            return z;
          }));
        } else {
          const found = checkZones.find(z => z.id === prev.id);
          if (found) setActiveCheckZone(found);
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingCheckZone, clientToNorm, updateCheckZones, checkZones]);

  // Place a single creature on the board (snapped near center or slight offset) & ensure it is active in Combat
  const placeCreature = useCallback((creatureId, preferredNorm = null) => {
    const existingCount = Object.keys(placementsRef.current || {}).length;
    const baseX = preferredNorm ? preferredNorm.x : Math.min(0.85, Math.max(0.15, 0.42 + (existingCount % 5) * 0.045));
    const baseY = preferredNorm ? preferredNorm.y : Math.min(0.85, Math.max(0.15, 0.42 + Math.floor(existingCount / 5) * 0.06));
    const target = creatures.find(c => c.id === creatureId);
    const size = Math.max(1, Math.min(4, Number(target?.tokenSize) || 1));
    const pos = snapEnabled && cfg.grid.type !== 'none'
      ? snapPointToGrid(baseX, baseY, cfg.grid, refW, refH, size)
      : { x: baseX, y: baseY };
    updatePlacements(cur => ({
      ...cur,
      [creatureId]: { x: pos.x, y: pos.y, size, hidden: false },
    }), { touchedIds: [creatureId] });
    if (target && target.inCombat === false && combatActions?.onUpdate) {
      combatActions.onUpdate(creatureId, { inCombat: true });
    }
    setSelectedCreatureId(creatureId);
  }, [snapEnabled, cfg.grid, refW, refH, updatePlacements, creatures, combatActions]);

  const sentCheckReqIdsRef = useRef(new Set());
  const seenCheckResultIdsRef = useRef(null);
  const hasHydratedCheckLogRef = useRef(false);
  const [autoAppliedResultIds, setAutoAppliedResultIds] = useState({});

  // Execute a prepared check consequence (damage, condition, clue, item, narrative, creature, reveal_vtt)
  const handleExecuteCheckEffect = useCallback((effect, resultEntry, tsOffset = 0) => {
    if (!effect) return;
    const targetId = resultEntry?.playerCreatureId || '';
    const targetName = resultEntry?.playerName || 'Jugador';
    const freshMod = readActiveModuleSnap() || activeModuleSnap;
    const allRes = freshMod?.resources || [];
    const allBlocks = (freshMod?.sessions || []).flatMap(s => s.scenes || []);
    const effectTs = Math.max(Date.now(), (Number(resultEntry?.ts) || 0) + 1) + (Number(tsOffset) || 0);
    const privateTargetFields = targetId
      ? { targetCreatureIds: [targetId], targetNames: [targetName], toLabel: targetName }
      : {};

    if (effect.type === 'damage') {
      const formula = (effect.formula || '1d6').trim();
      const applyRolledDmg = (rawTotal) => {
        const finalDmg = effect.half ? Math.max(1, Math.floor(rawTotal / 2)) : Math.max(0, rawTotal);
        if (targetId && combatActions?.onApplyHpChange && finalDmg > 0) {
          combatActions.onApplyHpChange(targetId, -finalDmg);
        }
        onSendLogEntry?.({
          id: `chkdmg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: 'DM',
          text: `${targetName} recibe ${finalDmg} de daño${effect.damageType ? ` (${effect.damageType})` : ''}${effect.half ? ' [mitad]' : ''} (${formula}).`,
          ...(resultEntry?.isPrivate ? privateTargetFields : {}),
          ts: effectTs,
        });
        setPortalToast(`Aplicado ${finalDmg} de daño a ${targetName}`);
        setTimeout(() => setPortalToast(''), 2800);
      };

      const fallbackEval = (expr) => {
        const m = String(expr).replace(/\s+/g, '').match(/^(\d*)d(\d+)([+-]\d+)?$/i);
        if (!m) return Math.max(1, parseInt(expr, 10) || 1);
        const count = Math.max(1, parseInt(m[1] || '1', 10));
        const sides = Math.max(2, parseInt(m[2], 10));
        const bonus = parseInt(m[3] || '0', 10);
        let sum = bonus;
        for (let i = 0; i < count; i++) sum += Math.floor(Math.random() * sides) + 1;
        return Math.max(1, sum);
      };

      let done = false;
      const finish = (tot) => {
        if (done) return;
        done = true;
        applyRolledDmg(Number(tot) || fallbackEval(formula));
      };
      try {
        rollDice(formula, `Daño (${targetName})`, (tot) => finish(tot), null, { force: true, skipLog: true });
      } catch {
        finish(fallbackEval(formula));
      }
      setTimeout(() => finish(fallbackEval(formula)), 450);
      return;
    }

    if (effect.type === 'condition') {
      const cond = effect.condition || 'Envenenado';
      const cr = creatures.find(c => c.id === targetId);
      const alreadyHas = Boolean(cr?.conditions?.includes(cond));
      if (targetId && combatActions?.onToggleCondition && !alreadyHas) {
        combatActions.onToggleCondition(targetId, cond);
      }
      onSendLogEntry?.({
        id: `chkcond_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'chat',
        name: 'DM',
        text: `${targetName} sufre la condición: ${cond}.`,
        ...(resultEntry?.isPrivate ? privateTargetFields : {}),
        ts: effectTs,
      });
      setPortalToast(`Condición "${cond}" aplicada a ${targetName}`);
      setTimeout(() => setPortalToast(''), 2800);
      return;
    }

    if (effect.type === 'clue') {
      const res = allRes.find(r => r.id === effect.resourceId);
      const title = res?.title || effect.resourceTitle || 'Pista';
      const content = res?.content || res?.description || '';
      if (effect.delivery === 'inventory' && targetId && onGiveItemToPlayer) {
        onGiveItemToPlayer(targetId, {
          id: `clue_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: title,
          quantity: 1,
          value: 0,
          weight: 0,
          description: content,
          category: 'Pista / Documento',
          itemCategory: 'Pista / Documento',
          icon: 'scroll',
          notes: content.slice(0, 300),
        });
        setPortalToast(`Pista "${title}" añadida al inventario de ${targetName}`);
        setTimeout(() => setPortalToast(''), 2800);
      } else {
        const isPriv = effect.delivery !== 'chat_public' && Boolean(targetId);
        onSendLogEntry?.({
          id: `chkclue_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: 'DM',
          text: `📜 ${title}${content ? `: ${content}` : ''}`,
          ...(isPriv ? privateTargetFields : {}),
          ts: effectTs,
        });
        setPortalToast(`Pista "${title}" enviada ${isPriv ? `en privado a ${targetName}` : 'al Chat público'}`);
        setTimeout(() => setPortalToast(''), 2800);
      }
      return;
    }

    if (effect.type === 'item') {
      const res = allRes.find(r => r.id === effect.resourceId);
      const title = res?.title || effect.resourceTitle || 'Objeto';
      if (targetId && onGiveItemToPlayer) {
        onGiveItemToPlayer(targetId, {
          id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: title,
          quantity: 1,
          value: 0,
          weight: Number(res?.weight) || 0,
          description: res?.content || res?.description || '',
          category: res?.itemCategory || '',
          itemCategory: res?.itemCategory || '',
          rarity: res?.rarity || '',
          icon: res?.icon || '',
          notes: (res?.content || '').slice(0, 300),
        });
        setPortalToast(`Objeto "${title}" entregado al inventario de ${targetName}`);
        setTimeout(() => setPortalToast(''), 2800);
      }
      return;
    }

    if (effect.type === 'creature') {
      if (effect.creatureId) {
        placeCreature(effect.creatureId);
        setPortalToast(`Colocado en el mapa: ${effect.creatureName || 'Criatura'}`);
        setTimeout(() => setPortalToast(''), 2800);
      }
      return;
    }

    if (effect.type === 'reveal_vtt') {
      const audience = effect.audience === 'all' ? 'all' : 'roller';
      const toAdd = audience === 'all' ? ['all'] : (targetId ? [targetId] : ['all']);
      const isPriv = audience === 'roller' && Boolean(targetId);
      const label = effect.targetLabel || 'Elemento';
      const targetMapId = resultEntry?.mapId || activeMap?.id || null;
      const zonesForMap = (targetMapId && checkZonesStore[targetMapId]) || checkZones;
      const pinsForMap = (targetMapId && mapPinsStore[targetMapId]) || mapPins;

      if (effect.targetKind === 'hazard' || effect.targetKind === 'self_zone') {
        const matchZone = zonesForMap.find(z =>
          effect.targetKind === 'hazard'
            ? getZoneHazardId(z) === effect.targetId
            : (z.checkId === effect.targetId || (resultEntry?.zoneId && z.id === resultEntry.zoneId))
        );
        if (!matchZone) {
          setPortalToast(`Primero dibuja "${label}" en este mapa para poder revelarlo.`);
          setTimeout(() => setPortalToast(''), 3400);
          return;
        }
        updateCheckZones(list =>
          list.map(z => (z.id === matchZone.id ? { ...z, visibleTo: mergeVisibleTo(z.visibleTo, toAdd) } : z)),
          targetMapId
        );
        onSendLogEntry?.({
          id: `chkreveal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: 'DM',
          text: `${audience === 'all' ? 'Todos descubren' : `${targetName} descubre`} en el mapa: ${label}.`,
          ...(isPriv ? privateTargetFields : {}),
          ts: effectTs,
        });
        setPortalToast(`Revelado en VTT (${audience === 'all' ? 'Todos' : targetName}): ${label}`);
        setTimeout(() => setPortalToast(''), 2800);
        return;
      }

      if (effect.targetKind === 'resource' || effect.targetKind === 'container' || effect.targetKind === 'pin') {
        const matchPin = pinsForMap.find(p =>
          effect.targetKind === 'container'
            ? p.containerId === effect.targetId
            : effect.targetKind === 'pin'
              ? (p.id === effect.targetId || (resultEntry?.pinId && p.id === resultEntry.pinId))
              : p.resourceId === effect.targetId
        );
        if (matchPin) {
          updateMapPins(list =>
            list.map(p => (p.id === matchPin.id ? { ...p, visibleTo: mergeVisibleTo(p.visibleTo, toAdd) } : p)),
            targetMapId
          );
        } else if (effect.targetKind === 'container') {
          const ctr = allBlocks.flatMap(b => b.containers || []).find(c => c.id === effect.targetId);
          const x = Math.min(0.86, Math.max(0.14, 0.45 + (pinsForMap.length % 4) * 0.055));
          const y = Math.min(0.86, Math.max(0.14, 0.45 + Math.floor(pinsForMap.length / 4) * 0.065));
          updateMapPins(list => [
            ...list,
            {
              id: `pin_ctr_${effect.targetId}_${Date.now()}`,
              kind: 'object',
              containerId: effect.targetId,
              containedResourceIds: [...(ctr?.itemIds || [])],
              deliveredItems: {},
              label: ctr?.title || label,
              icon: 'ph-package',
              x,
              y,
              description: '',
              dcCheck: '',
              category: 'loot',
              triggered: false,
              visibleTo: toAdd,
            },
          ], targetMapId);
        } else {
          const propsForMap = (targetMapId && vttPropsStore[targetMapId]) || [];
          const matchProp = effect.targetKind === 'resource'
            ? propsForMap.find(pr => pr?.resourceId === effect.targetId)
            : null;
          if (matchProp && targetMapId) {
            setVttPropsStore(prev => {
              const curList = prev[targetMapId] || [];
              const nextList = curList.map(pr => (pr.id === matchProp.id ? { ...pr, hidden: false } : pr));
              const nextStore = { ...prev, [targetMapId]: nextList };
              saveVttPropsStore(nextStore);
              notifyVttStoresUpdated({ source: 'vtt', mapId: targetMapId, keys: ['props'] });
              if (isThisMapLive && targetMapId === activeMapIdRef.current && onSyncBoardProps) {
                onSyncBoardProps(buildPublicProps(nextList));
              }
              return nextStore;
            });
          } else {
            const res = allRes.find(r => r.id === effect.targetId);
            const isItem = res?.type === 'item';
            const x = Math.min(0.86, Math.max(0.14, 0.45 + (pinsForMap.length % 4) * 0.055));
            const y = Math.min(0.86, Math.max(0.14, 0.45 + Math.floor(pinsForMap.length / 4) * 0.065));
            updateMapPins(list => [
              ...list,
              {
                id: `pin_res_${effect.targetId}_${Date.now()}`,
                kind: isItem ? 'object' : 'note',
                resourceId: effect.targetId,
                resourceType: res?.type || 'description',
                label: res?.title || label,
                icon: isItem ? 'ph-package' : 'ph-magnifying-glass',
                x,
                y,
                description: res?.content || res?.description || '',
                dcCheck: '',
                category: isItem ? 'loot' : 'clue',
                triggered: false,
                visibleTo: toAdd,
              },
            ], targetMapId);
          }
        }
        onSendLogEntry?.({
          id: `chkreveal_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: 'DM',
          text: `${audience === 'all' ? 'Todos descubren' : `${targetName} descubre`} en el mapa: ${label}.`,
          ...(isPriv ? privateTargetFields : {}),
          ts: effectTs,
        });
        setPortalToast(`Revelado en VTT (${audience === 'all' ? 'Todos' : targetName}): ${label}`);
        setTimeout(() => setPortalToast(''), 2800);
      }
      return;
    }

    if (effect.type === 'narrative') {
      if (effect.visibility === 'dm_only') {
        setPortalToast(effect.text || 'Nota DM revisada');
        setTimeout(() => setPortalToast(''), 3200);
      } else {
        const isPriv = effect.visibility === 'private' && Boolean(targetId);
        onSendLogEntry?.({
          id: `chknarr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: 'chat',
          name: 'DM',
          text: effect.text || '',
          ...(isPriv ? privateTargetFields : {}),
          ts: effectTs,
        });
        setPortalToast(isPriv ? `Mensaje privado enviado a ${targetName}` : 'Mensaje enviado al Chat');
        setTimeout(() => setPortalToast(''), 2500);
      }
    }
  }, [readActiveModuleSnap, activeModuleSnap, combatActions, creatures, onGiveItemToPlayer, onSendLogEntry, placeCreature, checkZones, mapPins, checkZonesStore, mapPinsStore, activeMap?.id, updateCheckZones, updateMapPins]);

  // Automatically execute configured check consequences on success/failure when each check_result arrives
  useEffect(() => {
    if (!seenCheckResultIdsRef.current) {
      let initial = [];
      try {
        initial = JSON.parse(sessionStorage.getItem('dndTracker_AutoExecCheckResults') || '[]');
      } catch {
        initial = [];
      }
      seenCheckResultIdsRef.current = new Set(Array.isArray(initial) ? initial : []);
    }
    const seen = seenCheckResultIdsRef.current;

    if (!hasHydratedCheckLogRef.current && rollLog.length > 0) {
      hasHydratedCheckLogRef.current = true;
      let changedOnHydrate = false;
      rollLog.forEach(entry => {
        if (entry?.kind === 'check_result' && entry.id && !sentCheckReqIdsRef.current.has(entry.requestId)) {
          if (!seen.has(entry.id)) {
            seen.add(entry.id);
            changedOnHydrate = true;
          }
        }
      });
      if (changedOnHydrate) {
        try {
          sessionStorage.setItem('dndTracker_AutoExecCheckResults', JSON.stringify(Array.from(seen).slice(-200)));
        } catch {
          // ignore storage errors
        }
      }
    }

    let seenChanged = false;
    const freshlyApplied = [];

    rollLog.forEach(entry => {
      if (entry?.kind !== 'check_result' || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      seenChanged = true;

      const reqEntry = rollLog.find(x => x?.kind === 'check_request' && x.requestId === entry.requestId);
      const shouldAuto = (entry.autoExecute !== false) && (reqEntry ? reqEntry.autoExecute !== false : true);
      if (!shouldAuto) return;

      const dcNum = Number(entry.dc || reqEntry?.dc) || 0;
      if (dcNum <= 0) return;

      let effSrc = entry.dmEffects || reqEntry?.dmEffects || null;
      const hasAnyEffects = Boolean(
        effSrc && ((effSrc.onSuccess || []).length > 0 || (effSrc.onFailure || []).length > 0)
      );
      if (!hasAnyEffects) {
        const lookupCheckId = entry.checkId || reqEntry?.checkId;
        if (lookupCheckId) {
          const freshMod = readActiveModuleSnap() || activeModuleSnap;
          const liveCheck = (freshMod?.sessions || [])
            .flatMap(s => s.scenes || [])
            .flatMap(b => b.checks || [])
            .find(c => c.id === lookupCheckId);
          if (liveCheck) {
            effSrc = {
              onSuccess: liveCheck.onSuccess || [],
              onFailure: liveCheck.onFailure || [],
            };
          }
        }
      }

      const branchEffects = Number(entry.total) >= dcNum
        ? (effSrc?.onSuccess || [])
        : (effSrc?.onFailure || []);
      if (branchEffects.length === 0) return;

      branchEffects.forEach((ef, idx) => {
        handleExecuteCheckEffect(ef, entry, idx + 1);
      });
      freshlyApplied.push(entry.id);
    });

    if (seenChanged) {
      try {
        sessionStorage.setItem('dndTracker_AutoExecCheckResults', JSON.stringify(Array.from(seen).slice(-200)));
      } catch {
        // ignore storage errors
      }
    }
    if (freshlyApplied.length > 0) {
      setAutoAppliedResultIds(prev => {
        const next = { ...prev };
        freshlyApplied.forEach(id => { next[id] = true; });
        return next;
      });
    }
  }, [rollLog, handleExecuteCheckEffect, readActiveModuleSnap, activeModuleSnap]);

  // Automatically honor autonomous player portal crossings (allowPlayerUse) sent via rollLog
  const seenPortalUseIdsRef = useRef(null);
  const hasHydratedPortalLogRef = useRef(false);
  useEffect(() => {
    if (!seenPortalUseIdsRef.current) {
      let initial = [];
      try {
        initial = JSON.parse(sessionStorage.getItem('dndTracker_AutoExecPortalUse') || '[]');
      } catch {
        initial = [];
      }
      seenPortalUseIdsRef.current = new Set(Array.isArray(initial) ? initial : []);
    }
    const seen = seenPortalUseIdsRef.current;

    if (!hasHydratedPortalLogRef.current && rollLog.length > 0) {
      hasHydratedPortalLogRef.current = true;
      let hydrateChanged = false;
      rollLog.forEach(e => {
        if (e?.kind === 'portal_use' && e.id && !seen.has(e.id)) {
          seen.add(e.id);
          hydrateChanged = true;
        }
      });
      if (hydrateChanged) {
        try {
          sessionStorage.setItem('dndTracker_AutoExecPortalUse', JSON.stringify(Array.from(seen).slice(-200)));
        } catch {
          // ignore
        }
      }
      return;
    }

    let changed = false;
    rollLog.forEach(entry => {
      if (entry?.kind !== 'portal_use' || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      changed = true;
      const sourcePins = (entry.sourceMapId && mapPinsStore[entry.sourceMapId]) || mapPins;
      const pin = sourcePins.find(p => p.id === entry.pinId);
      if (!pin || pin.kind !== 'portal' || !pin.allowPlayerUse) return;
      const vt = Array.isArray(pin.visibleTo) ? pin.visibleTo : [];
      const canSee = vt.includes('all') || (entry.playerCreatureId && vt.includes(entry.playerCreatureId));
      if (!canSee) return;
      handleActivatePortal(pin, {
        isReturnJump: false,
        selectedPlayerIds: pin.autoMovePlayers !== false ? null : (entry.playerCreatureId ? [entry.playerCreatureId] : []),
        projectToPlayers: pin.autoProjectPlayers !== false,
      });
    });

    if (changed) {
      try {
        sessionStorage.setItem('dndTracker_AutoExecPortalUse', JSON.stringify(Array.from(seen).slice(-200)));
      } catch {
        // ignore
      }
    }
  }, [rollLog, mapPinsStore, mapPins]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync remote player Help grants & Help consumptions received through rollLog
  const seenHelpLogIdsRef = useRef(null);
  const hasHydratedHelpLogRef = useRef(false);
  useEffect(() => {
    if (!seenHelpLogIdsRef.current) {
      seenHelpLogIdsRef.current = new Set();
    }
    const seen = seenHelpLogIdsRef.current;
    if (!hasHydratedHelpLogRef.current && rollLog.length > 0) {
      hasHydratedHelpLogRef.current = true;
      rollLog.forEach(e => {
        if (e?.kind === 'player_combat_action' && e.id) seen.add(e.id);
      });
      return;
    }
    rollLog.forEach(entry => {
      if (entry?.kind !== 'player_combat_action' || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      if (entry.actionKind === 'help' && entry.targetId) {
        const targetObj = (creaturesRef.current || []).find(c => c.id === entry.targetId);
        if (targetObj && Number(targetObj.currentHp ?? 1) > 0) {
          grantHelpBuff(entry.targetId, { id: entry.helperId || '', name: entry.helperName || entry.name || 'Aliado' });
          pushFloatingText(entry.targetId, 'AYUDA · VENTAJA', 'status');
        }
      }
      if (entry.consumedHelpForId) {
        consumeHelpBuff(entry.consumedHelpForId);
      }
      if (entry.actionKind === 'set_aura' && entry.creatureId) {
        updatePlacements(cur => {
          const prevPos = cur?.[entry.creatureId];
          if (!prevPos) return cur;
          return { ...cur, [entry.creatureId]: { ...prevPos, aura: entry.aura || null } };
        }, { syncNow: true });
      }
      if (entry.actionKind === 'throw_potion' && entry.targetId && !entry.alreadyHealedSelf && Number(entry.healAmount) > 0) {
        const amt = Math.max(1, Math.round(Number(entry.healAmount)));
        combatActions?.onApplyHpChange?.(entry.targetId, false, amt);
        pushFloatingText(entry.targetId, `+${amt} PG`, 'heal');
      }
    });
  }, [rollLog, grantHelpBuff, consumeHelpBuff, pushFloatingText, updatePlacements, combatActions]);

  // Sync remote player container looting (container_update) & door toggles (door_toggle) received via rollLog
  const seenWorldSyncLogIdsRef = useRef(null);
  const hasHydratedWorldSyncRef = useRef(false);
  useEffect(() => {
    if (!seenWorldSyncLogIdsRef.current) seenWorldSyncLogIdsRef.current = new Set();
    const seen = seenWorldSyncLogIdsRef.current;
    const isWorldSync = (e) => e && (e.kind === 'container_update' || e.kind === 'door_toggle');
    if (!hasHydratedWorldSyncRef.current && rollLog.length > 0) {
      hasHydratedWorldSyncRef.current = true;
      rollLog.forEach(e => { if (isWorldSync(e) && e.id) seen.add(e.id); });
      return;
    }
    rollLog.forEach(entry => {
      if (!isWorldSync(entry) || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      if (entry.kind === 'container_update' && entry.propId && entry.patch) {
        const targetMapId = entry.mapId || activeMapIdRef.current;
        if (!targetMapId) return;
        setVttPropsStore(prev => {
          const curList = prev[targetMapId] || [];
          const nextList = curList.map(p => (p.id === entry.propId ? { ...p, ...entry.patch } : p));
          const nextStore = { ...prev, [targetMapId]: nextList };
          saveVttPropsStore(nextStore);
          notifyVttStoresUpdated({ source: 'vtt', mapId: targetMapId, keys: ['props'] });
          if (isThisMapLive && targetMapId === activeMapIdRef.current && onSyncBoardProps) {
            onSyncBoardProps(buildPublicProps(nextList));
          }
          return nextStore;
        });
      } else if (entry.kind === 'door_toggle' && entry.wallId) {
        const targetMapId = entry.mapId || activeMapIdRef.current;
        if (!targetMapId) return;
        setWallsStore(prev => {
          const curList = prev[targetMapId] || [];
          const w = curList.find(item => item?.id === entry.wallId);
          if (!w || w.kind !== 'door' || w.locked) return prev;
          const nextList = curList.map(item => (item.id === entry.wallId ? { ...item, open: Boolean(entry.nextOpen) } : item));
          const nextStore = { ...prev, [targetMapId]: nextList };
          saveWallsStore(nextStore);
          notifyVttStoresUpdated({ source: 'vtt', mapId: targetMapId, keys: ['walls'] });
          if (isThisMapLive && targetMapId === activeMapIdRef.current && onSyncBoardWalls) {
            onSyncBoardWalls(nextList);
          }
          return nextStore;
        });
      }
    });
  }, [rollLog, isThisMapLive, onSyncBoardProps, onSyncBoardWalls]);

  // Auto-apply Death Save & Concentration save_result entries received through rollLog
  const seenSaveResultIdsRef = useRef(null);
  const hasHydratedSaveLogRef = useRef(false);
  useEffect(() => {
    if (!seenSaveResultIdsRef.current) seenSaveResultIdsRef.current = new Set();
    const seen = seenSaveResultIdsRef.current;
    if (!hasHydratedSaveLogRef.current && rollLog.length > 0) {
      hasHydratedSaveLogRef.current = true;
      rollLog.forEach(e => { if (e?.kind === 'save_result' && e.id) seen.add(e.id); });
      return;
    }
    rollLog.forEach(entry => {
      if (entry?.kind !== 'save_result' || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      const cid = entry.playerCreatureId;
      if (!cid) return;
      const cObj = (creaturesRef.current || []).find(c => c.id === cid);
      if (!cObj) return;
      if (entry.saveType === 'death') {
        const d20 = Number(entry.d20 ?? entry.total) || 0;
        const ds = cObj.deathSaves || { successes: 0, failures: 0 };
        if (d20 === 20) {
          combatActions?.onApplyHpChange?.(cid, false, 1);
          combatActions?.onUpdate?.(cid, { deathSaves: { successes: 0, failures: 0 } });
          pushFloatingText(cid, '¡20 NAT · REVIVE!', 'heal');
        } else if (d20 === 1) {
          const nextF = Math.min(3, (ds.failures || 0) + 2);
          combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, failures: nextF } });
          pushFloatingText(cid, `1 NAT · FALLO (${nextF}/3)`, 'damage');
        } else if (d20 >= 10) {
          const nextS = Math.min(3, (ds.successes || 0) + 1);
          combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, successes: nextS } });
          pushFloatingText(cid, `ÉXITO MUERTE (${nextS}/3)`, 'heal');
        } else {
          const nextF = Math.min(3, (ds.failures || 0) + 1);
          combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, failures: nextF } });
          pushFloatingText(cid, `FALLO MUERTE (${nextF}/3)`, 'damage');
        }
        setTurnStartNotice(prev => (prev?.creatureId === cid ? null : prev));
      } else if (entry.saveType === 'concentration') {
        const dcNum = Number(entry.dc) || 10;
        const tot = Number(entry.total) || 0;
        if (tot < dcNum) {
          const conds = Array.isArray(cObj.conditions) ? cObj.conditions.filter(cd => !/concentraci/i.test(String(cd))) : [];
          const nextDurations = cObj.conditionDurations ? { ...cObj.conditionDurations } : undefined;
          if (nextDurations && Object.prototype.hasOwnProperty.call(nextDurations, 'Concentración')) {
            delete nextDurations['Concentración'];
          }
          combatActions?.onUpdate?.(cid, {
            conditions: conds,
            concentrationSpell: '',
            ...(nextDurations !== undefined ? { conditionDurations: nextDurations } : {}),
          });
          pushFloatingText(cid, 'CONCENTRACIÓN ROTA', 'damage');
        } else {
          pushFloatingText(cid, 'CONC. MANTENIDA', 'heal');
        }
      }
    });
  }, [rollLog, combatActions, pushFloatingText]);

  const handleResolvePlayerAction = useCallback((action, entry) => {
    if (!entry) return;
    if (action === 'apply_damage' && entry.targetId && Number(entry.damageTotal) > 0) {
      const dmg = Math.max(1, Math.round(Number(entry.damageTotal)));
      combatActions?.onApplyHpChange?.(entry.targetId, true, dmg);
      pushFloatingText(entry.targetId, `−${dmg} PG`, 'damage');
    } else if (action === 'apply_half' && entry.targetId && Number(entry.damageTotal) > 0) {
      const dmg = Math.max(1, Math.floor(Number(entry.damageTotal) / 2));
      combatActions?.onApplyHpChange?.(entry.targetId, true, dmg);
      pushFloatingText(entry.targetId, `−${dmg} PG`, 'damage');
    } else if (action === 'open_shove' && entry.attackerId && entry.targetId) {
      const atkObj = (creaturesRef.current || []).find(c => c.id === entry.attackerId);
      const tgtObj = (creaturesRef.current || []).find(c => c.id === entry.targetId);
      if (atkObj && tgtObj) {
        setShoveModalState({ attacker: atkObj, target: tgtObj });
      }
    }
  }, [combatActions, pushFloatingText]);

  // Apply player initiative rolls received through rollLog
  const seenInitResultIdsRef = useRef(null);
  const hasHydratedInitLogRef = useRef(false);
  useEffect(() => {
    if (!seenInitResultIdsRef.current) seenInitResultIdsRef.current = new Set();
    const seen = seenInitResultIdsRef.current;
    if (!hasHydratedInitLogRef.current && rollLog.length > 0) {
      hasHydratedInitLogRef.current = true;
      rollLog.forEach(e => {
        if (e?.kind === 'initiative_result' && e.id) seen.add(e.id);
      });
      return;
    }
    rollLog.forEach(entry => {
      if (entry?.kind !== 'initiative_result' || !entry.id || seen.has(entry.id)) return;
      seen.add(entry.id);
      if (!entry.playerCreatureId) return;
      const val = Math.round(Number(entry.total) || 0);
      combatActions?.onApplyInitiatives?.(
        { [entry.playerCreatureId]: val },
        { sort: true, resetTurnToFirst: Boolean(pendingInitResetTurnRef.current) }
      );
      pushFloatingText(entry.playerCreatureId, `INIT ${val}`, 'status');
    });
  }, [rollLog, combatActions?.onApplyInitiatives, pushFloatingText]); // eslint-disable-line react-hooks/exhaustive-deps

  // Place an entire group in one staggered formation & ensure all group members are active in Combat
  const placeCreatureGroup = useCallback((creatureIds = []) => {
    if (!creatureIds.length) return;
    updatePlacements(cur => {
      const next = { ...cur };
      let idx = Object.keys(cur || {}).length;
      for (const cid of creatureIds) {
        if (next[cid]) continue;
        const target = creatures.find(c => c.id === cid);
        const size = Math.max(1, Math.min(4, Number(target?.tokenSize) || 1));
        const baseX = Math.min(0.85, Math.max(0.15, 0.42 + (idx % 5) * 0.045));
        const baseY = Math.min(0.85, Math.max(0.15, 0.42 + Math.floor(idx / 5) * 0.06));
        const pos = snapEnabled && cfg.grid.type !== 'none'
          ? snapPointToGrid(baseX, baseY, cfg.grid, refW, refH, size)
          : { x: baseX, y: baseY };
        next[cid] = { x: pos.x, y: pos.y, size, hidden: false };
        idx += 1;
      }
      return next;
    }, { touchedIds: creatureIds });
    if (combatActions?.onUpdate) {
      for (const cid of creatureIds) {
        const target = creatures.find(c => c.id === cid);
        if (target && target.inCombat === false) {
          combatActions.onUpdate(cid, { inCombat: true });
        }
      }
    }
    setSelectedCreatureId(creatureIds[0]);
  }, [snapEnabled, cfg.grid, refW, refH, updatePlacements, creatures, combatActions]);

  placeCreatureGroupRef.current = placeCreatureGroup;

  // Place all creatures currently in the encounter in a clean formation
  const placeAllEncounter = useCallback(() => {
    const inCombat = creatures.filter(c => c.inCombat !== false);
    const list = inCombat.length > 0 ? inCombat : creatures;
    updatePlacements(cur => {
      const next = { ...cur };
      let idx = 0;
      for (const c of list) {
        if (next[c.id]) continue;
        const size = Math.max(1, Math.min(4, Number(c?.tokenSize) || 1));
        const colOffset = (idx % 6) * 0.06;
        const rowOffset = Math.floor(idx / 6) * 0.08;
        const rawX = Math.min(0.88, (c.type === 'player' ? 0.25 : 0.62) + colOffset);
        const rawY = Math.min(0.88, 0.30 + rowOffset);
        const pos = snapEnabled && cfg.grid.type !== 'none'
          ? snapPointToGrid(rawX, rawY, cfg.grid, refW, refH, size)
          : { x: rawX, y: rawY };
        next[c.id] = { x: pos.x, y: pos.y, size, hidden: false };
        idx += 1;
      }
      return next;
    });
  }, [creatures, updatePlacements, snapEnabled, cfg.grid, refW, refH]);

  // Auto-place unplaced encounter tokens when launched directly from a Module Encounter
  const handledAutoPlaceRef = useRef(0);
  useEffect(() => {
    if (!autoPlaceNonce || autoPlaceNonce === handledAutoPlaceRef.current) return;
    if (!activeMap?.id || creatures.length === 0) return;
    handledAutoPlaceRef.current = autoPlaceNonce;
    placeAllEncounter();
  }, [autoPlaceNonce, activeMap?.id, creatures.length, placeAllEncounter]);

  const removeFromBoard = (creatureId) => {
    updatePlacements(cur => {
      const next = { ...cur };
      delete next[creatureId];
      return next;
    });
    if (selectedCreatureId === creatureId) setSelectedCreatureId(null);
    if (combatDrawerId === creatureId) setCombatDrawerId(null);

    // Keep players & NPCs (neutral) intact in the roster/module when removed from a map —
    // only take NPCs out of active combat turn order if not placed elsewhere.
    // For enemies/bosses: preserve them if they are linked to any scene of the active module;
    // otherwise remove generic ad-hoc enemies from active combat cleanly.
    const target = creatures.find(c => c.id === creatureId);
    if (target && target.type !== 'player') {
      const placedElsewhere = Object.entries(boardsStore || {}).some(
        ([mapId, mapPlacements]) => mapId !== activeMap?.id && Boolean(mapPlacements?.[creatureId])
      );
      const linkedInAnyScene = (activeModuleSnap?.sessions || []).some(ses =>
        (ses?.scenes || []).some(sc => (sc?.creatureIds || []).includes(creatureId))
      );
      if (target.type === 'neutral' || placedElsewhere || linkedInAnyScene) {
        if (!placedElsewhere) {
          combatActions?.onUpdate?.(creatureId, { inCombat: false });
        }
      } else {
        combatActions?.onRemoveCreature?.(creatureId);
      }
    }
  };

  const setTokenSize = (creatureId, sizeSquares) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      const pos = snapEnabled && cfg.grid.type !== 'none'
        ? snapPointToGrid(entry.x, entry.y, cfg.grid, refW, refH, sizeSquares)
        : { x: entry.x, y: entry.y };
      return {
        ...cur,
        [creatureId]: { ...entry, size: sizeSquares, x: pos.x, y: pos.y },
      };
    });
  };

  const setTokenAura = (creatureId, auraObj) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      return {
        ...cur,
        [creatureId]: { ...entry, aura: auraObj || null },
      };
    }, { touchedIds: [creatureId] });
  };

  const toggleTokenHidden = (creatureId) => {
    updatePlacements(cur => {
      const entry = cur[creatureId];
      if (!entry) return cur;
      return {
        ...cur,
        [creatureId]: { ...entry, hidden: !entry.hidden },
      };
    });
  };

  const isAreaTool = AREA_TOOLS.some(t => t.id === tool);
  const isBrushTool = DM_BRUSH_TOOLS.some(t => t.id === tool) || tool === 'eraser';
  const isWallDrawTool = tool === 'wall' || tool === 'door' || tool === 'climbable';
  const isWallTool = isWallDrawTool || tool === 'wall-eraser';
  const isPingTool = tool === 'ping';

  const handleToggleWallOpen = useCallback((wallId) => {
    if (!wallId) return;
    pushDmUndo({ kind: 'walls', prevWalls: [...(wallsRef.current || [])] });
    updateWalls(cur => cur.map(w => (w.id === wallId ? { ...w, open: !w.open } : w)), { syncNow: true });
  }, [pushDmUndo, updateWalls]);

  const handleDeleteWall = useCallback((wallId) => {
    if (!wallId) return;
    pushDmUndo({ kind: 'walls', prevWalls: [...(wallsRef.current || [])] });
    updateWalls(cur => cur.filter(w => w.id !== wallId), { syncNow: true });
  }, [pushDmUndo, updateWalls]);

  const handleUpdateWall = useCallback((wallId, patch) => {
    if (!wallId || !patch) return;
    pushDmUndo({ kind: 'walls', prevWalls: [...(wallsRef.current || [])] });
    updateWalls(cur => cur.map(w => (w.id === wallId ? { ...w, ...patch } : w)), { syncNow: true });
  }, [pushDmUndo, updateWalls]);

  const handleToggleShowWallsToPlayers = useCallback(() => {
    setShowWallsToPlayers(prev => {
      const next = !prev;
      if (isThisMapLive && onSetBoardSettings) {
        onSetBoardSettings({ showWallsToPlayers: next });
      }
      return next;
    });
  }, [isThisMapLive, onSetBoardSettings]);

  const handleToggleShowToAbsent = useCallback(() => {
    const next = !effectiveShowToAbsent;
    setLocalShowToAbsent(next);
    if (isThisMapLive && onSetBoardSettings) {
      onSetBoardSettings({ showMapToAbsentPlayers: next });
    }
  }, [effectiveShowToAbsent, isThisMapLive, onSetBoardSettings]);

  const applyBrushToKeys = useCallback((keys, paintMode, syncNow = false) => {
    if (!keys || keys.length === 0 || cfg.grid.type === 'none') return;
    updateCellLayers(cur => {
      const copy = { ...cur };
      let changed = false;
      for (const k of keys) {
        const existing = copy[k] || {};
        const nextCell = { ...existing };

        if (tool === 'eraser') {
          if (copy[k]) {
            delete copy[k];
            changed = true;
          }
          continue;
        }

        if (tool === 'fog') {
          if (paintMode === 'add') nextCell.fog = true;
          else delete nextCell.fog;
        } else if (tool === 'difficult') {
          if (paintMode === 'add') nextCell.difficult = true;
          else delete nextCell.difficult;
        } else if (tool === 'cover-half') {
          if (paintMode === 'add') nextCell.cover = 'half';
          else if (nextCell.cover === 'half') delete nextCell.cover;
        } else if (tool === 'cover-three') {
          if (paintMode === 'add') nextCell.cover = 'three-quarters';
          else if (nextCell.cover === 'three-quarters') delete nextCell.cover;
        } else if (tool === 'elevation') {
          if (paintMode === 'add' && elevationValue !== 0) nextCell.elevation = elevationValue;
          else delete nextCell.elevation;
        }

        if (!nextCell.fog && !nextCell.difficult && !nextCell.cover && !nextCell.elevation) {
          if (copy[k]) {
            delete copy[k];
            changed = true;
          }
        } else {
          copy[k] = nextCell;
          changed = true;
        }
      }
      return changed ? copy : cur;
    }, { syncNow });
  }, [cfg.grid.type, tool, elevationValue, updateCellLayers]);

  const applyBrushAtNorm = useCallback((p, paintMode, syncNow = false, prevNorm = null) => {
    if (!p || cfg.grid.type === 'none') return;
    const baseKeys = prevNorm
      ? traceBrushCellKeys(prevNorm, p, cfg.grid, refW, refH)
      : [cellKey(snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1).col, snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1).row)];
    const expanded = expandCellKeysByBrushSize(baseKeys, brushSize, cfg.grid);
    applyBrushToKeys(expanded, paintMode, syncNow);
  }, [cfg.grid, refW, refH, brushSize, applyBrushToKeys]);

  const handleCoverAllFog = () => {
    if (cfg.grid.type === 'none') return;
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    const keys = getAllVisibleCellKeys(cfg.grid, refW, refH);
    updateCellLayers(cur => {
      const next = { ...cur };
      keys.forEach(k => { next[k] = { ...(next[k] || {}), fog: true }; });
      return next;
    }, { syncNow: true });
    if (explorationCfg.enabled) {
      updateExplorationCfg({ resetNonce: Date.now() });
    }
  };

  const handleRevealAllFog = () => {
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    updateCellLayers(cur => {
      const next = {};
      Object.entries(cur).forEach(([k, val]) => {
        if (!val) return;
        const copy = { ...val };
        delete copy.fog;
        if (copy.difficult || copy.cover || copy.elevation) next[k] = copy;
      });
      return next;
    }, { syncNow: true });
  };

  // Progressive Exploration (BG3-style optional per-map fog with LOS + per-PJ dynamic vision & memory penumbra)
  const explorationCfg = useMemo(() => {
    const raw = activeMap?.id ? explorationStore[activeMap.id] : null;
    return {
      enabled: Boolean(raw?.enabled),
      dynamicVision: raw?.dynamicVision !== false, // default true: per-PJ live vision + memory penumbra
      radiusCells: Number(raw?.radiusCells) || 6,
      lighting: raw?.lighting === 'dark' ? 'dark' : 'bright',
      torches: raw?.torches && typeof raw.torches === 'object' ? raw.torches : {},
      ambientLevel: ['day', 'dim', 'night', 'darkness'].includes(raw?.ambientLevel) ? raw.ambientLevel : 'day',
      extraLights: Array.isArray(raw?.extraLights) ? raw.extraLights : [],
      viewBounds: raw?.viewBounds ? clampViewBounds(raw.viewBounds) : null,
      resetNonce: Number(raw?.resetNonce) || 0,
    };
  }, [explorationStore, activeMap?.id]);

  const ambientLightLevel = explorationCfg.ambientLevel;
  const extraLights = explorationCfg.extraLights;

  const updateExplorationCfg = useCallback((patch) => {
    if (!activeMap?.id) return;
    setExplorationStore(prev => {
      const cur = prev[activeMap.id] || {
        enabled: false,
        dynamicVision: true,
        radiusCells: 6,
        lighting: 'bright',
        torches: {},
        ambientLevel: 'day',
        extraLights: [],
        resetNonce: 0,
      };
      const next = { ...prev, [activeMap.id]: { ...cur, ...patch } };
      try {
        localStorage.setItem('dndTracker_TacticalExploration', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [activeMap?.id]);

  const setAmbientLightLevel = useCallback((nextLevel) => {
    const valid = ['day', 'dim', 'night', 'darkness'].includes(nextLevel) ? nextLevel : 'day';
    updateExplorationCfg({
      ambientLevel: valid,
      lighting: (valid === 'night' || valid === 'darkness') ? 'dark' : 'bright',
    });
  }, [updateExplorationCfg]);

  const setExtraLights = useCallback((updater) => {
    if (!activeMap?.id) return;
    setExplorationStore(prev => {
      const cur = prev[activeMap.id] || {
        enabled: false,
        dynamicVision: true,
        radiusCells: 6,
        lighting: 'bright',
        torches: {},
        ambientLevel: 'day',
        extraLights: [],
        resetNonce: 0,
      };
      const curList = Array.isArray(cur.extraLights) ? cur.extraLights : [];
      const nextList = typeof updater === 'function' ? updater(curList) : (Array.isArray(updater) ? updater : []);
      const next = { ...prev, [activeMap.id]: { ...cur, extraLights: nextList } };
      try {
        localStorage.setItem('dndTracker_TacticalExploration', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [activeMap?.id]);

  // Unified map light sources (PC torches, token lights, placed DM lights, lit props)
  const activeLightSources = useMemo(
    () => collectMapLightSources({
      placements,
      torches: explorationCfg.torches,
      extraLights,
      mapProps,
      propCatalogMap: VTT_PROP_MAP,
    }),
    [placements, explorationCfg.torches, extraLights, mapProps]
  );

  const illuminatedCellMap = useMemo(() => {
    if (explorationCfg.lighting !== 'dark' || cfg.grid.type === 'none' || activeLightSources.length === 0) {
      return null;
    }
    return computeIlluminatedCellMap(activeLightSources, cfg.grid, refW, refH, walls);
  }, [explorationCfg.lighting, cfg.grid, activeLightSources, refW, refH, walls]);

  // Sync visionConfig & lightingConfig live to Firestore whenever settings change on the projected map
  const lastVisionSyncSigRef = useRef('');
  useEffect(() => {
    if (!isThisMapLive || !onSetBoardSettings) return;
    const visionPayload = explorationCfg.enabled
      ? {
          dynamic: explorationCfg.dynamicVision,
          lighting: explorationCfg.lighting,
          radiusCells: explorationCfg.radiusCells,
          torches: explorationCfg.torches,
          resetNonce: explorationCfg.resetNonce,
        }
      : null;
    const lightingPayload = buildLightingConfig(explorationCfg);
    const sig = `${activeMap?.id}::${JSON.stringify({ v: visionPayload, l: lightingPayload })}`;
    if (sig === lastVisionSyncSigRef.current) return;
    lastVisionSyncSigRef.current = sig;
    onSetBoardSettings({ visionConfig: visionPayload, lightingConfig: lightingPayload });
  }, [isThisMapLive, onSetBoardSettings, activeMap?.id, explorationCfg]);

  const activeViewBounds = useMemo(() => {
    if (!explorationCfg.enabled) return null;
    if (explorationCfg.viewBounds) return explorationCfg.viewBounds;
    const pjPositions = playerCreatures
      .map(p => placements[p.id])
      .filter(Boolean);
    return computeDefaultBoundsAroundPlayers(pjPositions);
  }, [explorationCfg.enabled, explorationCfg.viewBounds, playerCreatures, placements]);

  const syncViewBoundsLive = useCallback((nextBounds) => {
    if (isThisMapLive && onSetBoardSettings) {
      onSetBoardSettings({ viewBounds: nextBounds || null });
    }
  }, [isThisMapLive, onSetBoardSettings]);

  const handleToggleExplorationEnabled = useCallback(() => {
    const nextEnabled = !explorationCfg.enabled;
    if (nextEnabled) {
      const pjPositions = playerCreatures.map(p => placementsRef.current?.[p.id]).filter(Boolean);
      const nextBounds = explorationCfg.viewBounds || computeDefaultBoundsAroundPlayers(pjPositions);
      updateExplorationCfg({ enabled: true, viewBounds: nextBounds });
      syncViewBoundsLive(nextBounds);
    } else {
      updateExplorationCfg({ enabled: false });
      syncViewBoundsLive(null);
    }
  }, [explorationCfg.enabled, explorationCfg.viewBounds, playerCreatures, updateExplorationCfg, syncViewBoundsLive]);

  const handleFitViewBoundsToPlayers = useCallback(() => {
    const pjPositions = playerCreatures.map(p => placementsRef.current?.[p.id]).filter(Boolean);
    const nextBounds = computeDefaultBoundsAroundPlayers(pjPositions);
    updateExplorationCfg({ viewBounds: nextBounds });
    syncViewBoundsLive(nextBounds);
  }, [playerCreatures, updateExplorationCfg, syncViewBoundsLive]);

  // Auto-frame DM camera on activeViewBounds when entering "Vista PJ" preview
  useEffect(() => {
    if (!playerPreview || !activeViewBounds || !viewportRef.current || !fittedBox.width || !fittedBox.height) return;
    const rect = viewportRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const b = activeViewBounds;
    const targetZoom = Math.max(
      1,
      Math.min(3.5, Math.min(rect.width / (b.w * fittedBox.width), rect.height / (b.h * fittedBox.height)) * 0.92)
    );
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    setZoom(+targetZoom.toFixed(3));
    setPan({
      x: Math.round((0.5 - cx) * fittedBox.width * targetZoom),
      y: Math.round((0.5 - cy) * fittedBox.height * targetZoom),
    });
  }, [playerPreview]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePlayerTorch = useCallback((creatureId) => {
    if (!activeMap?.id || !creatureId) return;
    const nextTorches = { ...(explorationCfg.torches || {}) };
    if (nextTorches[creatureId]) delete nextTorches[creatureId];
    else nextTorches[creatureId] = true;
    updateExplorationCfg({ torches: nextTorches });
  }, [activeMap?.id, explorationCfg.torches, updateExplorationCfg]);

  const handleCoverAndExplore = useCallback(() => {
    if (cfg.grid.type === 'none' || !activeMap?.id) return;
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    const allKeys = getAllVisibleCellKeys(cfg.grid, refW, refH);
    const pjEntries = playerCreatures
      .map(p => {
        const pos = placementsRef.current?.[p.id];
        return pos ? { creature: p, pos } : null;
      })
      .filter(Boolean);
    const visibleSet = new Set();
    if (!explorationCfg.dynamicVision) {
      const curWalls = wallsRef.current || [];
      const litMap = explorationCfg.lighting === 'dark'
        ? computeIlluminatedCellMap(activeLightSources, cfg.grid, refW, refH, curWalls)
        : null;
      for (const { creature, pos } of pjEntries) {
        const vis = computeCreatureEffectiveVisibleCells(pos, creature, explorationCfg, cfg.grid, refW, refH, curWalls, litMap);
        vis.forEach(k => visibleSet.add(k));
      }
    }
    updateCellLayers(cur => {
      const next = { ...cur };
      for (const k of allKeys) {
        if (visibleSet.has(k)) {
          if (next[k]?.fog) {
            const copy = { ...next[k] };
            delete copy.fog;
            if (copy.difficult || copy.cover || copy.elevation) next[k] = copy;
            else delete next[k];
          }
        } else {
          next[k] = { ...(next[k] || {}), fog: true };
        }
      }
      return next;
    }, { syncNow: true });
    const nextBounds = explorationCfg.viewBounds || computeDefaultBoundsAroundPlayers(pjEntries.map(e => e.pos));
    updateExplorationCfg({
      enabled: true,
      resetNonce: Date.now(),
      ...(explorationCfg.viewBounds ? {} : { viewBounds: nextBounds }),
    });
    if (!explorationCfg.enabled || !explorationCfg.viewBounds) {
      syncViewBoundsLive(nextBounds);
    }
    setPortalToast(
      explorationCfg.dynamicVision
        ? 'Visión dinámica activa: cada PJ solo ve su propio radio y deja penumbra de memoria al alejarse'
        : pjEntries.length > 0
          ? `Exploración activa: mapa cubierto y visión revelada para ${pjEntries.length} PJ${pjEntries.length > 1 ? 's' : ''}`
          : 'Mapa cubierto · Coloca PJs para revelar su visión al moverse'
    );
    setTimeout(() => setPortalToast(''), 3200);
  }, [cfg.grid, activeMap?.id, refW, refH, playerCreatures, explorationCfg, activeLightSources, pushDmUndo, updateCellLayers, updateExplorationCfg, syncViewBoundsLive]);

  // Auto-reveal fog permanently around PJs ONLY in persistent mode (when dynamicVision is OFF)
  const lastExplorationSigRef = useRef('');
  useEffect(() => {
    if (!explorationCfg.enabled || explorationCfg.dynamicVision || !activeMap?.id || cfg.grid.type === 'none') {
      lastExplorationSigRef.current = '';
      return;
    }
    const pjEntries = playerCreatures
      .map(p => {
        const pos = placements[p.id];
        return pos ? { creature: p, id: p.id, x: pos.x, y: pos.y } : null;
      })
      .filter(Boolean);
    if (pjEntries.length === 0) return;

    const wallSig = (walls || [])
      .filter(w => w && (w.kind === 'wall' || (w.kind === 'door' && !w.open)))
      .map(w => `${w.id}:${w.x1.toFixed(3)},${w.y1.toFixed(3)},${w.x2.toFixed(3)},${w.y2.toFixed(3)}`)
      .join('|');
    const pjSig = pjEntries
      .map(e => `${e.id}:${e.x.toFixed(3)},${e.y.toFixed(3)}:${computeCreatureVisionCells(e.creature, explorationCfg, cfg.grid)}`)
      .join('|');
    const lightSig = explorationCfg.lighting === 'dark'
      ? activeLightSources.map(s => `${s.id}:${s.x.toFixed(3)},${s.y.toFixed(3)}:${s.radiusFt}`).join('|')
      : '';
    const sig = `${activeMap.id}::${explorationCfg.lighting}::${explorationCfg.radiusCells}::${pjSig}::${wallSig}::${lightSig}`;
    if (sig === lastExplorationSigRef.current) return;
    lastExplorationSigRef.current = sig;

    const curLayers = cellLayersRef.current || {};
    const toReveal = [];
    const seen = new Set();
    for (const entry of pjEntries) {
      const vis = computeCreatureEffectiveVisibleCells(entry, entry.creature, explorationCfg, cfg.grid, refW, refH, walls, illuminatedCellMap);
      for (const k of vis) {
        if (!seen.has(k) && curLayers[k]?.fog) {
          seen.add(k);
          toReveal.push(k);
        }
      }
    }
    if (toReveal.length === 0) return;

    updateCellLayers(cur => {
      let changed = false;
      const next = { ...cur };
      for (const k of toReveal) {
        if (!next[k]?.fog) continue;
        changed = true;
        const copy = { ...next[k] };
        delete copy.fog;
        if (copy.difficult || copy.cover || copy.elevation) next[k] = copy;
        else delete next[k];
      }
      return changed ? next : cur;
    }, { syncNow: true });
  }, [explorationCfg, activeMap?.id, cfg.grid, refW, refH, playerCreatures, placements, walls, activeLightSources, illuminatedCellMap, updateCellLayers]);

  // DM Vista PJ: individual dynamic vision & per-PJ memory penumbra for the simulated player
  const previewExploredRef = useRef(new Map());
  const previewSimPlayerId = playerPreview ? (previewPlayerId || playerCreatures[0]?.id || null) : null;
  const previewViewerIds = useMemo(() => {
    if (!playerPreview || !previewSimPlayerId) return null;
    const ids = [previewSimPlayerId];
    for (const c of creatures) {
      if (c && c.id !== previewSimPlayerId && placements[c.id]?.controlledBy === previewSimPlayerId) {
        ids.push(c.id);
      }
    }
    return ids;
  }, [playerPreview, previewSimPlayerId, creatures, placements]);
  const { previewLiveVisibleCells, previewExploredCells } = useMemo(() => {
    if (!playerPreview || !explorationCfg.enabled || !explorationCfg.dynamicVision || cfg.grid.type === 'none' || !previewSimPlayerId) {
      return { previewLiveVisibleCells: null, previewExploredCells: null };
    }
    const vis = new Set();
    const sources = creatures.filter(c => {
      const pos = placements[c.id];
      if (!pos) return false;
      return c.id === previewSimPlayerId || pos.controlledBy === previewSimPlayerId;
    });
    for (const c of sources) {
      const pos = placements[c.id];
      const cells = computeCreatureEffectiveVisibleCells(pos, c, explorationCfg, cfg.grid, refW, refH, walls, illuminatedCellMap);
      cells.forEach(k => vis.add(k));
    }
    const memKey = `${activeMap?.id || ''}::${previewSimPlayerId}::${explorationCfg.resetNonce || 0}`;
    let memSet = previewExploredRef.current.get(memKey);
    if (!memSet) {
      memSet = new Set();
      previewExploredRef.current.set(memKey, memSet);
    }
    vis.forEach(k => memSet.add(k));
    return { previewLiveVisibleCells: vis, previewExploredCells: new Set(memSet) };
  }, [playerPreview, explorationCfg, cfg.grid, previewSimPlayerId, creatures, placements, refW, refH, walls, illuminatedCellMap, activeMap?.id]);
  previewLiveVisibleCellsRef.current = previewLiveVisibleCells;

  const previewSimPlayer = useMemo(() => (
    playerPreview
      ? (playerCreatures.find(p => p.id === (previewPlayerId || playerCreatures[0]?.id)) || playerCreatures[0] || null)
      : null
  ), [playerPreview, playerCreatures, previewPlayerId]);

  const previewFilteredRollLog = useMemo(() => {
    if (!playerPreview) return rollLog;
    return filterRollLogForPlayer(rollLog, previewSimPlayer?.id);
  }, [playerPreview, rollLog, previewSimPlayer?.id]);

  const isPreviewControllable = useCallback((cid) => {
    if (!playerPreview) return true;
    if (!cid) return false;
    const cObj = creatureMap.get(cid);
    if (!cObj) return false;
    if (cObj.type === 'player') return true;
    const simId = previewSimPlayerId || previewPlayerId || playerCreatures[0]?.id || null;
    if (simId && placements[cid]?.controlledBy === simId) return true;
    return false;
  }, [playerPreview, creatureMap, previewSimPlayerId, previewPlayerId, playerCreatures, placements]);

  const handleCenterOnToken = useCallback((creatureId) => {
    const entry = placementsRef.current?.[creatureId];
    if (!entry) return;
    const rawPan = {
      x: Math.round((0.5 - entry.x) * fittedBox.width * zoom),
      y: Math.round((0.5 - entry.y) * fittedBox.height * zoom),
    };
    setPan(mapLocked ? clampLockedPan(rawPan, zoom) : rawPan);
  }, [fittedBox.width, fittedBox.height, zoom, mapLocked, clampLockedPan]);

  const handleCenterOnParty = useCallback(() => {
    const pjs = playerCreatures
      .map(p => placementsRef.current?.[p.id])
      .filter(Boolean);
    if (pjs.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const avgX = pjs.reduce((s, p) => s + (p.x ?? 0.5), 0) / pjs.length;
    const avgY = pjs.reduce((s, p) => s + (p.y ?? 0.5), 0) / pjs.length;
    const nextZoom = Math.max(zoom, 1.15);
    setZoom(nextZoom);
    setPan({
      x: Math.round((0.5 - avgX) * fittedBox.width * nextZoom),
      y: Math.round((0.5 - avgY) * fittedBox.height * nextZoom),
    });
  }, [playerCreatures, fittedBox.width, fittedBox.height, zoom]);

  const handleViewportContextMenu = (e, forcedCreatureId = null, forcedWallId = null) => {
    if (!activeMap) return;
    e.preventDefault();
    e.stopPropagation();
    // Right-click while dragging drops a waypoint (handled in pointerDown); never open menu
    if (draggingToken) return;
    if (placingCreatureId) {
      setPlacingCreatureId(null);
      return;
    }
    if (pendingPhysicalAction) {
      setPendingPhysicalAction(null);
      return;
    }
    if (pendingWeaponAttack) {
      setPendingWeaponAttack(null);
      return;
    }
    if (pendingSpellTarget) {
      if (forcedCreatureId && (pendingSpellTarget.selections?.[forcedCreatureId] || 0) > 0) {
        setPendingSpellTarget(prev => {
          if (!prev) return null;
          const nextSel = { ...(prev.selections || {}) };
          const nextCount = (nextSel[forcedCreatureId] || 0) - 1;
          if (nextCount <= 0) delete nextSel[forcedCreatureId];
          else nextSel[forcedCreatureId] = nextCount;
          return { ...prev, selections: nextSel };
        });
        return;
      }
      setPendingSpellTarget(null);
      return;
    }
    if (pendingSpellAoe) {
      setPendingSpellAoe(null);
      setRuler(null);
      setTool('move');
      return;
    }
    if (ruler && !forcedCreatureId) {
      setRuler(null);
      return;
    }
    // Right-click while any non-default tool is active: if mid-wall chain cut chain, else return to Move mode!
    if (tool !== 'move') {
      if (draftWall) {
        setDraftWall(null);
      } else {
        setTool('move');
        setOpenFlyout(null);
      }
      return;
    }
    if (playerPreview) return;
    const p = clientToNorm(e.clientX, e.clientY);
    const snap = (p && cfg.grid.type !== 'none')
      ? snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1)
      : null;
    const vpRect = viewportRef.current?.getBoundingClientRect();
    const relX = vpRect ? e.clientX - vpRect.left : e.clientX;
    const relY = vpRect ? e.clientY - vpRect.top : e.clientY;
    const menuW = forcedCreatureId ? 268 : forcedWallId ? 248 : 228;
    const menuH = forcedCreatureId ? 395 : forcedWallId ? 260 : 275;
    const x = vpRect ? Math.max(8, Math.min(vpRect.width - menuW - 8, relX)) : relX;
    const y = vpRect ? Math.max(8, Math.min(vpRect.height - menuH - 8, relY)) : relY;
    setOpenMenu(null);
    setOpenFlyout(null);
    setCtxHpInput('');
    setCtxSubmenu(null);
    setContextMenu({
      x,
      y,
      normX: p?.x ?? 0.5,
      normY: p?.y ?? 0.5,
      creatureId: forcedCreatureId,
      wallId: forcedWallId,
      cellK: snap ? cellKey(snap.col, snap.row) : null,
      coord: snap?.coord || '',
    });
  };

  const toggleQuickCellProp = (cellK, prop, value = true) => {
    if (!cellK) return;
    pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
    updateCellLayers(cur => {
      const copy = { ...cur };
      const existing = { ...(copy[cellK] || {}) };
      if (prop === 'clear') {
        delete copy[cellK];
        return copy;
      }
      if (existing[prop] === value) delete existing[prop];
      else existing[prop] = value;
      if (!existing.fog && !existing.difficult && !existing.cover && !existing.elevation) {
        delete copy[cellK];
      } else {
        copy[cellK] = existing;
      }
      return copy;
    }, { syncNow: true });
  };

  const handleViewportPointerDown = (e) => {
    if (contextMenu) setContextMenu(null);
    if (actionMenuCreatureId) setActionMenuCreatureId(null);
    if (openFlyout) setOpenFlyout(null);
    // Fixed-size spell AoE placement (no manual resize — exact spell dimensions)
    if (pendingSpellAoe && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 2) {
        setPendingSpellAoe(null);
        setRuler(null);
        setTool('move');
        return;
      }
      if (e.button === 0) {
        const p = clientToNorm(e.clientX, e.clientY);
        if (!p) return;
        const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
        const cellPx = cfg.grid?.type === 'hex-flat'
          ? (refW / cols / 1.5) * Math.sqrt(3)
          : refW / cols;
        const scaleFt = cfg.grid?.scaleUnit === 'm'
          ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
          : (Number(cfg.grid?.scaleValue) || 5);
        const radiusPx = Math.max(10, (pendingSpellAoe.sizeFt / scaleFt) * cellPx);
        const isDirectional = pendingSpellAoe.areaKind === 'cone' || pendingSpellAoe.areaKind === 'ray';

        // Constrain non-self spell origin by exact grid measureMapDistance (rangeFt) + solid wall LOS from caster
        const constrainTarget = (rawPt) => {
          if (pendingSpellAoe.rangeFt === 0 && pendingSpellAoe.casterPos) {
            return pendingSpellAoe.casterPos;
          }
          if (!pendingSpellAoe.casterPos) return rawPt;
          let pt = rawPt;
          if (pendingSpellAoe.rangeFt != null && pendingSpellAoe.rangeFt > 0) {
            const maxCells = pendingSpellAoe.rangeFt / scaleFt;
            const curDist = measureMapDistance(pendingSpellAoe.casterPos, pt, cfg.grid, refW, refH);
            if (curDist.cells > maxCells) {
              // Binary search along caster -> pt for exact furthest point within maxCells on square/hex grids
              let lo = 0;
              let hi = 1;
              for (let iter = 0; iter < 12; iter += 1) {
                const mid = (lo + hi) / 2;
                const cand = {
                  x: pendingSpellAoe.casterPos.x + (pt.x - pendingSpellAoe.casterPos.x) * mid,
                  y: pendingSpellAoe.casterPos.y + (pt.y - pendingSpellAoe.casterPos.y) * mid,
                };
                if (measureMapDistance(pendingSpellAoe.casterPos, cand, cfg.grid, refW, refH).cells <= maxCells) {
                  lo = mid;
                } else {
                  hi = mid;
                }
              }
              pt = {
                x: pendingSpellAoe.casterPos.x + (pt.x - pendingSpellAoe.casterPos.x) * lo,
                y: pendingSpellAoe.casterPos.y + (pt.y - pendingSpellAoe.casterPos.y) * lo,
              };
            }
          }
          const wallRes = clampPointToFirstWall(pendingSpellAoe.casterPos, pt, walls);
          return wallRes.point;
        };

        if (isDirectional && !pendingSpellAoe.origin) {
          // First click sets origin for cone/line when caster wasn't on the map
          const constrainedOrigin = constrainTarget(p);
          setPendingSpellAoe(prev => (prev ? { ...prev, origin: constrainedOrigin } : null));
          setRuler({
            kind: pendingSpellAoe.areaKind,
            p1: constrainedOrigin,
            p2: { x: constrainedOrigin.x + radiusPx / refW, y: constrainedOrigin.y },
            spellMeta: pendingSpellAoe,
          });
          return;
        }

        const origin = isDirectional ? pendingSpellAoe.origin : constrainTarget(p);
        let p2 = { x: origin.x + radiusPx / refW, y: origin.y };
        if (isDirectional) {
          const dx = (p.x - origin.x) * refW;
          const dy = (p.y - origin.y) * refH;
          const ang = Math.hypot(dx, dy) > 2 ? Math.atan2(dy, dx) : 0;
          p2 = {
            x: origin.x + (Math.cos(ang) * radiusPx) / refW,
            y: origin.y + (Math.sin(ang) * radiusPx) / refH,
          };
        }
        const finalRuler = { kind: pendingSpellAoe.areaKind, p1: origin, p2, spellMeta: pendingSpellAoe };
        setRuler(finalRuler);
        // Spend spell slot + set concentration only upon confirming the cast on the map
        pendingSpellAoe.onConfirmCast?.();
        setPendingSpellAoe(null);
        setTool('move');

        const openAoeResolution = () => {
          if (onOpenAoeModal) {
            const hitCreatures = placedCreatures.filter(c => {
              const pos = placementsRef.current?.[c.id];
              if (!pos) return false;
              if (playerPreview && pos.hidden) return false;
              if (playerPreview && cfg.grid.type !== 'none') {
                const occ = getOccupiedCellKeys(pos.x, pos.y, pos.size || 1, cfg.grid, refW, refH);
                if (previewLiveVisibleCells && occ.length > 0 && !occ.some(k => previewLiveVisibleCells.has(k))) return false;
                if (!previewLiveVisibleCells && occ.length > 0 && occ.every(k => Boolean(cellLayers[k]?.fog))) return false;
              }
              if (!isPointInSpellArea({ x: pos.x, y: pos.y }, finalRuler, cfg.grid, refW, refH)) return false;
              // D&D 5e Total Cover: a solid wall / closed door between the spell's origin (p1) and target blocks the effect
              if (checkPathAgainstWalls([finalRuler.p1, { x: pos.x, y: pos.y }], walls).blocked) return false;
              return true;
            });
            if (hitCreatures.length > 0) {
              const casterObjForLog = (creaturesRef.current || []).find(c => c.id === pendingSpellAoe.casterId) || null;
              onOpenAoeModal(hitCreatures, {
                title: pendingSpellAoe.spellName,
                ability: pendingSpellAoe.saveAbility || 'dex',
                dc: pendingSpellAoe.dc || 14,
                diceExpr: pendingSpellAoe.dice || '',
                damageType: pendingSpellAoe.damageType || '',
                casterName: casterObjForLog?.name || '',
                isPlayerView: playerPreview,
              });
            }
          }
        };

        // Check if any hostile caster within 60 ft can react with Counterspell (only in active turn-based combat!)
        const rawCsCands = ((vttMode === 'play' || playerPreview) && turnIndex >= 0)
          ? findCounterspellCandidates(pendingSpellAoe.casterId, pendingSpellAoe.casterPos)
          : [];
        const csCands = playerPreview
          ? rawCsCands.filter(cand => isPreviewControllable(cand.creature?.id))
          : rawCsCands;
        if (csCands.length > 0) {
          const casterObj = (creaturesRef.current || []).find(c => c.id === pendingSpellAoe.casterId) || null;
          setReactionPrompt({
            kind: 'counterspell',
            caster: casterObj,
            spellName: pendingSpellAoe.spellName,
            spellLevel: Number(pendingSpellAoe.spellLevel) || 0,
            candidates: csCands,
            onAllowSpell: openAoeResolution,
            onCountered: () => setRuler(null),
          });
        } else {
          openAoeResolution();
        }
        return;
      }
    }
    // Map State B Event cell painting (Design mode)
    if (paintingEventId && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 2) {
        setPaintingEventId(null);
        return;
      }
      if (e.button === 0 && cfg.grid?.type !== 'none') {
        const rawPt = clientToNorm(e.clientX, e.clientY);
        if (!rawPt) return;
        const keys = getOccupiedCellKeys(rawPt.x, rawPt.y, 1, cfg.grid, refW, refH);
        if (keys.length === 0) return;
        handleChangeMapState({
          ...mapState,
          events: (mapState.events || []).map(ev => {
            if (ev.id !== paintingEventId) return ev;
            const set = new Set(ev.cells || []);
            const allPresent = keys.every(k => set.has(k));
            for (const k of keys) {
              if (allPresent) set.delete(k);
              else set.add(k);
            }
            return { ...ev, cells: Array.from(set) };
          }),
        });
      }
      return;
    }
    // Barrelmancy: click on map to place selected interactive barrel/prop
    if (placingPropKind && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 2) {
        setPlacingPropKind(null);
        return;
      }
      if (e.button === 0) {
        const rawPt = clientToNorm(e.clientX, e.clientY);
        if (!rawPt) return;
        const pos = (snapEnabled && cfg.grid.type !== 'none')
          ? snapPointToGrid(rawPt.x, rawPt.y, cfg.grid, refW, refH, 1)
          : rawPt;
        const meta = VTT_PROP_MAP.get(placingPropKind) || VTT_PROP_TYPES[0];
        const newProp = {
          id: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          kind: meta.id,
          name: meta.name,
          x: pos.x,
          y: pos.y,
          hp: meta.hp,
          maxHp: meta.hp,
        };
        updateMapProps(cur => [...cur, newProp]);
        const propVerb = meta.interactionKind === 'explosive'
          ? 'detonar'
          : meta.interactionKind === 'container'
            ? 'abrir'
            : meta.interactionKind === 'note'
              ? 'leer'
              : 'interactuar';
        setPortalToast(`${meta.emoji} ${meta.name} colocado (clic para ${propVerb})`);
        setTimeout(() => setPortalToast(''), 2000);
        setPlacingPropKind(null);
      }
      return;
    }

    // BG3 Jump (Saltar): click anywhere on map within STR jump distance (ignores difficult terrain!)
    if (pendingPhysicalAction?.kind === 'jump' && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 2) {
        setPendingPhysicalAction(null);
        return;
      }
      if (e.button === 0) {
        const rawPt = clientToNorm(e.clientX, e.clientY);
        if (!rawPt) return;
        const aid = pendingPhysicalAction.actorId;
        const actorPos = pendingPhysicalAction.actorPos || placements[aid];
        if (!actorPos) return;
        const actorSize = placements[aid]?.size || 1;
        const dest = (snapEnabled && cfg.grid.type !== 'none')
          ? snapPointToGrid(rawPt.x, rawPt.y, cfg.grid, refW, refH, actorSize)
          : rawPt;
        const scaleFt = cfg.grid?.scaleUnit === 'm'
          ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
          : (Number(cfg.grid?.scaleValue) || 5);
        const jumpDistFt = Math.round(measureMapDistance(actorPos, dest, cfg.grid, refW, refH).cells * scaleFt);
        if (jumpDistFt > pendingPhysicalAction.rangeFt + 0.8) {
          setPortalToast(`Salto demasiado largo (máx. ${pendingPhysicalAction.rangeFt} ft)`);
          setTimeout(() => setPortalToast(''), 2000);
          return;
        }
        if (walls.length > 0 && checkPathAgainstWalls([actorPos, dest], walls).blocked) {
          setPortalToast('Hay un muro bloqueando el salto');
          setTimeout(() => setPortalToast(''), 2000);
          return;
        }
        const actorObj = creatureMap.get(aid);
        const enforceJumpCombat = Boolean(playerPreview) && turnIndex >= 0;
        const trackJumpCombat = (vttMode === 'play' || playerPreview) && turnIndex >= 0;
        if (enforceJumpCombat) {
          const curEco = turnEconomy[aid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
          if (curEco.bonus === false) {
            setPortalToast('Sin Acción Adicional disponible para saltar');
            setTimeout(() => setPortalToast(''), 2000);
            return;
          }
          const { remFt: remM } = getCreatureMovementStats(actorObj, curEco, masteryEffectsRef.current?.slowFt?.[aid]);
          if (jumpDistFt > remM + 0.8) {
            setPortalToast(`Movimiento insuficiente para saltar (quedan ${remM} ft)`);
            setTimeout(() => setPortalToast(''), 2200);
            return;
          }
        }
        pushDmUndo({
          kind: 'placements',
          prevPlacements: { ...(placementsRef.current || {}) },
          prevTurnEconomy: cloneTurnEconomy(turnEconomyRef.current),
          touchedIds: [aid],
        });
        updatePlacements(cur => {
          const curEntry = cur[aid];
          if (!curEntry) return cur;
          return { ...cur, [aid]: { ...curEntry, x: dest.x, y: dest.y } };
        }, { touchedIds: [aid] });
        if (trackJumpCombat) {
          setTurnEconomy(prev => {
            const cur = prev[aid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
            return {
              ...prev,
              [aid]: { ...cur, bonus: false, moveUsedFt: (cur.moveUsedFt || 0) + jumpDistFt },
            };
          });
        }
        emitVttVfx({ kind: 'jump_arc', fromPos: actorPos, toPos: dest });
        triggerTokenPulse(aid, 'jump');
        pushFloatingText(aid, `SALTO (${jumpDistFt} ft)`, 'status');
        onSendLogEntry?.({
          id: `jump_${Date.now()}`,
          kind: 'chat',
          name: actorObj?.name || 'DM',
          text: `🦘 **Saltar**: ${actorObj?.name || 'Criatura'} salta **${jumpDistFt} ft**${enforceJumpCombat ? ' (Acción Adicional, ignora terreno difícil)' : ' (Exploración)'}.`,
          ts: Date.now(),
        });
        if (enforceJumpCombat && actorObj) {
          checkOpportunityAttacksOnPath(actorObj, [actorPos, dest], scaleFt);
        }
        setPendingPhysicalAction(null);
      }
      return;
    }

    // Click-to-place mode for an unplaced token
    if (placingCreatureId && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 2) {
        setPlacingCreatureId(null);
        return;
      }
      if (e.button === 0) {
        const p = clientToNorm(e.clientX, e.clientY);
        if (p) {
          placeCreature(placingCreatureId, p);
          setSelectedCreatureId(placingCreatureId);
          setPlacingCreatureId(null);
        }
        return;
      }
    }
    // Drawing a Skill Check Zone (circle, rect, freehand)
    if (drawingCheckZone && e.button === 0 && activeMap) {
      e.preventDefault();
      e.stopPropagation();
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        setCheckZoneDrag({ startX: p.x, startY: p.y, curX: p.x, curY: p.y, points: [p] });
      }
      return;
    }
    // Alt + left-click (or Ping tool) anywhere on the map sends a shared Ping
    if (e.button === 0 && (e.altKey || isPingTool) && activeMap) {
      e.preventDefault();
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const ping = { id: `ping_${Date.now()}`, x: p.x, y: p.y, color: '#facc15', name: 'DM', ts: Date.now() };
      lastRemotePingIdRef.current = ping.id;
      showPingLocal(ping);
      if (isThisMapLive && onSendBoardPing) onSendBoardPing(ping);
      return;
    }
    // Right-click while dragging a token drops a Waypoint corner
    if (e.button === 2 && draggingToken) {
      e.preventDefault();
      setDraggingToken(prev => {
        if (!prev) return null;
        const pt = { x: prev.curX, y: prev.curY };
        const wps = prev.waypoints || [];
        const last = wps.length > 0 ? wps[wps.length - 1] : { x: prev.startX, y: prev.startY };
        if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return prev;
        return { ...prev, moved: true, waypoints: [...wps, pt] };
      });
      return;
    }
    // Right-click with any active tool: if drawing a wall chain cut chain first; otherwise return to Move mode
    if (e.button === 2 && tool !== 'move') {
      e.preventDefault();
      e.stopPropagation();
      if (draftWall) {
        setDraftWall(null);
      } else {
        setTool('move');
        setOpenFlyout(null);
      }
      return;
    }
    // Allow middle-button pan or Space+drag pan even when locked
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      return;
    }
    if (e.button !== 0) return;
    // Picking spawn point in destination scene for a Portal pin
    if (pickingSpawnForPin) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const { sourceMapId, pinDraft } = pickingSpawnForPin;
      setPickingSpawnForPin(null);
      setSelectedMapId(sourceMapId);
      setEditingPin({ ...pinDraft, spawnX: p.x, spawnY: p.y });
      return;
    }
    // Placing a new Interactive Pin in Design mode
    if (vttMode === 'design' && tool === 'pin') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      setEditingPin({ x: p.x, y: p.y, kind: 'portal', icon: 'ph-door-open' });
      return;
    }
    if (isWallDrawTool) {
      const rawP = clientToNorm(e.clientX, e.clientY);
      if (!rawP) return;
      const pt = (wallSnapToVertex && !e.shiftKey && cfg.grid.type !== 'none')
        ? snapPointToGridVertex(rawP.x, rawP.y, cfg.grid, refW, refH)
        : rawP;
      if (!draftWall) {
        setDraftWall({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, kind: tool });
      } else {
        const len = Math.hypot(pt.x - draftWall.x1, pt.y - draftWall.y1);
        if (len > 0.004) {
          const newWall = {
            id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            x1: draftWall.x1,
            y1: draftWall.y1,
            x2: pt.x,
            y2: pt.y,
            kind: tool,
            open: false,
            ...(tool === 'climbable' && climbDc > 0 ? { dc: climbDc } : {}),
          };
          pushDmUndo({ kind: 'walls', prevWalls: [...(wallsRef.current || [])] });
          updateWalls(
            cur => (tool === 'door' ? carveWallsForDoor(cur, newWall) : [...cur, newWall]),
            { syncNow: true }
          );
        }
        // Doors are single segments; walls & climbables chain continuously
        if (tool === 'door') {
          setDraftWall(null);
        } else {
          setDraftWall({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, kind: tool });
        }
      }
      return;
    }
    if (tool === 'wall-eraser') {
      return;
    }
    if (isAreaTool) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setRuler({ kind: tool, p1: p, p2: p });
      panDragRef.current = { kind: 'area' };
    } else if (isBrushTool) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p || cfg.grid.type === 'none') return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      let paintMode = 'add';
      if (tool === 'eraser' || e.shiftKey || brushMode === 'erase') {
        paintMode = 'remove';
      } else if (brushMode === 'paint') {
        paintMode = 'add';
      } else {
        const snap = snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, 1);
        const curCell = cellLayersRef.current[cellKey(snap.col, snap.row)] || {};
        let alreadyHas = false;
        if (tool === 'fog') alreadyHas = Boolean(curCell.fog);
        else if (tool === 'difficult') alreadyHas = Boolean(curCell.difficult);
        else if (tool === 'cover-half') alreadyHas = curCell.cover === 'half';
        else if (tool === 'cover-three') alreadyHas = curCell.cover === 'three-quarters';
        else if (tool === 'elevation') alreadyHas = curCell.elevation === elevationValue;
        paintMode = alreadyHas ? 'remove' : 'add';
      }
      pushDmUndo({ kind: 'layers', prevLayers: { ...(cellLayersRef.current || {}) } });
      if (brushShape === 'rect') {
        setBrushRect({ p1: p, p2: p, paintMode });
        panDragRef.current = { kind: 'brush-rect', paintMode, startNorm: p };
      } else {
        panDragRef.current = { kind: 'brush', paintMode, lastNorm: p };
        applyBrushAtNorm(p, paintMode, false);
      }
    } else if (tool === 'move' && !playerPreview && !quickDrawOpen && !placingLight) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        panDragRef.current = { kind: 'marquee', startNorm: p, additive: e.shiftKey };
        setMarqueeBox({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
        if (!e.shiftKey) setSelectedCreatureId(null);
      }
    } else if (!mapLocked) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      panDragRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origPan: { ...pan } };
      setSelectedCreatureId(null);
    } else {
      setSelectedCreatureId(null);
    }
  };

  const handleViewportPointerMove = (e) => {
    // Live BG3 parabolic Jump (Saltar) hover preview
    if (pendingPhysicalAction?.kind === 'jump' && activeMap) {
      const rawPt = clientToNorm(e.clientX, e.clientY);
      if (rawPt) {
        const actorSize = placements[pendingPhysicalAction.actorId]?.size || 1;
        const snapped = (snapEnabled && cfg.grid.type !== 'none')
          ? snapPointToGrid(rawPt.x, rawPt.y, cfg.grid, refW, refH, actorSize)
          : rawPt;
        setPendingPhysicalAction(prev => (prev && prev.kind === 'jump' ? { ...prev, hoverPt: { x: snapped.x, y: snapped.y } } : prev));
      }
      return;
    }

    // Live fixed-size spell AoE hover preview (no resize — exact spell dimensions)
    if (pendingSpellAoe && activeMap) {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
        const cellPx = cfg.grid?.type === 'hex-flat'
          ? (refW / cols / 1.5) * Math.sqrt(3)
          : refW / cols;
        const scaleFt = cfg.grid?.scaleUnit === 'm'
          ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
          : (Number(cfg.grid?.scaleValue) || 5);
        const radiusPx = Math.max(10, (pendingSpellAoe.sizeFt / scaleFt) * cellPx);
        const isDirectional = pendingSpellAoe.areaKind === 'cone' || pendingSpellAoe.areaKind === 'ray';
        if (isDirectional && pendingSpellAoe.origin) {
          const origin = pendingSpellAoe.origin;
          const dx = (p.x - origin.x) * refW;
          const dy = (p.y - origin.y) * refH;
          const ang = Math.hypot(dx, dy) > 2 ? Math.atan2(dy, dx) : 0;
          setRuler({
            kind: pendingSpellAoe.areaKind,
            p1: origin,
            p2: {
              x: origin.x + (Math.cos(ang) * radiusPx) / refW,
              y: origin.y + (Math.sin(ang) * radiusPx) / refH,
            },
            spellMeta: pendingSpellAoe,
          });
        } else {
          let targetPt = p;
          if (pendingSpellAoe.rangeFt === 0 && pendingSpellAoe.casterPos) {
            targetPt = pendingSpellAoe.casterPos;
          } else if (pendingSpellAoe.casterPos) {
            if (pendingSpellAoe.rangeFt != null && pendingSpellAoe.rangeFt > 0) {
              const maxCells = pendingSpellAoe.rangeFt / scaleFt;
              if (measureMapDistance(pendingSpellAoe.casterPos, targetPt, cfg.grid, refW, refH).cells > maxCells) {
                let lo = 0;
                let hi = 1;
                for (let iter = 0; iter < 12; iter += 1) {
                  const mid = (lo + hi) / 2;
                  const cand = {
                    x: pendingSpellAoe.casterPos.x + (targetPt.x - pendingSpellAoe.casterPos.x) * mid,
                    y: pendingSpellAoe.casterPos.y + (targetPt.y - pendingSpellAoe.casterPos.y) * mid,
                  };
                  if (measureMapDistance(pendingSpellAoe.casterPos, cand, cfg.grid, refW, refH).cells <= maxCells) {
                    lo = mid;
                  } else {
                    hi = mid;
                  }
                }
                targetPt = {
                  x: pendingSpellAoe.casterPos.x + (targetPt.x - pendingSpellAoe.casterPos.x) * lo,
                  y: pendingSpellAoe.casterPos.y + (targetPt.y - pendingSpellAoe.casterPos.y) * lo,
                };
              }
            }
            targetPt = clampPointToFirstWall(pendingSpellAoe.casterPos, targetPt, walls).point;
          }
          setRuler({
            kind: pendingSpellAoe.areaKind,
            p1: targetPt,
            p2: { x: targetPt.x + radiusPx / refW, y: targetPt.y },
            spellMeta: pendingSpellAoe,
          });
        }
      }
      return;
    }
    if (draftWall && isWallDrawTool) {
      const rawP = clientToNorm(e.clientX, e.clientY);
      if (rawP) {
        const pt = (wallSnapToVertex && !e.shiftKey && cfg.grid.type !== 'none')
          ? snapPointToGridVertex(rawP.x, rawP.y, cfg.grid, refW, refH)
          : rawP;
        setDraftWall(prev => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
      }
    }
    if (draggingToken) {
      const distPx = Math.hypot(e.clientX - draggingToken.startClientX, e.clientY - draggingToken.startClientY);
      if (!draggingToken.moved && distPx < 5) return;
      const p = clientToNorm(e.clientX, e.clientY);
      if (!p) return;
      const snapped = snapEnabled && cfg.grid.type !== 'none'
        ? snapPointToGrid(p.x, p.y, cfg.grid, refW, refH, draggingToken.size)
        : { x: p.x, y: p.y };
      setDraggingToken(prev => prev ? {
        ...prev,
        moved: true,
        rawX: p.x,
        rawY: p.y,
        curX: snapped.x,
        curY: snapped.y,
      } : null);
      return;
    }
    const d = panDragRef.current;
    if (!d) return;
    if (d.kind === 'marquee') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setMarqueeBox(prev => (prev ? { ...prev, x2: p.x, y2: p.y } : null));
    } else if (d.kind === 'pan') {
      const nextPan = {
        x: d.origPan.x + (e.clientX - d.startX),
        y: d.origPan.y + (e.clientY - d.startY),
      };
      setPan(mapLocked ? clampLockedPan(nextPan, zoom) : nextPan);
    } else if (d.kind === 'area') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        if (d.fixedRadiusPx) {
          setRuler(prev => {
            if (!prev) return null;
            // For sphere/cube, dragging repositions the center while keeping exact spell size;
            // for cone/line, dragging rotates the aim direction while keeping exact spell length.
            if (d.fixedShape === 'circle' || d.fixedShape === 'cube') {
              return { ...prev, p1: p, p2: { x: p.x + d.fixedRadiusPx / refW, y: p.y } };
            }
            const dx = (p.x - prev.p1.x) * refW;
            const dy = (p.y - prev.p1.y) * refH;
            const ang = Math.hypot(dx, dy) > 2 ? Math.atan2(dy, dx) : 0;
            return {
              ...prev,
              p2: {
                x: prev.p1.x + (Math.cos(ang) * d.fixedRadiusPx) / refW,
                y: prev.p1.y + (Math.sin(ang) * d.fixedRadiusPx) / refH,
              },
            };
          });
        } else {
          setRuler(prev => (prev ? { ...prev, p2: p } : null));
        }
      }
    } else if (d.kind === 'brush') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) {
        applyBrushAtNorm(p, d.paintMode, false, d.lastNorm || null);
        d.lastNorm = p;
      }
    } else if (d.kind === 'brush-rect') {
      const p = clientToNorm(e.clientX, e.clientY);
      if (p) setBrushRect(prev => (prev ? { ...prev, p2: p } : null));
    }
  };

  const areCreaturesHostile = useCallback((a, b) => {
    if (!a || !b || a.id === b.id) return false;
    const nodeA = getCreatureDiplomacyNode(a, placementsRef.current);
    const nodeB = getCreatureDiplomacyNode(b, placementsRef.current);
    return getFactionRelation(factionRelations, nodeA, nodeB) === 'hostile';
  }, [factionRelations]);

  const isCreatureIncapacitated = useCallback((c) => {
    if (!c || (c.currentHp ?? 1) <= 0) return true;
    const conds = Array.isArray(c.conditions) ? c.conditions : [];
    return conds.some(k => ['Inconsciente', 'Paralizado', 'Aturdido', 'Petrificado'].includes(k));
  }, []);

  const getBestMeleeWeapon = useCallback((c) => {
    const list = Array.isArray(c?.weapons) ? c.weapons.filter(w => w && w.name) : [];
    const melee = list.find(w => {
      const r = parseWeaponRangeFt(w);
      return !r.isRanged && (r.normalFt || 5) <= 10;
    });
    if (melee) return melee;
    const rawStr = Number(c?.stats?.str);
    const strMod = Number.isFinite(rawStr) ? Math.floor((rawStr - 10) / 2) : 0;
    const prof = Number(c?.profBonus) || PROF_BONUS[Math.max(1, Math.min(20, Number(c?.characterLevel) || 1))] || 2;
    const hitBonus = strMod + prof;
    const dmgVal = Math.max(1, 1 + strMod);
    return {
      name: 'Ataque desarmado',
      hit: hitBonus >= 0 ? `+${hitBonus}` : `${hitBonus}`,
      dmg: `${dmgVal} Contundente`,
      range: '5 ft',
    };
  }, []);

  const checkOpportunityAttacksOnPath = useCallback((moverObj, pathPts, scaleFt) => {
    if (!moverObj || !Array.isArray(pathPts) || pathPts.length < 2) return;
    const liveEco = turnEconomyRef.current || turnEconomy;
    if (liveEco[moverObj.id]?.disengaged) return;
    const oaCandidates = [];
    for (const w of (creaturesRef.current || [])) {
      if (!w || w.id === moverObj.id) continue;
      const wPos = placementsRef.current?.[w.id];
      if (!wPos || wPos.hidden) continue;
      if (!areCreaturesHostile(moverObj, w)) continue;
      if (isCreatureIncapacitated(w)) continue;
      if (liveEco[w.id]?.reaction === false) continue;
      const meleeWeapon = getBestMeleeWeapon(w);
      const reachFt = Math.min(10, Math.max(5, parseWeaponRangeFt(meleeWeapon).normalFt || 5));
      let leftReach = false;
      for (let i = 0; i < pathPts.length - 1; i++) {
        const dFromFt = measureMapDistance(pathPts[i], wPos, cfg.grid, refW, refH).cells * scaleFt;
        const dToFt = measureMapDistance(pathPts[i + 1], wPos, cfg.grid, refW, refH).cells * scaleFt;
        if (dFromFt <= reachFt + 0.8 && dToFt > reachFt + 0.8) {
          leftReach = true;
          break;
        }
      }
      if (leftReach) {
        oaCandidates.push({ creature: w, weapon: meleeWeapon });
      }
    }
    const oaFiltered = playerPreview
      ? oaCandidates.filter(cand => isPreviewControllable(cand.creature?.id))
      : oaCandidates;
    if (oaFiltered.length > 0) {
      setReactionPrompt({
        kind: 'opportunity_attack',
        mover: moverObj,
        candidates: oaFiltered,
      });
    }
  }, [turnEconomy, cfg.grid, refW, refH, playerPreview, isPreviewControllable, areCreaturesHostile]);

  const handleViewportPointerUp = () => {
    if (draggingToken) {
      const { creatureId, curX, curY, moved } = draggingToken;
      if (moved) {
        const rawPts = [
          { x: draggingToken.startX, y: draggingToken.startY },
          ...(draggingToken.waypoints || []),
          { x: curX, y: curY },
        ];
        let effectivePts = rawPts;
        if ((vttMode === 'play' || playerPreview) && walls.length > 0) {
          const directCheck = checkPathAgainstWalls(rawPts, walls);
          if (directCheck.blocked) {
            const detour = (cfg.grid.type !== 'none' && (!draggingToken.waypoints || draggingToken.waypoints.length === 0))
              ? findPathAroundWalls(
                  rawPts[0],
                  rawPts[rawPts.length - 1],
                  cfg.grid,
                  refW,
                  refH,
                  cellLayers,
                  walls,
                  draggingToken.size || 1
                )
              : null;
            if (!detour || !detour.found || !Array.isArray(detour.path) || detour.path.length < 2) {
              setPortalToast('Movimiento bloqueado por un muro');
              setTimeout(() => setPortalToast(''), 2000);
              setDraggingToken(null);
              return;
            }
            effectivePts = detour.path;
          }
        }
        const origLead = placementsRef.current?.[creatureId];
        const moveSquad = multiSelectedIds.length > 1 && multiSelectedIds.includes(creatureId) && origLead;
        const moverObj = (creaturesRef.current || []).find(c => c.id === creatureId);
        const enforceCombatMove = Boolean(playerPreview) && turnIndex >= 0 && cfg.grid?.type !== 'none';
        const scaleFt = cfg.grid?.scaleUnit === 'm'
          ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
          : (Number(cfg.grid?.scaleValue) || 5);
        const mRes = measureWaypointPathWithTerrain(effectivePts, cfg.grid, refW, refH, cellLayers, draggingToken.size || 1);
        const movedFeet = Math.round((mRes?.effectiveCells ?? mRes?.cells ?? 0) * scaleFt);
        if (enforceCombatMove && !moveSquad) {
          const { remFt } = getCreatureMovementStats(moverObj, turnEconomyRef.current?.[creatureId], masteryEffectsRef.current?.slowFt?.[creatureId]);
          if (remFt <= 0 || movedFeet > remFt + 0.5) {
            setPortalToast(
              remFt <= 0
                ? (playerPreview
                  ? 'Sin movimiento restante (0 ft). Usa Correr o espera a que el DM te otorgue pies extra.'
                  : 'Sin movimiento restante (0 ft). Usa +ft en la barra de turno para otorgar pies extra o activa Correr.')
                : `Movimiento insuficiente: ${movedFeet} ft (solo quedan ${remFt} ft).`
            );
            setTimeout(() => setPortalToast(''), 2800);
            pushFloatingText(creatureId, 'SIN MOVIMIENTO', 'miss');
            setDraggingToken(null);
            return;
          }
        }
        const dx = moveSquad ? curX - origLead.x : 0;
        const dy = moveSquad ? curY - origLead.y : 0;
        const touched = moveSquad ? [...multiSelectedIds] : [creatureId];
        pushDmUndo({
          kind: 'placements',
          prevPlacements: { ...(placementsRef.current || {}) },
          prevTurnEconomy: cloneTurnEconomy(turnEconomyRef.current),
          touchedIds: touched,
        });
        updatePlacements(cur => {
          const next = { ...cur };
          if (moveSquad) {
            for (const sid of multiSelectedIds) {
              const entry = next[sid];
              if (!entry) continue;
              next[sid] = {
                ...entry,
                x: Math.max(0.02, Math.min(0.98, entry.x + dx)),
                y: Math.max(0.02, Math.min(0.98, entry.y + dy)),
              };
            }
          } else {
            const entry = next[creatureId];
            if (!entry) return cur;
            next[creatureId] = { ...entry, x: curX, y: curY };
          }
          return next;
        }, { touchedIds: touched });
        // Deduct moved distance & check AoO ONLY during active turn-based combat (free exploration otherwise!)
        if (vttMode === 'play' || playerPreview) {
          emitVttVfx({ kind: 'move_trail', points: effectivePts, color: '#facc15' });
          if (turnIndex >= 0) {
            if (movedFeet > 0) {
              setTurnEconomy(prev => {
                const cur = prev[creatureId] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false };
                return { ...prev, [creatureId]: { ...cur, moveUsedFt: (cur.moveUsedFt || 0) + movedFeet } };
              });
            }

            // BG3 Opportunity Attack Reaction check (leaving melee reach of visible hostile creature without Disengage)
            if (moverObj && movedFeet > 0) {
              checkOpportunityAttacksOnPath(moverObj, effectivePts, scaleFt);
            }
          }
        }
      } else {
        // Clean single-click (no drag): toggle Expedition 33 floating action menu beside token
        // In Vista PJ simulation, allow opening action menu for the active turn creature, the simulated PJ, or their controlled summons
      if (playerPreview) {
        if (isPreviewControllable(creatureId)) {
          setActionMenuCreatureId(prev => (prev === creatureId ? null : creatureId));
        }
      } else {
        setActionMenuCreatureId(prev => (prev === creatureId ? null : creatureId));
      }
      }
      setDraggingToken(null);
    }
    if (panDragRef.current?.kind === 'brush' && isThisMapLive && onSyncBoardLayers) {
      onSyncBoardLayers(cellLayersRef.current);
    }
    if (panDragRef.current?.kind === 'marquee' && marqueeBox) {
      const minX = Math.min(marqueeBox.x1, marqueeBox.x2);
      const maxX = Math.max(marqueeBox.x1, marqueeBox.x2);
      const minY = Math.min(marqueeBox.y1, marqueeBox.y2);
      const maxY = Math.max(marqueeBox.y1, marqueeBox.y2);
      const isTiny = Math.hypot((maxX - minX) * refW, (maxY - minY) * refH) < 6;
      if (!isTiny) {
        const hit = [];
        const curPlacements = placementsRef.current || {};
        for (const c of creaturesRef.current || []) {
          const pl = curPlacements[c.id];
          if (!pl || typeof pl.x !== 'number' || typeof pl.y !== 'number') continue;
          if (pl.x >= minX && pl.x <= maxX && pl.y >= minY && pl.y <= maxY) hit.push(c.id);
        }
        setMultiSelectedIds(prev => (panDragRef.current?.additive ? Array.from(new Set([...prev, ...hit])) : hit));
        if (hit.length > 0) setMultiSelectOpen(true);
      } else if (!panDragRef.current?.additive) {
        setMultiSelectedIds([]);
      }
      setMarqueeBox(null);
    }
    if (panDragRef.current?.kind === 'brush-rect' && brushRect) {
      const keys = getRectCellKeys(brushRect.p1, brushRect.p2, cfg.grid, refW, refH);
      applyBrushToKeys(keys, brushRect.paintMode, true);
      setBrushRect(null);
    }
    panDragRef.current = null;
  };

  const checkSpellTargetValidity = useCallback((creatureId, targetState) => {
    if (!targetState) return { valid: true };
    const pos = placements[creatureId];
    if (!pos) return { valid: false, reason: 'No está en el mapa' };
    if (targetState.casterPos) {
      if (targetState.rangeFt != null && targetState.rangeFt > 0) {
        const scaleFt = cfg.grid?.scaleUnit === 'm'
          ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
          : (Number(cfg.grid?.scaleValue) || 5);
        const maxCells = targetState.rangeFt / scaleFt;
        const dist = measureMapDistance(targetState.casterPos, pos, cfg.grid, refW, refH);
        if (dist.cells > maxCells + 0.15) {
          return { valid: false, reason: `Fuera de alcance (máx. ${targetState.rangeLabel || `${targetState.rangeFt} ft`})` };
        }
      }
      if (!targetState.ignoreWalls && walls.length > 0 && creatureId !== targetState.casterId) {
        if (checkPathAgainstWalls([targetState.casterPos, pos], walls).blocked) {
          return { valid: false, reason: 'Bloqueado por un muro' };
        }
      }
    }
    return { valid: true };
  }, [placements, cfg.grid, refW, refH, walls]);

  const findCounterspellCandidates = useCallback((casterId, casterPos) => {
    if (!casterId || !casterPos) return [];
    const list = creaturesRef.current || [];
    const casterObj = list.find(c => c.id === casterId);
    if (!casterObj) return [];
    const scaleFt = cfg.grid?.scaleUnit === 'm'
      ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
      : (Number(cfg.grid?.scaleValue) || 5);
    const out = [];
    for (const c of list) {
      if (!c || c.id === casterId) continue;
      if (!areCreaturesHostile(casterObj, c)) continue;
      if (isCreatureIncapacitated(c)) continue;
      if (turnEconomy[c.id]?.reaction === false) continue;
      const hasCs = (Array.isArray(c.spells) ? c.spells : []).some(s => /contrahechizo|counterspell/i.test(String(s)));
      if (!hasCs) continue;
      const slots = getCounterspellSlots(c);
      if (slots.length === 0) continue;
      const pos = placementsRef.current?.[c.id];
      if (!pos) continue;
      const distFt = measureMapDistance(casterPos, pos, cfg.grid, refW, refH).cells * scaleFt;
      if (distFt > 60.8) continue;
      if (walls.length > 0 && checkPathAgainstWalls([casterPos, pos], walls).blocked) continue;
      out.push({ creature: c, slots });
    }
    return out;
  }, [areCreaturesHostile, isCreatureIncapacitated, turnEconomy, cfg.grid, refW, refH, walls]);

  const confirmPendingSpellTarget = useCallback((targetState, finalSelections) => {
    if (!targetState) return;
    const list = creaturesRef.current || [];
    const entries = Object.entries(finalSelections || {})
      .filter(([, count]) => count > 0)
      .map(([id, count]) => ({ creature: list.find(c => c.id === id), count }))
      .filter(t => Boolean(t.creature));
    if (entries.length === 0) return;

    // Spend spell slot + set concentration upon confirming targets
    targetState.onConfirmCast?.();
    setPendingSpellTarget(null);

    const openTargetResolution = () => {
      if (targetState.isSave && !targetState.isAttack && !targetState.isHealing && onOpenAoeModal) {
        onOpenAoeModal(entries.map(t => t.creature), {
          title: targetState.spellName,
          ability: targetState.saveAbility || 'dex',
          dc: targetState.dc || 14,
          diceExpr: targetState.perHitDice || '',
          damageType: targetState.damageType || '',
          casterName: targetState.casterName || '',
          isPlayerView: playerPreview,
        });
        return;
      }
      setSpellTargetModalConfig({
        ...targetState,
        targets: entries,
      });
    };

    const rawCsCands = ((vttMode === 'play' || playerPreview) && turnIndex >= 0)
      ? findCounterspellCandidates(targetState.casterId, targetState.casterPos)
      : [];
    const csCands = playerPreview
      ? rawCsCands.filter(cand => isPreviewControllable(cand.creature?.id))
      : rawCsCands;
    if (csCands.length > 0) {
      const casterObj = list.find(c => c.id === targetState.casterId) || null;
      setReactionPrompt({
        kind: 'counterspell',
        caster: casterObj,
        spellName: targetState.spellName,
        spellLevel: Number(targetState.spellLevel) || 0,
        candidates: csCands,
        onAllowSpell: openTargetResolution,
        onCountered: () => {},
      });
      return;
    }

    openTargetResolution();
  }, [onOpenAoeModal, vttMode, playerPreview, turnIndex, findCounterspellCandidates]);

  const computeWeaponApproachPlan = useCallback((targetId, attackState) => {
    if (!attackState || !targetId || targetId === attackState.attackerId) return null;
    const targetPos = placements[targetId];
    const attackerPos = attackState.attackerPos;
    if (!targetPos || !attackerPos) return null;

    const scaleFt = cfg.grid?.scaleUnit === 'm'
      ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
      : (Number(cfg.grid?.scaleValue) || 5);
    const { normalFt, longFt } = attackState.rangeInfo;
    const dist = measureMapDistance(attackerPos, targetPos, cfg.grid, refW, refH);
    const distFt = dist.cells * scaleFt;
    const blockedByWall = walls.length > 0 && checkPathAgainstWalls([attackerPos, targetPos], walls).blocked;

    // Already within weapon range & clear LOS
    if (distFt <= longFt + 0.5 && !blockedByWall) {
      return {
        inRange: true,
        needsMove: false,
        unreachable: false,
        longRangeDisadvantage: distFt > normalFt + 0.5,
        path: [attackerPos, targetPos],
        dest: attackerPos,
        moveFt: 0,
        withinSpeed: true,
      };
    }

    // Out of range or behind wall → BG3 Auto-Approach Path Proposal!
    const attackerSize = attackerPos.size || 1;
    const pathRes = findPathAroundWalls(
      attackerPos,
      targetPos,
      cfg.grid,
      refW,
      refH,
      cellLayers,
      walls,
      attackerSize
    );
    if (!pathRes.found || !Array.isArray(pathRes.path) || pathRes.path.length < 2) {
      return { inRange: false, needsMove: true, unreachable: true };
    }

    // Find the earliest cell along path that is within normal weapon reach & has clear LOS to target
    let stopIdx = pathRes.path.length - 2; // default: adjacent cell right before target
    for (let i = 1; i < pathRes.path.length - 1; i++) {
      const pt = pathRes.path[i];
      const dToTargetFt = measureMapDistance(pt, targetPos, cfg.grid, refW, refH).cells * scaleFt;
      if (dToTargetFt <= normalFt + 0.5) {
        const wallBlocked = walls.length > 0 && checkPathAgainstWalls([pt, targetPos], walls).blocked;
        if (!wallBlocked) {
          stopIdx = i;
          break;
        }
      }
    }

    const approachPath = pathRes.path.slice(0, stopIdx + 1);
    const dest = approachPath[approachPath.length - 1];
    const moveMeasure = measureWaypointPathWithTerrain(approachPath, cfg.grid, refW, refH, cellLayers, attackerSize);
    const moveFt = Math.round((moveMeasure?.effectiveCells ?? moveMeasure?.cells ?? (approachPath.length - 1)) * scaleFt);
    const withinSpeed = moveFt <= (attackState.speedFt || 30);

    return {
      inRange: false,
      needsMove: true,
      unreachable: false,
      longRangeDisadvantage: false,
      path: approachPath,
      dest,
      moveFt,
      withinSpeed,
    };
  }, [placements, cfg.grid, refW, refH, walls, cellLayers]);

  const handleTokenPointerDown = (e, creatureId) => {
    if (pendingPhysicalAction) {
      if (pendingPhysicalAction.kind === 'jump') {
        e.stopPropagation();
        e.preventDefault();
        setPortalToast(`Haz clic en una casilla vacía dentro del anillo azul (máx. ${pendingPhysicalAction.rangeFt} ft)`);
        setTimeout(() => setPortalToast(''), 2000);
        return;
      }
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      const actorId = pendingPhysicalAction.actorId;
      const actorPos = pendingPhysicalAction.actorPos;
      const targetPos = placements[creatureId];
      if (!targetPos || !actorPos) return;
      if ((pendingPhysicalAction.kind === 'shove' || pendingPhysicalAction.kind === 'help') && creatureId === actorId) return;

      const scaleFt = cfg.grid?.scaleUnit === 'm'
        ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
        : (Number(cfg.grid?.scaleValue) || 5);
      const actorSize = Math.max(1, Number(actorPos.size) || 1);
      const targetSize = Math.max(1, Number(targetPos.size) || 1);
      const rawCells = measureMapDistance(actorPos, targetPos, cfg.grid, refW, refH).cells;
      const footprintPadCells = ((actorSize - 1) + (targetSize - 1)) * 0.5;
      const distFt = Math.max(0, rawCells - footprintPadCells) * scaleFt;
      if (distFt > pendingPhysicalAction.rangeFt + 0.85) {
        setPortalToast(`Fuera de alcance (máx. ${pendingPhysicalAction.rangeFt} ft)`);
        setTimeout(() => setPortalToast(''), 2000);
        return;
      }
      if (creatureId !== actorId && walls.length > 0 && checkPathAgainstWalls([actorPos, targetPos], walls).blocked) {
        setPortalToast('Bloqueado por un muro');
        setTimeout(() => setPortalToast(''), 2000);
        return;
      }

      const actorObj = (creaturesRef.current || []).find(c => c.id === actorId);
      const targetObj = (creaturesRef.current || []).find(c => c.id === creatureId);
      if (!actorObj || !targetObj) return;

      if (pendingPhysicalAction.kind === 'shove') {
        setShoveModalState({ attacker: actorObj, target: targetObj });
        setPendingPhysicalAction(null);
        return;
      }

      if (pendingPhysicalAction.kind === 'help') {
        setTurnEconomy(prev => {
          const cur = prev[actorId] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
          // D&D 2024: Healing Potion uses Bonus Action (falls back to Action if Bonus is spent)
          if (cur.bonus !== false) return { ...prev, [actorId]: { ...cur, bonus: false } };
          return { ...prev, [actorId]: { ...cur, action: false } };
        });
        const isTargetDown = Number(targetObj.currentHp ?? 1) <= 0;
        if (isTargetDown) {
          combatActions?.onApplyHpChange?.(creatureId, false, 1);
          combatActions?.onUpdate?.(creatureId, { deathSaves: { successes: 0, failures: 0 } });
          emitVttVfx({ kind: 'heal', targetId: creatureId });
          pushFloatingText(creatureId, 'AYUDA · +1 PG', 'heal');
          onSendLogEntry?.({
            id: `help_${Date.now()}`,
            kind: 'chat',
            name: actorObj.name || 'DM',
            text: `🤝 **Ayudar**: ${actorObj.name} socorre a **${targetObj.name}** y lo reanima con **1 PG**.`,
            ts: Date.now(),
          });
        } else {
          grantHelpBuff(creatureId, actorObj);
          emitVttVfx({ kind: 'shield', targetId: creatureId, color: '#facc15' });
          pushFloatingText(creatureId, 'AYUDA · VENTAJA', 'status');
          onSendLogEntry?.({
            id: `help_${Date.now()}`,
            kind: 'chat',
            name: actorObj.name || 'DM',
            text: `🤝 **Ayudar**: ${actorObj.name} asiste a **${targetObj.name}** (Ventaja activa en su próximo ataque: 2d20).`,
            ts: Date.now(),
          });
        }
        setPendingPhysicalAction(null);
        return;
      }

      if (pendingPhysicalAction.kind === 'throw_potion') {
        const pot = pendingPhysicalAction.potionItem;
        if (pot?.id && combatActions?.onUpdateItem) {
          const curQ = Number(pot.quantity) || 1;
          combatActions.onUpdateItem(actorId, pot.id, 'quantity', Math.max(0, curQ - 1));
        }
        setTurnEconomy(prev => {
          const cur = prev[actorId] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
          // D&D 2024: Healing Potion uses Bonus Action (falls back to Action if Bonus is spent)
          if (cur.bonus !== false) return { ...prev, [actorId]: { ...cur, bonus: false } };
          return { ...prev, [actorId]: { ...cur, action: false } };
        });
        setSpellTargetModalConfig({
          spellName: pot?.name ? `Lanzar ${pot.name}` : 'Lanzar Poción de Curación',
          casterName: actorObj.name || '',
          targets: [{ creature: targetObj, count: 1 }],
          mode: 'single',
          isHealing: true,
          isAttack: false,
          autoHit: true,
          perHitDice: pendingPhysicalAction.diceExpr || '2d4+2',
          damageType: 'Curación',
        });
        setPendingPhysicalAction(null);
        return;
      }
    }
    if (pendingWeaponAttack) {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      if (creatureId === pendingWeaponAttack.attackerId) return;
      const plan = computeWeaponApproachPlan(creatureId, pendingWeaponAttack);
      if (!plan || plan.unreachable) {
        setPortalToast('No hay ruta accesible hasta este objetivo');
        setTimeout(() => setPortalToast(''), 2000);
        return;
      }
      const attackerObj = (creaturesRef.current || []).find(c => c.id === pendingWeaponAttack.attackerId);
      const targetObj = (creaturesRef.current || []).find(c => c.id === creatureId);
      if (!attackerObj || !targetObj) return;

      // If out of reach, validate remaining movement, execute BG3 approach move, track economy & AoO!
      const scaleFtNow = cfg.grid?.scaleUnit === 'm'
        ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
        : (Number(cfg.grid?.scaleValue) || 5);
      if (plan.needsMove && plan.dest) {
        const aid = pendingWeaponAttack.attackerId;
        const enforceApproachCombat = Boolean(playerPreview) && turnIndex >= 0;
        const trackApproachCombat = (vttMode === 'play' || playerPreview) && turnIndex >= 0;
        if (enforceApproachCombat) {
          const curEco = turnEconomy[aid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
          const { remFt: remMoveFt } = getCreatureMovementStats(attackerObj, curEco, masteryEffectsRef.current?.slowFt?.[aid]);
          if (plan.moveFt > remMoveFt + 0.8) {
            setPortalToast(`Movimiento insuficiente: necesitas ${plan.moveFt} ft (quedan ${remMoveFt} ft)`);
            setTimeout(() => setPortalToast(''), 2400);
            return;
          }
        }
        if (Array.isArray(plan.path) && plan.path.length >= 2) {
          emitVttVfx({ kind: 'move_trail', points: plan.path, color: '#4ade80' });
        }
        pushDmUndo({
          kind: 'placements',
          prevPlacements: { ...(placementsRef.current || {}) },
          prevTurnEconomy: cloneTurnEconomy(turnEconomyRef.current),
          touchedIds: [aid],
        });
        updatePlacements(cur => {
          const curEntry = cur[aid];
          if (!curEntry) return cur;
          return { ...cur, [aid]: { ...curEntry, x: plan.dest.x, y: plan.dest.y } };
        }, { touchedIds: [aid] });
        if (trackApproachCombat && plan.moveFt > 0) {
          setTurnEconomy(prev => {
            const cur = prev[aid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
            return { ...prev, [aid]: { ...cur, moveUsedFt: (cur.moveUsedFt || 0) + plan.moveFt } };
          });
          if (Array.isArray(plan.path) && plan.path.length >= 2) {
            checkOpportunityAttacksOnPath(attackerObj, plan.path, scaleFtNow);
          }
        }
      }
      const finalAttackerPos = plan.needsMove && plan.dest ? plan.dest : pendingWeaponAttack.attackerPos;
      const targetPosNow = placements[creatureId];
      const distFtNow = targetPosNow && finalAttackerPos
        ? Math.round(measureMapDistance(finalAttackerPos, targetPosNow, cfg.grid, refW, refH).cells * scaleFtNow)
        : 5;
      const hostileWithin5ftNow = (creatures || []).some(other => {
        if (!other || other.id === attackerObj.id) return false;
        const oPos = placements[other.id];
        if (!oPos) return false;
        if (!areCreaturesHostile(attackerObj, other) || isCreatureIncapacitated(other)) return false;
        const dFt = measureMapDistance(finalAttackerPos, oPos, cfg.grid, refW, refH).cells * scaleFtNow;
        return dFt <= 5.8;
      });

      const coverInfo = (finalAttackerPos && targetPosNow)
        ? computeLineOfSightAndCover(finalAttackerPos, targetPosNow, walls)
        : { cover: 'none', acBonus: 0, blocked: false, label: '' };
      if (coverInfo.blocked && pendingWeaponAttack.rangeInfo?.isRanged) {
        setPortalToast('Sin línea de visión (bloqueado por un muro)');
        setTimeout(() => setPortalToast(''), 2200);
        return;
      }

      const hgBonusNow = getHighGroundBonus(
        finalAttackerPos,
        targetPosNow,
        Boolean(pendingWeaponAttack.rangeInfo?.isRanged)
      );

      setWeaponAttackModalState({
        attacker: attackerObj,
        target: targetObj,
        weapon: pendingWeaponAttack.weapon,
        longRangeDisadvantage: Boolean(plan.longRangeDisadvantage),
        movedFt: plan.moveFt || 0,
        distFt: distFtNow,
        hostileWithin5ft: hostileWithin5ftNow,
        coverAcBonus: coverInfo.acBonus || 0,
        coverLabel: coverInfo.label || '',
        shieldAcBonus: turnEconomy[targetObj.id]?.shieldAcBonus || 0,
        highGroundBonus: hgBonusNow,
      });
      setPendingWeaponAttack(null);
      return;
    }
    if (pendingSpellTarget) {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      const check = checkSpellTargetValidity(creatureId, pendingSpellTarget);
      if (!check.valid) {
        setPortalToast(check.reason || 'Objetivo no válido');
        setTimeout(() => setPortalToast(''), 2000);
        return;
      }
      const curSel = pendingSpellTarget.selections || {};
      const maxT = Math.max(1, Number(pendingSpellTarget.maxTargets) || 1);

      if (pendingSpellTarget.mode === 'single' || maxT === 1) {
        confirmPendingSpellTarget(pendingSpellTarget, { [creatureId]: 1 });
        return;
      }

      if (pendingSpellTarget.repeatable) {
        const totalAssigned = Object.values(curSel).reduce((a, b) => a + b, 0);
        if (totalAssigned >= maxT) return;
        const nextSel = { ...curSel, [creatureId]: (curSel[creatureId] || 0) + 1 };
        if (totalAssigned + 1 >= maxT) {
          confirmPendingSpellTarget(pendingSpellTarget, nextSel);
        } else {
          setPendingSpellTarget(prev => (prev ? { ...prev, selections: nextSel } : null));
        }
        return;
      }

      // Multi-creature distinct selection (e.g. Bless up to 3 creatures)
      const nextSel = { ...curSel };
      if (nextSel[creatureId]) {
        delete nextSel[creatureId];
      } else {
        const totalAssigned = Object.keys(curSel).length;
        if (totalAssigned >= maxT) return;
        nextSel[creatureId] = 1;
        if (totalAssigned + 1 >= maxT) {
          confirmPendingSpellTarget(pendingSpellTarget, nextSel);
          return;
        }
      }
      setPendingSpellTarget(prev => (prev ? { ...prev, selections: nextSel } : null));
      return;
    }
    if (isAreaTool || isBrushTool || isWallTool || isPingTool) return;
    if (spacePressed || e.altKey || (vttMode === 'design' && tool === 'pin') || Boolean(pickingSpawnForPin)) return;
    if (e.button !== 0) return;
    if (playerPreview && !isPreviewControllable(creatureId)) return;
    e.stopPropagation();
    const entry = placements[creatureId];
    if (!entry) return;
    setSelectedCreatureId(creatureId);
    viewportRef.current?.setPointerCapture?.(e.pointerId);
    setDraggingToken({
      creatureId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
      startX: entry.x,
      startY: entry.y,
      rawX: entry.x,
      rawY: entry.y,
      curX: entry.x,
      curY: entry.y,
      size: entry.size || 1,
    });
  };

  // Distance & automatic wall-detour calculation for active DM drag
  const dragPathPoints = useMemo(() => {
    if (!draggingToken) return [];
    return [
      { x: draggingToken.startX, y: draggingToken.startY },
      ...(draggingToken.waypoints || []),
      { x: draggingToken.curX, y: draggingToken.curY },
    ];
  }, [draggingToken]);

  const dragDirectWallCheck = useMemo(() => {
    if (!draggingToken || dragPathPoints.length < 2 || walls.length === 0) {
      return { blocked: false, blockedBy: null, climbCrossings: 0, hitWallIds: [], climbWallIds: [] };
    }
    return checkPathAgainstWalls(dragPathPoints, walls);
  }, [draggingToken, dragPathPoints, walls]);

  const dragAutoDetour = useMemo(() => {
    if (!draggingToken || !dragDirectWallCheck.blocked || (draggingToken.waypoints && draggingToken.waypoints.length > 0)) {
      return null;
    }
    if (cfg.grid.type === 'none') return null;
    return findPathAroundWalls(
      { x: draggingToken.startX, y: draggingToken.startY },
      { x: draggingToken.curX, y: draggingToken.curY },
      cfg.grid,
      refW,
      refH,
      cellLayers,
      walls,
      draggingToken.size || 1
    );
  }, [draggingToken, dragDirectWallCheck.blocked, cfg.grid, refW, refH, cellLayers, walls]);

  const effectiveDragPath = (dragAutoDetour && dragAutoDetour.found) ? dragAutoDetour.path : dragPathPoints;

  const dragWallCheck = useMemo(() => {
    if (dragAutoDetour && dragAutoDetour.found) {
      return {
        blocked: false,
        blockedBy: null,
        routed: true,
        climbCrossings: dragAutoDetour.climbCrossings || 0,
        hitWallIds: [],
        climbWallIds: dragAutoDetour.climbWallIds || [],
      };
    }
    return { ...dragDirectWallCheck, routed: false };
  }, [dragAutoDetour, dragDirectWallCheck]);

  const dragMeasure = useMemo(() => {
    if (!draggingToken) return null;
    const dist = Math.hypot(draggingToken.curX - draggingToken.startX, draggingToken.curY - draggingToken.startY);
    if (dist < 0.004 && (!draggingToken.waypoints || draggingToken.waypoints.length === 0)) return null;
    if (dragAutoDetour && dragAutoDetour.found) {
      return dragAutoDetour;
    }
    return measureWaypointPathWithTerrain(dragPathPoints, cfg.grid, refW, refH, cellLayers, draggingToken.size || 1);
  }, [draggingToken, dragAutoDetour, dragPathPoints, cfg.grid, refW, refH, cellLayers]);

  // Split creatures into placed vs unplaced
  const placedCreatures = useMemo(
    () => creatures.filter(c => Boolean(placements[c.id])),
    [creatures, placements]
  );

  const handleRequestPlayerInitiatives = useCallback(({ resetTurnToFirst = false, roundOverride = null } = {}) => {
    const pjs = placedCreatures.filter(c => c.type === 'player');
    if (pjs.length === 0) {
      setPortalToast('No hay PJs colocados en el mapa para pedir iniciativa.');
      window.setTimeout(() => setPortalToast(''), 2400);
      return;
    }
    const reqRound = roundOverride ?? round;
    pendingInitResetTurnRef.current = Boolean(resetTurnToFirst);
    const names = pjs.map(p => p.name).join(', ');
    onSendLogEntry?.({
      id: `ireq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'initiative_request',
      requestId: `ireq_${Date.now()}`,
      round: reqRound,
      allowedCreatureIds: pjs.map(p => p.id),
      allowedCreatureNames: pjs.map(p => p.name),
      name: 'DM · Iniciativa',
      text: `El DM solicita tirar Iniciativa para la **Ronda ${reqRound}** (${names}).`,
      ts: Date.now(),
    });
    setInitRollToast(`📣 Solicitud de iniciativa enviada a ${pjs.length} PJ${pjs.length !== 1 ? 's' : ''}`);
    window.setTimeout(() => setInitRollToast(''), 2800);
  }, [placedCreatures, round, onSendLogEntry]);

  const handleRollDmInitiatives = useCallback(({ resetTurnToFirst = false } = {}) => {
    const dmCreatures = placedCreatures.filter(c => c.type !== 'player');
    if (dmCreatures.length === 0) {
      setPortalToast('No hay PNJ, Enemigos ni Jefes en el mapa.');
      window.setTimeout(() => setPortalToast(''), 2400);
      return;
    }
    const updates = {};
    const groupTotals = new Map();
    const summaries = [];
    for (const c of dmCreatures) {
      if (c.groupId && groupTotals.has(c.groupId)) {
        updates[c.id] = groupTotals.get(c.groupId);
        continue;
      }
      const { totalMod, breakdown, rollMode, advReasons, disadvReasons } = getCreatureInitiativeDetails(c);
      const r1 = Math.floor(Math.random() * 20) + 1;
      let d20 = r1;
      let diceNote = `d20: ${d20}`;
      if (rollMode === 'advantage') {
        const r2 = Math.floor(Math.random() * 20) + 1;
        d20 = Math.max(r1, r2);
        diceNote = `Ventaja (${advReasons.join(', ')}) 2d20: ${r1}, ${r2} -> ${d20}`;
      } else if (rollMode === 'disadvantage') {
        const r2 = Math.floor(Math.random() * 20) + 1;
        d20 = Math.min(r1, r2);
        diceNote = `Desventaja (${disadvReasons.join(', ')}) 2d20: ${r1}, ${r2} -> ${d20}`;
      }
      const total = d20 + totalMod;
      if (c.groupId) groupTotals.set(c.groupId, total);
      updates[c.id] = total;
      const modStr = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
      summaries.push(`${c.groupName || c.name}: **${total}** (${diceNote} ${modStr}${breakdown ? `, ${breakdown}` : ''})`);
      pushFloatingText(c.id, `INIT ${total}`, 'status');
    }
    combatActions?.onApplyInitiatives?.(updates, { sort: true, resetTurnToFirst });
    onSendLogEntry?.({
      id: `dminit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: 'DM',
      dmOnly: true,
      text: `🎲 Iniciativas tiradas (DM): ${summaries.join(' · ')}`,
      ts: Date.now(),
    });
    setInitRollToast(`🎲 ${dmCreatures.length} iniciativas tiradas y ordenadas`);
    window.setTimeout(() => setInitRollToast(''), 2800);
  }, [placedCreatures, combatActions?.onApplyInitiatives, onSendLogEntry, pushFloatingText]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRollSingleInitiative = useCallback((cid) => {
    const c = (creaturesRef.current || []).find(x => x.id === cid);
    if (!c) return;
    const { totalMod, breakdown, rollMode, advReasons, disadvReasons } = getCreatureInitiativeDetails(c);
    const r1 = Math.floor(Math.random() * 20) + 1;
    let d20 = r1;
    let diceNote = `d20 (**${d20}**)`;
    if (rollMode === 'advantage') {
      const r2 = Math.floor(Math.random() * 20) + 1;
      d20 = Math.max(r1, r2);
      diceNote = `Ventaja (${advReasons.join(', ')}) 2d20 [${r1}, ${r2}] -> **${d20}**`;
    } else if (rollMode === 'disadvantage') {
      const r2 = Math.floor(Math.random() * 20) + 1;
      d20 = Math.min(r1, r2);
      diceNote = `Desventaja (${disadvReasons.join(', ')}) 2d20 [${r1}, ${r2}] -> **${d20}**`;
    }
    const total = d20 + totalMod;
    combatActions?.onApplyInitiatives?.({ [cid]: total }, { sort: true });
    pushFloatingText(cid, `INIT ${total}`, 'status');
    const modStr = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
    onSendLogEntry?.({
      id: `sinit_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: 'DM',
      dmOnly: c.type !== 'player',
      text: `🎲 Iniciativa de **${c.name}**: ${diceNote} ${modStr} = **${total}** (${breakdown}).`,
      ts: Date.now(),
    });
  }, [combatActions?.onApplyInitiatives, onSendLogEntry, pushFloatingText]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleUpdateSingleInitiative = useCallback((cid, val) => {
    combatActions?.onApplyInitiatives?.({ [cid]: val }, { sort: true });
  }, [combatActions?.onApplyInitiatives]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSortInitiatives = useCallback(() => {
    combatActions?.onApplyInitiatives?.({}, { sort: true });
  }, [combatActions?.onApplyInitiatives]); // eslint-disable-line react-hooks/exhaustive-deps
  const unplacedCreatures = useMemo(
    () => creatures.filter(c => !placements[c.id]),
    [creatures, placements]
  );

  // Auto-detect creatures inside the active Spell AoE template (circle / cone / cube / ray)
  const aoeAffectedCreatures = useMemo(() => {
    if (!ruler || ruler.kind === 'ruler') return [];
    return placedCreatures.filter(c => {
      const pos = placements[c.id];
      if (!pos) return false;
      if (!isPointInSpellArea({ x: pos.x, y: pos.y }, ruler, cfg.grid, refW, refH)) return false;
      // Respect D&D 5e Total Cover from the spell's origin (p1)
      if (checkPathAgainstWalls([ruler.p1, { x: pos.x, y: pos.y }], walls).blocked) return false;
      return true;
    });
  }, [ruler, placedCreatures, placements, cfg.grid, refW, refH, walls]);

  const handlePinCurrentArea = () => {
    if (!ruler || ruler.kind === 'ruler') return;
    const meta = AREA_TOOLS.find(t => t.id === ruler.kind) || AREA_TOOLS[1];
    const item = {
      id: `area_${Date.now()}`,
      kind: ruler.kind,
      p1: ruler.p1,
      p2: ruler.p2,
      color: meta.color,
      label: pinLabelInput.trim(),
    };
    updatePinnedAreas(cur => [...cur, item]);
    setPinLabelInput('');
    setRuler(null);
    setTool('move');
  };

  const handleApplyAoeDamage = (half = false) => {
    const raw = parseInt(aoeDmgInput, 10);
    if (!raw || raw <= 0 || !combatActions?.onApplyHpChange || aoeAffectedCreatures.length === 0) return;
    const amt = half ? Math.max(1, Math.floor(raw / 2)) : raw;
    aoeAffectedCreatures.forEach(c => combatActions.onApplyHpChange(c.id, true, amt));
    if (!half) setAoeDmgInput('');
  };

  const selectedCreature = selectedCreatureId ? creatureMap.get(selectedCreatureId) : null;
  const selectedPlacement = selectedCreatureId ? placements[selectedCreatureId] : null;
  const drawerCreature = combatDrawerId ? creatureMap.get(combatDrawerId) : null;
  const scaleText = formatScaleLabel(cfg.grid);

  const handleAssignControl = (creatureId, playerId, applyToGroup = false) => {
    if (!combatActions?.onUpdate) return;
    const nextVal = playerId || null;
    const target = creatureMap.get(creatureId);
    const idsToUpdate = (applyToGroup && target?.groupId)
      ? creatures.filter(c => c.groupId === target.groupId && c.type !== 'player').map(c => c.id)
      : [creatureId];
    idsToUpdate.forEach(id => combatActions.onUpdate(id, { controlledBy: nextVal }));
    if (isThisMapLive && onSyncBoardTokens) {
      const updatedList = creatures.map(c => idsToUpdate.includes(c.id) ? { ...c, controlledBy: nextVal } : c);
      onSyncBoardTokens(buildPublicTokens(placements, updatedList));
    }
  };

  const orderedSidebarIds = useMemo(
    () => [...placedCreatures, ...unplacedCreatures].map(c => c.id),
    [placedCreatures, unplacedCreatures]
  );

  const toggleLinkSelect = (id) => {
    setLinkSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    setLinkAnchorId(id);
  };

  const handleSidebarCreatureClick = (e, creatureId, isPlaced) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setLinkSelectedIds(prev => {
        const next = new Set(prev);
        const anchor = linkAnchorId || selectedCreatureId;
        if (next.size === 0 && anchor && anchor !== creatureId && orderedSidebarIds.includes(anchor)) {
          next.add(anchor);
        }
        if (next.has(creatureId)) next.delete(creatureId);
        else next.add(creatureId);
        return [...next];
      });
      setLinkAnchorId(creatureId);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const baseAnchor = linkAnchorId || selectedCreatureId || creatureId;
      const startIdx = orderedSidebarIds.indexOf(baseAnchor);
      const endIdx = orderedSidebarIds.indexOf(creatureId);
      if (startIdx >= 0 && endIdx >= 0) {
        const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setLinkSelectedIds(orderedSidebarIds.slice(lo, hi + 1));
      } else {
        setLinkSelectedIds([creatureId]);
      }
      return;
    }
    if (linkMode) {
      toggleLinkSelect(creatureId);
      return;
    }
    // Normal click: clear multi-selection, update anchor and open Combat drawer
    if (linkSelectedIds.length > 0) setLinkSelectedIds([]);
    setLinkAnchorId(creatureId);
    if (isPlaced) openCombatDrawer(creatureId);
    else setSelectedCreatureId(creatureId);
  };

  const handleCommitLinkGroup = () => {
    if (linkSelectedIds.length < 2 || !combatActions?.onLinkGroup) return;
    const keys = [...new Set(linkSelectedIds.map(id => {
      const c = creatureMap.get(id);
      return c?.groupId ? `group:${c.groupId}` : `single:${id}`;
    }))];
    combatActions.onLinkGroup(keys, linkGroupName);
    setLinkMode(false);
    setLinkSelectedIds([]);
    setLinkGroupName('');
  };

  const openCombatDrawer = (creatureId, tab = null) => {
    setSelectedCreatureId(creatureId);
    setCombatDrawerId(creatureId);
    if (tab) setDrawerTab(tab);
    else if (!combatDrawerId) setDrawerTab('combate');
    setDrawerHpInput('');
    onSelectCreature?.(creatureId);
  };

  const applyDrawerHp = (isDamage) => {
    if (!drawerCreature || !combatActions?.onApplyHpChange) return;
    const amt = parseInt(drawerHpInput, 10);
    if (!amt || amt <= 0) return;
    combatActions.onApplyHpChange(drawerCreature.id, isDamage, amt);
    setDrawerHpInput('');
  };

  return (
    <div className={`fixed inset-x-0 bottom-0 bg-[#0d0906] text-[#f2e0b6] flex flex-col select-none transition-all ${
      fullscreenVtt ? 'top-0 z-[55]' : 'top-14 z-30'
    }`}>
      {/* ── Top Command Bar ── */}
      <div className={`${fullscreenVtt ? 'px-2.5 py-1' : 'px-3 py-2'} flex items-center justify-between gap-2 flex-wrap transition-colors ${
        vttMode === 'design'
          ? 'bg-[#261608] border-b-2 border-[#f59e0b]'
          : vttMode === 'structure'
            ? 'bg-[#1a1124] border-b-2 border-[#8b5cf6]'
            : 'bg-[#1c120a] border-b border-[#8b6914]/45'
      }`}>
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {/* Map switcher (grouped: Session → Active Module → Other Modules) + inline rename */}
          {allMaps.length > 0 && (
            renamingMap && activeMap ? (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  handleRenameActiveMap();
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameMapDraft}
                  onChange={e => setRenameMapDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setRenamingMap(false);
                    }
                  }}
                  placeholder="Nombre del mapa..."
                  className="bg-[#120b05] border border-[#d4a84b] rounded-lg px-2 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none w-44"
                />
                <button
                  type="submit"
                  title="Guardar nombre (Enter)"
                  className="p-1.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs transition-colors"
                >
                  <i className="ph-bold ph-check text-xs"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingMap(false)}
                  title="Cancelar (Esc)"
                  className="p-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#c9a96e] text-xs transition-colors"
                >
                  <i className="ph-bold ph-x text-xs"></i>
                </button>
              </form>
            ) : (
              <div className="inline-flex items-center gap-1">
                <select
                  value={activeMap?.id || ''}
                  onChange={e => setSelectedMapId(e.target.value)}
                  title={activeMap?.title || ''}
                  className="bg-[#2c1a0e] border border-[#8b6914]/55 rounded-lg px-2.5 py-1 text-xs font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] max-w-[300px] truncate"
                >
                  {groupedMaps.hasGroups ? (
                    <>
                      {groupedMaps.sessionMaps.length > 0 && (
                        <optgroup label="📋 En esta sesión" className="bg-[#1c120a] text-[#fde68a]">
                          {groupedMaps.sessionMaps.map(m => (
                            <option key={m.id} value={m.id} className="bg-[#2c1a0e] text-[#f2e0b6]">
                              {m.id === hubMapId ? '🏛️ ' : ''}{m.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {groupedMaps.activeModuleMaps.length > 0 && (
                        <optgroup label={groupedMaps.sessionMaps.length > 0 ? '📚 Otros mapas del módulo' : '📚 Mapas del módulo'} className="bg-[#1c120a] text-[#c9a96e]">
                          {groupedMaps.activeModuleMaps.map(m => (
                            <option key={m.id} value={m.id} className="bg-[#2c1a0e] text-[#f2e0b6]">
                              {m.id === hubMapId ? '🏛️ ' : ''}{m.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {groupedMaps.otherModuleMaps.length > 0 && (
                        <optgroup label="🗂️ Otros módulos" className="bg-[#1c120a] text-[#a08060]">
                          {groupedMaps.otherModuleMaps.map(m => (
                            <option key={m.id} value={m.id} className="bg-[#2c1a0e] text-[#f2e0b6]">
                              {m.id === hubMapId ? '🏛️ ' : ''}{m.moduleName} · {m.title}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  ) : (
                    allMaps.map(m => (
                      <option key={m.id} value={m.id} className="bg-[#2c1a0e] text-[#f2e0b6]">
                        {m.id === hubMapId ? '🏛️ ' : ''}{m.moduleName} · {m.title}
                      </option>
                    ))
                  )}
                </select>
                {activeMap?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameMapDraft(activeMap.title || '');
                      setRenamingMap(true);
                    }}
                    title="Renombrar este mapa"
                    className="p-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[#c9a96e] hover:text-[#f2d08b] text-xs transition-colors"
                  >
                    <i className="ph-bold ph-pencil-simple text-xs"></i>
                  </button>
                )}
              </div>
            )
          )}

          {/* VTT 3-Mode Switch: Jugar | Diseño | Estructura */}
          <div className={`inline-flex items-center rounded-xl p-0.5 text-xs font-bold transition-all shadow-sm ${
            vttMode === 'design'
              ? 'bg-[#1a0d04] border-2 border-[#f59e0b] ring-2 ring-[#f59e0b]/25'
              : vttMode === 'structure'
                ? 'bg-[#150c20] border-2 border-[#8b5cf6] ring-2 ring-[#8b5cf6]/25'
                : 'bg-[#0e1911] border-2 border-[#22c55e]/60 ring-1 ring-[#22c55e]/20'
          }`}>
            <button
              type="button"
              onClick={() => handleSwitchVttMode('play')}
              title="Modo Jugar: dirige la partida, mueve peanas y activa portales/objetos"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${
                vttMode === 'play'
                  ? 'bg-[#16a34a] text-white shadow-md'
                  : 'text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-white/5'
              }`}
            >
              <i className="ph-bold ph-play-circle text-sm"></i>
              <span>Jugar</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchVttMode('design')}
              title="Modo Diseño (Edición): construye muros, terrenos, cuadrícula y coloca portales/objetos"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${
                vttMode === 'design'
                  ? 'bg-[#d97706] text-white shadow-md'
                  : 'text-[#c9a96e] hover:text-[#fde68a] hover:bg-white/5'
              }`}
            >
              <i className="ph-bold ph-wrench text-sm"></i>
              <span>Diseño</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchVttMode('structure')}
              title="Modo Estructura: organiza el árbol de escenas (ej. Pueblo → Taberna → Sótano) y mira dónde está cada PJ"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all ${
                vttMode === 'structure'
                  ? 'bg-[#7c3aed] text-white shadow-md'
                  : 'text-[#c9a96e] hover:text-[#ddd6fe] hover:bg-white/5'
              }`}
            >
              <i className="ph-bold ph-git-branch text-sm"></i>
              <span>Estructura</span>
            </button>
          </div>

          {/* Sub-mode switcher inside Jugar: Libre (Exploración sin turnos) vs Combate (por turnos) */}
          {vttMode === 'play' && !playerPreview && (
            <div className="inline-flex items-center rounded-xl p-0.5 text-[11px] font-bold bg-[#140d07]/90 border border-[#8b6914]/50 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  if (turnIndex >= 0) {
                    pausedCombatRef.current = {
                      round: round || 1,
                      turnIndex,
                      turnEconomy: cloneTurnEconomy(turnEconomyRef.current),
                    };
                    combatActions?.onExitCombat?.();
                    setTurnEconomy({});
                    setReactionPrompt(null);
                    setTurnStartNotice(null);
                    setTurnBanner(null);
                    setInitRollToast('🧭 Modo Exploración (Libre) — combate en pausa (PV, estados y ronda guardados)');
                    window.setTimeout(() => setInitRollToast(''), 3000);
                  }
                }}
                title="Modo Exploración (sin turnos): movimiento libre, sin economía de acción ni reacciones (conserva PV, estados, ranuras y ronda)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
                  turnIndex < 0
                    ? 'bg-[#0284c7] text-white shadow'
                    : 'text-[#c9a96e] hover:text-[#bae6fd] hover:bg-white/5'
                }`}
              >
                <i className="ph-bold ph-compass text-xs"></i>
                <span>Libre</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (turnIndex < 0) {
                    const saved = pausedCombatRef.current;
                    if (saved && combatActions?.onResumeCombat) {
                      pausedCombatRef.current = null;
                      const restoredEco = cloneTurnEconomy(saved.turnEconomy);
                      turnEconomyRef.current = restoredEco;
                      setTurnEconomy(restoredEco);
                      combatActions.onResumeCombat(saved.round, saved.turnIndex);
                      setInitRollToast(`⚔️ Combate reanudado — Ronda ${saved.round}`);
                      window.setTimeout(() => setInitRollToast(''), 2800);
                    } else {
                      handleRollNonPlayerInitiatives();
                    }
                  }
                }}
                title="Modo Combate (por turnos): reanuda la ronda pausada o tira iniciativas si no hay combate previo"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-all ${
                  turnIndex >= 0
                    ? 'bg-[#991b1b] text-white shadow'
                    : 'text-[#c9a96e] hover:text-[#fecaca] hover:bg-white/5'
                }`}
              >
                <i className="ph-bold ph-swords text-xs"></i>
                <span>Combate</span>
              </button>
            </div>
          )}

          {/* Linked Scene Description quick-read button (if this scene has a Module Description linked) */}
          {vttMode !== 'structure' && activeMap?.id && sceneMeta[activeMap.id]?.descriptionResourceId && (() => {
            const linkedDesc = (activeModuleSnap?.resources || []).find(
              r => r.id === sceneMeta[activeMap.id].descriptionResourceId
            );
            if (!linkedDesc) return null;
            return (
              <button
                type="button"
                onClick={() => setVttPreviewResourceId(linkedDesc.id)}
                title={`Leer descripción vinculada a esta escena: ${linkedDesc.title}`}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#f59e0b]/50 text-[#fde68a] text-[10.5px] font-bold transition-colors max-w-[160px]"
              >
                <i className="ph-bold ph-scroll text-xs flex-shrink-0"></i>
                <span className="truncate">{linkedDesc.title || 'Descripción'}</span>
              </button>
            );
          })()}

          {/* Faction Diplomacy Diagram button (Design mode) */}
          {vttMode === 'design' && (
            <button
              type="button"
              onClick={() => setDiplomacyOpen(true)}
              title="Diagrama de alianzas entre facciones: define qué bandos son Aliados, Neutrales u Hostiles"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                diplomacyOpen
                  ? 'bg-[#d97706] border-[#fde68a] text-white shadow-md'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#f59e0b]/55 text-[#fde68a]'
              }`}
            >
              <i className="ph-bold ph-graph text-xs"></i>
              <span>Alianzas</span>
              {factions.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-black/35 text-[9.5px] font-mono">
                  {factions.length}
                </span>
              )}
            </button>
          )}

          {/* DM Player-View Preview toggle (1-click exact preview of what players see) */}
          {vttMode !== 'structure' && activeMap && (
            <button
              type="button"
              onClick={handleTogglePlayerPreview}
              title={
                playerPreview
                  ? 'Salir de Vista de Jugador y volver a Vista de DM (Shift+V)'
                  : 'Ver exactamente lo que ven los jugadores: niebla opaca, sin enemigos ni pins ocultos (Shift+V)'
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                playerPreview
                  ? 'bg-[#0284c7] hover:bg-[#0369a1] border-[#7dd3fc] text-white shadow-md ring-2 ring-[#38bdf8]/35'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#38bdf8]/45 text-[#bae6fd]'
              }`}
            >
              <i className={`ph-bold ${playerPreview ? 'ph-eye-slash' : 'ph-eye'} text-xs`}></i>
              <span className="hidden sm:inline">{playerPreview ? 'Salir Vista PJ' : 'Vista PJ'}</span>
            </button>
          )}

          {/* Quick Return to previous scene after crossing a Portal */}
          {vttMode === 'play' && lastPortalOrigin && lastPortalOrigin.mapId !== activeMap?.id && (
            <button
              type="button"
              onClick={(e) => {
                const returnPin = {
                  label: `Volver a ${lastPortalOrigin.title}`,
                  targetMapId: lastPortalOrigin.mapId,
                  spawnX: lastPortalOrigin.spawnX,
                  spawnY: lastPortalOrigin.spawnY,
                  autoMovePlayers: true,
                  autoProjectPlayers: true,
                };
                if (e.ctrlKey || e.metaKey) {
                  handleActivatePortal(returnPin, { isReturnJump: true, selectedPlayerIds: [], projectToPlayers: false });
                } else if (playerCreatures.length > 0) {
                  setPortalPrompt({ pin: returnPin, isReturnJump: true });
                } else {
                  handleActivatePortal(returnPin, { isReturnJump: true });
                }
              }}
              title={`Volver a ${lastPortalOrigin.title} (Ctrl+clic: solo cambiar vista DM)`}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0c4a6e] hover:bg-[#075985] border border-[#38bdf8]/55 text-[#e0f2fe] text-[10.5px] font-bold transition-colors max-w-[165px]"
            >
              <i className="ph-bold ph-arrow-u-up-left text-xs flex-shrink-0"></i>
              <span className="truncate">{lastPortalOrigin.title}</span>
            </button>
          )}

          {/* Quick toggle to hide/show DM Pins in Play Mode */}
          {vttMode === 'play' && mapPins.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPinsInPlay(v => !v)}
              title={showPinsInPlay ? 'Ocultar marcadores/portales DM en el mapa' : 'Mostrar marcadores/portales DM en el mapa'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
                showPinsInPlay
                  ? 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#38bdf8]/45 text-[#bae6fd]'
                  : 'bg-[#1a1109] hover:bg-[#2c1a0e] border-[#8b6914]/35 text-[#a08060]'
              }`}
            >
              <i className={`ph-bold ${showPinsInPlay ? 'ph-map-pin' : 'ph-eye-slash'} text-xs`}></i>
              <span className="hidden xl:inline">{showPinsInPlay ? `Pins (${mapPins.length})` : 'Ocultos'}</span>
            </button>
          )}

          {/* Party Location Overview button + popover */}
          {playerCreatures.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setPartyOverviewOpen(v => !v)}
                title="Ver en qué escena está cada PJ, ir a su escena o reunir al grupo"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-colors ${
                  splitScenesCount > 1
                    ? 'bg-[#78350f] hover:bg-[#92400e] border-[#f59e0b] text-[#fef3c7] animate-pulse'
                    : partyOverviewOpen
                      ? 'bg-[#3d2512] border-[#d4a84b] text-[#f2d08b]'
                      : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2e0b6]'
                }`}
              >
                <i className="ph-bold ph-compass text-xs text-[#d4a84b]"></i>
                <span className="hidden sm:inline">
                  {splitScenesCount > 1 ? `Grupo (${splitScenesCount} esc.)` : 'Grupo'}
                </span>
              </button>

              {partyOverviewOpen && (
                <VttPartyOverviewPopover
                  players={playerCreatures}
                  playerLocations={playerLocations}
                  activeMapId={activeMap?.id || null}
                  activeMapTitle={activeMap?.title || ''}
                  hubMapId={hubMapId}
                  onGoToPlayerScene={(mid, pid) => {
                    setSelectedMapId(mid);
                    setTimeout(() => handleCenterOnToken(pid), 120);
                  }}
                  onBringPlayerHere={(pid) => {
                    if (activeMap?.id) handleMoveCreatureToScene(pid, activeMap.id);
                  }}
                  onGatherAllHere={handleGatherAllPlayersHere}
                  onClose={() => setPartyOverviewOpen(false)}
                />
              )}
            </div>
          )}
        </div>

        {/* Center: Scene Hierarchy Breadcrumb (inline, never overlaps map selector or initiative!) */}
        {!pickingSpawnForPin && vttMode !== 'structure' && sceneBreadcrumb.length > 1 ? (
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1a1109]/92 border border-[#8b6914]/55 text-[11px] font-bold text-[#f2e0b6]">
            {sceneBreadcrumb.map((step, i) => {
              const isLast = i === sceneBreadcrumb.length - 1;
              return (
                <span key={step.id} className="inline-flex items-center gap-1">
                  {i > 0 && <i className="ph-bold ph-caret-right text-[10px] text-[#8b6914]"></i>}
                  {isLast ? (
                    <span className="text-[#f2d08b] truncate max-w-[140px]">{step.title}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedMapId(step.id)}
                      className="inline-flex items-center gap-1 text-[#c9a96e] hover:text-white transition-colors truncate max-w-[140px]"
                      title={`Volver a ${step.title}`}
                    >
                      {step.isHub && <i className="ph-bold ph-buildings text-[11px] text-[#f59e0b]"></i>}
                      <span>{step.title}</span>
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        ) : (
          <div className="hidden lg:block" />
        )}

        {/* Right: VTT-specific actions (DM Screen & Monedero only shown here in Fullscreen VTT to avoid duplicating main Header) */}
        <div ref={menuBarRef} className="flex items-center gap-1.5 flex-wrap relative">
          {fullscreenVtt && onOpenDmScreen && !playerPreview && (
            <button
              type="button"
              onClick={onOpenDmScreen}
              title="Pantalla de DM (pasivas del grupo, descanso grupal, reloj de campaña, notas en vivo y chuleta 5e)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/50 text-[#f2d08b] transition-colors text-[11px] font-bold"
            >
              <i className="ph-bold ph-book-open-text text-[#d4a84b] text-xs"></i>
              <span className="hidden xl:inline">Pantalla DM</span>
            </button>
          )}
          {fullscreenVtt && partyTreasury && onOpenTreasury && (
            <button
              type="button"
              onClick={onOpenTreasury}
              title="Bolsa de la Party (oro compartido, transferencias y mochila del grupo)"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/50 text-[#f2e0b6] transition-colors text-[11px] font-bold"
            >
              <i className="ph-bold ph-coins text-[#d4a84b] text-xs"></i>
              <span className="font-mono font-bold text-[11px] text-[#f2d08b] whitespace-nowrap">
                {formatCoinsSummary(partyTreasury)}
              </span>
              {(partyTreasury.items?.length || 0) > 0 && (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0 rounded-full bg-[#d4a84b]/20 text-[#f2e0b6]">
                  <i className="ph-bold ph-backpack text-[10px]"></i>
                  {partyTreasury.items.length}
                </span>
              )}
            </button>
          )}
          {/* (Objetos moved to the left VTT tool rail in Design mode) */}

          {/* Tactical Web Audio SFX Mute/Unmute toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !sfxMuted;
              setSfxMuted(next);
              setVttSfxMuted(next);
              if (!next) playVttSfx('shield');
            }}
            title={sfxMuted ? 'Activar sonidos táctiles de combate (SFX)' : 'Silenciar sonidos táctiles de combate (SFX)'}
            className={`px-2 py-1 rounded-lg border transition-colors text-[11px] font-bold ${
              sfxMuted
                ? 'bg-[#1a1109] border-[#8b6914]/35 text-[#78716c]'
                : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/45 text-[#fde68a]'
            }`}
          >
            <i className={`ph-bold ${sfxMuted ? 'ph-speaker-slash' : 'ph-speaker-high'} text-xs`}></i>
          </button>

          {onToggleMusic && (
            <button
              type="button"
              onClick={() => onToggleMusic()}
              title="DJ del DM · Música de ambiente y combate (Spotify)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors text-[11px] font-bold ${
                musicOpen
                  ? 'bg-[#1db954]/25 border-[#1db954]/70 text-[#86efac]'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-music-notes text-[#1db954] text-xs"></i>
              <span className="hidden xl:inline">Música</span>
            </button>
          )}

          {/* 1. Live Projection Menu / Button */}
          {sessionActive && activeMap && imageSrc && (
            <div className="relative">
              {isThisMapLive ? (
                <>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(m => (m === 'live' ? null : 'live'))}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#4ade80]/60 bg-[#1a5c2a] hover:bg-[#1f6e33] text-white text-[11px] font-bold transition-colors"
                    title="Opciones de proyección en vivo"
                  >
                    <span className="w-2 h-2 rounded-full bg-[#4ade80] animate-pulse"></span>
                    <span className="hidden sm:inline">En vivo</span>
                    <i className="ph-bold ph-caret-down text-[10px] opacity-80"></i>
                  </button>
                  {openMenu === 'live' && (
                    <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-1.5 z-50 text-xs">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                        Proyección a Jugadores
                      </div>
                      <button
                        type="button"
                        onClick={() => onSetBoardSettings?.({ allowPlayerMove: !allowPlayerMove })}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-hand-grabbing text-sm text-[#38bdf8]"></i>
                          <span>PJ pueden mover peanas</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          allowPlayerMove ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {allowPlayerMove ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleShowWallsToPlayers}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-wall text-sm text-[#fb923c]"></i>
                          <span>Mostrar líneas de muro a PJ</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          showWallsToPlayers ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {showWallsToPlayers ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleShowToAbsent}
                        title="Si está en NO, solo los jugadores con peana en esta escena ven el mapa"
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-globe text-sm text-[#d4a84b]"></i>
                          <span>Mostrar a PJ ausentes (mapa global)</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          effectiveShowToAbsent ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {effectiveShowToAbsent ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#8b6914]/30" />
                      <button
                        type="button"
                        onClick={() => { setOpenMenu(null); onStopBoard?.(); }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold transition-colors"
                      >
                        <i className="ph-bold ph-stop-circle text-sm"></i>
                        <span>Detener proyección</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={handleProjectToPlayers}
                  title="Proyectar este mapa en vivo a la Vista de Jugador (oculta enemigos escondidos)"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#38bdf8]/50 bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] text-[11px] font-bold transition-colors disabled:opacity-50"
                >
                  <i className={`ph-bold ${publishing ? 'ph-circle-notch animate-spin' : 'ph-broadcast'} text-xs`}></i>
                  <span className="hidden sm:inline">{publishing ? 'Enviando…' : 'Proyectar'}</span>
                </button>
              )}
            </div>
          )}

          {/* 2. View Options Dropdown Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(m => (m === 'view' ? null : 'view'))}
              title="Opciones de vista, zoom, cuadrícula y bloqueo del mapa"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                openMenu === 'view'
                  ? 'bg-[#3d2512] border-[#d4a84b]/65 text-[#f2d08b]'
                  : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#f2e0b6] hover:bg-[#3d2512]'
              }`}
            >
              <i className="ph-bold ph-sliders-horizontal text-xs"></i>
              <span className="hidden md:inline">Vista</span>
              {activeWeather !== 'none' && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#7dd3fc] shadow-[0_0_6px_rgba(125,211,252,0.85)]"
                  title="Clima activo en esta escena"
                />
              )}
              <i className="ph-bold ph-caret-down text-[10px] opacity-75"></i>
            </button>
            {openMenu === 'view' && (
              <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl bg-[#1c120a] border border-[#8b6914]/65 shadow-2xl p-2 z-50 text-xs space-y-1">
                <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                  Opciones del Tablero
                </div>

                {cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setSnapEnabled(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-magnet text-sm text-[#4ade80]"></i>
                      <span>Encajar a casilla (Snap)</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      snapEnabled ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{snapEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setMapLocked(v => !v)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                >
                  <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                    <i className={`ph-bold ${mapLocked ? 'ph-lock-simple text-[#d4a84b]' : 'ph-lock-simple-open text-[#a08060]'} text-sm`}></i>
                    <span>Fijar mapa (sin paneo)</span>
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    mapLocked ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                  }`}>{mapLocked ? 'Fijo' : 'Libre'}</span>
                </button>

                {cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setShowGrid(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-grid-four text-sm text-[#d4a84b]"></i>
                      <span>Mostrar cuadrícula</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      showGrid ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{showGrid ? 'SÍ' : 'NO'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowLabels(v => !v)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                >
                  <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                    <i className="ph-bold ph-tag text-sm text-[#d4a84b]"></i>
                    <span>Nombres en peanas</span>
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    showLabels ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                  }`}>{showLabels ? 'SÍ' : 'NO'}</span>
                </button>

                {cfg.grid.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setShowTerrainLayers(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                    title="Mostrar / ocultar marcas de terreno difícil, cobertura y altura (no afecta a la Niebla)"
                  >
                    <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                      <i className="ph-bold ph-mountains text-sm text-[#f59e0b]"></i>
                      <span>Capas de terreno</span>
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      showTerrainLayers ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                    }`}>{showTerrainLayers ? 'SÍ' : 'NO'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowWallsDm(v => !v)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors"
                  title="Mostrar / ocultar líneas de muros, puertas y escalables en tu vista de DM (siguen bloqueando)"
                >
                  <span className="flex items-center gap-2 font-bold text-[#f2e0b6]">
                    <i className="ph-bold ph-wall text-sm text-[#fb923c]"></i>
                    <span>Mostrar muros (DM)</span>
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    showWallsDm ? 'bg-[#5c3317] text-[#f2d08b]' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                  }`}>{showWallsDm ? 'SÍ' : 'NO'}</span>
                </button>

                {activeMap && (
                  <>
                    <div className="my-1 border-t border-[#8b6914]/30" />
                    <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                      Clima de escena
                    </div>
                    <div className="grid grid-cols-3 gap-1 px-1 pb-1">
                      {WEATHER_PRESETS.map(wp => {
                        const isSel = activeWeather === wp.id;
                        return (
                          <button
                            key={wp.id}
                            type="button"
                            onClick={() => handleSetMapWeather(wp.id)}
                            className={`px-1.5 py-1.5 rounded-lg border text-[10px] font-bold flex flex-col items-center gap-0.5 transition-colors ${
                              isSel
                                ? 'bg-[#3d2512] border-[#f5d07a] text-[#fde68a]'
                                : 'bg-[#140d07] border-[#8b6914]/35 text-[#c9a96e] hover:border-[#d4a84b]/65 hover:text-[#f2e0b6]'
                            }`}
                          >
                            <i className={`ph-bold ${wp.icon} text-xs`} style={{ color: isSel ? '#fde68a' : wp.color }}></i>
                            <span className="leading-none truncate w-full text-center">{wp.id === 'none' ? 'Ninguno' : wp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                <div className="my-1 border-t border-[#8b6914]/30" />
                <div className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="font-bold text-[#c9a96e] text-[11px]">Zoom</span>
                  <div className="inline-flex items-center bg-[#2c1a0e] border border-[#8b6914]/45 rounded-lg overflow-hidden text-[11px]">
                    <button
                      type="button"
                      onClick={() => setZoom(z => {
                        const nextZ = Math.max(0.6, +(z / 1.2).toFixed(2));
                        if (mapLocked) setPan(p => clampLockedPan(p, nextZ));
                        return nextZ;
                      })}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                      title="Alejar"
                    >−</button>
                    <button
                      type="button"
                      onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                      className="px-2 py-1 font-mono text-[10.5px] hover:bg-[#3d2512]"
                      title="Restablecer vista"
                    >{Math.round(zoom * 100)}%</button>
                    <button
                      type="button"
                      onClick={() => setZoom(z => Math.min(4.5, +(z * 1.2).toFixed(2)))}
                      className="px-2 py-1 hover:bg-[#3d2512] font-bold"
                      title="Acercar"
                    >+</button>
                  </div>
                </div>
                {scaleText && (
                  <div className="px-2 pt-0.5 text-[10px] text-[#a08060] flex items-center gap-1">
                    <i className="ph-bold ph-ruler text-[10px]"></i>
                    <span>Escala: {scaleText}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Direct 1-click actions: Save, Sidebar */}
          {activeMap && (
            <button
              type="button"
              onClick={handleSaveBoardConfig}
              title="Guardar configuración del mapa, capas y posición de las peanas"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                savedFlash
                  ? 'bg-[#1a5c2a] border-[#4ade80]/60 text-white'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/45 text-[#f2d08b]'
              }`}
            >
              <i className={`ph-bold ${savedFlash ? 'ph-check' : 'ph-floppy-disk'} text-xs`}></i>
              {savedFlash && <span className="hidden sm:inline">Guardado</span>}
            </button>
          )}

          <button
            type="button"
            onClick={() => setFullscreenVtt(v => !v)}
            title={fullscreenVtt
              ? 'Salir de Mesa Inmersiva (Shift+I) — mostrar barra superior de módulos'
              : 'Modo Mesa Inmersiva (Shift+I) — oculta la barra superior para maximizar el mapa'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
              fullscreenVtt
                ? 'bg-gradient-to-r from-[#b8862b] to-[#d4a84b] border-[#fde68a] text-[#1a0e05] shadow-[0_0_12px_rgba(212,168,75,0.4)]'
                : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e] hover:text-[#f2d08b]'
            }`}
          >
            <i className={`ph-bold ${fullscreenVtt ? 'ph-arrows-in' : 'ph-arrows-out'} text-xs`}></i>
            <span className="hidden 2xl:inline">{fullscreenVtt ? 'Salir Inmersivo' : 'Inmersivo'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleSidebarOpen()}
            title="Mostrar / ocultar panel de peanas"
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
              sidebarOpen
                ? 'bg-[#5c3317]/60 border-[#d4a84b]/45 text-[#f2d08b]'
                : 'bg-[#2c1a0e] border-[#8b6914]/35 text-[#a08060]'
            }`}
          >
            <i className="ph-bold ph-users-three text-xs"></i>
          </button>
        </div>
      </div>

      {/* ── Main Workspace: Left Combat Drawer + Canvas + Right Token Drawer ── */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Slide-in Combat Drawer (extracted into VttCombatDrawer.jsx) */}
        <VttCombatDrawer
          drawerCreature={drawerCreature}
          combatActions={combatActions}
          creatures={creatures}
          activeCreatureId={activeCreatureId}
          activeGroupId={activeGroupId}
          distanceUnit={distanceUnit}
          drawerHpInput={drawerHpInput}
          setDrawerHpInput={setDrawerHpInput}
          applyDrawerHp={applyDrawerHp}
          drawerTab={drawerTab}
          setDrawerTab={setDrawerTab}
          drawerTabs={DRAWER_TABS}
          saveStats={SAVE_STATS}
          rollDice={rollDice}
          playerPreview={playerPreview}
          previewPlayerId={previewPlayerId}
          playerCreatures={playerCreatures}
          typeRing={TYPE_RING}
          getInitials={getInitials}
          onClose={() => setCombatDrawerId(null)}
        />

        {/* Mode 3: Scene Structure Tree Canvas */}
        {vttMode === 'structure' && (
          <VttSceneTreeView
            allMaps={allMaps}
            visibleMaps={visibleMaps}
            hasSessionFilter={Boolean(selectedModuleSession)}
            activeMapId={activeMap?.id || null}
            liveMapId={tacticalBoard?.active ? tacticalBoard?.mapId : null}
            hubMapId={hubMapId}
            sceneTree={sceneTree}
            sceneMeta={sceneMeta}
            musicMoods={musicMoods}
            descriptionResources={(activeModuleSnap?.resources || []).filter(r => r.type !== 'map')}
            mapPinsStore={mapPinsStore}
            players={playerCreatures}
            playerLocations={playerLocations}
            onSetParent={handleSetSceneParent}
            onMakeMainScene={handleMakeMainScene}
            onAutodetectTree={handleAutodetectSceneTree}
            onClearTree={handleClearSceneTree}
            onOpenMapInMode={(mapId, nextMode) => {
              setSelectedMapId(mapId);
              handleSwitchVttMode(nextMode);
            }}
            onGoDesignParentPortal={(parentMapId) => {
              setSelectedMapId(parentMapId);
              handleSwitchVttMode('design');
              selectTool('pin');
            }}
            onSavePortalLink={handleSavePortalLinkFromTree}
            onUpdateSceneMeta={handleUpdateSceneMeta}
            onImportNewMap={handleImportNewMapFromTree}
          />
        )}

        {/* Interactive Map Viewport */}
        <div
          ref={viewportRef}
          onContextMenu={e => handleViewportContextMenu(e, null)}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          className={`${vttMode === 'structure' ? 'hidden' : 'flex-1 min-w-0 relative overflow-hidden flex items-center justify-center vtt-table-surface transition-shadow'} ${
            playerPreview
              ? 'ring-[3px] ring-inset ring-[#38bdf8]/90 shadow-[inset_0_0_28px_rgba(56,189,248,0.22)]'
              : vttMode === 'design'
                ? 'ring-[3px] ring-inset ring-[#f59e0b]/85 shadow-[inset_0_0_28px_rgba(245,158,11,0.22)]'
                : 'ring-1 ring-inset ring-[#22c55e]/20'
          } ${
            spacePressed ? 'cursor-grab active:cursor-grabbing' : (placingCreatureId || isAreaTool || isBrushTool || isWallTool || isPingTool) ? 'cursor-crosshair' : mapLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          }`}
          style={{ touchAction: 'none' }}
        >
          {/* Floating Photoshop-style vertical Tool Palette (left edge of map) */}
          {activeMap && (() => {
            const activeAreaMeta = AREA_TOOLS.find(a => a.id === tool) || AREA_TOOLS.find(a => a.id === lastAreaTool) || AREA_TOOLS[0];
            const terrainBrushes = DM_BRUSH_TOOLS.filter(b => b.id !== 'fog');
            const activeTerrainMeta = terrainBrushes.find(b => b.id === tool)
              || (tool === 'eraser' ? { id: 'eraser', label: 'Borrar casilla', icon: 'ph-eraser' } : null)
              || terrainBrushes.find(b => b.id === lastTerrainTool)
              || terrainBrushes[0];
            const isTerrainGroupActive = terrainBrushes.some(b => b.id === tool) || tool === 'eraser';
            const hasGrid = cfg.grid.type !== 'none';

            const keyBadgeCls = altPressed
              ? 'bg-[#facc15] text-[#1a0e05] shadow-md scale-110 opacity-100 px-1 py-px rounded font-black text-[8.5px]'
              : 'text-current opacity-65 font-bold text-[7.5px]';

            return (
              <div
                ref={paletteRef}
                onPointerDown={e => e.stopPropagation()}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); }}
                className={`absolute left-3 top-1/2 -translate-y-1/2 z-[38] flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-[#1a1109]/95 shadow-2xl backdrop-blur-md transition-colors ${
                  vttMode === 'design'
                    ? 'border-2 border-[#f59e0b]/85 ring-2 ring-[#f59e0b]/20'
                    : 'border border-[#8b6914]/65'
                }`}
              >
                {/* 1. Move / Select Tokens (V) */}
                <button
                  type="button"
                  onClick={() => selectTool('move')}
                  title="Mover y seleccionar peanas (V · o Clic derecho con cualquier herramienta)"
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                    tool === 'move' && !quickDrawOpen
                      ? 'bg-[#d4a84b] text-[#1a0e05] shadow-md ring-1 ring-[#f2e0b6]/60'
                      : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                  }`}
                >
                  <i className="ph-bold ph-cursor text-lg"></i>
                  <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>{(vttShortcuts.move || 'v').toUpperCase()}</span>
                </button>

                {/* 1b. Quick Annotations (freehand & tactical arrows) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setMultiSelectOpen(false);
                      setLightingOpen(false);
                      setPlacingLight(false);
                      setPropsMenuOpen(false);
                      setQuickDrawOpen(o => !o);
                    }}
                    title={`Anotaciones rápidas (${(vttShortcuts.draw || 'd').toUpperCase()} · fade-out 4.5s)`}
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      quickDrawOpen
                        ? 'bg-[#d4a84b] text-[#1a0e05] shadow-md ring-1 ring-[#f2e0b6]/60'
                        : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className="ph-bold ph-scribble-loop text-lg"></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>{(vttShortcuts.draw || 'd').toUpperCase()}</span>
                    {quickDrawStrokes.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#38bdf8] text-[#082f49] text-[9px] font-black flex items-center justify-center">
                        {quickDrawStrokes.length}
                      </span>
                    )}
                  </button>
                  {quickDrawOpen && (
                    <div className="absolute left-full top-0 ml-2.5 z-50">
                      <VttQuickDrawBar
                        mode={quickDrawMode}
                        setMode={setQuickDrawMode}
                        color={quickDrawColor}
                        setColor={setQuickDrawColor}
                        size={quickDrawSize}
                        setSize={setQuickDrawSize}
                        count={quickDrawStrokes.length}
                        onUndo={() => setQuickDrawStrokes(prev => prev.slice(0, -1))}
                        onClear={() => setQuickDrawStrokes([])}
                        onClose={() => setQuickDrawOpen(false)}
                      />
                    </div>
                  )}
                </div>

                {/* Contextual squad nudge pill (box-select is native to Move/Select drag!) */}
                {multiSelectedIds.length > 0 && (
                  <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[45]">
                    <VttMultiSelectBar
                      selectedIds={multiSelectedIds}
                      onSelectGroupType={(type) => {
                        const ids = creatures
                          .filter(c => c.type === type && placements?.[c.id])
                          .map(c => c.id);
                        setMultiSelectedIds(ids);
                      }}
                      onNudge={(dxCells, dyCells) => {
                        if (multiSelectedIds.length === 0) return;
                        const cols = Math.max(1, Number(cfg.grid?.cols) || 20);
                        const rows = Math.max(1, Number(cfg.grid?.rows) || 14);
                        const stepX = dxCells / cols;
                        const stepY = dyCells / rows;
                        updatePlacements(cur => {
                          const next = { ...cur };
                          for (const id of multiSelectedIds) {
                            const p = next[id];
                            if (!p) continue;
                            next[id] = {
                              ...p,
                              x: Math.max(0.02, Math.min(0.98, p.x + stepX)),
                              y: Math.max(0.02, Math.min(0.98, p.y + stepY)),
                            };
                          }
                          return next;
                        }, { touchedIds: multiSelectedIds });
                      }}
                      onClear={() => setMultiSelectedIds([])}
                      onClose={() => setMultiSelectedIds([])}
                    />
                  </div>
                )}

                {/* 1c. VTT Objects (Design mode only — moved from top bar) */}
                {vttMode === 'design' && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickDrawOpen(false);
                        setLightingOpen(false);
                        setPlacingLight(false);
                        setPropsMenuOpen(o => !o);
                      }}
                      title={`Objetos del mapa (${(vttShortcuts.objects || 'x').toUpperCase()} · Explosivos, Cofres, Notas, Escenario)`}
                      className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                        placingPropKind || propsMenuOpen
                          ? 'bg-[#7c2d12] text-[#ffedd5] shadow-md ring-1 ring-[#fb923c]/75'
                          : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <i className="ph-bold ph-package text-lg"></i>
                      <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>{(vttShortcuts.objects || 'x').toUpperCase()}</span>
                      {mapProps.length > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#fb923c] text-[#1a0e05] text-[9px] font-black flex items-center justify-center">
                          {mapProps.length}
                        </span>
                      )}
                    </button>
                    {propsMenuOpen && (
                      <VttPropsPicker
                        align="rail"
                        mapPropsCount={mapProps.length}
                        onSelectProp={(pt) => {
                          setPlacingPropKind(pt.id);
                          setPropsMenuOpen(false);
                          setPendingPhysicalAction(null);
                          setPendingWeaponAttack(null);
                          setPendingSpellAoe(null);
                          setPendingSpellTarget(null);
                          setPortalToast(`Haz clic en el mapa para colocar ${pt.name} (clic der. cancela)`);
                          setTimeout(() => setPortalToast(''), 2400);
                        }}
                        onClearAll={() => { updateMapProps([]); setPropsMenuOpen(false); }}
                      />
                    )}
                  </div>
                )}

                {/* 1c-2. Map States / Toggleable Events (Estado A <-> B) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setMapEventsOpen(v => !v);
                      setPropsMenuOpen(false);
                      setLightingOpen(false);
                    }}
                    title="Fases y Eventos del mapa (Estado A ↔ Estado B por celdas)"
                    className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-all ${
                      mapEventsOpen || paintingEventId
                        ? 'bg-[#7c2d12] text-[#ffedd5] shadow-md ring-1 ring-[#f5d07a]/75'
                        : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className="ph-bold ph-stack text-lg"></i>
                    {(mapState.events?.length || 0) > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#d4a84b] text-[#1a0e05] text-[9px] font-black flex items-center justify-center">
                        {mapState.events.filter(e => e.active).length}
                      </span>
                    )}
                  </button>
                  {mapEventsOpen && (
                    <div className="absolute left-full top-0 ml-2 z-[90]">
                      <VttMapEventsPanel
                        mapId={activeMap?.id}
                        mapState={mapState}
                        layerDataUrls={layerDataUrls}
                        isDesignMode={vttMode === 'design'}
                        paintingEventId={paintingEventId}
                        highlightedEventId={highlightedEventId}
                        onSetHighlightedEventId={setHighlightedEventId}
                        previewLayerId={previewLayerId}
                        previewOpacity={stateBPreviewOpacity}
                        onChangePreviewLayer={setPreviewLayerId}
                        onChangePreviewOpacity={setStateBPreviewOpacity}
                        onSetPaintingEventId={(id) => {
                          setPaintingEventId(id);
                          if (id) {
                            setPlacingPropKind(null);
                            setPlacingLight(false);
                            setPortalToast('Haz clic en las celdas del mapa para asignar al evento (clic der. termina)');
                            setTimeout(() => setPortalToast(''), 2600);
                          }
                        }}
                        onChangeMapState={handleChangeMapState}
                        onUpdateLayerDataUrl={handleUpdateLayerDataUrl}
                        onClose={() => {
                          setMapEventsOpen(false);
                          setPaintingEventId(null);
                          setHighlightedEventId(null);
                          setPreviewLayerId(null);
                          setStateBPreviewOpacity(0);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* 1d. Dynamic Lighting & Darkvision */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickDrawOpen(false);
                      setMultiSelectOpen(false);
                      setPropsMenuOpen(false);
                      setLightingOpen(o => {
                        if (o) setPlacingLight(false);
                        return !o;
                      });
                    }}
                    title={`Iluminación ambiental, antorchas y visión nocturna (${(vttShortcuts.light || 'i').toUpperCase()})`}
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      lightingOpen || ambientLightLevel !== 'day'
                        ? 'bg-[#b45309] text-[#fef3c7] shadow-md ring-1 ring-[#fbbf24]/70'
                        : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className={`ph-bold ${ambientLightLevel === 'day' ? 'ph-sun' : 'ph-moon-stars'} text-lg`}></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>{(vttShortcuts.light || 'i').toUpperCase()}</span>
                    {extraLights.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#f59e0b] text-[#1a0e05] text-[9px] font-black flex items-center justify-center">
                        {extraLights.length}
                      </span>
                    )}
                  </button>
                  {lightingOpen && (
                    <div className="absolute left-full top-0 ml-2.5 z-50">
                      <VttLightingBar
                        ambientLevel={ambientLightLevel}
                        setAmbientLevel={setAmbientLightLevel}
                        placingLight={placingLight}
                        setPlacingLight={setPlacingLight}
                        lightRadiusFt={newLightRadiusFt}
                        setLightRadiusFt={setNewLightRadiusFt}
                        extraLightsCount={extraLights.length}
                        onClearLights={() => setExtraLights([])}
                        onClose={() => { setLightingOpen(false); setPlacingLight(false); }}
                      />
                    </div>
                  )}
                </div>

                {/* 2. Measure & Spell AoE group (R) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAreaTool) {
                        setTool(lastAreaTool);
                        setOpenFlyout('measure');
                      } else {
                        setOpenFlyout(f => (f === 'measure' ? null : 'measure'));
                      }
                    }}
                    title={`Medir y Áreas de Conjuro: ${activeAreaMeta.label} (R · 2× R abre menú · Shift+R cicla)`}
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      isAreaTool
                        ? 'bg-[#1a3a6b] text-[#e0f2fe] shadow-md ring-1 ring-[#38bdf8]/75'
                        : openFlyout === 'measure'
                          ? 'bg-[#3d2512] text-[#f2d08b]'
                          : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className={`ph-bold ${activeAreaMeta.icon} text-lg`} style={isAreaTool ? { color: '#7dd3fc' } : undefined}></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>R</span>
                    {pinnedAreas.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#f97316] text-white text-[9px] font-black flex items-center justify-center">
                        {pinnedAreas.length}
                      </span>
                    )}
                    <span
                      className="absolute bottom-1 right-1 w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-65"
                      aria-hidden="true"
                    />
                  </button>

                  {openFlyout === 'measure' && (
                    <div className="absolute left-full top-0 ml-2.5 w-56 rounded-xl bg-[#1a1109]/98 border border-[#8b6914]/70 shadow-2xl p-1.5 text-xs backdrop-blur-md">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                        <span>Medir y Áreas</span>
                        <span className="font-mono text-[9.5px] opacity-75">R · 1–5</span>
                      </div>
                      {AREA_TOOLS.map((at, idx) => (
                        <button
                          key={at.id}
                          type="button"
                          onClick={() => selectTool(at.id)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                            tool === at.id
                              ? 'bg-[#1a3a6b] text-[#e0f2fe]'
                              : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <i className={`ph-bold ${at.icon} text-sm`} style={{ color: tool === at.id ? '#7dd3fc' : at.color }}></i>
                            <span>{at.label}</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            {tool === at.id && <i className="ph-bold ph-check text-xs"></i>}
                            <span className="font-mono text-[9.5px] opacity-55">{idx + 1}</span>
                          </span>
                        </button>
                      ))}
                      {pinnedAreas.length > 0 && (
                        <>
                          <button
                        type="button"
                        onClick={handleToggleShowWallsToPlayers}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-wall text-sm text-[#fb923c]"></i>
                          <span>Mostrar líneas de muro a PJ</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          showWallsToPlayers ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {showWallsToPlayers ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#8b6914]/30" />
                          <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                            <span>Fijadas ({pinnedAreas.length})</span>
                            <button
                              type="button"
                              onClick={() => updatePinnedAreas([])}
                              className="text-[#fca5a5] hover:underline normal-case font-bold"
                            >
                              Borrar todas
                            </button>
                          </div>
                          <div className="max-h-28 overflow-y-auto space-y-0.5 px-1">
                            {pinnedAreas.map(pa => (
                              <div key={pa.id} className="flex items-center justify-between gap-1 px-1.5 py-1 rounded bg-[#2c1a0e]/70 text-[10.5px]">
                                <span className="truncate text-[#f2e0b6] font-bold flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: pa.color }} />
                                  {pa.label || (AREA_TOOLS.find(t => t.id === pa.kind)?.label || 'Área')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updatePinnedAreas(cur => cur.filter(x => x.id !== pa.id))}
                                  className="text-[#fca5a5] hover:text-white px-1"
                                  title="Quitar área fijada"
                                >
                                  <i className="ph-bold ph-x text-[10px]"></i>
                                </button>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                      {ruler && (
                        <>
                          <button
                        type="button"
                        onClick={handleToggleShowWallsToPlayers}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2c1a0e] text-left transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#f2e0b6] font-bold">
                          <i className="ph-bold ph-wall text-sm text-[#fb923c]"></i>
                          <span>Mostrar líneas de muro a PJ</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          showWallsToPlayers ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                        }`}>
                          {showWallsToPlayers ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#8b6914]/30" />
                          <button
                            type="button"
                            onClick={() => { setRuler(null); setOpenFlyout(null); }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold transition-colors"
                          >
                            <i className="ph-bold ph-trash text-sm"></i>
                            <span>Quitar área actual</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Fog of War group (F) — DM only */}
                {!playerPreview && hasGrid && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (tool !== 'fog') {
                          setTool('fog');
                          setOpenFlyout('fog');
                        } else {
                          setOpenFlyout(f => (f === 'fog' ? null : 'fog'));
                        }
                      }}
                      title="Niebla de Guerra (F · 2× F abre menú · [ ] tamaño pincel)"
                      className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                        tool === 'fog'
                          ? 'bg-[#4a1c6b] text-[#f3e8ff] shadow-md ring-1 ring-[#c084fc]/80'
                          : openFlyout === 'fog'
                            ? 'bg-[#3d2512] text-[#f2d08b]'
                            : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <i className="ph-bold ph-cloud-fog text-lg" style={tool === 'fog' ? { color: '#e9d5ff' } : undefined}></i>
                      <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>F</span>
                      {explorationCfg.enabled && (
                        <span
                          title="Exploración progresiva (BG3) activa en este mapa"
                          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#38bdf8] border border-[#1a1109] shadow animate-pulse"
                        />
                      )}
                      <span
                        className="absolute bottom-1 right-1 w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-65"
                        aria-hidden="true"
                      />
                    </button>

                    {openFlyout === 'fog' && (
                      <div className="absolute left-full top-0 ml-2.5 w-64 rounded-xl bg-[#1a1109]/98 border border-[#8b6914]/70 shadow-2xl p-2 text-xs backdrop-blur-md space-y-2">
                        <div className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                          <span>Niebla de Guerra</span>
                          <span className="font-mono text-[9.5px] opacity-75">F · 1–3</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectTool('fog')}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                            tool === 'fog' ? 'bg-[#4a1c6b] text-[#f3e8ff]' : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-cloud-fog text-sm text-[#c084fc]"></i>
                            <span>Pincel de Niebla</span>
                          </span>
                          <span className="flex items-center gap-1.5">
                            {tool === 'fog' && <i className="ph-bold ph-check text-xs"></i>}
                            <span className="font-mono text-[9.5px] opacity-55">1</span>
                          </span>
                        </button>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => { handleCoverAllFog(); setOpenFlyout(null); }}
                            className="px-2 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2d08b] font-bold text-[10.5px] transition-colors"
                          >
                            Cubrir <span className="font-mono opacity-55">2</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => { handleRevealAllFog(); setOpenFlyout(null); }}
                            className="px-2 py-1.5 rounded-lg bg-[#1a5c2a]/80 hover:bg-[#1a5c2a] border border-[#4ade80]/40 text-white font-bold text-[10.5px] transition-colors"
                          >
                            Revelar <span className="font-mono opacity-70">3</span>
                          </button>
                        </div>

                        {/* Optional BG3-style Progressive Exploration controls (per map) */}
                        <div className="pt-2 border-t border-[#8b6914]/35 space-y-2">
                          <button
                            type="button"
                            onClick={handleToggleExplorationEnabled}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#140e08] hover:bg-[#24180d] border border-[#38bdf8]/35 transition-colors text-left"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <i className={`ph-bold ph-flashlight text-sm flex-shrink-0 ${explorationCfg.enabled ? 'text-[#38bdf8]' : 'text-[#a08060]'}`}></i>
                              <span className="font-bold text-[11px] text-[#f2e0b6] truncate">
                                Exploración progresiva
                              </span>
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-black flex-shrink-0 ${
                              explorationCfg.enabled
                                ? 'bg-[#0284c7] text-white'
                                : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                            }`}>
                              {explorationCfg.enabled ? 'ON' : 'OFF'}
                            </span>
                          </button>

                          {/* Dynamic per-PJ vision vs Persistent fog mode */}
                          {explorationCfg.enabled && (
                            <div className="grid grid-cols-2 gap-1">
                              <button
                                type="button"
                                onClick={() => updateExplorationCfg({ dynamicVision: true })}
                                title="Cada PJ solo ve su propio radio de visión; al alejarse queda en penumbra de memoria (sin ver enemigos). Los PJs aliados siempre se ven entre sí."
                                className={`py-1 px-1.5 rounded-lg border text-[9.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                  explorationCfg.dynamicVision
                                    ? 'bg-[#0284c7] border-[#7dd3fc]/80 text-white'
                                    : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e]'
                                }`}
                              >
                                <i className="ph-bold ph-eye text-xs"></i>
                                <span>Dinámica</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => updateExplorationCfg({ dynamicVision: false })}
                                title="Lo revelado por cualquier PJ permanece despejado para todo el grupo"
                                className={`py-1 px-1.5 rounded-lg border text-[9.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                  !explorationCfg.dynamicVision
                                    ? 'bg-[#6b4f0e] border-[#fde68a]/70 text-white'
                                    : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e]'
                                }`}
                              >
                                <i className="ph-bold ph-lock-open text-xs"></i>
                                <span>Persistente</span>
                              </button>
                            </div>
                          )}

                          {/* Scene Lighting Mode: Bright vs Dark (uses per-PJ Darkvision + Torches + Map Lights) */}
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() => updateExplorationCfg({
                                lighting: 'bright',
                                ...(ambientLightLevel === 'night' || ambientLightLevel === 'darkness' ? { ambientLevel: 'day' } : {}),
                              })}
                              title="Luz brillante: todos los PJs ven al mismo radio general"
                              className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                explorationCfg.lighting === 'bright'
                                  ? 'bg-[#b45309] border-[#fde68a]/70 text-white'
                                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e]'
                              }`}
                            >
                              <i className="ph-bold ph-sun text-xs"></i>
                              <span>Luz</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateExplorationCfg({
                                lighting: 'dark',
                                ...(ambientLightLevel === 'day' ? { ambientLevel: 'darkness' } : {}),
                              })}
                              title="Oscuridad / Mazmorra: usa la Visión en la oscuridad de cada raza + antorchas individuales + fuentes de luz del mapa"
                              className={`py-1 px-1.5 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                                explorationCfg.lighting === 'dark'
                                  ? 'bg-[#4c1d95] border-[#c4b5fd]/75 text-white'
                                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e]'
                              }`}
                            >
                              <i className="ph-bold ph-moon-stars text-xs"></i>
                              <span>Oscuridad</span>
                            </button>
                          </div>

                          {explorationCfg.lighting === 'bright' ? (
                            <div className="px-1 space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] text-[#c9a96e]">
                                <span>Radio de visión</span>
                                <span className="font-mono font-bold text-[#7dd3fc]">
                                  {explorationCfg.radiusCells} cas. ({Math.round(explorationCfg.radiusCells * (cfg.grid.scaleValue || 5))} {cfg.grid.scaleUnit || 'ft'})
                                </span>
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {[3, 6, 9, 12].map(rad => (
                                  <button
                                    key={rad}
                                    type="button"
                                    onClick={() => updateExplorationCfg({ radiusCells: rad })}
                                    className={`py-1 rounded text-[10px] font-mono font-bold border transition-colors ${
                                      explorationCfg.radiusCells === rad
                                        ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                                        : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#c9a96e]'
                                    }`}
                                  >
                                    {rad}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="px-0.5 space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                              <div className="text-[9.5px] text-[#c4b5fd] px-1">
                                Visión por raza · pulsa 🔥 para antorcha (40 ft)
                              </div>
                              {activeLightSources.length > 0 && (
                                <div className="text-[9px] text-[#fde68a] bg-[#3b2508]/70 border border-[#f59e0b]/40 rounded px-1.5 py-0.5">
                                  {activeLightSources.length} fuente{activeLightSources.length === 1 ? '' : 's'} de luz en el mapa iluminan a los PJs cercanos
                                </div>
                              )}
                              {playerCreatures.length === 0 ? (
                                <div className="text-[10px] text-[#a08060] px-1 italic">Sin PJs en la lista</div>
                              ) : (
                                playerCreatures.map(pj => {
                                  const profile = getCreatureVisionProfile(pj);
                                  const hasTorch = Boolean(explorationCfg.torches?.[pj.id]);
                                  const effCells = computeCreatureVisionCells(pj, explorationCfg, cfg.grid);
                                  const effFt = profile.isBlinded
                                    ? profile.blindsightFt
                                    : Math.max(profile.bestDarkFt, hasTorch ? 40 : 5);
                                  const senseLabel = profile.isBlinded
                                    ? (profile.blindsightFt > 0 ? `Cegado · Ciega ${profile.blindsightFt}ft` : 'Cegado')
                                    : profile.blindsightFt > 0 && profile.blindsightFt >= profile.darkvisionFt
                                      ? `Ciega ${profile.blindsightFt}ft`
                                      : profile.truesightFt > 0 && profile.truesightFt >= profile.darkvisionFt
                                        ? `Verdadera ${profile.truesightFt}ft`
                                        : profile.darkvisionFt > 0
                                          ? `Osc. ${profile.darkvisionFt}ft`
                                          : 'Sin vis. osc.';
                                  return (
                                    <div
                                      key={pj.id}
                                      className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-md bg-[#140e08] border border-[#8b6914]/30"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="text-[10.5px] font-bold text-[#f2e0b6] truncate leading-tight">
                                          {pj.name}
                                        </div>
                                        <div className="text-[9px] text-[#a08060] truncate">
                                          {senseLabel} · <span className="text-[#7dd3fc] font-mono">{effFt}ft ({effCells}c)</span>
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => togglePlayerTorch(pj.id)}
                                        title={hasTorch ? 'Apagar antorcha / Luz' : 'Encender antorcha / conjuro Luz (40 ft)'}
                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors flex-shrink-0 ${
                                          hasTorch
                                            ? 'bg-[#b45309] border-[#fde68a] text-white shadow'
                                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#a08060]'
                                        }`}
                                      >
                                        🔥
                                      </button>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => { handleCoverAndExplore(); setOpenFlyout(null); }}
                            title="Cubre todo el mapa con niebla, activa la exploración progresiva y revela automáticamente alrededor de los PJs respetando muros y puertas cerradas"
                            className="w-full py-1.5 px-2.5 rounded-lg bg-[#0c4a6e] hover:bg-[#0369a1] border border-[#38bdf8]/55 text-[#e0f2fe] font-bold text-[10.5px] flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <i className="ph-bold ph-eye text-xs"></i>
                            <span>Cubrir todo y revelar PJs</span>
                          </button>
                          <div className="px-1 text-[9.5px] text-[#a08060] leading-snug">
                            Al mover PJs o abrir puertas se despeja la niebla respetando muros (estilo BG3).
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 4. Tactical Terrain group (T): Design mode only */}
                {!playerPreview && vttMode === 'design' && hasGrid && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isTerrainGroupActive) {
                          setTool(lastTerrainTool);
                          setOpenFlyout('terrain');
                        } else {
                          setOpenFlyout(f => (f === 'terrain' ? null : 'terrain'));
                        }
                      }}
                      title={`Terreno Táctico: ${activeTerrainMeta.label} (T · 2× T abre menú · Shift+T cicla · [ ] tamaño)`}
                      className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                        isTerrainGroupActive
                          ? 'bg-[#7c2d12] text-[#ffedd5] shadow-md ring-1 ring-[#fb923c]/80'
                          : openFlyout === 'terrain'
                            ? 'bg-[#3d2512] text-[#f2d08b]'
                            : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <i className={`ph-bold ${activeTerrainMeta.icon} text-lg`}></i>
                      <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>T</span>
                      <span
                        className="absolute bottom-1 right-1 w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-65"
                        aria-hidden="true"
                      />
                    </button>

                    {openFlyout === 'terrain' && (
                      <div className="absolute left-full top-0 ml-2.5 w-60 rounded-xl bg-[#1a1109]/98 border border-[#8b6914]/70 shadow-2xl p-1.5 text-xs backdrop-blur-md">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                          <span>Terreno Táctico</span>
                          <span className="font-mono text-[9.5px] opacity-75">T · 1–5</span>
                        </div>
                        {terrainBrushes.map((bt, idx) => (
                          <div key={bt.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => selectTool(bt.id)}
                              title={bt.desc}
                              className={`flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                                tool === bt.id
                                  ? 'bg-[#7c2d12] text-[#ffedd5]'
                                  : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <i className={`ph-bold ${bt.icon} text-sm`}></i>
                                <span>{bt.label}</span>
                              </span>
                              <span className="flex items-center gap-1.5">
                                {tool === bt.id && <i className="ph-bold ph-check text-xs"></i>}
                                <span className="font-mono text-[9.5px] opacity-55">{idx + 1}</span>
                              </span>
                            </button>
                            {bt.id === 'elevation' && (
                              <select
                                value={elevationValue}
                                onClick={e => e.stopPropagation()}
                                onChange={e => {
                                  setElevationValue(parseInt(e.target.value, 10) || 0);
                                  selectTool('elevation');
                                }}
                                className="bg-[#2c1a0e] border border-[#34d399]/50 rounded-md px-1.5 py-1 text-[10.5px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                              >
                                {[5, 10, 15, 20, 30, -5, -10, -20].map(v => (
                                  <option key={v} value={v} className="bg-[#2c1a0e] text-[#f2e0b6]">
                                    {v > 0 ? `+${v}ft` : `${v}ft`}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ))}
                      <div className="my-1 border-t border-[#8b6914]/30" />
                        <button
                          type="button"
                          onClick={() => selectTool('eraser')}
                          title="Borrar todas las capas (niebla, terreno, cobertura y altura) de una casilla"
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                            tool === 'eraser'
                              ? 'bg-[#7a1c1c] text-white'
                              : 'text-[#fca5a5] hover:bg-[#2c1a0e]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-eraser text-sm"></i>
                            <span>Limpiar casilla</span>
                          </span>
                          {tool === 'eraser' && <i className="ph-bold ph-check text-xs"></i>}
                        </button>
                        <div className="px-2 pt-1.5 pb-0.5 text-[10px] text-[#a08060] leading-snug">
                          Clic der. vuelve a Mover peanas
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. Walls, Doors & Climbable Barriers group (B): Design mode only */}
                {vttMode === 'design' && (() => {
                  const activeWallMeta = WALL_TOOLS.find(w => w.id === tool) || WALL_TOOLS.find(w => w.id === lastWallTool) || WALL_TOOLS[0];
                  return (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isWallTool) {
                            setTool(lastWallTool);
                            setDraftWall(null);
                            setOpenFlyout('walls');
                          } else {
                            setOpenFlyout(f => (f === 'walls' ? null : 'walls'));
                          }
                        }}
                        title={`Muros, Puertas y Escalables: ${activeWallMeta.label} (B · 2× B abre menú · Shift+B cicla)`}
                        className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                          isWallTool
                            ? 'bg-[#7c2d12] text-[#ffedd5] shadow-md ring-1 ring-[#fb923c]/80'
                            : openFlyout === 'walls'
                              ? 'bg-[#3d2512] text-[#f2d08b]'
                              : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                        }`}
                      >
                        <i className={`ph-bold ${activeWallMeta.icon} text-lg`} style={isWallTool ? { color: activeWallMeta.color } : undefined}></i>
                        <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>B</span>
                        {walls.length > 0 && (
                          <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#ea580c] text-white text-[9px] font-black flex items-center justify-center">
                            {walls.length}
                          </span>
                        )}
                        <span
                          className="absolute bottom-1 right-1 w-0 h-0 border-l-[5px] border-l-transparent border-b-[5px] border-b-current opacity-65"
                          aria-hidden="true"
                        />
                      </button>

                      {openFlyout === 'walls' && (
                        <div className="absolute left-full top-0 ml-2.5 w-60 rounded-xl bg-[#1a1109]/98 border border-[#8b6914]/70 shadow-2xl p-1.5 text-xs backdrop-blur-md">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a08060] flex items-center justify-between">
                            <span>Muros y Barreras</span>
                            <span className="font-mono text-[9.5px] opacity-75">B · 1–4</span>
                          </div>
                          {WALL_TOOLS.map((wt, idx) => (
                            <div key={wt.id} className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => selectTool(wt.id)}
                                title={wt.desc}
                                className={`flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg font-bold transition-colors ${
                                  tool === wt.id
                                    ? wt.id === 'wall-eraser' ? 'bg-[#7a1c1c] text-white' : 'bg-[#7c2d12] text-[#ffedd5]'
                                    : 'text-[#f2e0b6] hover:bg-[#2c1a0e]'
                                }`}
                              >
                                <span className="flex items-center gap-2">
                                  <i className={`ph-bold ${wt.icon} text-sm`} style={{ color: wt.color }}></i>
                                  <span>{wt.label}</span>
                                </span>
                                <span className="flex items-center gap-1.5">
                                  {tool === wt.id && <i className="ph-bold ph-check text-xs"></i>}
                                  <span className="font-mono text-[9.5px] opacity-55">{idx + 1}</span>
                                </span>
                              </button>
                              {wt.id === 'climbable' && (
                                <select
                                  value={climbDc}
                                  onClick={e => e.stopPropagation()}
                                  onChange={e => {
                                    setClimbDc(parseInt(e.target.value, 10) || 0);
                                    selectTool('climbable');
                                  }}
                                  title="CD de Atletismo de referencia (solo visible para el DM)"
                                  className="bg-[#2c1a0e] border border-[#34d399]/50 rounded-md px-1.5 py-1 text-[10.5px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                                >
                                  <option value={0} className="bg-[#2c1a0e] text-[#f2e0b6]">Sin CD</option>
                                  {[10, 12, 13, 15, 17, 18, 20, 22, 25].map(dc => (
                                    <option key={dc} value={dc} className="bg-[#2c1a0e] text-[#f2e0b6]">CD {dc}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                          ))}
                          <div className="my-1 border-t border-[#8b6914]/30" />
                          <button
                            type="button"
                            onClick={handleToggleShowWallsToPlayers}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] transition-colors text-[11px]"
                            title="Si tu mapa ya tiene paredes dibujadas, déjalo en NO para que los muros sean invisibles a los jugadores pero bloqueen el movimiento"
                          >
                            <span className="font-bold text-[#d4b895]">Muros visibles a PJ</span>
                            <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                              showWallsToPlayers ? 'bg-[#1a5c2a] text-white' : 'bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40'
                            }`}>{showWallsToPlayers ? 'SÍ' : 'NO'}</span>
                          </button>
                          {walls.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                pushDmUndo({ kind: 'walls', prevWalls: [...(wallsRef.current || [])] });
                                updateWalls([], { syncNow: true });
                                setOpenFlyout(null);
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 mt-0.5 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold text-[11px] transition-colors"
                            >
                              <i className="ph-bold ph-trash text-xs"></i>
                              <span>Borrar todos ({walls.length})</span>
                            </button>
                          )}
                          <div className="px-2 pt-1.5 pb-0.5 text-[10px] text-[#a08060] leading-snug">
                            Clic encadena · Clic der. corta trazo · Shift libre
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 5.5. Interactive Pins / Portals / Objects (P): Design mode only */}
                {!playerPreview && vttMode === 'design' && (
                  <button
                    type="button"
                    onClick={() => selectTool(tool === 'pin' ? 'move' : 'pin')}
                    title="Colocar Portal de Escena, Objeto/Trampa o Nota DM (P · clic en el mapa para añadir)"
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      tool === 'pin'
                        ? 'bg-[#0284c7] text-white shadow-md ring-2 ring-[#7dd3fc]/90'
                        : 'text-[#7dd3fc] hover:text-white hover:bg-[#0c4a6e]/60'
                    }`}
                  >
                    <i className="ph-bold ph-map-pin text-lg"></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>P</span>
                    {mapPins.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0284c7] text-white text-[9px] font-black flex items-center justify-center">
                        {mapPins.length}
                      </span>
                    )}
                  </button>
                )}

                {/* 5.6. Adjust Map Grid & Crop (G): Design mode only */}
                {vttMode === 'design' && imageSrc && (
                  <button
                    type="button"
                    onClick={() => setGridEditorOpen(true)}
                    title="Ajustar Cuadrícula, Escala y Encuadre del mapa (G)"
                    className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                      gridEditorOpen
                        ? 'bg-[#b45309] text-white shadow-md ring-2 ring-[#fde68a]/80'
                        : 'text-[#fde68a] hover:text-white hover:bg-[#78350f]/75'
                    }`}
                  >
                    <i className="ph-bold ph-grid-four text-lg"></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>G</span>
                  </button>
                )}

                {/* 6. Ping / Señalar (Alt + clic) */}
                <button
                  type="button"
                  onClick={() => selectTool(tool === 'ping' ? 'move' : 'ping')}
                  title="Señalar / Ping en el mapa para todos (Alt + clic en cualquier modo)"
                  className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all ${
                    tool === 'ping'
                      ? 'bg-[#854d0e] text-[#fef08a] shadow-md ring-1 ring-[#facc15]/80'
                      : 'text-[#d4b895] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                  }`}
                >
                  <i className="ph-bold ph-broadcast text-lg"></i>
                  <span className={`absolute top-0.5 left-0.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>Alt</span>
                </button>

                <div className="w-6 h-px bg-[#8b6914]/35 my-0.5" />

                {/* Quick utilities: Lock Map (L), Toggle Terrain Visibility, Undo (Ctrl+Z) */}
                <button
                  type="button"
                  onClick={() => setMapLocked(v => !v)}
                  title={mapLocked ? 'Mapa fijo — clic para permitir arrastrar el fondo (L · o mantén Espacio)' : 'Mapa libre — clic para fijar el fondo (L)'}
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    mapLocked
                      ? 'bg-[#3d2512] text-[#d4a84b] border border-[#8b6914]/45'
                      : 'text-[#a08060] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                  }`}
                >
                  <i className={`ph-bold ${mapLocked ? 'ph-lock-simple' : 'ph-lock-simple-open'} text-base`}></i>
                  <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>L</span>
                </button>

                {!playerPreview && hasGrid && (
                  <button
                    type="button"
                    onClick={() => setShowTerrainLayers(v => !v)}
                    title={showTerrainLayers ? 'Ocultar capas de terreno (C · no afecta a la Niebla)' : 'Mostrar capas de terreno (C)'}
                    className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                      showTerrainLayers
                        ? 'text-[#fbbf24] hover:bg-[#2c1a0e]'
                        : 'text-[#786148] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className={`ph-bold ${showTerrainLayers ? 'ph-mountains' : 'ph-eye-slash'} text-base`}></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>C</span>
                  </button>
                )}

                {!playerPreview && walls.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowWallsDm(v => !v)}
                    title={showWallsDm ? 'Ocultar líneas de muros en tu vista de DM (O · siguen activos)' : 'Mostrar líneas de muros en tu vista de DM (O)'}
                    className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                      showWallsDm
                        ? 'text-[#fb923c] hover:bg-[#2c1a0e]'
                        : 'text-[#786148] hover:text-[#f2e0b6] hover:bg-[#2c1a0e]'
                    }`}
                  >
                    <i className={`ph-bold ${showWallsDm ? 'ph-wall' : 'ph-eye-slash'} text-base`}></i>
                    <span className={`absolute top-1 left-1.5 font-mono leading-none pointer-events-none transition-all ${keyBadgeCls}`}>O</span>
                  </button>
                )}

                {!playerPreview && (
                <button
                  type="button"
                  disabled={dmUndoCount === 0}
                  onClick={handleDmUndo}
                  title={dmUndoCount > 0 ? `Deshacer último cambio (${dmUndoCount}) · Ctrl+Z` : 'Nada que deshacer (Ctrl+Z)'}
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    dmUndoCount > 0
                      ? 'text-[#f2d08b] hover:bg-[#2c1a0e]'
                      : 'text-[#6b533b]/45 cursor-not-allowed'
                  }`}
                >
                  <i className="ph-bold ph-arrow-u-up-left text-base"></i>
                  {altPressed && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 py-px rounded bg-[#facc15] text-[#1a0e05] font-mono text-[7.5px] font-black leading-none shadow pointer-events-none whitespace-nowrap">
                      ^Z
                    </span>
                  )}
                  {dmUndoCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#d4a84b] text-[#1a0e05] text-[8.5px] font-black flex items-center justify-center">
                      {dmUndoCount}
                    </span>
                  )}
                </button>
                )}
              </div>
            );
          })()}

          {/* Compact floating zoom pill (bottom-left of viewport) */}
          {/* Ambient Weather + Vignette + Scene Transition */}
          <VttWeatherCanvas
            weather={activeWeather}
            active={Boolean(isVisible && activeMap && vttMode !== 'structure')}
          />
          {activeMap && <div className="vtt-map-vignette" aria-hidden="true" />}
          <VttSceneTransition
            sceneKey={activeMap?.id || null}
            title={activeMap?.title || ''}
            subtitle={turnIndex >= 0 ? `Ronda ${round}` : ''}
            active={Boolean(isVisible && activeMap && vttMode !== 'structure')}
          />
          {activeMap && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute bottom-3 left-3 z-30 inline-flex items-center bg-[#1a1109]/92 border border-[#8b6914]/55 rounded-xl overflow-hidden shadow-xl text-[11px] backdrop-blur-sm"
            >
              <button
                type="button"
                onClick={() => setZoom(z => {
                  const nextZ = Math.max(0.6, +(z / 1.2).toFixed(2));
                  if (mapLocked) setPan(p => clampLockedPan(p, nextZ));
                  return nextZ;
                })}
                className="px-2 py-1.5 text-[#f2d08b] hover:bg-[#2c1a0e] font-bold transition-colors"
                title="Alejar zoom"
              >−</button>
              <button
                type="button"
                onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
                className="px-2 py-1.5 font-mono text-[10.5px] text-[#f2e0b6] hover:bg-[#2c1a0e] transition-colors"
                title="Restablecer zoom al 100% y centrar mapa"
              >{Math.round(zoom * 100)}%</button>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(4.5, +(z * 1.2).toFixed(2)))}
                className="px-2 py-1.5 text-[#f2d08b] hover:bg-[#2c1a0e] font-bold transition-colors"
                title="Acercar zoom"
              >+</button>
            </div>
          )}

          {/* Compact floating terrain legend & toggle (never hides Fog of War) */}
          {activeMap && (
            <TacticalTerrainLegend
              cellLayers={cellLayers}
              showTerrainLayers={showTerrainLayers}
              onToggleTerrainLayers={() => setShowTerrainLayers(v => !v)}
            />
          )}

          {/* BG3-style floating Top Initiative Portrait Bar */}
          {activeMap && vttMode !== 'structure' && placedCreatures.length > 0 && (() => {
            const barCreatures = playerPreview
              ? placedCreatures.filter(c => {
                  const entry = placements[c.id];
                  if (!entry || entry.hidden) return false;
                  const isControlled = previewSimPlayerId && entry.controlledBy === previewSimPlayerId;
                  if (c.type !== 'player' && !isControlled && cfg.grid.type !== 'none') {
                    const occKeys = getOccupiedCellKeys(entry.x, entry.y, entry.size || 1, cfg.grid, refW, refH);
                    if (previewLiveVisibleCells) {
                      if (occKeys.length > 0 && !occKeys.some(k => previewLiveVisibleCells.has(k))) return false;
                    } else if (occKeys.length > 0 && occKeys.every(k => Boolean(cellLayers[k]?.fog))) {
                      return false;
                    }
                  }
                  return true;
                })
              : placedCreatures;

            return (
              <VttInitiativeBar
                creatures={barCreatures}
                placements={placements}
                round={round}
                turnIndex={turnIndex}
                activeCreatureId={activeCreatureId}
                activeGroupId={activeGroupId}
                selectedCreatureId={selectedCreatureId}
                combatDrawerId={combatDrawerId}
                factions={factions}
                isPlayerView={playerPreview}
                offsetTop={Boolean(playerPreview || placingCreatureId || pendingSpellAoe || pendingSpellTarget || pendingWeaponAttack)}
                onSelectCreature={(id) => {
                  if (playerPreview && !isPreviewControllable(id)) {
                    if (placements[id]) handleCenterOnToken(id);
                    return;
                  }
                  setSelectedCreatureId(id);
                  if (placements[id]) {
                    setActionMenuCreatureId(prev => (prev === id ? null : id));
                  } else {
                    openCombatDrawer(id);
                  }
                }}
                onContextMenuCreature={!playerPreview ? (e, id) => handleViewportContextMenu(e, id) : null}
                onPrevTurn={onPrevTurn}
                onNextTurn={onNextTurn}
                onStartCombat={!playerPreview && combatActions?.onStartCombatFromMap ? handleRollNonPlayerInitiatives : null}
              />
            );
          })()}

          {/* BG3 Turn Economy (Top-Right of map) + Slim Customizable Hotbar (Bottom-Center of map) */}
          {activeMap && vttMode !== 'structure' && (() => {
            const simFallbackId = previewSimPlayerId || previewPlayerId || playerCreatures[0]?.id || null;
            const ecoId = playerPreview
              ? (isPreviewControllable(selectedCreatureId)
                  ? selectedCreatureId
                  : (turnIndex >= 0 && isPreviewControllable(activeCreatureId))
                    ? activeCreatureId
                    : simFallbackId)
              : (selectedCreatureId || (turnIndex >= 0 ? activeCreatureId : null));
            const ecoCreature = ecoId ? creatureMap.get(ecoId) : null;
            if (!ecoCreature || !placements[ecoId]) return null;
            return (
              <VttTurnEconomyBar
                creature={ecoCreature}
                economy={turnEconomy[ecoId] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false }}
                helpBuff={helpBuffs[ecoId] || null}
                creaturesList={placedCreatures}
                allEconomies={turnEconomy}
                isActiveTurn={turnIndex >= 0 && ecoId === activeCreatureId}
                combatActive={turnIndex >= 0}
                isPlayerView={playerPreview}
                onEndTurn={onNextTurn}
                onGrantMoveFeet={handleGrantMoveFeet}
                onUpdateClassResource={combatActions?.onUpdateClassResource}
                onOpenActionMenu={(cid) => setActionMenuCreatureId(prev => (prev === cid ? null : cid))}
                onToggleResource={(cid, kind) => {
                  setTurnEconomy(prev => {
                    const cur = prev[cid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false };
                    const nextVal = cur[kind] === false ? true : false;
                    return {
                      ...prev,
                      [cid]: {
                        ...cur,
                        [kind]: nextVal,
                        ...(kind === 'action' ? { attacksRemaining: 0 } : {}),
                      },
                    };
                  });
                }}
                onResetEconomy={(cid) => {
                  const prevMap = turnEconomyRef.current || {};
                  const nextMap = {
                    ...prevMap,
                    [cid]: { action: true, bonus: true, reaction: true, moveUsedFt: 0, bonusMoveFt: 0, dashed: false, disengaged: false, shieldAcBonus: 0, attacksRemaining: 0 },
                  };
                  turnEconomyRef.current = nextMap;
                  setTurnEconomy(nextMap);
                  if (isThisMapLive && onSetBoardSettings && (Number(prevMap[cid]?.bonusMoveFt) || 0) > 0) {
                    const byId = {};
                    Object.entries(nextMap).forEach(([k, v]) => {
                      const b = Math.max(0, Math.round(Number(v?.bonusMoveFt) || 0));
                      if (b > 0) byId[k] = b;
                    });
                    onSetBoardSettings({
                      turnBonusMoveFt: Object.keys(byId).length > 0 ? { round, turnIndex, byId } : null,
                    });
                  }
                }}
              />
            );
          })()}

          {/* Pending Physical Action Banner (BG3 Shove / Jump / Help / Throw Potion) */}
          {pendingPhysicalAction && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className={`absolute top-[56px] left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border-2 shadow-2xl text-xs font-bold backdrop-blur-md ${
                pendingPhysicalAction.kind === 'shove'
                  ? 'bg-[#3a1f0a]/95 border-[#fb923c] text-[#ffedd5]'
                  : pendingPhysicalAction.kind === 'jump'
                    ? 'bg-[#0c2d48]/95 border-[#38bdf8] text-[#e0f2fe]'
                    : 'bg-[#0f3322]/95 border-[#4ade80] text-[#dcfce7]'
              }`}
            >
              <i className={`ph-bold ${
                pendingPhysicalAction.kind === 'shove'
                  ? 'ph-hand-palm text-[#fb923c]'
                  : pendingPhysicalAction.kind === 'jump'
                    ? 'ph-arrow-arc-right text-[#38bdf8]'
                    : pendingPhysicalAction.kind === 'help'
                      ? 'ph-first-aid-kit text-[#4ade80]'
                      : 'ph-flask text-[#4ade80]'
              } text-sm animate-pulse`}></i>
              <span>
                {pendingPhysicalAction.kind === 'shove'
                  ? 'Empujar (Shove) — Haz clic en un objetivo adyacente (5 ft)'
                  : pendingPhysicalAction.kind === 'jump'
                    ? `Saltar (máx. ${pendingPhysicalAction.rangeFt} ft) — Haz clic en el mapa para aterrizar`
                    : pendingPhysicalAction.kind === 'help'
                      ? 'Ayudar (5 ft) — Haz clic en un aliado adyacente'
                      : `${pendingPhysicalAction.potionItem?.name ? `Lanzar ${pendingPhysicalAction.potionItem.name}` : 'Lanzar poción'} — Haz clic en un aliado a ≤ 20 ft`}
              </span>
              <button
                type="button"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => { e.stopPropagation(); setPendingPhysicalAction(null); }}
                className="px-2 py-0.5 rounded-full bg-[#1c120a] hover:bg-[#2c1a0e] text-[#f2e0b6] text-[10px] font-bold transition-colors"
              >
                Cancelar (Esc)
              </button>
            </div>
          )}

          {/* Pending Weapon Attack Target + BG3 Approach Banner */}
          {pendingWeaponAttack && (() => {
            const plan = pendingWeaponAttack.proposedApproach;
            const hoveredC = pendingWeaponAttack.hoveredTargetId
              ? creatureMap.get(pendingWeaponAttack.hoveredTargetId)
              : null;
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className="absolute top-[56px] left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#3a1515]/95 border-2 border-[#f59e0b] text-[#fef3c7] shadow-2xl text-xs font-bold backdrop-blur-md"
              >
                <i className="ph-bold ph-sword text-sm text-[#fbbf24] animate-pulse"></i>
                <span>
                  <strong className="text-white">{pendingWeaponAttack.weapon.name}</strong> ({pendingWeaponAttack.rangeInfo.label}) —{' '}
                  {hoveredC && plan ? (
                    plan.unreachable
                      ? `Sin ruta hacia ${hoveredC.name}`
                      : plan.needsMove
                        ? `Clic: mover ${plan.moveFt} ft${!plan.withinSpeed ? ` (excede ${pendingWeaponAttack.speedFt} ft)` : ''} y atacar a ${hoveredC.name}`
                        : `Clic: atacar a ${hoveredC.name}${plan.longRangeDisadvantage ? ' (Alcance largo · Desv.)' : ''}`
                  ) : (
                    'Haz clic en un objetivo (si está lejos propondrá ruta de acercamiento)'
                  )}
                </span>
                <button
                  type="button"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); setPendingWeaponAttack(null); }}
                  className="px-2 py-0.5 rounded-full bg-[#1c120a] hover:bg-[#2c1a0e] text-[#fde68a] text-[10px] font-bold transition-colors"
                >
                  Cancelar (Esc)
                </button>
              </div>
            );
          })()}

          {/* Pending Spell Target selection banner */}
          {pendingSpellTarget && (() => {
            const sel = pendingSpellTarget.selections || {};
            const assignedCount = pendingSpellTarget.repeatable
              ? Object.values(sel).reduce((a, b) => a + b, 0)
              : Object.keys(sel).length;
            const maxT = Math.max(1, Number(pendingSpellTarget.maxTargets) || 1);
            const isHeal = pendingSpellTarget.isHealing;
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className={`absolute top-[56px] left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border-2 shadow-2xl text-xs font-bold backdrop-blur-md ${
                  isHeal
                    ? 'bg-[#0f3322]/95 border-[#4ade80] text-[#dcfce7]'
                    : 'bg-[#2a153a]/95 border-[#c084fc] text-[#f3e8ff]'
                }`}
              >
                <i className={`ph-bold ${isHeal ? 'ph-heart-straight text-[#4ade80]' : 'ph-crosshair text-[#c084fc]'} text-sm animate-pulse`}></i>
                <span>
                  <strong className="text-white">{pendingSpellTarget.spellName}</strong>
                  {maxT > 1
                    ? ` · ${assignedCount}/${maxT} ${pendingSpellTarget.repeatable ? `${pendingSpellTarget.projectileLabel}s` : 'objetivos'} (clic +1 · clic der. −1)`
                    : ` · Haz clic en el objetivo${pendingSpellTarget.rangeLabel ? ` (${pendingSpellTarget.rangeLabel})` : ''}`}
                </span>
                {assignedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => confirmPendingSpellTarget(pendingSpellTarget, sel)}
                    className="px-2.5 py-0.5 rounded-full bg-[#15803d] hover:bg-[#16a34a] text-white text-[10.5px] font-extrabold transition-colors"
                  >
                    Confirmar ({assignedCount})
                  </button>
                )}
                <button
                  type="button"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); setPendingSpellTarget(null); }}
                  className="px-2 py-0.5 rounded-full bg-[#1c120a] hover:bg-[#2c1a0e] text-[#f2e0b6] text-[10px] font-bold transition-colors"
                >
                  Cancelar (Esc)
                </button>
              </div>
            );
          })()}

          {/* Expedition 33-style Floating Token Action Menu */}
          {actionMenuCreatureId && !draggingToken && !pendingSpellAoe && !pendingSpellTarget && !pendingWeaponAttack && !placingCreatureId && (() => {
            const targetC = creatureMap.get(actionMenuCreatureId);
            const pos = placements[actionMenuCreatureId];
            if (!targetC || !pos) return null;
            const vpRect = viewportRef.current?.getBoundingClientRect();
            const boxRect = mapBoxRef.current?.getBoundingClientRect();
            if (!vpRect || !boxRect) return null;
            const tokenX = (boxRect.left - vpRect.left) + pos.x * boxRect.width;
            const tokenY = (boxRect.top - vpRect.top) + pos.y * boxRect.height;
            const flipLeft = tokenX > vpRect.width * 0.48;
            const anchorX = Math.max(16, Math.min(vpRect.width - 16, flipLeft ? tokenX - 28 : tokenX + 28));
            const anchorY = Math.max(110, Math.min(vpRect.height - 130, tokenY));
            return (
              <VttTokenActionMenu
                creature={targetC}
                economy={turnEconomy[targetC.id] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false }}
                isPlayerView={playerPreview}
                anchorX={anchorX}
                anchorY={anchorY}
                flipLeft={flipLeft}
                onOpenFullSheet={(tab) => {
                  setActionMenuCreatureId(null);
                  openCombatDrawer(targetC.id, tab || 'combate');
                }}
                onUpdateClassResource={combatActions?.onUpdateClassResource}
                onSendLogEntry={onSendLogEntry}
                onClose={() => setActionMenuCreatureId(null)}
              />
            );
          })()}

          {/* Pending Spell AoE placement banner */}
          {pendingSpellAoe && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#3a1515]/95 border-2 border-[#f97316] text-[#fed7aa] shadow-2xl text-xs font-bold backdrop-blur-md"
            >
              <i className="ph-bold ph-sparkle text-sm text-[#fb923c] animate-pulse"></i>
              <span>
                <strong className="text-white">{pendingSpellAoe.spellName}</strong> ({pendingSpellAoe.areaLabel}) — {(pendingSpellAoe.areaKind === 'cone' || pendingSpellAoe.areaKind === 'ray') ? (pendingSpellAoe.origin ? 'Apunta y haz clic para lanzar' : 'Clic para origen del conjuro') : 'Haz clic en el mapa para soltar'}
              </span>
              <button
                type="button"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => { e.stopPropagation(); setPendingSpellAoe(null); setTool('move'); }}
                className="px-2 py-0.5 rounded-full bg-[#1c120a] hover:bg-[#2c1a0e] text-[#fed7aa] text-[10px] font-bold transition-colors"
              >
                Cancelar (Esc)
              </button>
            </div>
          )}

          {/* Click-to-place active token banner */}
          {placingCreatureId && (() => {
            const targetC = creatureMap.get(placingCreatureId);
            if (!targetC) return null;
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-[48] flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-[#2c1a0e]/95 border-2 border-[#d4a84b] text-[#f2e0b6] shadow-2xl text-xs font-bold backdrop-blur-md"
              >
                <i className="ph-bold ph-map-pin text-sm text-[#f5d07a] animate-bounce"></i>
                <span>
                  Haz clic en el mapa para colocar a <strong className="text-[#f5d07a]">{targetC.name}</strong>
                </span>
                <button
                  type="button"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); setPlacingCreatureId(null); }}
                  className="px-2 py-0.5 rounded-full bg-[#7a1c1c] hover:bg-[#991b1b] text-white text-[10px] font-bold transition-colors"
                >
                  Cancelar (Esc)
                </button>
              </div>
            );
          })()}

          {/* Strict Absent-Player Curtain in Vista PJ */}
          {playerPreview && vttMode !== 'structure' && (() => {
            const simPlayerId = previewPlayerId || playerCreatures[0]?.id || null;
            const simPlayer = simPlayerId ? playerCreatures.find(p => p.id === simPlayerId) : null;
            const simPlayerOnThisMap = Boolean(simPlayerId && placements?.[simPlayerId]);
            if (effectiveShowToAbsent || simPlayerOnThisMap) return null;
            const simPlayerOtherLoc = simPlayerId ? playerLocations.get(simPlayerId) : null;
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className="absolute inset-0 z-[40] bg-[#0b0704] flex items-center justify-center p-6 text-center"
              >
                <div className="max-w-sm rounded-2xl bg-[#1c120a] border border-[#38bdf8]/45 p-6 space-y-3 shadow-2xl">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[#0c4a6e]/45 border border-[#38bdf8]/50 flex items-center justify-center">
                    <i className="ph-bold ph-eye-slash text-2xl text-[#7dd3fc]"></i>
                  </div>
                  <h3 className="font-cinzel font-bold text-base text-[#e0f2fe]">
                    {simPlayer ? `${simPlayer.name} no está en esta escena` : 'Sin personaje en esta escena'}
                  </h3>
                  <p className="text-xs text-[#bae6fd]/85 leading-relaxed">
                    No ve nada de este mapa porque su peana no está colocada aquí (y el mapa no está en modo global).
                  </p>
                  {simPlayerOtherLoc?.mapId && simPlayerOtherLoc.mapId !== activeMap?.id ? (
                    <button
                      type="button"
                      onClick={() => setSelectedMapId(simPlayerOtherLoc.mapId)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold shadow transition-colors"
                    >
                      <i className="ph-bold ph-arrow-right text-sm"></i>
                      <span>Ir a la escena de {simPlayer?.name || 'PJ'} ({simPlayerOtherLoc.mapTitle})</span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-[#a08060] italic">
                      Coloca su peana en algún mapa para simular su vista.
                    </p>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Floating Player-View Preview indicator pill (full simulation across map, sheet, bag & shop) */}
          {playerPreview && vttMode !== 'structure' && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-[4.5rem] left-3 z-[45] flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0c4a6e]/95 border border-[#38bdf8] text-[#e0f2fe] shadow-2xl text-[10.5px] font-bold backdrop-blur-md flex-wrap"
            >
              <i className="ph-bold ph-eye text-sm text-[#7dd3fc]"></i>
              <span>Vista PJ</span>
              {playerCreatures.length > 0 && (() => {
                const activeSimId = previewPlayerId || playerCreatures[0]?.id || '';
                const activeSimLoc = activeSimId ? playerLocations.get(activeSimId) : null;
                return (
                  <>
                    <select
                      value={activeSimId}
                      onChange={e => {
                        const nextId = e.target.value;
                        handleSelectPreviewPlayer(nextId);
                        if (combatDrawerId) setCombatDrawerId(nextId);
                      }}
                      className="bg-[#082f49] border border-[#38bdf8]/60 rounded-full px-2 py-0.5 text-[10.5px] font-bold text-[#e0f2fe] focus:outline-none"
                      title="Elegir qué PJ estás simulando en Vista PJ (cambia automáticamente a su escena)"
                    >
                      {playerCreatures.map(p => {
                        const loc = playerLocations.get(p.id);
                        const suffix = splitScenesCount > 1
                          ? (loc?.mapTitle ? ` (${loc.mapTitle})` : ' (Sin mapa)')
                          : (!loc?.mapId ? ' (Sin mapa)' : '');
                        return (
                          <option key={p.id} value={p.id} className="bg-[#082f49]">
                            {p.name}{suffix}
                          </option>
                        );
                      })}
                    </select>
                    {!activeSimLoc?.mapId && (
                      <span className="px-2 py-0.5 rounded-full bg-[#78350f]/90 border border-[#f59e0b]/60 text-[#fef3c7] text-[9.5px] font-bold">
                        Sin ubicar en mapa
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (activeSimId) openCombatDrawer(activeSimId);
                      }}
                      className="px-2 py-0.5 rounded-full bg-[#38bdf8]/20 hover:bg-[#38bdf8]/35 border border-[#38bdf8]/50 text-[#e0f2fe] text-[10px] font-bold transition-colors"
                      title="Abrir la ficha de este PJ en modo Vista PJ"
                    >
                      Ficha
                    </button>
                  </>
                );
              })()}
              <button
                type="button"
                onClick={() => setPlayerPreview(false)}
                className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[10px] font-black transition-colors"
              >
                Salir
              </button>
            </div>
          )}

          {/* Floating publish error banner if Firestore rejects projection */}
          {publishError && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-3 right-3 z-40 max-w-sm flex items-start gap-2 px-3 py-2 rounded-xl bg-[#7a1c1c] border border-[#ef4444]/70 text-white text-xs shadow-2xl"
            >
              <i className="ph-bold ph-warning-circle text-base flex-shrink-0 mt-0.5"></i>
              <div className="min-w-0 flex-1">
                <p className="font-bold">No se pudo proyectar el mapa</p>
                <p className="text-[11px] opacity-90 break-words">{publishError}</p>
              </div>
              <button type="button" onClick={() => setPublishError('')} className="opacity-80 hover:opacity-100">
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>
          )}

          {/* Floating contextual pill when a measurement, ping or DM brush tool is active */}
          {(tool !== 'move' || ruler) && activeMap && (() => {
            const activeArea = AREA_TOOLS.find(a => a.id === tool);
            const activeBrush = DM_BRUSH_TOOLS.find(b => b.id === tool) || (tool === 'eraser' ? { id: 'eraser', label: 'Limpiar casilla', icon: 'ph-eraser' } : null);
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                className="absolute top-[56px] left-1/2 -translate-x-1/2 z-[44] flex items-center gap-1.5 flex-wrap justify-center max-w-[85%] px-2.5 py-1.5 rounded-full bg-[#1c120a]/95 border border-[#d4a84b]/60 shadow-2xl text-[11px] backdrop-blur-sm"
              >
                {activeArea && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#e0f2fe]">
                    <i className={`ph-bold ${activeArea.icon} text-xs`} style={{ color: activeArea.color }}></i>
                    <span>{activeArea.label}</span>
                  </span>
                )}
                {tool === 'ping' && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#fef08a]">
                    <i className="ph-bold ph-broadcast text-xs text-[#facc15]"></i>
                    <span>Señalar / Ping · clic en el mapa</span>
                  </span>
                )}
                {tool === 'pin' && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#bae6fd]">
                    <i className="ph-bold ph-map-pin text-xs text-[#38bdf8]"></i>
                    <span>Colocar Portal / Objeto / Nota · Clic en el mapa para añadir (Esc para salir)</span>
                  </span>
                )}
                {isWallTool && (() => {
                  const wt = WALL_TOOLS.find(x => x.id === tool) || WALL_TOOLS[0];
                  return (
                    <>
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#ffedd5]">
                        <i className={`ph-bold ${wt.icon} text-xs`} style={{ color: wt.color }}></i>
                        <span>{wt.label}</span>
                      </span>
                      {tool === 'climbable' && (
                        <select
                          value={climbDc}
                          onChange={e => setClimbDc(parseInt(e.target.value, 10) || 0)}
                          title="CD de Atletismo de referencia (solo visible para el DM)"
                          className="bg-[#2c1a0e] border border-[#34d399]/55 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                        >
                          <option value={0} className="bg-[#2c1a0e] text-[#f2e0b6]">Sin CD</option>
                          {[10, 12, 13, 15, 17, 18, 20, 22, 25].map(dc => (
                            <option key={dc} value={dc} className="bg-[#2c1a0e] text-[#f2e0b6]">Atletismo CD {dc}</option>
                          ))}
                        </select>
                      )}
                      {isWallDrawTool && cfg.grid.type !== 'none' && (
                        <button
                          type="button"
                          onClick={() => setWallSnapToVertex(v => !v)}
                          title="Ajustar puntos a las esquinas de la cuadrícula (mantén Shift para trazo libre)"
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold transition-colors ${
                            wallSnapToVertex
                              ? 'bg-[#5c3317] border-[#d4a84b]/60 text-[#f2d08b]'
                              : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#a08060]'
                          }`}
                        >
                          Esquinas: {wallSnapToVertex ? 'ON' : 'OFF'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleShowWallsToPlayers}
                        title="Mostrar u ocultar líneas de muro sólido a los jugadores (siempre bloquean)"
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold transition-colors ${
                          showWallsToPlayers
                            ? 'bg-[#1a5c2a] border-[#4ade80]/50 text-white'
                            : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#c9a96e]'
                        }`}
                      >
                        PJ ven muros: {showWallsToPlayers ? 'SÍ' : 'NO'}
                      </button>
                      {draftWall && (
                        <button
                          type="button"
                          onClick={() => setDraftWall(null)}
                          className="px-2 py-0.5 rounded-full bg-[#3d2512] hover:bg-[#5c3317] border border-[#d4a84b]/45 text-[#f2d08b] font-bold text-[10px]"
                        >
                          Cortar trazo
                        </button>
                      )}
                    </>
                  );
                })()}
                {activeBrush && (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#f3e8ff]">
                      <i className={`ph-bold ${activeBrush.icon} text-xs text-[#c084fc]`}></i>
                      <span>{activeBrush.label}</span>
                    </span>
                    {tool !== 'eraser' && (
                      <div className="inline-flex items-center rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 overflow-hidden text-[10px]">
                        {[
                          { id: 'auto', label: 'Auto', title: 'Alterna automáticamente: pinta si está vacía, borra si ya tiene la capa' },
                          { id: 'paint', label: 'Pintar', title: 'Siempre pintar esta capa' },
                          { id: 'erase', label: 'Borrar', title: 'Siempre quitar esta capa (o mantén Shift+clic)' },
                        ].map(m => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setBrushMode(m.id)}
                            title={m.title}
                            className={`px-1.5 py-0.5 font-bold transition-colors ${
                              brushMode === m.id
                                ? m.id === 'erase' ? 'bg-[#991b1b] text-white' : 'bg-[#d4a84b] text-[#1a0e05]'
                                : 'text-[#c9a96e] hover:text-white'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="inline-flex items-center rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 overflow-hidden text-[10px]">
                      {[1, 2, 3].map(sz => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => { setBrushShape('free'); setBrushSize(sz); }}
                          title={`Pincel ${sz}×${sz}`}
                          className={`px-1.5 py-0.5 font-bold transition-colors ${
                            brushShape === 'free' && brushSize === sz
                              ? 'bg-[#c084fc] text-[#1a0e05]'
                              : 'text-[#c9a96e] hover:text-white'
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setBrushShape(s => (s === 'rect' ? 'free' : 'rect'))}
                        title="Arrastrar un rectángulo para cubrir o revelar una habitación entera"
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 font-bold transition-colors ${
                          brushShape === 'rect'
                            ? 'bg-[#c084fc] text-[#1a0e05]'
                            : 'text-[#c9a96e] hover:text-white'
                        }`}
                      >
                        <i className="ph-bold ph-selection text-[10px]"></i>
                        <span>Rect.</span>
                      </button>
                    </div>
                  </>
                )}
                {tool === 'fog' && (
                  <>
                    <button
                      type="button"
                      onClick={handleCoverAllFog}
                      className="px-2 py-0.5 rounded-full bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2d08b] font-bold text-[10px]"
                    >
                      Cubrir todo
                    </button>
                    <button
                      type="button"
                      onClick={handleRevealAllFog}
                      className="px-2 py-0.5 rounded-full bg-[#1a5c2a]/80 hover:bg-[#1a5c2a] border border-[#4ade80]/40 text-white font-bold text-[10px]"
                    >
                      Revelar todo
                    </button>
                  </>
                )}
                {tool === 'elevation' && (
                  <select
                    value={elevationValue}
                    onChange={e => setElevationValue(parseInt(e.target.value, 10) || 0)}
                    className="bg-[#2c1a0e] border border-[#34d399]/50 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                  >
                    {[5, 10, 15, 20, 30, -5, -10, -20].map(v => (
                      <option key={v} value={v} className="bg-[#2c1a0e] text-[#f2e0b6]">
                        {v > 0 ? `+${v} ft` : `${v} ft`}
                      </option>
                    ))}
                  </select>
                )}
                {ruler && ruler.kind !== 'ruler' && (
                  <div className="inline-flex items-center gap-1 pl-1 border-l border-[#8b6914]/45">
                    <input
                      type="text"
                      value={pinLabelInput}
                      onChange={e => setPinLabelInput(e.target.value)}
                      placeholder="Etiqueta (ej. Oscuridad)"
                      className="w-32 bg-[#2c1a0e] border border-[#8b6914]/50 rounded-full px-2 py-0.5 text-[10px] text-[#f2e0b6] placeholder:text-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                    />
                    <button
                      type="button"
                      onClick={handlePinCurrentArea}
                      title="Dejar esta área fija en el mapa (visible para jugadores)"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1a5c2a] hover:bg-[#1f6e33] text-white font-bold text-[10px]"
                    >
                      <i className="ph-bold ph-push-pin text-[10px]"></i>
                      <span>Fijar</span>
                    </button>
                  </div>
                )}
                {ruler && (
                  <button
                    type="button"
                    onClick={() => setRuler(null)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#7a1c1c]/85 hover:bg-[#991b1b] text-white font-bold text-[10px]"
                  >
                    <i className="ph-bold ph-trash text-[10px]"></i>
                    <span>Quitar área</span>
                  </button>
                )}
                {tool !== 'move' && (
                  <>
                    <span className="hidden md:inline text-[9.5px] text-[#a08060] pl-1 border-l border-[#8b6914]/35">
                      Clic der. → Mover
                    </span>
                    <button
                      type="button"
                      onClick={() => setTool('move')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] font-bold text-[10px]"
                    >
                      <i className="ph-bold ph-check text-[10px]"></i>
                      <span>Listo</span>
                    </button>
                  </>
                )}
              </div>
            );
          })()}
          {/* Auto-detected creatures inside active Spell AoE template */}
          {ruler && ruler.kind !== 'ruler' && aoeAffectedCreatures.length > 0 && (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute top-[94px] left-1/2 -translate-x-1/2 z-[44] flex items-center gap-1.5 flex-wrap justify-center max-w-[90%] px-3 py-1.5 rounded-xl bg-[#1c120a]/95 border border-[#f97316]/65 shadow-2xl text-[10.5px] backdrop-blur-sm"
            >
              <span className="font-bold text-[#fed7aa] inline-flex items-center gap-1">
                <i className="ph-bold ph-crosshair text-xs text-[#fb923c]"></i>
                {aoeAffectedCreatures.length} en el área:
              </span>
              {aoeAffectedCreatures.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openCombatDrawer(c.id, 'combate')}
                  className="px-1.5 py-0.5 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2e0b6] font-bold transition-colors"
                  title={`Abrir ficha de ${c.name}`}
                >
                  {c.name}
                </button>
              ))}
              {combatActions?.onApplyHpChange && (
                <div className="inline-flex items-center gap-1 pl-1.5 border-l border-[#8b6914]/45 flex-wrap">
                  {onOpenAoeModal && (
                    <button
                      type="button"
                      onClick={() => {
                        const sm = ruler?.spellMeta;
                        onOpenAoeModal(
                          aoeAffectedCreatures,
                          sm
                            ? {
                                title: sm.spellName,
                                ability: sm.saveAbility || 'dex',
                                dc: sm.dc || 14,
                                diceExpr: sm.dice || '',
                                damageType: sm.damageType || '',
                              }
                            : null
                        );
                      }}
                      className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#b91c1c] to-[#ea580c] hover:brightness-110 text-white font-extrabold text-[10px] inline-flex items-center gap-1 shadow transition-all"
                      title="Abrir modal de Salvaciones en Grupo con estas criaturas y el conjuro prellenado"
                    >
                      <i className="ph-bold ph-dice-twenty text-xs"></i>
                      <span>Salvaciones ({aoeAffectedCreatures.length})</span>
                    </button>
                  )}
                  <input
                    type="number"
                    min="1"
                    value={aoeDmgInput}
                    onChange={e => setAoeDmgInput(e.target.value)}
                    placeholder="Daño"
                    className="w-14 bg-[#2c1a0e] border border-[#ef4444]/50 rounded px-1.5 py-0.5 text-[10px] font-mono text-[#fecaca] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyAoeDamage(false)}
                    disabled={!aoeDmgInput}
                    className="px-1.5 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-white font-bold text-[10px] disabled:opacity-40"
                    title="Aplicar daño completo a todas las criaturas del área"
                  >
                    Aplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyAoeDamage(true)}
                    disabled={!aoeDmgInput}
                    className="px-1.5 py-0.5 rounded bg-[#5c3317] hover:bg-[#784321] text-[#f2d08b] font-bold text-[10px] disabled:opacity-40"
                    title="Aplicar mitad de daño (salvación superada) a todas"
                  >
                    ½
                  </button>
                </div>
              )}
            </div>
          )}

          {!activeMap ? (
            <div className="text-center max-w-sm px-6 space-y-2.5 text-[#c9a96e]">
              <OrnamentalEmblem kind="compass" size={76} className="opacity-85" />
              <h4 className="font-cinzel font-bold text-base text-[#f2e0b6]">Sin mapas en tus Módulos</h4>
              <p className="text-xs opacity-80 leading-relaxed">
                Sube primero un mapa en la pestaña <strong>Módulos → Recursos</strong> (puedes configurarle cuadrícula de cuadrados o hexágonos) o impórtalo directo en <strong>Estructura</strong>.
              </p>
            </div>
          ) : loadingImg ? (
            <div className="flex items-center gap-2 text-xs text-[#d4a84b]">
              <i className="ph-bold ph-circle-notch animate-spin text-base"></i>
              <span>Cargando mapa…</span>
            </div>
          ) : (
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <div
                key={activeMap.id}
                ref={mapBoxRef}
                className={`relative overflow-hidden vtt-scene-enter ${
                  playerPreview && explorationCfg.enabled
                    ? 'border-0 shadow-none bg-[#050403]'
                    : 'shadow-2xl border border-[#8b6914]/40 bg-[#120c07]'
                }`}
                style={{
                  width: `${fittedBox.width}px`,
                  height: `${fittedBox.height}px`,
                }}
              >
                {/* Cropped & rotated map image */}
                {imageSrc && (
                  <div style={metrics.stageStyle} className="pointer-events-none">
                    <img
                      ref={imgRef}
                      src={imageSrc}
                      alt={activeMap.title}
                      draggable={false}
                      onLoad={e => {
                        const nw = e.currentTarget.naturalWidth;
                        const nh = e.currentTarget.naturalHeight;
                        if (nw > 0 && nh > 0) setNatSize({ w: nw, h: nh });
                      }}
                      style={metrics.imgStyle}
                    />
                  </div>
                )}

                {/* Map State B image layer (sits directly above Map A and strictly BELOW the grid overlay) */}
                <VttMapStateImageLayer
                  mapState={mapState}
                  layerDataUrls={layerDataUrls}
                  previewLayerId={mapEventsOpen ? previewLayerId : null}
                  previewOpacity={mapEventsOpen ? stateBPreviewOpacity : 0}
                  stageStyle={metrics.stageStyle}
                  imgStyle={metrics.imgStyle}
                  grid={cfg.grid}
                  refW={refW}
                  refH={refH}
                />

                {/* SVG Grid overlay */}
                {gridGeom && (
                  <svg
                    viewBox={`0 0 ${refW} ${refH}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <path
                      d={gridGeom.pathD}
                      fill="none"
                      stroke={cfg.grid.color}
                      strokeOpacity={cfg.grid.opacity}
                      strokeWidth={cfg.grid.lineWidth}
                      strokeDasharray={getGridStrokeDasharray(cfg.grid)}
                      strokeLinecap={cfg.grid.lineStyle === 'dotted' ? 'round' : undefined}
                      vectorEffect="non-scaling-stroke"
                    />
                    {gridGeom.labels.map((lbl, i) => (
                      <text
                        key={i}
                        x={lbl.x}
                        y={lbl.y}
                        fill={cfg.grid.color}
                        fillOpacity={Math.min(1, cfg.grid.opacity + 0.3)}
                        fontSize={gridGeom.fontSize}
                        fontWeight="700"
                        textAnchor={lbl.anchor}
                        style={{ textShadow: '0 1px 2px rgba(0,0,0,0.85)' }}
                      >
                        {lbl.text}
                      </text>
                    ))}
                  </svg>
                )}

                {/* Terrain, Cover & Elevation cell layers (below tokens, toggleable) */}
                {showTerrainLayers && (
                  <TacticalCellLayersSvg
                    cellLayers={cellLayers}
                    grid={cfg.grid}
                    vw={refW}
                    vh={refH}
                    isPlayerView={false}
                    mode="terrain"
                  />
                )}

                {/* Token Auras / Emanations (D&D 2024) */}
                <TokenAurasOverlaySvg
                  items={placedCreatures.map(c => {
                    const entry = placements[c.id];
                    const isDr = draggingToken?.creatureId === c.id && draggingToken?.moved;
                    return {
                      id: c.id,
                      x: isDr ? draggingToken.rawX : entry?.x,
                      y: isDr ? draggingToken.rawY : entry?.y,
                      size: entry?.size || 1,
                      aura: entry?.aura || null,
                    };
                  })}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* Persistent Pinned Spell Areas */}
                <PinnedAreasOverlaySvg
                  areas={pinnedAreas}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* DM-Only Skill Check Trigger Zones (Circle, Square, Freeform) */}
                {!playerPreview && (vttMode === 'design' || showPinsInPlay || drawingCheckZone) && (
                  <VttCheckZonesOverlaySvg
                    zones={checkZones}
                    drawingPreview={
                      checkZoneDrag && drawingCheckZone
                        ? (drawingCheckZone.shape === 'circle'
                            ? {
                                zoneType: drawingCheckZone.zoneType || 'check',
                                shape: 'circle',
                                cx: checkZoneDrag.startX,
                                cy: checkZoneDrag.startY,
                                r: Math.hypot(checkZoneDrag.curX - checkZoneDrag.startX, checkZoneDrag.curY - checkZoneDrag.startY),
                              }
                            : drawingCheckZone.shape === 'rect'
                              ? {
                                  zoneType: drawingCheckZone.zoneType || 'check',
                                  shape: 'rect',
                                  x: Math.min(checkZoneDrag.startX, checkZoneDrag.curX),
                                  y: Math.min(checkZoneDrag.startY, checkZoneDrag.curY),
                                  w: Math.abs(checkZoneDrag.curX - checkZoneDrag.startX),
                                  h: Math.abs(checkZoneDrag.curY - checkZoneDrag.startY),
                                }
                              : {
                                  zoneType: drawingCheckZone.zoneType || 'check',
                                  shape: 'freehand',
                                  points: checkZoneDrag.points || [],
                                })
                        : null
                    }
                    vw={refW}
                    vh={refH}
                    draggingZone={draggingCheckZone}
                    isDrawingMode={Boolean(drawingCheckZone)}
                    onZonePointerDown={(e, z) => {
                      if (e.button !== 0 || drawingCheckZone) return;
                      e.stopPropagation();
                      const p = clientToNorm(e.clientX, e.clientY);
                      if (!p) return;
                      setDraggingCheckZone({
                        id: z.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        startNormX: p.x,
                        startNormY: p.y,
                        dx: 0,
                        dy: 0,
                        moved: false,
                      });
                    }}
                  />
                )}

                {/* Tactical Walls, Doors & Climbable Barriers (toggleable anytime with O) */}
                {(showWallsDm || playerPreview) && (
                  <TacticalWallsOverlaySvg
                    walls={walls}
                    draftWall={playerPreview ? null : draftWall}
                    vw={refW}
                    vh={refH}
                    isDm={!playerPreview}
                    showWallsToPlayers={showWallsToPlayers}
                    eraserActive={!playerPreview && tool === 'wall-eraser'}
                    hitWallIds={dragWallCheck.hitWallIds}
                    climbWallIds={dragWallCheck.climbWallIds}
                    onToggleWallOpen={handleToggleWallOpen}
                    onDeleteWall={handleDeleteWall}
                    onWallContextMenu={!playerPreview && tool === 'move' ? ((e, wallId) => handleViewportContextMenu(e, null, wallId)) : null}
                  />
                )}

                {/* Shared Animated Ping Beacon */}
                <MapPingOverlaySvg ping={activePing} vw={refW} vh={refH} />

                {/* Fog of War cell layer (translucent for DM, 100% opaque + dynamic memory penumbra in Player Preview) */}
                <TacticalCellLayersSvg
                  cellLayers={cellLayers}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                  isPlayerView={playerPreview}
                  mode="fog"
                  liveVisibleCells={previewLiveVisibleCells}
                  exploredCells={previewExploredCells}
                />

                {/* Live Rectangle Brush Preview */}
                {brushRect && (
                  <svg
                    viewBox={`0 0 ${refW} ${refH}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none z-[38]"
                  >
                    <rect
                      x={Math.min(brushRect.p1.x, brushRect.p2.x) * refW}
                      y={Math.min(brushRect.p1.y, brushRect.p2.y) * refH}
                      width={Math.abs(brushRect.p2.x - brushRect.p1.x) * refW}
                      height={Math.abs(brushRect.p2.y - brushRect.p1.y) * refH}
                      fill={brushRect.paintMode === 'remove' ? 'rgba(74, 222, 128, 0.18)' : 'rgba(192, 132, 252, 0.22)'}
                      stroke={brushRect.paintMode === 'remove' ? '#4ade80' : '#c084fc'}
                      strokeWidth="2.5"
                      strokeDasharray="8 4"
                    />
                  </svg>
                )}

                {/* Spell / Weapon / Physical Action Max Range Ring */}
                {(() => {
                  const activeSpell = pendingSpellAoe || pendingSpellTarget;
                  const ringCenter = activeSpell?.casterPos || pendingWeaponAttack?.attackerPos || pendingPhysicalAction?.actorPos || null;
                  const ringFt = activeSpell?.rangeFt || pendingWeaponAttack?.rangeInfo?.normalFt || pendingPhysicalAction?.rangeFt || 0;
                  if (!ringCenter || !(ringFt > 0)) return null;
                  const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
                  const stepX = refW / cols;
                  const stepY = cfg.grid?.type === 'hex-flat'
                    ? (stepX / 1.5) * Math.sqrt(3)
                    : cfg.grid?.type === 'hex-pointy'
                      ? (stepX / Math.sqrt(3)) * 1.5
                      : stepX;
                  const scaleFt = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const maxCells = ringFt / scaleFt;
                  const rx = maxCells * stepX;
                  const ry = maxCells * stepY;
                  const ringColor = pendingPhysicalAction
                    ? (pendingPhysicalAction.kind === 'shove' ? 'rgba(251, 146, 60, 0.85)' : pendingPhysicalAction.kind === 'jump' ? 'rgba(56, 189, 248, 0.85)' : 'rgba(74, 222, 128, 0.8)')
                    : pendingWeaponAttack
                      ? 'rgba(251, 191, 36, 0.78)'
                      : activeSpell?.isHealing
                        ? 'rgba(74, 222, 128, 0.75)'
                        : pendingSpellTarget
                          ? 'rgba(192, 132, 252, 0.78)'
                          : 'rgba(56, 189, 248, 0.7)';
                  const fillColor = pendingPhysicalAction
                    ? (pendingPhysicalAction.kind === 'shove' ? 'rgba(251, 146, 60, 0.06)' : pendingPhysicalAction.kind === 'jump' ? 'rgba(56, 189, 248, 0.07)' : 'rgba(74, 222, 128, 0.06)')
                    : pendingWeaponAttack
                      ? 'rgba(251, 191, 36, 0.05)'
                      : activeSpell?.isHealing
                        ? 'rgba(74, 222, 128, 0.05)'
                        : pendingSpellTarget
                          ? 'rgba(192, 132, 252, 0.05)'
                          : 'rgba(56, 189, 248, 0.04)';
                  return (
                    <svg
                      viewBox={`0 0 ${refW} ${refH}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 w-full h-full pointer-events-none z-[24]"
                    >
                      <ellipse
                        cx={ringCenter.x * refW}
                        cy={ringCenter.y * refH}
                        rx={rx}
                        ry={ry}
                        fill={fillColor}
                        stroke={ringColor}
                        strokeWidth={2}
                        strokeDasharray="8 6"
                      />
                    </svg>
                  );
                })()}

                {/* BG3 Shove (Empujar) Ghost Destination Arrow Preview */}
                {(() => {
                  const shoveAttackerId = shoveModalState?.attacker?.id || (pendingPhysicalAction?.kind === 'shove' ? pendingPhysicalAction.actorId : null);
                  const shoveTargetId = shoveModalState?.target?.id || (pendingPhysicalAction?.kind === 'shove' ? pendingPhysicalAction.hoveredTargetId : null);
                  if (!shoveAttackerId || !shoveTargetId || shoveAttackerId === shoveTargetId) return null;
                  const aPos = placements[shoveAttackerId];
                  const tPos = placements[shoveTargetId];
                  if (!aPos || !tPos) return null;
                  const scaleFt = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const dx = (tPos.x - aPos.x) * refW;
                  const dy = (tPos.y - aPos.y) * refH;
                  const len = Math.hypot(dx, dy) || 1;
                  const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
                  const cellPx = refW / cols;
                  const pushPx = (5 / scaleFt) * cellPx;
                  const rawDest = {
                    x: Math.max(0.02, Math.min(0.98, tPos.x + ((dx / len) * pushPx) / refW)),
                    y: Math.max(0.02, Math.min(0.98, tPos.y + ((dy / len) * pushPx) / refH)),
                  };
                  const wallClamp = clampPointToFirstWall(tPos, rawDest, walls);
                  const blockedByWall = Boolean(wallClamp.hitWall || wallClamp.clamped);
                  const finalRaw = blockedByWall ? wallClamp.point : rawDest;
                  const snapped = cfg.grid.type !== 'none'
                    ? snapPointToGrid(finalRaw.x, finalRaw.y, cfg.grid, refW, refH, tPos.size || 1)
                    : finalRaw;
                  const sx = tPos.x * refW;
                  const sy = tPos.y * refH;
                  const ex = snapped.x * refW;
                  const ey = snapped.y * refH;
                  const ang = Math.atan2(ey - sy, ex - sx);
                  const ax1 = ex - Math.cos(ang - 0.5) * 10;
                  const ay1 = ey - Math.sin(ang - 0.5) * 10;
                  const ax2 = ex - Math.cos(ang + 0.5) * 10;
                  const ay2 = ey - Math.sin(ang + 0.5) * 10;
                  const arrowCol = blockedByWall ? '#ef4444' : '#fb923c';
                  const lbl = blockedByWall ? 'Choca con muro' : 'Empujar 5 ft';
                  const bw = Math.max(92, lbl.length * 6.5 + 14);
                  return (
                    <svg
                      viewBox={`0 0 ${refW} ${refH}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 w-full h-full pointer-events-none z-[29]"
                    >
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke="rgba(0,0,0,0.6)"
                        strokeWidth={6}
                        strokeLinecap="round"
                      />
                      <line
                        x1={sx}
                        y1={sy}
                        x2={ex}
                        y2={ey}
                        stroke={arrowCol}
                        strokeWidth={3}
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                      />
                      <polygon
                        points={`${ex.toFixed(1)},${ey.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`}
                        fill={arrowCol}
                      />
                      <circle
                        cx={ex}
                        cy={ey}
                        r={Math.max(12, cellPx * 0.36)}
                        fill={blockedByWall ? 'rgba(239,68,68,0.2)' : 'rgba(251,146,60,0.22)'}
                        stroke={arrowCol}
                        strokeWidth={2}
                        strokeDasharray="4 3"
                      />
                      <g transform={`translate(${ex}, ${ey - Math.max(20, cellPx * 0.52)})`}>
                        <rect x={-bw / 2} y={-10} width={bw} height={18} rx={9} fill="rgba(18,11,6,0.92)" stroke={arrowCol} strokeWidth={1.3} />
                        <text x={0} y={2.5} textAnchor="middle" fill={blockedByWall ? '#fecaca' : '#ffedd5'} fontSize={9.5} fontWeight="800">
                          {lbl}
                        </text>
                      </g>
                    </svg>
                  );
                })()}

                {/* BG3 Approach Path Preview SVG while hovering an out-of-range Weapon Target */}
                {pendingWeaponAttack?.proposedApproach && !pendingWeaponAttack.proposedApproach.unreachable && pendingWeaponAttack.proposedApproach.needsMove && (() => {
                  const plan = pendingWeaponAttack.proposedApproach;
                  const pts = plan.path || [];
                  if (pts.length < 2) return null;
                  const poly = pts.map(p => `${(p.x * refW).toFixed(1)},${(p.y * refH).toFixed(1)}`).join(' ');
                  const dest = plan.dest;
                  const strokeCol = plan.withinSpeed ? '#4ade80' : '#f59e0b';
                  const midPt = pts[Math.floor(pts.length / 2)];
                  return (
                    <svg
                      viewBox={`0 0 ${refW} ${refH}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 w-full h-full pointer-events-none z-[29]"
                    >
                      <polyline
                        points={poly}
                        fill="none"
                        stroke="rgba(0,0,0,0.65)"
                        strokeWidth={6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={poly}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth={3.2}
                        strokeDasharray="8 6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {dest && (
                        <circle
                          cx={dest.x * refW}
                          cy={dest.y * refH}
                          r={14}
                          fill={plan.withinSpeed ? 'rgba(74,222,128,0.22)' : 'rgba(245,158,11,0.22)'}
                          stroke={strokeCol}
                          strokeWidth={2.5}
                          strokeDasharray="4 3"
                        />
                      )}
                      {midPt && (
                        <g transform={`translate(${midPt.x * refW}, ${midPt.y * refH - 16})`}>
                          <rect
                            x={-58}
                            y={-12}
                            width={116}
                            height={20}
                            rx={10}
                            fill="rgba(18,11,6,0.92)"
                            stroke={strokeCol}
                            strokeWidth={1.5}
                          />
                          <text
                            x={0}
                            y={2}
                            textAnchor="middle"
                            fill={plan.withinSpeed ? '#bbf7d0' : '#fde68a'}
                            fontSize={10}
                            fontWeight="bold"
                            fontFamily="monospace"
                          >
                            {`Mover ${plan.moveFt} ft → Atacar`}
                          </text>
                        </g>
                      )}
                    </svg>
                  );
                })()}

                {/* Spell Area / Ruler Measurement Template */}
                <SpellAreaOverlaySvg
                  template={ruler}
                  grid={cfg.grid}
                  vw={refW}
                  vh={refH}
                />

                {/* Live Movement Overlay SVG */}
                {draggingToken && dragMeasure ? (
                  <svg
                    viewBox={`0 0 ${refW} ${refH}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="absolute inset-0 w-full h-full pointer-events-none z-[25]"
                  >
                    {(() => {
                      const pts = effectiveDragPath.map(p => ({ x: p.x * refW, y: p.y * refH }));
                      if (pts.length < 2) return null;
                      const polyStr = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                      const lastSegA = pts[pts.length - 2];
                      const lastSegB = pts[pts.length - 1];
                      const mx = (lastSegA.x + lastSegB.x) / 2;
                      const my = (lastSegA.y + lastSegB.y) / 2;

                      // BG3 Movement Economy coloring + live Opportunity Attack threat rings (active turn-based combat only!)
                      const isPlayDrag = (vttMode === 'play' || playerPreview) && turnIndex >= 0;
                      const moverObj = creatureMap.get(draggingToken.creatureId);
                      const scaleFt = cfg.grid?.scaleUnit === 'm'
                        ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                        : (Number(cfg.grid?.scaleValue) || 5);
                      const dragMoveFt = Math.round((dragMeasure.effectiveCells ?? dragMeasure.cells ?? 0) * scaleFt);
                      const moverEco = turnEconomy[draggingToken.creatureId] || { moveUsedFt: 0, bonusMoveFt: 0, dashed: false, disengaged: false };
                      const { remFt: remSpdFt } = getCreatureMovementStats(moverObj, moverEco, masteryEffects.slowFt?.[draggingToken.creatureId]);
                      const moveTier = (!isPlayDrag || cfg.grid?.type === 'none')
                        ? 'free'
                        : (remSpdFt <= 0 || dragMoveFt > remSpdFt + 0.5)
                          ? 'over'
                          : 'normal';

                      // Live AoO check before releasing token (accurate grid-aware reach)
                      const threatenedHostiles = [];
                      const provokedNames = [];
                      const exitPoints = [];
                      if (isPlayDrag && moverObj && !moverEco.disengaged && dragMoveFt > 0) {
                        for (const w of placedCreatures) {
                          if (!w || w.id === moverObj.id) continue;
                          const wPos = placements[w.id];
                          if (!wPos || (playerPreview && wPos.hidden)) continue;
                          if (!areCreaturesHostile(moverObj, w) || isCreatureIncapacitated(w)) continue;
                          if (turnEconomy[w.id]?.reaction === false) continue;
                          const reachFt = Math.min(10, Math.max(5, parseWeaponRangeFt(getBestMeleeWeapon(w)).normalFt || 5));
                          let nearOrIn = false;
                          let provokes = false;
                          for (let i = 0; i < effectiveDragPath.length - 1; i++) {
                            const dFrom = measureMapDistance(effectiveDragPath[i], wPos, cfg.grid, refW, refH).cells * scaleFt;
                            const dTo = measureMapDistance(effectiveDragPath[i + 1], wPos, cfg.grid, refW, refH).cells * scaleFt;
                            if (dFrom <= reachFt + 5.5 || dTo <= reachFt + 5.5) nearOrIn = true;
                            if (dFrom <= reachFt + 0.8 && dTo > reachFt + 0.8) {
                              if (!provokes) {
                                exitPoints.push({
                                  x: effectiveDragPath[i].x * refW,
                                  y: effectiveDragPath[i].y * refH,
                                  id: w.id,
                                });
                              }
                              provokes = true;
                            }
                          }
                          if (nearOrIn || provokes) {
                            threatenedHostiles.push({ w, wPos, reachFt, provokes });
                            if (provokes) provokedNames.push(w.name);
                          }
                        }
                      }

                      const strokeColor = dragWallCheck.blocked
                        ? '#f87171'
                        : provokedNames.length > 0
                          ? '#ef4444'
                          : dragWallCheck.climbCrossings > 0
                            ? '#34d399'
                            : dragWallCheck.routed
                              ? '#38bdf8'
                              : moveTier === 'over'
                                ? '#ef4444'
                                : moveTier === 'dash'
                                  ? '#f59e0b'
                                  : moveTier === 'normal'
                                    ? '#22c55e'
                                    : (dragMeasure.difficultCells > 0 ? '#f59e0b' : '#facc15');
                      const textFill = (dragWallCheck.blocked || moveTier === 'over' || provokedNames.length > 0)
                        ? '#fecaca'
                        : moveTier === 'dash'
                          ? '#fde68a'
                          : moveTier === 'normal'
                            ? '#bbf7d0'
                            : dragWallCheck.routed
                              ? '#bae6fd'
                              : '#fef08a';
                      const tierSuffix = moveTier === 'over'
                        ? (playerPreview
                          ? (remSpdFt <= 0 ? ' · Sin mov. (0 ft)' : ` · Excede (quedan ${remSpdFt} ft)`)
                          : (remSpdFt <= 0 ? ' · 0 ft (DM libre)' : ` · Excede ${remSpdFt} ft (DM libre)`))
                        : '';
                      const labelText = dragWallCheck.blocked
                        ? `Cruza barrera (DM) · ${dragMeasure.label}`
                        : dragWallCheck.routed
                          ? `Rodeo · ${dragMeasure.label}${tierSuffix}`
                          : `${dragMeasure.label}${tierSuffix}`;
                      const boxW = Math.max(122, labelText.length * 7.2 + 18);
                      const aooText = provokedNames.length > 0
                        ? `⚔ Provoca AoO (${provokedNames.slice(0, 2).join(', ')})`
                        : '';
                      const aooBoxW = aooText ? Math.max(140, aooText.length * 6.8 + 18) : 0;
                      const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
                      const threatStepX = refW / cols;
                      const threatStepY = cfg.grid?.type === 'hex-flat'
                        ? (threatStepX / 1.5) * Math.sqrt(3)
                        : cfg.grid?.type === 'hex-pointy'
                          ? (threatStepX / Math.sqrt(3)) * 1.5
                          : threatStepX;

                      return (
                        <g>
                          {/* Hostile melee reach threat rings while dragging (exact hex/square geometry) */}
                          {threatenedHostiles.map(({ w, wPos, reachFt, provokes }) => {
                            const rCells = Math.max(1, reachFt / scaleFt) + 0.45;
                            const rx = rCells * threatStepX;
                            const ry = rCells * threatStepY;
                            return (
                              <ellipse
                                key={`threat-${w.id}`}
                                cx={wPos.x * refW}
                                cy={wPos.y * refH}
                                rx={rx}
                                ry={ry}
                                fill={provokes ? 'rgba(239,68,68,0.16)' : 'rgba(239,68,68,0.06)'}
                                stroke={provokes ? '#ef4444' : 'rgba(248,113,113,0.6)'}
                                strokeWidth={provokes ? '2.4' : '1.5'}
                                strokeDasharray={provokes ? '6 4' : '4 5'}
                              />
                            );
                          })}
                          {exitPoints.map(ep => (
                            <g key={`aoo-exit-${ep.id}`} transform={`translate(${ep.x}, ${ep.y})`}>
                              <circle r="9" fill="#7f1d1d" stroke="#fca5a5" strokeWidth="1.6" />
                              <text y="3.5" textAnchor="middle" fill="#fef2f2" fontSize="10" fontWeight="900">⚔</text>
                            </g>
                          ))}
                          <polyline
                            points={polyStr}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth="3"
                            strokeDasharray="8 5"
                            strokeLinejoin="round"
                          />
                          {pts.slice(0, -1).map((pt, i) => (
                            <circle key={i} cx={pt.x} cy={pt.y} r={i === 0 ? 5 : 4} fill={i === 0 ? strokeColor : '#38bdf8'} opacity="0.9" />
                          ))}
                          <rect
                            x={mx - boxW / 2}
                            y={my - 26}
                            width={boxW}
                            height="22"
                            rx="6"
                            fill="rgba(26,14,5,0.92)"
                            stroke={strokeColor}
                            strokeWidth="1.2"
                          />
                          <text
                            x={mx}
                            y={my - 11}
                            textAnchor="middle"
                            fill={textFill}
                            fontSize="11.5"
                            fontWeight="800"
                          >
                            {labelText}
                          </text>
                          {aooText && (
                            <g>
                              <rect
                                x={mx - aooBoxW / 2}
                                y={my - 51}
                                width={aooBoxW}
                                height="21"
                                rx="6"
                                fill="rgba(127,29,29,0.95)"
                                stroke="#f87171"
                                strokeWidth="1.4"
                              />
                              <text
                                x={mx}
                                y={my - 36.5}
                                textAnchor="middle"
                                fill="#fecaca"
                                fontSize="10.5"
                                fontWeight="900"
                              >
                                {aooText}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })()}
                  </svg>
                ) : null}

                {/* DM-Only Interactive Map Pins (Portals, Objects/Traps, Narrative Notes) */}
                {!playerPreview && (vttMode === 'design' || showPinsInPlay) && mapPins.map(pin => {
                  const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.note;
                  const isDraggingThis = draggingPin?.id === pin.id;
                  const px = isDraggingThis ? draggingPin.curX : pin.x;
                  const py = isDraggingThis ? draggingPin.curY : pin.y;
                  const targetMapTitle = pin.kind === 'portal'
                    ? (allMaps.find(m => m.id === pin.targetMapId)?.title || 'Escena')
                    : '';
                  const playersInside = pin.kind === 'portal'
                    ? getPlayersInPortalTarget(pin.targetMapId, activeMap?.id, playerCreatures, playerLocations, mapPinsStore)
                    : [];
                  const isUnderFog = cfg.grid.type !== 'none' && (() => {
                    const snap = snapPointToGrid(px, py, cfg.grid, refW, refH, 1);
                    return snap ? Boolean(cellLayers[cellKey(snap.col, snap.row)]?.fog) : false;
                  })();

                  return (
                    <div
                      key={pin.id}
                      style={{
                        position: 'absolute',
                        left: `${px * 100}%`,
                        top: `${py * 100}%`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: isDraggingThis ? 35 : (ctrlPressed && pin.kind === 'portal' ? 45 : (vttMode === 'design' ? 28 : 11)),
                      }}
                      className="group/pin select-none"
                      onPointerDown={e => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        if (pin.kind === 'portal' && (e.ctrlKey || e.metaKey)) {
                          handleActivatePortal(pin, { selectedPlayerIds: [], projectToPlayers: false });
                          return;
                        }
                        if (vttMode === 'design' || pin.kind !== 'portal') {
                          setDraggingPin({
                            id: pin.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            curX: pin.x,
                            curY: pin.y,
                            moved: false,
                            mode: vttMode,
                          });
                        } else if (pin.kind === 'portal') {
                          if (playerCreatures.length > 0 && allMaps.some(m => m.id === pin.targetMapId)) {
                            setPortalPrompt({ pin, isReturnJump: false });
                          } else {
                            handleActivatePortal(pin);
                          }
                        }
                      }}
                      onContextMenu={e => {
                        e.preventDefault();
                        e.stopPropagation();
                        setEditingPin(pin);
                      }}
                      title={
                        vttMode === 'design'
                          ? `${pin.label} · Arrastra para mover · Clic para editar${pin.kind === 'portal' ? ` · Ctrl+clic: ir a ${targetMapTitle}` : ''}`
                          : pin.kind === 'portal'
                            ? `Clic: entrar a ${targetMapTitle} · Ctrl+clic: solo cambiar vista DM${playersInside.length > 0 ? `\nDentro: ${playersInside.map(p => p.name).join(', ')}` : ''}`
                            : `${pin.label} · Clic para abrir`
                      }
                    >
                      <div className="relative flex flex-col items-center">
                        {/* Hover-only label tooltip so pins stay ultra-compact on the map */}
                        <div className="pointer-events-none opacity-0 group-hover/pin:opacity-100 transition-opacity absolute bottom-full mb-1.5 px-2 py-0.5 rounded-md bg-[#140d07]/95 border border-[#8b6914]/65 text-[10px] font-cinzel font-bold text-[#f2e0b6] whitespace-nowrap shadow-xl z-30">
                          {pin.label || targetMapTitle}
                          {pin.containerId && (() => {
                            const liveCtr = (activeModuleSnap?.sessions || [])
                              .flatMap(s => s.scenes || [])
                              .flatMap(b => b.containers || [])
                              .find(c => c.id === pin.containerId);
                            const ids = liveCtr?.itemIds || pin.containedResourceIds || [];
                            if (ids.length === 0) return null;
                            const deliveredCount = ids.filter(id => Boolean(pin.deliveredItems?.[id])).length;
                            return (
                              <span className="ml-1 font-sans text-[9px] text-[#fde68a]">
                                ({deliveredCount}/{ids.length} entregados)
                              </span>
                            );
                          })()}
                          {!pin.containerId && pin.deliveredTo && <span className="ml-1 font-sans text-[9px] text-[#86efac]">(Entregado a {pin.deliveredTo})</span>}
                          {isUnderFog && <span className="ml-1 font-sans text-[9px] text-[#c084fc]">(bajo niebla)</span>}
                        </div>

                        <div
                          className={`relative w-7 h-7 rounded-full border-2 shadow-lg flex items-center justify-center transition-all cursor-pointer ${
                            ctrlPressed && pin.kind === 'portal'
                              ? 'ring-2 ring-[#38bdf8] scale-125 shadow-[0_0_16px_rgba(56,189,248,0.85)]'
                              : vttMode === 'design'
                                ? 'ring-2 ring-[#f59e0b]/75 hover:scale-110'
                                : 'hover:scale-115'
                          } ${isUnderFog ? 'opacity-40 grayscale-[60%]' : pin.triggered ? 'opacity-55' : ''}`}
                          style={{
                            backgroundColor: 'rgba(20, 13, 7, 0.92)',
                            borderColor: meta.color,
                            color: '#f2e0b6',
                          }}
                        >
                          <PinRpgIcon icon={pin.icon || meta.icon} size={15} style={{ color: meta.color }} />
                          {Array.isArray(pin.visibleTo) && pin.visibleTo.length > 0 && (
                            <span
                              className="absolute -bottom-1 -left-1 w-3.5 h-3.5 rounded-full bg-[#14532d] border border-[#4ade80] flex items-center justify-center"
                              title={pin.visibleTo.includes('all') ? 'Visible para todos los PJ' : `Visible para ${pin.visibleTo.length} PJ`}
                            >
                              <i className="ph-bold ph-eye text-[7px] text-[#dcfce7]"></i>
                            </span>
                          )}
                          {pin.triggered && (
                            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#16a34a] border border-[#140d07] flex items-center justify-center">
                              <i className="ph-bold ph-check text-[7px] text-white"></i>
                            </span>
                          )}
                        </div>

                        {/* Stacked PJ mini-avatars showing who is currently inside this destination scene */}
                        {playersInside.length > 0 && (
                          <div className="flex items-center -space-x-1.5 mt-0.5 px-1 py-0.5 rounded-full bg-[#140d07]/90 border border-[#38bdf8]/55 shadow">
                            {playersInside.slice(0, 4).map(pj => (
                              <div
                                key={pj.id}
                                title={`${pj.name} está dentro de ${targetMapTitle}`}
                                className="w-4 h-4 rounded-full border border-[#38bdf8] bg-[#1a3a6b] overflow-hidden flex items-center justify-center text-[7px] font-black text-white shadow"
                              >
                                {pj.token ? (
                                  <img src={pj.token} alt={pj.name} className="w-full h-full object-cover" />
                                ) : (
                                  <span>{(pj.name || '?').slice(0, 2).toUpperCase()}</span>
                                )}
                              </div>
                            ))}
                            {playersInside.length > 4 && (
                              <span className="w-4 h-4 rounded-full border border-[#38bdf8] bg-[#0c4a6e] text-[7px] font-black text-white flex items-center justify-center">
                                +{playersInside.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Read-only preview of revealed zones & pins filtered for the selected PJ in Vista PJ */}
                {playerPreview && (() => {
                  const simPlayerId = previewPlayerId || playerCreatures[0]?.id || null;
                  const isPointUnderFog = (nx, ny) => {
                    if (cfg.grid.type === 'none' || Object.keys(cellLayers).length === 0) return false;
                    const occ = getOccupiedCellKeys(nx, ny, 1, cfg.grid, refW, refH);
                    return occ.length > 0 && occ.every(k => Boolean(cellLayers[k]?.fog));
                  };
                  const isVisibleToSim = (el) => (
                    Array.isArray(el.visibleTo) && (
                      el.visibleTo.includes('all') || (simPlayerId && el.visibleTo.includes(simPlayerId))
                    )
                  );
                  const previewZones = buildPublicZones(checkZones).filter(z => {
                    if (!isVisibleToSim(z)) return false;
                    let cx = 0.5;
                    let cy = 0.5;
                    if (z.shape === 'circle') { cx = z.cx ?? 0.5; cy = z.cy ?? 0.5; }
                    else if (z.shape === 'rect') { cx = (z.x ?? 0) + (z.w ?? 0) / 2; cy = (z.y ?? 0) + (z.h ?? 0) / 2; }
                    else if (Array.isArray(z.points) && z.points.length > 0) {
                      cx = z.points.reduce((s, pt) => s + (pt.x ?? 0), 0) / z.points.length;
                      cy = z.points.reduce((s, pt) => s + (pt.y ?? 0), 0) / z.points.length;
                    }
                    return !isPointUnderFog(cx, cy);
                  });
                  const previewPins = buildPublicPins(mapPins, allMaps).filter(p => (
                    isVisibleToSim(p) && !isPointUnderFog(p.x ?? 0.5, p.y ?? 0.5)
                  ));
                  return (
                    <>
                      {previewZones.length > 0 && (
                        <VttCheckZonesOverlaySvg
                          zones={previewZones}
                          isPlayerView={true}
                          vw={refW}
                          vh={refH}
                        />
                      )}
                      {previewPins.map(pin => {
                        const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.note;
                        return (
                          <button
                            key={`prevpin_${pin.id}`}
                            type="button"
                            onPointerDown={e => e.stopPropagation()}
                            onClick={e => {
                              e.stopPropagation();
                              setPreviewInspectedPin(pin);
                            }}
                            style={{
                              position: 'absolute',
                              left: `${pin.x * 100}%`,
                              top: `${pin.y * 100}%`,
                              transform: 'translate(-50%, -50%)',
                              zIndex: 13,
                              backgroundColor: 'rgba(20, 13, 7, 0.92)',
                              borderColor: meta.color,
                            }}
                            title={`${pin.label || meta.label} (visible a PJ)`}
                            className="group/ppin w-7 h-7 rounded-full border-2 shadow-lg flex items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                          >
                            <PinRpgIcon icon={pin.icon || meta.icon} size={15} style={{ color: meta.color }} />
                            <span className="pointer-events-none opacity-0 group-hover/ppin:opacity-100 transition-opacity absolute bottom-full mb-1.5 px-2 py-0.5 rounded-md bg-[#140d07]/95 border border-[#8b6914]/65 text-[10px] font-cinzel font-bold text-[#f2e0b6] whitespace-nowrap shadow-xl z-30">
                              {pin.label || meta.label}
                            </span>
                          </button>
                        );
                      })}
                    </>
                  );
                })()}

                {/* Snap destination ghost ring while dragging a token */}
                {draggingToken && draggingToken.moved && snapEnabled && cfg.grid.type !== 'none' && (() => {
                  const ghostDiameter = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, draggingToken.size || 1));
                  return (
                    <div
                      className="pointer-events-none rounded-full"
                      style={{
                        position: 'absolute',
                        left: `${draggingToken.curX * 100}%`,
                        top: `${draggingToken.curY * 100}%`,
                        width: `${ghostDiameter}px`,
                        height: `${ghostDiameter}px`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: 18,
                        border: '2px dashed rgba(250, 204, 21, 0.85)',
                        backgroundColor: 'rgba(250, 204, 21, 0.14)',
                        boxShadow: '0 0 12px rgba(250, 204, 21, 0.3)',
                        transition: 'left 110ms cubic-bezier(0.22, 1, 0.36, 1), top 110ms cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  );
                })()}

                {/* Live BG3 Parabolic Jump Arc Preview SVG while choosing landing hex */}
                {pendingPhysicalAction?.kind === 'jump' && pendingPhysicalAction.actorPos && pendingPhysicalAction.hoverPt && (() => {
                  const aPos = pendingPhysicalAction.actorPos;
                  const hPos = pendingPhysicalAction.hoverPt;
                  const scaleFt = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const dFt = Math.round(measureMapDistance(aPos, hPos, cfg.grid, refW, refH).cells * scaleFt);
                  const tooFar = dFt > pendingPhysicalAction.rangeFt + 0.8;
                  const wallBlocked = walls.length > 0 && checkPathAgainstWalls([aPos, hPos], walls).blocked;
                  const valid = !tooFar && !wallBlocked;
                  const x1 = aPos.x * refW;
                  const y1 = aPos.y * refH;
                  const x2 = hPos.x * refW;
                  const y2 = hPos.y * refH;
                  const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
                  const lift = Math.max(30, Math.min(90, dist * 0.42));
                  const cx = (x1 + x2) / 2;
                  const cy = Math.min(y1, y2) - lift;
                  const pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
                  const strokeCol = valid ? '#38bdf8' : '#ef4444';
                  const lbl = wallBlocked ? '🚫 Muro' : tooFar ? `🚫 ${dFt} ft (máx. ${pendingPhysicalAction.rangeFt})` : `🦘 Saltar · ${dFt} ft`;
                  const boxW = Math.max(106, lbl.length * 6.8 + 16);
                  return (
                    <svg
                      viewBox={`0 0 ${refW} ${refH}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 w-full h-full pointer-events-none z-[26] overflow-visible"
                    >
                      <path
                        d={pathD}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth="3.5"
                        strokeDasharray="7 5"
                        strokeLinecap="round"
                      />
                      <circle
                        cx={x2}
                        cy={y2}
                        r="18"
                        fill={valid ? 'rgba(56,189,248,0.18)' : 'rgba(239,68,68,0.18)'}
                        stroke={strokeCol}
                        strokeWidth="2.2"
                        strokeDasharray="5 4"
                      />
                      <rect
                        x={x2 - boxW / 2}
                        y={y2 - 42}
                        width={boxW}
                        height="21"
                        rx="6"
                        fill="rgba(12,24,38,0.94)"
                        stroke={strokeCol}
                        strokeWidth="1.3"
                      />
                      <text
                        x={x2}
                        y={y2 - 27.5}
                        textAnchor="middle"
                        fill={valid ? '#bae6fd' : '#fecaca'}
                        fontSize="10.5"
                        fontWeight="800"
                      >
                        {lbl}
                      </text>
                    </svg>
                  );
                })()}

                {/* BG3/DOS2 Red Hostile Enemy Sight Zones Overlay (hold Shift) */}
                {shiftHeld && cfg.grid.type !== 'none' && (() => {
                  const refActorId = selectedCreatureId || activeCreatureId || playerCreatures[0]?.id || null;
                  const refActor = refActorId ? creatureMap.get(refActorId) : null;
                  if (!refActor) return null;
                  const sightSet = new Set();
                  for (const w of placedCreatures) {
                    if (!w || w.id === refActor.id) continue;
                    const wPos = placements[w.id];
                    if (!wPos || wPos.hidden) continue;
                    if (playerPreview && cfg.grid.type !== 'none') {
                      const occ = getOccupiedCellKeys(wPos.x, wPos.y, wPos.size || 1, cfg.grid, refW, refH);
                      if (previewLiveVisibleCells && occ.length > 0 && !occ.some(k => previewLiveVisibleCells.has(k))) continue;
                      if (!previewLiveVisibleCells && occ.length > 0 && occ.every(k => Boolean(cellLayers[k]?.fog))) continue;
                    }
                    if (!areCreaturesHostile(refActor, w) || isCreatureIncapacitated(w)) continue;
                    const rad = Math.min(12, computeCreatureVisionCells(w, explorationCfg, cfg.grid) || 12);
                    const vis = computeVisibleCellKeys(wPos, rad, cfg.grid, refW, refH, walls);
                    vis.forEach(k => sightSet.add(k));
                  }
                  if (sightSet.size === 0) return null;
                  const polys = [];
                  sightSet.forEach(k => {
                    const parsed = parseCellKey(k);
                    if (!parsed) return;
                    const poly = getCellPolygon(parsed.col, parsed.row, cfg.grid, refW, refH);
                    if (poly) polys.push({ k, poly });
                  });
                  return (
                    <svg
                      viewBox={`0 0 ${refW} ${refH}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute inset-0 w-full h-full pointer-events-none z-[19]"
                    >
                      {polys.map(({ k, poly }) => (
                        <polygon
                          key={`hs-${k}`}
                          points={poly}
                          fill="rgba(220, 38, 38, 0.24)"
                          stroke="rgba(248, 113, 113, 0.32)"
                          strokeWidth="0.9"
                        />
                      ))}
                    </svg>
                  );
                })()}

                {/* Interactive VTT Objects Layer (Explosives, Containers, Notes, Scenery) */}
                {mapProps.filter(prop => {
                  const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
                  const isHidden = prop.hidden ?? Boolean(meta.hiddenForPlayers);
                  if (playerPreview && isHidden) return false;
                  if (!playerPreview || cfg.grid.type === 'none') return true;
                  const pk = getOccupiedCellKeys(prop.x, prop.y, 1, cfg.grid, refW, refH);
                  if (previewLiveVisibleCells && pk.length > 0) return pk.some(k => previewLiveVisibleCells.has(k));
                  if (pk.length > 0) return !pk.every(k => Boolean(cellLayers[k]?.fog));
                  return true;
                }).map(prop => {
                  const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
                  const propOpen = activePropId === prop.id;
                  const isHidden = prop.hidden ?? Boolean(meta.hiddenForPlayers);
                  const displayTitle = prop.title || meta.name;
                  const displayMsg = prop.message ?? meta.defaultMessage ?? '';
                  const lockDc = prop.lockedDc ?? meta.lockedDc;
                  const kind = meta.interactionKind || 'explosive';
                  const isDraggingThis = draggingProp?.id === prop.id;
                  const px = isDraggingThis ? draggingProp.curX : prop.x;
                  const py = isDraggingThis ? draggingProp.curY : prop.y;
                  const canDragProp = vttMode === 'design' && !playerPreview;
                  return (
                    <div
                      key={prop.id}
                      onPointerDown={e => {
                        e.stopPropagation();
                        if (e.button !== 0) return;
                        if (canDragProp) {
                          setDraggingProp({
                            id: prop.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            curX: prop.x,
                            curY: prop.y,
                            moved: false,
                          });
                        } else {
                          setActivePropId(prev => (prev === prop.id ? null : prop.id));
                        }
                      }}
                      title={`${displayTitle}${isHidden ? ' (Oculto para PJ)' : ''} · ${canDragProp ? 'Arrastra para mover o clic para interactuar' : 'Clic para interactuar'}`}
                      className={`absolute select-none group ${canDragProp ? (isDraggingThis ? 'cursor-grabbing scale-110' : 'cursor-grab') : 'cursor-pointer'} ${isHidden && !playerPreview ? 'opacity-70' : ''} ${prop.opened ? 'opacity-65 grayscale-[0.4]' : ''}`}
                      style={{
                        left: `${px * 100}%`,
                        top: `${py * 100}%`,
                        transform: 'translate(-50%, -50%)',
                        zIndex: isDraggingThis ? 55 : (propOpen ? 46 : 22),
                      }}
                    >
                      <div className={`relative ${Number(prop.scale) >= 2 ? 'w-20 h-20' : 'w-11 h-11'} flex items-center justify-center transition-transform group-hover:scale-110`}>
                        {(prop.kind === 'brazier' || prop.kind === 'campfire' || prop.kind === 'chandelier' || prop.kind === 'torch_sconce') && (
                          <div
                            className="vtt-torch-glow absolute left-1/2 top-1/2 w-28 h-28 rounded-full -z-10"
                            aria-hidden="true"
                          />
                        )}
                        {(prop.kind === 'arcane_crystal' || prop.kind === 'magic_circle') && (
                          <div
                            className="vtt-arcane-glow absolute left-1/2 top-1/2 w-28 h-28 rounded-full -z-10"
                            aria-hidden="true"
                          />
                        )}
                        <img
                          src={meta.iconUrl}
                          alt={displayTitle}
                          className={`vtt-prop-icon ${Number(prop.scale) >= 2 ? 'w-20 h-20' : 'w-11 h-11'} object-contain drop-shadow-[0_5px_10px_rgba(0,0,0,0.85)]`}
                          draggable={false}
                        />
                        {prop.opened && kind === 'container' && (
                          <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#140d07] border border-[#8b6914]/60 text-[7px] font-bold text-[#c9a96e]">VAC</span>
                        )}
                        {prop.activated && (prop.kind === 'lever' || meta.interactionKind === 'mechanism') && (
                          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#4ade80] border border-[#052e16]" />
                        )}
                      </div>
                      {propOpen && kind !== 'note' && (() => {
                        const hAlign = prop.x < 0.24 ? 'left-0' : (prop.x > 0.76 ? 'right-0' : 'left-1/2 -translate-x-1/2');
                        const vAlign = prop.y < 0.28 ? 'top-full mt-3' : 'bottom-full mb-3';
                        return (
                        <div
                          data-vtt-no-zoom="true"
                          onPointerDown={e => e.stopPropagation()}
                          onWheel={e => e.stopPropagation()}
                          className={`vtt-pop-in absolute ${vAlign} ${hAlign} min-w-[200px] max-w-[260px] p-2.5 rounded-xl bg-[#160d07]/95 backdrop-blur-md border border-[#d4a84b]/70 shadow-2xl space-y-2 text-[#f2e0b6]`}
                        >
                          <div className="flex items-center gap-2 border-b border-[#8b6914]/30 pb-1.5">
                            <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-6 h-6 flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                              <div className="font-cinzel font-bold text-[11px] truncate">{displayTitle}</div>
                              {lockDc > 0 && kind === 'container' && !prop.opened && !prop.unlocked && (
                                <div className="text-[9px] text-[#fbbf24] font-mono">
                                  {playerPreview ? 'Cerrado con llave' : `Cerradura CD ${lockDc}`}
                                </div>
                              )}
                              {meta.coverBonus && (
                                <div className="text-[9px] text-[#7dd3fc] font-bold">Cobertura: {meta.coverBonus}</div>
                              )}
                            </div>
                          </div>

                          {displayMsg && (kind === 'note' || kind === 'container' || kind === 'scenery' || kind === 'mechanism' || kind === 'explosive') && (
                            <div className="text-[10.5px] text-[#e8d9be] leading-snug whitespace-pre-wrap max-h-28 overflow-y-auto custom-scrollbar">
                              {displayMsg}
                            </div>
                          )}

                          <div className="flex items-center gap-1 flex-wrap pt-0.5">
                            {kind === 'explosive' && (() => {
                              const effDice = prop.diceExpr || meta.diceExpr || '';
                              const btnLabel = meta.actionVerb
                                ? `${meta.actionVerb}${effDice ? ` (${effDice})` : ''}`
                                : (effDice ? `Detonar (${effDice})` : 'Romper');
                              return (
                                <button
                                  type="button"
                                  onClick={() => detonateVttProp(prop)}
                                  className="px-2 py-1 rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] border border-[#f87171] text-white text-[10px] font-black inline-flex items-center gap-1"
                                >
                                  <i className="ph-bold ph-fire"></i>
                                  <span>{btnLabel}</span>
                                </button>
                              );
                            })()}
                            {kind === 'container' && (
                              <button
                                type="button"
                                onClick={() => { setOpenContainerPropId(prop.id); setActivePropId(null); }}
                                className="px-2 py-1 rounded-lg bg-[#d4a84b] hover:bg-[#e5be66] text-[#1a0e05] text-[10px] font-black inline-flex items-center gap-1"
                              >
                                <i className="ph-bold ph-backpack"></i>
                                <span>Abrir</span>
                              </button>
                            )}
                            {kind === 'container' && !playerPreview && (
                              <button
                                type="button"
                                onClick={() => updateMapProps(cur => cur.map(p => p.id === prop.id ? { ...p, opened: !p.opened } : p))}
                                className="px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/50 text-[#f5d07a] text-[10px] font-bold"
                              >
                                {prop.opened ? 'Marcar lleno' : 'Marcar vacío'}
                              </button>
                            )}
                            {(prop.kind === 'lever' || kind === 'mechanism') && !playerPreview && (() => {
                              const onLabel = meta.toggleLabels?.[1] || 'Desactivar';
                              const offLabel = meta.toggleLabels?.[0] || 'Activar';
                              return (
                                <button
                                  type="button"
                                  onClick={() => updateMapProps(cur => cur.map(p => p.id === prop.id ? { ...p, activated: !p.activated } : p))}
                                  className="px-2 py-1 rounded-lg bg-[#4c1d95] hover:bg-[#5b21b6] border border-[#c084fc]/60 text-[#f3e8ff] text-[10px] font-bold"
                                >
                                  {prop.activated ? onLabel : offLabel}
                                </button>
                              );
                            })()}
                            {!playerPreview && isHidden && (
                              <button
                                type="button"
                                onClick={() => updateMapProps(cur => cur.map(p => p.id === prop.id ? { ...p, hidden: false } : p))}
                                className="px-2 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#14532d] text-white text-[10px] font-bold"
                              >
                                Revelar
                              </button>
                            )}
                            {!playerPreview && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => { setEditingPropId(prop.id); setActivePropId(null); }}
                                  className="px-1.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] text-[#e2c27f] text-[10px] font-bold"
                                  title="Editar título, mensaje o visibilidad"
                                >
                                  <i className="ph-bold ph-pencil-simple"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { updateMapProps(cur => cur.filter(p => p.id !== prop.id)); setActivePropId(null); }}
                                  className="px-1.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f87171] text-[10px] font-bold ml-auto"
                                  title="Quitar del mapa"
                                >
                                  <i className="ph-bold ph-trash"></i>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}

                {/* Map State B painted-cell outlines (above grid while painting in Design mode) */}
                <VttMapStateOverlay
                  mapState={mapState}
                  paintingEventId={vttMode === 'design' ? paintingEventId : null}
                  highlightedEventId={mapEventsOpen ? highlightedEventId : null}
                  grid={cfg.grid}
                  refW={refW}
                  refH={refH}
                />

                {/* Ambient Lighting, Torches & Darkvision Mask Layer */}
                <VttLightingSvg
                  refW={refW}
                  refH={refH}
                  grid={cfg.grid}
                  creatures={creatures}
                  placements={placements}
                  explorationCfg={explorationCfg}
                  ambientLevel={ambientLightLevel}
                  extraLights={extraLights}
                  mapProps={mapProps}
                  walls={walls}
                  isDmView={!playerPreview}
                  viewerCreatureIds={playerPreview ? previewViewerIds : null}
                  placingLight={placingLight}
                  onPlaceLight={({ x, y }) => {
                    setExtraLights(prev => [
                      ...prev,
                      { id: `lt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, x, y, radiusFt: newLightRadiusFt },
                    ]);
                    setPlacingLight(false);
                  }}
                  onRemoveLight={(lid) => {
                    setExtraLights(prev => prev.filter(item => item.id !== lid));
                  }}
                />

                {/* Multi-Select Squad Box & Selection Rings (native to Move/Select drag) */}
                <VttMultiSelectSvg
                  refW={refW}
                  refH={refH}
                  marqueeBox={marqueeBox}
                  placements={placements}
                  selectedIds={multiSelectedIds}
                />

                {/* Ephemeral Quick Tactical Drawing Layer (freehand & arrows locked to map zoom/pan) */}
                <VttQuickDrawSvg
                  refW={refW}
                  refH={refH}
                  strokes={quickDrawStrokes}
                  setStrokes={setQuickDrawStrokes}
                  active={quickDrawOpen}
                  mode={quickDrawMode}
                  color={quickDrawColor}
                  size={quickDrawSize}
                />

                {/* BG3 / Foundry-style 60fps SVG Visual Effects Layer (slash, projectiles, AoE bursts, heal, shield, move trails) */}
                <VttEffectsOverlay
                  refW={refW}
                  refH={refH}
                  placementsRef={placementsRef}
                  enabled={true}
                />

                {/* BG3 Floating Combat Text Layer (-18 PG, +12 PG, ¡CRÍTICO!, FALLO, ESCUDO +5 CA) */}
                {floatingTexts.map(ft => {
                  const toneCls = ft.tone === 'damage'
                    ? 'text-[#fecaca] bg-[#7f1d1d]/95 border-[#f87171]'
                    : ft.tone === 'heal'
                      ? 'text-[#bbf7d0] bg-[#14532d]/95 border-[#4ade80]'
                      : ft.tone === 'crit'
                        ? 'text-[#fef08a] bg-[#78350f]/95 border-[#facc15] text-xs tracking-wider'
                        : ft.tone === 'miss'
                          ? 'text-[#e2e8f0] bg-[#1e293b]/92 border-[#94a3b8]'
                          : ft.tone === 'reaction'
                            ? 'text-[#e9d5ff] bg-[#4c1d95]/95 border-[#c084fc]'
                            : 'text-[#fde68a] bg-[#2c1a0e]/95 border-[#d4a84b]';
                  return (
                    <div
                      key={ft.id}
                      className={`vtt-float-text pointer-events-none select-none absolute px-2 py-0.5 rounded-full border-2 font-mono font-black text-[11px] whitespace-nowrap shadow-[0_6px_16px_rgba(0,0,0,0.85)] ${toneCls}`}
                      style={{
                        left: `${ft.x * 100}%`,
                        top: `${ft.y * 100}%`,
                        zIndex: 55,
                      }}
                    >
                      {ft.text}
                    </div>
                  );
                })}

                {/* BG3 Hover Hit % + Advantage/Disadvantage Floating Badge (top z-index so adjacent tokens never cover it) */}
                {pendingWeaponAttack?.hoveredTargetId && (() => {
                  const tId = pendingWeaponAttack.hoveredTargetId;
                  const atkObj = creatureMap.get(pendingWeaponAttack.attackerId);
                  const tgtObj = creatureMap.get(tId);
                  const tgtPos = placements[tId];
                  if (!atkObj || !tgtObj || !tgtPos) return null;
                  const plan = pendingWeaponAttack.proposedApproach;
                  const wCalc = computeWeaponRolls(pendingWeaponAttack.weapon, atkObj);
                  const atkBonus = wCalc.hitTotal != null ? wCalc.hitTotal : parseWeaponHitBonus(pendingWeaponAttack.weapon);
                  const scaleFtHover = cfg.grid?.scaleUnit === 'm'
                    ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                    : (Number(cfg.grid?.scaleValue) || 5);
                  const effAtkPos = plan?.needsMove && plan?.dest ? plan.dest : pendingWeaponAttack.attackerPos;
                  const dFt = effAtkPos
                    ? Math.round(measureMapDistance(effAtkPos, tgtPos, cfg.grid, refW, refH).cells * scaleFtHover)
                    : 5;
                  const hostileNear = placedCreatures.some(o => {
                    if (!o || o.id === atkObj.id) return false;
                    const oPos = placements[o.id];
                    if (!oPos || !areCreaturesHostile(atkObj, o) || isCreatureIncapacitated(o)) return false;
                    return measureMapDistance(effAtkPos, oPos, cfg.grid, refW, refH).cells * scaleFtHover <= 5.8;
                  });
                  const evalCond = computeAttackAdvantageFromConditions(atkObj, tgtObj, {
                    isRanged: Boolean(pendingWeaponAttack.rangeInfo?.isRanged),
                    distFt: dFt,
                    longRangeDisadvantage: Boolean(plan?.longRangeDisadvantage),
                    hostileWithin5ft: hostileNear,
                    helpedBy: helpBuffs[pendingWeaponAttack.attackerId]?.helperName || '',
                  });
                  const coverInfo = effAtkPos
                    ? computeLineOfSightAndCover(effAtkPos, tgtPos, walls)
                    : { cover: 'none', acBonus: 0, blocked: false, label: '' };
                  const hgBonus = getHighGroundBonus(
                    effAtkPos,
                    tgtPos,
                    Boolean(pendingWeaponAttack.rangeInfo?.isRanged)
                  );
                  const shieldBonus = turnEconomy[tId]?.shieldAcBonus || 0;
                  const effTargetAc = (Number(tgtObj.ac) || 10) + (coverInfo.acBonus || 0) + shieldBonus;
                  const pct = computeHitProbabilityPct(atkBonus + hgBonus, effTargetAc, evalCond.rollMode);
                  const pctBg = coverInfo.blocked
                    ? 'bg-[#450a0a]/95 border-[#ef4444] text-[#fecaca]'
                    : pct >= 70
                      ? 'bg-[#14532d]/95 border-[#4ade80] text-[#bbf7d0]'
                      : pct >= 45
                        ? 'bg-[#78350f]/95 border-[#fbbf24] text-[#fde68a]'
                        : 'bg-[#7f1d1d]/95 border-[#f87171] text-[#fecaca]';
                  const tgtDiam = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, tgtPos.size || 1));
                  return (
                    <div
                      className="pointer-events-none select-none absolute whitespace-nowrap flex flex-col items-center gap-0.5"
                      style={{
                        left: `${tgtPos.x * 100}%`,
                        top: `${tgtPos.y * 100}%`,
                        transform: `translate(-50%, calc(-50% - ${Math.round(tgtDiam / 2 + 18)}px))`,
                        zIndex: 62,
                      }}
                    >
                      <div className={`px-2 py-0.5 rounded-full border-2 font-mono font-black text-[11px] shadow-[0_6px_16px_rgba(0,0,0,0.9)] flex items-center gap-1 ${pctBg}`}>
                        {coverInfo.blocked ? (
                          <span>🚫 Sin línea de visión</span>
                        ) : (
                          <>
                            <span>{pct}%</span>
                            {evalCond.rollMode === 'advantage' && (
                              <span className="text-[9px] text-[#4ade80] uppercase">▲ VENT</span>
                            )}
                            {evalCond.rollMode === 'disadvantage' && (
                              <span className="text-[9px] text-[#fca5a5] uppercase">▼ DESV</span>
                            )}
                            {evalCond.autoCrit && (
                              <span className="text-[9px] text-[#fde047]">★ CRIT</span>
                            )}
                          </>
                        )}
                      </div>
                      {!coverInfo.blocked && (coverInfo.acBonus > 0 || shieldBonus > 0 || hgBonus !== 0) && (
                        <div className="flex items-center gap-1">
                          {hgBonus !== 0 && (
                            <div className={`px-1.5 py-0.2 rounded-full border text-[9px] font-bold shadow ${
                              hgBonus > 0
                                ? 'bg-[#14532d]/95 border-[#4ade80] text-[#bbf7d0]'
                                : 'bg-[#7f1d1d]/95 border-[#f87171] text-[#fecaca]'
                            }`}>
                              {hgBonus > 0 ? '▲ +2 Altura' : '▼ -2 Bajo'}
                            </div>
                          )}
                          {(coverInfo.acBonus > 0 || shieldBonus > 0) && (
                            <div className="px-1.5 py-0.2 rounded-full bg-[#0c4a6e]/95 border border-[#38bdf8] text-[#bae6fd] text-[9px] font-bold shadow">
                              🛡 {coverInfo.acBonus > 0 ? coverInfo.label : ''}{coverInfo.acBonus > 0 && shieldBonus > 0 ? ' · ' : ''}{shieldBonus > 0 ? 'Escudo +5' : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* BG3 Quick "Examinar" Hover Card (DM exact stats / Vista PJ narrative health) */}
                {hoveredExamineId && !draggingToken && !pendingWeaponAttack && !pendingSpellTarget && !pendingPhysicalAction && !actionMenuCreatureId && (() => {
                  const exCreature = creatureMap.get(hoveredExamineId);
                  const exPos = placements[hoveredExamineId];
                  if (!exCreature || !exPos) return null;
                  const exDiam = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, exPos.size || 1));
                  return (
                    <VttExamineTooltip
                      creature={exCreature}
                      faction={getFactionById(exCreature.factionId)}
                      pos={exPos}
                      tokenDiameter={exDiam}
                      isPlayerView={playerPreview}
                      shieldActive={(turnEconomy[hoveredExamineId]?.shieldAcBonus || 0) > 0}
                    />
                  );
                })()}

                {/* Placed Creature Tokens Layer */}
                {placedCreatures.map(c => {
                  const entry = placements[c.id];
                  if (!entry) return null;
                  if (playerPreview) {
                    if (entry.hidden) return null;
                    // Allied PJs always see each other; non-party tokens must be inside live vision (dynamic) or un-fogged (persistent)
                    const isControlledByPreview = previewSimPlayerId && entry.controlledBy === previewSimPlayerId;
                    if (c.type !== 'player' && !isControlledByPreview && cfg.grid.type !== 'none') {
                      const occKeys = getOccupiedCellKeys(entry.x, entry.y, entry.size || 1, cfg.grid, refW, refH);
                      if (previewLiveVisibleCells) {
                        if (occKeys.length > 0 && !occKeys.some(k => previewLiveVisibleCells.has(k))) return null;
                      } else if (occKeys.length > 0 && occKeys.every(k => Boolean(cellLayers[k]?.fog))) {
                        return null;
                      }
                    }
                  }
                  const isDragging = draggingToken?.creatureId === c.id && draggingToken?.moved;
                  const posX = isDragging ? draggingToken.rawX : entry.x;
                  const posY = isDragging ? draggingToken.rawY : entry.y;
                  const sizeSquares = entry.size || 1;
                  const diameter = Math.max(22, getTokenDiameterPx(cfg.grid, fittedBox.width, sizeSquares));
                  const isActiveTurn = c.id === activeCreatureId || (Boolean(activeGroupId) && c.groupId === activeGroupId);
                  const isSelected = c.id === selectedCreatureId;
                  const isDead = (c.currentHp ?? 1) <= 0;
                  const hpPct = Math.max(0, Math.min(100, ((c.currentHp || 0) / Math.max(c.maxHp || 1, 1)) * 100));
                  const style = TYPE_RING[c.type] || TYPE_RING.neutral;
                  const faction = getFactionById(c.factionId);
                  const borderColor = isSelected ? '#facc15' : (faction?.color || style.border);
                  const spellTargetCheck = pendingSpellTarget ? checkSpellTargetValidity(c.id, pendingSpellTarget) : null;
                  const spellTargetCount = pendingSpellTarget ? (pendingSpellTarget.selections?.[c.id] || 0) : 0;

                  return (
                    <div
                      key={c.id}
                      onPointerDown={e => handleTokenPointerDown(e, c.id)}
                      onContextMenu={e => handleViewportContextMenu(e, c.id)}
                      onMouseEnter={e => {
                        if (pendingPhysicalAction?.kind === 'shove' && c.id !== pendingPhysicalAction.actorId) {
                          setPendingPhysicalAction(prev => (prev && prev.kind === 'shove' ? { ...prev, hoveredTargetId: c.id } : prev));
                          return;
                        }
                        if (pendingWeaponAttack && c.id !== pendingWeaponAttack.attackerId) {
                          const plan = computeWeaponApproachPlan(c.id, pendingWeaponAttack);
                          setPendingWeaponAttack(prev => (prev ? { ...prev, hoveredTargetId: c.id, proposedApproach: plan } : null));
                          return;
                        }
                        if (examineTimerRef.current) clearTimeout(examineTimerRef.current);
                        if (e.altKey) {
                          setHoveredExamineId(c.id);
                        } else {
                          examineTimerRef.current = setTimeout(() => setHoveredExamineId(c.id), 260);
                        }
                      }}
                      onMouseLeave={() => {
                        if (examineTimerRef.current) {
                          clearTimeout(examineTimerRef.current);
                          examineTimerRef.current = null;
                        }
                        setHoveredExamineId(prev => (prev === c.id ? null : prev));
                        if (pendingPhysicalAction?.kind === 'shove' && pendingPhysicalAction.hoveredTargetId === c.id) {
                          setPendingPhysicalAction(prev => (prev && prev.kind === 'shove' ? { ...prev, hoveredTargetId: null } : prev));
                        }
                        if (pendingWeaponAttack?.hoveredTargetId === c.id) {
                          setPendingWeaponAttack(prev => (prev ? { ...prev, hoveredTargetId: null, proposedApproach: null } : null));
                        }
                      }}
                      onDoubleClick={e => {
                        if (pendingSpellTarget || pendingWeaponAttack) return;
                        if (playerPreview && !isPreviewControllable(c.id)) return;
                        e.stopPropagation();
                        setActionMenuCreatureId(null);
                        openCombatDrawer(c.id, 'combate');
                      }}
                      style={{
                        position: 'absolute',
                        left: `${posX * 100}%`,
                        top: `${posY * 100}%`,
                        width: `${diameter}px`,
                        height: `${diameter}px`,
                        transform: `translate(-50%, -50%) scale(${isDragging ? 1.09 : 1})`,
                        zIndex: isDragging ? 40 : spellTargetCount > 0 ? 35 : isActiveTurn ? 30 : isSelected ? 25 : 15,
                        opacity: spellTargetCheck && !spellTargetCheck.valid ? 0.35 : (entry.hidden ? 0.48 : 1),
                        transition: isDragging
                          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), filter 140ms ease'
                          : 'left 210ms cubic-bezier(0.22, 1, 0.36, 1), top 210ms cubic-bezier(0.22, 1, 0.36, 1), width 180ms ease, height 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease',
                        filter: isDragging ? 'drop-shadow(0 12px 14px rgba(0,0,0,0.65))' : undefined,
                        willChange: isDragging ? 'left, top, transform' : undefined,
                      }}
                      title={
                        spellTargetCheck && !spellTargetCheck.valid
                          ? `${c.name} — ${spellTargetCheck.reason}`
                          : playerPreview && c.type !== 'player'
                            ? `${c.name}${faction ? ` · ${faction.name}` : ''}`
                            : `${c.name}${faction ? ` · ${faction.name}` : ''} · PG ${c.currentHp ?? 0}/${c.maxHp ?? 0}${entry.hidden ? ' (Oculto)' : ''}`
                      }
                      className={`group ${pendingSpellTarget ? (spellTargetCheck?.valid ? 'cursor-crosshair' : 'cursor-not-allowed') : pendingPhysicalAction?.kind === 'jump' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'} ${tokenPulseById[c.id] === 'hit' ? 'vtt-token-hit' : tokenPulseById[c.id] === 'heal' ? 'vtt-token-heal' : tokenPulseById[c.id] === 'jump' ? 'vtt-token-jump' : ''}`}
                    >
                      {/* Spell target valid / selected halo */}
                      {pendingSpellTarget && spellTargetCheck?.valid && (
                        <div
                          className="absolute -inset-1 rounded-full pointer-events-none"
                          style={{
                            boxShadow: spellTargetCount > 0
                              ? (pendingSpellTarget.isHealing
                                  ? '0 0 0 3px #4ade80, 0 0 16px 3px rgba(74,222,128,0.8)'
                                  : '0 0 0 3px #c084fc, 0 0 16px 3px rgba(192,132,252,0.85)')
                              : (pendingSpellTarget.isHealing
                                  ? '0 0 0 2px rgba(74,222,128,0.7)'
                                  : '0 0 0 2px rgba(192,132,252,0.7)'),
                          }}
                        />
                      )}

                      {/* Spell target assigned count badge (×2 / ✓) */}
                      {spellTargetCount > 0 && (
                        <div
                          className={`absolute -top-2 -right-2 z-30 min-w-[20px] h-5 px-1 rounded-full border-2 border-[#140d07] text-[10px] font-mono font-black flex items-center justify-center shadow-lg pointer-events-none ${
                            pendingSpellTarget?.isHealing
                              ? 'bg-[#22c55e] text-[#052e16]'
                              : 'bg-[#a855f7] text-white'
                          }`}
                        >
                          {pendingSpellTarget?.repeatable ? `×${spellTargetCount}` : '✓'}
                        </div>
                      )}
                      {/* Ground contact shadow */}
                      <VttTokenGroundShadow lifted={isDragging} />

                      {/* Rotating arcane rune ring on active turn */}
                      {isActiveTurn && (
                        <VttTurnRuneRing color={c.type === 'enemy' || c.type === 'boss' ? '#f87171' : '#facc15'} />
                      )}

                      {/* Circular 3D token body */}
                      <div
                        className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center relative ${isDragging ? 'vtt-token-3d-lifted' : 'vtt-token-3d'}`}
                        style={{
                          border: '1px solid rgba(0,0,0,0.65)',
                          boxShadow: isSelected ? '0 0 12px rgba(250,204,21,0.55), 0 4px 10px rgba(0,0,0,0.72)' : undefined,
                          backgroundColor: style.bg,
                          filter: isDead ? 'grayscale(0.95) brightness(0.65)' : undefined,
                        }}
                      >
                        {c.token ? (
                          <img
                            src={c.token}
                            alt={c.name}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <span
                            className="font-cinzel font-black leading-none select-none"
                            style={{
                              color: style.text,
                              fontSize: `${Math.max(9, Math.round(diameter * 0.36))}px`,
                            }}
                          >
                            {getInitials(c.name)}
                          </span>
                        )}

                        {/* Subtle upper specular sheen for physical miniature feel */}
                        <div
                          className="absolute inset-0 rounded-full pointer-events-none"
                          style={{
                            background: 'linear-gradient(155deg, rgba(255,250,235,0.22) 0%, rgba(255,255,255,0) 42%, rgba(0,0,0,0.34) 100%)',
                          }}
                          aria-hidden="true"
                        />

                        {isDead && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <i
                              className="ph-fill ph-skull text-white/90"
                              style={{ fontSize: `${Math.max(12, Math.round(diameter * 0.48))}px` }}
                            ></i>
                          </div>
                        )}
                      </div>

                      {/* Metallic ornamental token frame */}
                      <VttTokenFrame
                        type={c.type}
                        factionColor={faction?.color || ''}
                        isSelected={isSelected}
                        isHidden={Boolean(entry.hidden)}
                        isDead={isDead}
                      />

                      {/* Condition / Concentration micro-badges around token */}
                      {(c.conditions || []).length > 0 && (
                        <div className="absolute -top-1.5 -left-1.5 flex items-center gap-0.5 pointer-events-none">
                          {(c.conditions || []).slice(0, 3).map(cond => {
                            const isConc = cond === 'Concentración';
                            return (
                              <span
                                key={cond}
                                title={cond}
                                className={`w-4 h-4 rounded-full flex items-center justify-center shadow border ${
                                  isConc
                                    ? 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]'
                                    : 'bg-[#3b1515] border-[#f59e0b] text-[#fde68a]'
                                }`}
                              >
                                <ConditionIcon condition={cond} size={10} />
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Hidden eye-slash badge */}
                      {entry.hidden && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1a120b] border border-[#d4a84b] flex items-center justify-center text-[#f2d08b] shadow">
                          <i className="ph-bold ph-eye-slash text-[9px]"></i>
                        </span>
                      )}

                      {/* Curved HP arc hugging token rim (hidden for enemies in Vista PJ) */}
                      {(!playerPreview || isPreviewControllable(c.id)) && (
                        <VttTokenHpArc hpPct={hpPct} />
                      )}

                      {/* Clean readable nameplate */}
                      {showLabels && (
                        <div
                          className="vtt-token-label absolute left-1/2 -translate-x-1/2 top-full mt-2 px-1.5 py-px rounded-md text-[#f5e6c8] font-bold whitespace-nowrap pointer-events-none"
                          style={{ fontSize: '9.5px', lineHeight: 1.25 }}
                        >
                          {c.name}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Progressive Exploration View Bounds: draggable/resizable DM box & seamless void in Vista PJ */}
                {explorationCfg.enabled && activeViewBounds && (
                  <VttViewBoundsOverlay
                    bounds={activeViewBounds}
                    mapBoxRef={mapBoxRef}
                    playerView={playerPreview}
                    onChange={(next) => updateExplorationCfg({ viewBounds: next })}
                    onCommit={(finalBounds) => syncViewBoundsLive(finalBounds)}
                    onFitToPlayers={handleFitViewBoundsToPlayers}
                  />
                )}
              </div>
            </div>
          )}

          {/* Custom TTRPG Right-Click Context Menu (DM) */}
          {contextMenu && (() => {
            const targetC = contextMenu.creatureId ? creatureMap.get(contextMenu.creatureId) : null;
            const targetPos = contextMenu.creatureId ? placements[contextMenu.creatureId] : null;
            const targetWall = contextMenu.wallId ? walls.find(w => w.id === contextMenu.wallId) : null;
            const cellData = contextMenu.cellK ? (cellLayers[contextMenu.cellK] || {}) : {};
            const QUICK_CONDS = ['Concentración', 'Derribado', 'Envenenado', 'Apresado', 'Cegado', 'Asustado', 'Aturdido', 'Invisible'];
            const targetConds = targetC?.conditions || [];
            const targetPb = targetC
              ? (targetC.profBonus !== undefined && targetC.profBonus !== ''
                ? (parseInt(targetC.profBonus, 10) || 2)
                : (PROF_BONUS[Math.max(1, Math.min(20, parseInt(targetC.characterLevel, 10) || 1)) - 1] ?? 2))
              : 2;
            const applyCtxHp = (mode) => {
              if (!targetC || !combatActions) return;
              const amt = parseInt(ctxHpInput, 10);
              if (!amt || amt <= 0) return;
              if (mode === 'temp') {
                combatActions.onUpdate?.(targetC.id, { tempHp: amt });
              } else {
                combatActions.onApplyHpChange?.(targetC.id, mode === 'dmg', amt);
              }
              setCtxHpInput('');
            };
            return (
              <div
                onPointerDown={e => e.stopPropagation()}
                onContextMenu={e => e.preventDefault()}
                style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
                className={`absolute z-50 rounded-xl bg-[#1c120a]/98 border border-[#d4a84b]/65 shadow-2xl p-2 text-xs text-[#f2e0b6] backdrop-blur-md space-y-1.5 ${
                  targetC && targetPos ? 'w-[268px]' : targetWall ? 'w-[248px]' : 'w-56'
                }`}
              >
                {targetWall ? (
                  <>
                    <div className="px-1 pb-1.5 border-b border-[#8b6914]/35 flex items-center justify-between gap-2">
                      <span className="font-cinzel font-bold text-[#f2d08b]">
                        {targetWall.kind === 'door'
                          ? 'Puerta'
                          : targetWall.kind === 'climbable'
                            ? 'Muro escalable'
                            : 'Muro sólido'}
                      </span>
                      <span className="text-[9.5px] font-bold text-[#a08060]">DM</span>
                    </div>

                    {/* Change wall kind */}
                    <div className="space-y-1">
                      <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#a08060] px-0.5">Tipo de barrera</div>
                      <div className="grid grid-cols-3 gap-1">
                        {[
                          { id: 'wall', label: 'Muro', icon: 'ph-wall' },
                          { id: 'door', label: 'Puerta', icon: 'ph-door' },
                          { id: 'climbable', label: 'Escalable', icon: 'ph-ladder' },
                        ].map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleUpdateWall(targetWall.id, {
                              kind: opt.id,
                              ...(opt.id !== 'climbable' ? { dc: null } : {}),
                            })}
                            className={`flex items-center justify-center gap-1 py-1 px-1 rounded-md border text-[10px] font-bold transition-colors ${
                              (targetWall.kind || 'wall') === opt.id
                                ? 'bg-[#7c2d12] border-[#fb923c] text-[#ffedd5]'
                                : 'bg-[#2c1a0e] border-[#8b6914]/35 text-[#c9a96e] hover:bg-[#3d2512]'
                            }`}
                          >
                            <i className={`ph-bold ${opt.icon} text-[11px]`}></i>
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Toggle Open / Closed for Door or Climbable */}
                    {(targetWall.kind === 'door' || targetWall.kind === 'climbable') && (
                      <button
                        type="button"
                        onClick={() => handleToggleWallOpen(targetWall.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border font-bold text-[11px] transition-colors ${
                          targetWall.open
                            ? 'bg-[#1a5c2a]/85 hover:bg-[#1f6e33] border-[#4ade80]/50 text-white'
                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2e0b6]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <i className={`ph-bold ${targetWall.open ? 'ph-lock-simple-open' : 'ph-lock-simple'} text-sm`}></i>
                          <span>
                            {targetWall.kind === 'door'
                              ? (targetWall.open ? 'Puerta abierta' : 'Puerta cerrada')
                              : (targetWall.open ? 'Escalada permitida (×2)' : 'Escalada bloqueada')}
                          </span>
                        </span>
                        <span className="text-[9.5px] opacity-85">{targetWall.open ? 'Cerrar' : 'Abrir'}</span>
                      </button>
                    )}

                    {/* Per-wall Athletics DC (DM reference only) */}
                    {targetWall.kind === 'climbable' && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#a7f3d0]">
                            Atletismo CD (solo DM)
                          </span>
                          <input
                            type="number"
                            min="0"
                            max="35"
                            placeholder="—"
                            value={targetWall.dc || ''}
                            onChange={e => {
                              const val = parseInt(e.target.value, 10);
                              handleUpdateWall(targetWall.id, { dc: Number.isFinite(val) && val > 0 ? val : null });
                            }}
                            className="w-12 text-center bg-[#2c1a0e] border border-[#34d399]/55 rounded px-1 py-0.5 text-[11px] font-mono font-bold text-[#a7f3d0] focus:outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-6 gap-1">
                          {[0, 10, 12, 15, 18, 20].map(dc => (
                            <button
                              key={dc}
                              type="button"
                              onClick={() => handleUpdateWall(targetWall.id, { dc: dc > 0 ? dc : null })}
                              className={`py-0.5 rounded border text-[10px] font-mono font-bold transition-colors ${
                                (targetWall.dc || 0) === dc
                                  ? 'bg-[#1a5c2a] border-[#34d399] text-white'
                                  : 'bg-[#2c1a0e] border-[#8b6914]/35 text-[#c9a96e] hover:bg-[#3d2512]'
                              }`}
                            >
                              {dc === 0 ? '—' : dc}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-1 border-t border-[#8b6914]/30">
                      <button
                        type="button"
                        onClick={() => { handleDeleteWall(targetWall.id); setContextMenu(null); }}
                        className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-[#7a1c1c]/80 border border-[#7a1c1c]/45 text-[#fca5a5] hover:text-white font-bold text-[11px]"
                      >
                        <i className="ph-bold ph-trash text-xs"></i>
                        <span>Borrar este muro</span>
                      </button>
                    </div>
                  </>
                ) : targetC && targetPos ? (
                  <>
                    {/* Header: Name, AC & HP */}
                    <div className="px-1 pb-1.5 border-b border-[#8b6914]/35 flex items-center justify-between gap-2">
                      <span className="font-cinzel font-bold text-[#f2d08b] truncate">{targetC.name}</span>
                      <div className="flex items-center gap-1.5 flex-shrink-0 font-mono text-[10.5px]">
                        {targetC.ac && (
                          <span className="px-1.5 py-px rounded bg-[#2c1a0e] border border-[#8b6914]/45 text-[#d4b895]" title="Clase de Armadura">
                            CA {targetC.ac}
                          </span>
                        )}
                        <span className="font-bold text-[#f2e0b6]">
                          {targetC.currentHp ?? 0}/{targetC.maxHp ?? 0}
                          {(targetC.tempHp || 0) > 0 && <span className="text-[#7dd3fc]"> +{targetC.tempHp}</span>}
                        </span>
                      </div>
                    </div>

                    {/* 1. Quick Damage / Heal / Temp HP */}
                    {combatActions && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          autoFocus
                          placeholder="PG"
                          value={ctxHpInput}
                          onChange={e => setCtxHpInput(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') applyCtxHp('dmg'); }}
                          className="w-14 text-center bg-[#2c1a0e] border border-[#8b6914]/55 rounded-lg px-1.5 py-1 text-xs font-mono font-bold text-[#f2e0b6] placeholder:text-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                        />
                        <button
                          type="button"
                          disabled={!ctxHpInput}
                          onClick={() => applyCtxHp('dmg')}
                          title="Aplicar daño (Enter)"
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg bg-[#7a1c1c] hover:bg-[#991b1b] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
                        >
                          <i className="ph-bold ph-sword text-[11px]"></i>
                          <span>−Daño</span>
                        </button>
                        <button
                          type="button"
                          disabled={!ctxHpInput}
                          onClick={() => applyCtxHp('heal')}
                          title="Curar PG"
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#1f6e33] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
                        >
                          <i className="ph-bold ph-heart text-[11px]"></i>
                          <span>+Curar</span>
                        </button>
                        <button
                          type="button"
                          disabled={!ctxHpInput}
                          onClick={() => applyCtxHp('temp')}
                          title="Establecer PG temporales"
                          className="inline-flex items-center justify-center py-1 px-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] text-[10px] font-bold disabled:opacity-35 transition-colors"
                        >
                          Temp
                        </button>
                      </div>
                    )}

                    {/* 1.4. Quick Backpack & Purse access from VTT */}
                    {targetC.type === 'player' ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setContextMenu(null);
                            window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', { detail: { creatureId: targetC.id, tab: 'purse', isPlayerView: playerPreview } }));
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/50 text-[#f5d07a] text-[11px] font-bold transition-colors"
                        >
                          <i className="ph-fill ph-coins text-xs text-[#f5d07a]"></i>
                          <span>Monedero</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setContextMenu(null);
                            window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', { detail: { creatureId: targetC.id, tab: 'bag', isPlayerView: playerPreview } }));
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2e0b6] text-[11px] font-bold transition-colors"
                        >
                          <i className="ph-fill ph-backpack text-xs text-[#d4a84b]"></i>
                          <span>Mochila</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setContextMenu(null);
                          const simPlayerId = playerPreview ? (previewPlayerId || playerCreatures[0]?.id || null) : null;
                          window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: targetC.id, asPlayerId: simPlayerId } }));
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#2a1d0c] hover:bg-[#3d2910] border border-[#c9a227]/60 text-[#f5d07a] text-[11px] font-bold transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <i className={`ph-fill ${targetC.isMerchant ? 'ph-storefront' : 'ph-backpack'} text-xs text-[#f5d07a]`}></i>
                          <span>{targetC.isMerchant ? 'Mochila / Comprar' : 'Ver mochila / Comprar'}</span>
                        </span>
                        <i className="ph-bold ph-arrow-square-out text-[10px] opacity-80"></i>
                      </button>
                    )}

                    {/* 2. Submenu: Estados (compact toggle + active pills inline) */}
                    {combatActions?.onToggleCondition && (
                      <div className="space-y-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setCtxSubmenu(s => (s === 'conditions' ? null : 'conditions'))}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                            ctxSubmenu === 'conditions'
                              ? 'bg-[#3d2512] border-[#d4a84b] text-[#f2d08b]'
                              : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#f2e0b6]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <i className="ph-bold ph-sparkle text-xs text-[#f59e0b]"></i>
                            <span>Estados</span>
                            {targetConds.length > 0 && (
                              <span className="px-1.5 py-0 rounded-full text-[9.5px] font-mono bg-[#7c2d12] text-[#fef3c7] border border-[#f59e0b]/60">
                                {targetConds.length}
                              </span>
                            )}
                          </span>
                          <i className={`ph-bold ${ctxSubmenu === 'conditions' ? 'ph-caret-down' : 'ph-caret-right'} text-xs text-[#c9a96e]`}></i>
                        </button>

                        {/* Always show active condition chips compactly so DM sees them at a glance */}
                        {ctxSubmenu !== 'conditions' && targetConds.length > 0 && (
                          <div className="flex flex-wrap gap-1 px-0.5">
                            {targetConds.map(cond => (
                              <button
                                key={cond}
                                type="button"
                                onClick={() => combatActions.onToggleCondition(targetC.id, cond)}
                                title={`Quitar ${cond}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-bold ${
                                  cond === 'Concentración'
                                    ? 'bg-[#0c4a6e] border-[#38bdf8]/70 text-[#e0f2fe]'
                                    : 'bg-[#7c2d12] border-[#f59e0b]/70 text-[#fef3c7]'
                                }`}
                              >
                                <ConditionIcon condition={cond} size={10} />
                                <span>{cond}</span>
                                <i className="ph-bold ph-x text-[8px] opacity-80"></i>
                              </button>
                            ))}
                          </div>
                        )}

                        {ctxSubmenu === 'conditions' && (
                          <div className="space-y-1 p-1.5 rounded-lg bg-[#140d07]/85 border border-[#8b6914]/35">
                            <div className="grid grid-cols-2 gap-1">
                              {QUICK_CONDS.map(cond => {
                                const active = targetConds.includes(cond);
                                const isConc = cond === 'Concentración';
                                return (
                                  <button
                                    key={cond}
                                    type="button"
                                    onClick={() => combatActions.onToggleCondition(targetC.id, cond)}
                                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10.5px] font-bold text-left transition-colors truncate ${
                                      active
                                        ? isConc
                                          ? 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]'
                                          : 'bg-[#7c2d12] border-[#f59e0b] text-[#fef3c7]'
                                        : 'bg-[#2c1a0e]/85 border-[#8b6914]/35 text-[#d4b895] hover:bg-[#3d2512] hover:text-[#f2e0b6]'
                                    }`}
                                  >
                                    <ConditionIcon condition={cond} size={12} />
                                    <span className="truncate">{cond}</span>
                                  </button>
                                );
                              })}
                            </div>
                            {targetConds.filter(c => !QUICK_CONDS.includes(c)).length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {targetConds.filter(c => !QUICK_CONDS.includes(c)).map(cond => (
                                  <button
                                    key={cond}
                                    type="button"
                                    onClick={() => combatActions.onToggleCondition(targetC.id, cond)}
                                    title={`Quitar ${cond}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#7c2d12] border border-[#f59e0b]/70 text-[#fef3c7] text-[9.5px] font-bold"
                                  >
                                    <span>{cond}</span>
                                    <i className="ph-bold ph-x text-[8px]"></i>
                                  </button>
                                ))}
                              </div>
                            )}
                            <select
                              value=""
                              onChange={e => {
                                if (e.target.value) combatActions.onToggleCondition(targetC.id, e.target.value);
                              }}
                              className="w-full bg-[#2c1a0e] border border-[#8b6914]/40 rounded-md px-2 py-1 text-[10.5px] font-bold text-[#c9a96e] focus:outline-none focus:border-[#d4a84b]"
                            >
                              <option value="">+ Otro estado…</option>
                              {CONDITIONS.filter(c => !QUICK_CONDS.includes(c) && !targetConds.includes(c)).map(c => (
                                <option key={c} value={c} className="bg-[#1c120a] text-[#f2e0b6]">{c}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3. Quick 1-click Saving Throws */}
                    <div className="pt-0.5">
                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#a08060] mb-1 px-0.5">
                        Salvación rápida (d20)
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {SAVE_STATS.map(({ key, label }) => {
                          const score = parseInt(targetC.stats?.[key], 10);
                          const hasScore = !Number.isNaN(score);
                          const mod = hasScore ? Math.floor((score - 10) / 2) : null;
                          const isProf = Boolean(targetC.savingThrowProfs?.[key]);
                          const saveVal = mod !== null ? (isProf ? mod + targetPb : mod) : null;
                          const saveStr = saveVal === null ? '—' : (saveVal >= 0 ? `+${saveVal}` : `${saveVal}`);
                          return (
                            <button
                              key={key}
                              type="button"
                              disabled={saveVal === null}
                              onClick={() => {
                                if (saveVal === null) return;
                                const notation = saveVal >= 0 ? `1d20+${saveVal}` : `1d20${saveVal}`;
                                rollDice(notation, `Salvación ${label} — ${targetC.name}`);
                                setContextMenu(null);
                              }}
                              title={hasScore ? `Tirar Salvación de ${label} (${saveStr})` : `${label} sin puntuar`}
                              className={`py-1 px-0.5 rounded border text-center leading-tight transition-colors disabled:opacity-35 ${
                                isProf
                                  ? 'bg-[#1a3a6b]/70 hover:bg-[#1e4b8a] border-[#38bdf8]/55 text-[#e0f2fe]'
                                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#f2e0b6]'
                              }`}
                            >
                              <div className="text-[8px] font-bold opacity-80">{label}</div>
                              <div className="text-[10px] font-mono font-black">{saveStr}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3.5. Submenu: Pistas del PNJ (spacious scrollable list when expanded) */}
                    {targetC.type !== 'player' && Array.isArray(targetC.clues) && targetC.clues.length > 0 && (
                      <div className="pt-1 border-t border-[#8b6914]/30 space-y-1">
                        <button
                          type="button"
                          onClick={() => setCtxSubmenu(s => (s === 'clues' ? null : 'clues'))}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                            ctxSubmenu === 'clues'
                              ? 'bg-[#3d2512] border-[#4ade80] text-[#dcfce7]'
                              : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#f2e0b6]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <i className="ph-bold ph-book-open-text text-xs text-[#4ade80]"></i>
                            <span>Pistas</span>
                            <span className="px-1.5 py-0 rounded-full text-[9.5px] font-mono bg-[#14532d]/80 text-[#dcfce7] border border-[#4ade80]/50">
                              {targetC.clues.filter(cl => cl?.revealed).length}/{targetC.clues.length}
                            </span>
                          </span>
                          <i className={`ph-bold ${ctxSubmenu === 'clues' ? 'ph-caret-down' : 'ph-caret-right'} text-xs text-[#c9a96e]`}></i>
                        </button>

                        {ctxSubmenu === 'clues' && (
                          <div className="p-1.5 rounded-lg bg-[#140d07]/85 border border-[#8b6914]/35 space-y-1.5">
                            <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                              {targetC.clues.map(clue => {
                                const isRev = Boolean(clue.revealed);
                                return (
                                  <button
                                    key={clue.id}
                                    type="button"
                                    onClick={() => {
                                      const next = targetC.clues.map(cl =>
                                        cl.id === clue.id
                                          ? { ...cl, revealed: !isRev, revealedAt: !isRev ? (cl.revealedAt || Date.now()) : null }
                                          : cl
                                      );
                                      combatActions.onUpdate?.(targetC.id, { clues: next });
                                    }}
                                    title={
                                      `${clue.title}${clue.detail ? `\n${clue.detail}` : ''}\n\nClic para ${isRev ? 'ocultar' : 'revelar al Diario de los jugadores'}`
                                    }
                                    className={`w-full flex items-start gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                                      isRev
                                        ? 'bg-[#14532d]/65 hover:bg-[#166534]/80 border-[#4ade80]/45 text-[#dcfce7]'
                                        : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#f2e0b6]'
                                    }`}
                                  >
                                    <i className={`ph-bold ${isRev ? 'ph-check-circle text-[#4ade80]' : 'ph-lock-simple text-[#d4a84b]'} text-xs mt-0.5 flex-shrink-0`}></i>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1">
                                        <span className="text-[10.5px] font-bold truncate flex-1">{clue.title}</span>
                                        {clue.dcCheck && (
                                          <span className="text-[8.5px] font-mono px-1 rounded bg-black/35 text-[#d4a84b] flex-shrink-0">
                                            {clue.dcCheck}
                                          </span>
                                        )}
                                      </div>
                                      {clue.detail && (
                                        <div className="text-[9.5px] opacity-75 line-clamp-2 leading-snug mt-0.5">
                                          {clue.detail}
                                        </div>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => { openCombatDrawer(targetC.id, 'diario'); setContextMenu(null); }}
                              className="w-full text-center py-1 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/35 text-[10px] font-bold text-[#d4a84b]"
                            >
                              Gestionar / Añadir pistas en Diario →
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 3.6. Submenu: Enviar a otra escena (ideal cuando el grupo se divide) */}
                    {allMaps.length > 1 && (
                      <div className="pt-1 border-t border-[#8b6914]/30 space-y-1">
                        <button
                          type="button"
                          onClick={() => setCtxSubmenu(s => (s === 'sendScene' ? null : 'sendScene'))}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                            ctxSubmenu === 'sendScene'
                              ? 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]'
                              : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/40 text-[#f2e0b6]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <i className="ph-bold ph-door-open text-xs text-[#38bdf8]"></i>
                            <span>Enviar a escena…</span>
                          </span>
                          <i className={`ph-bold ${ctxSubmenu === 'sendScene' ? 'ph-caret-down' : 'ph-caret-right'} text-xs text-[#c9a96e]`}></i>
                        </button>

                        {ctxSubmenu === 'sendScene' && (() => {
                          const linkedIds = new Set(mapPins.filter(p => p.kind === 'portal' && p.targetMapId).map(p => p.targetMapId));
                          const sortByPortal = (list) => [...list]
                            .filter(m => m.id !== activeMap?.id)
                            .sort((a, b) => (linkedIds.has(b.id) ? 1 : 0) - (linkedIds.has(a.id) ? 1 : 0));
                          const gSession = sortByPortal(groupedMaps.sessionMaps);
                          const gModule = sortByPortal(groupedMaps.activeModuleMaps);
                          const gOther = sortByPortal(groupedMaps.otherModuleMaps);
                          const sections = [
                            gSession.length > 0 && { label: 'En esta sesión', list: gSession },
                            gModule.length > 0 && { label: gSession.length > 0 ? 'Otros mapas del módulo' : 'Mapas del módulo', list: gModule },
                            gOther.length > 0 && { label: 'Otros módulos', list: gOther },
                          ].filter(Boolean);

                          const renderSceneBtn = (m) => {
                            const isLinked = linkedIds.has(m.id);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  handleMoveCreatureToScene(targetC.id, m.id);
                                  setContextMenu(null);
                                }}
                                className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#0c4a6e] border border-[#8b6914]/35 hover:border-[#38bdf8]/60 text-[10.5px] font-bold text-[#f2e0b6] text-left transition-colors"
                              >
                                <span className="truncate flex items-center gap-1">
                                  <i className={`ph-bold ${isLinked ? 'ph-door-open text-[#38bdf8]' : m.id === hubMapId ? 'ph-buildings text-[#f59e0b]' : 'ph-map-trifold text-[#c9a96e]'} text-xs flex-shrink-0`}></i>
                                  <span className="truncate">{m.title}</span>
                                </span>
                                {isLinked && <span className="text-[9px] text-[#7dd3fc] flex-shrink-0">Portal</span>}
                              </button>
                            );
                          };

                          return (
                            <div className="p-1.5 rounded-lg bg-[#140d07]/85 border border-[#38bdf8]/35 max-h-48 overflow-y-auto custom-scrollbar space-y-1.5">
                              {sections.map((sec, idx) => (
                                <div key={sec.label} className="space-y-1">
                                  {(sections.length > 1 || idx > 0) && (
                                    <div className="text-[9px] uppercase tracking-wider font-bold text-[#a08060] px-1 pt-0.5">
                                      {sec.label}
                                    </div>
                                  )}
                                  {sec.list.map(renderSceneBtn)}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* 3.8. Quick Extra Movement (DM in Combat) */}
                    {!playerPreview && turnIndex >= 0 && (() => {
                      const mvStats = getCreatureMovementStats(targetC, turnEconomy[targetC.id], masteryEffects.slowFt?.[targetC.id]);
                      return (
                        <div className="pt-1 border-t border-[#8b6914]/30 space-y-1">
                          <div className="flex items-center justify-between text-[10px] px-0.5">
                            <span className="font-bold text-[#86efac] inline-flex items-center gap-1">
                              <i className="ph-bold ph-footprints text-xs"></i>
                              <span>Movimiento extra (turno)</span>
                            </span>
                            <span className="font-mono font-bold text-[#bae6fd]">
                              {mvStats.remFt}/{mvStats.maxFt} ft
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {[5, 10, 15, 30].map(val => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => {
                                  handleGrantMoveFeet(targetC.id, val);
                                  setContextMenu(null);
                                }}
                                className="flex-1 py-1 rounded-md bg-[#14532d]/80 hover:bg-[#166534] border border-[#4ade80]/50 text-[#dcfce7] text-[10px] font-mono font-bold transition-colors"
                              >
                                +{val}
                              </button>
                            ))}
                            {mvStats.bonusFt > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleGrantMoveFeet(targetC.id, 'clear');
                                  setContextMenu(null);
                                }}
                                title={`Quitar extra (-${mvStats.bonusFt} ft)`}
                                className="px-1.5 py-1 rounded-md bg-[#3a1212] hover:bg-[#5c1616] border border-[#ef4444]/45 text-[#fecaca] text-[10px] font-bold transition-colors"
                              >
                                <i className="ph-bold ph-x text-[10px]"></i>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* 4. Compact Token & Sheet Actions */}
                    <div className="pt-1 border-t border-[#8b6914]/30 space-y-1">
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => { openCombatDrawer(targetC.id, 'combate'); setContextMenu(null); }}
                          className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 font-bold text-[10.5px]"
                        >
                          <i className="ph-bold ph-sword text-xs text-[#d4a84b]"></i>
                          <span>Combate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { openCombatDrawer(targetC.id, 'magia'); setContextMenu(null); }}
                          className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 font-bold text-[10.5px]"
                        >
                          <i className="ph-bold ph-magic-wand text-xs text-[#c084fc]"></i>
                          <span>Magia</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { openCombatDrawer(targetC.id, 'diario'); setContextMenu(null); }}
                          className="flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 font-bold text-[10.5px]"
                        >
                          <i className="ph-bold ph-book-open-text text-xs text-[#4ade80]"></i>
                          <span>Diario</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-1 px-0.5">
                        <span className="text-[10px] font-bold text-[#a08060]">Tamaño</span>
                        <div className="inline-flex items-center rounded-md overflow-hidden border border-[#8b6914]/45 bg-[#2c1a0e]">
                          {TOKEN_SIZES.map(sz => (
                            <button
                              key={sz.squares}
                              type="button"
                              onClick={() => { setTokenSize(targetC.id, sz.squares); setContextMenu(null); }}
                              className={`px-1.5 py-0.5 text-[10px] font-bold ${
                                (targetPos.size || 1) === sz.squares ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:bg-[#3d2512]'
                              }`}
                            >
                              {sz.short}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() => { setSelectedCreatureId(targetC.id); setAuraEditorOpen(true); setContextMenu(null); }}
                          title={targetPos.aura?.radiusFt ? `Editar Aura (${targetPos.aura.radiusFt} ft)` : 'Añadir Aura / Emanación'}
                          className="flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg hover:bg-[#2c1a0e] border border-[#8b6914]/30 font-bold text-[10.5px] text-[#fde047]"
                        >
                          <i className="ph-bold ph-circle-dashed text-xs"></i>
                          <span>{targetPos.aura?.radiusFt ? `${targetPos.aura.radiusFt}ft` : 'Aura'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { toggleTokenHidden(targetC.id); setContextMenu(null); }}
                          title={targetPos.hidden ? 'Revelar peana a jugadores' : 'Ocultar peana a jugadores'}
                          className="flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg hover:bg-[#2c1a0e] border border-[#8b6914]/30 font-bold text-[10.5px]"
                        >
                          <i className={`ph-bold ${targetPos.hidden ? 'ph-eye text-[#4ade80]' : 'ph-eye-slash text-[#c9a96e]'} text-xs`}></i>
                          <span>{targetPos.hidden ? 'Revelar' : 'Ocultar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { removeFromBoard(targetC.id); setContextMenu(null); }}
                          title="Quitar peana del mapa"
                          className="flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg hover:bg-[#7a1c1c]/80 border border-[#7a1c1c]/45 text-[#fca5a5] hover:text-white font-bold text-[10.5px]"
                        >
                          <i className="ph-bold ph-trash text-xs"></i>
                          <span>Quitar</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="px-1.5 py-1 border-b border-[#8b6914]/35 flex items-center justify-between text-[10.5px]">
                      <span className="font-cinzel font-bold text-[#f2d08b]">
                        {contextMenu.coord ? `Casilla ${contextMenu.coord}` : 'Acciones del Mapa'}
                      </span>
                      <span className="text-[9.5px] text-[#a08060]">DM</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const ping = { id: `ping_${Date.now()}`, x: contextMenu.normX, y: contextMenu.normY, color: '#facc15', name: 'DM', ts: Date.now() };
                        lastRemotePingIdRef.current = ping.id;
                        showPingLocal(ping);
                        if (isThisMapLive && onSendBoardPing) onSendBoardPing(ping);
                        setContextMenu(null);
                      }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                    >
                      <i className="ph-bold ph-broadcast text-sm text-[#facc15]"></i>
                      <span>Enviar Ping aquí</span>
                    </button>
                    {unplacedCreatures.length > 0 && (
                      <div className="px-1 py-0.5">
                        <select
                          value=""
                          onChange={e => {
                            if (e.target.value) {
                              placeCreature(e.target.value, { x: contextMenu.normX, y: contextMenu.normY });
                              setContextMenu(null);
                            }
                          }}
                          className="w-full bg-[#2c1a0e] border border-[#d4a84b]/45 rounded-lg px-2 py-1.5 text-[11px] font-bold text-[#f2d08b] focus:outline-none focus:border-[#d4a84b]"
                        >
                          <option value="">+ Colocar peana aquí…</option>
                          {unplacedCreatures.map(c => (
                            <option key={c.id} value={c.id} className="bg-[#1c120a] text-[#f2e0b6]">
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {contextMenu.cellK && (
                      <>
                        <div className="my-0.5 border-t border-[#8b6914]/30" />
                        <button
                          type="button"
                          onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'fog', true); setContextMenu(null); }}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-cloud-fog text-sm text-[#c084fc]"></i>
                            <span>{cellData.fog ? 'Revelar Niebla' : 'Cubrir con Niebla'}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'difficult', true); setContextMenu(null); }}
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left"
                        >
                          <span className="flex items-center gap-2">
                            <i className="ph-bold ph-mountains text-sm text-[#f59e0b]"></i>
                            <span>{cellData.difficult ? 'Quitar terreno difícil' : 'Terreno difícil (×2)'}</span>
                          </span>
                        </button>
                        <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'cover', 'half'); setContextMenu(null); }}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold ${
                              cellData.cover === 'half' ? 'bg-[#0284c7] border-[#38bdf8] text-white' : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#bae6fd] hover:bg-[#3d2512]'
                            }`}
                          >
                            Cob. ½ (+2)
                          </button>
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'cover', 'three-quarters'); setContextMenu(null); }}
                            className={`px-2 py-1 rounded-md border text-[10px] font-bold ${
                              cellData.cover === 'three-quarters' ? 'bg-[#2563eb] border-[#60a5fa] text-white' : 'bg-[#2c1a0e] border-[#8b6914]/40 text-[#dbeafe] hover:bg-[#3d2512]'
                            }`}
                          >
                            Cob. ¾ (+5)
                          </button>
                        </div>
                        {(cellData.fog || cellData.difficult || cellData.cover || cellData.elevation) && (
                          <button
                            type="button"
                            onClick={() => { toggleQuickCellProp(contextMenu.cellK, 'clear'); setContextMenu(null); }}
                            className="w-full flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[#7a1c1c]/80 text-[#fca5a5] hover:text-white font-bold text-[11px] text-left"
                          >
                            <i className="ph-bold ph-eraser text-xs"></i>
                            <span>Limpiar esta casilla</span>
                          </button>
                        )}
                      </>
                    )}
                    <div className="my-0.5 border-t border-[#8b6914]/30" />
                    <button
                      type="button"
                      onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); setContextMenu(null); }}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#2c1a0e] font-bold text-left text-[#c9a96e]"
                    >
                      <i className="ph-bold ph-arrows-in-simple text-sm"></i>
                      <span>Restablecer zoom (100%)</span>
                    </button>
                  </>
                )}
              </div>
            );
          })()}

          {/* Selected Token Floating Inspector Bar (DM only, positioned above BG3 Hotbar) */}
          {!playerPreview && selectedCreature && selectedPlacement && (() => {
            const curCell = cfg.grid.type !== 'none'
              ? (() => {
                  const occKeys = getOccupiedCellKeys(
                    selectedPlacement.x,
                    selectedPlacement.y,
                    selectedPlacement.size || 1,
                    cfg.grid,
                    refW,
                    refH
                  );
                  const merged = { difficult: false, cover: null, elevation: 0 };
                  for (const k of occKeys) {
                    const cell = cellLayers[k];
                    if (!cell) continue;
                    if (cell.difficult) merged.difficult = true;
                    if (cell.cover === 'three-quarters') merged.cover = 'three-quarters';
                    else if (cell.cover === 'half' && merged.cover !== 'three-quarters') merged.cover = 'half';
                    if (typeof cell.elevation === 'number' && Math.abs(cell.elevation) > Math.abs(merged.elevation)) {
                      merged.elevation = cell.elevation;
                    }
                  }
                  return (merged.difficult || merged.cover || merged.elevation) ? merged : null;
                })()
              : null;
            return (
            <div
              onPointerDown={e => e.stopPropagation()}
              className="absolute bottom-[5.25rem] left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 flex-wrap px-3 py-2 rounded-xl bg-[#1c120a]/95 border border-[#d4a84b]/60 shadow-2xl text-xs max-w-[94%]"
            >
              <span className="font-cinzel font-bold text-[#f2e0b6]">{selectedCreature.name}</span>
              <span className="text-[11px] font-mono text-[#c9a96e]">
                PG {selectedCreature.currentHp ?? 0}/{selectedCreature.maxHp ?? 0} · CA {selectedCreature.ac || '—'}
              </span>
              {curCell?.difficult && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-200 border border-amber-500/50">
                  Terreno difícil ×2
                </span>
              )}
              {curCell?.cover === 'half' && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-sky-900/60 text-sky-200 border border-sky-400/50">
                  ½ Cobertura (+2 CA/DES)
                </span>
              )}
              {curCell?.cover === 'three-quarters' && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-blue-900/70 text-blue-100 border border-blue-400/60">
                  ¾ Cobertura (+5 CA/DES)
                </span>
              )}
              {typeof curCell?.elevation === 'number' && curCell.elevation !== 0 && (
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-200 border border-emerald-400/50">
                  {curCell.elevation > 0 ? `Altura +${curCell.elevation}ft (Ventaja dist.)` : `Hondonada ${curCell.elevation}ft`}
                </span>
              )}

              {/* Size buttons 1×1..4×4 */}
              <div className="inline-flex items-center rounded-lg overflow-hidden border border-[#8b6914]/45 bg-[#2c1a0e]">
                {TOKEN_SIZES.map(sz => (
                  <button
                    key={sz.squares}
                    type="button"
                    onClick={() => setTokenSize(selectedCreature.id, sz.squares)}
                    title={sz.label}
                    className={`px-2 py-0.5 text-[10px] font-bold transition-colors ${
                      (selectedPlacement.size || 1) === sz.squares
                        ? 'bg-[#d4a84b] text-[#1a0e05]'
                        : 'text-[#c9a96e] hover:bg-[#3d2512]'
                    }`}
                  >
                    {sz.short}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => openCombatDrawer(selectedCreature.id, 'combate')}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[10.5px] font-bold transition-colors"
                title="Abrir panel de Combate y acciones"
              >
                <i className="ph-bold ph-sword text-xs"></i>
                Combate
              </button>

              {turnIndex >= 0 && (
                <div className="inline-flex items-center gap-1">
                  {[5, 10].map(val => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleGrantMoveFeet(selectedCreature.id, val)}
                      title={`Otorgar +${val} ft de movimiento extra a ${selectedCreature.name} en este turno`}
                      className="px-1.5 py-0.5 rounded-lg bg-[#14532d]/85 hover:bg-[#166534] border border-[#4ade80]/55 text-[#bbf7d0] text-[10px] font-mono font-bold transition-colors"
                    >
                      +{val} ft
                    </button>
                  ))}
                </div>
              )}

              {/* Token Aura / Emanation quick editor */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAuraEditorOpen(v => !v)}
                  title="Configurar Aura / Emanación (Paladín, Espíritus Guardianes, Antorcha…)"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition-colors ${
                    selectedPlacement.aura?.radiusFt
                      ? 'bg-[#3d2512] border-[#facc15]/70 text-[#fef08a]'
                      : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/50 text-[#c9a96e]'
                  }`}
                >
                  <i className="ph-bold ph-circle-dashed text-xs"></i>
                  <span>{selectedPlacement.aura?.radiusFt ? `Aura ${selectedPlacement.aura.radiusFt}ft` : 'Aura'}</span>
                </button>
                {auraEditorOpen && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 rounded-xl bg-[#1c120a] border border-[#d4a84b]/65 shadow-2xl p-2.5 z-50 space-y-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-cinzel font-bold text-[#f2d08b] text-[11px]">Aura / Emanación</span>
                      {selectedPlacement.aura?.radiusFt && (
                        <button
                          type="button"
                          onClick={() => { setTokenAura(selectedCreature.id, null); setAuraEditorOpen(false); }}
                          className="text-[10px] text-[#fca5a5] hover:underline font-bold"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {AURA_RADII.map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setTokenAura(selectedCreature.id, {
                            radiusFt: r,
                            color: selectedPlacement.aura?.color || '#facc15',
                            label: selectedPlacement.aura?.label || '',
                          })}
                          className={`px-2 py-0.5 rounded-md border font-mono font-bold text-[10px] ${
                            selectedPlacement.aura?.radiusFt === r
                              ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                              : 'bg-[#2c1a0e] border-[#8b6914]/45 text-[#f2e0b6] hover:bg-[#3d2512]'
                          }`}
                        >
                          {r} ft
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {AURA_COLORS.map(col => (
                        <button
                          key={col.id}
                          type="button"
                          title={col.label}
                          onClick={() => setTokenAura(selectedCreature.id, {
                            radiusFt: selectedPlacement.aura?.radiusFt || 10,
                            color: col.id,
                            label: selectedPlacement.aura?.label || '',
                          })}
                          className={`w-5 h-5 rounded-full border-2 transition-transform ${
                            (selectedPlacement.aura?.color || '#facc15') === col.id ? 'border-white scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: col.id }}
                        />
                      ))}
                    </div>
                    <input
                      type="text"
                      value={selectedPlacement.aura?.label || ''}
                      onChange={e => setTokenAura(selectedCreature.id, {
                        radiusFt: selectedPlacement.aura?.radiusFt || 10,
                        color: selectedPlacement.aura?.color || '#facc15',
                        label: e.target.value,
                      })}
                      placeholder="Etiqueta (ej. Aura +3, Antorcha)"
                      className="w-full bg-[#2c1a0e] border border-[#8b6914]/50 rounded-lg px-2 py-1 text-[10.5px] text-[#f2e0b6] placeholder:text-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                    />
                  </div>
                )}
              </div>

              {/* Assign NPC / Summon / Group control to a Player */}
              {selectedCreature.type !== 'player' && playerCreatures.length > 0 && combatActions?.onUpdate && (
                <div className="inline-flex items-center gap-1">
                  <select
                    value={selectedCreature.controlledBy || ''}
                    onChange={e => handleAssignControl(selectedCreature.id, e.target.value, false)}
                    title="Asignar el movimiento de esta peana a un Jugador"
                    className="bg-[#2c1a0e] border border-[#38bdf8]/50 rounded-lg px-2 py-0.5 text-[10.5px] font-bold text-[#e0f2fe] focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#2c1a0e] text-[#f2e0b6]">Control: DM</option>
                    {playerCreatures.map(p => (
                      <option key={p.id} value={p.id} className="bg-[#2c1a0e] text-[#e0f2fe]">
                        Control: {p.name}
                      </option>
                    ))}
                  </select>
                  {selectedCreature.groupId && selectedCreature.controlledBy && (
                    <button
                      type="button"
                      onClick={() => handleAssignControl(selectedCreature.id, selectedCreature.controlledBy, true)}
                      title="Asignar todo el grupo al mismo jugador"
                      className="px-1.5 py-0.5 rounded-lg bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] border border-[#38bdf8]/50 text-[10px] font-bold transition-colors"
                    >
                      + Grupo
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => toggleTokenHidden(selectedCreature.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold transition-colors ${
                  selectedPlacement.hidden
                    ? 'bg-[#4a1c6b] border-[#c084fc]/50 text-[#f3e8ff]'
                    : 'bg-[#2c1a0e] border-[#8b6914]/45 text-[#c9a96e] hover:bg-[#3d2512]'
                }`}
              >
                <i className={`ph-bold ${selectedPlacement.hidden ? 'ph-eye-slash' : 'ph-eye'} text-xs`}></i>
                {selectedPlacement.hidden ? 'Oculto' : 'Visible'}
              </button>

              <button
                type="button"
                onClick={() => removeFromBoard(selectedCreature.id)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#7a1c1c]/80 hover:bg-[#991b1b] text-white text-[10.5px] font-bold transition-colors"
                title="Quitar peana del mapa"
              >
                <i className="ph-bold ph-trash text-xs"></i>
                Quitar
              </button>
            </div>
            );
          })()}
        </div>

        {/* ── Right Sidebar: Collapsible AboveVTT Panel (slim icon rail when collapsed) ── */}
        {!sidebarOpen && (
          <aside className="w-11 flex-shrink-0 bg-[#140d07] border-l border-[#8b6914]/40 flex flex-col items-center py-2 gap-1.5 select-none">
            <button
              type="button"
              onClick={() => toggleSidebarOpen(true)}
              title="Expandir panel derecho (Log, En Mapa, Tokens, Escenas)"
              className="w-8 h-8 rounded-lg bg-[#22160c] hover:bg-[#332214] border border-[#d4a84b]/50 text-[#f5d07a] flex items-center justify-center transition-colors mb-1"
            >
              <i className="ph-bold ph-caret-double-left text-sm"></i>
            </button>
            {(playerPreview
              ? [{ id: 'log', label: 'Log / Chat', icon: 'ph-chat-circle-text', badge: previewFilteredRollLog.length || null }]
              : [
                  { id: 'log',    label: 'Log / Chat', icon: 'ph-chat-circle-text', badge: rollLog.length || null },
                  { id: 'onmap',  label: 'En Mapa',    icon: 'ph-swords',           badge: placedCreatures.length || null },
                  { id: 'tokens', label: 'Tokens',     icon: 'ph-user-circle',      badge: null },
                  { id: 'scenes', label: 'Escenas',    icon: 'ph-images',           badge: visibleMaps.length || null },
                ]
            ).map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setRightTab(t.id); toggleSidebarOpen(true); }}
                title={`Abrir ${t.label}`}
                className="relative w-8 h-9 rounded-lg bg-[#1c120a] hover:bg-[#2c1a0e] border border-[#8b6914]/35 hover:border-[#d4a84b]/65 text-[#c9a96e] hover:text-[#f5d07a] flex flex-col items-center justify-center transition-colors"
              >
                <i className={`ph-bold ${t.icon} text-sm`}></i>
                {t.badge != null && (
                  <span className="absolute -top-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#3d2512] border border-[#d4a84b]/60 text-[8px] font-mono font-bold text-[#f5d07a] flex items-center justify-center">
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </aside>
        )}
        {sidebarOpen && (
          <aside className="w-80 flex-shrink-0 bg-[#181009] border-l border-[#8b6914]/40 flex flex-col overflow-hidden">
            {/* Session preloader selector + Collapse button */}
            <div className="px-2.5 py-2 border-b border-[#8b6914]/30 bg-[#160f09] flex items-center gap-2 flex-shrink-0">
              {moduleSessions.length > 0 ? (
                <>
                  <i className="ph-bold ph-calendar-check text-[#d4a84b] text-xs flex-shrink-0" title="Filtrar escenas y recursos por sesión"></i>
                  <select
                    value={selectedSessionId}
                    onChange={e => handleSessionFilterChange(e.target.value)}
                    className="flex-1 min-w-0 bg-[#22160c] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] cursor-pointer"
                  >
                    <option value="all">Todo el módulo</option>
                    {moduleSessions.map(s => (
                      <option key={s.id} value={s.id}>
                        Sesión #{s.sessionNumber}: {s.title || `Sesión ${s.sessionNumber}`}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <span className="flex-1 text-[10.5px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b]">
                  Panel VTT
                </span>
              )}
              <button
                type="button"
                onClick={() => toggleSidebarOpen(false)}
                title="Contraer panel derecho para ampliar el mapa"
                className="w-7 h-7 rounded-lg bg-[#22160c] hover:bg-[#332214] border border-[#8b6914]/45 text-[#d4a84b] hover:text-[#fde68a] flex items-center justify-center flex-shrink-0 transition-colors"
              >
                <i className="ph-bold ph-caret-double-right text-xs"></i>
              </button>
            </div>

            {/* Top 4-tab icon switcher (hidden in Vista PJ: only Chat/Log is visible) */}
            {!playerPreview && (
            <div className="grid grid-cols-4 border-b border-[#8b6914]/35 bg-[#120b06] flex-shrink-0">
              {[
                { id: 'log',    label: 'Log',     icon: 'ph-chat-circle-text', badge: rollLog.length || null },
                { id: 'onmap',  label: 'En Mapa', icon: 'ph-swords',           badge: placedCreatures.length || null },
                { id: 'tokens', label: 'Tokens',  icon: 'ph-user-circle',      badge: null },
                { id: 'scenes', label: 'Escenas', icon: 'ph-images',           badge: visibleMaps.length || null },
              ].map(t => {
                const isActive = rightTab === t.id || (t.id === 'tokens' && rightTab === 'groups');
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id)}
                    className={`py-2 px-1 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold border-b-2 transition-colors relative ${
                      isActive
                        ? 'border-[#b91c1c] bg-[#22160c] text-[#f2e0b6]'
                        : 'border-transparent text-[#a08060] hover:text-[#f2e0b6] hover:bg-[#1c120a]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <i className={`ph-bold ${t.icon} text-sm`}></i>
                      {t.badge != null && (
                        <span className={`text-[9px] px-1 rounded-full leading-tight ${
                          t.id === 'onmap' && isActive
                            ? 'bg-[#b91c1c]/80 text-[#f2e0b6]'
                            : 'bg-[#8b6914]/25 text-[#d4a84b]'
                        }`}>
                          {t.badge}
                        </span>
                      )}
                    </div>
                    <span className="leading-none truncate max-w-full">{t.label}</span>
                  </button>
                );
              })}
            </div>
            )}

            {/* Tab 1: Game Log & Chat (sole right-panel tab in Vista PJ, simulating the selected PJ) */}
            {(rightTab === 'log' || playerPreview) && (() => {
              const chatRecipients = playerPreview
                ? playerCreatures.filter(p => p.id !== previewSimPlayer?.id).map(p => ({ id: p.id, name: p.name }))
                : playerCreatures.map(p => ({ id: p.id, name: p.name }));
              return (
                <VttGameLogTab
                  entries={previewFilteredRollLog}
                  senderName={playerPreview ? (previewSimPlayer?.name || 'Jugador') : 'DM'}
                  isPlayer={playerPreview}
                  currentCreature={playerPreview ? previewSimPlayer : null}
                  recipients={chatRecipients}
                  creatures={creatures}
                  onSendEntry={onSendLogEntry}
                  onExecuteCheckEffect={playerPreview ? null : handleExecuteCheckEffect}
                  onResolvePlayerAction={playerPreview ? null : handleResolvePlayerAction}
                  autoAppliedResultIds={autoAppliedResultIds}
                  onClear={playerPreview ? null : onClearRolls}
                />
              );
            })()}

            {/* Tab 2: On-Map Combat Roster (only placed tokens, filterable by faction) */}
            {!playerPreview && rightTab === 'onmap' && (
              <VttOnMapTab
                placedCreatures={placedCreatures}
                placements={placements}
                round={round}
                turnIndex={turnIndex}
                activeCreatureId={activeCreatureId}
                selectedCreatureId={selectedCreatureId}
                combatDrawerId={combatDrawerId}
                factions={factions}
                onOpenCombatDrawer={(id) => openCombatDrawer(id)}
                onCenterToken={(id) => handleCenterOnToken(id)}
                onToggleHide={(id) => toggleTokenHidden(id)}
                onRevealAllHidden={() => {
                  updatePlacements(cur => {
                    const next = { ...cur };
                    let count = 0;
                    Object.keys(next).forEach(k => {
                      if (next[k]?.hidden) {
                        next[k] = { ...next[k], hidden: false };
                        count += 1;
                      }
                    });
                    if (count > 0) {
                      setPortalToast(`👁️ ${count} peana${count !== 1 ? 's' : ''} oculta${count !== 1 ? 's' : ''} revelada${count !== 1 ? 's' : ''}`);
                      window.setTimeout(() => setPortalToast(''), 2400);
                    }
                    return next;
                  }, { syncNow: true });
                }}
                onApplyHpChange={combatActions?.onApplyHpChange || null}
                onOpenAoeModal={onOpenAoeModal ? () => onOpenAoeModal(placedCreatures) : null}
                onRemovePlacement={(id) => removeFromBoard(id)}
                onStartCombatFromMap={combatActions?.onStartCombatFromMap ? handleRollNonPlayerInitiatives : null}
                onRequestPlayerInitiatives={handleRequestPlayerInitiatives}
                onRollDmInitiatives={handleRollDmInitiatives}
                onRollSingleInitiative={handleRollSingleInitiative}
                onUpdateSingleInitiative={handleUpdateSingleInitiative}
                onSortInitiatives={handleSortInitiatives}
                onReorderCombat={combatActions?.onReorderCombat || null}
                onNextTurn={onNextTurn}
                onPrevTurn={onPrevTurn}
                onSwitchToTokens={() => setRightTab('tokens')}
              />
            )}

            {/* Tab 3: Tokens organized by folders */}
            {!playerPreview && rightTab === 'tokens' && (
              <VttTokensTab
                creatures={creatures}
                placements={placements}
                activeCreatureId={activeCreatureId}
                selectedCreatureId={selectedCreatureId}
                activeTool={tool}
                activeSessionResourceIds={activeSessionResourceIds}
                activeSceneBlock={activeSceneBlock}
                activeBlockCreatureIds={activeBlockCreatureIds}
                moduleResources={activeModuleSnap?.resources || []}
                onPlaceCreature={(id) => {
                  if (placementsRef.current?.[id]) { openCombatDrawer(id); return; }
                  setPlacingCreatureId(prev => (prev === id ? null : id));
                }}
                onPlaceMany={(ids) => placeCreatureGroup(ids)}
                onSelectPlaced={(id) => openCombatDrawer(id)}
                onToggleHide={(id) => toggleTokenHidden(id)}
                onRemovePlacement={(id) => removeFromBoard(id)}
                onRemoveCreature={combatActions?.onRemoveCreature}
                onSpawnModuleNpc={onAddCreature ? handleSpawnModuleNpc : null}
                onDeployModuleEncounter={onAddCreature ? handleDeployModuleEncounter : null}
                onOpenDescription={(desc) => setVttPreviewResourceId(desc.id)}
                onSelectAreaTool={(nextTool) => setTool(nextTool)}
                onStartCombatFromMap={combatActions?.onStartCombatFromMap ? handleRollNonPlayerInitiatives : null}
                onSwitchToLegacyView={() => setRightTab('groups')}
                factions={factions}
                onAddFaction={addFaction}
                onUpdateFaction={updateFaction}
                onRemoveFaction={removeFaction}
                onSetCreatureFaction={(cid, factionId) => combatActions?.onUpdate?.(cid, { factionId: factionId || null })}
                onToggleBlockCreature={activeSceneBlock ? handleToggleBlockCreature : null}
              />
            )}

            {/* Tab 3: Scenes (DM vs Players visibility) */}
            {!playerPreview && rightTab === 'scenes' && (
              <VttScenesTab
                allMaps={visibleMaps}
                allModuleMaps={allMaps}
                groupedMaps={groupedMaps}
                selectedMapId={activeMap?.id || null}
                liveMapId={tacticalBoard?.active ? tacticalBoard?.mapId : null}
                sessionActive={sessionActive}
                publishing={publishing}
                selectedModuleSession={selectedModuleSession}
                sessionBlocks={sessionBlocks}
                activeSceneBlockId={activeSceneBlock?.id || null}
                moduleResources={activeModuleSnap?.resources || []}
                creatures={creatures}
                placements={placements}
                onSelectDmMap={(id) => setSelectedMapId(id)}
                onTogglePlayersMap={handleTogglePlayersMap}
                onToggleMapRecurring={handleToggleMapRecurring}
                onActivateSceneBlock={handleActivateSceneBlock}
                onLaunchFullSceneBlock={handleLaunchFullSceneBlock}
                onProjectSceneBlock={handleProjectSceneBlock}
                onOpenResourcePreview={(res) => setVttPreviewResourceId(res.id)}
                onGiveBlockItem={onGiveItemToPlayer ? (res, merchantId = '', pinId = '', containerItemId = '') => {
                  setVttGiveItemResource(res);
                  setVttGiveMerchantId(merchantId || '');
                  setVttGivePinId(pinId || '');
                  setVttGiveContainerItemId(containerItemId || '');
                } : null}
                onSendReadAloud={onSendLogEntry ? handleSendBlockReadAloud : null}
                onUpdateBlockNotes={handleUpdateBlockNotes}
                onUpdateBlockTacticalPlan={handleUpdateBlockTacticalPlan}
                onSetAmbushEnemiesHidden={handleSetAmbushEnemiesHidden}
                onSendLogEntry={onSendLogEntry}
                onPlaceCreature={(id) => {
                  if (placementsRef.current?.[id]) { openCombatDrawer(id); return; }
                  setPlacingCreatureId(prev => (prev === id ? null : id));
                }}
                mapPins={mapPins}
                onPlaceResourcePin={handlePlaceResourcePin}
                onRemoveResourcePin={handleRemoveResourcePin}
                onPlaceContainerPin={handlePlaceContainerPin}
                onRemoveContainerPin={handleRemoveContainerPin}
                mapProps={mapProps}
                checkZones={checkZones}
                drawingCheckZone={drawingCheckZone}
                onStartDrawCheckZone={handleStartDrawCheckZone}
                onStartDrawHazardZone={handleStartDrawHazardZone}
                onFocusCheckZone={(z) => setActiveCheckZone(z)}
                onRemoveCheckZone={handleRemoveCheckZone}
                hubMapId={hubMapId}
                onToggleHubMap={toggleHubMap}
                players={playerCreatures}
                playerLocations={playerLocations}
              />
            )}

            {/* Legacy encounter groups & linking view */}
            {!playerPreview && rightTab === 'groups' && (
              <>
            <div className="p-3 border-b border-[#8b6914]/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-cinzel font-bold text-xs text-[#f2e0b6] flex items-center gap-2">
                    <span>Peanas del Encuentro</span>
                    <button
                      type="button"
                      onClick={() => setRightTab('tokens')}
                      className="text-[9.5px] font-sans font-bold text-[#d4a84b] hover:underline"
                    >
                      Volver a carpetas
                    </button>
                  </div>
                  <div className="text-[10px] text-[#a08060]">
                    {placedCreatures.length} en el mapa · {unplacedCreatures.length} sin colocar
                    {combatActions?.onLinkGroup && creatures.length >= 2 && (
                      <span className="block text-[9px] opacity-80">Ctrl / Shift + clic para vincular</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {combatActions?.onStartCombatFromMap && creatures.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRollNonPlayerInitiatives}
                      title="Iniciar Combate con las peanas del mapa y tirar iniciativa (1d20 + DES) a todos excepto PJs"
                      className="px-2 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap shadow-sm"
                    >
                      <i className="ph-bold ph-swords text-xs text-[#f2c96d]"></i>
                      Iniciar
                    </button>
                  )}
                  {combatActions?.onLinkGroup && creatures.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkMode(v => !v);
                        setLinkSelectedIds([]);
                        setLinkGroupName('');
                      }}
                      title="Vincular varias criaturas en un grupo de iniciativa"
                      className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                        linkMode
                          ? 'bg-[#1a3a6b] border-[#38bdf8]/60 text-[#e0f2fe]'
                          : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2d08b]'
                      }`}
                    >
                      <i className="ph-bold ph-link text-xs"></i>
                    </button>
                  )}
                  {activeMap && unplacedCreatures.length > 0 && (
                    <button
                      type="button"
                      onClick={placeAllEncounter}
                      className="px-2 py-1 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[10px] font-bold transition-colors whitespace-nowrap"
                      title="Colocar todas las criaturas del encuentro en el mapa"
                    >
                      + Todos
                    </button>
                  )}
                </div>
              </div>

              {initRollToast && (
                <div className="text-[10px] font-bold text-[#86efac] bg-[#1a5c2a]/25 border border-[#4ade80]/35 rounded-lg px-2 py-1 text-center">
                  {initRollToast}
                </div>
              )}

              {(linkMode || linkSelectedIds.length > 0) && (
                <div className="rounded-lg bg-[#22160c] border border-[#38bdf8]/40 p-2 space-y-1.5">
                  <div className="text-[10px] font-bold text-[#e0f2fe]">
                    {linkSelectedIds.length >= 2
                      ? `${linkSelectedIds.length} criaturas seleccionadas para vincular`
                      : `Ctrl / Shift + clic o marca 2+ criaturas (${linkSelectedIds.length} sel.)`}
                  </div>
                  <input
                    type="text"
                    value={linkGroupName}
                    onChange={e => setLinkGroupName(e.target.value)}
                    placeholder="Nombre del grupo (opcional)..."
                    className="w-full bg-[#120c07] border border-[#8b6914]/45 rounded px-2 py-1 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#38bdf8]"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => { setLinkMode(false); setLinkSelectedIds([]); setLinkGroupName(''); }}
                      className="px-2 py-0.5 rounded text-[10px] font-bold text-[#a08060] hover:text-[#f2e0b6]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={linkSelectedIds.length < 2}
                      onClick={handleCommitLinkGroup}
                      className="px-2.5 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#1e4b8a] text-[#e0f2fe] text-[10px] font-bold disabled:opacity-35 transition-colors"
                    >
                      Vincular ({linkSelectedIds.length})
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-3">
              {/* Placed tokens */}
              {placedCreatures.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[9.5px] uppercase font-bold text-[#d4a84b] tracking-wider px-0.5">
                    <span>En el mapa ({placedCreatures.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('¿Quitar todas las peanas del mapa?')) {
                          updatePlacements({});
                        }
                      }}
                      className="text-[9.5px] text-[#ef4444] hover:underline font-bold"
                    >
                      Vaciar mapa
                    </button>
                  </div>
                  {(() => {
                    const renderPlacedRow = (c, inGroup = false) => {
                      const entry = placements[c.id];
                      const style = TYPE_RING[c.type] || TYPE_RING.neutral;
                      const isActive = c.id === activeCreatureId;
                      const isSelected = c.id === selectedCreatureId;
                      const isDead = (c.currentHp ?? 1) <= 0;
                      const controller = c.controlledBy ? creatureMap.get(c.controlledBy) : null;
                      const isLinkChecked = linkSelectedIds.includes(c.id);
                      return (
                        <div
                          key={c.id}
                          onClick={e => handleSidebarCreatureClick(e, c.id, true)}
                          title="Clic: Combate · Ctrl/Shift + clic: seleccionar para vincular en grupo"
                          className={`rounded-lg ${inGroup ? 'p-1.5' : 'p-2'} border transition-colors cursor-pointer ${
                            isLinkChecked
                              ? 'bg-[#1a3a6b]/40 border-[#38bdf8]/80'
                              : isSelected
                                ? 'bg-[#3d2512] border-[#facc15]/70'
                                : isActive
                                  ? 'bg-[#2c1d0f] border-[#d4a84b]/70'
                                  : inGroup
                                    ? 'bg-[#1a1109]/85 border-[#8b6914]/25 hover:border-[#8b6914]/55'
                                    : 'bg-[#22160c] border-[#8b6914]/30 hover:border-[#8b6914]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {(linkMode || linkSelectedIds.length > 0) && (
                              <input
                                type="checkbox"
                                checked={isLinkChecked}
                                onChange={() => toggleLinkSelect(c.id)}
                                onClick={e => e.stopPropagation()}
                                className="accent-[#38bdf8] flex-shrink-0"
                              />
                            )}
                            <div
                              className={`${inGroup ? 'w-6 h-6' : 'w-7 h-7'} rounded-full overflow-hidden flex items-center justify-center flex-shrink-0`}
                              style={{
                                border: `2px solid ${style.border}`,
                                backgroundColor: style.bg,
                                filter: isDead ? 'grayscale(0.95)' : undefined,
                              }}
                            >
                              {c.token ? (
                                <img src={c.token} alt={c.name} className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-[9.5px] font-cinzel font-black" style={{ color: style.text }}>
                                  {getInitials(c.name)}
                                </span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1">
                                <span className={`text-xs font-bold truncate ${isDead ? 'line-through opacity-60' : 'text-[#f2e0b6]'}`}>
                                  {c.name}
                                </span>
                                {isActive && !inGroup && (
                                  <span className="text-[8.5px] font-black px-1 rounded bg-[#facc15] text-[#1a0e05]">
                                    TURNO
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#a08060] font-mono flex items-center gap-1 flex-wrap">
                                <span>PG {c.currentHp ?? 0}/{c.maxHp ?? 0} · {TOKEN_SIZES.find(s => s.squares === (entry?.size || 1))?.short}</span>
                                {controller && (
                                  <span className="text-[9px] font-sans font-bold px-1 rounded bg-[#1a3a6b]/70 text-[#e0f2fe]">
                                    → {controller.name}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); toggleTokenHidden(c.id); }}
                              title={entry?.hidden ? 'Revelar en el mapa' : 'Ocultar en el mapa (emboscada)'}
                              className={`p-1 rounded transition-colors ${
                                entry?.hidden ? 'text-[#c084fc] bg-[#4a1c6b]/40' : 'text-[#a08060] hover:text-[#f2e0b6]'
                              }`}
                            >
                              <i className={`ph-bold ${entry?.hidden ? 'ph-eye-slash' : 'ph-eye'} text-xs`}></i>
                            </button>
                            {inGroup && combatActions?.onUnlinkFromGroup && (
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); combatActions.onUnlinkFromGroup(c.id); }}
                                title="Separar esta criatura del grupo"
                                className="p-1 rounded text-[#a08060] hover:text-[#f2d08b]"
                              >
                                <i className="ph-bold ph-link-break text-xs"></i>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={e => { e.stopPropagation(); removeFromBoard(c.id); }}
                              title="Quitar del mapa"
                              className="p-1 rounded text-[#a08060] hover:text-[#ef4444]"
                            >
                              <i className="ph-bold ph-x text-xs"></i>
                            </button>
                          </div>
                        </div>
                      );
                    };

                    return groupCreaturesForSidebar(placedCreatures).map(item => {
                      if (item.kind === 'single') return renderPlacedRow(item.creature, false);
                      const isGroupTurn = Boolean(activeCreature?.groupId && activeCreature.groupId === item.groupId);
                      const isCollapsed = Boolean(collapsedGroups[item.groupId]);
                      const leadStyle = TYPE_RING[item.leadType] || TYPE_RING.neutral;
                      return (
                        <div
                          key={`grp_${item.groupId}`}
                          className={`rounded-xl border overflow-hidden transition-colors ${
                            isGroupTurn
                              ? 'bg-[#2c1d0f] border-[#facc15]/70 shadow-md'
                              : 'bg-[#22160c]/90 border-[#8b6914]/45'
                          }`}
                        >
                          {/* Group header */}
                          <div
                            onClick={() => setCollapsedGroups(prev => ({ ...prev, [item.groupId]: !prev[item.groupId] }))}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-[#3d2512]/50 transition-colors"
                            style={{ borderLeft: `3px solid ${leadStyle.border}` }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <i className={`ph-bold ph-caret-down text-[10px] text-[#d4a84b] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}></i>
                              <i className="ph-bold ph-users-three text-xs text-[#d4a84b] flex-shrink-0"></i>
                              <span className="text-xs font-cinzel font-bold text-[#f2e0b6] truncate">
                                {item.groupName}
                              </span>
                              <span className="text-[9.5px] font-mono font-bold px-1 rounded bg-[#8b6914]/25 text-[#f2d08b]">
                                ×{item.members.length}
                              </span>
                              {isGroupTurn && (
                                <span className="text-[8.5px] font-black px-1 rounded bg-[#facc15] text-[#1a0e05]">
                                  TURNO
                                </span>
                              )}
                            </div>
                            {combatActions?.onUnlinkGroup && (
                              <button
                                type="button"
                                onClick={e => { e.stopPropagation(); combatActions.onUnlinkGroup(item.groupId); }}
                                title="Desvincular todo el grupo"
                                className="p-0.5 rounded text-[#a08060] hover:text-[#ef4444] transition-colors flex-shrink-0"
                              >
                                <i className="ph-bold ph-link-break text-xs"></i>
                              </button>
                            )}
                          </div>

                          {/* Indented subgroup members */}
                          {!isCollapsed && (
                            <div className="pl-3 pr-1.5 pb-1.5 pt-0.5 space-y-1 border-t border-[#8b6914]/20">
                              <div className="pl-2 border-l-2 border-[#8b6914]/35 space-y-1">
                                {item.members.map(m => renderPlacedRow(m, true))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* Unplaced creatures */}
              <div className="space-y-1.5">
                <div className="text-[9.5px] uppercase font-bold text-[#a08060] tracking-wider px-0.5">
                  Sin colocar ({unplacedCreatures.length})
                </div>
                {unplacedCreatures.length === 0 ? (
                  <p className="text-[11px] text-[#8a6d50] italic px-1">
                    Todas las criaturas del encuentro están en el mapa.
                  </p>
                ) : (
                  (() => {
                    const renderUnplacedRow = (c, inGroup = false) => {
                      const style = TYPE_RING[c.type] || TYPE_RING.neutral;
                      const isLinkChecked = linkSelectedIds.includes(c.id);
                      return (
                        <div
                          key={c.id}
                          onClick={e => handleSidebarCreatureClick(e, c.id, false)}
                          title="Ctrl/Shift + clic para seleccionar y vincular en grupo"
                          className={`flex items-center gap-2 rounded-lg p-1.5 border cursor-pointer transition-colors ${
                            isLinkChecked
                              ? 'bg-[#1a3a6b]/40 border-[#38bdf8]/80'
                              : inGroup
                                ? 'bg-[#160e08] border-[#8b6914]/20 hover:border-[#8b6914]/45'
                                : 'bg-[#1e140b] border-[#8b6914]/25 hover:border-[#8b6914]/50'
                          }`}
                        >
                          {(linkMode || linkSelectedIds.length > 0) && (
                            <input
                              type="checkbox"
                              checked={isLinkChecked}
                              onChange={() => toggleLinkSelect(c.id)}
                              onClick={e => e.stopPropagation()}
                              className="accent-[#38bdf8] flex-shrink-0"
                            />
                          )}
                          <div
                            className="w-6 h-6 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0"
                            style={{ border: `1.5px solid ${style.border}`, backgroundColor: style.bg }}
                          >
                            {c.token ? (
                              <img src={c.token} alt={c.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[9px] font-cinzel font-black" style={{ color: style.text }}>
                                {getInitials(c.name)}
                              </span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-[#f2e0b6] truncate">{c.name}</div>
                            <div className="text-[9.5px] text-[#8a6d50]">{style.label} · PG {c.currentHp ?? 0}/{c.maxHp ?? 0}</div>
                          </div>
                          <button
                            type="button"
                            disabled={!activeMap}
                            onClick={e => { e.stopPropagation(); placeCreature(c.id); }}
                            className="px-2 py-1 rounded bg-[#2c1a0e] hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] border border-[#8b6914]/45 text-[10px] font-bold transition-colors disabled:opacity-30"
                          >
                            + Poner
                          </button>
                        </div>
                      );
                    };

                    return groupCreaturesForSidebar(unplacedCreatures).map(item => {
                      if (item.kind === 'single') return renderUnplacedRow(item.creature, false);
                      const isCollapsed = Boolean(collapsedGroups[`u_${item.groupId}`]);
                      const leadStyle = TYPE_RING[item.leadType] || TYPE_RING.neutral;
                      return (
                        <div
                          key={`ugrp_${item.groupId}`}
                          className="rounded-xl border border-[#8b6914]/40 bg-[#1e140b]/90 overflow-hidden"
                        >
                          <div
                            onClick={() => setCollapsedGroups(prev => ({ ...prev, [`u_${item.groupId}`]: !prev[`u_${item.groupId}`] }))}
                            className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer hover:bg-[#3d2512]/40 transition-colors"
                            style={{ borderLeft: `3px solid ${leadStyle.border}` }}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <i className={`ph-bold ph-caret-down text-[10px] text-[#d4a84b] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}></i>
                              <i className="ph-bold ph-users-three text-xs text-[#d4a84b] flex-shrink-0"></i>
                              <span className="text-xs font-cinzel font-bold text-[#f2e0b6] truncate">{item.groupName}</span>
                              <span className="text-[9.5px] font-mono font-bold px-1 rounded bg-[#8b6914]/25 text-[#f2d08b]">×{item.members.length}</span>
                            </div>
                            <button
                              type="button"
                              disabled={!activeMap}
                              onClick={e => {
                                e.stopPropagation();
                                placeCreatureGroup(item.members.map(m => m.id));
                              }}
                              title="Colocar todo el grupo en el mapa"
                              className="px-1.5 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-[9.5px] font-bold transition-colors disabled:opacity-30 flex-shrink-0"
                            >
                              + Grupo
                            </button>
                          </div>
                          {!isCollapsed && (
                            <div className="pl-3 pr-1.5 pb-1.5 pt-0.5 border-t border-[#8b6914]/20">
                              <div className="pl-2 border-l-2 border-[#8b6914]/35 space-y-1">
                                {item.members.map(m => renderUnplacedRow(m, true))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()
                )}
              </div>
            </div>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Quick Description / Resource viewer & live share modal inside VTT */}
      {vttPreviewResource && activeModuleSnap && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4 select-text"
          onClick={() => setVttPreviewResourceId(null)}
        >
          <div
            className="bg-[#faf4e8] text-[#2c1a0e] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto custom-scrollbar p-5 shadow-2xl flex flex-col gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
              <div>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded border bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35 inline-flex items-center gap-1">
                  <i className="ph-bold ph-scroll"></i>
                  Descripción
                </span>
                <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e] mt-1">
                  {vttPreviewResource.title || 'Sin título'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVttPreviewResourceId(null)}
                className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
              >
                <i className="ph-bold ph-x text-lg"></i>
              </button>
            </div>

            <ResourceShareBar
              module={activeModuleSnap}
              resource={vttPreviewResource}
              sessionActive={sessionActive}
              sessionId={sessionId}
              sessionPlayerUrls={sessionPlayerUrls}
              sessionSharedResources={sessionSharedResources}
              onUpdateResource={handleUpdateVttModuleResource}
            />

            {(vttPreviewLocalSrc || vttPreviewResource.imageUrl) && (
              <img
                src={vttPreviewLocalSrc || vttPreviewResource.imageUrl}
                alt={vttPreviewResource.title || 'Recurso'}
                className="w-full max-h-80 object-contain rounded-lg border border-[#8b6914]/30 bg-[#1a120b]/10"
              />
            )}

            {vttPreviewResource.content && (
              <div className="p-3.5 rounded-lg bg-[#f5ead4] border-l-4 border-[#8b6914] text-sm text-[#2c1a0e] italic whitespace-pre-wrap leading-relaxed">
                {vttPreviewResource.content}
              </div>
            )}

            {vttPreviewResource.dmNotes && (
              <div className="p-3 rounded-lg bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 text-xs text-[#2c1a0e] whitespace-pre-wrap">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1">
                  <i className="ph-bold ph-lock-simple mr-1"></i> Notas secretas del DM
                </div>
                {vttPreviewResource.dmNotes}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Scene Hierarchy Breadcrumb is now rendered inline in the VTT Top Command Bar (zero overlap!) */}

      {/* Floating mode / spawn-picker / portal transition banners */}
      {pickingSpawnForPin && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-[65] flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0c4a6e]/95 border-2 border-[#38bdf8] text-[#e0f2fe] shadow-2xl text-xs font-bold">
          <i className="ph-bold ph-crosshair text-base text-[#38bdf8] animate-pulse"></i>
          <span>Haz clic en el mapa para fijar el punto de entrada de los PJs</span>
          <button
            type="button"
            onClick={() => {
              const src = pickingSpawnForPin.sourceMapId;
              const draft = pickingSpawnForPin.pinDraft;
              setPickingSpawnForPin(null);
              setSelectedMapId(src);
              setEditingPin(draft);
            }}
            className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px]"
          >
            Cancelar
          </button>
        </div>
      )}

      {portalToast && (
        <div className="fixed bottom-[5.25rem] left-1/2 -translate-x-1/2 z-[65] flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c4a6e]/95 border border-[#38bdf8]/75 text-[#e0f2fe] shadow-2xl text-xs font-bold">
          <i className="ph-bold ph-door-open text-base text-[#38bdf8]"></i>
          <span>{portalToast}</span>
        </div>
      )}

      {/* Map Studio (Grid & Crop Editor) opened directly from VTT Design Mode */}
      {gridEditorOpen && activeMap && imageSrc && (
        <div className="fixed inset-0 z-[80]">
          <Suspense fallback={null}>
            <MapEditorModal
              imageSrc={imageSrc}
              initialConfig={activeMap.mapConfig}
              title={activeMap.title || 'Mapa'}
              onSave={handleSaveGridFromVtt}
              onClose={() => setGridEditorOpen(false)}
            />
          </Suspense>
        </div>
      )}

      {/* Portal PJ Selection Prompt (Play Mode) */}
      {portalPrompt && (() => {
        const livePromptPin = mapPins.find(p => p.id === portalPrompt.pin?.id) || portalPrompt.pin;
        const targetMap = allMaps.find(m => m.id === livePromptPin?.targetMapId);
        if (!targetMap) return null;
        return (
          <VttPortalPromptModal
            pin={livePromptPin}
            targetMap={targetMap}
            players={playerCreatures}
            playerLocations={playerLocations}
            activeMapId={activeMap?.id || null}
            sessionActive={sessionActive}
            onUpdatePin={(pinId, patch) => {
              updateMapPins(list => list.map(p => (p.id === pinId ? { ...p, ...patch } : p)));
            }}
            onEditPin={(pin) => {
              setPortalPrompt(null);
              setEditingPin(pin);
            }}
            onClose={() => setPortalPrompt(null)}
            onConfirm={({ selectedPlayerIds, projectToPlayers }) => {
              const { isReturnJump } = portalPrompt;
              setPortalPrompt(null);
              handleActivatePortal(livePromptPin, { isReturnJump, selectedPlayerIds, projectToPlayers });
            }}
          />
        );
      })()}

      {/* Read-only pin inspection modal for Vista PJ */}
      {previewInspectedPin && (
        <div
          className="fixed inset-0 z-[72] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setPreviewInspectedPin(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl bg-[#1c120a] border-2 text-[#f2e0b6] shadow-2xl overflow-hidden ${
              previewInspectedPin.kind === 'portal' ? 'border-[#38bdf8]/75' : 'border-[#d4a84b]/70'
            }`}
          >
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
              previewInspectedPin.kind === 'portal' ? 'bg-[#10263a] border-[#38bdf8]/40' : 'bg-[#2a1c10] border-[#8b6914]/40'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <PinRpgIcon
                  icon={previewInspectedPin.icon || (PIN_KIND_MAP[previewInspectedPin.kind]?.icon || 'ph-map-pin')}
                  size={17}
                  style={{ color: PIN_KIND_MAP[previewInspectedPin.kind]?.color || '#f2d08b' }}
                />
                <h3 className="font-cinzel font-bold text-sm truncate">
                  {previewInspectedPin.label || PIN_KIND_MAP[previewInspectedPin.kind]?.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInspectedPin(null)}
                className="p-1 text-[#c9a96e] hover:text-white rounded"
              >
                <i className="ph-bold ph-x text-sm"></i>
              </button>
            </div>
            <div className="p-4 text-xs space-y-3">
              {previewInspectedPin.kind === 'portal' ? (
                <>
                  <div className="text-[#bae6fd]">
                    Destino: <strong className="text-[#e0f2fe]">{previewInspectedPin.targetMapTitle || 'Otra escena'}</strong>
                  </div>
                  {previewInspectedPin.allowPlayerUse ? (
                    <button
                      type="button"
                      onClick={() => {
                        const livePortal = mapPins.find(p => p.id === previewInspectedPin.id) || previewInspectedPin;
                        setPreviewInspectedPin(null);
                        handleActivatePortal(livePortal, { isReturnJump: false });
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <PinRpgIcon icon={previewInspectedPin.icon || 'ph-door-open'} size={15} />
                      <span>Entrar a {previewInspectedPin.targetMapTitle || 'esta escena'}</span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-[#7dd3fc]/85 italic">
                      El DM controla el paso por este portal.
                    </p>
                  )}
                </>
              ) : previewInspectedPin.description ? (
                <p className="whitespace-pre-wrap leading-relaxed text-[#f2e0b6]">
                  {stripObsidianWikilinks(previewInspectedPin.description)}
                </p>
              ) : (
                <p className="text-[#a08060] italic">Sin detalles adicionales.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Pin Editor Modal (Design Mode) */}
      {editingPin && (() => {
        const freshModForPin = readActiveModuleSnap() || activeModuleSnap;
        const existingJournalEntry = editingPin.id
          ? loadMapJournalEntries().find(e => e.id === `mappin_${editingPin.id}`) || null
          : null;
        return (
        <VttPinEditorModal
          pin={editingPin}
          allMaps={allMaps}
          currentMapId={activeMap?.id || null}
          sessionMapIds={sessionMapIdSet}
          activeModuleId={freshModForPin?.id || null}
          hubMapId={hubMapId}
          knownQuests={knownQuests}
          players={playerCreatures}
          moduleResources={freshModForPin?.resources || []}
          sceneContainers={sessionBlocks.flatMap(b => b.containers || [])}
          creatures={creatures}
          inJournal={Boolean(existingJournalEntry)}
          initialJournalTargetIds={existingJournalEntry?.targetPlayerIds || []}
          onSave={(savedPin) => {
            const { createReturnPortal, shareToJournal, journalTargetIds, ...cleanPin } = savedPin;
            const prevPin = cleanPin.id ? mapPins.find(p => p.id === cleanPin.id) : null;
            const savedRecord = cleanPin.id
              ? cleanPin
              : {
                  ...cleanPin,
                  id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  triggered: false,
                };

            if (cleanPin.id) {
              updateMapPins(list => list.map(p => (p.id === cleanPin.id ? savedRecord : p)));
            } else {
              updateMapPins(list => [...list, savedRecord]);
            }

            // Sync Journal / Mobile sharing when saving Note or Object pins
            if (savedRecord.kind !== 'portal') {
              const eid = `mappin_${savedRecord.id}`;
              if (shareToJournal) {
                upsertMapJournalEntry({
                  id: eid,
                  title: savedRecord.label || 'Descubrimiento',
                  detail: savedRecord.description || '',
                  category: savedRecord.category || 'clue',
                  quest: savedRecord.quest || '',
                  sourceId: activeMap?.id || 'map',
                  sourceName: activeMap?.title || 'Mapa',
                  revealedAt: Date.now(),
                  sessionLabel: '',
                  targetPlayerIds: Array.isArray(journalTargetIds) ? journalTargetIds : [],
                });
                setMapJournalIds(new Set(loadMapJournalEntries().map(e => e.id)));
              } else if (mapJournalIds.has(eid)) {
                removeMapJournalEntry(eid);
                setMapJournalIds(new Set(loadMapJournalEntries().map(e => e.id)));
              }
            }

            // If a portal's destination changed, remove any old paired return portal from the previous destination
            if (prevPin?.kind === 'portal' && prevPin.targetMapId && prevPin.targetMapId !== savedRecord.targetMapId) {
              updateMapPins(
                list => list.filter(p => !(p.kind === 'portal' && p.pairedPinId === savedRecord.id)),
                prevPin.targetMapId
              );
            }

            // Auto-create or update paired return portal in destination scene if requested
            if (createReturnPortal && savedRecord.kind === 'portal' && savedRecord.targetMapId && activeMap?.id) {
              const returnData = {
                kind: 'portal',
                label: `Salir a ${activeMap.title || 'escena anterior'}`,
                icon: savedRecord.icon || 'ph-door-open',
                x: typeof savedRecord.spawnX === 'number' ? savedRecord.spawnX : 0.5,
                y: typeof savedRecord.spawnY === 'number' ? savedRecord.spawnY : 0.5,
                targetMapId: activeMap.id,
                spawnX: savedRecord.x,
                spawnY: savedRecord.y,
                autoMovePlayers: savedRecord.autoMovePlayers !== false,
                autoProjectPlayers: savedRecord.autoProjectPlayers !== false,
                visibleTo: Array.isArray(savedRecord.visibleTo) ? [...savedRecord.visibleTo] : [],
                allowPlayerUse: Boolean(savedRecord.allowPlayerUse),
                pairedPinId: savedRecord.id,
                description: '',
                dcCheck: '',
                triggered: false,
              };

              updateMapPins(list => {
                const existingIdx = list.findIndex(
                  p => p.kind === 'portal' && (p.pairedPinId === savedRecord.id || p.targetMapId === activeMap.id)
                );
                if (existingIdx >= 0) {
                  return list.map((p, idx) =>
                    idx === existingIdx
                      ? { ...p, ...returnData, id: p.id, label: p.label || returnData.label }
                      : p
                  );
                }
                return [
                  ...list,
                  {
                    ...returnData,
                    id: `pin_${Date.now()}_ret_${Math.random().toString(36).slice(2, 5)}`,
                  },
                ];
              }, savedRecord.targetMapId);

              setPortalToast('Portal de ida y vuelta sincronizado en ambas escenas');
              setTimeout(() => setPortalToast(''), 3000);
            }

            setEditingPin(null);
            setTool('move');
          }}
          onDelete={(pinId) => {
            updateMapPins(list => list.filter(p => p.id !== pinId));
            removeMapJournalEntry(`mappin_${pinId}`);
            setMapJournalIds(new Set(loadMapJournalEntries().map(e => e.id)));
            setEditingPin(null);
          }}
          onPickSpawnPoint={(pinDraft) => {
            if (!pinDraft.targetMapId || !activeMap?.id) return;
            setEditingPin(null);
            setPickingSpawnForPin({ sourceMapId: activeMap.id, pinDraft });
            setSelectedMapId(pinDraft.targetMapId);
          }}
          onClose={() => setEditingPin(null)}
        />
        );
      })()}

      {/* Quick Give / Charge Item modal from VTT active block */}
      {vttGiveItemResource && (
        <Suspense fallback={null}>
          <QuickGiveItemModal
            itemResource={vttGiveItemResource}
            players={creatures.filter(c => c.type === 'player')}
            merchants={creatures.filter(c => c.isMerchant)}
            initialMerchantId={vttGiveMerchantId}
            defaultFree={!vttGiveMerchantId}
            onDelivered={(info) => {
              if (vttGivePinId && vttGiveContainerItemId) {
                updateMapPins(list => list.map(p => {
                  if (p.id !== vttGivePinId) return p;
                  const nextDelivered = {
                    ...(p.deliveredItems || {}),
                    [vttGiveContainerItemId]: info?.recipientName || 'Entregado',
                  };
                  const liveCtr = p.containerId
                    ? (activeModuleSnap?.sessions || [])
                        .flatMap(s => s.scenes || [])
                        .flatMap(b => b.containers || [])
                        .find(c => c.id === p.containerId)
                    : null;
                  const totalIds = liveCtr?.itemIds || (Array.isArray(p.containedResourceIds) ? p.containedResourceIds : []);
                  const allDone = totalIds.length > 0 && totalIds.every(id => Boolean(nextDelivered[id]));
                  return {
                    ...p,
                    deliveredItems: nextDelivered,
                    ...(allDone ? { triggered: true } : {}),
                  };
                }));
              } else if (vttGivePinId) {
                updateMapPins(list => list.map(p => (
                  p.id === vttGivePinId
                    ? { ...p, triggered: true, deliveredTo: info?.recipientName || p.deliveredTo || '' }
                    : p
                )));
              }
            }}
            rollLog={rollLog}
            partyTreasury={partyTreasury}
            onGiveItemToPlayer={onGiveItemToPlayer}
            onAddPartyItem={onAddPartyItem}
            onSpendPartyCoins={onSpendPartyCoins}
            onUpdateCreature={onUpdateCreature}
            onSendLogEntry={onSendLogEntry}
            onClose={() => {
              setVttGiveItemResource(null);
              setVttGiveMerchantId('');
              setVttGivePinId('');
              setVttGiveContainerItemId('');
            }}
          />
        </Suspense>
      )}

      {/* Interactive Pin Play Popover (Play Mode) */}
      {activePlayPin && (() => {
        const livePin = mapPins.find(p => p.id === activePlayPin.id) || activePlayPin;
        const journalEntryId = `mappin_${livePin.id}`;
        const existingJournalEntry = loadMapJournalEntries().find(e => e.id === journalEntryId) || null;
        const isInJournal = mapJournalIds.has(journalEntryId);
        const allModResources = activeModuleSnap?.resources || [];
        const linkedResource = livePin.resourceId
          ? allModResources.find(r => r.id === livePin.resourceId)
          : null;
        const liveSceneContainer = livePin.containerId
          ? (sessionBlocks.flatMap(b => b.containers || []).find(c => c.id === livePin.containerId) || null)
          : null;
        const containerItemIds = livePin.containerId
          ? (liveSceneContainer?.itemIds || livePin.containedResourceIds || [])
          : null;
        const containerItems = containerItemIds
          ? containerItemIds.map(id => allModResources.find(r => r.id === id)).filter(Boolean)
          : null;
        const deliverableFromPin = livePin.kind !== 'portal' && !livePin.containerId
          ? (linkedResource || {
              id: livePin.id,
              type: livePin.kind === 'object' ? 'item' : 'description',
              title: livePin.label || (livePin.kind === 'object' ? 'Objeto' : 'Pista'),
              content: livePin.description || '',
              itemCategory: livePin.kind === 'object' ? 'Objeto de escena' : 'Pista / Documento',
              icon: livePin.kind === 'object' ? '' : 'scroll',
            })
          : null;
        return (
          <VttPinPlayPopover
            pin={livePin}
            inJournal={isInJournal}
            journalTargetIds={existingJournalEntry?.targetPlayerIds || []}
            players={playerCreatures}
            isUnderFog={Boolean(
              cfg.grid.type !== 'none'
              && Object.keys(cellLayers).length > 0
              && (() => {
                const occ = getOccupiedCellKeys(livePin.x ?? 0.5, livePin.y ?? 0.5, 1, cfg.grid, refW, refH);
                return occ.length > 0 && occ.every(k => Boolean(cellLayers[k]?.fog));
              })()
            )}
            onUpdateVisibleTo={(pinId, nextVisibleTo) => {
              updateMapPins(list => list.map(p => (p.id === pinId ? { ...p, visibleTo: nextVisibleTo } : p)));
            }}
            onSendCheckRequest={onSendLogEntry ? ((pinObj, opts) => {
              const reqSkill = opts?.skill || pinObj.checkSkill || 'Investigación';
              const reqDc = opts?.dc !== undefined ? (Number(opts.dc) || 0) : (Number(pinObj.checkDc) || 0);
              const reqId = `chkreq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const namesLabel = (opts?.allowedCreatureNames || []).length > 0
                ? opts.allowedCreatureNames.join(', ')
                : 'Todos los jugadores';
              const dmEffects = {
                onSuccess: Array.isArray(pinObj.onSuccess) ? pinObj.onSuccess : [],
                onFailure: Array.isArray(pinObj.onFailure) ? pinObj.onFailure : [],
              };
              sentCheckReqIdsRef.current.add(reqId);
              hasHydratedCheckLogRef.current = true;
              onSendLogEntry({
                id: reqId,
                kind: 'check_request',
                requestId: reqId,
                name: 'DM',
                skill: reqSkill,
                dc: reqDc,
                dmEffects,
                autoExecute: opts?.autoExecute !== false,
                pinId: pinObj.id || null,
                mapId: activeMap?.id || null,
                allowedCreatureIds: opts?.allowedCreatureIds || [],
                allowedCreatureNames: opts?.allowedCreatureNames || [],
                isPrivate: Boolean(opts?.isPrivate),
                ...(opts?.isPrivate && (opts?.targetCreatureIds || []).length > 0
                  ? { targetCreatureIds: opts.targetCreatureIds, targetNames: opts.allowedCreatureNames || [], toLabel: namesLabel }
                  : {}),
                text: `El DM solicita una prueba de ${reqSkill} (${pinObj.label || 'Objeto'}) para: ${namesLabel}.`,
                ts: Date.now(),
              });
              setPortalToast(
                opts?.isPrivate
                  ? `Petición privada de ${reqSkill} enviada a ${namesLabel}`
                  : `Petición pública de ${reqSkill} enviada (${namesLabel})`
              );
              setTimeout(() => setPortalToast(''), 2800);
            }) : null}
            containerItems={containerItems}
            onGiveContainerItem={onGiveItemToPlayer ? (it) => {
              setVttGiveItemResource(it);
              setVttGiveMerchantId('');
              setVttGivePinId(livePin.id);
              setVttGiveContainerItemId(it.id);
              setActivePlayPin(null);
            } : null}
            onResetContainerItem={(itemId) => {
              updateMapPins(list => list.map(p => {
                if (p.id !== livePin.id) return p;
                const nextDelivered = { ...(p.deliveredItems || {}) };
                delete nextDelivered[itemId];
                return { ...p, deliveredItems: nextDelivered, triggered: false };
              }));
            }}
            onGiveItem={deliverableFromPin && onGiveItemToPlayer ? () => {
              setVttGiveItemResource(deliverableFromPin);
              setVttGiveMerchantId('');
              setVttGivePinId(livePin.id);
              setVttGiveContainerItemId('');
              setActivePlayPin(null);
            } : null}
            onOpenResource={linkedResource ? () => {
              setVttPreviewResourceId(linkedResource.id);
              setActivePlayPin(null);
            } : null}
            onRemovePin={(pinId) => {
              updateMapPins(list => list.filter(p => p.id !== pinId));
              setActivePlayPin(null);
            }}
            onToggleTriggered={(pinId) => {
              updateMapPins(list => list.map(p => (
                p.id === pinId
                  ? { ...p, triggered: !p.triggered, ...(p.triggered ? { deliveredTo: '' } : {}) }
                  : p
              )));
            }}
            onSendToJournal={(pin, targetIds = []) => {
              const eid = `mappin_${pin.id}`;
              const curEntry = loadMapJournalEntries().find(e => e.id === eid) || null;
              const nextTargets = Array.isArray(targetIds) ? targetIds : [];
              const prevTargets = Array.isArray(curEntry?.targetPlayerIds) ? curEntry.targetPlayerIds : [];
              const sameTargets = prevTargets.length === nextTargets.length
                && prevTargets.every(id => nextTargets.includes(id));
              if (mapJournalIds.has(eid) && sameTargets) {
                removeMapJournalEntry(eid);
                setMapJournalIds(new Set(loadMapJournalEntries().map(e => e.id)));
                setPortalToast('Quitado del Diario (Celulares)');
                setTimeout(() => setPortalToast(''), 2500);
              } else {
                upsertMapJournalEntry({
                  id: eid,
                  title: pin.label || 'Descubrimiento',
                  detail: stripObsidianWikilinks(pin.description || ''),
                  category: pin.category || 'clue',
                  quest: pin.quest || '',
                  sourceId: activeMap?.id || 'map',
                  sourceName: activeMap?.title || 'Mapa',
                  revealedAt: Date.now(),
                  sessionLabel: '',
                  targetPlayerIds: nextTargets,
                });
                setMapJournalIds(new Set(loadMapJournalEntries().map(e => e.id)));
                setPortalToast(
                  nextTargets.length > 0
                    ? `Enviado al Diario de ${nextTargets.length} PJ: ${pin.label}`
                    : `Enviado al Diario (Todos): ${pin.label}`
                );
                setTimeout(() => setPortalToast(''), 3000);
              }
            }}
            onSendToChat={onSendLogEntry ? ((pin) => {
              onSendLogEntry({
                id: `pinlog_${Date.now()}`,
                kind: 'chat',
                name: 'DM',
                text: `${pin.label}: ${stripObsidianWikilinks(pin.description || '')}`,
                ts: Date.now(),
              });
            }) : null}
            onEdit={(pin) => {
              setActivePlayPin(null);
              setEditingPin(pin);
            }}
            onClose={() => setActivePlayPin(null)}
          />
        );
      })()}

      {/* Floating banner when drawing a Skill Check or Hazard Zone on the map */}
      {drawingCheckZone && (() => {
        const isDrawingHazard = drawingCheckZone.zoneType === 'hazard';
        return (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[65] px-3.5 py-2 rounded-xl border-2 shadow-2xl flex items-center gap-2.5 flex-wrap max-w-[92vw] ${
            isDrawingHazard
              ? 'bg-[#3b0d0d]/95 border-[#ef4444] text-[#fee2e2]'
              : 'bg-[#0c2d42]/95 border-[#38bdf8] text-[#e0f2fe]'
          }`}
        >
          <i className={`ph-bold ${isDrawingHazard ? 'ph-warning-octagon text-[#f87171]' : 'ph-dice-twenty text-[#7dd3fc]'} text-base`}></i>
          <div className="text-xs">
            Arrastra en el mapa para dibujar el área de{' '}
            <strong className={isDrawingHazard ? 'text-[#fca5a5]' : 'text-[#7dd3fc]'}>
              {isDrawingHazard
                ? (drawingCheckZone.hazard?.title || 'Peligro / Trampa')
                : `${drawingCheckZone.check?.skill} CD ${drawingCheckZone.check?.dc}`}
            </strong>
          </div>
          <div className="flex items-center gap-1">
            {[
              { id: 'circle', label: 'Círculo', icon: 'ph-circle-dashed' },
              { id: 'rect', label: 'Cuadrado', icon: 'ph-square' },
              { id: 'freehand', label: 'Libre', icon: 'ph-scribble-loop' },
            ].map(sh => (
              <button
                key={sh.id}
                type="button"
                onClick={() => setDrawingCheckZone(prev => (prev ? { ...prev, shape: sh.id } : null))}
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                  drawingCheckZone.shape === sh.id
                    ? (isDrawingHazard ? 'bg-[#ef4444] text-white border-[#fca5a5]' : 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]')
                    : (isDrawingHazard ? 'bg-[#450a0a] text-[#fecaca] border-[#ef4444]/45 hover:bg-[#7f1d1d]' : 'bg-[#082f49] text-[#bae6fd] border-[#38bdf8]/40 hover:bg-[#0c4a6e]')
                }`}
              >
                <i className={`ph-bold ${sh.icon} text-xs`}></i>
                <span>{sh.label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => { setDrawingCheckZone(null); setCheckZoneDrag(null); }}
            className="px-2 py-0.5 rounded-md bg-[#7a1c1c] hover:bg-[#9b1c1c] text-white text-[10.5px] font-bold"
          >
            Cancelar (Esc)
          </button>
        </div>
        );
      })()}

      {/* DM-only Skill Check Zone Popover */}
      {activeCheckZone && (() => {
        const liveZone = checkZones.find(z => z.id === activeCheckZone.id) || activeCheckZone;
        const freshMod = readActiveModuleSnap() || activeModuleSnap;
        const popoverLiveCheck = liveZone.zoneType === 'hazard'
          ? null
          : ((freshMod?.sessions || [])
            .flatMap(s => s.scenes || [])
            .flatMap(b => b.checks || [])
            .find(c => c.id === liveZone.checkId) || null);
        const effectCounts = liveZone.zoneType === 'hazard'
          ? null
          : {
              onSuccess: (popoverLiveCheck?.onSuccess || liveZone.onSuccess || []).length,
              onFailure: (popoverLiveCheck?.onFailure || liveZone.onFailure || []).length,
            };
        return (
          <VttCheckZonePopover
            zone={liveZone}
            players={playerCreatures}
            effectCounts={effectCounts}
            isUnderFog={Boolean(
              cfg.grid.type !== 'none'
              && Object.keys(cellLayers).length > 0
              && (() => {
                let cx = 0.5;
                let cy = 0.5;
                if (liveZone.shape === 'circle') { cx = liveZone.cx ?? 0.5; cy = liveZone.cy ?? 0.5; }
                else if (liveZone.shape === 'rect') { cx = (liveZone.x ?? 0) + (liveZone.w ?? 0) / 2; cy = (liveZone.y ?? 0) + (liveZone.h ?? 0) / 2; }
                else if (Array.isArray(liveZone.points) && liveZone.points.length > 0) {
                  cx = liveZone.points.reduce((s, pt) => s + (pt.x ?? 0), 0) / liveZone.points.length;
                  cy = liveZone.points.reduce((s, pt) => s + (pt.y ?? 0), 0) / liveZone.points.length;
                }
                const occ = getOccupiedCellKeys(cx, cy, 1, cfg.grid, refW, refH);
                return occ.length > 0 && occ.every(k => Boolean(cellLayers[k]?.fog));
              })()
            )}
            onUpdateVisibleTo={(zoneId, nextVisibleTo) => {
              updateCheckZones(list => list.map(z => (z.id === zoneId ? { ...z, visibleTo: nextVisibleTo } : z)));
            }}
            onToggleTriggered={(zoneId) => {
              updateCheckZones(list => list.map(z => (z.id === zoneId ? { ...z, triggered: !z.triggered } : z)));
            }}
            onSendCheckRequest={onSendLogEntry ? ((z, opts) => {
              const reqSkill = opts?.skill || z.skill || 'Percepción';
              const reqDc = opts?.dc !== undefined ? (Number(opts.dc) || 0) : (Number(z.dc) || 0);
              const reqId = `chkreq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const namesLabel = (opts?.allowedCreatureNames || []).length > 0
                ? opts.allowedCreatureNames.join(', ')
                : 'Todos los jugadores';
              const latestMod = readActiveModuleSnap() || activeModuleSnap;
              const allModuleChecks = (latestMod?.sessions || [])
                .flatMap(s => s.scenes || [])
                .flatMap(b => b.checks || []);
              const liveCheck = z.zoneType === 'hazard'
                ? null
                : (allModuleChecks.find(c => c.id === z.checkId)
                  || sessionBlocks.flatMap(b => b.checks || []).find(c => c.id === z.checkId)
                  || null);
              const dmEffects = {
                onSuccess: liveCheck?.onSuccess || z.onSuccess || [],
                onFailure: liveCheck?.onFailure || z.onFailure || [],
              };
              sentCheckReqIdsRef.current.add(reqId);
              hasHydratedCheckLogRef.current = true;
              onSendLogEntry({
                id: reqId,
                kind: 'check_request',
                requestId: reqId,
                name: 'DM',
                skill: reqSkill,
                dc: reqDc,
                dmEffects,
                autoExecute: opts?.autoExecute !== false,
                zoneId: z.id || null,
                checkId: z.checkId || null,
                mapId: activeMap?.id || null,
                allowedCreatureIds: opts?.allowedCreatureIds || [],
                allowedCreatureNames: opts?.allowedCreatureNames || [],
                isPrivate: Boolean(opts?.isPrivate),
                ...(opts?.isPrivate && (opts?.targetCreatureIds || []).length > 0
                  ? { targetCreatureIds: opts.targetCreatureIds, targetNames: opts.allowedCreatureNames || [], toLabel: namesLabel }
                  : {}),
                text: z.zoneType === 'hazard'
                  ? `El DM solicita una prueba de ${reqSkill} para: ${namesLabel}.`
                  : `El DM solicita una prueba de ${reqSkill} para: ${namesLabel}.`,
                ts: Date.now(),
              });
              setPortalToast(
                opts?.isPrivate
                  ? `Petición privada de ${reqSkill} enviada a ${namesLabel}`
                  : `Petición pública de ${reqSkill} enviada (${namesLabel})`
              );
              setTimeout(() => setPortalToast(''), 2800);
            }) : null}
            onRemove={(zoneId) => {
              updateCheckZones(list => list.filter(z => z.id !== zoneId));
              setActiveCheckZone(null);
            }}
            onClose={() => setActiveCheckZone(null)}
          />
        );
      })()}
      {/* Targeted Spell Resolution Modal (Healing, Attacks, Multi-Projectile, Utility) */}
      {spellTargetModalConfig && (
        <SpellTargetModal
          config={spellTargetModalConfig}
          isPlayerView={playerPreview}
          helpBuff={helpBuffs[spellTargetModalConfig.casterId] || null}
          onConsumeHelp={() => consumeHelpBuff(spellTargetModalConfig.casterId)}
          onApplyHpChange={combatActions?.onApplyHpChange}
          onSendLogEntry={onSendLogEntry}
          onClose={() => setSpellTargetModalConfig(null)}
        />
      )}
      {/* New Round Initiative Prompt (DM only, non-blocking) */}
      {!playerPreview && newRoundPrompt && turnIndex >= 0 && (
        <div
          onPointerDown={e => e.stopPropagation()}
          className="vtt-pop-in fixed top-[164px] left-1/2 -translate-x-1/2 z-[66] px-4 py-2.5 rounded-2xl bg-[#1a0f08]/96 border-2 border-[#d4a84b]/75 shadow-[0_14px_38px_rgba(0,0,0,0.85)] backdrop-blur-md flex items-center gap-3 flex-wrap max-w-[92vw]"
        >
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-swords text-base text-[#f5d07a]"></i>
            <div className="text-xs text-[#f2e0b6]">
              <strong className="font-cinzel text-[#f5d07a]">Ronda {newRoundPrompt.round}:</strong>{' '}
              <span>¿Mantener el orden actual o volver a tirar iniciativas?</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNewRoundPrompt(null)}
              className="px-2.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/55 text-[#f2e0b6] text-[11px] font-bold transition-colors"
            >
              Mantener orden
            </button>
            <button
              type="button"
              onClick={() => {
                const rNum = newRoundPrompt.round;
                setNewRoundPrompt(null);
                handleRollDmInitiatives({ resetTurnToFirst: true });
                handleRequestPlayerInitiatives({ resetTurnToFirst: true, roundOverride: rNum });
              }}
              className="px-2.5 py-1 rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] border border-[#f5d07a]/65 text-[#fef3c7] text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
            >
              <i className="ph-bold ph-dice-twenty text-xs text-[#fde68a]"></i>
              <span>Volver a tirar iniciativas</span>
            </button>
          </div>
        </div>
      )}

      {/* Cinematic non-blocking Turn Announcement Banner */}
      {activeMap && vttMode !== 'structure' && turnBanner && !newRoundPrompt && turnIndex >= 0 && (
        <div
          key={turnBanner.id}
          className="vtt-turn-banner pointer-events-none select-none fixed top-[106px] left-1/2 z-[65] px-5 py-1.5 rounded-full bg-gradient-to-r from-[#1a0f08]/90 via-[#2c1a0e]/95 to-[#1a0f08]/90 border border-[#f5d07a]/70 shadow-[0_10px_28px_rgba(0,0,0,0.85)] backdrop-blur-md flex items-center gap-2.5"
        >
          <i className="ph-bold ph-swords text-sm text-[#f5d07a]"></i>
          <span className="font-cinzel font-black text-xs sm:text-sm text-[#f5e6c8] tracking-wider uppercase">
            Turno de {turnBanner.name}
          </span>
          <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#3d2512] border border-[#d4a84b]/50 text-[#f5d07a]">
            R{turnBanner.round}
          </span>
        </div>
      )}

      {/* BG3 Start-of-Turn Automation Banner (Death Save at 0 PV, Hazard Zone, Concentration) */}
      {activeMap && vttMode !== 'structure' && turnStartNotice && turnIndex >= 0 && (
        <div
          onPointerDown={e => e.stopPropagation()}
          className="fixed bottom-[82px] left-1/2 -translate-x-1/2 z-[66] max-w-[92vw] flex items-center gap-2.5 flex-wrap px-3.5 py-2 rounded-2xl bg-[#160d07]/95 border-2 border-[#d4a84b]/70 shadow-[0_14px_34px_rgba(0,0,0,0.88)] backdrop-blur-md text-xs text-[#f2e0b6]"
        >
          {turnStartNotice.isDying && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#fecaca]">
                <i className="ph-bold ph-skull text-sm text-[#ef4444]"></i>
                <span>{turnStartNotice.name} inicia turno a 0 PV</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  const cid = turnStartNotice.creatureId;
                  const cObj = creatureMap.get(cid);
                  if (!cObj) return;
                  rollDice('1d20', `Salvación de Muerte — ${cObj.name}`, (tot, rolls) => {
                    const d20 = Array.isArray(rolls) && typeof rolls[0] === 'number' ? rolls[0] : (Number(tot) || 10);
                    const ds = cObj.deathSaves || { successes: 0, failures: 0 };
                    if (d20 === 20) {
                      combatActions?.onApplyHpChange?.(cid, false, 1);
                      combatActions?.onUpdate?.(cid, { deathSaves: { successes: 0, failures: 0 } });
                      pushFloatingText(cid, '¡20 NAT · REVIVE!', 'heal');
                      onSendLogEntry?.({
                        id: `ds_${Date.now()}`,
                        kind: 'chat',
                        name: cObj.name,
                        text: `💀 **Salvación de Muerte (20 Natural)**: ${cObj.name} recupera **1 PG** y vuelve consciente.`,
                        ts: Date.now(),
                      });
                    } else if (d20 === 1) {
                      const nextF = Math.min(3, (ds.failures || 0) + 2);
                      combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, failures: nextF } });
                      pushFloatingText(cid, `1 NAT · FALLO (${nextF}/3)`, 'damage');
                      onSendLogEntry?.({
                        id: `ds_${Date.now()}`,
                        kind: 'chat',
                        name: cObj.name,
                        text: `💀 **Salvación de Muerte (1 Natural)**: ${cObj.name} acumula **2 fallos** (${nextF}/3).`,
                        ts: Date.now(),
                      });
                    } else if (d20 >= 10) {
                      const nextS = Math.min(3, (ds.successes || 0) + 1);
                      combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, successes: nextS } });
                      pushFloatingText(cid, `ÉXITO MUERTE (${nextS}/3)`, 'heal');
                      onSendLogEntry?.({
                        id: `ds_${Date.now()}`,
                        kind: 'chat',
                        name: cObj.name,
                        text: `💀 **Salvación de Muerte (${d20})**: Éxito para ${cObj.name} (${nextS}/3).`,
                        ts: Date.now(),
                      });
                    } else {
                      const nextF = Math.min(3, (ds.failures || 0) + 1);
                      combatActions?.onUpdate?.(cid, { deathSaves: { ...ds, failures: nextF } });
                      pushFloatingText(cid, `FALLO MUERTE (${nextF}/3)`, 'damage');
                      onSendLogEntry?.({
                        id: `ds_${Date.now()}`,
                        kind: 'chat',
                        name: cObj.name,
                        text: `💀 **Salvación de Muerte (${d20})**: Fallo para ${cObj.name} (${nextF}/3).`,
                        ts: Date.now(),
                      });
                    }
                    setTurnStartNotice(null);
                  }, null, { force: true, skipLog: true });
                }}
                className="px-2.5 py-1 rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] border border-[#f87171] text-white font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
              >
                <i className="ph-bold ph-dice-five text-xs"></i>
                Tirar Salvación (1d20)
              </button>
              {onSendLogEntry && creatureMap.get(turnStartNotice.creatureId)?.type === 'player' && (
                <button
                  type="button"
                  onClick={() => {
                    const cObj = creatureMap.get(turnStartNotice.creatureId);
                    if (!cObj) return;
                    const reqId = `savereq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    onSendLogEntry({
                      id: reqId,
                      kind: 'save_request',
                      requestId: reqId,
                      name: 'DM · Combate',
                      saveType: 'death',
                      abilityLabel: 'Muerte',
                      sourceTitle: 'Salvación de Muerte',
                      dc: 10,
                      allowedCreatureIds: [cObj.id],
                      allowedCreatureNames: [cObj.name],
                      text: `💀 **${cObj.name}** inicia turno a 0 PV. Tira una **Salvación de Muerte** (1d20, CD 10).`,
                      ts: Date.now(),
                    });
                    setTurnStartNotice(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#0c4a6e] hover:bg-[#0284c7] border border-[#38bdf8]/70 text-white font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
                >
                  <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
                  Pedir al PJ
                </button>
              )}
            </div>
          )}

          {turnStartNotice.hazards?.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#7c2d12]/80 border border-[#fb923c]/60 text-[#fed7aa] font-bold text-[11px]">
              <i className="ph-bold ph-warning text-xs text-[#fb923c]"></i>
              Zona: {turnStartNotice.hazards.join(', ')}
            </span>
          )}

          {turnStartNotice.concentration && (
            <div className="inline-flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#451a03]/85 border border-[#f59e0b]/55 text-[#fde68a] font-bold text-[11px]">
                <i className="ph-bold ph-sparkle text-xs text-[#f59e0b]"></i>
                Concentración{typeof turnStartNotice.concentration === 'string' ? `: ${turnStartNotice.concentration}` : ' activa'}
              </span>
              {onSendLogEntry && creatureMap.get(turnStartNotice.creatureId)?.type === 'player' && (
                <button
                  type="button"
                  onClick={() => {
                    const cObj = creatureMap.get(turnStartNotice.creatureId);
                    if (!cObj) return;
                    const reqId = `savereq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                    onSendLogEntry({
                      id: reqId,
                      kind: 'save_request',
                      requestId: reqId,
                      name: 'DM · Combate',
                      saveType: 'concentration',
                      abilityLabel: 'Constitución',
                      sourceTitle: typeof turnStartNotice.concentration === 'string' ? turnStartNotice.concentration : 'Concentración',
                      dc: 10,
                      allowedCreatureIds: [cObj.id],
                      allowedCreatureNames: [cObj.name],
                      text: `✨ **${cObj.name}** debe mantener **Concentración**${typeof turnStartNotice.concentration === 'string' ? ` (${turnStartNotice.concentration})` : ''}. Tira Salvación de Constitución.`,
                      ts: Date.now(),
                    });
                  }}
                  className="px-2 py-0.5 rounded-lg bg-[#b45309] hover:bg-[#d97706] border border-[#fbbf24]/60 text-white font-bold text-[10.5px] inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-paper-plane-tilt text-[10px]"></i>
                  Pedir Salv. CON (CD 10)
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setTurnStartNotice(null)}
            className="p-1 rounded-md text-[#a08060] hover:text-[#f2e0b6] hover:bg-white/10 transition-colors"
            title="Ocultar aviso"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      {/* BG3 Turn Economy + Hotbar is now rendered inside the map viewport (top-right + bottom-center) */}

      {/* Faction Diplomacy Diagram Modal (Design Mode) */}
      {diplomacyOpen && (
        <Suspense fallback={null}>
          <FactionDiplomacyModal
            factions={factions}
            factionRelations={factionRelations}
            creatures={creatures}
            placements={placements}
            onSetRelation={setFactionRelation}
            onReplaceRelations={replaceFactionRelations}
            onClose={() => setDiplomacyOpen(false)}
          />
        </Suspense>
      )}

      {/* BG3 Reaction Prompt Modal (Opportunity Attack & Counterspell) */}
      {reactionPrompt && (
        <ReactionPromptModal
          prompt={reactionPrompt}
          rollLog={rollLog}
          onSpendReaction={(cid) => {
            setTurnEconomy(prev => {
              const cur = prev[cid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
              const next = { ...prev, [cid]: { ...cur, reaction: false } };
              turnEconomyRef.current = next;
              return next;
            });
          }}
          onTriggerOpportunityAttack={(watcher, weapon, mover) => {
            setWeaponAttackModalState({
              attacker: watcher,
              target: mover,
              weapon,
              longRangeDisadvantage: false,
              movedFt: 0,
              isReaction: true,
            });
          }}
          onUpdateClassResource={combatActions?.onUpdateClassResource}
          onSendLogEntry={onSendLogEntry}
          onClose={() => setReactionPrompt(null)}
        />
      )}

      {/* D&D 2024 Unarmed Strike (Empujar / Derribar / Agarrar) Modal */}
      {shoveModalState && (
        <ShoveModal
          attacker={shoveModalState.attacker}
          target={shoveModalState.target}
          rollLog={rollLog}
          onSpendAction={() => {
            const aid = shoveModalState.attacker.id;
            setTurnEconomy(prev => {
              const cur = prev[aid] || { action: true, bonus: true, reaction: true, moveUsedFt: 0, dashed: false };
              return {
                ...prev,
                [aid]: spendAttackActionEconomy(cur, getMaxAttacksPerAction(shoveModalState.attacker), false),
              };
            });
          }}
          onPushTarget={(targetId, distFt) => {
            const aid = shoveModalState.attacker.id;
            const aPos = placements[aid];
            const tPos = placements[targetId];
            if (!aPos || !tPos) return;
            const dx = (tPos.x - aPos.x) * refW;
            const dy = (tPos.y - aPos.y) * refH;
            const len = Math.hypot(dx, dy) || 1;
            const scaleFt = cfg.grid?.scaleUnit === 'm'
              ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
              : (Number(cfg.grid?.scaleValue) || 5);
            const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
            const cellPx = refW / cols;
            const pushPx = (distFt / scaleFt) * cellPx;
            const rawDest = {
              x: Math.max(0.02, Math.min(0.98, tPos.x + ((dx / len) * pushPx) / refW)),
              y: Math.max(0.02, Math.min(0.98, tPos.y + ((dy / len) * pushPx) / refH)),
            };
            const wallClamp = clampPointToFirstWall(tPos, rawDest, walls);
            const finalRaw = wallClamp.clamped ? wallClamp.point : rawDest;
            const snapped = cfg.grid.type !== 'none'
              ? snapPointToGrid(finalRaw.x, finalRaw.y, cfg.grid, refW, refH, tPos.size || 1)
              : finalRaw;
            updatePlacements(cur => {
              const entry = cur[targetId];
              if (!entry) return cur;
              return { ...cur, [targetId]: { ...entry, x: snapped.x, y: snapped.y } };
            }, { touchedIds: [targetId] });
          }}
          onKnockProne={(targetId) => {
            const targetObj = (creaturesRef.current || []).find(c => c.id === targetId);
            if (!targetObj) return;
            const conds = Array.isArray(targetObj.conditions) ? targetObj.conditions : [];
            if (!conds.includes('Tumbado')) {
              combatActions?.onToggleCondition?.(targetId, 'Tumbado');
            }
            pushFloatingText(targetId, 'TUMBADO', 'status');
          }}
          onGrappleTarget={(targetId) => {
            const targetObj = (creaturesRef.current || []).find(c => c.id === targetId);
            if (!targetObj) return;
            const conds = Array.isArray(targetObj.conditions) ? targetObj.conditions : [];
            if (!conds.includes('Agarrado')) {
              combatActions?.onToggleCondition?.(targetId, 'Agarrado');
            }
            pushFloatingText(targetId, 'AGARRADO', 'status');
          }}
          onSendLogEntry={onSendLogEntry}
          onClose={() => setShoveModalState(null)}
        />
      )}

      {/* BG3-Style Weapon Attack Resolution Modal (Attack -> On-Hit Riders/Smite -> Roll & Apply Damage) */}
      {weaponAttackModalState && (
        <WeaponAttackModal
          attacker={weaponAttackModalState.attacker}
          target={weaponAttackModalState.target}
          weapon={weaponAttackModalState.weapon}
          longRangeDisadvantage={weaponAttackModalState.longRangeDisadvantage}
          movedFt={weaponAttackModalState.movedFt}
          distFt={weaponAttackModalState.distFt ?? 5}
          hostileWithin5ft={Boolean(weaponAttackModalState.hostileWithin5ft)}
          coverAcBonus={weaponAttackModalState.coverAcBonus || 0}
          coverLabel={weaponAttackModalState.coverLabel || ''}
          shieldAcBonus={weaponAttackModalState.shieldAcBonus || 0}
          highGroundBonus={weaponAttackModalState.highGroundBonus || 0}
          isReaction={Boolean(weaponAttackModalState.isReaction)}
          targetHasReaction={turnEconomy[weaponAttackModalState.target?.id]?.reaction !== false}
          attacksRemaining={turnEconomy[weaponAttackModalState.attacker?.id]?.attacksRemaining || 0}
          maxAttacks={getMaxAttacksPerAction(weaponAttackModalState.attacker, weaponAttackModalState.weapon)}
          isPlayerView={playerPreview}
          helpBuff={helpBuffs[weaponAttackModalState.attacker?.id] || null}
          targetDodging={Boolean(turnEconomy[weaponAttackModalState.target?.id]?.dodged)}
          vexActive={masteryEffects.vex?.[weaponAttackModalState.attacker?.id] === weaponAttackModalState.target?.id}
          sapActive={Boolean(masteryEffects.sap?.[weaponAttackModalState.attacker?.id])}
          spellSlotSpentThisTurn={Boolean(turnEconomy[weaponAttackModalState.attacker?.id]?.spellSlotSpent)}
          hasBonusAction={turnEconomy[weaponAttackModalState.attacker?.id]?.bonus !== false}
          onConsumeHeroicInspiration={() => combatActions?.onUpdate?.(weaponAttackModalState.attacker.id, { heroicInspiration: false })}
          onConsumeHelp={() => consumeHelpBuff(weaponAttackModalState.attacker?.id)}
          onAttackResolved={({ attackerId, usedVex, usedSap }) => {
            if (!attackerId || (!usedVex && !usedSap)) return;
            setMasteryEffects(prev => {
              const nextVex = usedVex ? { ...(prev.vex || {}) } : prev.vex;
              const nextSap = usedSap ? { ...(prev.sap || {}) } : prev.sap;
              if (usedVex) delete nextVex[attackerId];
              if (usedSap) delete nextSap[attackerId];
              const updated = { ...prev, vex: nextVex, sap: nextSap };
              masteryEffectsRef.current = updated;
              return updated;
            });
          }}
          onApplyMasteryEffect={({ mastery, attacker: mAtk, target: mTgt, saveDc }) => {
            if (!mastery || !mTgt?.id) return;
            const logMastery = (msg) => onSendLogEntry?.({
              id: `mst_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              kind: 'chat',
              name: mAtk?.name || 'DM',
              text: msg,
              ts: Date.now(),
            });
            if (mastery.id === 'hostigar') {
              setMasteryEffects(prev => {
                const updated = { ...prev, vex: { ...(prev.vex || {}), [mAtk.id]: mTgt.id } };
                masteryEffectsRef.current = updated;
                return updated;
              });
              pushFloatingText(mAtk.id, 'HOSTIGAR (VENTAJA)', 'status');
              logMastery(`✨ **Maestría Hostigar (Vex)**: ${mAtk.name} obtiene Ventaja en su próximo ataque contra **${mTgt.name}**.`);
            } else if (mastery.id === 'debilitar') {
              setMasteryEffects(prev => {
                const updated = { ...prev, sap: { ...(prev.sap || {}), [mTgt.id]: true } };
                masteryEffectsRef.current = updated;
                return updated;
              });
              pushFloatingText(mTgt.id, 'DEBILITADO (DESV.)', 'status');
              logMastery(`✨ **Maestría Debilitar (Sap)**: **${mTgt.name}** tendrá Desventaja en su próximo ataque.`);
            } else if (mastery.id === 'ralentizar') {
              setMasteryEffects(prev => {
                const updated = { ...prev, slowFt: { ...(prev.slowFt || {}), [mTgt.id]: 10 } };
                masteryEffectsRef.current = updated;
                return updated;
              });
              pushFloatingText(mTgt.id, '-10 FT VEL.', 'status');
              logMastery(`✨ **Maestría Ralentizar (Slow)**: velocidad de **${mTgt.name}** reducida en **-10 ft** hasta el próximo turno de ${mAtk.name}.`);
            } else if (mastery.id === 'empujar') {
              const aPos = placements[mAtk.id];
              const tPos = placements[mTgt.id];
              if (aPos && tPos) {
                const dx = (tPos.x - aPos.x) * refW;
                const dy = (tPos.y - aPos.y) * refH;
                const len = Math.hypot(dx, dy) || 1;
                const scaleFt = cfg.grid?.scaleUnit === 'm'
                  ? (Number(cfg.grid.scaleValue) || 1.5) * 3.28084
                  : (Number(cfg.grid?.scaleValue) || 5);
                const cols = Math.max(4, Math.min(80, Number(cfg.grid?.columns) || 20));
                const pushPx = (10 / scaleFt) * (refW / cols);
                const rawDest = {
                  x: Math.max(0.02, Math.min(0.98, tPos.x + ((dx / len) * pushPx) / refW)),
                  y: Math.max(0.02, Math.min(0.98, tPos.y + ((dy / len) * pushPx) / refH)),
                };
                const clamped = clampPointToFirstWall(tPos, rawDest, walls);
                const finalRaw = clamped.clamped ? clamped.point : rawDest;
                const snapped = cfg.grid.type !== 'none'
                  ? snapPointToGrid(finalRaw.x, finalRaw.y, cfg.grid, refW, refH, tPos.size || 1)
                  : finalRaw;
                updatePlacements(cur => {
                  const entry = cur[mTgt.id];
                  if (!entry) return cur;
                  return { ...cur, [mTgt.id]: { ...entry, x: snapped.x, y: snapped.y } };
                }, { touchedIds: [mTgt.id] });
              }
              pushFloatingText(mTgt.id, 'EMPUJADO 10 FT', 'status');
              logMastery(`✨ **Maestría Empujar (Push)**: **${mTgt.name}** es empujado **10 ft**.`);
            } else if (mastery.id === 'derribar') {
              const conScore = parseInt(mTgt?.stats?.con, 10);
              const conMod = Number.isNaN(conScore) ? 0 : Math.floor((conScore - 10) / 2);
              const conPb = mTgt?.savingThrowProfs?.con ? (Number(mTgt?.profBonus) || 2) : 0;
              const exhPen = ((mTgt?.conditions || []).includes('Agotado')) ? Math.max(1, Math.min(6, Number(mTgt?.exhaustionLevel) || 1)) * 2 : 0;
              const d20 = Math.floor(Math.random() * 20) + 1;
              const total = d20 + conMod + conPb - exhPen;
              const failed = total < saveDc;
              if (failed) {
                const conds = Array.isArray(mTgt.conditions) ? mTgt.conditions : [];
                if (!conds.includes('Tumbado')) combatActions?.onToggleCondition?.(mTgt.id, 'Tumbado');
                pushFloatingText(mTgt.id, 'TUMBADO', 'status');
              } else {
                pushFloatingText(mTgt.id, 'RESISTE DERRIBO', 'status');
              }
              logMastery(`✨ **Maestría Derribar (Topple)**: salvación CON de **${mTgt.name}** (${d20}${conMod + conPb - exhPen >= 0 ? '+' : ''}${conMod + conPb - exhPen} = **${total}** vs CD ${saveDc}) -> ${failed ? '**FALLO (Tumbado)**' : '**ÉXITO**'}.`);
            } else if (mastery.id === 'partir') {
              pushFloatingText(mAtk.id, 'PARTIR (ATAQUE EXTRA)', 'status');
              logMastery(`✨ **Maestría Partir (Cleave)**: ${mAtk.name} puede realizar 1 ataque extra contra otra criatura adyacente a **${mTgt.name}**.`);
            } else if (mastery.id === 'mellar') {
              pushFloatingText(mAtk.id, 'MELLAR (SIN ADIC.)', 'status');
              logMastery(`✨ **Maestría Mellar (Nick)**: el ataque extra de arma ligera de ${mAtk.name} se realiza dentro de la Acción de Ataque.`);
            }
          }}
          onApplyHpChange={combatActions?.onApplyHpChange}
          onUpdateClassResource={combatActions?.onUpdateClassResource}
          onUpdateItem={combatActions?.onUpdateItem}
          onSendLogEntry={onSendLogEntry}
          onClose={() => setWeaponAttackModalState(null)}
        />
      )}
      {editingPropId && (() => {
        const targetProp = mapProps.find(p => p.id === editingPropId);
        if (!targetProp) return null;
        const meta = VTT_PROP_MAP.get(targetProp.kind) || VTT_PROP_TYPES[0];
        return (
          <VttPropEditModal
            prop={targetProp}
            meta={meta}
            onSave={(patch) => {
              updateMapProps(cur => cur.map(p => (p.id === targetProp.id ? { ...p, ...patch } : p)));
              setEditingPropId(null);
            }}
            onClose={() => setEditingPropId(null)}
          />
        );
      })()}
      {activePropId && (() => {
        const prop = mapProps.find(p => p.id === activePropId);
        if (!prop) return null;
        const meta = VTT_PROP_MAP.get(prop.kind) || VTT_PROP_TYPES[0];
        if ((meta.interactionKind || 'explosive') !== 'note') return null;
        const displayTitle = prop.title || meta.name;
        const displayMsg = prop.message ?? meta.defaultMessage ?? '';
        const isHidden = !!prop.hidden;
        return (
          <div
            data-vtt-no-zoom="true"
            onPointerDown={e => { e.stopPropagation(); setActivePropId(null); }}
            onWheel={e => e.stopPropagation()}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          >
            <div
              onPointerDown={e => e.stopPropagation()}
              onClick={e => e.stopPropagation()}
              className="vtt-pop-in vtt-parchment-note w-full max-w-[440px] px-6 py-5 space-y-3"
            >
              <div className="vtt-parchment-title flex items-center gap-2.5 pb-2">
                <span className="vtt-wax-seal flex-shrink-0" aria-hidden="true">✦</span>
                <div className="font-bold text-[14px] leading-tight truncate flex-1">{displayTitle}</div>
                <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-7 h-7 flex-shrink-0" />
                <button
                  type="button"
                  onClick={() => setActivePropId(null)}
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-[#3d240d]/15 hover:bg-[#3d240d]/30 text-[#3d240d] transition-colors flex-shrink-0"
                  title="Cerrar"
                  aria-label="Cerrar"
                >
                  <i className="ph-bold ph-x text-sm"></i>
                </button>
              </div>

              <div className="vtt-parchment-body text-[15px] leading-relaxed whitespace-pre-wrap max-h-[55vh] overflow-y-auto custom-scrollbar pr-1">
                {displayMsg || 'El pergamino está en blanco…'}
              </div>

              {!playerPreview && (
                <div className="flex items-center gap-1.5 pt-2 border-t border-[#5c3a18]/25">
                  {prop.kind === 'lever' && (
                    <button
                      type="button"
                      onClick={() => updateMapProps(cur => cur.map(p => p.id === prop.id ? { ...p, activated: !p.activated } : p))}
                      className="px-2.5 py-1 rounded bg-[#4c1d95] hover:bg-[#5b21b6] text-[#f3e8ff] text-[11px] font-bold"
                    >
                      {prop.activated ? 'Desactivar' : 'Activar'}
                    </button>
                  )}
                  {isHidden && (
                    <button
                      type="button"
                      onClick={() => updateMapProps(cur => cur.map(p => p.id === prop.id ? { ...p, hidden: false } : p))}
                      className="px-2.5 py-1 rounded bg-[#1a5c2a] hover:bg-[#14532d] text-white text-[11px] font-bold"
                    >
                      Revelar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setEditingPropId(prop.id); setActivePropId(null); }}
                    className="px-2.5 py-1 rounded bg-[#3d240d]/15 hover:bg-[#3d240d]/30 text-[#3d240d] text-[11px] font-bold inline-flex items-center gap-1"
                    title="Editar título, mensaje o visibilidad"
                  >
                    <i className="ph-bold ph-pencil-simple"></i> Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => { updateMapProps(cur => cur.filter(p => p.id !== prop.id)); setActivePropId(null); }}
                    className="px-2.5 py-1 rounded bg-[#7f1d1d]/15 hover:bg-[#7f1d1d]/30 text-[#7f1d1d] text-[11px] font-bold ml-auto inline-flex items-center gap-1"
                    title="Quitar del mapa"
                  >
                    <i className="ph-bold ph-trash"></i> Quitar
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
      {openContainerPropId && (() => {
        const targetProp = mapProps.find(p => p.id === openContainerPropId);
        if (!targetProp) return null;
        const meta = VTT_PROP_MAP.get(targetProp.kind) || VTT_PROP_TYPES[0];
        return (
          <Suspense fallback={null}>
            <VttContainerModal
              prop={targetProp}
              meta={meta}
              isDm={!playerPreview}
              activeCreature={playerPreview ? (playerCreatures.find(p => p.id === previewPlayerId) || playerCreatures[0] || null) : null}
              playerCreatures={playerCreatures}
              onUpdateCreature={onUpdateCreature}
              onAddPartyCoins={onAddPartyCoins}
              onSaveContents={(patch) => {
                updateMapProps(cur => cur.map(p => (p.id === targetProp.id ? { ...p, ...patch } : p)));
              }}
              onClose={() => setOpenContainerPropId(null)}
            />
          </Suspense>
        );
      })()}
    </div>
  );
}

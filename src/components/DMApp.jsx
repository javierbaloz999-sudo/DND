import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { useCombatLogic } from '../hooks/useCombatLogic.js';
import { useSyncSession } from '../hooks/useSyncSession.js';
import { usePartyTreasury } from '../hooks/usePartyTreasury.js';
import { PLAYER_EDITABLE_FIELDS } from '../firebase/sessionService.js';
import ConcentrationModal from './ConcentrationModal.jsx';
import ActionToast from './ActionToast.jsx';
import DiceTray from './DiceTray.jsx';
import Header from './Header.jsx';
import CommandPaletteModal from './CommandPaletteModal.jsx';
import Sidebar from './Sidebar.jsx';
import CombatList from './CombatList.jsx';
import { DMRequestsInboxModal } from './PlayerRequestModal.jsx';
import RollLog from './RollLog.jsx';
import MerchantShopModal, { buildBuyerPurchasePatch } from './MerchantShopModal.jsx';
import VttInventoryModal from './vtt/VttInventoryModal.jsx';
import { getCreatureForSaleItems, getUnifiedCreatureItems, buildDecrementStockPatch } from '../utils/merchantInventory.js';
import { recordShopSale } from '../utils/shopSalesLog.js';
import { parseCopperPrice } from '../utils/haggleUtils.js';

// Lazy-loaded tabs, inspector & heavy modals (loaded on demand)
const CreatureInspector  = lazy(() => import('./CreatureInspector.jsx'));
const NPCTracker         = lazy(() => import('./NPCTracker.jsx'));
const ModulesManager     = lazy(() => import('./modules/ModulesManager.jsx'));
const PartyTreasuryModal = lazy(() => import('./PartyTreasuryModal.jsx'));
const ShopModal          = lazy(() => import('./ShopModal.jsx'));
const TacticalMapModal   = lazy(() => import('./TacticalMapModal.jsx'));
const MusicPlayerPanel   = lazy(() => import('./MusicPlayerPanel.jsx'));
const TokenPrintModal    = lazy(() => import('./TokenPrintModal.jsx'));
const CharacterSheetExportModal = lazy(() => import('./CharacterSheetExportModal.jsx'));
const EncounterGeneratorModal = lazy(() => import('./EncounterGeneratorModal.jsx'));
const TabletopSessionDrawer   = lazy(() => import('./TabletopSessionDrawer.jsx'));
const TabletopCombatPickerModal = lazy(() => import('./TabletopCombatPickerModal.jsx'));
const AddCreatureModal        = lazy(() => import('./AddCreatureModal.jsx'));
const DmScreenModal           = lazy(() => import('./DmScreenModal.jsx'));
const AoeSaveModal            = lazy(() => import('./AoeSaveModal.jsx'));

function PanelFallback({ label = 'Cargando…' }) {
  return (
    <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#8b6914] gap-2">
      <i className="ph-bold ph-circle-notch animate-spin text-base" />
      <span className="font-cinzel">{label}</span>
    </div>
  );
}

export default function DMApp({ isDark, onToggleTheme }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [tabletopAddOpen, setTabletopAddOpen] = useState(false);
  const [tabletopPickerOpen, setTabletopPickerOpen] = useState(false);
  const [tabletopScriptOpen, setTabletopScriptOpen] = useState(() => {
    try { return localStorage.getItem('dndTracker_TabletopScriptOpen') === 'true'; } catch { return false; }
  });
  const toggleTabletopScript = () => {
    setTabletopScriptOpen(v => {
      const next = !v;
      try { localStorage.setItem('dndTracker_TabletopScriptOpen', String(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const [activeView, setActiveView] = useState('modules');
  const [localRollLog, setLocalRollLog] = useState([]);
  const [selectedCreatureId, setSelectedCreatureId] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('combate');
  const [followTurn, setFollowTurn] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dndTracker_FollowTurn') || 'true'); } catch { return true; }
  });
  const [treasuryOpen, setTreasuryOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return Boolean(p.get('code') && !p.get('session'));
    } catch {
      return false;
    }
  });
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [tacticalMapMounted, setTacticalMapMounted] = useState(false);
  const [tacticalMapState, setTacticalMapState] = useState({ mapId: null, resource: null, sessionId: null, sceneId: null, autoPlaceNonce: 0, openNonce: 0 });
  const [shopState, setShopState] = useState({ open: false, attitude: 2, merchantName: '' });
  const [merchantShopState, setMerchantShopState] = useState(null); // { creatureId, asPlayerId?: string }
  const [vttInventoryState, setVttInventoryState] = useState(null); // { creatureId, tab: 'bag' | 'purse', isPlayerView?: bool }
  const [tokenPrintOpen, setTokenPrintOpen] = useState(false);
  const [sheetExportOpen, setSheetExportOpen] = useState(false);
  const [encounterGeneratorOpen, setEncounterGeneratorOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [dmScreenOpen, setDmScreenOpen] = useState(false);
  const [aoeModalState, setAoeModalState] = useState(null); // { creatures } | null
  const [playerSheetCreatureId, setPlayerSheetCreatureId] = useState(null);
  const [playerSheetTab, setPlayerSheetTab] = useState('combate');

  const openTacticalMap = useCallback((opts = null) => {
    setTacticalMapMounted(true);
    if (opts && (opts.mapId || opts.resource || opts.autoPlaceNonce || opts.sessionId || opts.sceneId)) {
      setTacticalMapState(prev => ({
        mapId: opts.mapId || opts.resource?.id || prev.mapId || null,
        resource: opts.resource || null,
        sessionId: opts.sessionId || prev.sessionId || null,
        sceneId: opts.sceneId || null,
        autoPlaceNonce: opts.autoPlaceNonce || 0,
        openNonce: Date.now(),
      }));
    }
    setActiveView('map');
  }, []);

  const handleViewChange = useCallback((nextView) => {
    if (nextView === 'map') setTacticalMapMounted(true);
    setActiveView(nextView);
  }, []);

  // Global shortcuts: Ctrl+K (Command Palette) & 'M' (jump to VTT from other tabs; inside VTT, 'M' toggles Structure tree)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(v => !v);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.key.toLowerCase() === 'm' && activeView !== 'map') {
        e.preventDefault();
        setTacticalMapMounted(true);
        setActiveView('map');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView]);

  const openShop = (attitude = 2, merchantName = '') => {
    setShopState({ open: true, attitude, merchantName: merchantName || '' });
  };

  const historySyncCallbackRef = useRef(null);
  const handleHistoryRestored = useCallback(() => {
    historySyncCallbackRef.current?.();
  }, []);

  const combat = useCombatLogic({
    shortcutsEnabled: activeView === 'combat' || activeView === 'tabletop',
    onHistoryRestored: handleHistoryRestored,
  });
  const party = usePartyTreasury();

  // Clear selection if the inspected creature was removed
  const selectedCreature = combat.creatures.find(c => c.id === selectedCreatureId) || null;
  useEffect(() => {
    if (selectedCreatureId && !selectedCreature) {
      setSelectedCreatureId(null);
    }
  }, [selectedCreatureId, selectedCreature]);

  const handleSelectCreature = (creatureId, tab = null) => {
    if (tab) {
      setSelectedCreatureId(creatureId);
      setInspectorTab(tab);
      return;
    }
    setSelectedCreatureId(creatureId);
  };

  const combatCreaturesRef = useRef([]);
  combatCreaturesRef.current = combat.creatures;
  const turnIndexRef = useRef(combat.turnIndex);
  turnIndexRef.current = combat.turnIndex;
  const nextTurnRef = useRef(combat.nextTurn);
  nextTurnRef.current = combat.nextTurn;
  const syncRef = useRef(null);
  const handleCreatureUpdateRef = useRef(null);
  const queueAllEditablePlayersSyncRef = useRef(null);

  const sync = useSyncSession(
    combat.creatures,
    combat.round,
    combat.turnIndex,
    {
      onRemoteCreatureUpdate: (id, fields) => combat.updateCreature(id, fields),
      onRemoteEndTurn: (entry) => {
        if (!entry?.creatureId) return;
        const tIdx = turnIndexRef.current;
        if (tIdx < 0) return;
        const activeC = combatCreaturesRef.current[tIdx];
        if (!activeC) return;
        const actorC = combatCreaturesRef.current.find(c => c.id === entry.creatureId);
        const matchesTurn = activeC.id === entry.creatureId
          || (Boolean(activeC.groupId) && actorC?.groupId === activeC.groupId);
        if (matchesTurn) {
          queueAllEditablePlayersSyncRef.current?.(['conditions', 'conditionDurations', 'concentrationSpell', 'classResources']);
          nextTurnRef.current?.();
        }
      },
      onRemoteMerchantPurchase: (entry) => {
        if (!entry?.merchantId || !entry?.itemId) return;
        const merchant = combatCreaturesRef.current.find(c => c.id === entry.merchantId);
        if (!merchant) return;
        const patch = buildDecrementStockPatch(merchant, entry.itemId, entry.qty || 1);
        const qtyNum = Math.max(1, Number(entry.qty) || 1);
        const totalCp = parseCopperPrice(entry.priceStr || '');
        recordShopSale({
          itemName: entry.itemName || 'Objeto',
          qty: qtyNum,
          unitCp: Math.round(totalCp / qtyNum),
          totalCp,
          buyerName: entry.name || 'PJ',
          merchantName: entry.merchantName || merchant.name || 'Mercader',
          category: '',
          isFree: totalCp === 0,
          isCustomPrice: false,
          source: 'merchant',
        });
        if (patch) {
          combat.updateCreature(merchant.id, patch);
          const curSync = syncRef.current;
          if (curSync?.active && curSync?.activeMerchantShop?.merchantId === merchant.id) {
            const updatedMerchant = { ...merchant, ...patch };
            const nextForSale = getCreatureForSaleItems(updatedMerchant);
            const nextShopItems = nextForSale.length > 0 ? nextForSale : getUnifiedCreatureItems(updatedMerchant);
            curSync.publishMerchantShop?.({
              ...curSync.activeMerchantShop,
              items: nextShopItems,
            });
          }
        }
      },
    }
  );
  syncRef.current = sync;

  // Global event listeners for BG3 merchant shop & VTT quick inventory/purse modal
  useEffect(() => {
    const onOpenMerchant = (e) => {
      const cid = e?.detail?.creatureId;
      const asPlayerId = e?.detail?.asPlayerId || null;
      if (cid) setMerchantShopState({ creatureId: cid, asPlayerId });
    };
    const onOpenVttInv = (e) => {
      const cid = e?.detail?.creatureId;
      const tab = e?.detail?.tab === 'purse' ? 'purse' : 'bag';
      const isPlayerView = Boolean(e?.detail?.isPlayerView);
      if (cid) setVttInventoryState({ creatureId: cid, tab, isPlayerView });
    };
    const onAutoAssignTokens = () => {
      combat.autoAssignMissingTokens?.();
    };
    const onSetConcentration = (e) => {
      const cid = e?.detail?.creatureId;
      const sName = e?.detail?.spellName || '';
      if (!cid) return;
      const target = combatCreaturesRef.current.find(c => c.id === cid);
      if (!target) return;
      const conds = Array.isArray(target.conditions) ? target.conditions : [];
      const nextConds = conds.includes('Concentración') ? conds : [...conds, 'Concentración'];
      handleCreatureUpdateRef.current?.(cid, { conditions: nextConds, concentrationSpell: sName });
    };
    window.addEventListener('dnd-open-merchant-shop', onOpenMerchant);
    window.addEventListener('dnd-open-vtt-inventory', onOpenVttInv);
    window.addEventListener('dnd-auto-assign-tokens', onAutoAssignTokens);
    window.addEventListener('dnd-set-concentration', onSetConcentration);
    return () => {
      window.removeEventListener('dnd-open-merchant-shop', onOpenMerchant);
      window.removeEventListener('dnd-open-vtt-inventory', onOpenVttInv);
      window.removeEventListener('dnd-auto-assign-tokens', onAutoAssignTokens);
      window.removeEventListener('dnd-set-concentration', onSetConcentration);
    };
  }, [combat.autoAssignMissingTokens]);

  useEffect(() => {
    try { localStorage.setItem('dndTracker_FollowTurn', JSON.stringify(followTurn)); } catch {}
  }, [followTurn]);

  // Auto-follow active turn creature in Inspector when enabled
  useEffect(() => {
    if (!followTurn || combat.viewMode !== 'combat' || combat.turnIndex < 0) return;
    const active = combat.creatures[combat.turnIndex];
    if (active && (selectedCreatureId || activeView === 'tabletop' || activeView === 'combat')) {
      setSelectedCreatureId(active.id);
    }
  }, [followTurn, combat.viewMode, combat.turnIndex, activeView]); // eslint-disable-line react-hooks/exhaustive-deps

  // Secret DM-only check metadata (DC, consequences, autoExecute) kept strictly out of Firestore
  const dmCheckMetaRef = useRef(null);
  if (dmCheckMetaRef.current === null) {
    try {
      const parsed = JSON.parse(localStorage.getItem('dndTracker_DmCheckMeta') || '{}');
      dmCheckMetaRef.current = (parsed && typeof parsed === 'object') ? parsed : {};
    } catch {
      dmCheckMetaRef.current = {};
    }
  }

  const persistDmCheckMeta = useCallback(() => {
    try {
      const entries = Object.entries(dmCheckMetaRef.current || {});
      const trimmed = entries.length > 120 ? entries.slice(-120) : entries;
      const obj = Object.fromEntries(trimmed);
      dmCheckMetaRef.current = obj;
      localStorage.setItem('dndTracker_DmCheckMeta', JSON.stringify(obj));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Listen for DM dice rolls — add to local log and Firebase (when session active & not secret)
  useEffect(() => {
    const handler = (e) => {
      const { total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll, secret, skipLog } = e.detail || {};
      if (skipLog) return;
      const entry = { name: 'DM', total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll, secret: Boolean(secret) };
      setLocalRollLog(prev => [...prev, entry].slice(-100));
      if (sync.active && !secret) sync.appendRoll(entry);
    };
    window.addEventListener('dnd-roll-result', handler);
    return () => window.removeEventListener('dnd-roll-result', handler);
  }, [sync.active, sync.appendRoll]);

  // Merge: when session active include DM secret/dmOnly entries locally alongside Firebase entries
  // and re-hydrate secret check metadata (dc, dmEffects, autoExecute) from DM-only storage
  const rollLog = useMemo(() => {
    const combined = sync.active
      ? [...sync.rollLog, ...localRollLog.filter(r => r.secret || r.dmOnly)].sort((a, b) => (a.ts || 0) - (b.ts || 0))
      : localRollLog;
    const metaMap = dmCheckMetaRef.current || {};
    return combined.map(item => {
      if (!item || (item.kind !== 'check_request' && item.kind !== 'check_result' && item.kind !== 'save_request' && item.kind !== 'save_result')) return item;
      const meta = item.requestId ? metaMap[item.requestId] : null;
      if (!meta) return item;
      return {
        ...item,
        dc: item.dc || meta.dc || 0,
        dmEffects: item.dmEffects || meta.dmEffects || null,
        autoExecute: item.autoExecute !== undefined ? item.autoExecute : (meta.autoExecute !== false),
      };
    });
  }, [sync.active, sync.rollLog, localRollLog]);

  const handleSendLogEntry = useCallback((entry) => {
    const normalized = {
      ...entry,
      secret: Boolean(entry.secret || entry.dmOnly),
      dmOnly: Boolean(entry.dmOnly || entry.secret),
      ts: entry.ts || Date.now(),
    };
    if ((normalized.kind === 'check_request' || normalized.kind === 'save_request') && normalized.requestId) {
      dmCheckMetaRef.current[normalized.requestId] = {
        dc: Number(normalized.dc) || 0,
        dmEffects: normalized.dmEffects || null,
        autoExecute: normalized.autoExecute !== false,
      };
      persistDmCheckMeta();
    }
    setLocalRollLog(prev => [...prev, normalized].slice(-120));
    if (sync.active && !normalized.dmOnly) {
      if (normalized.kind === 'check_request' || normalized.kind === 'check_result') {
        const publicCopy = { ...normalized };
        delete publicCopy.dc;
        delete publicCopy.dmEffects;
        sync.appendRoll(publicCopy);
      } else if (normalized.kind === 'save_request' || normalized.kind === 'save_result') {
        const publicCopy = { ...normalized };
        if (publicCopy.saveType !== 'death') delete publicCopy.dc;
        delete publicCopy.dmEffects;
        sync.appendRoll(publicCopy);
      } else {
        sync.appendRoll(normalized);
      }
    }
  }, [sync.active, sync.appendRoll, persistDmCheckMeta]);

  const handleClearRolls = () => {
    setLocalRollLog([]);
    if (sync.active) sync.clearRolls();
  };

  // When DM gives a shop item to a player creature, push it directly to Firebase
  // because 'items' is in PLAYER_EDITABLE_FIELDS and the bulk sync skips it.
  const handleGiveItemToPlayer = (creatureId, itemObj) => {
    if (sync.active && sync.permissions[creatureId]) {
      const creature = combat.creatures.find(c => c.id === creatureId);
      if (creature) {
        const existing = (creature.items || []).find(it => it.name === itemObj.name);
        const nextItems = existing
          ? (creature.items || []).map(it =>
              it.id === existing.id ? { ...it, quantity: it.quantity + itemObj.quantity } : it
            )
          : [...(creature.items || []), itemObj];
        sync.immediateHpSync(creatureId, { items: nextItems });
      }
    }
    combat.addItemToCreature(creatureId, itemObj);
  };

  // Queue DM edits on PLAYER_EDITABLE_FIELDS so they flush to Firestore right after
  // combat.creatures commits (bypasses debounced bulk sync which skips editable fields).
  const pendingDmSyncRef = useRef(new Map());
  const queuePlayerSync = (id, fields) => {
    if (!sync.active || !sync.permissions[id]) return;
    const set = pendingDmSyncRef.current.get(id) || new Set();
    fields.forEach(f => set.add(f));
    pendingDmSyncRef.current.set(id, set);
  };
  const queueAllEditablePlayersSync = (fields) => {
    if (!sync.active) return;
    Object.entries(sync.permissions).forEach(([id, canEd]) => {
      if (canEd) queuePlayerSync(id, fields);
    });
  };
  queueAllEditablePlayersSyncRef.current = queueAllEditablePlayersSync;

  const REST_SYNC_FIELDS = [
    'currentHp', 'tempHp', 'deathSaves', 'conditions', 'concentrationSpell',
    'conditionDurations', 'exhaustionLevel', 'classResources', 'spellSlotsUsed',
    'hitDiceCurrent', 'heroicInspiration',
  ];

  historySyncCallbackRef.current = () => {
    queueAllEditablePlayersSync(REST_SYNC_FIELDS);
  };

  useEffect(() => {
    if (!sync.active || pendingDmSyncRef.current.size === 0) return;
    const entries = [...pendingDmSyncRef.current.entries()];
    pendingDmSyncRef.current.clear();
    entries.forEach(([id, fieldSet]) => {
      if (!sync.permissions[id]) return;
      const creature = combat.creatures.find(c => c.id === id);
      if (!creature) return;
      const payload = {};
      fieldSet.forEach(f => {
        if (creature[f] !== undefined) payload[f] = creature[f];
      });
      if (Object.keys(payload).length > 0) {
        sync.immediateHpSync(id, payload);
      }
    });
  }, [combat.creatures, sync.active, sync.permissions, sync.immediateHpSync]);

  // For editable player creatures, ANY change to PLAYER_EDITABLE_FIELDS must bypass
  // the bulk sync and push immediately to Firestore.
  const handleCreatureUpdate = (id, fields) => {
    combat.updateCreature(id, fields);
    if (sync.active && sync.permissions[id]) {
      const editableUpdate = Object.fromEntries(
        Object.entries(fields).filter(([k]) => PLAYER_EDITABLE_FIELDS.includes(k))
      );
      if (Object.keys(editableUpdate).length > 0) {
        sync.immediateHpSync(id, editableUpdate);
      }
    }
  };
  handleCreatureUpdateRef.current = handleCreatureUpdate;

  // For editable player creatures, DM condition changes must bypass the bulk sync
  const handleToggleCondition = (id, cond) => {
    combat.toggleCondition(id, cond);
    if (sync.active && sync.permissions[id]) {
      const creature = combat.creatures.find(c => c.id === id);
      if (creature) {
        const INCAP_CONDS = ['Incapacitado', 'Aturdido', 'Paralizado', 'Petrificado', 'Inconsciente'];
        const a = creature.conditions || [];
        const removing = a.includes(cond);
        let next = removing ? a.filter(x => x !== cond) : [...a, cond];
        const patch = { conditions: next };
        let nextDurations = creature.conditionDurations ? { ...creature.conditionDurations } : null;
        let durationsChanged = false;
        if (removing && cond === 'Concentración') {
          patch.concentrationSpell = '';
        }
        if (removing && nextDurations && Object.prototype.hasOwnProperty.call(nextDurations, cond)) {
          delete nextDurations[cond];
          durationsChanged = true;
        }
        if (!removing && INCAP_CONDS.includes(cond) && next.includes('Concentración')) {
          next = next.filter(x => x !== 'Concentración');
          patch.conditions = next;
          patch.concentrationSpell = '';
          if (nextDurations && Object.prototype.hasOwnProperty.call(nextDurations, 'Concentración')) {
            delete nextDurations['Concentración'];
            durationsChanged = true;
          }
        }
        if (durationsChanged) patch.conditionDurations = nextDurations;
        sync.immediateHpSync(id, patch);
      }
    }
  };

  // For editable player creatures, DM HP/damage changes must bypass the bulk sync
  const handleApplyHpChange = (id, isDamage, amount) => {
    const parsed = parseInt(amount, 10);
    if (isNaN(parsed) || parsed <= 0) return;

    if (sync.active && sync.permissions[id]) {
      const c = combat.creatures.find(x => x.id === id);
      if (c) {
        let hp = c.currentHp, tmp = c.tempHp || 0;
        if (isDamage) {
          const abs = Math.min(tmp, parsed);
          tmp = tmp - abs;
          hp  = Math.max(0, hp - (parsed - abs));
        } else {
          hp = Math.min(c.maxHp, hp + parsed);
        }
        const ds = (hp > 0 && c.type === 'player') ? { successes: 0, failures: 0 } : c.deathSaves;
        let newConditions = [...(c.conditions || [])];
        let brokeConc = false;
        if (isDamage && hp === 0 && newConditions.includes('Concentración')) {
          newConditions = newConditions.filter(cond => cond !== 'Concentración');
          brokeConc = true;
        }
        if (c.type === 'player') {
          if (c.currentHp > 0 && hp === 0 && !newConditions.includes('Inconsciente')) {
            newConditions = [...newConditions, 'Inconsciente'];
          } else if (c.currentHp === 0 && hp > 0) {
            newConditions = newConditions.filter(cond => cond !== 'Inconsciente');
          }
        }
        sync.immediateHpSync(id, {
          currentHp: hp,
          tempHp: tmp,
          deathSaves: ds,
          conditions: newConditions,
          ...(brokeConc ? { concentrationSpell: '' } : {}),
        });
      }
    }
    combat.applyHpChange(id, isDamage, parsed);
  };

  const activeTurnCreature = combat.creatures[combat.turnIndex] || null;
  const selectedIsTurn = Boolean(
    selectedCreature && activeTurnCreature && (
      activeTurnCreature.id === selectedCreature.id ||
      (selectedCreature.groupId && activeTurnCreature.groupId === selectedCreature.groupId)
    )
  );

  const handleLaunchEncounterToCombat = useCallback((encounter, { openMap = false, clearPrevEnemies = false } = {}) => {
    if (!encounter) return;
    if (clearPrevEnemies) {
      combat.clearNPCs();
    }
    const rows = (encounter.enemies || []).filter(e => (e?.name || '').trim());
    const built = [];
    for (const row of rows) {
      const count = Math.max(1, Math.min(30, parseInt(row.count, 10) || 1));
      const hp = Math.max(1, parseInt(row.hp, 10) || 10);
      const ac = Math.max(1, parseInt(row.ac, 10) || 12);
      const baseName = row.name.trim();
      const groupId = count > 1 ? `grp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : null;
      for (let i = 0; i < count; i++) {
        built.push({
          name: count > 1 ? `${baseName} ${i + 1}` : baseName,
          type: 'enemy',
          maxHp: hp,
          currentHp: hp,
          ac,
          inCombat: true,
          ...(groupId ? { groupId, groupName: baseName } : {}),
        });
      }
    }
    if (built.length > 0) {
      combat.importEncounterCreatures(built, { mode: 'append' });
    }
    if (openMap && encounter.linkedMapId) {
      openTacticalMap({ mapId: encounter.linkedMapId, autoPlaceNonce: Date.now() });
    } else {
      setActiveView('tabletop');
    }
  }, [combat, openTacticalMap]);

  const handleSendNpcToCombat = (npc) => {
    const descParts = [];
    if (npc.tags) descParts.push(`Rol / Raza: ${npc.tags}`);
    if (npc.voiceRef) descParts.push(`Voz: ${npc.voiceRef}`);
    if (npc.notes) descParts.push(npc.notes);
    combat.handleAddCreature({
      name: npc.name,
      type: npc.attitude === 0 ? 'enemy' : 'neutral',
      hp: 10,
      ac: 10,
      actionDescription: descParts.join('\n'),
      token: npc.token || '',
      tokenFrame: npc.tokenFrame || 'auto',
      tokenMode: npc.tokenMode || 'circle',
    });
  };

  const players = combat.creatures.filter(c => c.type === 'player');

  const pendingRequestsCount = (sync.playerRequests || []).filter(r => r.status === 'pending').length;

  const handleApprovePlayerRequest = async (req) => {
    if (!req) return;
    if (req.kind === 'item' && req.payload?.name) {
      queuePlayerSync(req.creatureId, ['items']);
      combat.addItemToCreature(req.creatureId, {
        name: req.payload.name,
        quantity: Math.max(1, parseInt(req.payload.quantity, 10) || 1),
        description: req.payload.description || '',
        value: 0,
        weight: 0,
      });
    } else if (req.kind === 'spell' && req.payload?.spellName) {
      queuePlayerSync(req.creatureId, ['spells']);
      combat.addSpell(req.creatureId, req.payload.spellName);
    } else if (req.kind === 'rest') {
      queuePlayerSync(req.creatureId, REST_SYNC_FIELDS);
      combat.applyRest(req.creatureId, req.payload?.restType || 'short');
    }
    await sync.resolveRequest(req.id, 'approved');
    if (req.creatureId) {
      handleSendLogEntry({
        id: `reqres_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'chat',
        name: 'DM',
        targetCreatureIds: [req.creatureId],
        targetNames: [req.creatureName || 'Jugador'],
        text: `✅ Solicitud aprobada: **${req.title || req.kind}**.`,
        ts: Date.now(),
      });
    }
  };

  const handleRejectPlayerRequest = async (req) => {
    if (!req) return;
    await sync.resolveRequest(req.id, 'rejected');
    if (req.creatureId) {
      handleSendLogEntry({
        id: `reqres_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'chat',
        name: 'DM',
        targetCreatureIds: [req.creatureId],
        targetNames: [req.creatureName || 'Jugador'],
        text: `❌ Solicitud rechazada: **${req.title || req.kind}**.`,
        ts: Date.now(),
      });
    }
  };

  const prepRosterView = (
    <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:flex-row gap-4 w-full min-h-[420px]">
      <CombatList
        creatures={combat.creatures}
        turnIndex={combat.turnIndex}
        nextCreatureIndex={combat.nextCreatureIndex}
        hpFlash={combat.hpFlash}
        viewMode={combat.viewMode}
        selectedCreatureId={selectedCreature?.id || null}
        selectedTab={inspectorTab}
        onSelectCreature={handleSelectCreature}
        onExitCombat={combat.exitCombat}
        onToggleInCombat={combat.toggleInCombat}
        onUpdate={handleCreatureUpdate}
        onRemove={combat.removeCreature}
        onDuplicate={combat.duplicateCreature}
        onAddMemberToGroup={combat.addMemberToGroup}
        onRemoveGroup={combat.removeGroup}
        onUpdateGroupInitiative={combat.updateGroupInitiative}
        onUpdateGroupName={combat.updateGroupName}
        onToggleGroupInCombat={combat.toggleGroupInCombat}
        onReorderPrepItems={combat.reorderPrepItems}
        onLinkCreatures={combat.linkCreaturesIntoGroup}
        onUnlinkGroup={combat.unlinkGroup}
        onUnlinkCreatureFromGroup={combat.unlinkCreatureFromGroup}
        onRestoreAllHp={() => {
          queueAllEditablePlayersSync(['currentHp', 'tempHp', 'deathSaves', 'conditions']);
          combat.restoreAllHp();
        }}
        onPartyRest={(restType) => {
          queueAllEditablePlayersSync(REST_SYNC_FIELDS);
          combat.applyPartyRest(restType);
        }}
        skipDefeated={combat.skipDefeated}
        onToggleSkipDefeated={() => combat.setSkipDefeated(v => !v)}
        followTurn={followTurn}
        onToggleFollowTurn={() => setFollowTurn(v => !v)}
        onApplyHpChange={handleApplyHpChange}
        onToggleCondition={handleToggleCondition}
        onToggleResistance={combat.toggleResistance}
        onToggleImmunity={combat.toggleImmunity}
        onToggleVulnerability={combat.toggleVulnerability}
        onToggleDeathSave={(id, kind, index) => {
          queuePlayerSync(id, ['deathSaves', 'currentHp', 'conditions']);
          combat.toggleDeathSave(id, kind, index);
        }}
        onToggleBossStat={combat.toggleBossStat}
        onOpenAoeModal={(list, cfg = null) => setAoeModalState({ creatures: list || combat.creatures.filter(c => c.inCombat !== false), initialSelectedIds: list ? list.map(c => c.id) : null, initialConfig: cfg, isPlayerView: Boolean(cfg?.isPlayerView) })}
        partyTreasury={party.treasury}
        onTransferPartyToPlayer={party.transferPartyToPlayer}
        onTransferPlayerToParty={party.transferPlayerToParty}
      />

      {selectedCreature && (
        <Suspense fallback={<PanelFallback label="Abriendo ficha…" />}>
          <CreatureInspector
            creature={selectedCreature}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            onClose={() => setSelectedCreatureId(null)}
            isTurn={selectedIsTurn}
            viewMode={combat.viewMode}
            onUpdate={handleCreatureUpdate}
            onToggleResistance={combat.toggleResistance}
            onToggleImmunity={combat.toggleImmunity}
            onToggleVulnerability={combat.toggleVulnerability}
            onToggleArmorProf={(id, val) => { queuePlayerSync(id, ['armorProf']); combat.toggleArmorProf(id, val); }}
            onToggleWeaponProf={(id, val) => { queuePlayerSync(id, ['weaponProf']); combat.toggleWeaponProf(id, val); }}
            onUpdateStat={(id, stat, val) => { queuePlayerSync(id, ['stats']); combat.updateStat(id, stat, val); }}
            onUpdateWeapon={(id, idx, f, v) => { queuePlayerSync(id, ['weapons']); combat.updateWeapon(id, idx, f, v); }}
            onAddWeapon={(id, w) => { queuePlayerSync(id, ['weapons']); combat.addWeapon(id, w); }}
            onRemoveWeapon={(id, idx) => { queuePlayerSync(id, ['weapons']); combat.removeWeapon(id, idx); }}
            onAddSpell={(id, sp) => { queuePlayerSync(id, ['spells']); combat.addSpell(id, sp); }}
            onAddSpells={(id, sps) => { queuePlayerSync(id, ['spells']); combat.addSpells(id, sps); }}
            onRemoveSpell={(id, sp) => { queuePlayerSync(id, ['spells', 'preparedSpells']); combat.removeSpell(id, sp); }}
            onSetCharacterClass={(id, cls) => { queuePlayerSync(id, ['classResources', 'savingThrowProfs', 'armorProf', 'weaponProf', 'spellcastingAbility']); combat.setCharacterClass(id, cls); }}
            onSetCreatureLevel={(id, lv) => { queuePlayerSync(id, ['classResources', 'profBonus']); combat.setCreatureLevel(id, lv); }}
            onUpdateClassResource={(id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResource(id, name, val); }}
            onUpdateClassResourceMax={(id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResourceMax(id, name, val); }}
            onSyncClassResources={(id) => { queuePlayerSync(id, ['classResources']); combat.syncClassResources(id); }}
            onCleanEmptyWeapons={(id) => { queuePlayerSync(id, ['weapons']); combat.cleanEmptyWeapons(id); }}
            allCreatures={combat.creatures}
            onSummonCompanion={combat.summonCompanion}
            onDismissCompanion={combat.dismissCompanion}
            onSetConditionDuration={(id, cond, rounds) => { queuePlayerSync(id, ['conditions', 'conditionDurations']); combat.setConditionDuration(id, cond, rounds); }}
            onApplyRest={(id, restType) => { queuePlayerSync(id, REST_SYNC_FIELDS); combat.applyRest(id, restType); }}
            onToggleSavingThrowProf={(id, stat) => { queuePlayerSync(id, ['savingThrowProfs']); combat.toggleSavingThrowProf(id, stat); }}
            onToggleSkillProf={(id, skill) => { queuePlayerSync(id, ['skillProfs']); combat.toggleSkillProf(id, skill); }}
            onAddItem={(id, item) => { queuePlayerSync(id, ['items']); combat.addItem(id, item); }}
            onRemoveItem={(id, itemId) => { queuePlayerSync(id, ['items']); combat.removeItem(id, itemId); }}
            onUpdateItem={(id, itemId, f, v) => { queuePlayerSync(id, ['items']); combat.updateItem(id, itemId, f, v); }}
            onAddNote={(id) => { queuePlayerSync(id, ['notes']); combat.addNote(id); }}
            onRemoveNote={(id, noteId) => { queuePlayerSync(id, ['notes']); combat.removeNote(id, noteId); }}
            onUpdateNote={(id, noteId, txt) => { queuePlayerSync(id, ['notes']); combat.updateNote(id, noteId, txt); }}
          />
        </Suspense>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col selection:bg-[#8b6914]/30">

      <DiceTray defaultRightOffset={activeView === 'map' ? 356 : 16} />
      {activeView !== 'map' && (
        <RollLog entries={rollLog} onClear={handleClearRolls} />
      )}
      <ActionToast
        toast={combat.actionToast}
        onUndo={combat.undo}
        onDismiss={combat.dismissToast}
      />

      <ConcentrationModal
        concCheck={combat.concCheck}
        queueCount={(combat.concCheckQueue || []).length}
        rollLog={rollLog}
        onSendLogEntry={handleSendLogEntry}
        onBreakConcentration={(creatureId) => {
          const target = combat.creatures.find(c => c.id === creatureId);
          if (target && (target.conditions || []).includes('Concentración')) {
            handleToggleCondition(creatureId, 'Concentración');
          }
        }}
        onClose={() => combat.setConcCheck(null)}
      />

      {treasuryOpen && (
        <Suspense fallback={null}>
          <PartyTreasuryModal
            isOpen={treasuryOpen}
            onClose={() => setTreasuryOpen(false)}
            treasury={party.treasury}
            players={players}
            onAddPartyCoins={party.addPartyCoins}
            onSpendPartyCoins={party.spendPartyCoins}
            onSetPartyCoinDirect={party.setPartyCoinDirect}
            onTransferPartyToPlayer={party.transferPartyToPlayer}
            onTransferPlayerToParty={party.transferPlayerToParty}
            onTransferBetweenPlayers={party.transferBetweenPlayers}
            onConsolidatePartyCoins={party.consolidatePartyCoins}
            onConvertPartyElectrum={party.convertPartyElectrum}
            onSplitCoinsAmongPlayers={party.splitCoinsAmongPlayers}
            onAddPartyItem={party.addPartyItem}
            onUpdatePartyItemQty={party.updatePartyItemQty}
            onRemovePartyItem={party.removePartyItem}
            onMovePartyItemToPlayer={party.movePartyItemToPlayer}
            onLogExternalGift={party.logExternalGift}
            onClearLog={party.clearLog}
            onUpdateCreature={handleCreatureUpdate}
            onGiveItemToPlayer={handleGiveItemToPlayer}
          />
        </Suspense>
      )}

      {shopState.open && (
        <Suspense fallback={null}>
          <ShopModal
            onClose={() => setShopState(s => ({ ...s, open: false }))}
            players={players}
            initialAttitude={shopState.attitude}
            merchantName={shopState.merchantName}
            partyTreasury={party.treasury}
            onSpendPartyCoins={party.spendPartyCoins}
            onAddPartyItem={party.addPartyItem}
            onUpdateCreature={handleCreatureUpdate}
            onLogExternalGift={party.logExternalGift}
            onGiveItem={handleGiveItemToPlayer}
          />
        </Suspense>
      )}

      {commandPaletteOpen && (
        <CommandPaletteModal
          creatures={combat.creatures}
          onSelectView={handleViewChange}
          onOpenMap={(mapId) => openTacticalMap({ mapId })}
          onOpenCreature={(cid) => {
            setPlayerSheetCreatureId(cid);
            setPlayerSheetTab('combate');
          }}
          onOpenShop={() => setShopState({ open: true, attitude: 2, merchantName: '' })}
          onOpenTokenPrint={() => setTokenPrintOpen(true)}
          onOpenEncounterGenerator={() => setEncounterGeneratorOpen(true)}
          onToggleMusic={() => setMusicOpen(v => !v)}
          onClose={() => setCommandPaletteOpen(false)}
        />
      )}

      {tokenPrintOpen && (
        <Suspense fallback={null}>
          <TokenPrintModal
            creatures={combat.creatures}
            onClose={() => setTokenPrintOpen(false)}
          />
        </Suspense>
      )}

      {sheetExportOpen && (
        <Suspense fallback={null}>
          <CharacterSheetExportModal
            creature={combat.creatures.find(c => c.type === 'player') || null}
            creatures={combat.creatures.filter(c => c.type === 'player')}
            onClose={() => setSheetExportOpen(false)}
          />
        </Suspense>
      )}

      {encounterGeneratorOpen && (
        <Suspense fallback={null}>
          <EncounterGeneratorModal
            players={players}
            creatures={combat.creatures}
            onUpdateCreature={handleCreatureUpdate}
            onSendLogEntry={handleSendLogEntry}
            onClose={() => setEncounterGeneratorOpen(false)}
          />
        </Suspense>
      )}

      {aoeModalState && (
        <Suspense fallback={null}>
          <AoeSaveModal
            creatures={aoeModalState.creatures || []}
            initialSelectedIds={aoeModalState.initialSelectedIds || null}
            initialConfig={aoeModalState.initialConfig || null}
            isPlayerView={Boolean(aoeModalState.isPlayerView)}
            onApplyHpChange={handleApplyHpChange}
            onToggleCondition={handleToggleCondition}
            onToggleBossStat={combat.toggleBossStat}
            onUpdateClassResource={(id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResource(id, name, val); }}
            rollLog={rollLog}
            onSendLogEntry={handleSendLogEntry}
            onClose={() => setAoeModalState(null)}
          />
        </Suspense>
      )}

      {dmScreenOpen && (
        <Suspense fallback={null}>
          <DmScreenModal
            players={players}
            onPartyRest={(restType) => {
              queueAllEditablePlayersSync(REST_SYNC_FIELDS);
              combat.applyPartyRest(restType);
            }}
            onOpenCreature={(cid) => {
              setPlayerSheetCreatureId(cid);
              setPlayerSheetTab('perfil');
            }}
            onClose={() => setDmScreenOpen(false)}
          />
        </Suspense>
      )}

      {playerSheetCreatureId && (() => {
        const sheetCreature = combat.creatures.find(c => c.id === playerSheetCreatureId) || null;
        if (!sheetCreature) return null;
        const sheetIsTurn = combat.viewMode === 'combat' && activeTurnCreature?.id === sheetCreature.id;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
            onClick={() => setPlayerSheetCreatureId(null)}
          >
            <div
              className="w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden rounded-xl shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <Suspense fallback={<PanelFallback label="Abriendo hoja de personaje…" />}>
                <CreatureInspector
                  creature={sheetCreature}
                  activeTab={playerSheetTab}
                  onTabChange={setPlayerSheetTab}
                  onClose={() => setPlayerSheetCreatureId(null)}
                  isTurn={sheetIsTurn}
                  fullWidth={true}
                  viewMode={combat.viewMode}
                  onUpdate={handleCreatureUpdate}
                  onToggleResistance={combat.toggleResistance}
                  onToggleImmunity={combat.toggleImmunity}
                  onToggleVulnerability={combat.toggleVulnerability}
                  onToggleArmorProf={(id, val) => { queuePlayerSync(id, ['armorProf']); combat.toggleArmorProf(id, val); }}
                  onToggleWeaponProf={(id, val) => { queuePlayerSync(id, ['weaponProf']); combat.toggleWeaponProf(id, val); }}
                  onUpdateStat={(id, stat, val) => { queuePlayerSync(id, ['stats']); combat.updateStat(id, stat, val); }}
                  onUpdateWeapon={(id, idx, f, v) => { queuePlayerSync(id, ['weapons']); combat.updateWeapon(id, idx, f, v); }}
                  onAddWeapon={(id, w) => { queuePlayerSync(id, ['weapons']); combat.addWeapon(id, w); }}
                  onRemoveWeapon={(id, idx) => { queuePlayerSync(id, ['weapons']); combat.removeWeapon(id, idx); }}
                  onAddSpell={(id, sp) => { queuePlayerSync(id, ['spells']); combat.addSpell(id, sp); }}
                  onAddSpells={(id, sps) => { queuePlayerSync(id, ['spells']); combat.addSpells(id, sps); }}
                  onRemoveSpell={(id, sp) => { queuePlayerSync(id, ['spells', 'preparedSpells']); combat.removeSpell(id, sp); }}
                  onSetCharacterClass={(id, cls) => { queuePlayerSync(id, ['classResources', 'savingThrowProfs', 'armorProf', 'weaponProf', 'spellcastingAbility']); combat.setCharacterClass(id, cls); }}
                  onSetCreatureLevel={(id, lv) => { queuePlayerSync(id, ['classResources', 'profBonus']); combat.setCreatureLevel(id, lv); }}
                  onUpdateClassResource={(id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResource(id, name, val); }}
                  onUpdateClassResourceMax={(id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResourceMax(id, name, val); }}
                  onSyncClassResources={(id) => { queuePlayerSync(id, ['classResources']); combat.syncClassResources(id); }}
                  onCleanEmptyWeapons={(id) => { queuePlayerSync(id, ['weapons']); combat.cleanEmptyWeapons(id); }}
                  allCreatures={combat.creatures}
                  onSummonCompanion={combat.summonCompanion}
                  onDismissCompanion={combat.dismissCompanion}
                  onSetConditionDuration={(id, cond, rounds) => { queuePlayerSync(id, ['conditions', 'conditionDurations']); combat.setConditionDuration(id, cond, rounds); }}
                  onApplyRest={(id, restType) => { queuePlayerSync(id, REST_SYNC_FIELDS); combat.applyRest(id, restType); }}
                  onToggleSavingThrowProf={(id, stat) => { queuePlayerSync(id, ['savingThrowProfs']); combat.toggleSavingThrowProf(id, stat); }}
                  onToggleSkillProf={(id, skill) => { queuePlayerSync(id, ['skillProfs']); combat.toggleSkillProf(id, skill); }}
                  onAddItem={(id, item) => { queuePlayerSync(id, ['items']); combat.addItem(id, item); }}
                  onRemoveItem={(id, itemId) => { queuePlayerSync(id, ['items']); combat.removeItem(id, itemId); }}
                  onUpdateItem={(id, itemId, f, v) => { queuePlayerSync(id, ['items']); combat.updateItem(id, itemId, f, v); }}
                  onAddNote={(id) => { queuePlayerSync(id, ['notes']); combat.addNote(id); }}
                  onRemoveNote={(id, noteId) => { queuePlayerSync(id, ['notes']); combat.removeNote(id, noteId); }}
                  onUpdateNote={(id, noteId, txt) => { queuePlayerSync(id, ['notes']); combat.updateNote(id, noteId, txt); }}
                />
              </Suspense>
            </div>
          </div>
        );
      })()}

      {requestsOpen && (
        <DMRequestsInboxModal
          requests={sync.playerRequests || []}
          onApprove={handleApprovePlayerRequest}
          onReject={handleRejectPlayerRequest}
          onDismiss={sync.dismissRequest}
          onClose={() => setRequestsOpen(false)}
        />
      )}

      {tacticalMapMounted && (
        <div className={activeView === 'map' ? 'contents' : 'hidden'} aria-hidden={activeView !== 'map'}>
          <Suspense fallback={null}>
            <TacticalMapModal
              isVisible={activeView === 'map'}
              creatures={combat.creatures}
              round={combat.round}
              turnIndex={combat.turnIndex}
              onNextTurn={() => {
                queueAllEditablePlayersSync(['conditions', 'conditionDurations', 'concentrationSpell', 'classResources']);
                combat.nextTurn();
              }}
              onPrevTurn={combat.prevTurn}
              initialMapId={tacticalMapState.mapId || null}
              initialResource={tacticalMapState.resource || null}
              initialSessionId={tacticalMapState.sessionId || null}
              initialSceneBlockId={tacticalMapState.sceneId || null}
              autoPlaceNonce={tacticalMapState.autoPlaceNonce || 0}
              openNonce={tacticalMapState.openNonce || 0}
              sessionActive={sync.active}
              sessionId={sync.sessionId}
              sessionPlayerUrls={sync.playerUrls}
              sessionSharedResources={sync.sharedResources}
              tacticalBoard={sync.tacticalBoard}
              onPublishBoard={sync.publishBoard}
              onSyncBoardTokens={sync.syncBoardTokens}
              onSyncBoardLayers={sync.syncBoardLayers}
              onSyncBoardPinnedAreas={sync.syncBoardPinnedAreas}
              onSyncBoardWalls={sync.syncBoardWalls}
              onSyncBoardProps={sync.syncBoardProps}
              onSendBoardPing={sync.sendBoardPing}
              onSendBoardVfx={sync.sendBoardVfx}
              onSetBoardSettings={sync.setBoardSettings}
              onStopBoard={sync.stopBoard}
              rollLog={rollLog}
              onSendLogEntry={handleSendLogEntry}
              onClearRolls={handleClearRolls}
              onAddCreature={combat.handleAddCreature}
              onSelectCreature={(id) => { setSelectedCreatureId(id); setInspectorTab('combate'); }}
              combatActions={{
                onApplyHpChange: handleApplyHpChange,
                onToggleCondition: handleToggleCondition,
                onSetConditionDuration: (id, cond, rounds) => { queuePlayerSync(id, ['conditions', 'conditionDurations']); combat.setConditionDuration(id, cond, rounds); },
                onUpdate: handleCreatureUpdate,
                onRemoveCreature: combat.removeCreature,
                onToggleResistance: combat.toggleResistance,
                onToggleImmunity: combat.toggleImmunity,
                onToggleVulnerability: combat.toggleVulnerability,
                onToggleArmorProf: (id, val) => { queuePlayerSync(id, ['armorProf']); combat.toggleArmorProf(id, val); },
                onToggleWeaponProf: (id, val) => { queuePlayerSync(id, ['weaponProf']); combat.toggleWeaponProf(id, val); },
                onUpdateWeapon: (id, idx, f, v) => { queuePlayerSync(id, ['weapons']); combat.updateWeapon(id, idx, f, v); },
                onAddWeapon: (id, w) => { queuePlayerSync(id, ['weapons']); combat.addWeapon(id, w); },
                onRemoveWeapon: (id, idx) => { queuePlayerSync(id, ['weapons']); combat.removeWeapon(id, idx); },
                onAddSpell: (id, sp) => { queuePlayerSync(id, ['spells']); combat.addSpell(id, sp); },
                onAddSpells: (id, sps) => { queuePlayerSync(id, ['spells']); combat.addSpells(id, sps); },
                onRemoveSpell: (id, sp) => { queuePlayerSync(id, ['spells', 'preparedSpells']); combat.removeSpell(id, sp); },
                onSetCharacterClass: (id, cls) => { queuePlayerSync(id, ['classResources', 'savingThrowProfs', 'armorProf', 'weaponProf', 'spellcastingAbility']); combat.setCharacterClass(id, cls); },
                onSetCreatureLevel: (id, lv) => { queuePlayerSync(id, ['classResources', 'profBonus']); combat.setCreatureLevel(id, lv); },
                onUpdateClassResource: (id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResource(id, name, val); },
                onUpdateClassResourceMax: (id, name, val) => { queuePlayerSync(id, ['classResources']); combat.updateClassResourceMax(id, name, val); },
                onSyncClassResources: (id) => { queuePlayerSync(id, ['classResources']); combat.syncClassResources(id); },
                onCleanEmptyWeapons: (id) => { queuePlayerSync(id, ['weapons']); combat.cleanEmptyWeapons(id); },
                allCreatures: combat.creatures,
                onSummonCompanion: combat.summonCompanion,
                onDismissCompanion: combat.dismissCompanion,
                onApplyRest: (id, restType) => { queuePlayerSync(id, REST_SYNC_FIELDS); combat.applyRest(id, restType); },
                onAddItem: (id, item) => { queuePlayerSync(id, ['items']); combat.addItem(id, item); },
                onRemoveItem: (id, itemId) => { queuePlayerSync(id, ['items']); combat.removeItem(id, itemId); },
                onUpdateItem: (id, itemId, f, v) => { queuePlayerSync(id, ['items']); combat.updateItem(id, itemId, f, v); },
                onAddNote: (id) => { queuePlayerSync(id, ['notes']); combat.addNote(id); },
                onRemoveNote: (id, noteId) => { queuePlayerSync(id, ['notes']); combat.removeNote(id, noteId); },
                onUpdateNote: (id, noteId, txt) => { queuePlayerSync(id, ['notes']); combat.updateNote(id, noteId, txt); },
                onLinkGroup: combat.linkCreaturesIntoGroup,
                onUnlinkGroup: combat.unlinkGroup,
                onUnlinkFromGroup: combat.unlinkCreatureFromGroup,
                onUpdateGroupInitiative: combat.updateGroupInitiative,
                onSortInitiative: combat.sortInitiative,
                onApplyInitiatives: combat.applyInitiativeUpdates,
                onReorderCombat: combat.reorderCombatCreatures,
                onStartCombatFromMap: combat.startCombatFromMap,
                onResumeCombat: combat.resumeCombat,
                onExitCombat: combat.exitCombat,
              }}
              onNavigateView={setActiveView}
              onSwitchToCombat={() => setActiveView('modules')}
              onClose={() => setActiveView('modules')}
              partyTreasury={party.treasury}
              onAddPartyCoins={party.addPartyCoins}
              onOpenTreasury={() => setTreasuryOpen(true)}
              onOpenDmScreen={() => setDmScreenOpen(true)}
              onOpenAoeModal={(list, cfg = null) => setAoeModalState({ creatures: list || combat.creatures.filter(c => c.inCombat !== false), initialSelectedIds: list ? list.map(c => c.id) : null, initialConfig: cfg, isPlayerView: Boolean(cfg?.isPlayerView) })}
              onGiveItemToPlayer={handleGiveItemToPlayer}
              onAddPartyItem={party.addPartyItem}
              onSpendPartyCoins={party.spendPartyCoins}
              onUpdateCreature={handleCreatureUpdate}
              musicOpen={musicOpen}
              onToggleMusic={() => setMusicOpen(v => !v)}
            />
          </Suspense>
        </div>
      )}

      <Header
        round={combat.round}
        viewMode={combat.viewMode}
        activeView={activeView}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen(o => !o)}
        onNextTurn={() => {
          queueAllEditablePlayersSync(['conditions', 'conditionDurations', 'concentrationSpell', 'classResources']);
          combat.nextTurn();
        }}
        onPrevTurn={combat.prevTurn}
        onReset={combat.resetCombat}
        onViewChange={handleViewChange}
        tacticalMapLive={Boolean(sync.active && sync.tacticalBoard?.active)}
        sessionActive={sync.active}
        sessionSyncing={sync.syncing}
        onStopSession={sync.stopSession}
        pendingRequestsCount={pendingRequestsCount}
        onOpenRequests={() => setRequestsOpen(true)}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
        musicOpen={musicOpen}
        onToggleMusic={() => setMusicOpen(v => !v)}
        canUndo={combat.canUndo}
        canRedo={combat.canRedo}
        undoLabel={combat.undoLabel}
        redoLabel={combat.redoLabel}
        onUndo={combat.undo}
        onRedo={combat.redo}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenTreasury={() => setTreasuryOpen(true)}
        onOpenDmScreen={() => setDmScreenOpen(true)}
      />

      <main
        className={`flex-grow flex flex-col lg:flex-row w-full mx-auto p-3 lg:px-5 lg:py-3 gap-4 relative min-h-0 lg:h-[calc(100vh-3.5rem)] lg:overflow-hidden ${
          activeView === 'combat' || activeView === 'tabletop' || activeView === 'modules' ? 'max-w-[1760px]' : 'max-w-7xl'
        }`}
      >
        {activeView === 'combat' && (
          <Sidebar
            fullPage={true}
            isOpen={true}
            creatures={combat.creatures}
            round={combat.round}
            turnIndex={combat.turnIndex}
            onAddCreature={combat.handleAddCreature}
            onImportCreatures={combat.importEncounterCreatures}
            onConfigureCombat={combat.startOrReorderCombat}
            onClear={combat.clearNPCs}
            onExport={combat.exportCombat}
            onImport={combat.handleFileUpload}
            fileInputRef={combat.fileInputRef}
            viewMode={combat.viewMode}
            onExitCombat={combat.exitCombat}
            // Session sync props
            sessionActive={sync.active}
            sessionPlayerUrls={sync.playerUrls}
            sessionPermissions={sync.permissions}
            sessionSyncing={sync.syncing}
            onStartSession={sync.startSession}
            onStopSession={sync.stopSession}
            onSetPlayerPermission={sync.setPermission}
            onAddPlayerToSession={sync.addPlayerLink}
            onOpenShop={() => openShop(2, '')}
            onOpenMusic={() => setMusicOpen(v => !v)}
            onOpenTokenPrint={() => setTokenPrintOpen(true)}
            onOpenSheetExport={() => setSheetExportOpen(true)}
            onOpenNpcs={() => setActiveView('npcs')}
            onOpenEncounterGenerator={() => setEncounterGeneratorOpen(true)}
            onOpenTabletopCombat={() => setActiveView('tabletop')}
          />
        )}
        {activeView === 'tabletop' && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-2.5 lg:h-full">
              {/* Compact Tabletop DM bar */}
              <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-1.5 rounded-xl bg-[#24160c]/90 border border-[#d4a84b]/30 shadow-sm flex-shrink-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveView('combat')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1a0f08] border border-[#d4a84b]/30 text-[#e8d5b0] hover:bg-[#3d2512] transition-colors"
                    title="Volver al menú de Herramientas"
                  >
                    <i className="ph-bold ph-arrow-left text-sm"></i>
                    <span>Herramientas</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleTabletopScript}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                      tabletopScriptOpen
                        ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05] shadow-sm'
                        : 'bg-[#1a0f08] border-[#d4a84b]/30 text-[#e8d5b0] hover:bg-[#3d2512]'
                    }`}
                    title="Abrir o cerrar el guion de escenas, notas y encuentros de tu módulo al lado del combate"
                  >
                    <i className="ph-bold ph-book-open-text text-sm"></i>
                    <span>Guion del Módulo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTabletopAddOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] border border-[#4ade80]/30 transition-colors"
                    title="Añadir Criatura o PJ al combate"
                  >
                    <i className="ph-bold ph-plus-circle text-sm"></i>
                    <span>Añadir Criatura</span>
                  </button>

                  {combat.viewMode === 'module' ? (
                    <button
                      type="button"
                      onClick={() => setTabletopPickerOpen(true)}
                      disabled={combat.creatures.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-[#7a1c1c] hover:bg-[#5c1010] disabled:opacity-40 text-[#f2e0b6] border border-[#f2d08b]/30 shadow-sm transition-colors"
                      title="Elegir solo quiénes pelearán e iniciar el combate"
                    >
                      <i className="ph-bold ph-sword text-sm"></i>
                      <span>Iniciar Combate</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setTabletopPickerOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#3d2512] hover:bg-[#5c3317] text-[#f2d08b] border border-[#d4a84b]/40 transition-colors"
                        title="Añadir refuerzos o cambiar quiénes participan en el combate"
                      >
                        <i className="ph-bold ph-users-three text-sm"></i>
                        <span>Participantes</span>
                      </button>
                      <button
                        type="button"
                        onClick={combat.exitCombat}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#5c3317] hover:bg-[#703f1d] text-[#f2e0b6] border border-[#d4a84b]/35 transition-colors"
                        title="Volver a preparación"
                      >
                        <i className="ph-bold ph-arrow-u-up-left text-sm"></i>
                        <span>Finalizar Combate</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setEncounterGeneratorOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#3d2512]/80 hover:bg-[#5c3317] text-[#f2d08b] border border-[#d4a84b]/30 transition-colors"
                    title="Taller de Encuentros Tácticos"
                  >
                    <i className="ph-bold ph-compass-tool text-xs text-[#f97316]"></i>
                    <span className="hidden sm:inline">Taller Táctico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openShop(2, '')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#3d2512]/80 hover:bg-[#5c3317] text-[#f2d08b] border border-[#d4a84b]/30 transition-colors"
                    title="Abrir Tienda"
                  >
                    <i className="ph-bold ph-storefront text-xs text-[#d4a84b]"></i>
                    <span className="hidden sm:inline">Tienda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMusicOpen(v => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      musicOpen
                        ? 'bg-[#1a5c2a] border-[#4ade80]/50 text-white'
                        : 'bg-[#3d2512]/80 hover:bg-[#5c3317] text-[#f2d08b] border-[#d4a84b]/30'
                    }`}
                    title="Música / Spotify"
                  >
                    <i className="ph-bold ph-music-notes text-xs text-[#4ade80]"></i>
                    <span className="hidden sm:inline">Música</span>
                  </button>
                </div>
              </div>

              {/* Main Tabletop Stage: optional Module Script + Full Combat Tracker & Inspector */}
              <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 lg:overflow-hidden">
                {tabletopScriptOpen && (
                  <Suspense fallback={<PanelFallback label="Cargando guion…" />}>
                    <TabletopSessionDrawer
                      creatures={creatures}
                      onLaunchEncounter={handleLaunchEncounterToCombat}
                      onOpenMapInVtt={(res, sesId) => openTacticalMap({ mapId: res?.id || null, resource: res || null, sessionId: sesId })}
                      onGoToModules={() => setActiveView('modules')}
                      onClose={() => {
                        setTabletopScriptOpen(false);
                        try { localStorage.setItem('dndTracker_TabletopScriptOpen', 'false'); } catch { /* ignore */ }
                      }}
                    />
                  </Suspense>
                )}
                {prepRosterView}
              </div>

              {tabletopAddOpen && (
                <Suspense fallback={null}>
                  <AddCreatureModal
                    onAddCreature={combat.handleAddCreature}
                    onClose={() => setTabletopAddOpen(false)}
                  />
                </Suspense>
              )}

              {tabletopPickerOpen && (
                <Suspense fallback={null}>
                  <TabletopCombatPickerModal
                    creatures={combat.creatures}
                    viewMode={combat.viewMode}
                    onConfirm={(cfg) => combat.startOrReorderCombat(cfg, true)}
                    onClose={() => setTabletopPickerOpen(false)}
                  />
                </Suspense>
              )}
          </div>
        )}
        {activeView === 'npcs' && (
          <Suspense fallback={<PanelFallback label="Cargando PNJs…" />}>
            <NPCTracker
              onSendToCombat={handleSendNpcToCombat}
              onOpenShop={(attitude, merchantName) => openShop(attitude, merchantName)}
              onBackToTools={() => setActiveView('combat')}
            />
          </Suspense>
        )}
        {activeView === 'modules' && (
          <Suspense fallback={<PanelFallback label="Cargando módulos…" />}>
            <ModulesManager
              combatPlayers={players}
              allCreatures={combat.creatures}
              onCreateCombatPlayer={combat.handleAddCreature}
              sessionActive={sync.active}
              sessionId={sync.sessionId}
              sessionPlayerUrls={sync.playerUrls}
              sessionSharedResources={sync.sharedResources}
              onOpenTacticalMap={(resource, sessionId = null, sceneId = null) => openTacticalMap({ mapId: resource?.id || null, resource: resource || null, sessionId, sceneId })}
              onLaunchEncounterToCombat={handleLaunchEncounterToCombat}
              entityRosterView={prepRosterView}
              onOpenShop={() => openShop(2, '')}
              partyTreasury={party.treasury}
              onGiveItemToPlayer={handleGiveItemToPlayer}
              onAddPartyItem={party.addPartyItem}
              onSpendPartyCoins={party.spendPartyCoins}
              onUpdateCreature={handleCreatureUpdate}
              onRemoveCreature={combat.removeCreature}
              onSendLogEntry={handleSendLogEntry}
              rollLog={rollLog}
              onOpenPlayerSheet={(creatureId, tab = 'combate') => {
                setPlayerSheetTab(tab || 'combate');
                setPlayerSheetCreatureId(creatureId);
              }}
            />
          </Suspense>
        )}
      </main>

      {/* Persistent DM DJ / Spotify Music Player (stays mounted across tabs) */}
      <Suspense fallback={null}>
        <MusicPlayerPanel
          isOpen={musicOpen}
          onOpen={() => setMusicOpen(true)}
          onClose={() => setMusicOpen(false)}
          viewMode={combat.viewMode}
          hasBossInCombat={combat.combatCreatures.some(c => c.type === 'boss')}
          combatCreatures={combat.combatCreatures}
        />
      </Suspense>

      {/* Quick VTT Purse & Backpack Modal for any PJ or NPC */}
      {vttInventoryState?.creatureId && (() => {
        const invCreature = combat.creatures.find(c => c.id === vttInventoryState.creatureId);
        if (!invCreature) return null;
        return (
          <VttInventoryModal
            creature={invCreature}
            initialTab={vttInventoryState.tab}
            isPlayerView={Boolean(vttInventoryState.isPlayerView)}
            transferTargets={players.filter(p => p.id !== invCreature.id)}
            onTransferItem={(fromId, toId, item, qty = 1) => {
              const fromC = combat.creatures.find(c => c.id === fromId);
              const toC = combat.creatures.find(c => c.id === toId);
              if (!fromC || !toC || !item) return;
              const giveQty = Math.max(1, Number(qty) || 1);
              const fromItems = getUnifiedCreatureItems(fromC);
              const nextFromItems = [];
              for (const it of fromItems) {
                if (it.id === item.id) {
                  const curQ = Math.max(1, Number(it.quantity ?? it.qty ?? 1) || 1);
                  if (curQ > giveQty) {
                    nextFromItems.push({ ...it, quantity: curQ - giveQty });
                  }
                } else {
                  nextFromItems.push(it);
                }
              }
              handleCreatureUpdate(fromId, { items: nextFromItems, merchantItems: [] });

              const toItems = getUnifiedCreatureItems(toC);
              const matchIdx = toItems.findIndex(
                x => (x.name || '').toLowerCase() === (item.name || '').toLowerCase()
                  && (x.rarity || '') === (item.rarity || '')
              );
              let nextToItems;
              if (matchIdx >= 0) {
                nextToItems = toItems.map((x, idx) =>
                  idx === matchIdx
                    ? { ...x, quantity: (Number(x.quantity ?? x.qty ?? 1) || 1) + giveQty }
                    : x
                );
              } else {
                const { forSale: _omit, ...cleanItem } = item;
                nextToItems = [
                  ...toItems,
                  {
                    ...cleanItem,
                    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    quantity: giveQty,
                  },
                ];
              }
              handleCreatureUpdate(toId, { items: nextToItems, merchantItems: [] });
            }}
            onUpdateCreature={handleCreatureUpdate}
            onApplyHpChange={handleApplyHpChange}
            onSendLogEntry={handleSendLogEntry}
            onClose={() => setVttInventoryState(null)}
          />
        );
      })()}

      {/* BG3-style visual Merchant Shop Modal (DM side or simulated Player Preview mode) */}
      {merchantShopState?.creatureId && (() => {
        const merchantCreature = combat.creatures.find(c => c.id === merchantShopState.creatureId);
        if (!merchantCreature) return null;
        const previewBuyer = merchantShopState.asPlayerId
          ? players.find(p => p.id === merchantShopState.asPlayerId) || players[0] || null
          : null;
        const isSimulatedPlayerMode = Boolean(merchantShopState.asPlayerId && previewBuyer);
        const forSaleOnly = getCreatureForSaleItems(merchantCreature);
        // If NPC has items marked for sale, show those; otherwise show their full backpack so DM/PJs can buy or loot directly.
        const shopItems = forSaleOnly.length > 0 ? forSaleOnly : getUnifiedCreatureItems(merchantCreature);
        const isProjectedLive = Boolean(
          sync.activeMerchantShop?.active && sync.activeMerchantShop?.merchantId === merchantCreature.id
        );
        const buildShopPayload = (itemsOverride = null) => ({
          active: true,
          merchantId: merchantCreature.id,
          merchantName: merchantCreature.name || 'Mercader',
          merchantToken: merchantCreature.token || '',
          tokenFrame: merchantCreature.tokenFrame || 'auto',
          tokenMode: merchantCreature.tokenMode || 'circle',
          haggleNote: merchantCreature.haggleNote || '',
          items: itemsOverride || shopItems,
          openedAt: isProjectedLive ? (sync.activeMerchantShop?.openedAt || Date.now()) : Date.now(),
        });

        return (
          <MerchantShopModal
            mode={isSimulatedPlayerMode ? 'player' : 'dm'}
            buyer={isSimulatedPlayerMode ? previewBuyer : null}
            merchant={{
              id: merchantCreature.id,
              name: merchantCreature.name,
              token: merchantCreature.token,
              tokenFrame: merchantCreature.tokenFrame,
              tokenMode: merchantCreature.tokenMode,
              haggleNote: merchantCreature.haggleNote,
              items: shopItems,
            }}
            players={players}
            sessionActive={sync.active}
            isProjectedLive={isProjectedLive}
            onToggleProjectLive={async () => {
              if (isProjectedLive) {
                await sync.closeMerchantShop();
              } else {
                await sync.publishMerchantShop(buildShopPayload());
              }
            }}
            onExecutePurchase={async ({ buyer, item, qty, totalCp, priceStr, isFree }) => {
              const built = buildBuyerPurchasePatch(buyer, item, qty, totalCp);
              if (!built) {
                return { ok: false, text: `${buyer.name} no tiene suficientes monedas.` };
              }
              handleCreatureUpdate(buyer.id, built.patch);

              const stockPatch = buildDecrementStockPatch(merchantCreature, item.id, qty);
              if (stockPatch) {
                combat.updateCreature(merchantCreature.id, stockPatch);
                if (isProjectedLive) {
                  const updatedMerchant = { ...merchantCreature, ...stockPatch };
                  const nextForSale = getCreatureForSaleItems(updatedMerchant);
                  const nextShopItems = nextForSale.length > 0 ? nextForSale : getUnifiedCreatureItems(updatedMerchant);
                  await sync.publishMerchantShop(buildShopPayload(nextShopItems));
                }
              }

              handleSendLogEntry({
                id: `mshop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                kind: 'chat',
                name: merchantCreature.name || 'Mercader',
                text: isFree
                  ? `🎁 ${buyer.name} recibió ${qty}× ${item.name || item.title} de ${merchantCreature.name} (gratis).`
                  : `🛒 ${buyer.name} compró ${qty}× ${item.name || item.title} a ${merchantCreature.name} por ${priceStr}.`,
                ts: Date.now(),
              });

              return {
                ok: true,
                text: isFree
                  ? `Entregado ${qty}× ${item.name || item.title} gratis a ${buyer.name}${built.equippedWeapon ? ' (equipada en Combate)' : ''}.`
                  : `Comprado ${qty}× ${item.name || item.title} por ${priceStr}${built.equippedWeapon ? ' (equipada en Combate)' : ''}.`,
              };
            }}
            onClose={() => setMerchantShopState(null)}
          />
        );
      })()}
    </div>
  );
}

import { useRef, useState, useEffect, useCallback } from 'react';
import {
  createSession,
  resumeSession,
  updateSessionCombatState,
  updateSessionCreatures,
  updateSingleCreature,
  setPlayerPermission,
  addPlayerToSession,
  stopSession as stopSessionService,
  subscribeToSession,
  subscribeToPlayerRequests,
  subscribeToTacticalBoard,
  resolvePlayerRequest,
  deletePlayerRequest,
  publishTacticalBoard,
  updateTacticalBoardTokens,
  updateTacticalBoardLayers,
  updateTacticalBoardPinnedAreas,
  updateTacticalBoardWalls,
  updateTacticalBoardProps,
  sendTacticalBoardPing,
  sendTacticalBoardVfx,
  updateTacticalBoardSettings,
  stopTacticalBoard,
  appendRollEntry,
  clearRollLog,
  pruneRollLogEntries,
  updateSessionJournal,
  updateActiveMerchantShop,
  PLAYER_EDITABLE_FIELDS,
} from '../firebase/sessionService.js';
import { buildJournalEntriesMap, JOURNAL_UPDATED_EVENT } from '../utils/journalUtils.js';

const DM_ID_KEY          = 'dndTracker_DmId';
const SESSION_KEY        = 'dndTracker_ActiveSession';
const COMBAT_DEBOUNCE    = 300;  // ms
const CREATURES_DEBOUNCE = 1200; // ms
const JOURNAL_DEBOUNCE   = 600;  // ms

function getDmId() {
  let id = localStorage.getItem(DM_ID_KEY);
  if (!id) {
    id = window.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
    localStorage.setItem(DM_ID_KEY, id);
  }
  return id;
}

function cloneSyncVal(v) {
  if (v === null || v === undefined || typeof v !== 'object') return v;
  try {
    return JSON.parse(JSON.stringify(v));
  } catch {
    return v;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// useSyncSession
//
// DM-side hook. Syncs local combat state to Firebase and listens for
// player-originated edits, pushing them back via onRemoteCreatureUpdate.
// Automatically resumes an active session after a page reload (F5).
// ─────────────────────────────────────────────────────────────────────────────
export function useSyncSession(creatures, round, turnIndex, { onRemoteCreatureUpdate, onRemoteMerchantPurchase, onRemoteEndTurn } = {}) {
  const dmId = useRef(getDmId());

  const [sessionId,   setSessionId]   = useState(() => localStorage.getItem(SESSION_KEY));
  const [active,      setActive]      = useState(false);
  const [resuming,    setResuming]    = useState(false);
  const [playerLinks, setPlayerLinks] = useState({});   // { creatureId: shareToken }
  const [permissions, setPermissions] = useState({});   // { creatureId: canEdit bool }
  const [syncing,     setSyncing]     = useState(false);
  const [rollLog,     setRollLog]     = useState([]);   // sorted roll entries
  const [sharedResources, setSharedResources] = useState({}); // { resourceId: payload }
  const [playerRequests, setPlayerRequests] = useState([]);
  const [tacticalBoard, setTacticalBoard] = useState(null);
  const [activeMerchantShop, setActiveMerchantShop] = useState(null);

  // Tracks the last Firestore value seen for each PLAYER_EDITABLE_FIELD of each editable creature.
  const lastFirestoreValues = useRef({});  // { [creatureId]: { [field]: value } }
  // Tracks which creature IDs currently exist in Firestore so deleted ones are cleaned up via deleteField().
  const syncedCreatureIdsRef = useRef(new Set());
  // Mirrors `permissions` state so the Firestore listener callback never reads a stale render.
  const permissionsRef = useRef({});
  // Tracks processed merchant_purchase & end_turn log ids so F5 reloads do not double-apply.
  const seenPurchaseIdsRef = useRef(null);
  const seenEndTurnIdsRef = useRef(null);
  const resumedFromReloadRef = useRef(false);
  const pruningRollLogRef = useRef(false);

  const onRemoteCreatureUpdateRef = useRef(onRemoteCreatureUpdate);
  onRemoteCreatureUpdateRef.current = onRemoteCreatureUpdate;
  const onRemoteMerchantPurchaseRef = useRef(onRemoteMerchantPurchase);
  onRemoteMerchantPurchaseRef.current = onRemoteMerchantPurchase;
  const onRemoteEndTurnRef = useRef(onRemoteEndTurn);
  onRemoteEndTurnRef.current = onRemoteEndTurn;

  const combatDebounce    = useRef(null);
  const creaturesDebounce = useRef(null);
  const journalDebounce   = useRef(null);
  const unsubscribeRef    = useRef(null);
  const unsubscribeRequestsRef = useRef(null);
  const unsubscribeBoardRef = useRef(null);

  const editableIds = Object.entries(permissions)
    .filter(([, v]) => v)
    .map(([k]) => k);

  // Exact active creature / group metadata so PlayerView matches DM turn order even with groups/ties
  const activeCreature = turnIndex >= 0 ? (creatures[turnIndex] || null) : null;
  const activeCreatureId = activeCreature?.id ?? null;
  const activeGroupId = activeCreature?.groupId ?? null;

  // ── Debounced combat state push ─────────────────────────────────────────
  const scheduleCombatSync = useCallback((sid, r, ti, actId, actGrpId) => {
    clearTimeout(combatDebounce.current);
    combatDebounce.current = setTimeout(async () => {
      try {
        await updateSessionCombatState(sid, {
          round: r,
          turnIndex: ti,
          activeCreatureId: actId,
          activeGroupId: actGrpId,
        });
      } catch (e) {
        console.error('[sync] combat state error', e);
      }
    }, COMBAT_DEBOUNCE);
  }, []);

  // ── Debounced creatures push (with deleteField for removed creatures) ───
  const scheduleCreaturesSync = useCallback((sid, cs, eIds) => {
    clearTimeout(creaturesDebounce.current);
    creaturesDebounce.current = setTimeout(async () => {
      try {
        setSyncing(true);
        const currentIds = new Set(cs.map(c => c.id));
        const removedIds = [...syncedCreatureIdsRef.current].filter(id => !currentIds.has(id));
        await updateSessionCreatures(sid, cs, eIds, removedIds);
        syncedCreatureIdsRef.current = currentIds;
      } catch (e) {
        console.error('[sync] creatures error', e);
      } finally {
        setSyncing(false);
      }
    }, CREATURES_DEBOUNCE);
  }, []);

  // ── Subscribe to Firestore when active ──────────────────────────────────
  const attachListener = useCallback((sid) => {
    if (unsubscribeRef.current) unsubscribeRef.current();
    if (unsubscribeRequestsRef.current) unsubscribeRequestsRef.current();
    if (unsubscribeBoardRef.current) unsubscribeBoardRef.current();
    unsubscribeRequestsRef.current = subscribeToPlayerRequests(sid, (reqs) => {
      setPlayerRequests(reqs || []);
    });
    unsubscribeBoardRef.current = subscribeToTacticalBoard(sid, (board) => {
      setTacticalBoard(board || null);
    });
    unsubscribeRef.current = subscribeToSession(sid, (data) => {
      if (data.players) {
        const perms = {};
        const links = {};
        Object.entries(data.players).forEach(([id, p]) => {
          perms[id] = Boolean(p?.canEdit);
          if (p?.shareToken) links[id] = p.shareToken;
        });
        permissionsRef.current = perms;
        setPermissions(perms);
        if (Object.keys(links).length > 0) setPlayerLinks(links);
      }

      // Detect player-originated creature edits
      if (data.creatures && onRemoteCreatureUpdateRef.current) {
        Object.entries(data.creatures).forEach(([id, remoteCreature]) => {
          if (!permissionsRef.current[id]) return;

          const lastKnown = lastFirestoreValues.current[id];
          if (!lastKnown) {
            const seed = {};
            const resumedUpdates = {};
            PLAYER_EDITABLE_FIELDS.forEach(f => {
              seed[f] = cloneSyncVal(remoteCreature[f]);
              if (resumedFromReloadRef.current && remoteCreature[f] !== undefined) {
                resumedUpdates[f] = cloneSyncVal(remoteCreature[f]);
              }
            });
            lastFirestoreValues.current[id] = seed;
            if (resumedFromReloadRef.current && Object.keys(resumedUpdates).length > 0) {
              onRemoteCreatureUpdateRef.current(id, resumedUpdates);
            }
            return;
          }

          const updates = {};
          PLAYER_EDITABLE_FIELDS.forEach(field => {
            if (remoteCreature[field] === lastKnown[field]) return;
            const remoteVal    = JSON.stringify(remoteCreature[field]);
            const lastKnownVal = JSON.stringify(lastKnown[field]);
            if (remoteVal !== lastKnownVal) {
              updates[field]   = cloneSyncVal(remoteCreature[field]);
              lastKnown[field] = cloneSyncVal(remoteCreature[field]);
            }
          });

          if (Object.keys(updates).length > 0) {
            onRemoteCreatureUpdateRef.current(id, updates);
          }
        });
        if (resumedFromReloadRef.current) {
          resumedFromReloadRef.current = false;
        }
      }

      // Roll log (auto-prune oldest entries beyond 160 to keep Firestore doc well under 1 MB)
      if (data.rollLog) {
        const rawEntries = Object.entries(data.rollLog);
        if (rawEntries.length > 160 && !pruningRollLogRef.current) {
          pruningRollLogRef.current = true;
          const oldestKeys = rawEntries
            .sort(([, a], [, b]) => (a?.ts || 0) - (b?.ts || 0))
            .slice(0, rawEntries.length - 140)
            .map(([k]) => k);
          pruneRollLogEntries(sid, oldestKeys)
            .catch(err => console.error('[sync] pruneRollLog error', err))
            .finally(() => { pruningRollLogRef.current = false; });
        }
        const entries = rawEntries.map(([, v]) => v).sort((a, b) => (a?.ts || 0) - (b?.ts || 0));
        setRollLog(entries);

        // Detect new direct player merchant purchases and mirror stock deduction on DM side
        const purchaseEntries = entries.filter(e => e?.kind === 'merchant_purchase' && e.purchaseId);
        if (seenPurchaseIdsRef.current === null) {
          seenPurchaseIdsRef.current = new Set(purchaseEntries.map(e => e.purchaseId));
        } else {
          purchaseEntries.forEach(entry => {
            if (!seenPurchaseIdsRef.current.has(entry.purchaseId)) {
              seenPurchaseIdsRef.current.add(entry.purchaseId);
              onRemoteMerchantPurchaseRef.current?.(entry);
            }
          });
        }

        // Detect player end_turn events and advance turn on the DM tracker
        const endTurnEntries = entries.filter(e => e?.kind === 'end_turn' && e.endTurnId);
        if (seenEndTurnIdsRef.current === null) {
          seenEndTurnIdsRef.current = new Set(endTurnEntries.map(e => e.endTurnId));
        } else {
          endTurnEntries.forEach(entry => {
            if (!seenEndTurnIdsRef.current.has(entry.endTurnId)) {
              seenEndTurnIdsRef.current.add(entry.endTurnId);
              onRemoteEndTurnRef.current?.(entry);
            }
          });
        }
      } else {
        setRollLog([]);
        if (seenPurchaseIdsRef.current === null) seenPurchaseIdsRef.current = new Set();
        if (seenEndTurnIdsRef.current === null) seenEndTurnIdsRef.current = new Set();
      }

      // Shared DM resources map
      setSharedResources(data.sharedResources || {});

      // Active BG3 merchant shop projected to players
      setActiveMerchantShop(
        data.activeMerchantShop && data.activeMerchantShop.active ? data.activeMerchantShop : null
      );

      // Handle session ended remotely
      if (!data.active) {
        setActive(false);
        setSessionId(null);
        setPlayerLinks({});
        setPermissions({});
        setSharedResources({});
        permissionsRef.current = {};
        lastFirestoreValues.current = {};
        syncedCreatureIdsRef.current = new Set();
        localStorage.removeItem(SESSION_KEY);
        if (unsubscribeRef.current) {
          unsubscribeRef.current();
          unsubscribeRef.current = null;
        }
        if (unsubscribeRequestsRef.current) {
          unsubscribeRequestsRef.current();
          unsubscribeRequestsRef.current = null;
        }
        if (unsubscribeBoardRef.current) {
          unsubscribeBoardRef.current();
          unsubscribeBoardRef.current = null;
        }
        setPlayerRequests([]);
        setTacticalBoard(null);
        setActiveMerchantShop(null);
        seenPurchaseIdsRef.current = null;
        seenEndTurnIdsRef.current = null;
      }
    });
  }, []);

  // ── Auto-resume active session after page refresh (F5) ──────────────────
  useEffect(() => {
    const storedSid = localStorage.getItem(SESSION_KEY);
    if (!storedSid) return;
    let cancelled = false;
    setResuming(true);

    resumeSession(storedSid, dmId.current).then(res => {
      if (cancelled) return;
      if (!res) {
        localStorage.removeItem(SESSION_KEY);
        setSessionId(null);
        return;
      }
      permissionsRef.current = res.permissions;
      syncedCreatureIdsRef.current = new Set(res.remoteCreatureIds || []);
      lastFirestoreValues.current = {};
      setSessionId(res.sessionId);
      setPlayerLinks(res.playerLinks);
      setPermissions(res.permissions);
      setRollLog(res.rollLog || []);
      setActive(true);
      resumedFromReloadRef.current = true;
      attachListener(res.sessionId);
    }).catch(e => {
      console.error('[sync] resumeSession error', e);
    }).finally(() => {
      if (!cancelled) setResuming(false);
    });

    return () => { cancelled = true; };
  }, [attachListener]);

  // ── React to state changes while session is active ──────────────────────
  useEffect(() => {
    if (!active || !sessionId) return;
    scheduleCombatSync(sessionId, round, turnIndex, activeCreatureId, activeGroupId);
  }, [round, turnIndex, activeCreatureId, activeGroupId, active, sessionId, scheduleCombatSync]);

  const editableKey = editableIds.slice().sort().join(',');

  useEffect(() => {
    if (!active || !sessionId) return;
    scheduleCreaturesSync(sessionId, creatures, editableIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creatures, editableKey, active, sessionId]);

  const lastJournalFingerprintRef = useRef('');
  const [journalTick, setJournalTick] = useState(0);

  useEffect(() => {
    const onUpdated = () => setJournalTick(t => t + 1);
    window.addEventListener(JOURNAL_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(JOURNAL_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    if (!active || !sessionId) {
      clearTimeout(journalDebounce.current);
      lastJournalFingerprintRef.current = '';
      return;
    }
    clearTimeout(journalDebounce.current);
    journalDebounce.current = setTimeout(() => {
      const map = buildJournalEntriesMap(creatures);
      const fp = JSON.stringify(map);
      if (fp === lastJournalFingerprintRef.current) return;
      lastJournalFingerprintRef.current = fp;
      updateSessionJournal(sessionId, map).catch(e => {
        console.error('[sync] updateSessionJournal error', e);
      });
    }, JOURNAL_DEBOUNCE);
    return () => clearTimeout(journalDebounce.current);
  }, [creatures, active, sessionId, journalTick]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearTimeout(combatDebounce.current);
      clearTimeout(creaturesDebounce.current);
      clearTimeout(journalDebounce.current);
      if (unsubscribeRef.current) unsubscribeRef.current();
      if (unsubscribeRequestsRef.current) unsubscribeRequestsRef.current();
      if (unsubscribeBoardRef.current) unsubscribeBoardRef.current();
    };
  }, []);

  // ── startSession ─────────────────────────────────────────────────────────
  const startSession = useCallback(async (playerCreatureIds) => {
    try {
      setSyncing(true);
      const initialJournal = buildJournalEntriesMap(creatures);
      const { sessionId: sid, playerLinks: links } = await createSession(
        dmId.current,
        creatures,
        round,
        turnIndex,
        playerCreatureIds,
        initialJournal,
      );
      lastJournalFingerprintRef.current = JSON.stringify(initialJournal);

      const perms = {};
      playerCreatureIds.forEach(id => { perms[id] = true; });
      permissionsRef.current = perms;
      lastFirestoreValues.current = {};
      resumedFromReloadRef.current = false;
      syncedCreatureIdsRef.current = new Set(creatures.map(c => c.id));

      setSessionId(sid);
      setActive(true);
      setPlayerLinks(links);
      setPermissions(perms);
      localStorage.setItem(SESSION_KEY, sid);

      attachListener(sid);
      return sid;
    } catch (e) {
      console.error('[sync] startSession error', e);
    } finally {
      setSyncing(false);
    }
  }, [creatures, round, turnIndex, attachListener]);

  // ── stopSession ──────────────────────────────────────────────────────────
  const stopSession = useCallback(async () => {
    if (!sessionId) return;
    clearTimeout(combatDebounce.current);
    clearTimeout(creaturesDebounce.current);
    clearTimeout(journalDebounce.current);
    try {
      await stopSessionService(sessionId, dmId.current);
    } catch (e) {
      console.error('[sync] stopSession error', e);
    }
    setActive(false);
    setSessionId(null);
    setPlayerLinks({});
    setPermissions({});
    setRollLog([]);
    setPlayerRequests([]);
    setTacticalBoard(null);
    permissionsRef.current = {};
    lastFirestoreValues.current = {};
    syncedCreatureIdsRef.current = new Set();
    seenPurchaseIdsRef.current = null;
    seenEndTurnIdsRef.current = null;
    resumedFromReloadRef.current = false;
    localStorage.removeItem(SESSION_KEY);
    if (unsubscribeRef.current) { unsubscribeRef.current(); unsubscribeRef.current = null; }
    if (unsubscribeRequestsRef.current) { unsubscribeRequestsRef.current(); unsubscribeRequestsRef.current = null; }
    if (unsubscribeBoardRef.current) { unsubscribeBoardRef.current(); unsubscribeBoardRef.current = null; }
  }, [sessionId]);

  // ── setPermission ────────────────────────────────────────────────────────
  const setPermission = useCallback(async (creatureId, canEdit) => {
    if (!sessionId) return;
    const prev = Boolean(permissionsRef.current[creatureId]);
    permissionsRef.current = { ...permissionsRef.current, [creatureId]: canEdit };
    setPermissions(p => ({ ...p, [creatureId]: canEdit }));
    try {
      await setPlayerPermission(sessionId, dmId.current, creatureId, canEdit);
    } catch (e) {
      console.error('[sync] setPermission error', e);
      permissionsRef.current = { ...permissionsRef.current, [creatureId]: prev };
      setPermissions(p => ({ ...p, [creatureId]: prev }));
    }
  }, [sessionId]);

  // ── addPlayerLink (add a late-joining PC to an active session) ───────────
  const addPlayerLink = useCallback(async (creatureId) => {
    if (!active || !sessionId || !creatureId) return null;
    try {
      const shareToken = await addPlayerToSession(sessionId, creatureId, true);
      permissionsRef.current = { ...permissionsRef.current, [creatureId]: true };
      setPermissions(p => ({ ...p, [creatureId]: true }));
      setPlayerLinks(prev => ({ ...prev, [creatureId]: shareToken }));
      return shareToken;
    } catch (e) {
      console.error('[sync] addPlayerLink error', e);
      return null;
    }
  }, [active, sessionId]);

  // ── appendRoll ───────────────────────────────────────────────────────────
  const appendRoll = useCallback(async (entry) => {
    if (!active || !sessionId) return;
    try { await appendRollEntry(sessionId, entry); }
    catch (e) { console.error('[sync] appendRoll error', e); }
  }, [active, sessionId]);

  const clearRolls = useCallback(async () => {
    setRollLog([]);
    if (active && sessionId) {
      try { await clearRollLog(sessionId); }
      catch (e) { console.error('[sync] clearRolls error', e); }
    }
  }, [active, sessionId]);

  // ── immediateHpSync ──────────────────────────────────────────────────────
  // Pushes DM edits on PLAYER_EDITABLE_FIELDS directly to Firestore without waiting
  // for debounce, updating lastFirestoreValues so the listener doesn't echo back.
  const immediateHpSync = useCallback(async (creatureId, fields) => {
    if (!active || !sessionId) return;
    if (!lastFirestoreValues.current[creatureId]) {
      lastFirestoreValues.current[creatureId] = {};
    }
    Object.entries(fields).forEach(([k, v]) => {
      lastFirestoreValues.current[creatureId][k] = cloneSyncVal(v);
    });
    try {
      await updateSingleCreature(sessionId, creatureId, fields);
    } catch (e) {
      console.error('[sync] immediateHpSync error', e);
    }
  }, [active, sessionId]);

  // ── Build player share URLs ──────────────────────────────────────────────
  const playerUrls = {};
  Object.entries(playerLinks).forEach(([creatureId, shareToken]) => {
    playerUrls[creatureId] = `${window.location.origin}${window.location.pathname}?session=${sessionId}&char=${shareToken}`;
  });

  const resolveRequest = useCallback(async (requestId, status, dmNote = '') => {
    if (!active || !sessionId || !requestId) return;
    try { await resolvePlayerRequest(sessionId, requestId, status, dmNote); }
    catch (e) { console.error('[sync] resolveRequest error', e); }
  }, [active, sessionId]);

  const dismissRequest = useCallback(async (requestId) => {
    if (!active || !sessionId || !requestId) return;
    try { await deletePlayerRequest(sessionId, requestId); }
    catch (e) { console.error('[sync] dismissRequest error', e); }
  }, [active, sessionId]);

  const publishBoard = useCallback(async (payload) => {
    if (!active || !sessionId) return { ok: false, error: 'No hay una sesión online activa.' };
    try {
      await publishTacticalBoard(sessionId, payload);
      return { ok: true };
    } catch (e) {
      console.error('[sync] publishBoard error', e);
      return { ok: false, error: e?.message || 'Error al proyectar el mapa en Firebase.' };
    }
  }, [active, sessionId]);

  const syncBoardTokens = useCallback(async (tokensMap) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardTokens(sessionId, tokensMap); }
    catch (e) { console.error('[sync] syncBoardTokens error', e); }
  }, [active, sessionId]);

  const syncBoardLayers = useCallback(async (cellLayers) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardLayers(sessionId, cellLayers); }
    catch (e) { console.error('[sync] syncBoardLayers error', e); }
  }, [active, sessionId]);

  const syncBoardPinnedAreas = useCallback(async (pinnedAreas) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardPinnedAreas(sessionId, pinnedAreas); }
    catch (e) { console.error('[sync] syncBoardPinnedAreas error', e); }
  }, [active, sessionId]);

  const syncBoardWalls = useCallback(async (walls) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardWalls(sessionId, walls); }
    catch (e) { console.error('[sync] syncBoardWalls error', e); }
  }, [active, sessionId]);

  const sendBoardPing = useCallback(async (ping) => {
    if (!active || !sessionId || !ping) return;
    try { await sendTacticalBoardPing(sessionId, ping); }
    catch (e) { console.error('[sync] sendBoardPing error', e); }
  }, [active, sessionId]);

  const syncBoardProps = useCallback(async (props) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardProps(sessionId, props); }
    catch (e) { console.error('[sync] syncBoardProps error', e); }
  }, [active, sessionId]);

  const sendBoardVfx = useCallback(async (vfx) => {
    if (!active || !sessionId || !vfx) return;
    try { await sendTacticalBoardVfx(sessionId, vfx); }
    catch (e) { console.error('[sync] sendBoardVfx error', e); }
  }, [active, sessionId]);

  const setBoardSettings = useCallback(async (fields) => {
    if (!active || !sessionId) return;
    try { await updateTacticalBoardSettings(sessionId, fields); }
    catch (e) { console.error('[sync] setBoardSettings error', e); }
  }, [active, sessionId]);

  const stopBoard = useCallback(async () => {
    if (!active || !sessionId) return;
    try { await stopTacticalBoard(sessionId); }
    catch (e) { console.error('[sync] stopBoard error', e); }
  }, [active, sessionId]);

  const publishMerchantShop = useCallback(async (shopPayload) => {
    if (!active || !sessionId) return { ok: false, error: 'No hay una sesión online activa.' };
    try {
      await updateActiveMerchantShop(sessionId, shopPayload);
      return { ok: true };
    } catch (e) {
      console.error('[sync] publishMerchantShop error', e);
      return { ok: false, error: e?.message || 'Error al proyectar la tienda.' };
    }
  }, [active, sessionId]);

  const closeMerchantShop = useCallback(async () => {
    if (!active || !sessionId) return;
    try { await updateActiveMerchantShop(sessionId, null); }
    catch (e) { console.error('[sync] closeMerchantShop error', e); }
  }, [active, sessionId]);

  return {
    sessionId,
    active,
    resuming,
    playerUrls,      // { creatureId: full URL }
    permissions,     // { creatureId: canEdit bool }
    syncing,
    rollLog,         // sorted array of roll entries
    sharedResources, // { resourceId: payload }
    playerRequests,  // live array of player → DM permission requests
    tacticalBoard,   // live projected tactical battleboard
    activeMerchantShop, // live projected BG3 merchant shop
    startSession,
    stopSession,
    setPermission,
    addPlayerLink,
    appendRoll,
    clearRolls,
    immediateHpSync,
    resolveRequest,
    dismissRequest,
    publishBoard,
    syncBoardTokens,
    syncBoardLayers,
    syncBoardPinnedAreas,
    syncBoardWalls,
    syncBoardProps,
    sendBoardPing,
    sendBoardVfx,
    setBoardSettings,
    stopBoard,
    publishMerchantShop,
    closeMerchantShop,
  };
}

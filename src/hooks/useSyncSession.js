import { useRef, useState, useEffect, useCallback } from 'react';
import {
  createSession,
  updateSessionCombatState,
  updateSessionCreatures,
  updateSingleCreature,
  setPlayerPermission,
  stopSession as stopSessionService,
  subscribeToSession,
  appendRollEntry,
  clearRollLog,
  PLAYER_EDITABLE_FIELDS,
} from '../firebase/sessionService.js';

const DM_ID_KEY       = 'dndTracker_DmId';
const SESSION_KEY     = 'dndTracker_ActiveSession';
const COMBAT_DEBOUNCE = 300;    // ms
const CREATURES_DEBOUNCE = 1500; // ms

function getDmId() {
  let id = localStorage.getItem(DM_ID_KEY);
  if (!id) {
    id = window.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
    localStorage.setItem(DM_ID_KEY, id);
  }
  return id;
}

// ─────────────────────────────────────────────────────────────────────────────
// useSyncSession
//
// DM-side hook. Syncs local combat state to Firebase and listens for
// player-originated edits, pushing them back via onRemoteCreatureUpdate.
//
// Usage in App.jsx:
//   const sync = useSyncSession(creatures, round, turnIndex, { onRemoteCreatureUpdate })
// ─────────────────────────────────────────────────────────────────────────────
export function useSyncSession(creatures, round, turnIndex, { onRemoteCreatureUpdate } = {}) {
  const dmId = useRef(getDmId());

  const [sessionId,   setSessionId]   = useState(() => localStorage.getItem(SESSION_KEY));
  const [active,      setActive]      = useState(false);
  const [playerLinks, setPlayerLinks] = useState({});   // { creatureId: shareToken }
  const [permissions, setPermissions] = useState({});   // { creatureId: canEdit bool }
  const [syncing,     setSyncing]     = useState(false);
  const [rollLog,     setRollLog]     = useState([]);   // sorted roll entries

  // lastFirestoreValues tracks the last Firestore value seen for each
  // PLAYER_EDITABLE_FIELD of each editable creature. Any divergence from
  // this means the player (or DM via immediateHpSync) changed that field.
  const lastFirestoreValues = useRef({});  // { [creatureId]: { [field]: value } }

  // permissionsRef mirrors `permissions` state so the Firestore listener
  // callback (which closes over a stale render) can always see current values.
  const permissionsRef = useRef({});

  // Always keep the latest callback in a ref so the Firestore listener
  // (attached once at session start) never calls a stale closure.
  const onRemoteCreatureUpdateRef = useRef(onRemoteCreatureUpdate);
  onRemoteCreatureUpdateRef.current = onRemoteCreatureUpdate;

  const combatDebounce    = useRef(null);
  const creaturesDebounce = useRef(null);
  const unsubscribeRef    = useRef(null);

  // ── Helper: set of creature ids where canEdit === true ──────────────────
  const editableIds = Object.entries(permissions)
    .filter(([, v]) => v)
    .map(([k]) => k);

  // ── Debounced combat state push ─────────────────────────────────────────
  const scheduleCombatSync = useCallback((sid, r, ti) => {
    clearTimeout(combatDebounce.current);
    combatDebounce.current = setTimeout(async () => {
      try { await updateSessionCombatState(sid, { round: r, turnIndex: ti }); }
      catch (e) { console.error('[sync] combat state error', e); }
    }, COMBAT_DEBOUNCE);
  }, []);

  // ── Debounced creatures push ────────────────────────────────────────────
  const scheduleCreaturesSync = useCallback((sid, cs, eIds) => {
    clearTimeout(creaturesDebounce.current);
    creaturesDebounce.current = setTimeout(async () => {
      try {
        setSyncing(true);
        await updateSessionCreatures(sid, cs, eIds);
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
    unsubscribeRef.current = subscribeToSession(sid, (data) => {
      // Update permissions — also update the ref so the listener can read
      // current permissions without a stale closure.
      if (data.players) {
        const perms = {};
        Object.entries(data.players).forEach(([id, p]) => {
          perms[id] = p.canEdit;
        });
        permissionsRef.current = perms;
        setPermissions(perms);
      }

      // Detect player-originated creature edits.
      //
      // We compare each PLAYER_EDITABLE_FIELD in Firestore against the last
      // value we saw in Firestore (lastFirestoreValues). Any difference means
      // the player (or DM via immediateHpSync) changed that field.
      //
      // On the first snapshot for a creature, we seed lastFirestoreValues and
      // skip detection — the session was just created from DM's local state,
      // so there are no player changes yet.
      if (data.creatures && onRemoteCreatureUpdateRef.current) {
        Object.entries(data.creatures).forEach(([id, remoteCreature]) => {
          // Only track player-editable creatures
          if (!permissionsRef.current[id]) return;

          const lastKnown = lastFirestoreValues.current[id];
          if (!lastKnown) {
            // First snapshot: seed values and skip detection
            const seed = {};
            PLAYER_EDITABLE_FIELDS.forEach(f => { seed[f] = remoteCreature[f]; });
            lastFirestoreValues.current[id] = seed;
            return;
          }

          // Collect all changed fields in one pass, then call onRemoteCreatureUpdate
          // once per creature (avoids multiple batched state updates).
          const updates = {};
          PLAYER_EDITABLE_FIELDS.forEach(field => {
            const remoteVal   = JSON.stringify(remoteCreature[field]);
            const lastKnownVal = JSON.stringify(lastKnown[field]);
            if (remoteVal !== lastKnownVal) {
              updates[field]    = remoteCreature[field];
              lastKnown[field]  = remoteCreature[field]; // update in-place
            }
          });

          if (Object.keys(updates).length > 0) {
            onRemoteCreatureUpdateRef.current(id, updates);
          }
        });
      }

      // Roll log
      if (data.rollLog) {
        const entries = Object.values(data.rollLog).sort((a, b) => a.ts - b.ts);
        setRollLog(entries);
      }

      // Handle session ended by another DM session
      if (!data.active) {
        setActive(false);
      }
    });
  }, []);

  // ── React to state changes while session is active ──────────────────────
  useEffect(() => {
    if (!active || !sessionId) return;
    scheduleCombatSync(sessionId, round, turnIndex);
  }, [round, turnIndex, active, sessionId, scheduleCombatSync]);

  useEffect(() => {
    if (!active || !sessionId) return;
    scheduleCreaturesSync(sessionId, creatures, editableIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creatures, active, sessionId]);

  // ── Cleanup on unmount ───────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearTimeout(combatDebounce.current);
      clearTimeout(creaturesDebounce.current);
      if (unsubscribeRef.current) unsubscribeRef.current();
    };
  }, []);

  // ── startSession ─────────────────────────────────────────────────────────
  const startSession = useCallback(async (playerCreatureIds) => {
    try {
      setSyncing(true);
      const { sessionId: sid, playerLinks: links } = await createSession(
        dmId.current,
        creatures,
        round,
        turnIndex,
        playerCreatureIds,
      );

      // Initial permissions: editable (matches canEdit:true written to Firestore)
      const perms = {};
      playerCreatureIds.forEach(id => { perms[id] = true; });
      permissionsRef.current = perms;

      // Clear any stale Firestore tracking from a previous session
      lastFirestoreValues.current = {};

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
    try {
      await stopSessionService(sessionId, dmId.current);
    } catch (e) {
      console.error('[sync] stopSession error', e);
    }
    setActive(false);
    setSessionId(null);
    setPlayerLinks({});
    setPermissions({});
    permissionsRef.current = {};
    lastFirestoreValues.current = {};
    localStorage.removeItem(SESSION_KEY);
    if (unsubscribeRef.current) { unsubscribeRef.current(); unsubscribeRef.current = null; }
  }, [sessionId]);

  // ── setPermission ────────────────────────────────────────────────────────
  const setPermission = useCallback(async (creatureId, canEdit) => {
    if (!sessionId) return;
    permissionsRef.current = { ...permissionsRef.current, [creatureId]: canEdit };
    setPermissions(prev => ({ ...prev, [creatureId]: canEdit }));
    try {
      await setPlayerPermission(sessionId, dmId.current, creatureId, canEdit);
    } catch (e) {
      console.error('[sync] setPermission error', e);
    }
  }, [sessionId]);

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
  // Use when the DM writes player-editable fields directly (HP damage, conditions).
  // Bypasses the debounced bulk sync and updates lastFirestoreValues so the
  // listener doesn't echo the DM's own write back as a "player change".
  const immediateHpSync = useCallback(async (creatureId, fields) => {
    if (!active || !sessionId) return;
    // Update tracking BEFORE the write so that if a Firestore snapshot
    // arrives before the await resolves, the listener sees no diff and
    // does not echo our own write back as a "player change".
    if (lastFirestoreValues.current[creatureId]) {
      Object.entries(fields).forEach(([k, v]) => {
        lastFirestoreValues.current[creatureId][k] = v;
      });
    }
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

  return {
    sessionId,
    active,
    playerUrls,      // { creatureId: full URL }
    permissions,     // { creatureId: canEdit bool }
    syncing,
    rollLog,         // sorted array of roll entries
    startSession,
    stopSession,
    setPermission,
    immediateHpSync,
    appendRoll,
    clearRolls,
  };
}

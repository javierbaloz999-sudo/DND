import {
  doc, setDoc, updateDoc, getDoc, deleteDoc, collection, onSnapshot, deleteField,
} from 'firebase/firestore';
import { db } from './config.js';

// Fields that are excluded from the DM's debounced full-creature sync for editable creatures,
// to avoid overwriting player changes. Restricted to gameplay state a player is allowed to update
// (HP, conditions, death saves, resource/slot usage, spell preparation, ammo/item consumption,
// coin spending, notes, and active ammo/weapon charges). Structural fields (stats, proficiencies,
// class, level, actionDescription) remain strictly DM-controlled.
export const PLAYER_EDITABLE_FIELDS = [
  'currentHp', 'tempHp', 'conditions', 'deathSaves',
  'concentrationSpell', 'conditionDurations', 'exhaustionLevel',
  'classResources', 'hitDiceCurrent', 'heroicInspiration', 'notes', 'items',
  'gold', 'silver', 'electrum', 'copper',
  'weapons', 'spells', 'preparedSpells', 'spellSlotsUsed',
  'customMechanics',
  'backgroundLore',
  'personalJournal',
];

function computeHealthTier(cur, max) {
  const c = Number(cur) || 0;
  const m = Math.max(1, Number(max) || 1);
  if (c <= 0) return 'Caído';
  const pct = c / m;
  if (pct >= 1) return 'Ileso';
  if (pct >= 0.75) return 'Magullado';
  if (pct >= 0.5) return 'Herido';
  if (pct >= 0.25) return 'Malherido';
  return 'Agonizando';
}

// Generate a short session/token id
const shortId = () => Math.random().toString(36).slice(2, 8).toUpperCase();

// Remove undefined keys so Firestore never throws on updateDoc / setDoc
function cleanUndefined(obj) {
  const out = {};
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

// Fog-of-War sanitizer:
// - Non-player creatures (enemy/boss/neutral) ONLY expose public combat info,
//   EXCEPT when explicitly assigned to a player via `controlledBy`, in which case
//   their sheet (minus dmOnly mechanics & DM notes) is synced so that player can view it.
// - Player creatures strip any DM-only secret customMechanics (dmOnly === true).
export function sanitizeCreatureForSession(creature) {
  if (!creature) return null;

  if (creature.type === 'player' || Boolean(creature.controlledBy)) {
    const safe = cleanUndefined(creature);
    delete safe.dmSecrets;
    delete safe.dmNotes;
    delete safe.secretNotes;
    delete safe.clues;
    if (Array.isArray(safe.customMechanics)) {
      safe.customMechanics = safe.customMechanics.filter(m => !m?.dmOnly);
    }
    if (creature.type !== 'player') {
      // Never leak private DM notes on assigned NPCs/summons
      delete safe.notes;
    }
    return safe;
  }

  // Public Fog-of-War projection for enemies, bosses and neutral NPCs
  return cleanUndefined({
    id: creature.id,
    name: creature.name || '',
    type: creature.type || 'enemy',
    initiative: creature.initiative ?? 0,
    inCombat: creature.inCombat !== false,
    conditions: Array.isArray(creature.conditions) ? creature.conditions : [],
    groupId: creature.groupId || null,
    groupName: creature.groupName || null,
    token: creature.token || '',
    tokenFrame: creature.tokenFrame || 'auto',
    tokenMode: creature.tokenMode || 'circle',
    characterClass: creature.characterClass || '',
    isDefeated: (creature.currentHp ?? 1) <= 0,
    healthTier: computeHealthTier(creature.currentHp, creature.maxHp),
  });
}

function deriveCombatMeta(creatures, turnIndex) {
  const activeCreature = turnIndex >= 0 ? (creatures[turnIndex] || null) : null;
  const creatureOrder = creatures
    .filter(c => c.inCombat !== false)
    .map(c => c.id);
  return {
    activeCreatureId: activeCreature?.id ?? null,
    activeGroupId: activeCreature?.groupId ?? null,
    creatureOrder,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// createSession
// Creates a new Firestore session document.
// Returns { sessionId, playerLinks: { [creatureId]: shareToken } }
// ─────────────────────────────────────────────────────────────────────────────
export async function createSession(dmId, creatures, round, turnIndex, playerCreatureIds, journalEntries = {}) {
  const sessionId = shortId();

  // Build sanitized creatures map (keyed by id)
  const creaturesMap = {};
  creatures.forEach(c => {
    creaturesMap[c.id] = sanitizeCreatureForSession(c);
  });

  // Build players map with a unique shareToken per included player creature
  const players = {};
  playerCreatureIds.forEach(id => {
    players[id] = { canEdit: true, shareToken: shortId() };
  });

  const { activeCreatureId, activeGroupId, creatureOrder } = deriveCombatMeta(creatures, turnIndex);

  await setDoc(doc(db, 'sessions', sessionId), {
    dmId,
    active: true,
    round,
    turnIndex,
    activeCreatureId,
    activeGroupId,
    creatureOrder,
    creatures: creaturesMap,
    players,
    journalEntries: journalEntries || {},
    createdAt: Date.now(),
  });

  // Build link map: creatureId → shareToken (caller builds the full URL)
  const playerLinks = {};
  playerCreatureIds.forEach(id => {
    playerLinks[id] = players[id].shareToken;
  });

  return { sessionId, playerLinks };
}

// ─────────────────────────────────────────────────────────────────────────────
// resumeSession
// Reconnects the DM after a browser refresh (F5) if the stored sessionId is
// still active and belongs to this dmId.
// ─────────────────────────────────────────────────────────────────────────────
export async function resumeSession(sessionId, dmId) {
  const snap = await getDoc(doc(db, 'sessions', sessionId));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (!data.active || data.dmId !== dmId) return null;

  const playerLinks = {};
  const permissions = {};
  Object.entries(data.players || {}).forEach(([id, p]) => {
    if (p?.shareToken) playerLinks[id] = p.shareToken;
    permissions[id] = Boolean(p?.canEdit);
  });

  return {
    sessionId,
    playerLinks,
    permissions,
    remoteCreatureIds: Object.keys(data.creatures || {}),
    rollLog: data.rollLog ? Object.values(data.rollLog).sort((a, b) => (a.ts || 0) - (b.ts || 0)) : [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSessionCombatState  (round + turnIndex + exact active creature/group + order)
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSessionCombatState(
  sessionId,
  { round, turnIndex, activeCreatureId = null, activeGroupId = null, creatureOrder }
) {
  const payload = {
    round,
    turnIndex,
    activeCreatureId: activeCreatureId ?? null,
    activeGroupId: activeGroupId ?? null,
  };
  if (Array.isArray(creatureOrder)) {
    payload.creatureOrder = creatureOrder;
  }
  await updateDoc(doc(db, 'sessions', sessionId), payload);
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSessionCreatures
// Writes sanitized creatures, skips PLAYER_EDITABLE_FIELDS for canEdit players,
// deletes removed creatures with deleteField(), and keeps creatureOrder in sync.
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSessionCreatures(sessionId, creatures, editableIds = [], removedIds = []) {
  const editableSet = new Set(editableIds);
  const update = {};

  creatures.forEach(raw => {
    const creature = sanitizeCreatureForSession(raw);
    if (!creature) return;
    if (editableSet.has(creature.id)) {
      const safe = { ...creature };
      PLAYER_EDITABLE_FIELDS.forEach(f => delete safe[f]);
      Object.entries(safe).forEach(([k, v]) => {
        if (v !== undefined) update[`creatures.${creature.id}.${k}`] = v;
      });
    } else {
      update[`creatures.${creature.id}`] = creature;
    }
  });

  removedIds.forEach(id => {
    update[`creatures.${id}`] = deleteField();
  });

  update.creatureOrder = creatures
    .filter(c => c.inCombat !== false)
    .map(c => c.id);

  if (Object.keys(update).length > 0) {
    await updateDoc(doc(db, 'sessions', sessionId), update);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSingleCreature
// Targeted field-level update — used by DM for immediate HP/inspector changes
// and by the player for their own edits.
// ─────────────────────────────────────────────────────────────────────────────
const PRIVATE_DM_FIELDS = new Set(['dmSecrets', 'dmNotes', 'secretNotes', 'clues']);

export async function updateSingleCreature(sessionId, creatureId, fields) {
  const update = {};
  Object.entries(fields || {}).forEach(([k, v]) => {
    if (v === undefined || PRIVATE_DM_FIELDS.has(k)) return;
    if (k === 'customMechanics' && Array.isArray(v)) {
      update[`creatures.${creatureId}.${k}`] = v.filter(m => !m?.dmOnly);
    } else {
      update[`creatures.${creatureId}.${k}`] = v;
    }
  });
  if (Object.keys(update).length === 0) return;
  await updateDoc(doc(db, 'sessions', sessionId), update);
}

// ─────────────────────────────────────────────────────────────────────────────
// setPlayerPermission
// ─────────────────────────────────────────────────────────────────────────────
export async function setPlayerPermission(sessionId, dmId, creatureId, canEdit) {
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`players.${creatureId}.canEdit`]: Boolean(canEdit),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// addPlayerToSession
// Adds a player creature to an already-active Firestore session and returns
// its newly generated shareToken.
// ─────────────────────────────────────────────────────────────────────────────
export async function addPlayerToSession(sessionId, creatureId, canEdit = true) {
  const shareToken = shortId();
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`players.${creatureId}`]: { canEdit: Boolean(canEdit), shareToken },
  });
  return shareToken;
}

// ─────────────────────────────────────────────────────────────────────────────
// stopSession
// ─────────────────────────────────────────────────────────────────────────────
export async function stopSession(sessionId, dmId) {
  await updateDoc(doc(db, 'sessions', sessionId), { active: false });
}

// ─────────────────────────────────────────────────────────────────────────────
// subscribeToSession
// Returns an unsubscribe function.
// ─────────────────────────────────────────────────────────────────────────────
export function subscribeToSession(sessionId, callback, onError = null) {
  return onSnapshot(
    doc(db, 'sessions', sessionId),
    snapshot => {
      if (snapshot.exists()) callback(snapshot.data());
    },
    err => {
      console.error('[session] listener error', err);
      onError?.(err);
    }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// resolvePlayerCreature
// Finds the creatureId that matches the given shareToken.
// Returns { creatureId, canEdit } or null.
// ─────────────────────────────────────────────────────────────────────────────
export async function resolvePlayerCreature(sessionId, shareToken) {
  const sessionDoc = await getDoc(doc(db, 'sessions', sessionId));
  if (!sessionDoc.exists()) return null;

  const data = sessionDoc.data();
  if (!data.active) return null;

  const players = data.players || {};
  const entry = Object.entries(players).find(
    ([, p]) => p.shareToken === shareToken
  );
  if (!entry) return null;

  return { creatureId: entry[0], canEdit: Boolean(entry[1].canEdit) };
}

// ─────────────────────────────────────────────────────────────────────────────
// appendRollEntry
// Appends a roll log entry using a timestamp-keyed map field so concurrent
// writes never collide or deduplicate.
// ─────────────────────────────────────────────────────────────────────────────
export async function appendRollEntry(sessionId, entry) {
  const key = `rollLog.${entry.ts || Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  await updateDoc(doc(db, 'sessions', sessionId), { [key]: cleanUndefined(entry) });
}

export async function clearRollLog(sessionId) {
  await updateDoc(doc(db, 'sessions', sessionId), { rollLog: {} });
}

export async function pruneRollLogEntries(sessionId, keysToDelete = []) {
  if (!sessionId || !Array.isArray(keysToDelete) || keysToDelete.length === 0) return;
  const update = {};
  keysToDelete.forEach((k) => {
    if (k) update[`rollLog.${k}`] = deleteField();
  });
  if (Object.keys(update).length > 0) {
    await updateDoc(doc(db, 'sessions', sessionId), update);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared Module Resources
// Stored as a map field `sharedResources.{resourceId}` inside the active
// `sessions/{sessionId}` document so it works with existing Firestore rules
// without requiring subcollection rule changes. Private DM notes are never sent.
// ─────────────────────────────────────────────────────────────────────────────
export async function shareResourceToSession(sessionId, resourcePayload) {
  if (!sessionId || !resourcePayload?.id) return;
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`sharedResources.${resourcePayload.id}`]: cleanUndefined(resourcePayload),
  });
}

export async function unshareResourceFromSession(sessionId, resourceId) {
  if (!sessionId || !resourceId) return;
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`sharedResources.${resourceId}`]: deleteField(),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Player → DM Permission Requests
// Stored in subcollection sessions/{sessionId}/requests/{requestId}
// Kinds: 'item' | 'spell' | 'rest' | 'custom'
// Status: 'pending' | 'approved' | 'rejected'
// ─────────────────────────────────────────────────────────────────────────────
export async function createPlayerRequest(sessionId, requestPayload) {
  if (!sessionId || !requestPayload?.creatureId) return null;
  const id = requestPayload.id || `req_${Date.now()}_${shortId()}`;
  const docData = cleanUndefined({
    id,
    creatureId: requestPayload.creatureId,
    creatureName: requestPayload.creatureName || 'Jugador',
    kind: requestPayload.kind || 'custom',
    title: requestPayload.title || 'Solicitud',
    payload: requestPayload.payload || {},
    note: requestPayload.note || '',
    status: 'pending',
    dmNote: '',
    createdAt: Date.now(),
    resolvedAt: null,
  });
  await setDoc(doc(db, 'sessions', sessionId, 'requests', id), docData);
  return docData;
}

export async function resolvePlayerRequest(sessionId, requestId, status, dmNote = '') {
  if (!sessionId || !requestId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'requests', requestId), {
    status,
    dmNote: dmNote || '',
    resolvedAt: Date.now(),
  });
}

export async function deletePlayerRequest(sessionId, requestId) {
  if (!sessionId || !requestId) return;
  await deleteDoc(doc(db, 'sessions', sessionId, 'requests', requestId));
}

export function subscribeToPlayerRequests(sessionId, callback) {
  if (!sessionId) return () => {};
  return onSnapshot(
    collection(db, 'sessions', sessionId, 'requests'),
    snapshot => {
      const items = snapshot.docs
        .map(d => d.data())
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      callback(items);
    },
    err => {
      console.error('[playerRequests] listener error', err);
    }
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Live Tactical Battleboard (DM → Players, plus optional player self-move)
// Stored at sessions/{sessionId}/tacticalBoard/current so the compressed map
// image has its own 1 MB Firestore document budget separate from session doc.
// ─────────────────────────────────────────────────────────────────────────────
export async function publishTacticalBoard(sessionId, boardPayload) {
  if (!sessionId || !boardPayload) return;
  const now = Date.now();
  const imageVersion = `${boardPayload.mapId || 'map'}_${now}`;
  const rawImageUrl = boardPayload.imageUrl || '';

  // Store the heavy map image in its own document so frequent token/fog/wall/ping updates
  // on `tacticalBoard/current` never re-transfer the ~400 KB image over onSnapshot (~95% egress savings).
  if (rawImageUrl) {
    await setDoc(
      doc(db, 'sessions', sessionId, 'tacticalBoard', 'image'),
      cleanUndefined({
        mapId: boardPayload.mapId || '',
        imageVersion,
        imageUrl: rawImageUrl,
        updatedAt: now,
      })
    );
  }

  await setDoc(
    doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'),
    cleanUndefined({
      active: true,
      mapId: boardPayload.mapId || '',
      title: boardPayload.title || 'Mapa táctico',
      imageUrl: '',
      imageVersion: rawImageUrl ? imageVersion : '',
      mapConfig: boardPayload.mapConfig || null,
      allowPlayerMove: Boolean(boardPayload.allowPlayerMove),
      tokens: boardPayload.tokens || {},
      cellLayers: boardPayload.cellLayers || {},
      pinnedAreas: Array.isArray(boardPayload.pinnedAreas) ? boardPayload.pinnedAreas : [],
      walls: Array.isArray(boardPayload.walls) ? boardPayload.walls : [],
      publicPins: Array.isArray(boardPayload.publicPins) ? boardPayload.publicPins : [],
      publicZones: Array.isArray(boardPayload.publicZones) ? boardPayload.publicZones : [],
      props: Array.isArray(boardPayload.props) ? boardPayload.props : [],
      showWallsToPlayers: Boolean(boardPayload.showWallsToPlayers),
      showMapToAbsentPlayers: Boolean(boardPayload.showMapToAbsentPlayers),
      viewBounds: boardPayload.viewBounds || null,
      visionConfig: boardPayload.visionConfig || null,
      lightingConfig: boardPayload.lightingConfig || null,
      lastPing: null,
      lastVfx: null,
      updatedAt: now,
    })
  );
}

export async function updateTacticalBoardTokens(sessionId, tokensMap) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    tokens: tokensMap || {},
    updatedAt: Date.now(),
  });
}

export async function updateTacticalBoardLayers(sessionId, cellLayers) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    cellLayers: cellLayers || {},
    updatedAt: Date.now(),
  });
}

export async function updateTacticalBoardPinnedAreas(sessionId, pinnedAreas) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    pinnedAreas: Array.isArray(pinnedAreas) ? pinnedAreas : [],
    updatedAt: Date.now(),
  });
}

export async function updateTacticalBoardWalls(sessionId, walls) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    walls: Array.isArray(walls) ? walls : [],
    updatedAt: Date.now(),
  });
}

export async function sendTacticalBoardPing(sessionId, ping) {
  if (!sessionId || !ping) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    lastPing: cleanUndefined({
      id: ping.id || `ping_${Date.now()}`,
      x: ping.x,
      y: ping.y,
      color: ping.color || '#facc15',
      name: ping.name || '',
      ts: Date.now(),
    }),
  });
}

export async function updateTacticalBoardProps(sessionId, props) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    props: Array.isArray(props) ? props : [],
    updatedAt: Date.now(),
  });
}

export async function sendTacticalBoardVfx(sessionId, vfx) {
  if (!sessionId || !vfx) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    lastVfx: cleanUndefined({
      id: vfx.id || `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...vfx,
      ts: Date.now(),
    }),
  });
}

export async function updateTacticalBoardSingleToken(sessionId, creatureId, pos) {
  if (!sessionId || !creatureId || !pos) return;
  await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
    [`tokens.${creatureId}.x`]: pos.x,
    [`tokens.${creatureId}.y`]: pos.y,
    updatedAt: Date.now(),
  });
}

export async function updateTacticalBoardSettings(sessionId, fields) {
  if (!sessionId || !fields) return;
  await updateDoc(
    doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'),
    cleanUndefined({ ...fields, updatedAt: Date.now() })
  );
}

export async function stopTacticalBoard(sessionId) {
  if (!sessionId) return;
  try {
    await updateDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'), {
      active: false,
      updatedAt: Date.now(),
    });
  } catch {
    // Document may not exist yet — safe to ignore
  }
}

export function subscribeToTacticalBoard(sessionId, callback) {
  if (!sessionId) return () => {};
  let cachedVersion = '';
  let cachedImageUrl = '';
  let latestData = null;
  let unsubscribed = false;
  let fetchSeq = 0;

  const unsub = onSnapshot(
    doc(db, 'sessions', sessionId, 'tacticalBoard', 'current'),
    snapshot => {
      if (!snapshot.exists()) {
        latestData = null;
        callback(null);
        return;
      }
      const data = snapshot.data();
      latestData = data;

      // Legacy fallback: if imageUrl is embedded directly in `current`, use it as-is
      if (data.imageUrl) {
        cachedVersion = data.imageVersion || data.mapId || '';
        cachedImageUrl = data.imageUrl;
        callback(data);
        return;
      }

      const ver = data.imageVersion || '';
      if (!ver || !data.active) {
        callback(data);
        return;
      }

      if (ver === cachedVersion && cachedImageUrl) {
        callback({ ...data, imageUrl: cachedImageUrl });
        return;
      }

      // Fetch the separate `tacticalBoard/image` document once per projected map version
      const mySeq = ++fetchSeq;
      callback({ ...data, imageUrl: '' });
      getDoc(doc(db, 'sessions', sessionId, 'tacticalBoard', 'image'))
        .then(imgSnap => {
          if (unsubscribed || mySeq !== fetchSeq) return;
          const imgData = imgSnap.exists() ? imgSnap.data() : null;
          cachedVersion = ver;
          cachedImageUrl = imgData?.imageUrl || '';
          if (latestData) {
            callback({ ...latestData, imageUrl: cachedImageUrl });
          }
        })
        .catch(err => {
          console.error('[tacticalBoard] image fetch error', err);
        });
    },
    err => {
      console.error('[tacticalBoard] listener error', err);
    }
  );

  return () => {
    unsubscribed = true;
    unsub();
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSessionJournal — Syncs revealed BG3-style story journal entries to players
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSessionJournal(sessionId, journalEntries = {}) {
  if (!sessionId) return;
  await updateDoc(doc(db, 'sessions', sessionId), {
    journalEntries: journalEntries || {},
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// updateActiveMerchantShop — Projects (or closes) a BG3-style merchant shop
// to all players in the active session and syncs live stock updates on purchase.
// ─────────────────────────────────────────────────────────────────────────────
export async function updateActiveMerchantShop(sessionId, shopPayload) {
  if (!sessionId) return;
  if (!shopPayload) {
    await updateDoc(doc(db, 'sessions', sessionId), {
      activeMerchantShop: null,
    });
    return;
  }
  const safeItems = Array.isArray(shopPayload.items)
    ? shopPayload.items.map(it => cleanUndefined(it))
    : [];
  await updateDoc(doc(db, 'sessions', sessionId), {
    activeMerchantShop: cleanUndefined({
      ...shopPayload,
      items: safeItems,
      updatedAt: Date.now(),
    }),
  });
}

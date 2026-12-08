import {
  doc, setDoc, updateDoc, getDoc, deleteDoc, collection, onSnapshot, deleteField,
} from 'firebase/firestore';
import { db } from './config.js';

// Fields that are excluded from the DM's debounced full-creature sync for editable creatures,
// to avoid overwriting player changes. When the DM edits any of these fields directly,
// App.jsx pushes them via immediateHpSync (updateSingleCreature).
export const PLAYER_EDITABLE_FIELDS = [
  'currentHp', 'tempHp', 'conditions', 'deathSaves', 'classResources', 'notes', 'items',
  'gold', 'silver', 'electrum', 'copper',
  'weapons', 'spells', 'preparedSpells', 'spellSlotsUsed', 'actionDescription',
  'legendaryActionsText', 'lairActionsText',
  'stats', 'savingThrowProfs', 'skillProfs', 'profBonus',
  'armorProf', 'weaponProf', 'spellcastingAbility',
  'backgroundLore',
];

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
// - Non-player creatures (enemy/boss/neutral) ONLY expose public combat info.
//   HP, AC, stats, weapons, RIV, DM notes, and secret mechanics never reach Firestore.
// - Player creatures strip any DM-only secret customMechanics (dmOnly === true).
export function sanitizeCreatureForSession(creature) {
  if (!creature) return null;

  if (creature.type === 'player') {
    const safe = cleanUndefined(creature);
    if (Array.isArray(safe.customMechanics)) {
      safe.customMechanics = safe.customMechanics.filter(m => !m?.dmOnly);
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
export async function createSession(dmId, creatures, round, turnIndex, playerCreatureIds) {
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
export async function updateSingleCreature(sessionId, creatureId, fields) {
  const update = {};
  Object.entries(fields || {}).forEach(([k, v]) => {
    if (v === undefined) return;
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
// stopSession
// ─────────────────────────────────────────────────────────────────────────────
export async function stopSession(sessionId, dmId) {
  await updateDoc(doc(db, 'sessions', sessionId), { active: false });
}

// ─────────────────────────────────────────────────────────────────────────────
// subscribeToSession
// Returns an unsubscribe function.
// ─────────────────────────────────────────────────────────────────────────────
export function subscribeToSession(sessionId, callback) {
  return onSnapshot(doc(db, 'sessions', sessionId), snapshot => {
    if (snapshot.exists()) callback(snapshot.data());
  });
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

// ─────────────────────────────────────────────────────────────────────────────
// Shared Module Resources
// Stored in subcollection sessions/{sessionId}/sharedResources/{resourceId}
// so each resource gets its own 1 MB Firestore document budget and private DM
// notes are never written to the cloud.
// ─────────────────────────────────────────────────────────────────────────────
export async function shareResourceToSession(sessionId, resourcePayload) {
  if (!sessionId || !resourcePayload?.id) return;
  await setDoc(
    doc(db, 'sessions', sessionId, 'sharedResources', resourcePayload.id),
    cleanUndefined(resourcePayload)
  );
}

export async function unshareResourceFromSession(sessionId, resourceId) {
  if (!sessionId || !resourceId) return;
  await deleteDoc(doc(db, 'sessions', sessionId, 'sharedResources', resourceId));
}

export function subscribeToSharedResources(sessionId, callback) {
  if (!sessionId) return () => {};
  return onSnapshot(
    collection(db, 'sessions', sessionId, 'sharedResources'),
    snapshot => {
      const items = snapshot.docs.map(d => d.data());
      callback(items);
    },
    err => {
      console.error('[sharedResources] listener error', err);
    }
  );
}

import {
  doc, setDoc, updateDoc, getDoc, deleteDoc, collection, onSnapshot,
} from 'firebase/firestore';
import { db } from './config.js';

// Fields the player is allowed to edit on their own creature.
// The DM sync skips these for canEdit creatures to avoid overwriting player changes.
// Fields that are excluded from the DM's debounced full-creature sync for editable creatures,
// to avoid overwriting player changes. Conditions are intentionally NOT here — the DM is
// authoritative on conditions and they must always propagate to players.
export const PLAYER_EDITABLE_FIELDS = [
  'currentHp', 'tempHp', 'conditions', 'deathSaves', 'classResources', 'notes', 'items',
  'gold', 'silver', 'electrum', 'copper',
  'weapons', 'spells', 'actionDescription',
  'legendaryActionsText', 'lairActionsText',
  'stats', 'savingThrowProfs', 'skillProfs', 'profBonus',
  'armorProf', 'weaponProf', 'spellcastingAbility',
  'backgroundLore',
];

// Generate a short session/token id
const shortId = () => Math.random().toString(36).slice(2, 8).toUpperCase();

// ─────────────────────────────────────────────────────────────────────────────
// createSession
// Creates a new Firestore session document.
// Returns { sessionId, playerLinks: { [creatureId]: shareToken } }
// ─────────────────────────────────────────────────────────────────────────────
export async function createSession(dmId, creatures, round, turnIndex, playerCreatureIds) {
  const sessionId = shortId();

  // Build creatures map (keyed by id)
  const creaturesMap = {};
  creatures.forEach(c => { creaturesMap[c.id] = c; });

  // Build players map with a unique shareToken per included player creature
  const players = {};
  playerCreatureIds.forEach(id => {
    players[id] = { canEdit: true, shareToken: shortId() };
  });

  await setDoc(doc(db, 'sessions', sessionId), {
    dmId,
    active: true,
    round,
    turnIndex,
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
// updateSessionCombatState  (round + turnIndex only)
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSessionCombatState(sessionId, { round, turnIndex }) {
  await updateDoc(doc(db, 'sessions', sessionId), { round, turnIndex });
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSessionCreatures
// Writes the full creatures map but skips PLAYER_EDITABLE_FIELDS for creatures
// where canEdit === true, so player edits are never overwritten by the DM debounce.
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSessionCreatures(sessionId, creatures, editableIds = []) {
  const editableSet = new Set(editableIds);
  const update = {};

  creatures.forEach(creature => {
    if (editableSet.has(creature.id)) {
      // Only sync non-player-editable fields for editable creatures
      const safe = { ...creature };
      PLAYER_EDITABLE_FIELDS.forEach(f => delete safe[f]);
      Object.entries(safe).forEach(([k, v]) => {
        update[`creatures.${creature.id}.${k}`] = v;
      });
    } else {
      update[`creatures.${creature.id}`] = creature;
    }
  });

  if (Object.keys(update).length > 0) {
    await updateDoc(doc(db, 'sessions', sessionId), update);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// updateSingleCreature
// Targeted field-level update — used by DM for immediate HP changes and by
// the player for their own edits.
// ─────────────────────────────────────────────────────────────────────────────
export async function updateSingleCreature(sessionId, creatureId, fields) {
  const update = {};
  Object.entries(fields).forEach(([k, v]) => {
    update[`creatures.${creatureId}.${k}`] = v;
  });
  await updateDoc(doc(db, 'sessions', sessionId), update);
}

// ─────────────────────────────────────────────────────────────────────────────
// setPlayerPermission
// ─────────────────────────────────────────────────────────────────────────────
export async function setPlayerPermission(sessionId, dmId, creatureId, canEdit) {
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`players.${creatureId}.canEdit`]: canEdit,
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

  return { creatureId: entry[0], canEdit: entry[1].canEdit };
}

// ─────────────────────────────────────────────────────────────────────────────
// appendRollEntry
// Appends a roll log entry using a timestamp-keyed map field so concurrent
// writes never collide or deduplicate.
// entry: { name, total, rolls, mod, label, ts }
// ─────────────────────────────────────────────────────────────────────────────
export async function appendRollEntry(sessionId, entry) {
  const key = `rollLog.${entry.ts}_${Math.random().toString(36).slice(2, 6)}`;
  await updateDoc(doc(db, 'sessions', sessionId), { [key]: entry });
}

export async function clearRollLog(sessionId) {
  await updateDoc(doc(db, 'sessions', sessionId), { rollLog: {} });
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared Module Resources (Phase 2)
// Stored in subcollection sessions/{sessionId}/sharedResources/{resourceId}
// so each resource gets its own 1 MB Firestore document budget and private DM
// notes are never written to the cloud.
// ─────────────────────────────────────────────────────────────────────────────
export async function shareResourceToSession(sessionId, resourcePayload) {
  if (!sessionId || !resourcePayload?.id) return;
  await setDoc(
    doc(db, 'sessions', sessionId, 'sharedResources', resourcePayload.id),
    resourcePayload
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

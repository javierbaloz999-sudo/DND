import { useState, useEffect, useRef, useCallback } from 'react';
import {
  resolvePlayerCreature,
  subscribeToSession,
  subscribeToSharedResources,
  updateSingleCreature,
  appendRollEntry,
  PLAYER_EDITABLE_FIELDS,
} from '../firebase/sessionService.js';

// ─────────────────────────────────────────────────────────────────────────────
// usePlayerSession
//
// Player-side hook. Subscribes to the Firestore session and exposes:
//   myCreature     – full creature object for this player
//   canEdit        – bool controlled by the DM
//   combatInfo     – { round, turnIndex, activeCreatureName }
//   partyInfo      – [{ id, name, currentHp, maxHp, conditions, type }] (players only)
//   enemies        – [{ id, name, conditions }] (name only)
//   loading / error / ended
//   updateMy*      – write-back functions (only fire when canEdit)
// ─────────────────────────────────────────────────────────────────────────────
export function usePlayerSession(sessionId, shareToken) {
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [ended,      setEnded]      = useState(false);
  const [myCreature, setMyCreature] = useState(null);
  const [canEdit,    setCanEdit]    = useState(false);
  const [combatInfo, setCombatInfo] = useState({ round: 1, turnIndex: -1, activeCreatureName: null });
  const [partyInfo,  setPartyInfo]  = useState([]);
  const [enemies,    setEnemies]    = useState([]);
  const [sharedResources, setSharedResources] = useState([]);

  const creatureIdRef = useRef(null);
  const unsubscribeRef = useRef(null);
  const unsubscribeResourcesRef = useRef(null);

  // ── Resolve shareToken → creatureId on mount ────────────────────────────
  useEffect(() => {
    if (!sessionId || !shareToken) {
      setError('Enlace inválido.');
      setLoading(false);
      return;
    }

    let cancelled = false;

    resolvePlayerCreature(sessionId, shareToken).then(result => {
      if (cancelled) return;
      if (!result) {
        setError('No se encontró tu personaje en esta sesión, o la sesión no está activa.');
        setLoading(false);
        return;
      }

      creatureIdRef.current = result.creatureId;
      setCanEdit(true);

      // Subscribe to DM-shared resources targeted to this player
      unsubscribeResourcesRef.current = subscribeToSharedResources(sessionId, items => {
        const mine = (items || [])
          .filter(item => Array.isArray(item.targetCreatureIds) && item.targetCreatureIds.includes(result.creatureId))
          .sort((a, b) => (b.sharedAt || 0) - (a.sharedAt || 0));
        setSharedResources(mine);
      });

      // Now subscribe to the live session
      unsubscribeRef.current = subscribeToSession(sessionId, data => {
        if (!data) return;

        if (!data.active) {
          setEnded(true);
          setLoading(false);
          return;
        }

        setCanEdit(true);

        const creatures = data.creatures || {};
        const mine = creatures[result.creatureId];
        if (!mine) return;

        setMyCreature(mine);

        // Combat info
        const allCreatures = Object.values(creatures);
        const sorted = [...allCreatures]
          .filter(c => c.inCombat !== false)
          .sort((a, b) => b.initiative - a.initiative);
        const activeName = sorted[data.turnIndex]?.name ?? null;
        setCombatInfo({
          round: data.round,
          turnIndex: data.turnIndex,
          activeCreatureName: activeName,
          sortedCreatures: sorted,
        });

        // Party info (player type only, excluding self for separate display)
        const party = allCreatures
          .filter(c => c.type === 'player')
          .map(c => ({
            id:         c.id,
            name:       c.name,
            currentHp:  c.currentHp,
            maxHp:      c.maxHp,
            tempHp:     c.tempHp,
            conditions: c.conditions || [],
            type:       c.type,
            isSelf:     c.id === result.creatureId,
          }));
        setPartyInfo(party);

        // Enemies: name + conditions only
        const enemyList = allCreatures
          .filter(c => c.type === 'enemy' || c.type === 'boss' || c.type === 'neutral')
          .map(c => ({
            id:         c.id,
            name:       c.name,
            type:       c.type,
            conditions: c.conditions || [],
          }));
        setEnemies(enemyList);

        setLoading(false);
      });
    }).catch(err => {
      if (!cancelled) {
        console.error('[player] resolve error', err);
        setError('Error al conectar con la sesión.');
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      if (unsubscribeRef.current) unsubscribeRef.current();
      if (unsubscribeResourcesRef.current) unsubscribeResourcesRef.current();
    };
  }, [sessionId, shareToken]);

  // ── Write-back helpers (only when canEdit) ───────────────────────────────
  const writeBack = useCallback(async (fields) => {
    if (!creatureIdRef.current) { console.warn('[player] writeBack: no creatureId'); return; }
    try {
      await updateSingleCreature(sessionId, creatureIdRef.current, fields);
    } catch (e) {
      console.error('[player] write error — check Firestore rules', e);
    }
  }, [sessionId]);

  // Generic update — writes any fields back to Firestore
  const updateMyCreature = useCallback((fields) => writeBack(fields), [writeBack]);

  const appendRoll = useCallback(async (entry) => {
    try { await appendRollEntry(sessionId, entry); }
    catch (e) { console.error('[player] appendRoll error', e); }
  }, [sessionId]);

  return {
    loading,
    error,
    ended,
    myCreature,
    canEdit,
    combatInfo,
    partyInfo,
    enemies,
    sharedResources,
    updateMyCreature,
    appendRoll,
  };
}

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  resolvePlayerCreature,
  subscribeToSession,
  subscribeToPlayerRequests,
  subscribeToTacticalBoard,
  createPlayerRequest,
  deletePlayerRequest,
  updateTacticalBoardSingleToken,
  sendTacticalBoardPing,
  updateSingleCreature,
  appendRollEntry,
  updateActiveMerchantShop,
} from '../firebase/sessionService.js';
import { filterRollLogForPlayer } from '../utils/playerPrivacy.js';

// ─────────────────────────────────────────────────────────────────────────────
// usePlayerSession
//
// Player-side hook. Subscribes to the Firestore session and exposes:
//   myCreature     – creature object for this player (without dmOnly mechanics)
//   canEdit        – live bool controlled by the DM
//   combatInfo     – { round, turnIndex, activeCreatureId, activeGroupId, activeCreatureName, sortedCreatures }
//   partyInfo      – [{ id, name, currentHp, maxHp, conditions, type, isSelf }]
//   enemies        – [{ id, name, type, conditions, isDefeated }]
//   loading / error / ended
//   updateMyCreature / appendRoll
// ─────────────────────────────────────────────────────────────────────────────
export function usePlayerSession(sessionId, shareToken) {
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [ended,      setEnded]      = useState(false);
  const [myCreature, setMyCreature] = useState(null);
  const [canEdit,    setCanEdit]    = useState(false);
  const [combatInfo, setCombatInfo] = useState({
    round: 1,
    turnIndex: -1,
    activeCreatureId: null,
    activeGroupId: null,
    activeCreatureName: null,
    sortedCreatures: [],
  });
  const [partyInfo,  setPartyInfo]  = useState([]);
  const [enemies,    setEnemies]    = useState([]);
  const [controlledCreatures, setControlledCreatures] = useState([]);
  const [sharedResources, setSharedResources] = useState([]);
  const [journalEntries, setJournalEntries] = useState([]);
  const [rollLog, setRollLog] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [tacticalBoard, setTacticalBoard] = useState(null);
  const [activeMerchantShop, setActiveMerchantShop] = useState(null);

  const creatureIdRef  = useRef(null);
  const creatureNameRef = useRef('');
  const canEditRef     = useRef(false);
  const unsubscribeRef = useRef(null);
  const unsubscribeRequestsRef = useRef(null);
  const unsubscribeBoardRef = useRef(null);
  const tacticalBoardRef = useRef(null);
  tacticalBoardRef.current = tacticalBoard;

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
      canEditRef.current = Boolean(result.canEdit);
      setCanEdit(Boolean(result.canEdit));

      // Subscribe to this player's permission requests to the DM
      unsubscribeRequestsRef.current = subscribeToPlayerRequests(sessionId, items => {
        const mine = (items || []).filter(r => r.creatureId === result.creatureId);
        setMyRequests(mine);
      });

      // Subscribe to live DM-projected tactical battleboard
      unsubscribeBoardRef.current = subscribeToTacticalBoard(sessionId, board => {
        setTacticalBoard(board && board.active ? board : null);
      });

      // Subscribe to the live session
      unsubscribeRef.current = subscribeToSession(sessionId, data => {
        if (!data) return;

        if (!data.active) {
          setEnded(true);
          setLoading(false);
          return;
        }

        const liveCanEdit = Boolean(data.players?.[result.creatureId]?.canEdit);
        canEditRef.current = liveCanEdit;
        setCanEdit(liveCanEdit);

        // Shared DM resources targeted to this player
        const rawShared = data.sharedResources || {};
        const myShared = Object.values(rawShared)
          .filter(item => item && Array.isArray(item.targetCreatureIds) && item.targetCreatureIds.includes(result.creatureId))
          .sort((a, b) => (b.sharedAt || 0) - (a.sharedAt || 0));
        setSharedResources(myShared);

        // Live projected BG3 merchant shop
        setActiveMerchantShop(
          data.activeMerchantShop && data.activeMerchantShop.active ? data.activeMerchantShop : null
        );

        // Revealed BG3-style story journal entries visible to this player
        const rawJournal = data.journalEntries || {};
        const myJournal = Object.values(rawJournal)
          .filter(entry =>
            entry && (
              !Array.isArray(entry.targetPlayerIds)
              || entry.targetPlayerIds.length === 0
              || entry.targetPlayerIds.includes(result.creatureId)
            )
          )
          .sort((a, b) => (b.revealedAt || 0) - (a.revealedAt || 0));
        setJournalEntries(myJournal);

        // Public & targeted roll log / chat messages (strict whisper & private request privacy)
        const rawLog = data.rollLog || {};
        const publicLog = filterRollLogForPlayer(Object.values(rawLog), result.creatureId)
          .sort((a, b) => (a.ts || 0) - (b.ts || 0));
        setRollLog(publicLog);

        const creatures = data.creatures || {};
        const rawMine = creatures[result.creatureId];
        if (!rawMine) {
          setError('Tu personaje fue retirado de esta sesión.');
          setLoading(false);
          return;
        }

        // Defense-in-depth: never expose DM-only secret mechanics on the player side
        const mine = Array.isArray(rawMine.customMechanics)
          ? { ...rawMine, customMechanics: rawMine.customMechanics.filter(m => !m?.dmOnly) }
          : rawMine;
        creatureNameRef.current = mine?.name || '';
        setMyCreature(mine);

        // Combat order: preserve exact DM creatureOrder when present, fallback to initiative desc
        const allCreatures = Object.values(creatures).filter(Boolean);
        const inCombat = allCreatures.filter(c => c.inCombat !== false);
        let sorted;
        if (Array.isArray(data.creatureOrder) && data.creatureOrder.length > 0) {
          const orderIdx = new Map(data.creatureOrder.map((id, i) => [id, i]));
          sorted = [...inCombat].sort((a, b) => {
            const ia = orderIdx.has(a.id) ? orderIdx.get(a.id) : Number.MAX_SAFE_INTEGER;
            const ib = orderIdx.has(b.id) ? orderIdx.get(b.id) : Number.MAX_SAFE_INTEGER;
            if (ia !== ib) return ia - ib;
            return (b.initiative ?? 0) - (a.initiative ?? 0);
          });
        } else {
          sorted = [...inCombat].sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0));
        }

        // Resolve exact active creature / group
        const activeCreatureId = data.activeCreatureId ?? null;
        const activeGroupId = data.activeGroupId ?? null;
        let resolvedTurnIndex = -1;
        let activeCreature = null;
        if (activeCreatureId) {
          resolvedTurnIndex = sorted.findIndex(c => c.id === activeCreatureId);
          activeCreature = resolvedTurnIndex >= 0 ? sorted[resolvedTurnIndex] : creatures[activeCreatureId] || null;
        } else if (typeof data.turnIndex === 'number' && data.turnIndex >= 0) {
          resolvedTurnIndex = data.turnIndex;
          activeCreature = sorted[data.turnIndex] || null;
        }

        const activeName = activeCreature
          ? (activeCreature.groupName || activeCreature.name || null)
          : null;

        setCombatInfo({
          round: data.round,
          turnIndex: resolvedTurnIndex,
          activeCreatureId: activeCreature?.id ?? activeCreatureId,
          activeGroupId: activeCreature?.groupId ?? activeGroupId,
          activeCreatureName: activeName,
          sortedCreatures: sorted,
        });

        // Party info (player type only — includes vision/sense fields for dynamic Darkvision)
        const party = allCreatures
          .filter(c => c.type === 'player')
          .map(c => ({
            id:           c.id,
            name:         c.name,
            currentHp:    c.currentHp,
            maxHp:        c.maxHp,
            tempHp:       c.tempHp,
            conditions:   c.conditions || [],
            type:         c.type,
            token:        c.token || '',
            tokenFrame:   c.tokenFrame || 'auto',
            tokenMode:    c.tokenMode || 'circle',
            groupId:      c.groupId || null,
            initiative:   c.initiative ?? 0,
            race:         c.race || '',
            species:      c.species || '',
            darkvision:   c.darkvision ?? null,
            senses:       c.senses || '',
            racialTraits: c.racialTraits || '',
            traits:       c.traits || '',
            notes:        c.id === result.creatureId ? (c.notes || '') : '',
            isSelf:       c.id === result.creatureId,
          }));
        setPartyInfo(party);

        // Enemies: public Fog-of-War fields only (include token artwork for tactical map)
        const enemyList = allCreatures
          .filter(c => c.type === 'enemy' || c.type === 'boss' || c.type === 'neutral')
          .map(c => ({
            id:         c.id,
            name:       c.name,
            type:       c.type,
            conditions: c.conditions || [],
            token:      c.token || '',
            tokenFrame: c.tokenFrame || 'auto',
            tokenMode:  c.tokenMode || 'circle',
            groupId:    c.groupId || null,
            initiative: c.initiative ?? 0,
            isDefeated: Boolean(c.isDefeated),
            isDead:     Boolean(c.isDefeated),
            healthTier: c.healthTier || (c.isDefeated ? 'Caído' : 'Ileso'),
          }));
        setEnemies(enemyList);

        // Full sheets for non-player creatures explicitly assigned to this player (controlledBy)
        const controlled = allCreatures
          .filter(c => c.id !== result.creatureId && c.controlledBy === result.creatureId);
        setControlledCreatures(controlled);

        setLoading(false);
      }, (err) => {
        if (err?.code === 'permission-denied') {
          setError('Sin permisos para acceder a esta sesión.');
          setLoading(false);
        } else if (!creatureNameRef.current) {
          setError('Se perdió la conexión con la sesión. Recarga la página para reconectar.');
          setLoading(false);
        }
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
      if (unsubscribeRequestsRef.current) unsubscribeRequestsRef.current();
      if (unsubscribeBoardRef.current) unsubscribeBoardRef.current();
    };
  }, [sessionId, shareToken]);

  // ── Write-back helpers (enforces live canEdit permission) ────────────────
  const writeBack = useCallback(async (fields) => {
    if (!creatureIdRef.current) { console.warn('[player] writeBack: no creatureId'); return; }
    if (!canEditRef.current) return;
    setMyCreature(prev => (prev ? { ...prev, ...fields } : prev));
    try {
      await updateSingleCreature(sessionId, creatureIdRef.current, fields);
    } catch (e) {
      console.error('[player] write error — check Firestore rules', e);
    }
  }, [sessionId]);

  const updateMyCreature = useCallback((fields) => writeBack(fields), [writeBack]);

  const appendRoll = useCallback(async (entry) => {
    try { await appendRollEntry(sessionId, entry); }
    catch (e) { console.error('[player] appendRoll error', e); }
  }, [sessionId]);

  const submitRequest = useCallback(async ({ kind, title, payload = {}, note = '' }) => {
    if (!creatureIdRef.current) return null;
    try {
      return await createPlayerRequest(sessionId, {
        creatureId: creatureIdRef.current,
        creatureName: creatureNameRef.current || 'Jugador',
        kind,
        title,
        payload,
        note,
      });
    } catch (e) {
      console.error('[player] submitRequest error', e);
      return null;
    }
  }, [sessionId]);

  const cancelRequest = useCallback(async (requestId) => {
    try { await deletePlayerRequest(sessionId, requestId); }
    catch (e) { console.error('[player] cancelRequest error', e); }
  }, [sessionId]);

  const moveMyToken = useCallback(async (pos, targetCreatureId = null) => {
    const idToMove = targetCreatureId || creatureIdRef.current;
    const board = tacticalBoardRef.current;
    if (!idToMove || !pos || !board?.active || !board?.allowPlayerMove || !board?.tokens?.[idToMove]) return;
    const isOwner = idToMove === creatureIdRef.current || board?.tokens?.[idToMove]?.controlledBy === creatureIdRef.current;
    if (!isOwner) return;
    try {
      await updateTacticalBoardSingleToken(sessionId, idToMove, pos);
    } catch (e) {
      console.error('[player] moveMyToken error', e);
    }
  }, [sessionId]);

  const sendBoardPing = useCallback(async (pos) => {
    const board = tacticalBoardRef.current;
    if (!pos || !board?.active) return;
    try {
      await sendTacticalBoardPing(sessionId, {
        x: pos.x,
        y: pos.y,
        color: '#38bdf8',
        name: creatureNameRef.current || 'Jugador',
      });
    } catch (e) {
      console.error('[player] sendBoardPing error', e);
    }
  }, [sessionId]);

  const updateMerchantShop = useCallback(async (shopPayload) => {
    if (!sessionId) return;
    try { await updateActiveMerchantShop(sessionId, shopPayload); }
    catch (e) { console.error('[player] updateMerchantShop error', e); }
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
    controlledCreatures,
    sharedResources,
    journalEntries,
    rollLog,
    myRequests,
    tacticalBoard,
    activeMerchantShop,
    updateMyCreature,
    updateMerchantShop,
    appendRoll,
    submitRequest,
    cancelRequest,
    moveMyToken,
    sendBoardPing,
  };
}

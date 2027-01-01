import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { computePlayerVisibleCombatInfo } from '../utils/playerPrivacy.js';
import { usePlayerSession } from '../hooks/usePlayerSession.js';
import PlayerHeader from './PlayerHeader.jsx';
import PlayerCharacterPanel from './PlayerCharacterPanel.jsx';
import PlayerCombatPanel from './PlayerCombatPanel.jsx';
import PlayerSharedResourcesPanel, { SharedResourceModal } from './PlayerSharedResourcesPanel.jsx';
import ExpandableDetails from './ExpandableDetails.jsx';
import DiceTray from './DiceTray.jsx';
const PlayerRequestModal = lazy(() => import('./PlayerRequestModal.jsx').then(m => ({ default: m.PlayerRequestModal })));
const PlayerTacticalMapPanel = lazy(() => import('./PlayerTacticalMapPanel.jsx'));
import VttGameLogTab from './vtt/VttGameLogTab.jsx';
const VttInventoryModal = lazy(() => import('./vtt/VttInventoryModal.jsx'));
import MerchantShopModal, { buildBuyerPurchasePatch } from './MerchantShopModal.jsx';
import { rollDice } from '../utils/dice.js';

const CharacterSheetExportModal = lazy(() => import('./CharacterSheetExportModal.jsx'));

const PLAYER_VIEW_MODE_KEY = 'dndTracker_PlayerViewMode';

const DETAIL_TABS = [
  { id: 'general',  label: 'General',  icon: 'ph-identification-card' },
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword'               },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand'          },
  { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap'      },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user'                },
  { id: 'diario',   label: 'Diario',   icon: 'ph-book-open-text'      },
  { id: 'mapa',     label: 'Mapa',     icon: 'ph-map-trifold'         },
  { id: 'recursos', label: 'Recursos', icon: 'ph-scroll'              },
  { id: 'chat',     label: 'Chat',     icon: 'ph-chat-circle-text'    },
];

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <i className="ph-bold ph-circle-notch text-[#8b6914] text-4xl animate-spin"></i>
        <p className="font-cinzel text-[#8b6914] text-sm">Conectando a la sesión…</p>
      </div>
    </div>
  );
}

function ErrorScreen({ message }) {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <i className="ph-bold ph-wifi-slash text-[#7a1c1c] text-4xl mb-4"></i>
        <h2 className="font-cinzel text-[#d4aa70] text-lg font-bold mb-2">Error de conexión</h2>
        <p className="text-[#8b6914] text-sm leading-relaxed">{message}</p>
        <p className="text-[#6b4c2a] text-xs mt-4">Verifica que el enlace sea correcto o contacta con tu DM.</p>
      </div>
    </div>
  );
}

function EndedScreen() {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <i className="ph-bold ph-moon text-[#8b6914] text-4xl mb-4"></i>
        <h2 className="font-cinzel text-[#d4aa70] text-lg font-bold mb-2">Sesión terminada</h2>
        <p className="text-[#8b6914] text-sm">El DM ha cerrado la sesión. ¡Hasta la próxima aventura!</p>
      </div>
    </div>
  );
}

export default function PlayerView({ sessionId, shareToken, isDark = false, onToggleTheme = null }) {
  const {
    loading, error, ended,
    myCreature, canEdit,
    combatInfo, partyInfo, enemies, controlledCreatures, sharedResources, journalEntries, rollLog, myRequests, tacticalBoard, activeMerchantShop,
    updateMyCreature,
    updateMerchantShop,
    appendRoll,
    submitRequest,
    cancelRequest,
    moveMyToken,
    sendBoardPing,
  } = usePlayerSession(sessionId, shareToken);

  const [activeTab,   setActiveTab]   = useState('combate');
  const [drawerTab,   setDrawerTab]   = useState('combate');
  const [sheetDrawerOpen, setSheetDrawerOpen] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  ));
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [lastSeenChatCount, setLastSeenChatCount] = useState(0);
  const prevPendingHaggleIdRef = useRef(null);
  const [selectedSheetId, setSelectedSheetId] = useState(null);
  const [preferClassicView, setPreferClassicView] = useState(() => {
    try {
      const saved = localStorage.getItem(PLAYER_VIEW_MODE_KEY);
      if (saved === 'sheet') return true;
      if (saved === 'map') return false;
    } catch { /* ignore */ }
    return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  });
  const setViewModePreference = (wantSheet) => {
    setPreferClassicView(wantSheet);
    try {
      localStorage.setItem(PLAYER_VIEW_MODE_KEY, wantSheet ? 'sheet' : 'map');
    } catch { /* ignore */ }
  };
  const [coinToast,   setCoinToast]   = useState(null);
  const [popOutDone,  setPopOutDone]  = useState(false);
  const [openResource, setOpenResource] = useState(null);
  const [resourceToast, setResourceToast] = useState(null);
  const [hasUnreadResources, setHasUnreadResources] = useState(false);
  const [journalToast, setJournalToast] = useState(null);
  const [hasUnreadJournal, setHasUnreadJournal] = useState(false);
  const [requestModal, setRequestModal] = useState(null); // null | { kind, data }
  const [requestToast, setRequestToast] = useState(null); // { tone, text }
  const [turnBanner, setTurnBanner] = useState(null); // { name, isSelf }
  const [dmChangeToast, setDmChangeToast] = useState(null); // { tone, icon, text }
  const [concPrompt, setConcPrompt] = useState(null); // { spellName, dc, damage }
  const [slotUndo, setSlotUndo] = useState(null); // { key, label, prevCurrent }
  const slotUndoTimerRef = useRef(null);
  const [merchantShopOpen, setMerchantShopOpen] = useState(false);
  const [bagModalOpen, setBagModalOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const lastMerchantOpenedAtRef = useRef(0);
  const seenResourceIdsRef = useRef(null);
  const resourceToastTimerRef = useRef(null);
  const seenJournalIdsRef = useRef(null);
  const journalToastTimerRef = useRef(null);
  const prevRequestStatusRef = useRef(null);
  const requestToastTimerRef = useRef(null);
  const prevBoardKeyRef = useRef('');
  const prevMyTurnKeyRef = useRef('');
  const turnBannerTimerRef = useRef(null);
  const prevVitalsRef = useRef(null);
  const dmChangeToastTimerRef = useRef(null);

  // Auto-open the BG3 merchant shop when the DM opens a new shop session
  useEffect(() => {
    if (!activeMerchantShop?.active) {
      setMerchantShopOpen(false);
      return;
    }
    const openedAt = activeMerchantShop.openedAt || 1;
    if (openedAt !== lastMerchantOpenedAtRef.current) {
      lastMerchantOpenedAtRef.current = openedAt;
      setMerchantShopOpen(true);
    }
  }, [activeMerchantShop?.active, activeMerchantShop?.openedAt]);

  const handlePlayerMerchantPurchase = async ({ buyer, item, qty, totalCp, priceStr }) => {
    const built = buildBuyerPurchasePatch(buyer, item, qty, totalCp);
    if (!built) {
      return { ok: false, text: 'No tienes suficientes monedas para esta compra.' };
    }

    await updateMyCreature(built.patch);

    // Decrement live stock in Firestore activeMerchantShop
    if (activeMerchantShop) {
      const nextItems = (activeMerchantShop.items || [])
        .map(it => {
          if (it.id !== item.id) return it;
          const rem = (Number(it.quantity ?? 1) || 1) - qty;
          return rem > 0 ? { ...it, quantity: rem } : null;
        })
        .filter(Boolean);
      await updateMerchantShop({
        ...activeMerchantShop,
        items: nextItems,
      });
    }

    // Notify DM & shared log so DM local NPC stock updates automatically
    const purchaseId = `mp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await appendRoll({
      id: purchaseId,
      purchaseId,
      kind: 'merchant_purchase',
      merchantId: activeMerchantShop?.merchantId || '',
      merchantName: activeMerchantShop?.merchantName || 'Mercader',
      itemId: item.id,
      itemName: item.name || item.title || 'Objeto',
      qty,
      priceStr,
      name: buyer.name || 'Jugador',
      text: `🛒 ${buyer.name} compró ${qty}× ${item.name || item.title} a ${activeMerchantShop?.merchantName || 'Mercader'} por ${priceStr}.`,
      ts: Date.now(),
    });

    return {
      ok: true,
      text: `Comprado ${qty}× ${item.name || item.title} por ${priceStr}${built.equippedWeapon ? ' (equipada en Combate)' : ''}.`,
    };
  };

  // Auto-switch desktop players into Map mode when a new map is projected (respects explicit Sheet preference and mobile default)
  useEffect(() => {
    const boardKey = tacticalBoard?.active ? `${tacticalBoard.mapId || 'map'}` : '';
    let savedPref = null;
    try { savedPref = localStorage.getItem(PLAYER_VIEW_MODE_KEY); } catch { /* ignore */ }
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
    if (boardKey && boardKey !== prevBoardKeyRef.current) {
      if (savedPref === 'map' || (savedPref !== 'sheet' && isDesktop)) {
        setPreferClassicView(false);
      }
    }
    prevBoardKeyRef.current = boardKey;
  }, [tacticalBoard?.active, tacticalBoard?.mapId]);

  const handlePopOut = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'popup');
    const pop = window.open(
      url.toString(),
      'dnd-player-panel',
      `width=420,height=${screen.availHeight},left=0,top=0,resizable=yes,scrollbars=yes`
    );
    if (!pop) {
      window.location.href = url.toString();
      return;
    }
    setPopOutDone(true);
  };
  const prevCoinsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const upd = (fields) => updateMyCreature?.(fields);

  const handlePlayerUsePortal = useCallback((portalInfo) => {
    if (!myCreature || !appendRoll || !portalInfo?.pinId) return;
    appendRoll({
      id: `pportal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'portal_use',
      pinId: portalInfo.pinId,
      pinLabel: portalInfo.title || 'Portal',
      sourceMapId: tacticalBoard?.mapId || '',
      targetMapId: portalInfo.targetMapId || '',
      targetMapTitle: portalInfo.targetMapTitle || 'Otra escena',
      playerCreatureId: myCreature.id,
      playerName: myCreature.name,
      senderCreatureId: myCreature.id,
      name: myCreature.name,
      text: `${myCreature.name} cruzó "${portalInfo.title || 'Portal'}" hacia ${portalInfo.targetMapTitle || 'otra escena'}.`,
      ts: Date.now(),
    });
  }, [myCreature, appendRoll, tacticalBoard?.mapId]);

  // Forward dice rolls to the DM's roll log via Firebase (honoring skipLog & Solo DM secret whisper)
  useEffect(() => {
    if (!myCreature || !appendRoll) return;
    const handler = (e) => {
      const { total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll, secret, skipLog } = e.detail || {};
      if (skipLog) return;
      appendRoll({
        name: myCreature.name,
        total,
        rolls,
        mod,
        label,
        ts,
        breakdown,
        dieSides,
        advMode,
        keptRoll,
        ...(secret ? { toDmOnly: true, senderCreatureId: myCreature.id, targetNames: ['DM'] } : {}),
      });
    };
    window.addEventListener('dnd-roll-result', handler);
    return () => window.removeEventListener('dnd-roll-result', handler);
  }, [myCreature?.id, myCreature?.name, appendRoll]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track spell concentration when casting from SpellCard in PlayerView
  useEffect(() => {
    if (!myCreature?.id || !canEdit) return;
    const handler = (e) => {
      if (e?.detail?.creatureId !== myCreature.id) return;
      const curConds = Array.isArray(myCreature.conditions) ? myCreature.conditions : [];
      if (!curConds.includes('Concentración')) {
        upd({ conditions: [...curConds, 'Concentración'] });
      }
    };
    window.addEventListener('dnd-set-concentration', handler);
    return () => window.removeEventListener('dnd-set-concentration', handler);
  }, [myCreature?.id, myCreature?.conditions, canEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  // Allow Expedition 33 / Hotbar inventory shortcut to open player's quick BG3 backpack
  useEffect(() => {
    if (!myCreature?.id) return;
    const onOpenInv = (e) => {
      if (!e?.detail?.creatureId || e.detail.creatureId === myCreature.id) {
        setBagModalOpen(true);
      }
    };
    window.addEventListener('dnd-open-vtt-inventory', onOpenInv);
    return () => window.removeEventListener('dnd-open-vtt-inventory', onOpenInv);
  }, [myCreature?.id]);

  const lastEndTurnTsRef = useRef(0);
  const handleEndMyTurn = useCallback(() => {
    if (!myCreature || !appendRoll) return;
    if (Date.now() - lastEndTurnTsRef.current < 1500) return;
    const isTurnNow = (combatInfo?.turnIndex ?? -1) >= 0 && (
      combatInfo?.activeCreatureId === myCreature.id
      || (Boolean(combatInfo?.activeGroupId) && myCreature.groupId === combatInfo.activeGroupId)
    );
    if (!isTurnNow) return;
    lastEndTurnTsRef.current = Date.now();
    appendRoll({
      id: `et_msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'end_turn',
      endTurnId: `et_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      creatureId: myCreature.id,
      name: myCreature.name,
      text: `⏭️ **${myCreature.name}** finaliza su turno.`,
      ts: Date.now(),
    });
  }, [myCreature, appendRoll, combatInfo?.turnIndex, combatInfo?.activeCreatureId, combatInfo?.activeGroupId]);

  // Fog-of-War, dynamic vision & scene-presence sanitized combat info
  const visibleCombatInfo = useMemo(() => computePlayerVisibleCombatInfo({
    combatInfo,
    tacticalBoard,
    myCreature,
    partyInfo,
    controlledCreatures,
  }), [combatInfo, tacticalBoard, myCreature, partyInfo, controlledCreatures]);

  const COIN_LABELS = { gold: 'Oro', electrum: 'Electrum', silver: 'Plata', copper: 'Cobre' };
  const COIN_KEYS = ['gold', 'electrum', 'silver', 'copper'];

  // Detect when the DM shares a new resource — show toast + unread badge
  useEffect(() => {
    const currentIds = new Set((sharedResources || []).map(r => `${r.id}:${r.sharedAt || 0}`));
    if (seenResourceIdsRef.current === null) {
      seenResourceIdsRef.current = currentIds;
      return;
    }
    const newest = (sharedResources || []).find(
      r => !seenResourceIdsRef.current.has(`${r.id}:${r.sharedAt || 0}`)
    );
    seenResourceIdsRef.current = currentIds;
    if (newest) {
      clearTimeout(resourceToastTimerRef.current);
      setResourceToast(newest);
      if (activeTab !== 'recursos') setHasUnreadResources(true);
      resourceToastTimerRef.current = setTimeout(() => setResourceToast(null), 6500);
    }
  }, [sharedResources, activeTab]);

  // Detect when the DM reveals a new BG3-style Journal entry — show toast + unread badge
  useEffect(() => {
    const currentIds = new Set((journalEntries || []).map(e => `${e.id}:${e.revealedAt || 0}`));
    if (seenJournalIdsRef.current === null) {
      seenJournalIdsRef.current = currentIds;
      return;
    }
    const newest = (journalEntries || []).find(
      e => !seenJournalIdsRef.current.has(`${e.id}:${e.revealedAt || 0}`)
    );
    seenJournalIdsRef.current = currentIds;
    if (newest) {
      clearTimeout(journalToastTimerRef.current);
      setJournalToast(newest);
      if (activeTab !== 'diario' && drawerTab !== 'diario') setHasUnreadJournal(true);
      journalToastTimerRef.current = setTimeout(() => setJournalToast(null), 6500);
    }
  }, [journalEntries, activeTab, drawerTab]);

  // Notify player when DM approves or rejects one of their requests
  useEffect(() => {
    const map = new Map((myRequests || []).map(r => [r.id, r.status]));
    if (prevRequestStatusRef.current === null) {
      prevRequestStatusRef.current = map;
      return;
    }
    const prev = prevRequestStatusRef.current;
    const resolved = (myRequests || []).find(
      r => r.status !== 'pending' && prev.get(r.id) === 'pending'
    );
    prevRequestStatusRef.current = map;
    if (resolved) {
      clearTimeout(requestToastTimerRef.current);
      setRequestToast({
        tone: resolved.status === 'approved' ? 'ok' : 'warn',
        text: resolved.status === 'approved'
          ? `DM aprobó: ${resolved.title}`
          : `DM rechazó: ${resolved.title}`,
      });
      requestToastTimerRef.current = setTimeout(() => setRequestToast(null), 5000);
    }
  }, [myRequests]);

  // Detect when the DM adds coins — show a toast notification
  useEffect(() => {
    if (!myCreature) return;
    const prev = prevCoinsRef.current;
    if (prev) {
      const received = COIN_KEYS
        .filter(k => (myCreature[k] || 0) > (prev[k] || 0))
        .map(k => `${(myCreature[k] || 0) - (prev[k] || 0)} de ${COIN_LABELS[k]}`);
      if (received.length > 0) {
        clearTimeout(toastTimerRef.current);
        setCoinToast(`Recibiste ${received.join(', ')}`);
        toastTimerRef.current = setTimeout(() => setCoinToast(null), 4000);
      }
    }
    prevCoinsRef.current = Object.fromEntries(COIN_KEYS.map(k => [k, myCreature[k] || 0]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCreature?.gold, myCreature?.silver, myCreature?.electrum, myCreature?.copper]);

  // Unified real-time feedback toast when HP, conditions, or inventory change
  useEffect(() => {
    if (!myCreature) return;
    const curHp = Number(myCreature.currentHp ?? 0);
    const curConds = Array.isArray(myCreature.conditions) ? myCreature.conditions.filter(Boolean) : [];
    const curItemIds = new Set((Array.isArray(myCreature.items) ? myCreature.items : []).map(it => it?.id || it?.name).filter(Boolean));
    const prev = prevVitalsRef.current;

    if (prev) {
      const showToast = (tone, icon, text) => {
        clearTimeout(dmChangeToastTimerRef.current);
        setDmChangeToast({ tone, icon, text });
        dmChangeToastTimerRef.current = setTimeout(() => setDmChangeToast(null), 4000);
      };

      const hpDelta = curHp - prev.hp;
      const addedConds = curConds.filter(c => !prev.conds.includes(c));
      const removedConds = prev.conds.filter(c => !curConds.includes(c));
      const newItems = (Array.isArray(myCreature.items) ? myCreature.items : [])
        .filter(it => {
          const k = it?.id || it?.name;
          return k && !prev.itemIds.has(k);
        })
        .map(it => it.name || it.title || 'Objeto');

      if (newItems.length > 0) {
        showToast('item', 'ph-backpack', `Nuevo objeto: ${newItems[0]}${newItems.length > 1 ? ` (+${newItems.length - 1})` : ''}`);
      } else if (addedConds.length > 0) {
        showToast('cond', 'ph-warning-circle', `Nuevo estado: ${addedConds.join(', ')}`);
      } else if (removedConds.length > 0) {
        showToast('heal', 'ph-check-circle', `Estado retirado: ${removedConds.join(', ')}`);
      } else if (hpDelta > 0) {
        showToast('heal', 'ph-heart', `+${hpDelta} PG (${curHp}/${myCreature.maxHp ?? 0})`);
      } else if (hpDelta < 0) {
        showToast('dmg', 'ph-drop', `${hpDelta} PG (${curHp}/${myCreature.maxHp ?? 0})`);
        const isConc = curConds.includes('Concentración') || Boolean(myCreature.concentrationSpell);
        if (isConc && curHp > 0) {
          const dmg = Math.abs(hpDelta);
          const dc = Math.max(10, Math.floor(dmg / 2));
          setConcPrompt({
            spellName: myCreature.concentrationSpell || 'Concentración',
            dc,
            damage: dmg,
          });
        } else if (curHp <= 0) {
          setConcPrompt(null);
        }
      }
    }

    prevVitalsRef.current = { hp: curHp, conds: curConds, itemIds: curItemIds };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCreature?.currentHp, myCreature?.conditions, myCreature?.items]);

  useEffect(() => () => {
    clearTimeout(dmChangeToastTimerRef.current);
    clearTimeout(slotUndoTimerRef.current);
  }, []);

  // Trigger a prominent "¡Es tu turno!" banner whenever the active turn switches to the player or a controlled creature
  const myControlledList = [myCreature, ...(controlledCreatures || [])].filter(Boolean);
  const activeTurnId = combatInfo?.activeCreatureId || null;
  const activeTurnGroupId = combatInfo?.activeGroupId || null;
  const activeRound = combatInfo?.round || 1;
  const activeControlledInTurn = (combatInfo?.turnIndex ?? -1) >= 0
    ? myControlledList.find(c => c.id === activeTurnId || (Boolean(activeTurnGroupId) && c.groupId === activeTurnGroupId)) || null
    : null;
  const isMyTurnNow = Boolean(activeControlledInTurn);

  useEffect(() => {
    const key = activeControlledInTurn ? `${activeRound}:${activeTurnId || activeTurnGroupId}` : '';
    if (key && key !== prevMyTurnKeyRef.current) {
      clearTimeout(turnBannerTimerRef.current);
      const isSelf = activeControlledInTurn.id === myCreature?.id;
      setTurnBanner({ name: activeControlledInTurn.name, isSelf });
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate([90, 50, 90]); } catch { /* ignore */ }
      }
      turnBannerTimerRef.current = setTimeout(() => setTurnBanner(null), 4500);
    } else if (!key) {
      setTurnBanner(null);
    }
    prevMyTurnKeyRef.current = key;
  }, [activeControlledInTurn?.id, activeRound, activeTurnId, activeTurnGroupId, myCreature?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(turnBannerTimerRef.current), []);

  // Track unread chat messages & auto-open Chat when DM asks THIS player for any interactive roll
  const pendingHaggleReq = (rollLog || []).find(
    e => (
      e?.kind === 'haggle_request'
      && e.targetCreatureId === myCreature?.id
      && !(rollLog || []).some(r => r?.kind === 'haggle_result' && r.requestId === e.requestId)
    ) || (
      e?.kind === 'check_request'
      && (!(Array.isArray(e.allowedCreatureIds) && e.allowedCreatureIds.length > 0) || e.allowedCreatureIds.includes(myCreature?.id))
      && !(rollLog || []).some(r => r?.kind === 'check_result' && r.requestId === e.requestId && r.playerCreatureId === myCreature?.id)
    ) || (
      e?.kind === 'save_request'
      && (!(Array.isArray(e.allowedCreatureIds) && e.allowedCreatureIds.length > 0) || e.allowedCreatureIds.includes(myCreature?.id))
      && !(rollLog || []).some(r => r?.kind === 'save_result' && r.requestId === e.requestId && r.playerCreatureId === myCreature?.id)
    ) || (
      e?.kind === 'initiative_request'
      && (!(Array.isArray(e.allowedCreatureIds) && e.allowedCreatureIds.length > 0) || e.allowedCreatureIds.includes(myCreature?.id))
      && !(rollLog || []).some(r => r?.kind === 'initiative_result' && r.requestId === e.requestId && r.playerCreatureId === myCreature?.id)
    )
  ) || null;
  const unreadChatCount = Math.max(0, (rollLog || []).length - lastSeenChatCount);

  useEffect(() => {
    if (chatDrawerOpen || activeTab === 'chat' || drawerTab === 'chat') {
      setLastSeenChatCount((rollLog || []).length);
    }
  }, [chatDrawerOpen, activeTab, drawerTab, rollLog?.length]);

  useEffect(() => {
    if (pendingHaggleReq?.requestId && pendingHaggleReq.requestId !== prevPendingHaggleIdRef.current) {
      prevPendingHaggleIdRef.current = pendingHaggleReq.requestId;
      setChatDrawerOpen(true);
      setActiveTab('chat');
    }
  }, [pendingHaggleReq?.requestId]);

  if (loading) return <LoadingScreen />;
  if (error)   return <ErrorScreen message={error} />;
  if (ended)   return <EndedScreen />;
  if (!myCreature) return <ErrorScreen message="No se encontró tu personaje en esta sesión." />;

  if (popOutDone) return (
    <div className="min-h-screen bg-[#1a1008] flex flex-col items-center justify-center gap-4 px-6 text-center">
      <i className="ph-bold ph-check-circle text-[#5aaa5a] text-5xl" />
      <p className="font-cinzel text-[#d4aa70] text-base font-bold">Panel lateral abierto</p>
      <p className="text-[#c9a96e] text-sm max-w-xs">
        La hoja compacta se abrió en una ventana aparte. Puedes volver a mostrarla aquí si lo prefieres.
      </p>
      <div className="flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={() => setPopOutDone(false)}
          className="px-4 py-2 rounded-lg font-cinzel font-bold text-sm bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] transition-colors"
        >
          Volver a esta pestaña
        </button>
        <button
          type="button"
          onClick={() => window.close()}
          className="px-4 py-2 rounded-lg font-cinzel font-bold text-sm text-[#f2e0b6] transition-colors"
          style={{ background: 'rgba(139,105,20,0.25)', border: '1px solid rgba(139,105,20,0.5)' }}
        >
          Cerrar pestaña
        </button>
      </div>
    </div>
  );

  const isMapProjectedMode = Boolean(tacticalBoard?.active && !preferClassicView);
  const pendingReqCount = (myRequests || []).filter(r => r.status === 'pending').length;

  const viewedCreature = (selectedSheetId && myControlledList.find(c => c.id === selectedSheetId)) || myCreature;
  const isViewingSelf = viewedCreature.id === myCreature.id;

  const renderExpandable = (tabKey, isNarrow = false, targetCreature = myCreature) => {
    const isSelfTarget = targetCreature.id === myCreature.id;
    const allowEditTarget = isSelfTarget && canEdit;
    return (
      <ExpandableDetails
        creature={targetCreature}
        activeTab={tabKey}
        journalEntries={journalEntries}
        readOnly={!allowEditTarget}
        isPlayerView={true}
        lockClassProfile={true}
        narrow={isNarrow}
        onUpdate={allowEditTarget ? ((id, fields) => upd(fields)) : (() => {})}
        onUpdateWeapon={allowEditTarget ? ((id, idx, field, value) => {
          // Players can only update active ammo selection or weapon charges
          if (field !== 'selectedAmmoId' && field !== 'charges') return;
          const w = [...(myCreature.weapons || [])];
          w[idx] = { ...w[idx], [field]: value };
          upd({ weapons: w });
        }) : (() => {})}
        onAddWeapon={() => {}}
        onRemoveWeapon={() => {}}
        onToggleResistance={() => {}}
        onToggleImmunity={() => {}}
        onToggleVulnerability={() => {}}
        onToggleArmorProf={() => {}}
        onToggleWeaponProf={() => {}}
        onAddSpell={() => {}}
        onAddSpells={allowEditTarget ? ((id, spells) => {
          const cur = new Set(myCreature.spells || []);
          spells.forEach(s => cur.add(s));
          upd({ spells: [...cur] });
        }) : (() => {})}
        onRemoveSpell={allowEditTarget ? ((id, name) => upd({ spells: (myCreature.spells || []).filter(s => s !== name) })) : (() => {})}
        onSetCharacterClass={() => {}}
        onSetCreatureLevel={() => {}}
        onUpdateClassResource={allowEditTarget ? ((id, name, current) => {
          const prevRes = myCreature.classResources?.[name];
          const prevCur = prevRes?.current;
          if (typeof prevCur === 'number' && prevCur !== current) {
            clearTimeout(slotUndoTimerRef.current);
            const niceLabel = /^slot(\d+)$/.test(name)
              ? `Ranura Nv.${name.slice(4)}`
              : name === 'pactSlots'
                ? 'Ranura de Pacto'
                : (prevRes?.label || name);
            setSlotUndo({ key: name, label: niceLabel, prevCurrent: prevCur });
            slotUndoTimerRef.current = setTimeout(() => setSlotUndo(null), 6500);
          }
          upd({ classResources: { ...myCreature.classResources, [name]: { ...prevRes, current } } });
        }) : (() => {})}
        onUpdateClassResourceMax={() => {}}
        onApplyRest={() => {}}
        onAddNote={allowEditTarget ? (() => {
          const note = { id: crypto.randomUUID?.() ?? Date.now().toString(36), text: '' };
          upd({ notes: [...(myCreature.notes || []), note] });
        }) : (() => {})}
        onRemoveNote={allowEditTarget ? ((id, noteId) => upd({ notes: (myCreature.notes || []).filter(n => n.id !== noteId) })) : (() => {})}
        onUpdateNote={allowEditTarget ? ((id, noteId, text) => upd({ notes: (myCreature.notes || []).map(n => n.id === noteId ? { ...n, text } : n) })) : (() => {})}
        onAddItem={() => {}}
        onRemoveItem={allowEditTarget ? ((id, itemId) => upd({ items: (myCreature.items || []).filter(i => i.id !== itemId) })) : (() => {})}
        onUpdateItem={allowEditTarget ? ((id, itemId, field, value) => {
          // Players can only consume (decrease) item quantity, never increase or edit item properties
          if (field !== 'quantity') return;
          const target = (myCreature.items || []).find(i => i.id === itemId);
          if (!target) return;
          const curQty = Number(target.quantity) || 0;
          const nextQty = Math.max(0, Math.min(curQty, Number(value) || 0));
          upd({ items: (myCreature.items || []).map(i => i.id === itemId ? { ...i, quantity: nextQty } : i) });
        }) : (() => {})}
        onRequestDM={(kind, data = {}) => setRequestModal({ kind, data })}
      />
    );
  };

  return (
    <div className={`${isMapProjectedMode ? 'h-screen overflow-hidden bg-[#0d0906]' : 'min-h-screen'} flex flex-col selection:bg-[#8b6914]/30`}>
      {!isMapProjectedMode && (
        <PlayerHeader
          characterName={myCreature.name}
          combatInfo={visibleCombatInfo}
          onPopOut={handlePopOut}
          onExportSheet={() => setExportSheetOpen(true)}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
        />
      )}

      {/* Subtle pulsing edge glow so the player always feels when it is THEIR turn */}
      {isMyTurnNow && <div className="pv-turn-vignette" aria-hidden="true" />}

      {/* Unified DM/Combat change toast (HP, conditions, new items) */}
      {dmChangeToast && (
        <div
          className={`fixed top-14 right-4 z-[62] flex items-center gap-2 px-3.5 py-2 rounded-xl border shadow-2xl text-xs font-bold backdrop-blur-md transition-all max-w-[85vw] ${
            dmChangeToast.tone === 'heal'
              ? 'bg-[#0f3322]/95 border-[#4ade80] text-[#dcfce7]'
              : dmChangeToast.tone === 'dmg'
                ? 'bg-[#3a1212]/95 border-[#f87171] text-[#fecaca]'
                : dmChangeToast.tone === 'cond'
                  ? 'bg-[#3b1d5a]/95 border-[#c084fc] text-[#f3e8ff]'
                  : 'bg-[#2c1a0e]/95 border-[#d4a84b] text-[#fde68a]'
          }`}
        >
          <i className={`ph-bold ${dmChangeToast.icon} text-sm flex-shrink-0`}></i>
          <span className="truncate">{dmChangeToast.text}</span>
          <button
            type="button"
            onClick={() => setDmChangeToast(null)}
            className="ml-1 opacity-70 hover:opacity-100"
            title="Cerrar"
          >
            ×
          </button>
        </div>
      )}

      {/* Quick Undo toast after spending/changing a spell slot or class resource */}
      {slotUndo && canEdit && (
        <div className="fixed bottom-4 left-4 z-[56] flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#24160b]/95 border border-[#d4a84b]/60 text-[#fde68a] shadow-xl backdrop-blur-md text-[11px] font-bold">
          <i className="ph-bold ph-clock-counter-clockwise text-[#f5d07a]"></i>
          <span className="max-w-[160px] truncate">{slotUndo.label} ajustado</span>
          <button
            type="button"
            onClick={() => {
              const cur = myCreature.classResources?.[slotUndo.key] || {};
              upd({ classResources: { ...myCreature.classResources, [slotUndo.key]: { ...cur, current: slotUndo.prevCurrent } } });
              clearTimeout(slotUndoTimerRef.current);
              setSlotUndo(null);
            }}
            className="px-2 py-0.5 rounded bg-[#d4a84b] hover:bg-[#f5d07a] text-[#1a0e05] font-extrabold text-[10px] transition-colors"
          >
            Deshacer
          </button>
          <button
            type="button"
            onClick={() => { clearTimeout(slotUndoTimerRef.current); setSlotUndo(null); }}
            className="opacity-70 hover:opacity-100 leading-none px-0.5"
            title="Cerrar"
          >
            ×
          </button>
        </div>
      )}

      {/* Quick Concentration Save prompt when taking damage while concentrating */}
      {concPrompt && (
        <div className="fixed bottom-16 right-4 z-[58] w-[280px] max-w-[90vw] rounded-2xl bg-[#2b1806]/95 border-2 border-[#f59e0b]/85 text-[#fef3c7] shadow-2xl backdrop-blur-md p-3">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <i className="ph-fill ph-sparkle text-[#fbbf24] animate-pulse flex-shrink-0"></i>
              <span className="font-cinzel font-bold text-xs truncate">Salvación de Concentración</span>
            </div>
            <button
              type="button"
              onClick={() => setConcPrompt(null)}
              className="text-[#fde68a]/70 hover:text-white leading-none px-1"
              title="Cerrar aviso"
            >
              ×
            </button>
          </div>
          <p className="text-[11px] text-[#fde68a]/90 leading-snug mb-2">
            Recibiste <strong>{concPrompt.damage}</strong> de daño con <strong>{concPrompt.spellName}</strong>.
            {' '}CD: <strong className="text-[#fbbf24]">{concPrompt.dc}</strong>
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const conScore = parseInt(myCreature.stats?.con);
                const conMod = Number.isNaN(conScore) ? 0 : Math.floor((conScore - 10) / 2);
                const pb = myCreature.profBonus || 2;
                const saveMod = myCreature.savingThrowProfs?.con ? conMod + pb : conMod;
                const notation = saveMod === 0 ? '1d20' : `1d20${saveMod > 0 ? '+' : ''}${saveMod}`;
                rollDice(notation, `Concentración · ${concPrompt.spellName} (CD ${concPrompt.dc})`);
                setConcPrompt(null);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#f59e0b] text-white font-bold text-[11px] transition-colors"
            >
              <i className="ph-bold ph-dice-twenty"></i>
              Tirar CON
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  upd({
                    conditions: (myCreature.conditions || []).filter(c => c !== 'Concentración'),
                    concentrationSpell: '',
                  });
                  setConcPrompt(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#7a1c1c]/80 hover:bg-[#991b1b] text-[#fee2e2] font-bold text-[11px] transition-colors"
              >
                Soltar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Persistent active Concentration badge with 1-click drop button */}
      {((myCreature.conditions || []).includes('Concentración') || Boolean(myCreature.concentrationSpell)) && (
        <div className="fixed bottom-4 right-4 z-[55] flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#3b1f06]/95 border border-[#f59e0b]/80 text-[#fde68a] shadow-xl backdrop-blur-md text-[11px] font-bold">
          <i className="ph-fill ph-sparkle text-xs text-[#fbbf24] animate-pulse"></i>
          <span className="max-w-[170px] truncate">
            {myCreature.concentrationSpell ? `Conc.: ${myCreature.concentrationSpell}` : 'Concentración activa'}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                upd({
                  conditions: (myCreature.conditions || []).filter(c => c !== 'Concentración'),
                  concentrationSpell: '',
                });
              }}
              title="Soltar concentración"
              className="w-4 h-4 rounded-full bg-black/35 hover:bg-[#991b1b] text-[#fde68a] hover:text-white flex items-center justify-center text-[10px] leading-none transition-colors"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* "¡ES TU TURNO!" prominent floating banner */}
      {turnBanner && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#5c3317] via-[#8b5a14] to-[#5c3317] border-2 border-[#facc15] text-[#fef9c3] shadow-2xl animate-bounce max-w-[92vw]">
          <i className="ph-bold ph-swords text-xl text-[#facc15] flex-shrink-0"></i>
          <div className="leading-tight">
            <div className="font-cinzel font-black text-sm sm:text-base tracking-wide text-[#fef08a]">
              {turnBanner.isSelf ? '¡ES TU TURNO!' : `¡ES EL TURNO DE ${turnBanner.name.toUpperCase()}!`}
            </div>
            <div className="text-[10.5px] text-[#f2e0b6]/90 font-semibold">
              Ronda {activeRound} · Ya puedes actuar y mover tu peana
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTurnBanner(null)}
            className="ml-1 p-1 rounded-lg hover:bg-black/25 text-[#fef08a]/80 hover:text-white transition-colors"
            title="Cerrar aviso"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      {/* Quick 1-click Death Save prompt when it's this player's turn at 0 HP */}
      {isMyTurnNow && (myCreature.currentHp ?? 1) <= 0 && canEdit && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[58] flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-[#2a0c0c]/95 border-2 border-[#ef4444] text-[#fecaca] shadow-2xl max-w-[92vw]">
          <i className="ph-fill ph-skull text-lg text-[#f87171] animate-pulse flex-shrink-0"></i>
          <div className="text-xs leading-tight">
            <div className="font-cinzel font-black text-[#fee2e2]">Estás a 0 PG</div>
            <div className="text-[10px] text-[#fca5a5]/90">
              Éxitos: {myCreature.deathSaves?.successes || 0}/3 · Fallos: {myCreature.deathSaves?.failures || 0}/3
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const d20 = Math.floor(Math.random() * 20) + 1;
              const ds = myCreature.deathSaves || { successes: 0, failures: 0 };
              if (d20 === 20) {
                upd({ currentHp: 1, deathSaves: { successes: 0, failures: 0 } });
                appendRoll?.({
                  id: `pds_${Date.now()}`,
                  kind: 'chat',
                  name: myCreature.name,
                  text: `💀 **Salvación de Muerte (20 Natural)**: ¡${myCreature.name} recupera **1 PG** y vuelve consciente!`,
                  ts: Date.now(),
                });
              } else if (d20 === 1) {
                const nf = Math.min(3, (ds.failures || 0) + 2);
                upd({ deathSaves: { ...ds, failures: nf } });
                appendRoll?.({
                  id: `pds_${Date.now()}`,
                  kind: 'chat',
                  name: myCreature.name,
                  text: `💀 **Salvación de Muerte (1 Natural)**: ${myCreature.name} acumula **2 fallos** (${nf}/3).`,
                  ts: Date.now(),
                });
              } else if (d20 >= 10) {
                const ns = Math.min(3, (ds.successes || 0) + 1);
                upd({ deathSaves: { ...ds, successes: ns } });
                appendRoll?.({
                  id: `pds_${Date.now()}`,
                  kind: 'chat',
                  name: myCreature.name,
                  text: `💀 **Salvación de Muerte (${d20})**: Éxito para ${myCreature.name} (${ns}/3).`,
                  ts: Date.now(),
                });
              } else {
                const nf = Math.min(3, (ds.failures || 0) + 1);
                upd({ deathSaves: { ...ds, failures: nf } });
                appendRoll?.({
                  id: `pds_${Date.now()}`,
                  kind: 'chat',
                  name: myCreature.name,
                  text: `💀 **Salvación de Muerte (${d20})**: Fallo para ${myCreature.name} (${nf}/3).`,
                  ts: Date.now(),
                });
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-[#b91c1c] hover:bg-[#dc2626] border border-[#fca5a5]/70 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors flex-shrink-0"
          >
            <i className="ph-bold ph-dice-twenty text-sm"></i>
            <span>Tirar (1d20)</span>
          </button>
        </div>
      )}

      {/* Quick 1-click Initiative roll prompt when combat starts and this PC has no initiative yet */}
      {(combatInfo?.turnIndex ?? -1) >= 0 && !isMyTurnNow && (!myCreature.initiative || Number(myCreature.initiative) === 0) && appendRoll && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[57] flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#16100a]/95 border border-[#d4a84b]/75 text-[#f2e0b6] shadow-2xl max-w-[92vw]">
          <i className="ph-bold ph-swords text-base text-[#facc15] flex-shrink-0"></i>
          <span className="text-xs font-bold">¡Combate iniciado!</span>
          <button
            type="button"
            onClick={() => {
              const dexMod = Math.floor(((Number(myCreature.stats?.dex) || 10) - 10) / 2);
              const d20 = Math.floor(Math.random() * 20) + 1;
              const total = d20 + dexMod;
              const modStr = dexMod >= 0 ? `+${dexMod}` : `${dexMod}`;
              appendRoll({
                id: `pinit_${Date.now()}`,
                kind: 'roll',
                name: myCreature.name,
                label: `Iniciativa — ${myCreature.name}`,
                rolls: [d20],
                mod: dexMod,
                total,
                dieSides: 20,
                text: `⚔️ Iniciativa de ${myCreature.name}: **${total}** (${d20}${modStr})`,
                ts: Date.now(),
              });
            }}
            className="px-2.5 py-1 rounded-xl bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-xs font-extrabold inline-flex items-center gap-1 transition-colors flex-shrink-0"
          >
            <i className="ph-bold ph-dice-twenty text-sm"></i>
            <span>Tirar Iniciativa</span>
          </button>
        </div>
      )}

      {/* Coin received toast */}
      {coinToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-[#2a5c1a] text-white px-5 py-3 rounded-xl shadow-xl text-sm font-bold animate-in fade-in slide-in-from-bottom-2 duration-300">
          <i className="ph-bold ph-coins text-base text-[#a8e090]"></i>
          <span>{coinToast}</span>
        </div>
      )}

      {/* New DM shared resource toast */}
      {resourceToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#1a3a6b] text-[#f2e0b6] border border-[#d4a84b]/60 px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-bold max-w-[92vw]">
          <i className="ph-bold ph-scroll text-base text-[#d4a84b] flex-shrink-0"></i>
          <span className="truncate">El DM compartió: {resourceToast.title || 'Nuevo recurso'}</span>
          <button
            type="button"
            onClick={() => {
              setOpenResource(resourceToast);
              setResourceToast(null);
              setHasUnreadResources(false);
            }}
            className="bg-[#d4a84b] text-[#1a0e05] px-2.5 py-1 rounded-lg text-xs font-bold flex-shrink-0 hover:bg-[#e5bd62] transition-colors"
          >
            Ver
          </button>
          <button
            type="button"
            onClick={() => setResourceToast(null)}
            className="opacity-70 hover:opacity-100 flex-shrink-0"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      {journalToast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#24160b] text-[#f2e0b6] border-2 border-[#d4a84b]/75 px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-bold max-w-[92vw]">
          <i className="ph-bold ph-book-open-text text-lg text-[#d4a84b] flex-shrink-0"></i>
          <div className="min-w-0">
            <div className="text-[10px] font-cinzel uppercase tracking-wider text-[#d4a84b]">
              Diario actualizado{journalToast.quest ? ` · ${journalToast.quest}` : ''}
            </div>
            <div className="truncate">{journalToast.title}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isMapProjectedMode) {
                setSheetDrawerOpen(true);
                setDrawerTab('diario');
              } else {
                setActiveTab('diario');
              }
              setJournalToast(null);
              setHasUnreadJournal(false);
            }}
            className="bg-[#d4a84b] text-[#1a0e05] px-2.5 py-1 rounded-lg text-xs font-bold flex-shrink-0 hover:bg-[#e5bd62] transition-colors"
          >
            Abrir
          </button>
          <button
            type="button"
            onClick={() => setJournalToast(null)}
            className="opacity-70 hover:opacity-100 flex-shrink-0"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      <SharedResourceModal
        resource={openResource}
        onClose={() => setOpenResource(null)}
      />

      {requestToast && (
        <div className={`fixed bottom-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-xl text-xs sm:text-sm font-bold text-white ${
          requestToast.tone === 'ok' ? 'bg-[#1a5c2a]' : 'bg-[#7a1c1c]'
        }`}>
          <i className={`ph-bold ${requestToast.tone === 'ok' ? 'ph-check-circle' : 'ph-x-circle'} text-base`}></i>
          <span>{requestToast.text}</span>
        </div>
      )}

      {requestModal && (
        <Suspense fallback={null}>
          <PlayerRequestModal
            initialKind={requestModal.kind}
            initialData={requestModal.data || {}}
            myRequests={myRequests}
            onSubmit={async (req) => {
              const res = await submitRequest(req);
              if (res) {
                clearTimeout(requestToastTimerRef.current);
                setRequestToast({ tone: 'ok', text: `Solicitud enviada al DM: ${req.title}` });
                requestToastTimerRef.current = setTimeout(() => setRequestToast(null), 4000);
              }
            }}
            onCancelRequest={cancelRequest}
            onClose={() => setRequestModal(null)}
          />
        </Suspense>
      )}

      {isMapProjectedMode ? (
        /* ── Fullscreen Interactive Map Mode (auto-activated when DM projects) ── */
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {/* Collapsible Left Character Sheet Drawer */}
          {sheetDrawerOpen && (
            <aside className="absolute inset-y-0 left-0 lg:static w-[340px] max-w-[90vw] flex-shrink-0 bg-[#f2e8d5] text-[#2c1a0e] border-r-2 border-[#8b6914]/60 flex flex-col overflow-hidden shadow-2xl z-40 lg:z-30">
              <div className="px-3 py-2 bg-[#1c120a] text-[#f2e0b6] border-b border-[#8b6914]/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <i className={`ph-bold ${isViewingSelf ? 'ph-user-circle text-[#d4a84b]' : 'ph-paw-print text-[#38bdf8]'} text-base`}></i>
                  <span className="font-cinzel font-bold text-xs truncate">{viewedCreature.name}</span>
                  {(!canEdit || !isViewingSelf) && (
                    <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#2c1a0e] text-[#a08060] border border-[#8b6914]/40 flex-shrink-0">
                      {!isViewingSelf ? 'Controlada' : 'Solo lectura'}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setRequestModal({ kind: 'item', data: {} })}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2d08b] text-[10px] font-bold"
                    title="Pedir un objeto, hechizo, descanso o cambio al DM"
                  >
                    <i className="ph-bold ph-hand-waving text-xs"></i>
                    <span>Pedir</span>
                    {pendingReqCount > 0 && (
                      <span className="px-1 rounded-full bg-[#7a1c1c] text-white text-[9px]">{pendingReqCount}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetDrawerOpen(false)}
                    className="p-1 rounded-md hover:bg-[#3d2512] text-[#c9a96e] hover:text-white"
                    title="Ocultar ficha"
                  >
                    <i className="ph-bold ph-x text-xs"></i>
                  </button>
                </div>
              </div>

              {/* Controlled Creatures Switcher (own PC + assigned summons/NPCs) */}
              {myControlledList.length > 1 && (
                <div className="px-2.5 py-1.5 bg-[#25180d] border-b border-[#8b6914]/40 flex items-center gap-1 overflow-x-auto">
                  {myControlledList.map(c => {
                    const active = c.id === viewedCreature.id;
                    const isPc = c.id === myCreature.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedSheetId(c.id)}
                        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10.5px] font-bold whitespace-nowrap border transition-colors ${
                          active
                            ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                            : 'bg-[#1c120a] border-[#8b6914]/35 text-[#c9a96e] hover:text-[#f2e0b6]'
                        }`}
                      >
                        {c.token ? (
                          <img src={c.token} alt="" className="w-4 h-4 rounded-full object-cover" />
                        ) : (
                          <i className={`ph-bold ${isPc ? 'ph-user' : 'ph-paw-print'} text-[10px]`}></i>
                        )}
                        <span className="max-w-[100px] truncate">{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                <PlayerCharacterPanel
                  creature={viewedCreature}
                  canEdit={isViewingSelf && canEdit}
                  onUpdate={isViewingSelf ? updateMyCreature : undefined}
                  onOpenSpecial={() => setDrawerTab('especial')}
                  onRequestDM={(kind, data = {}) => setRequestModal({ kind, data })}
                />

                {/* Compact Sheet Tabs inside Drawer */}
                <div className="sidebar-panel rounded-xl overflow-hidden">
                  <div className="sidebar-panel-header px-1.5 py-1.5 flex items-center gap-1 flex-wrap">
                    {[
                      { id: 'combate',  label: 'Combate',  icon: 'ph-sword'          },
                      { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand'     },
                      { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap' },
                      { id: 'perfil',   label: 'Perfil',   icon: 'ph-user'           },
                      { id: 'especial', label: 'Especial', icon: 'ph-sparkle'        },
                      { id: 'diario',   label: 'Diario',   icon: 'ph-book-open-text' },
                      { id: 'grupo',    label: 'Grupo',    icon: 'ph-users-three'    },
                      { id: 'recursos', label: 'Recursos', icon: 'ph-scroll'         },
                      { id: 'chat',     label: 'Chat',     icon: 'ph-chat-circle-text' },
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setDrawerTab(tab.id);
                          if (tab.id === 'recursos') setHasUnreadResources(false);
                          if (tab.id === 'diario') setHasUnreadJournal(false);
                        }}
                        className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-cinzel font-bold transition-colors ${
                          drawerTab === tab.id
                            ? 'bg-[#3d2512] text-[#f2e0b6]'
                            : 'text-[#6b4c2a] hover:bg-[#e0ccaa]/60 hover:text-[#2c1a0e]'
                        }`}
                      >
                        <i className={`ph-bold ${tab.icon} text-[11px]`}></i>
                        <span>{tab.label}</span>
                        {tab.id === 'recursos' && (sharedResources || []).length > 0 && (
                          <span className={`text-[9px] px-1 rounded-full ${hasUnreadResources ? 'bg-[#7a1c1c] text-white animate-pulse' : 'bg-[#8b6914]/25 text-[#6b4c2a]'}`}>
                            {sharedResources.length}
                          </span>
                        )}
                        {tab.id === 'chat' && (
                  pendingHaggleReq ? (
                    <span className="ml-0.5 text-[9px] px-1.5 rounded-full bg-[#d4a84b] text-[#1a0e05] font-black animate-pulse" title="¡Tienes una tirada pendiente!">
                      d20
                    </span>
                  ) : drawerTab !== 'chat' && unreadChatCount > 0 ? (
                    <span className="ml-0.5 px-1.5 rounded-full bg-[#7a1c1c] text-white text-[9px] font-black">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  ) : null
                )}
                {tab.id === 'diario' && (journalEntries || []).length > 0 && (
                          <span className={`text-[9px] px-1 rounded-full ${hasUnreadJournal ? 'bg-[#d4a84b] text-[#1a0e05] animate-pulse' : 'bg-[#8b6914]/25 text-[#6b4c2a]'}`}>
                            {journalEntries.length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="p-2.5">
                    {drawerTab === 'recursos' ? (
                      <PlayerSharedResourcesPanel
                        resources={sharedResources}
                        onOpenResource={setOpenResource}
                      />
                    ) : drawerTab === 'chat' ? (
                      <div className="h-[380px] rounded-xl overflow-hidden border border-[#8b6914]/30">
                        <VttGameLogTab
                          entries={rollLog}
                          senderName={myCreature.name}
                          isPlayer={true}
                          currentCreature={myCreature}
                          recipients={(partyInfo || []).filter(p => p.id !== myCreature.id).map(p => ({ id: p.id, name: p.name }))}
                          onSendEntry={appendRoll}
                        />
                      </div>
                    ) : drawerTab === 'grupo' ? (
                      <PlayerCombatPanel
                        combatInfo={visibleCombatInfo}
                        partyInfo={partyInfo}
                        enemies={enemies}
                      />
                    ) : (
                      renderExpandable(drawerTab, true, viewedCreature)
                    )}
                  </div>
                </div>
              </div>
            </aside>
          )}

          {/* Full-viewport Interactive Tactical Map */}
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center bg-[#0d0805] text-[#d4a84b] gap-2 text-xs font-cinzel">
                <i className="ph-bold ph-circle-notch animate-spin text-base"></i>
                <span>Cargando mapa táctico...</span>
              </div>
            }
          >
          <PlayerTacticalMapPanel
            fullViewportMode={true}
            tacticalBoard={tacticalBoard}
            myCreatureId={myCreature.id}
            mySpeedFt={myCreature.speed ?? 30}
            myConditions={myCreature.conditions || []}
            myExhaustionLevel={myCreature.exhaustionLevel || 1}
            partyInfo={partyInfo}
            enemies={enemies}
            controlledCreatures={controlledCreatures}
            round={combatInfo?.round ?? 1}
            turnIndex={combatInfo?.turnIndex ?? -1}
            activeCreatureId={combatInfo?.activeCreatureId || null}
            activeGroupId={combatInfo?.activeGroupId || null}
            onMoveMyToken={moveMyToken}
            onSendPing={sendBoardPing}
            onUsePortal={handlePlayerUsePortal}
            myCreature={myCreature}
            canEdit={canEdit}
            onUpdateMyCreature={upd}
            onSendLogEntry={appendRoll}
            onEndMyTurn={handleEndMyTurn}
            onOpenBackpack={() => setBagModalOpen(true)}
            onClickMyToken={(cid) => {
              if (cid) setSelectedSheetId(cid);
              setSheetDrawerOpen(true);
            }}
            extraHeaderLeft={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSheetDrawerOpen(v => !v)}
                  title="Abrir / cerrar mi hoja de personaje"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    sheetDrawerOpen
                      ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                      : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/55 text-[#f2d08b]'
                  }`}
                >
                  <i className="ph-bold ph-user-circle text-xs"></i>
                  <span>Mi Ficha</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBagModalOpen(true)}
                  title="Abrir mi mochila rápida (BG3)"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#d4a84b]/55 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2d08b] text-[11px] font-bold transition-colors"
                >
                  <i className="ph-bold ph-backpack text-xs"></i>
                  <span className="hidden sm:inline">Mochila</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChatDrawerOpen(v => !v)}
                  title="Abrir / cerrar Chat y tiradas en vivo"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    chatDrawerOpen
                      ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                      : pendingHaggleReq
                      ? 'bg-[#8b6914] border-[#fde68a] text-white animate-pulse'
                      : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/55 text-[#f2d08b]'
                  }`}
                >
                  <i className="ph-bold ph-chat-circle-text text-xs"></i>
                  <span>Chat</span>
                  {pendingHaggleReq ? (
                    <span className="px-1.5 rounded-full bg-[#1a0e05] text-[#fde68a] text-[9px] font-black">
                      d20
                    </span>
                  ) : !chatDrawerOpen && unreadChatCount > 0 ? (
                    <span className="px-1.5 rounded-full bg-[#7a1c1c] text-white text-[9px] font-black">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  ) : null}
                </button>
                {visibleCombatInfo?.turnIndex >= 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2c1a0e] border border-[#8b6914]/50 text-[10.5px] font-bold text-[#f2e0b6]">
                    <span className="font-cinzel text-[#d4a84b]">R{visibleCombatInfo.round}</span>
                    {visibleCombatInfo.activeCreatureName && (
                      <span className="truncate max-w-[110px]">· {visibleCombatInfo.activeCreatureName}</span>
                    )}
                  </span>
                )}
              </div>
            }
            extraHeaderRight={
              <>
                <button
                  type="button"
                  onClick={() => setRequestModal({ kind: 'item', data: {} })}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#8b6914]/45 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2d08b] text-[10.5px] font-bold transition-colors"
                  title="Pedir un objeto, hechizo, descanso o cambio al DM"
                >
                  <i className="ph-bold ph-hand-waving text-xs"></i>
                  <span className="hidden lg:inline">Pedir al DM</span>
                  {pendingReqCount > 0 && (
                    <span className="px-1 rounded-full bg-[#7a1c1c] text-white text-[9px]">{pendingReqCount}</span>
                  )}
                </button>
                {onToggleTheme && (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                    className="px-2 py-1 rounded-lg border border-[#8b6914]/40 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
                  >
                    <i className={`ph-bold ${isDark ? 'ph-sun' : 'ph-moon'} text-xs`}></i>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewModePreference(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#8b6914]/45 bg-[#2c1a0e] hover:bg-[#3d2512] text-[#c9a96e] hover:text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
                  title="Cambiar a Modo Hoja (ideal para celular)"
                >
                  <i className="ph-bold ph-article text-xs"></i>
                  <span className="xl:hidden">Hoja</span>
                  <span className="hidden xl:inline">Modo Hoja</span>
                </button>
              </>
            }
            rightPanel={
              chatDrawerOpen ? (
                <aside className="absolute inset-y-0 right-0 md:static w-[320px] max-w-[92vw] h-full flex-shrink-0 bg-[#f2e8d5] text-[#2c1a0e] border-l-2 border-[#8b6914]/60 flex flex-col overflow-hidden shadow-2xl z-30">
                  <div className="px-3 py-2 bg-[#1c120a] text-[#f2e0b6] border-b border-[#8b6914]/50 flex items-center justify-between gap-2 flex-shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <i className="ph-bold ph-chat-circle-text text-[#d4a84b] text-base"></i>
                      <span className="font-cinzel font-bold text-xs truncate">Chat y Tiradas</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChatDrawerOpen(false)}
                      className="p-1 rounded-md hover:bg-[#3d2512] text-[#c9a96e] hover:text-white"
                      title="Cerrar Chat"
                    >
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 flex flex-col">
                    <VttGameLogTab
                      entries={rollLog}
                      senderName={myCreature.name}
                      isPlayer={true}
                      currentCreature={myCreature}
                      recipients={(partyInfo || []).filter(p => p.id !== myCreature.id).map(p => ({ id: p.id, name: p.name }))}
                      onSendEntry={appendRoll}
                    />
                  </div>
                </aside>
              ) : null
            }
          />
          </Suspense>
        </div>
      ) : (
      <main className="flex-1 flex flex-col gap-4 p-4 max-w-3xl mx-auto w-full">
        {/* Live Map Banner if DM is projecting while player chose Classic View */}
        {tacticalBoard?.active && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#1a5c2a] text-white border border-[#4ade80]/50 shadow-md">
            <div className="flex items-center gap-2 text-xs font-bold min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4ade80] animate-pulse flex-shrink-0"></span>
              <span className="truncate">Mapa en vivo: {tacticalBoard.title || 'Tablero Táctico'}</span>
            </div>
            <button
              type="button"
              onClick={() => setViewModePreference(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#f2e0b6] hover:bg-white text-[#1a0e05] text-xs font-bold flex-shrink-0 transition-colors"
            >
              <i className="ph-bold ph-map-trifold text-xs"></i>
              <span>Ver Mapa</span>
            </button>
          </div>
        )}

        {/* Top row: character card + combat sidebar */}
        <div className="flex flex-col lg:flex-row gap-4 w-full">
          <PlayerCharacterPanel
            creature={myCreature}
            canEdit={canEdit}
            onUpdate={updateMyCreature}
            onOpenSpecial={() => setActiveTab('especial')}
            onRequestDM={(kind, data = {}) => setRequestModal({ kind, data })}
          />
          <PlayerCombatPanel
            combatInfo={visibleCombatInfo}
            partyInfo={partyInfo}
            enemies={tacticalBoard?.active ? enemies.filter(e => Boolean(tacticalBoard.tokens?.[e.id])) : enemies}
          />
        </div>

        {/* Bottom: detail tabs — full width */}
        <div className="sidebar-panel rounded-xl overflow-hidden">
          <div className="sidebar-panel-header px-2 py-2 flex items-center gap-1 flex-wrap">
            {DETAIL_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(prev => prev === tab.id ? null : tab.id);
                  if (tab.id === 'recursos') setHasUnreadResources(false);
                  if (tab.id === 'diario') setHasUnreadJournal(false);
                }}
                className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-cinzel font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#3d2512] text-[#f2e0b6]'
                    : 'text-[#6b4c2a] hover:bg-[#e0ccaa]/60 hover:text-[#2c1a0e]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-xs`}></i>
                <span>{tab.label}</span>
                {tab.id === 'mapa' && tacticalBoard?.active && (
                  <span className="ml-0.5 w-2 h-2 rounded-full bg-[#4ade80] animate-pulse inline-block" title="Mapa en vivo" />
                )}
                {tab.id === 'recursos' && (sharedResources || []).length > 0 && (
                  <span
                    className={`ml-0.5 text-[10px] px-1.5 rounded-full ${
                      hasUnreadResources
                        ? 'bg-[#7a1c1c] text-white animate-pulse'
                        : activeTab === tab.id
                        ? 'bg-[#d4a84b]/30 text-[#f2e0b6]'
                        : 'bg-[#8b6914]/20 text-[#6b4c2a]'
                    }`}
                  >
                    {sharedResources.length}
                  </span>
                )}
                {tab.id === 'chat' && (
                  pendingHaggleReq ? (
                    <span className="ml-0.5 text-[9px] px-1.5 rounded-full bg-[#d4a84b] text-[#1a0e05] font-black animate-pulse" title="¡Tienes una tirada pendiente!">
                      d20
                    </span>
                  ) : drawerTab !== 'chat' && unreadChatCount > 0 ? (
                    <span className="ml-0.5 px-1.5 rounded-full bg-[#7a1c1c] text-white text-[9px] font-black">
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </span>
                  ) : null
                )}
                {tab.id === 'diario' && (journalEntries || []).length > 0 && (
                  <span
                    className={`ml-0.5 text-[10px] px-1.5 rounded-full ${
                      hasUnreadJournal
                        ? 'bg-[#d4a84b] text-[#1a0e05] animate-pulse'
                        : activeTab === tab.id
                        ? 'bg-[#d4a84b]/30 text-[#f2e0b6]'
                        : 'bg-[#8b6914]/20 text-[#6b4c2a]'
                    }`}
                  >
                    {journalEntries.length}
                  </span>
                )}
              </button>
            ))}
            {!canEdit && (
              <span className="ml-auto text-[10px] text-[#8b6914] flex items-center gap-1 pr-1">
                <i className="ph-bold ph-eye text-xs"></i>
                Solo lectura
              </span>
            )}
            <button
              type="button"
              onClick={() => setRequestModal({ kind: 'item', data: {} })}
              className={`${canEdit ? 'ml-auto' : 'ml-1'} inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-bold bg-[#8b6914]/15 hover:bg-[#8b6914]/25 text-[#5c3317] border border-[#8b6914]/35 transition-colors flex-shrink-0`}
              title="Pedir un objeto, hechizo, descanso o cambio al DM"
            >
              <i className="ph-bold ph-hand-waving text-xs text-[#8b6914]"></i>
              <span>Pedir al DM</span>
              {pendingReqCount > 0 && (
                <span className="px-1 rounded-full bg-[#7a1c1c] text-white text-[9px]">
                  {pendingReqCount}
                </span>
              )}
            </button>
            <button
              onClick={() => window.open(
                window.location.href,
                'dnd-tracker-popup',
                'width=400,height=700,resizable=yes,scrollbars=yes'
              )}
              className="hidden md:inline-flex p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa]/60 rounded transition-colors flex-shrink-0"
              title="Abrir en ventana flotante"
            >
              <i className="ph-bold ph-arrow-square-out text-xs"></i>
            </button>
          </div>
          {activeTab && (
            <div className="px-4 pb-4">
              {activeTab === 'recursos' ? (
                <PlayerSharedResourcesPanel
                  resources={sharedResources}
                  onOpenResource={setOpenResource}
                />
              ) : activeTab === 'chat' ? (
                <div className="h-[420px] rounded-xl overflow-hidden border border-[#8b6914]/30 mt-2">
                  <VttGameLogTab
                    entries={rollLog}
                    senderName={myCreature.name}
                    isPlayer={true}
                    currentCreature={myCreature}
                    recipients={(partyInfo || []).filter(p => p.id !== myCreature.id).map(p => ({ id: p.id, name: p.name }))}
                    onSendEntry={appendRoll}
                  />
                </div>
              ) : activeTab === 'mapa' ? (
                <Suspense
                  fallback={
                    <div className="flex items-center justify-center py-12 text-[#8b6914] gap-2 text-xs font-cinzel">
                      <i className="ph-bold ph-circle-notch animate-spin text-base"></i>
                      <span>Cargando mapa táctico...</span>
                    </div>
                  }
                >
                <PlayerTacticalMapPanel
                  tacticalBoard={tacticalBoard}
                  myCreatureId={myCreature.id}
                  mySpeedFt={myCreature.speed ?? 30}
                  myConditions={myCreature.conditions || []}
                  myExhaustionLevel={myCreature.exhaustionLevel || 1}
                  partyInfo={partyInfo}
                  enemies={enemies}
                  controlledCreatures={controlledCreatures}
                  round={combatInfo?.round ?? 1}
                  turnIndex={combatInfo?.turnIndex ?? -1}
                  activeCreatureId={combatInfo?.activeCreatureId || null}
                  activeGroupId={combatInfo?.activeGroupId || null}
                  onMoveMyToken={moveMyToken}
                  onSendPing={sendBoardPing}
                  onUsePortal={handlePlayerUsePortal}
                  myCreature={myCreature}
                  canEdit={canEdit}
                  onUpdateMyCreature={upd}
                  onSendLogEntry={appendRoll}
                  onEndMyTurn={handleEndMyTurn}
                  onOpenBackpack={() => setBagModalOpen(true)}
                  onClickMyToken={(cid) => {
                    if (cid) setSelectedSheetId(cid);
                    setPreferClassicView(false);
                    setSheetDrawerOpen(true);
                  }}
                />
                </Suspense>
              ) : (
                renderExpandable(activeTab, false)
              )}
            </div>
          )}
        </div>

      </main>
      )}

      <DiceTray defaultRightOffset={isMapProjectedMode && chatDrawerOpen ? 336 : 16} />

      {/* Floating button to reopen DM-projected merchant shop when minimized */}
      {activeMerchantShop?.active && !merchantShopOpen && (
        <button
          type="button"
          onClick={() => setMerchantShopOpen(true)}
          className="fixed bottom-4 left-4 z-[60] px-3.5 py-2 rounded-full bg-gradient-to-r from-[#2c1a0e] to-[#4a2e16] hover:brightness-110 text-[#f5d07a] border-2 border-[#c9a227] shadow-2xl flex items-center gap-2 text-xs font-bold animate-bounce"
          title="Abrir tienda del mercader"
        >
          <i className="ph-fill ph-storefront text-base text-[#f5d07a]"></i>
          <span>Tienda: {activeMerchantShop.merchantName || 'Mercader'}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#1a5c2a] text-white text-[10px]">
            {(activeMerchantShop.items || []).length}
          </span>
        </button>
      )}

      {/* Quick BG3 Backpack Modal for online player */}
      {bagModalOpen && myCreature && (
        <Suspense fallback={null}>
        <VttInventoryModal
          creature={myCreature}
          initialTab="bag"
          isPlayerView={true}
          transferTargets={[]}
          onUpdateCreature={(_id, patch) => {
            if (canEdit) upd(patch);
          }}
          onApplyHpChange={(_id, isDamage, amount) => {
            if (!canEdit) return;
            const amt = Math.max(0, Number(amount) || 0);
            if (!amt) return;
            const prevHp = Number(myCreature.currentHp) || 0;
            const curTemp = Number(myCreature.tempHp) || 0;
            let nextTemp = curTemp;
            let newHp = prevHp;
            if (isDamage) {
              const absorbed = Math.min(curTemp, amt);
              nextTemp = curTemp - absorbed;
              newHp = Math.max(0, prevHp - (amt - absorbed));
            } else {
              newHp = Math.min(myCreature.maxHp || 0, prevHp + amt);
            }
            const curConds = Array.isArray(myCreature.conditions) ? myCreature.conditions : [];
            const patch = { currentHp: newHp, tempHp: nextTemp };
            if (newHp <= 0) {
              patch.conditions = curConds.filter(c => c !== 'Concentración').concat(curConds.includes('Inconsciente') ? [] : ['Inconsciente']);
            } else if (prevHp <= 0 && newHp > 0) {
              patch.conditions = curConds.filter(c => c !== 'Inconsciente');
              patch.deathSaves = { successes: 0, failures: 0 };
            }
            upd(patch);
          }}
          onSendLogEntry={appendRoll}
          onClose={() => setBagModalOpen(false)}
        />
        </Suspense>
      )}

      {/* BG3-style Merchant Shop Modal projected by DM */}
      {activeMerchantShop?.active && merchantShopOpen && myCreature && (
        <MerchantShopModal
          mode="player"
          merchant={{
            id: activeMerchantShop.merchantId,
            name: activeMerchantShop.merchantName,
            token: activeMerchantShop.merchantToken,
            tokenFrame: activeMerchantShop.tokenFrame,
            tokenMode: activeMerchantShop.tokenMode,
            haggleNote: activeMerchantShop.haggleNote,
            items: activeMerchantShop.items || [],
          }}
          buyer={myCreature}
          canEdit={canEdit}
          onExecutePurchase={handlePlayerMerchantPurchase}
          onClose={() => setMerchantShopOpen(false)}
        />
      )}
      {exportSheetOpen && myCreature && (
        <Suspense fallback={null}>
          <CharacterSheetExportModal
            creature={myCreature}
            onClose={() => setExportSheetOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

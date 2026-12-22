import { useState, useEffect, useRef } from 'react';
import {
  formatCoinsSummary,
  totalInGold,
  deductFromPurse,
  consolidatePurse,
  convertElectrumPurse,
  formatCpSummary,
  COIN_LABELS,
} from '../hooks/usePartyTreasury.js';
import { generateId } from '../utils/index.jsx';
import TokenAvatar from './TokenAvatar.jsx';

const COINS_UI = [
  { key: 'gold',   label: 'Oro',   abbr: 'po', cp: 100, chipCls: 'text-[#8b6914] bg-[#d4a84b]/18 border-[#8b6914]/45' },
  { key: 'silver', label: 'Plata', abbr: 'pp', cp: 10,  chipCls: 'text-[#475569] bg-[#94a3b8]/18 border-[#64748b]/40' },
  { key: 'copper', label: 'Cobre', abbr: 'pc', cp: 1,   chipCls: 'text-[#9a3412] bg-[#ea580c]/14 border-[#c2410c]/40' },
];

export default function PartyTreasuryModal({
  isOpen,
  onClose,
  treasury,
  players = [],
  onAddPartyCoins,
  onSpendPartyCoins,
  onSetPartyCoinDirect,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
  onTransferBetweenPlayers,
  onConsolidatePartyCoins,
  onConvertPartyElectrum,
  onSplitCoinsAmongPlayers,
  onAddPartyItem,
  onUpdatePartyItemQty,
  onRemovePartyItem,
  onMovePartyItemToPlayer,
  onLogExternalGift,
  onClearLog,
  onUpdateCreature,
  onGiveItemToPlayer,
}) {
  const [tab, setTab] = useState('coins'); // 'coins' | 'bag' | 'log'
  const [opMode, setOpMode] = useState('direct'); // 'direct' | 'transfer' | 'split'

  // Direct give/charge state
  const [directTargets, setDirectTargets] = useState(() => new Set(['party'])); // 'party' | playerId
  const [directAmount, setDirectAmount] = useState('');
  const [directCoin, setDirectCoin] = useState('gold');
  const [directNote, setDirectNote] = useState('');

  // Transfer (PJ <-> PJ <-> Party) state
  const [txFrom, setTxFrom] = useState('party');
  const [txTo, setTxTo] = useState(() => players[0]?.id || 'party');
  const [txAmount, setTxAmount] = useState('');
  const [txCoin, setTxCoin] = useState('gold');
  const [txNote, setTxNote] = useState('');

  // Split loot state
  const [splitAmount, setSplitAmount] = useState('');
  const [splitCoin, setSplitCoin] = useState('gold');
  const [splitSource, setSplitSource] = useState('new'); // 'new' | 'party'
  const [splitExact, setSplitExact] = useState(true);
  const [splitNote, setSplitNote] = useState('');
  const [splitPlayerIds, setSplitPlayerIds] = useState(() => new Set(players.map(p => p.id)));

  // Inline direct edit for Party or a specific PJ card
  const [editingCardId, setEditingCardId] = useState(null); // null | 'party' | playerId

  // Bag tab state
  const [moveQtyMap, setMoveQtyMap] = useState({});
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemDesc, setItemDesc] = useState('');
  const [itemTarget, setItemTarget] = useState('party');

  // Shared toast feedback
  const [feedback, setFeedback] = useState(null);
  const flashTimerRef = useRef(null);

  const flashMsg = (ok, text) => {
    setFeedback({ ok, text });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFeedback(null), 3000);
  };

  useEffect(() => () => {
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
  }, []);

  // Keep selected player IDs in sync when players list changes
  useEffect(() => {
    const validIds = new Set(players.map(p => p.id));
    setSplitPlayerIds(prev => {
      const next = new Set([...prev].filter(id => validIds.has(id)));
      if (next.size === 0 && players.length > 0) {
        players.forEach(p => next.add(p.id));
      }
      return next;
    });
    if (txFrom !== 'party' && !validIds.has(txFrom)) setTxFrom('party');
    if (txTo !== 'party' && !validIds.has(txTo)) setTxTo(players[0]?.id || 'party');
    if (itemTarget !== 'party' && !validIds.has(itemTarget)) setItemTarget('party');
  }, [players, txFrom, txTo, itemTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Check if any legacy electrum exists anywhere
  const legacyElectrumTotal =
    (treasury?.electrum || 0) +
    players.reduce((acc, p) => acc + (p.electrum || 0), 0);

  const handleConvertAllElectrum = () => {
    if ((treasury?.electrum || 0) > 0 && onConvertPartyElectrum) {
      onConvertPartyElectrum();
    }
    players.forEach(p => {
      if ((p.electrum || 0) > 0 && onUpdateCreature) {
        onUpdateCreature(p.id, convertElectrumPurse(p));
      }
    });
    flashMsg(true, `Convertidos ${legacyElectrumTotal} pe antiguos a oro/plata.`);
  };

  // Direct Give / Charge handler
  const toggleDirectTarget = (id) => {
    setDirectTargets(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectSingleDirectTarget = (id) => {
    setDirectTargets(new Set([id]));
    setOpMode('direct');
  };

  const handleDirectOp = (isAdd) => {
    const qty = Math.max(0, parseInt(directAmount, 10) || 0);
    if (qty <= 0) {
      flashMsg(false, 'Ingresa una cantidad mayor a 0.');
      return;
    }
    const targetIds = [...directTargets];
    if (targetIds.length === 0) {
      flashMsg(false, 'Elige al menos un destinatario.');
      return;
    }

    const lbl = COIN_LABELS[directCoin] || 'po';
    const noteClean = directNote.trim();
    const errors = [];
    const okNames = [];

    for (const tid of targetIds) {
      if (tid === 'party') {
        const res = isAdd
          ? onAddPartyCoins(directCoin, qty, noteClean)
          : onSpendPartyCoins(directCoin, qty, noteClean);
        if (!res.ok) errors.push(res.error);
        else okNames.push('Fondo Común');
      } else {
        const pj = players.find(p => p.id === tid);
        if (!pj) continue;
        if (isAdd) {
          onUpdateCreature(pj.id, { [directCoin]: (pj[directCoin] || 0) + qty });
          onLogExternalGift(
            `+${qty} ${lbl}`,
            `Entregado a ${pj.name}${noteClean ? ` · ${noteClean}` : ''}`,
            'in'
          );
          okNames.push(pj.name);
        } else {
          const nextPurse = deductFromPurse(pj, directCoin, qty);
          if (!nextPurse) {
            errors.push(`${pj.name} no tiene fondos suficientes`);
          } else {
            onUpdateCreature(pj.id, nextPurse);
            onLogExternalGift(
              `−${qty} ${lbl}`,
              `Gasto de ${pj.name}${noteClean ? ` · ${noteClean}` : ''}`,
              'out'
            );
            okNames.push(pj.name);
          }
        }
      }
    }

    if (okNames.length > 0) {
      setDirectAmount('');
      setDirectNote('');
    }
    if (errors.length > 0 && okNames.length === 0) {
      flashMsg(false, errors[0]);
    } else if (errors.length > 0) {
      flashMsg(true, `Aplicado a ${okNames.join(', ')} (sin fondos: ${errors.length})`);
    } else {
      flashMsg(
        true,
        isAdd
          ? `+${qty} ${lbl} entregados a ${okNames.join(', ')}`
          : `−${qty} ${lbl} cobrados a ${okNames.join(', ')}`
      );
    }
  };

  // Transfer handler (Party <-> PJ <-> PJ)
  const handleTransfer = (e) => {
    e.preventDefault();
    const qty = Math.max(0, parseInt(txAmount, 10) || 0);
    if (qty <= 0) {
      flashMsg(false, 'Ingresa una cantidad mayor a 0.');
      return;
    }
    if (txFrom === txTo) {
      flashMsg(false, 'El origen y el destino deben ser distintos.');
      return;
    }

    const lbl = COIN_LABELS[txCoin] || 'po';
    let res;
    if (txFrom === 'party') {
      const toPj = players.find(p => p.id === txTo);
      res = onTransferPartyToPlayer(toPj, txCoin, qty, onUpdateCreature, txNote);
    } else if (txTo === 'party') {
      const fromPj = players.find(p => p.id === txFrom);
      res = onTransferPlayerToParty(fromPj, txCoin, qty, onUpdateCreature, txNote);
    } else {
      const fromPj = players.find(p => p.id === txFrom);
      const toPj = players.find(p => p.id === txTo);
      res = onTransferBetweenPlayers?.(fromPj, toPj, txCoin, qty, onUpdateCreature, txNote);
    }

    if (!res?.ok) {
      flashMsg(false, res?.error || 'No se pudo realizar la transferencia.');
      return;
    }

    const fromName = txFrom === 'party' ? 'Fondo Común' : (players.find(p => p.id === txFrom)?.name || 'PJ');
    const toName = txTo === 'party' ? 'Fondo Común' : (players.find(p => p.id === txTo)?.name || 'PJ');
    setTxAmount('');
    setTxNote('');
    flashMsg(true, `Transferido ${qty} ${lbl}: ${fromName} → ${toName}`);
  };

  const handleSwapTransfer = () => {
    setTxFrom(txTo);
    setTxTo(txFrom);
  };

  // Split loot handler
  const splitTargetPlayers = players.filter(p => splitPlayerIds.has(p.id));
  const parsedSplitQty = Math.max(0, parseInt(splitAmount, 10) || 0);
  const splitCoinCp = COINS_UI.find(c => c.key === splitCoin)?.cp || 100;
  const splitPreviewText = (() => {
    if (parsedSplitQty <= 0 || splitTargetPlayers.length === 0) return '';
    if (splitExact) {
      const totalCp = parsedSplitQty * splitCoinCp;
      const perCp = Math.floor(totalCp / splitTargetPlayers.length);
      const remCp = totalCp % splitTargetPlayers.length;
      if (perCp <= 0) return 'Monto demasiado pequeño para repartir';
      return `${formatCpSummary(perCp)} para cada PJ (${splitTargetPlayers.length})${remCp > 0 ? ` · ${remCp} pc al Fondo Común` : ' · reparto exacto'}`;
    }
    const per = Math.floor(parsedSplitQty / splitTargetPlayers.length);
    const rem = parsedSplitQty % splitTargetPlayers.length;
    const lbl = COIN_LABELS[splitCoin];
    return `${per} ${lbl} para cada PJ (${splitTargetPlayers.length})${rem > 0 ? ` · sobran ${rem} ${lbl} (${splitSource === 'new' ? 'al Fondo Común' : 'quedan en Fondo Común'})` : ''}`;
  })();

  const handleSplitLoot = (e) => {
    e.preventDefault();
    if (!onSplitCoinsAmongPlayers) return;
    const res = onSplitCoinsAmongPlayers(
      splitTargetPlayers,
      splitCoin,
      splitAmount,
      splitSource,
      onUpdateCreature,
      splitNote,
      { exactChange: splitExact }
    );
    if (!res.ok) {
      flashMsg(false, res.error);
      return;
    }
    setSplitAmount('');
    setSplitNote('');
    flashMsg(
      true,
      res.exactStr
        ? `Repartido: ${res.exactStr} a cada uno (${splitTargetPlayers.length} PJs)`
        : `Repartido: ${res.perPlayer} ${COIN_LABELS[splitCoin]} a cada uno (${splitTargetPlayers.length} PJs)`
    );
  };

  // Quick bag item handler
  const handleQuickGiveItem = (e) => {
    e.preventDefault();
    const clean = itemName.trim();
    const qty = Math.max(1, parseInt(itemQty, 10) || 1);
    if (!clean) return;

    if (itemTarget === 'party') {
      onAddPartyItem({ name: clean, quantity: qty, description: itemDesc.trim() });
      flashMsg(true, `"${clean}" ×${qty} guardado en la mochila común`);
    } else {
      const targetPlayer = players.find(p => p.id === itemTarget);
      if (!targetPlayer) return;
      onGiveItemToPlayer(targetPlayer.id, {
        id: generateId(),
        name: clean,
        description: itemDesc.trim(),
        quantity: qty,
        value: 0,
        weight: 0,
      });
      onLogExternalGift(`×${qty}`, `Entregado a ${targetPlayer.name}: ${clean}`, 'item');
      flashMsg(true, `"${clean}" ×${qty} entregado a ${targetPlayer.name}`);
    }
    setItemName('');
    setItemQty('1');
    setItemDesc('');
  };

  const totalPartyAndPlayersGold =
    totalInGold(treasury) + players.reduce((acc, p) => acc + totalInGold(p), 0);

  const canConsolidate = (ent) =>
    (ent?.copper || 0) >= 10 || (ent?.silver || 0) >= 10 || (ent?.electrum || 0) > 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-[#1a0f08]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Monedero y Tesorería"
    >
      <div className="bg-[#f0e6cc] border-2 border-[#8b6914] rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#24160c] text-[#f2e0b6] border-b border-[#d4a84b]/40 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#d4a84b]/20 border border-[#d4a84b]/50 flex items-center justify-center text-[#f2d08b] flex-shrink-0">
              <i className="ph-fill ph-coins text-xl"></i>
            </span>
            <div className="min-w-0">
              <h2 className="font-cinzel font-black text-sm sm:text-base leading-tight truncate">
                Monedero y Tesorería
              </h2>
              <p className="text-[11px] text-[#c9a96e] truncate">
                Fondo Común: <strong className="text-[#f2d08b]">{formatCoinsSummary(treasury)}</strong>
                <span className="mx-1.5 opacity-50">·</span>
                Total grupo: <strong className="text-[#f2e0b6]">≈ {totalPartyAndPlayersGold.toFixed(totalPartyAndPlayersGold % 1 === 0 ? 0 : 2)} po</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#c9a96e] hover:text-white hover:bg-[#3d2512] rounded-lg transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Top Tabs */}
        <div className="px-4 py-2 bg-[#e8d4a8]/65 border-b border-[#8b6914]/30 grid grid-cols-3 gap-1.5 flex-shrink-0">
          {[
            { id: 'coins', label: 'Monedas',       icon: 'ph-coins' },
            { id: 'bag',   label: `Mochila (${treasury.items.length})`, icon: 'ph-backpack' },
            { id: 'log',   label: `Historial (${treasury.log.length})`, icon: 'ph-scroll' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                tab === t.id
                  ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                  : 'text-[#5c3317] hover:bg-[#e0ccaa]/80'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-sm`}></i>
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Feedback Toast Banner */}
        {feedback && (
          <div
            className={`mx-4 mt-2.5 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border flex-shrink-0 ${
              feedback.ok
                ? 'bg-[#1a5c2a]/15 text-[#14532d] border-[#1a5c2a]/40'
                : 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
            }`}
          >
            <i className={`ph-bold ${feedback.ok ? 'ph-check-circle' : 'ph-warning-circle'} text-sm`}></i>
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Legacy Electrum auto-cleanup banner (only shown if old pe > 0 exists) */}
        {legacyElectrumTotal > 0 && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-lg bg-[#0e7490]/12 border border-[#0e7490]/35 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
            <span className="text-[11px] text-[#155e75] font-semibold">
              Detectados <strong>{legacyElectrumTotal} pe</strong> antiguos (Electrum). Puedes convertirlos a Oro y Plata en 1 clic.
            </span>
            <button
              type="button"
              onClick={handleConvertAllElectrum}
              className="px-2.5 py-1 rounded-md bg-[#0e7490] hover:bg-[#155e75] text-white text-[10.5px] font-bold transition-colors"
            >
              Convertir a po/pp
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-4">
          {tab === 'coins' && (
            <>
              {/* 1. Accounts Overview: Party Fund + Each PJ */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a]">
                    Cuentas (clic en una tarjeta para seleccionarla abajo)
                  </span>
                  <span className="text-[10px] text-[#8b6914]">
                    1 po = 10 pp = 100 pc
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {/* Party Common Fund Card */}
                  {(() => {
                    const isEditing = editingCardId === 'party';
                    const isTargeted = opMode === 'direct' && directTargets.has('party');
                    return (
                      <div
                        onClick={() => !isEditing && selectSingleDirectTarget('party')}
                        className={`rounded-xl border-2 p-2.5 transition-all cursor-pointer ${
                          isTargeted
                            ? 'bg-[#faf4e8] border-[#8b6914] shadow-sm'
                            : 'bg-[#faf4e8]/75 border-[#8b6914]/30 hover:border-[#8b6914]/65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-7 h-7 rounded-full bg-[#3d2512] text-[#f2d08b] flex items-center justify-center flex-shrink-0">
                              <i className="ph-fill ph-treasure-chest text-sm"></i>
                            </span>
                            <div className="min-w-0">
                              <div className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">Fondo Común</div>
                              <div className="text-[9.5px] text-[#6b4c2a]">Bolsa compartida</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            {canConsolidate(treasury) && onConsolidatePartyCoins && (
                              <button
                                type="button"
                                onClick={() => {
                                  onConsolidatePartyCoins();
                                  flashMsg(true, 'Monedas del Fondo Común consolidadas.');
                                }}
                                title="Consolidar monedas sueltas (10 pc → 1 pp, 10 pp → 1 po)"
                                className="p-1 rounded text-[#6b4c2a] hover:text-[#1a5c2a] hover:bg-[#e8d4a8]"
                              >
                                <i className="ph-bold ph-arrows-merge text-xs"></i>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingCardId(isEditing ? null : 'party')}
                              title={isEditing ? 'Listo' : 'Editar saldos directamente'}
                              className={`p-1 rounded text-xs ${isEditing ? 'bg-[#3d2512] text-[#f2e0b6]' : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'}`}
                            >
                              <i className={`ph-bold ${isEditing ? 'ph-check' : 'ph-pencil-simple'}`}></i>
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="grid grid-cols-3 gap-1.5" onClick={e => e.stopPropagation()}>
                            {COINS_UI.map(c => (
                              <label key={c.key} className="flex flex-col gap-0.5">
                                <span className="text-[9px] font-bold text-[#6b4c2a] text-center">{c.abbr}</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={treasury[c.key] || 0}
                                  onChange={e => onSetPartyCoinDirect(c.key, e.target.value)}
                                  className="w-full text-center font-mono font-bold text-xs bg-white border border-[#8b6914]/45 rounded px-1 py-1 text-[#2c1a0e]"
                                />
                              </label>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {COINS_UI.map(c => (
                              <span
                                key={c.key}
                                className={`inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold ${c.chipCls}`}
                              >
                                <span>{treasury[c.key] || 0}</span>
                                <span className="text-[9.5px] font-sans opacity-80">{c.abbr}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Individual PJ Cards */}
                  {players.map(pj => {
                    const isEditing = editingCardId === pj.id;
                    const isTargeted = opMode === 'direct' && directTargets.has(pj.id);
                    return (
                      <div
                        key={pj.id}
                        onClick={() => !isEditing && selectSingleDirectTarget(pj.id)}
                        className={`rounded-xl border-2 p-2.5 transition-all cursor-pointer ${
                          isTargeted
                            ? 'bg-[#faf4e8] border-[#8b6914] shadow-sm'
                            : 'bg-[#faf4e8]/75 border-[#8b6914]/30 hover:border-[#8b6914]/65'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <TokenAvatar
                              token={pj.token}
                              tokenFrame={pj.tokenFrame}
                              tokenMode={pj.tokenMode}
                              creatureType="player"
                              name={pj.name}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">{pj.name}</div>
                              <div className="text-[9.5px] text-[#6b4c2a]">
                                ≈ {totalInGold(pj).toFixed(totalInGold(pj) % 1 === 0 ? 0 : 2)} po
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                            {canConsolidate(pj) && onUpdateCreature && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateCreature(pj.id, consolidatePurse(pj));
                                  flashMsg(true, `Monedas de ${pj.name} consolidadas.`);
                                }}
                                title={`Consolidar cambio de ${pj.name} (10 pc → 1 pp, 10 pp → 1 po)`}
                                className="p-1 rounded text-[#6b4c2a] hover:text-[#1a5c2a] hover:bg-[#e8d4a8]"
                              >
                                <i className="ph-bold ph-arrows-merge text-xs"></i>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingCardId(isEditing ? null : pj.id)}
                              title={isEditing ? 'Listo' : `Editar monedas de ${pj.name}`}
                              className={`p-1 rounded text-xs ${isEditing ? 'bg-[#3d2512] text-[#f2e0b6]' : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'}`}
                            >
                              <i className={`ph-bold ${isEditing ? 'ph-check' : 'ph-pencil-simple'}`}></i>
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="grid grid-cols-3 gap-1.5" onClick={e => e.stopPropagation()}>
                            {COINS_UI.map(c => (
                              <label key={c.key} className="flex flex-col gap-0.5">
                                <span className="text-[9px] font-bold text-[#6b4c2a] text-center">{c.abbr}</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={pj[c.key] || 0}
                                  onChange={e => onUpdateCreature(pj.id, { [c.key]: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                                  className="w-full text-center font-mono font-bold text-xs bg-white border border-[#8b6914]/45 rounded px-1 py-1 text-[#2c1a0e]"
                                />
                              </label>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {COINS_UI.map(c => (
                              <span
                                key={c.key}
                                className={`inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold ${c.chipCls}`}
                              >
                                <span>{pj[c.key] || 0}</span>
                                <span className="text-[9.5px] font-sans opacity-80">{c.abbr}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Unified Action Panel (3 clear modes) */}
              <div className="rounded-xl border border-[#8b6914]/45 bg-[#faf4e8] overflow-hidden shadow-sm">
                {/* Mode switcher */}
                <div className="grid grid-cols-3 bg-[#e8d4a8]/60 border-b border-[#8b6914]/30 p-1 gap-1">
                  {[
                    { id: 'direct',   label: 'Dar / Cobrar',  icon: 'ph-hand-coins' },
                    { id: 'transfer', label: 'Transferir',    icon: 'ph-arrows-left-right' },
                    { id: 'split',    label: 'Repartir botín', icon: 'ph-scales' },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setOpMode(m.id)}
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        opMode === m.id
                          ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                          : 'text-[#5c3317] hover:bg-[#e0ccaa]/70'
                      }`}
                    >
                      <i className={`ph-bold ${m.icon} text-sm`}></i>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>

                {/* MODE 1: Direct Give / Charge */}
                {opMode === 'direct' && (
                  <div className="p-3.5 space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a]">
                          ¿A quién entregar o cobrar?
                        </span>
                        {players.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDirectTargets(new Set(players.map(p => p.id)))}
                            className="text-[10px] font-bold text-[#8b6914] hover:underline"
                          >
                            Seleccionar todos los PJs
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleDirectTarget('party')}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                            directTargets.has('party')
                              ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                              : 'bg-white text-[#5c3317] border-[#8b6914]/35 hover:bg-[#f0e6cc]'
                          }`}
                        >
                          <i className="ph-fill ph-treasure-chest text-xs"></i>
                          Fondo Común
                        </button>
                        {players.map(pj => {
                          const active = directTargets.has(pj.id);
                          return (
                            <button
                              key={pj.id}
                              type="button"
                              onClick={() => toggleDirectTarget(pj.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                                active
                                  ? 'bg-[#8b6914] text-white border-[#8b6914]'
                                  : 'bg-white text-[#2c1a0e] border-[#8b6914]/35 hover:bg-[#f0e6cc]'
                              }`}
                            >
                              {active && <i className="ph-bold ph-check text-[10px]"></i>}
                              {pj.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="number"
                        min="1"
                        value={directAmount}
                        onChange={e => setDirectAmount(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleDirectOp(true); }}
                        placeholder="Cantidad"
                        className="sm:col-span-3 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-sm font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                      <div className="sm:col-span-4 grid grid-cols-3 gap-1 bg-[#e8d4a8]/55 p-1 rounded-lg border border-[#8b6914]/30">
                        {COINS_UI.map(c => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setDirectCoin(c.key)}
                            className={`py-1 rounded-md text-xs font-bold transition-colors ${
                              directCoin === c.key
                                ? 'bg-[#3d2512] text-[#f2d08b]'
                                : 'text-[#5c3317] hover:bg-[#e0ccaa]'
                            }`}
                          >
                            {c.abbr}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={directNote}
                        onChange={e => setDirectNote(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleDirectOp(true); }}
                        placeholder="Motivo opcional (posada, misión...)"
                        className="sm:col-span-5 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleDirectOp(true)}
                        className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] text-xs font-bold shadow-sm transition-colors"
                      >
                        <i className="ph-bold ph-plus-circle text-sm"></i>
                        Entregar directo
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDirectOp(false)}
                        className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] text-xs font-bold shadow-sm transition-colors"
                      >
                        <i className="ph-bold ph-minus-circle text-sm"></i>
                        Cobrar / Gastar
                      </button>
                    </div>
                  </div>
                )}

                {/* MODE 2: Transfer PJ <-> PJ <-> Party */}
                {opMode === 'transfer' && (
                  <form onSubmit={handleTransfer} className="p-3.5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-end">
                      <label className="sm:col-span-5 flex flex-col gap-1">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a]">Desde</span>
                        <select
                          value={txFrom}
                          onChange={e => setTxFrom(e.target.value)}
                          className="bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                        >
                          <option value="party">Fondo Común ({formatCoinsSummary(treasury)})</option>
                          {players.map(p => (
                            <option key={p.id} value={p.id}>{p.name} ({formatCoinsSummary(p)})</option>
                          ))}
                        </select>
                      </label>

                      <div className="sm:col-span-1 flex justify-center">
                        <button
                          type="button"
                          onClick={handleSwapTransfer}
                          title="Intercambiar origen y destino"
                          className="w-8 h-8 rounded-lg bg-[#e8d4a8] hover:bg-[#d4b886] text-[#3d2512] flex items-center justify-center transition-colors"
                        >
                          <i className="ph-bold ph-arrows-left-right text-sm"></i>
                        </button>
                      </div>

                      <label className="sm:col-span-5 flex flex-col gap-1">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a]">Hacia</span>
                        <select
                          value={txTo}
                          onChange={e => setTxTo(e.target.value)}
                          className="bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                        >
                          <option value="party">Fondo Común ({formatCoinsSummary(treasury)})</option>
                          {players.map(p => (
                            <option key={p.id} value={p.id}>{p.name} ({formatCoinsSummary(p)})</option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="number"
                        min="1"
                        value={txAmount}
                        onChange={e => setTxAmount(e.target.value)}
                        placeholder="Cantidad"
                        className="sm:col-span-3 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-sm font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                      <div className="sm:col-span-4 grid grid-cols-3 gap-1 bg-[#e8d4a8]/55 p-1 rounded-lg border border-[#8b6914]/30">
                        {COINS_UI.map(c => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setTxCoin(c.key)}
                            className={`py-1 rounded-md text-xs font-bold transition-colors ${
                              txCoin === c.key
                                ? 'bg-[#3d2512] text-[#f2d08b]'
                                : 'text-[#5c3317] hover:bg-[#e0ccaa]'
                            }`}
                          >
                            {c.abbr}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={txNote}
                        onChange={e => setTxNote(e.target.value)}
                        placeholder="Nota opcional (préstamo, pago...)"
                        className="sm:col-span-5 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={txFrom === txTo}
                      className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] disabled:opacity-40 text-[#f2d08b] text-xs font-bold shadow-sm transition-colors"
                    >
                      <i className="ph-bold ph-paper-plane-right text-sm"></i>
                      Transferir ahora
                    </button>
                  </form>
                )}

                {/* MODE 3: Split Loot */}
                {opMode === 'split' && (
                  <form onSubmit={handleSplitLoot} className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="inline-flex bg-[#e8d4a8]/65 p-0.5 rounded-lg border border-[#8b6914]/30">
                        {[
                          { id: 'new',   label: 'Botín nuevo' },
                          { id: 'party', label: 'Desde Fondo Común' },
                        ].map(src => (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => setSplitSource(src.id)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                              splitSource === src.id
                                ? 'bg-[#3d2512] text-[#f2e0b6]'
                                : 'text-[#5c3317] hover:bg-[#e0ccaa]'
                            }`}
                          >
                            {src.label}
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5c3317] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={splitExact}
                          onChange={e => setSplitExact(e.target.checked)}
                          className="accent-[#1a5c2a] w-3.5 h-3.5"
                        />
                        Reparto exacto (con cambio a pp/pc)
                      </label>
                    </div>

                    {/* Choose participating PJs */}
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a] block mb-1.5">
                        PJs que reciben parte ({splitTargetPlayers.length}/{players.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {players.map(pj => {
                          const checked = splitPlayerIds.has(pj.id);
                          return (
                            <button
                              key={pj.id}
                              type="button"
                              onClick={() => setSplitPlayerIds(prev => {
                                const next = new Set(prev);
                                if (next.has(pj.id)) next.delete(pj.id);
                                else next.add(pj.id);
                                return next;
                              })}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                                checked
                                  ? 'bg-[#1a5c2a] text-white border-[#1a5c2a]'
                                  : 'bg-white text-[#6b4c2a] border-[#8b6914]/35 opacity-70'
                              }`}
                            >
                              <i className={`ph-bold ${checked ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                              {pj.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="number"
                        min="1"
                        value={splitAmount}
                        onChange={e => setSplitAmount(e.target.value)}
                        placeholder="Total a repartir"
                        className="sm:col-span-3 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-sm font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                      <div className="sm:col-span-4 grid grid-cols-3 gap-1 bg-[#e8d4a8]/55 p-1 rounded-lg border border-[#8b6914]/30">
                        {COINS_UI.map(c => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => setSplitCoin(c.key)}
                            className={`py-1 rounded-md text-xs font-bold transition-colors ${
                              splitCoin === c.key
                                ? 'bg-[#3d2512] text-[#f2d08b]'
                                : 'text-[#5c3317] hover:bg-[#e0ccaa]'
                            }`}
                          >
                            {c.abbr}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={splitNote}
                        onChange={e => setSplitNote(e.target.value)}
                        placeholder="Ej. Cofre del jefe, recompensa..."
                        className="sm:col-span-5 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                      />
                    </div>

                    {splitPreviewText && (
                      <div className="px-3 py-1.5 rounded-lg bg-[#e8d4a8]/65 border border-[#8b6914]/30 text-xs font-bold text-[#3d2512] flex items-center gap-1.5">
                        <i className="ph-bold ph-calculator text-[#8b6914]"></i>
                        <span>{splitPreviewText}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={parsedSplitQty <= 0 || splitTargetPlayers.length === 0}
                      className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#8b6914] hover:bg-[#6e520e] disabled:opacity-40 text-[#f2e0b6] text-xs font-bold shadow-sm transition-colors"
                    >
                      <i className="ph-bold ph-scales text-sm"></i>
                      Repartir ahora
                    </button>
                  </form>
                )}
              </div>
            </>
          )}

          {/* TAB 2: Shared Party Bag */}
          {tab === 'bag' && (
            <div className="space-y-4">
              <form onSubmit={handleQuickGiveItem} className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/40 p-3 space-y-2.5">
                <div className="text-[10px] uppercase font-bold tracking-wider text-[#6b4c2a]">
                  Añadir o entregar objeto rápido
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={itemName}
                    onChange={e => setItemName(e.target.value)}
                    placeholder="Nombre del objeto (ej. Poción de curación)"
                    className="sm:col-span-6 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                  <input
                    type="number"
                    min="1"
                    value={itemQty}
                    onChange={e => setItemQty(e.target.value)}
                    className="sm:col-span-2 bg-white border border-[#8b6914]/45 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-center text-[#2c1a0e]"
                  />
                  <select
                    value={itemTarget}
                    onChange={e => setItemTarget(e.target.value)}
                    className="sm:col-span-4 bg-white border border-[#8b6914]/45 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e]"
                  >
                    <option value="party">Mochila Común</option>
                    {players.map(p => (
                      <option key={p.id} value={p.id}>Directo a {p.name}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={itemDesc}
                    onChange={e => setItemDesc(e.target.value)}
                    placeholder="Descripción / efecto (opcional)"
                    className="flex-1 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e]"
                  />
                  <button
                    type="submit"
                    disabled={!itemName.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] text-xs font-bold transition-colors"
                  >
                    Guardar
                  </button>
                </div>
              </form>

              {treasury.items.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6b4c2a]">
                  <i className="ph-bold ph-backpack text-3xl opacity-40 block mb-1.5"></i>
                  La mochila común está vacía.
                </div>
              ) : (
                <div className="space-y-2">
                  {treasury.items.map(it => {
                    const qtyToMove = Math.max(1, Math.min(it.quantity, moveQtyMap[it.id] || 1));
                    return (
                      <div key={it.id} className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-2.5 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
                              <span>{it.name}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#e8d4a8] text-[#5c3317]">
                                ×{it.quantity}
                              </span>
                            </div>
                            {it.description && (
                              <p className="text-[11px] text-[#6b4c2a] mt-0.5">{it.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdatePartyItemQty(it.id, -1)}
                              className="w-6 h-6 rounded bg-[#e8d4a8] hover:bg-[#d4b886] text-[#3d2512] font-bold text-xs"
                            >−</button>
                            <button
                              type="button"
                              onClick={() => onUpdatePartyItemQty(it.id, 1)}
                              className="w-6 h-6 rounded bg-[#e8d4a8] hover:bg-[#d4b886] text-[#3d2512] font-bold text-xs"
                            >+</button>
                            <button
                              type="button"
                              onClick={() => onRemovePartyItem(it.id)}
                              className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                              title="Eliminar objeto"
                            >
                              <i className="ph-bold ph-trash text-xs"></i>
                            </button>
                          </div>
                        </div>

                        {players.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-[#8b6914]/20">
                            <span className="text-[10px] font-bold text-[#6b4c2a]">Entregar:</span>
                            {it.quantity > 1 && (
                              <input
                                type="number"
                                min="1"
                                max={it.quantity}
                                value={qtyToMove}
                                onChange={e => setMoveQtyMap(prev => ({ ...prev, [it.id]: parseInt(e.target.value, 10) || 1 }))}
                                className="w-11 text-center text-[11px] font-mono font-bold bg-white border border-[#8b6914]/40 rounded px-1 py-0.5"
                              />
                            )}
                            {players.map(pj => (
                              <button
                                key={pj.id}
                                type="button"
                                onClick={() => {
                                  onMovePartyItemToPlayer(it.id, pj, onGiveItemToPlayer, qtyToMove);
                                  flashMsg(true, `Entregado ${it.name} ×${qtyToMove} a ${pj.name}`);
                                }}
                                className="px-2 py-0.5 rounded-md bg-[#3d2512]/10 hover:bg-[#3d2512] text-[#3d2512] hover:text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
                              >
                                → {pj.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: History Log */}
          {tab === 'log' && (
            <div className="space-y-2">
              {treasury.log.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClearLog}
                    className="text-[10.5px] font-bold text-[#7a1c1c] hover:underline"
                  >
                    Limpiar historial
                  </button>
                </div>
              )}
              {treasury.log.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6b4c2a] italic">
                  Aún no hay movimientos registrados.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {treasury.log.map(entry => {
                    const badgeCls =
                      entry.kind === 'in'
                        ? 'bg-[#1a5c2a]/15 text-[#14532d] border-[#1a5c2a]/35'
                        : entry.kind === 'out'
                        ? 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
                        : entry.kind === 'transfer'
                        ? 'bg-[#1a3a6b]/12 text-[#1a3a6b] border-[#1a3a6b]/35'
                        : 'bg-[#8b6914]/15 text-[#5c3317] border-[#8b6914]/35';
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#faf4e8] border border-[#8b6914]/25 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10.5px] border flex-shrink-0 ${badgeCls}`}>
                            {entry.amountStr}
                          </span>
                          <span className="text-[#2c1a0e] truncate">{entry.text}</span>
                        </div>
                        <span className="text-[10px] text-[#8b6914] flex-shrink-0">
                          {new Date(entry.ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

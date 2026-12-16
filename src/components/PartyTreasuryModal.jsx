import { useState, useEffect, useRef } from 'react';
import { formatCoinsSummary, totalInGold, deductFromPurse, COIN_LABELS } from '../hooks/usePartyTreasury.js';
import { generateId } from '../utils/index.jsx';

const COIN_CARDS = [
  { key: 'gold',     label: 'Oro (po)',      accent: 'text-[#8b6914] bg-[#d4a84b]/15 border-[#8b6914]/45' },
  { key: 'silver',   label: 'Plata (pp)',    accent: 'text-[#52525b] bg-[#a1a1aa]/15 border-[#71717a]/35' },
  { key: 'copper',   label: 'Cobre (pc)',    accent: 'text-[#9a3412] bg-[#c2410c]/12 border-[#9a3412]/35' },
  { key: 'electrum', label: 'Electrum (pe)', accent: 'text-[#1a5c6b] bg-[#0e7490]/10 border-[#1a5c6b]/35' },
];

export default function PartyTreasuryModal({
  isOpen,
  onClose,
  treasury,
  players,
  onAddPartyCoins,
  onSpendPartyCoins,
  onSetPartyCoinDirect,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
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

  // Party coin form
  const [coinAmount, setCoinAmount] = useState('');
  const [coinType, setCoinType] = useState('gold');
  const [coinNote, setCoinNote] = useState('');
  const [coinFeedback, setCoinFeedback] = useState(null);

  // Per-player quick transfer inputs { [playerId]: { amount: '', coin: 'gold' } }
  const [rowInputs, setRowInputs] = useState({});
  const [txFeedback, setTxFeedback] = useState(null);

  // Split loot form
  const [splitAmount, setSplitAmount] = useState('');
  const [splitCoin, setSplitCoin] = useState('gold');
  const [splitSource, setSplitSource] = useState('new'); // 'new' | 'party'
  const [splitNote, setSplitNote] = useState('');
  const [splitFeedback, setSplitFeedback] = useState(null);

  // Per-item transfer quantity for stacked items in party bag { [itemId]: number }
  const [moveQtyMap, setMoveQtyMap] = useState({});

  // Quick gift / party bag item form
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemDesc, setItemDesc] = useState('');
  const [itemTarget, setItemTarget] = useState('party'); // 'party' | playerId
  const [itemFeedback, setItemFeedback] = useState(null);
  const flashTimersRef = useRef(new Map());

  useEffect(() => {
    if (itemTarget !== 'party' && !players.some(p => p.id === itemTarget)) {
      setItemTarget('party');
    }
  }, [players, itemTarget]);

  useEffect(() => {
    return () => {
      flashTimersRef.current.forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const flashMsg = (setter, ok, text) => {
    setter({ ok, text });
    const prevTimer = flashTimersRef.current.get(setter);
    if (prevTimer) clearTimeout(prevTimer);
    const t = setTimeout(() => setter(null), 2600);
    flashTimersRef.current.set(setter, t);
  };

  const getRowInput = (pid) => rowInputs[pid] || { amount: '', coin: 'gold' };
  const setRowField = (pid, field, value) => {
    setRowInputs(prev => ({
      ...prev,
      [pid]: { ...(prev[pid] || { amount: '', coin: 'gold' }), [field]: value },
    }));
  };

  const handlePartyCoinOp = (isAdd) => {
    const res = isAdd
      ? onAddPartyCoins(coinType, coinAmount, coinNote)
      : onSpendPartyCoins(coinType, coinAmount, coinNote);
    if (!res.ok) {
      flashMsg(setCoinFeedback, false, res.error);
      return;
    }
    setCoinAmount('');
    setCoinNote('');
    flashMsg(setCoinFeedback, true, isAdd ? 'Monedas añadidas al fondo común' : 'Gasto registrado');
  };

  const handleRowTransfer = (player, direction) => {
    const { amount, coin } = getRowInput(player.id);
    const res = direction === 'toPlayer'
      ? onTransferPartyToPlayer(player, coin, amount, onUpdateCreature)
      : onTransferPlayerToParty(player, coin, amount, onUpdateCreature);
    if (!res.ok) {
      flashMsg(setTxFeedback, false, res.error);
      return;
    }
    setRowField(player.id, 'amount', '');
    flashMsg(
      setTxFeedback,
      true,
      direction === 'toPlayer'
        ? `Entregado ${amount} ${COIN_LABELS[coin]} de Party a ${player.name}`
        : `${player.name} aportó ${amount} ${COIN_LABELS[coin]} a Party`
    );
  };

  const handleRowSpend = (player) => {
    const { amount, coin } = getRowInput(player.id);
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (qty <= 0) {
      flashMsg(setTxFeedback, false, 'Ingresa una cantidad mayor a 0');
      return;
    }
    const nextPurse = deductFromPurse(player, coin, qty);
    if (!nextPurse) {
      flashMsg(setTxFeedback, false, `${player.name} no tiene fondos suficientes`);
      return;
    }
    onUpdateCreature(player.id, nextPurse);
    onLogExternalGift(`−${qty} ${COIN_LABELS[coin]}`, `Gasto de ${player.name}`, 'out');
    setRowField(player.id, 'amount', '');
    flashMsg(setTxFeedback, true, `${player.name} gastó ${qty} ${COIN_LABELS[coin]}`);
  };

  const handleSplitLoot = (e) => {
    e?.preventDefault?.();
    if (!onSplitCoinsAmongPlayers) return;
    const res = onSplitCoinsAmongPlayers(
      players,
      splitCoin,
      splitAmount,
      splitSource,
      onUpdateCreature,
      splitNote
    );
    if (!res.ok) {
      flashMsg(setSplitFeedback, false, res.error);
      return;
    }
    const lbl = COIN_LABELS[splitCoin];
    const remTxt = splitSource === 'new' && res.remainder > 0
      ? ` (+${res.remainder} ${lbl} al fondo común)`
      : '';
    setSplitAmount('');
    setSplitNote('');
    flashMsg(
      setSplitFeedback,
      true,
      `Repartido: ${res.perPlayer} ${lbl} a cada PJ (${players.length})${remTxt}`
    );
  };

  const parsedSplitQty = Math.max(0, parseInt(splitAmount, 10) || 0);
  const splitPerPlayer = players.length > 0 ? Math.floor(parsedSplitQty / players.length) : 0;
  const splitRemainder = players.length > 0 ? parsedSplitQty % players.length : 0;

  const handleQuickGiveItem = (e) => {
    e.preventDefault();
    const clean = itemName.trim();
    const qty = Math.max(1, parseInt(itemQty, 10) || 1);
    if (!clean) return;

    if (itemTarget === 'party') {
      onAddPartyItem({ name: clean, quantity: qty, description: itemDesc.trim() });
      flashMsg(setItemFeedback, true, `"${clean}" ×${qty} guardado en la mochila del grupo`);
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
      flashMsg(setItemFeedback, true, `"${clean}" ×${qty} entregado a ${targetPlayer.name}`);
    }
    setItemName('');
    setItemQty('1');
    setItemDesc('');
  };

  const eqGold = totalInGold(treasury);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#2c1a0e]/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Bolsa de la Party"
      onClick={onClose}
    >
      <div
        className="bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden"
        style={{ maxHeight: '88vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#e8d4a8]/75 border-b border-[#8b6914]/40">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-coins text-[#8b6914] text-lg"></i>
            <div>
              <h2 className="font-cinzel font-black text-sm text-[#2c1a0e] leading-tight">
                Bolsa de la Party
              </h2>
              <p className="text-[11px] text-[#6b4c2a]">
                Fondo común: <strong className="text-[#8b6914]">{formatCoinsSummary(treasury)}</strong>
                {eqGold > 0 && <span className="ml-1 opacity-75">(≈ {eqGold.toFixed(eqGold % 1 === 0 ? 0 : 2)} po)</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded-lg transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2 bg-[#e8d4a8]/35 border-b border-[#8b6914]/25 grid grid-cols-3 gap-1.5">
          {[
            { id: 'coins', label: 'Monedas',           icon: 'ph-coins',          badge: null },
            { id: 'bag',   label: 'Mochila y Objetos', icon: 'ph-backpack',       badge: treasury.items.length },
            { id: 'log',   label: 'Historial',         icon: 'ph-clock-counter-clockwise', badge: treasury.log.length },
          ].map(t => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 text-xs font-bold py-1.5 px-2 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#faf4e8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                }`}
              >
                <i className={`ph-bold ${t.icon} text-xs`}></i>
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span className={`text-[10px] px-1.5 rounded-full ${active ? 'bg-[#f2e0b6]/20 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#5c3317]'}`}>
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto custom-scrollbar flex-1 space-y-4">

          {/* ── TAB 1: MONEDAS Y TRANSFERENCIAS ── */}
          {tab === 'coins' && (
            <>
              {/* Editable party coin balances */}
              <div className="grid grid-cols-4 gap-2">
                {COIN_CARDS.map(({ key, label, accent }) => (
                  <div key={key} className={`rounded-lg border p-2 text-center ${accent}`}>
                    <div className="text-[10px] font-bold uppercase opacity-80 mb-1">{label}</div>
                    <input
                      type="number"
                      min="0"
                      value={treasury[key] || 0}
                      onChange={e => onSetPartyCoinDirect(key, e.target.value)}
                      className="w-full text-center font-mono font-black text-lg bg-transparent hover:bg-white/50 focus:bg-white rounded focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
                    />
                  </div>
                ))}
              </div>

              {/* Add / Spend party coins */}
              <div className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/80 p-3 space-y-2">
                <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1.5">
                  <i className="ph-bold ph-wallet text-[#8b6914]"></i>
                  Ingresar o gastar del fondo común
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    placeholder="Cantidad"
                    value={coinAmount}
                    onChange={e => setCoinAmount(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handlePartyCoinOp(true); }}
                    className="w-24 bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                  <select
                    value={coinType}
                    onChange={e => setCoinType(e.target.value)}
                    className="bg-[#e8d4a8] border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none"
                  >
                    {Object.entries(COIN_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Motivo (ej. Cofre goblin, Posada…)"
                    value={coinNote}
                    onChange={e => setCoinNote(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handlePartyCoinOp(true); }}
                    className="flex-1 min-w-[10rem] bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePartyCoinOp(true)}
                    className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors flex items-center justify-center gap-1"
                  >
                    <i className="ph-bold ph-plus text-xs"></i> Ingresar
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePartyCoinOp(false)}
                    className="flex-1 py-1.5 text-xs font-bold rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] transition-colors flex items-center justify-center gap-1"
                  >
                    <i className="ph-bold ph-minus text-xs"></i> Gastar
                  </button>
                </div>
                {coinFeedback && (
                  <p className={`text-[11px] font-bold ${coinFeedback.ok ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                    {coinFeedback.text}
                  </p>
                )}
              </div>

              {/* Split loot evenly among players */}
              {players.length > 0 && onSplitCoinsAmongPlayers && (
                <form
                  onSubmit={handleSplitLoot}
                  className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/80 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1.5">
                      <i className="ph-bold ph-scales text-[#8b6914]"></i>
                      Repartir botín equitativamente ({players.length} PJs)
                    </div>
                    <div className="inline-flex rounded-lg border border-[#8b6914]/35 overflow-hidden bg-[#f0e6cc]">
                      <button
                        type="button"
                        onClick={() => setSplitSource('new')}
                        className={`px-2 py-0.5 text-[10px] font-bold transition-colors ${
                          splitSource === 'new'
                            ? 'bg-[#3d2512] text-[#f2e0b6]'
                            : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                        }`}
                      >
                        Botín nuevo
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitSource('party')}
                        className={`px-2 py-0.5 text-[10px] font-bold transition-colors ${
                          splitSource === 'party'
                            ? 'bg-[#3d2512] text-[#f2e0b6]'
                            : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                        }`}
                      >
                        Desde la Party
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      placeholder="Total"
                      value={splitAmount}
                      onChange={e => setSplitAmount(e.target.value)}
                      className="w-24 bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                    <select
                      value={splitCoin}
                      onChange={e => setSplitCoin(e.target.value)}
                      className="bg-[#e8d4a8] border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none"
                    >
                      {Object.entries(COIN_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>{lbl}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Motivo (ej. Tesoro del dragón…)"
                      value={splitNote}
                      onChange={e => setSplitNote(e.target.value)}
                      className="flex-1 min-w-[9rem] bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex items-center gap-1"
                    >
                      <i className="ph-bold ph-arrows-split text-xs"></i> Repartir
                    </button>
                  </div>

                  {parsedSplitQty > 0 && (
                    <div className="text-[11px] text-[#5c3317] bg-[#e8d4a8]/45 border border-[#8b6914]/25 rounded-lg px-2.5 py-1 flex items-center justify-between gap-2 flex-wrap">
                      <span>
                        Cada PJ recibe{' '}
                        <strong className="font-mono text-[#1a5c2a]">
                          {splitPerPlayer} {COIN_LABELS[splitCoin]}
                        </strong>
                      </span>
                      {splitRemainder > 0 && (
                        <span className="text-[10px] text-[#6b4c2a]">
                          {splitSource === 'new'
                            ? `Sobrante: +${splitRemainder} ${COIN_LABELS[splitCoin]} a la Bolsa de la Party`
                            : `Sobrante (${splitRemainder} ${COIN_LABELS[splitCoin]}) queda en la Party`}
                        </span>
                      )}
                    </div>
                  )}

                  {splitFeedback && (
                    <p className={`text-[11px] font-bold ${splitFeedback.ok ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                      {splitFeedback.text}
                    </p>
                  )}
                </form>
              )}

              {/* Direct per-player rows: give from Party or deposit to Party */}
              <div className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/80 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1.5">
                    <i className="ph-bold ph-arrows-left-right text-[#8b6914]"></i>
                    Dar desde la Party / Aportar por PJ
                  </div>
                  <span className="text-[10px] text-[#6b4c2a]">Cambio automático (1 po = 10 pp)</span>
                </div>

                {players.length === 0 ? (
                  <p className="text-xs text-[#6b4c2a] italic">Añade al menos un PJ al encuentro para transferir monedas.</p>
                ) : (
                  <div className="space-y-1.5">
                    {players.map(p => {
                      const inp = getRowInput(p.id);
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f0e6cc]/85 border border-[#8b6914]/30"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#2c1a0e] truncate leading-tight">{p.name}</div>
                            <div className="text-[10px] font-mono font-bold text-[#8b6914] leading-tight">
                              {formatCoinsSummary(p)}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <input
                              type="number"
                              min="1"
                              placeholder="0"
                              value={inp.amount}
                              onChange={e => setRowField(p.id, 'amount', e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter') handleRowTransfer(p, 'toPlayer'); }}
                              title="Cantidad (Enter da desde la Party)"
                              className="w-14 text-center bg-white border border-[#8b6914]/40 rounded px-1.5 py-1 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                            />
                            <select
                              value={inp.coin}
                              onChange={e => setRowField(p.id, 'coin', e.target.value)}
                              className="bg-[#e8d4a8] border border-[#8b6914]/40 rounded px-1 py-1 text-[11px] font-bold text-[#2c1a0e] focus:outline-none"
                            >
                              {Object.entries(COIN_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>{lbl}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRowTransfer(p, 'toPlayer')}
                              title={`Dar desde la Bolsa de la Party a ${p.name}`}
                              className="px-2 py-1 text-[10px] font-bold rounded bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors whitespace-nowrap"
                            >
                              + Dar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRowTransfer(p, 'toParty')}
                              title={`Mover desde ${p.name} hacia la Bolsa de la Party`}
                              className="px-2 py-1 text-[10px] font-bold rounded bg-[#8b6914] hover:bg-[#6e520e] text-[#f2e0b6] transition-colors whitespace-nowrap"
                            >
                              → Party
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRowSpend(p)}
                              title={`Gastar / descontar directamente del bolsillo de ${p.name}`}
                              className="px-2 py-1 text-[10px] font-bold rounded bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] transition-colors whitespace-nowrap"
                            >
                              − Gastar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {txFeedback && (
                  <p className={`text-[11px] font-bold ${txFeedback.ok ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                    {txFeedback.text}
                  </p>
                )}
              </div>
            </>
          )}

          {/* ── TAB 2: MOCHILA COMPARTIDA Y DAR OBJETO RÁPIDO ── */}
          {tab === 'bag' && (
            <>
              <form onSubmit={handleQuickGiveItem} className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/80 p-3 space-y-2">
                <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1.5">
                  <i className="ph-bold ph-gift text-[#1a5c2a]"></i>
                  Dar objeto rápido
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    required
                    placeholder="Nombre del objeto (ej. Llave oxidada, Rubí 100 po…)"
                    value={itemName}
                    onChange={e => setItemName(e.target.value)}
                    className="flex-1 bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={itemQty}
                    onChange={e => setItemQty(e.target.value)}
                    title="Cantidad"
                    className="w-16 text-center bg-white border border-[#8b6914]/40 rounded-lg px-1.5 py-1.5 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Descripción o nota opcional"
                  value={itemDesc}
                  onChange={e => setItemDesc(e.target.value)}
                  className="w-full bg-white border border-[#8b6914]/35 rounded-lg px-2.5 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />

                <div className="flex items-center gap-2">
                  <select
                    value={itemTarget}
                    onChange={e => setItemTarget(e.target.value)}
                    className="flex-1 bg-[#e8d4a8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none"
                  >
                    <option value="party">🎒 Mochila compartida de la Party</option>
                    {players.map(p => (
                      <option key={p.id} value={p.id}>
                        👤 Entregar a {p.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-bold rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors flex-shrink-0"
                  >
                    Entregar
                  </button>
                </div>

                {itemFeedback && (
                  <p className={`text-[11px] font-bold ${itemFeedback.ok ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                    {itemFeedback.text}
                  </p>
                )}
              </form>

              {/* Shared Party Inventory */}
              <div className="space-y-2">
                <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1.5">
                  <i className="ph-bold ph-backpack text-[#8b6914]"></i>
                  Mochila compartida ({treasury.items.length})
                </div>

                {treasury.items.length === 0 ? (
                  <p className="text-xs text-[#6b4c2a] italic text-center py-6 bg-[#faf4e8]/50 rounded-xl border border-dashed border-[#8b6914]/30">
                    La mochila del grupo está vacía. Guarda aquí botín sin repartir, gemas, llaves o provisiones compartidas.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {treasury.items.map(it => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#faf4e8] border border-[#8b6914]/30"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2c1a0e] truncate">{it.name}</div>
                          {it.description && (
                            <div className="text-[10px] text-[#6b4c2a] truncate">{it.description}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <div className="inline-flex items-center border border-[#8b6914]/35 rounded bg-[#f0e6cc]">
                            <button
                              type="button"
                              onClick={() => onUpdatePartyItemQty(it.id, -1)}
                              className="w-5 h-6 text-xs font-bold text-[#7a1c1c] hover:bg-[#e8d4a8]"
                            >
                              −
                            </button>
                            <span className="px-1.5 text-xs font-mono font-bold text-[#2c1a0e]">{it.quantity}</span>
                            <button
                              type="button"
                              onClick={() => onUpdatePartyItemQty(it.id, 1)}
                              className="w-5 h-6 text-xs font-bold text-[#1a5c2a] hover:bg-[#e8d4a8]"
                            >
                              +
                            </button>
                          </div>

                          {players.length > 0 && (() => {
                            const rawQty = moveQtyMap[it.id] ?? 1;
                            const moveQty = Math.max(1, Math.min(it.quantity, parseInt(rawQty, 10) || 1));
                            return (
                              <div className="flex items-center gap-1">
                                {it.quantity > 1 && (
                                  <>
                                    <input
                                      type="number"
                                      min="1"
                                      max={it.quantity}
                                      value={moveQty}
                                      onChange={e => setMoveQtyMap(prev => ({
                                        ...prev,
                                        [it.id]: Math.max(1, Math.min(it.quantity, parseInt(e.target.value, 10) || 1)),
                                      }))}
                                      title="Cantidad a transferir"
                                      className="w-10 text-center bg-white border border-[#8b6914]/40 rounded px-1 py-0.5 text-[10px] font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setMoveQtyMap(prev => ({ ...prev, [it.id]: it.quantity }))}
                                      title={`Seleccionar todo (${it.quantity})`}
                                      className={`px-1.5 py-0.5 rounded border text-[9px] font-bold transition-colors ${
                                        moveQty === it.quantity
                                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                          : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                      }`}
                                    >
                                      Todo
                                    </button>
                                  </>
                                )}
                                <select
                                  value=""
                                  onChange={e => {
                                    const target = players.find(p => p.id === e.target.value);
                                    if (target) {
                                      onMovePartyItemToPlayer(it.id, target, onGiveItemToPlayer, moveQty);
                                      setMoveQtyMap(prev => {
                                        const next = { ...prev };
                                        delete next[it.id];
                                        return next;
                                      });
                                    }
                                  }}
                                  title={`Pasar ${moveQty} unidad(es) al inventario de un PJ`}
                                  className="bg-[#e8d4a8] hover:bg-[#d8c290] border border-[#8b6914]/40 rounded px-1.5 py-1 text-[10px] font-bold text-[#5c3317] cursor-pointer focus:outline-none"
                                >
                                  <option value="">
                                    {it.quantity > 1 ? `Dar ×${moveQty} a PJ…` : 'Dar a PJ…'}
                                  </option>
                                  {players.map(p => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                  ))}
                                </select>
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            onClick={() => onRemovePartyItem(it.id)}
                            title="Eliminar objeto"
                            className="text-[#7a1c1c]/60 hover:text-[#7a1c1c] p-1"
                          >
                            <i className="ph-bold ph-trash text-xs"></i>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── TAB 3: HISTORIAL DE MOVIMIENTOS ── */}
          {tab === 'log' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317]">
                  Últimos movimientos
                </span>
                {treasury.log.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearLog}
                    className="text-[10px] font-bold text-[#7a1c1c] hover:underline"
                  >
                    Limpiar historial
                  </button>
                )}
              </div>

              {treasury.log.length === 0 ? (
                <p className="text-xs text-[#6b4c2a] italic text-center py-8 bg-[#faf4e8]/50 rounded-xl border border-dashed border-[#8b6914]/30">
                  Sin movimientos registrados todavía.
                </p>
              ) : (
                <div className="space-y-1">
                  {treasury.log.map(entry => {
                    const badgeCls =
                      entry.kind === 'in'
                        ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35'
                        : entry.kind === 'out'
                          ? 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35'
                          : entry.kind === 'item'
                            ? 'bg-[#1a3a6b]/12 text-[#1a3a6b] border-[#1a3a6b]/30'
                            : 'bg-[#8b6914]/15 text-[#8b6914] border-[#8b6914]/35';
                    const timeStr = new Date(entry.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/25 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`font-mono font-bold text-[10px] px-1.5 py-0.5 rounded border flex-shrink-0 ${badgeCls}`}>
                            {entry.amountStr}
                          </span>
                          <span className="text-[#2c1a0e] truncate">{entry.text}</span>
                        </div>
                        <span className="text-[10px] text-[#8a6d50] font-mono flex-shrink-0">{timeStr}</span>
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

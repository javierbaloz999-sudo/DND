import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { deductFromPurse, formatCoinsSummary, COIN_LABELS } from '../hooks/usePartyTreasury.js';

export default function PlayerGoldBadge({
  creature,
  partyTreasury,
  onUpdate,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const [hoverPos, setHoverPos] = useState(null);
  const [popoverPos, setPopoverPos] = useState(null);
  const [amount, setAmount] = useState('');
  const [coin, setCoin] = useState('gold');
  const [errorMsg, setErrorMsg] = useState('');

  const btnRef = useRef(null);
  const popRef = useRef(null);

  const open = Boolean(popoverPos);

  const handleEnter = useCallback((e) => {
    if (open) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clampedX = Math.min(Math.max(8, rect.left), window.innerWidth - 230);
    setHoverPos({ x: clampedX, y: rect.top });
  }, [open]);

  const handleLeave = useCallback(() => setHoverPos(null), []);

  const handleTogglePopover = (e) => {
    e.stopPropagation();
    setHoverPos(null);
    setErrorMsg('');
    if (open) {
      setPopoverPos(null);
      return;
    }
    const rect = btnRef.current.getBoundingClientRect();
    const popWidth = 264;
    const popHeight = 278;
    const x = Math.min(Math.max(8, rect.left - 40), window.innerWidth - popWidth - 8);
    const fitsBelow = rect.bottom + popHeight + 12 < window.innerHeight;
    const y = fitsBelow ? rect.bottom + 6 : Math.max(8, rect.top - popHeight - 6);
    setPopoverPos({ x, y });
  };

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (
        popRef.current && !popRef.current.contains(e.target) &&
        btnRef.current && !btnRef.current.contains(e.target)
      ) {
        setPopoverPos(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setPopoverPos(null);
    };
    const onScroll = (e) => {
      if (popRef.current && popRef.current.contains(e.target)) return;
      setPopoverPos(null);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  const handleAdd = () => {
    const qty = parseInt(amount, 10);
    if (Number.isNaN(qty) || qty <= 0) { setErrorMsg('Escribe una cantidad válida'); return; }
    onUpdate(creature.id, { [coin]: (creature[coin] || 0) + qty });
    setAmount('');
    setErrorMsg('');
  };

  const handleRemove = () => {
    const qty = parseInt(amount, 10);
    if (Number.isNaN(qty) || qty <= 0) { setErrorMsg('Escribe una cantidad válida'); return; }
    const nextPurse = deductFromPurse(creature, coin, qty);
    if (!nextPurse) { setErrorMsg('Fondos insuficientes'); return; }
    onUpdate(creature.id, nextPurse);
    setAmount('');
    setErrorMsg('');
  };

  const handleFromParty = () => {
    const qty = parseInt(amount, 10);
    if (Number.isNaN(qty) || qty <= 0) { setErrorMsg('Escribe una cantidad válida'); return; }
    const res = onTransferPartyToPlayer(creature, coin, qty, onUpdate);
    if (!res?.ok) { setErrorMsg(res?.error || 'Sin fondos en Party'); return; }
    setAmount('');
    setErrorMsg('');
  };

  const handleToParty = () => {
    const qty = parseInt(amount, 10);
    if (Number.isNaN(qty) || qty <= 0) { setErrorMsg('Escribe una cantidad válida'); return; }
    const res = onTransferPlayerToParty(creature, coin, qty, onUpdate);
    if (!res?.ok) { setErrorMsg(res?.error || 'Fondos insuficientes'); return; }
    setAmount('');
    setErrorMsg('');
  };

  const hasMoney =
    (creature.gold || 0) > 0 ||
    (creature.silver || 0) > 0 ||
    (creature.electrum || 0) > 0 ||
    (creature.copper || 0) > 0;

  return (
    <div
      className="inline-flex"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onClick={e => e.stopPropagation()}
    >
      <button
        ref={btnRef}
        type="button"
        onClick={handleTogglePopover}
        aria-label={`Bolsa de oro de ${creature.name}`}
        className={`w-[22px] h-[22px] flex items-center justify-center rounded border transition-colors ${
          open
            ? 'bg-[#8b6914] text-[#f2e0b6] border-[#8b6914] shadow-sm'
            : hasMoney
              ? 'bg-[#d4a84b]/25 hover:bg-[#d4a84b]/45 text-[#8b6914] border-[#8b6914]/50'
              : 'bg-[#e8d4a8]/60 hover:bg-[#d4a84b]/30 text-[#8a6d50] border-[#8b6914]/30'
        }`}
      >
        <i className="ph-bold ph-coins text-xs"></i>
      </button>

      {/* Hover Tooltip */}
      {hoverPos && !open && createPortal(
        <div
          className="fixed z-[9999] bg-[#2c1a0e] text-[#f2e0b6] text-[11px] rounded-lg px-2.5 py-1.5 shadow-xl pointer-events-none border border-[#8b6914]/60 whitespace-nowrap"
          style={{ left: hoverPos.x, top: hoverPos.y - 8, transform: 'translateY(-100%)' }}
        >
          <div className="font-bold flex items-center gap-1.5 text-[#f2d08b]">
            <i className="ph-bold ph-coins text-xs"></i>
            <span>{formatCoinsSummary(creature)}</span>
          </div>
          <div className="text-[9px] text-[#c9a96e] mt-0.5">Clic para dar, quitar o transferir</div>
        </div>,
        document.body
      )}

      {/* Quick Gold Popover */}
      {open && createPortal(
        <div
          ref={popRef}
          onClick={e => e.stopPropagation()}
          className="fixed z-[9999] w-[264px] bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl p-3 flex flex-col gap-2"
          style={{ left: popoverPos.x, top: popoverPos.y }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#8b6914]/25 pb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <i className="ph-bold ph-coins text-[#8b6914] text-sm flex-shrink-0"></i>
              <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                {creature.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPopoverPos(null)}
              className="text-[#6b4c2a] hover:text-[#2c1a0e] p-0.5"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>

          {/* Current Purse */}
          {(() => {
            const coins = [
              { k: 'gold',     label: 'po', cls: 'text-[#8b6914] bg-[#d4a84b]/15 border-[#8b6914]/35' },
              { k: 'silver',   label: 'pp', cls: 'text-[#52525b] bg-[#a1a1aa]/15 border-[#71717a]/30' },
              ...((creature.electrum || 0) > 0
                ? [{ k: 'electrum', label: 'pe', cls: 'text-[#1a5c6b] bg-[#1a5c6b]/12 border-[#1a5c6b]/30' }]
                : []),
              { k: 'copper',   label: 'pc', cls: 'text-[#9a3412] bg-[#c2410c]/12 border-[#9a3412]/30' },
            ];
            return (
              <div className={`grid gap-1 text-center ${coins.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}>
                {coins.map(({ k, label, cls }) => (
                  <div key={k} className={`rounded border py-1 px-1 ${cls}`}>
                    <div className="font-mono font-black text-xs leading-none">{creature[k] || 0}</div>
                    <div className="text-[9px] font-bold uppercase opacity-75">{label}</div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Amount + Coin */}
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="1"
              placeholder="Cant."
              value={amount}
              onChange={e => { setAmount(e.target.value); setErrorMsg(''); }}
              onKeyDown={e => { if (e.key === 'Enter') handleAdd(); }}
              autoFocus
              className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:bg-white focus:border-[#8b6914]"
            />
            <select
              value={coin}
              onChange={e => setCoin(e.target.value)}
              className="bg-[#e8d4a8] border border-[#8b6914]/45 rounded-lg px-1.5 py-1 text-xs font-bold text-[#2c1a0e] focus:outline-none"
            >
              {Object.entries(COIN_LABELS)
                .filter(([k]) => k !== 'electrum')
                .map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
            </select>
          </div>

          {/* Quick Add / Remove */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleAdd}
              className="py-1 px-2 text-[11px] font-bold rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors flex items-center justify-center gap-1"
            >
              <i className="ph-bold ph-plus text-[10px]"></i> Dar
            </button>
            <button
              type="button"
              onClick={handleRemove}
              className="py-1 px-2 text-[11px] font-bold rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] transition-colors flex items-center justify-center gap-1"
            >
              <i className="ph-bold ph-minus text-[10px]"></i> Quitar
            </button>
          </div>

          {/* Party Transfer */}
          {partyTreasury && (
            <div className="pt-1.5 border-t border-[#8b6914]/25 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] text-[#6b4c2a]">
                <span className="font-bold">Bolsa Party:</span>
                <span className="font-mono font-bold text-[#8b6914]">{formatCoinsSummary(partyTreasury)}</span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={handleFromParty}
                  title="Transferir desde la Bolsa de la Party a este PJ"
                  className="py-1 px-1.5 text-[10px] font-bold rounded border border-[#8b6914]/40 bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] transition-colors"
                >
                  ← De Party
                </button>
                <button
                  type="button"
                  onClick={handleToParty}
                  title="Aportar desde este PJ a la Bolsa de la Party"
                  className="py-1 px-1.5 text-[10px] font-bold rounded border border-[#8b6914]/40 bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] transition-colors"
                >
                  → A Party
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-[10px] font-bold text-[#7a1c1c] text-center">{errorMsg}</p>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

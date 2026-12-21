import { useState, useEffect, useRef } from 'react';
import { generateId } from '../../utils/index.jsx';
import { deductFromPurse, formatCoinsSummary } from '../../hooks/usePartyTreasury.js';
import { rollDice } from '../../utils/dice.js';
import { buildCreatureWeaponFromResource } from '../../utils/generalResourcesStore.js';
import { buildDecrementStockPatch, priceStringToGold } from '../../utils/merchantInventory.js';
import {
  DEFAULT_HAGGLE_TIERS,
  normalizeHaggleTiers,
  evaluateHaggleRoll,
  formatTiersSummary,
  parseCopperPrice,
  formatCopperReadable,
  getPersuasionDetails,
  formatMod,
} from '../../utils/haggleUtils.js';

export default function QuickGiveItemModal({
  itemResource,
  players = [],
  merchants = [],
  initialMerchantId = '',
  defaultFree = false,
  onDelivered = null,
  rollLog = [],
  partyTreasury = null,
  onGiveItemToPlayer = null,
  onAddPartyItem = null,
  onSpendPartyCoins = null,
  onUpdateCreature = null,
  onSendLogEntry = null,
  onClose,
}) {
  const isClue = itemResource?.type === 'description';
  const unitCp = isClue ? 0 : parseCopperPrice(itemResource?.price);
  const [target, setTarget] = useState(() => players[0]?.id || (partyTreasury ? 'party' : ''));
  const [qty, setQty] = useState(1);
  const [isFree, setIsFree] = useState(() => Boolean(defaultFree || isClue || unitCp <= 0));
  const [showHaggle, setShowHaggle] = useState(false);
  const [merchantId, setMerchantId] = useState(() => initialMerchantId || '');
  const [hagglerId, setHagglerId] = useState(() => players[0]?.id || '');
  const [rollingHaggle, setRollingHaggle] = useState(false);
  const [pendingRequestId, setPendingRequestId] = useState(null);
  const [haggleResult, setHaggleResult] = useState(null);
  const [priceInput, setPriceInput] = useState(() => (unitCp > 0 ? formatCopperReadable(unitCp) : ''));
  const [priceTouched, setPriceTouched] = useState(false);
  const [askPartyPay, setAskPartyPay] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const fallbackTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!priceTouched && unitCp > 0) {
      const rawCp = unitCp * Math.max(1, Number(qty) || 1);
      const discount = Number(haggleResult?.discountPct) || 0;
      const nextCp = discount > 0
        ? Math.max(1, Math.round(rawCp * (1 - discount / 100)))
        : rawCp;
      setPriceInput(formatCopperReadable(nextCp));
    }
  }, [qty, unitCp, priceTouched, haggleResult?.discountPct]);

  useEffect(() => {
    if (target && target !== 'party') {
      setHagglerId(target);
    }
  }, [target]);

  // Auto-apply player's remote roll result from shared rollLog when waiting on a player haggle request
  useEffect(() => {
    if (!pendingRequestId || !Array.isArray(rollLog)) return;
    const match = rollLog.find(e => e?.kind === 'haggle_result' && e.requestId === pendingRequestId);
    if (!match) return;
    setPendingRequestId(null);
    if (match.newCp > 0) {
      setIsFree(false);
      setPriceTouched(false);
      setPriceInput(formatCopperReadable(match.newCp));
    }
    setHaggleResult({
      playerName: match.playerName || match.name || 'Jugador',
      d20: match.d20,
      totalMod: match.totalMod,
      total: match.total,
      discountPct: match.discountPct || 0,
      oldPriceStr: match.oldPriceStr || '',
      newPriceStr: match.newPriceStr || '',
      explanation: match.explanation || '',
    });
  }, [pendingRequestId, rollLog]);

  if (!itemResource) return null;

  const baseTotalCp = unitCp * Math.max(1, Number(qty) || 1);
  const finalTotalCp = isFree ? 0 : parseCopperPrice(priceInput);
  const selectedHaggler = players.find(p => p.id === hagglerId) || players[0] || null;
  const hagglerStats = getPersuasionDetails(selectedHaggler);

  const selectedMerchant = merchants.find(m => m.id === merchantId) || null;
  const activeTiers = normalizeHaggleTiers(selectedMerchant?.haggleTiers || DEFAULT_HAGGLE_TIERS);
  const activeMerchantNote = selectedMerchant?.haggleNote || '';
  const activeMerchantName = selectedMerchant?.name || '';

  const handleRequestPlayerRoll = () => {
    if (!selectedHaggler || !onSendLogEntry) return;
    setFeedback(null);
    setAskPartyPay(false);
    setHaggleResult(null);

    const requestId = `hreq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const currentBaseCp = baseTotalCp > 0 ? baseTotalCp : parseCopperPrice(priceInput);
    const itemName = itemResource.title || 'Objeto';
    const merchantText = activeMerchantName ? ` con ${activeMerchantName}` : '';

    onSendLogEntry({
      id: requestId,
      kind: 'haggle_request',
      requestId,
      name: activeMerchantName || 'DM',
      targetCreatureId: selectedHaggler.id,
      playerName: selectedHaggler.name,
      itemName,
      baseCp: currentBaseCp,
      basePriceStr: formatCopperReadable(currentBaseCp),
      tiers: activeTiers,
      merchantName: activeMerchantName,
      merchantNote: activeMerchantNote,
      text: `${selectedHaggler.name} debe realizar una tirada de Carisma (Persuasión) para regatear por ${itemName}${merchantText}.`,
      ts: Date.now(),
    });

    setPendingRequestId(requestId);
  };

  const handleRollHaggleDM = () => {
    if (!selectedHaggler || rollingHaggle) return;
    setRollingHaggle(true);
    setPendingRequestId(null);
    setFeedback(null);
    setAskPartyPay(false);

    const mod = hagglerStats.totalMod;
    const notation = mod === 0 ? '1d20' : `1d20${mod > 0 ? `+${mod}` : mod}`;
    const itemName = itemResource.title || 'Objeto';
    const currentBaseCp = baseTotalCp > 0 ? baseTotalCp : parseCopperPrice(priceInput);

    let resolved = false;
    const finishRoll = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }

      const d20Val = Array.isArray(rolls) && rolls.length > 0
        ? Number(rolls[0]?.value ?? rolls[0] ?? (total - mod))
        : (total - mod);

      const { discountPct, explanation } = evaluateHaggleRoll(total, activeTiers, activeMerchantNote);
      const oldPriceStr = formatCopperReadable(currentBaseCp);
      const nextCp = currentBaseCp > 0
        ? Math.max(1, Math.round(currentBaseCp * (1 - discountPct / 100)))
        : 0;
      const newPriceStr = formatCopperReadable(nextCp);

      if (nextCp > 0) {
        setIsFree(false);
        setPriceTouched(false);
        setPriceInput(newPriceStr);
      }

      setHaggleResult({
        playerName: selectedHaggler.name,
        d20: d20Val,
        totalMod: mod,
        total,
        discountPct,
        oldPriceStr,
        newPriceStr,
        explanation,
      });

      if (onSendLogEntry) {
        const merchantSuffix = activeMerchantName ? ` con ${activeMerchantName}` : '';
        const priceNote = currentBaseCp > 0
          ? (discountPct > 0 ? ` Precio: ${oldPriceStr} -> ${newPriceStr}.` : ` Precio sin cambios (${oldPriceStr}).`)
          : '';
        onSendLogEntry({
          id: `haggle_${Date.now()}`,
          kind: 'haggle_result',
          name: selectedHaggler.name,
          playerName: selectedHaggler.name,
          d20: d20Val,
          totalMod: mod,
          total,
          discountPct,
          oldPriceStr,
          newPriceStr,
          newCp: nextCp,
          explanation,
          text: `Regateo por ${itemName}${merchantSuffix} (Persuasión ${formatMod(mod)}): d20 (${d20Val}) ${formatMod(mod)} = ${total}. ${explanation}${priceNote}`,
          ts: Date.now(),
        });
      }

      setRollingHaggle(false);
    };

    const started = rollDice(
      notation,
      `Regateo (${selectedHaggler.name} · Persuasión)`,
      (total, rolls) => finishRoll(total, rolls),
      null,
      { force: true }
    );

    if (!started) {
      const d20 = Math.floor(Math.random() * 20) + 1;
      finishRoll(d20 + mod, [d20]);
    } else {
      fallbackTimerRef.current = setTimeout(() => {
        const d20 = Math.floor(Math.random() * 20) + 1;
        finishRoll(d20 + mod, [d20]);
      }, 2500);
    }
  };

  const decrementMerchantStock = (soldQty) => {
    if (!selectedMerchant || !itemResource?.id || !onUpdateCreature) return;
    const patch = buildDecrementStockPatch(selectedMerchant, itemResource.id, soldQty);
    if (patch) {
      onUpdateCreature(selectedMerchant.id, patch);
    }
  };

  const buildPlayerInventoryPayload = (safeQty, itemName, notesText) => ({
    id: generateId(),
    name: itemName,
    quantity: safeQty,
    value: isClue ? 0 : priceStringToGold(itemResource.price || priceInput),
    weight: Number(itemResource.weight) || 0,
    description: itemResource.content || itemResource.description || notesText || '',
    category: itemResource.itemCategory || itemResource.category || (isClue ? 'Pista / Documento' : ''),
    itemCategory: itemResource.itemCategory || itemResource.category || (isClue ? 'Pista / Documento' : ''),
    rarity: itemResource.rarity || '',
    icon: itemResource.icon || (isClue ? 'scroll' : ''),
    notes: notesText,
  });

  const handlePayWithPartyForPlayer = () => {
    const safeQty = Math.max(1, Number(qty) || 1);
    const itemName = itemResource.title || 'Objeto';
    const notesText = [itemResource.itemCategory, itemResource.content].filter(Boolean).join(' · ').slice(0, 300);
    const player = players.find(p => p.id === target);
    if (!player || !onSpendPartyCoins) return;

    const res = onSpendPartyCoins('copper', finalTotalCp, `Compra para ${player.name}: ${safeQty}x ${itemName}`);
    if (!res?.ok) {
      setAskPartyPay(false);
      setFeedback({ ok: false, text: res?.error || 'La tesorería del grupo tampoco tiene suficientes monedas.' });
      return;
    }

    onGiveItemToPlayer?.(player.id, buildPlayerInventoryPayload(safeQty, itemName, notesText));
    decrementMerchantStock(safeQty);

    const weaponEntry = buildCreatureWeaponFromResource(itemResource);
    let equippedWeapon = false;
    if (weaponEntry && onUpdateCreature) {
      const existingWeapons = player.weapons || [];
      if (!existingWeapons.some(w => (w.name || '').toLowerCase() === (weaponEntry.name || '').toLowerCase())) {
        onUpdateCreature(player.id, { weapons: [...existingWeapons, weaponEntry] });
        equippedWeapon = true;
      }
    }

    setAskPartyPay(false);
    onDelivered?.({ recipientId: player.id, recipientName: player.name, quantity: safeQty });
    setFeedback({
      ok: true,
      text: `Pagado con la Tesorería del Grupo (${formatCopperReadable(finalTotalCp)}) y entregado ${safeQty}x ${itemName} a ${player.name}${equippedWeapon ? ' (equipada en Combate)' : ''}.`,
    });
    setTimeout(() => onClose?.(), 950);
  };

  const handleConfirm = () => {
    setFeedback(null);
    setAskPartyPay(false);
    const safeQty = Math.max(1, Number(qty) || 1);
    const itemName = itemResource.title || 'Objeto';
    const notesText = [itemResource.itemCategory, itemResource.content].filter(Boolean).join(' · ').slice(0, 300);

    if (!isFree && finalTotalCp <= 0) {
      setFeedback({ ok: false, text: 'Ingresa un precio válido (ej. 15 po, 5 pp, 4 pc) o activa "Entregar gratis".' });
      return;
    }

    if (target === 'party') {
      if (!isFree && finalTotalCp > 0 && onSpendPartyCoins) {
        const res = onSpendPartyCoins('copper', finalTotalCp, `Compra: ${safeQty}x ${itemName}`);
        if (!res?.ok) {
          setFeedback({ ok: false, text: res?.error || 'La tesorería del grupo no tiene suficientes monedas.' });
          return;
        }
      }
      onAddPartyItem?.({
        id: generateId(),
        name: itemName,
        quantity: safeQty,
        notes: notesText,
      });
      decrementMerchantStock(safeQty);
      onDelivered?.({ recipientId: 'party', recipientName: 'Tesorería del Grupo', quantity: safeQty });
      setFeedback({
        ok: true,
        text: !isFree
          ? `Añadido ${safeQty}x ${itemName} a la Tesorería (cobrado ${formatCopperReadable(finalTotalCp)}).`
          : `Añadido ${safeQty}x ${itemName} gratis a la Tesorería del grupo.`,
      });
      setTimeout(() => onClose?.(), 850);
      return;
    }

    const player = players.find(p => p.id === target);
    if (!player) {
      setFeedback({ ok: false, text: 'Selecciona un jugador o la tesorería.' });
      return;
    }

    let nextPurse = null;
    if (!isFree && finalTotalCp > 0) {
      nextPurse = deductFromPurse(player, 'copper', finalTotalCp);
      if (!nextPurse) {
        const partyCanPay = Boolean(partyTreasury && onSpendPartyCoins && deductFromPurse(partyTreasury, 'copper', finalTotalCp));
        if (partyCanPay) {
          setAskPartyPay(true);
          return;
        }
        setFeedback({
          ok: false,
          text: `${player.name} no tiene suficientes monedas (${formatCoinsSummary(player)}) y la Tesorería del Grupo tampoco alcanza (${formatCoinsSummary(partyTreasury || {})}).`,
        });
        return;
      }
    }

    const weaponEntry = buildCreatureWeaponFromResource(itemResource);
    let equippedWeapon = false;
    const creatureUpdates = { ...(nextPurse || {}) };
    if (weaponEntry) {
      const existingWeapons = player.weapons || [];
      if (!existingWeapons.some(w => (w.name || '').toLowerCase() === (weaponEntry.name || '').toLowerCase())) {
        creatureUpdates.weapons = [...existingWeapons, weaponEntry];
        equippedWeapon = true;
      }
    }
    if (Object.keys(creatureUpdates).length > 0) {
      onUpdateCreature?.(player.id, creatureUpdates);
    }

    onGiveItemToPlayer?.(player.id, buildPlayerInventoryPayload(safeQty, itemName, notesText));
    decrementMerchantStock(safeQty);
    onDelivered?.({ recipientId: player.id, recipientName: player.name, quantity: safeQty });

    setFeedback({
      ok: true,
      text: !isFree
        ? `Entregado ${safeQty}x ${itemName} a ${player.name} (cobrado ${formatCopperReadable(finalTotalCp)})${equippedWeapon ? ' y equipada en Combate' : ''}.`
        : `Entregado ${safeQty}x ${itemName} gratis a ${player.name}${equippedWeapon ? ' y equipada en Combate' : ''}.`,
    });
    setTimeout(() => onClose?.(), 850);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-md w-full p-4 shadow-2xl flex flex-col gap-3 max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
          <div>
            <div className="text-[9.5px] uppercase font-bold text-[#8b6914] tracking-wider">
              {isClue ? 'Entregar Pista al Inventario' : defaultFree ? 'Entregar Objeto Encontrado' : 'Entregar / Regatear Ítem'}
            </div>
            <h3 className="font-cinzel font-bold text-base text-[#2c1a0e]">
              {itemResource.title || (isClue ? 'Pista' : 'Objeto')}
            </h3>
            {!isClue && itemResource.price && (
              <span className="text-xs font-bold text-[#1a5c2a]">
                Precio base: {itemResource.price}
              </span>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1">
            <i className="ph-bold ph-x text-lg"></i>
          </button>
        </div>

        {/* Top action buttons: Regatear (Charisma roll) vs Entregar gratis */}
        {!isClue && (
        <div className="grid grid-cols-2 gap-1.5 bg-[#f0e6cc] p-1 rounded-lg border border-[#8b6914]/30">
          <button
            type="button"
            onClick={() => {
              setIsFree(false);
              setShowHaggle(v => !v);
            }}
            className={`text-xs font-bold py-1.5 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
              !isFree && showHaggle
                ? 'bg-[#8b6914] text-[#faf4e8] shadow-sm'
                : !isFree
                ? 'bg-[#1a5c2a] text-[#faf4e8] shadow-sm'
                : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-chats-circle text-sm"></i>
            <span>Regatear (Carisma)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsFree(v => !v);
              setShowHaggle(false);
            }}
            className={`text-xs font-bold py-1.5 rounded-md transition-colors flex items-center justify-center gap-1.5 ${
              isFree
                ? 'bg-[#1a3a6b] text-[#f2e0b6] shadow-sm'
                : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-gift text-sm"></i>
            <span>Entregar gratis</span>
          </button>
        </div>
        )}

        {/* Charisma Haggling Panel */}
        {!isFree && showHaggle && (
          <div className="bg-[#f0e6cc]/90 border border-[#8b6914]/45 rounded-xl p-3 flex flex-col gap-2.5">
            {/* Merchant personality selector (if any merchant PNJs exist) */}
            {merchants.length > 0 && (
              <div>
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                  Mercader (escala de rebajas)
                </label>
                <select
                  value={merchantId}
                  onChange={e => setMerchantId(e.target.value)}
                  className="w-full text-xs font-bold bg-white/80 border border-[#8b6914]/35 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none"
                >
                  <option value="">Estándar ({formatTiersSummary(DEFAULT_HAGGLE_TIERS)})</option>
                  {merchants.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({formatTiersSummary(m.haggleTiers)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                <i className="ph-bold ph-dice-twenty text-[#8b6914]"></i>
                Personaje que regatea
              </span>
              <span className="text-[9.5px] font-bold text-[#8b6914]">
                {formatTiersSummary(activeTiers)}
              </span>
            </div>

            {players.length === 0 ? (
              <p className="text-xs text-[#7a1c1c]">No hay personajes jugadores disponibles para regatear.</p>
            ) : (
              <>
                <select
                  value={selectedHaggler?.id || ''}
                  onChange={e => setHagglerId(e.target.value)}
                  className="w-full text-xs font-bold bg-white/80 border border-[#8b6914]/35 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none"
                >
                  {players.map(p => {
                    const d = getPersuasionDetails(p);
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} (CAR {d.chaScore} · Persuasión {formatMod(d.totalMod)})
                      </option>
                    );
                  })}
                </select>

                <div className="grid grid-cols-2 gap-1.5">
                  {onSendLogEntry && (
                    <button
                      type="button"
                      onClick={handleRequestPlayerRoll}
                      className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] flex items-center justify-center gap-1.5 shadow-sm"
                      title="Envía un botón al Chat para que solo este jugador tire su propio dado desde su celular"
                    >
                      <i className="ph-bold ph-device-mobile text-xs text-[#f2c96d]"></i>
                      <span>Pedir tirada a {selectedHaggler?.name}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={rollingHaggle}
                    onClick={handleRollHaggleDM}
                    className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#8b6914] hover:bg-[#6b4c2a] disabled:opacity-50 text-[#faf4e8] flex items-center justify-center gap-1.5 shadow-sm ${
                      !onSendLogEntry ? 'col-span-2' : ''
                    }`}
                    title="Realizar la tirada ahora mismo desde el tablero del DM"
                  >
                    <i className={`ph-bold ${rollingHaggle ? 'ph-spinner animate-spin' : 'ph-dice-twenty'} text-xs`}></i>
                    <span>{rollingHaggle ? 'Tirando...' : `Tirar DM (1d20${formatMod(hagglerStats.totalMod)})`}</span>
                  </button>
                </div>

                {pendingRequestId && (
                  <div className="rounded-lg bg-[#1a3a6b]/15 border border-[#1a3a6b]/40 px-2.5 py-2 text-[11px] text-[#1a3a6b] font-semibold flex items-center gap-2">
                    <i className="ph-bold ph-spinner animate-spin text-sm flex-shrink-0"></i>
                    <span>
                      Solicitud enviada al Chat. Esperando a que <strong>{selectedHaggler?.name}</strong> tire su dado (el precio se actualizará solo)...
                    </span>
                  </div>
                )}

                {haggleResult && (
                  <div
                    className={`rounded-lg p-2.5 text-xs border ${
                      haggleResult.discountPct > 0
                        ? 'bg-[#1a5c2a]/15 border-[#1a5c2a]/40 text-[#1a5c2a]'
                        : 'bg-[#7a1c1c]/12 border-[#7a1c1c]/35 text-[#7a1c1c]'
                    }`}
                  >
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span>
                        {haggleResult.playerName}: d20 ({haggleResult.d20}) {formatMod(haggleResult.totalMod)} = {haggleResult.total}
                      </span>
                      {haggleResult.discountPct > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#1a5c2a] text-[#faf4e8] text-[10px]">
                          -{haggleResult.discountPct}%
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] mt-0.5">{haggleResult.explanation}</div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Recipient + Qty */}
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a] block mb-1">
              Destinatario
            </label>
            <select
              value={target}
              onChange={e => setTarget(e.target.value)}
              className="w-full text-xs font-bold bg-white/80 border border-[#8b6914]/35 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
            >
              {players.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatCoinsSummary(p)})
                </option>
              ))}
              {partyTreasury && (
                <option value="party">
                  Tesorería del Grupo ({formatCoinsSummary(partyTreasury)})
                </option>
              )}
            </select>
          </div>
          <div>
            <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a] block mb-1">
              Cantidad
            </label>
            <input
              type="number"
              min="1"
              max="99"
              value={qty}
              onChange={e => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full text-xs font-bold text-center bg-white/80 border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>
        </div>

        {/* Editable final price */}
        {!isFree && (
          <div className="bg-[#f0e6cc]/80 border border-[#8b6914]/30 rounded-lg p-2.5 flex flex-col gap-1.5">
            <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a]">
              Precio final (ajustable manualmente)
            </label>
            <input
              type="text"
              value={priceInput}
              onChange={e => {
                setPriceTouched(true);
                setPriceInput(e.target.value);
              }}
              placeholder="Ej. 20 po, 15 po 5 pp, 4 pc..."
              className="w-full text-xs font-bold bg-white/80 border border-[#8b6914]/35 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>
        )}

        {askPartyPay && (() => {
          const player = players.find(p => p.id === target);
          return (
            <div className="rounded-lg bg-[#b45309]/15 border border-[#b45309]/45 p-3 flex flex-col gap-2">
              <div className="text-xs text-[#2c1a0e] leading-snug">
                <strong>{player?.name}</strong> no tiene suficientes monedas ({formatCoinsSummary(player || {})}).
                ¿Deseas pagar <strong>{formatCopperReadable(finalTotalCp)}</strong> con el dinero de la{' '}
                <strong>Tesorería del Grupo</strong> ({formatCoinsSummary(partyTreasury || {})}) y entregar el ítem a{' '}
                <strong>{player?.name}</strong>?
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAskPartyPay(false)}
                  className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/30"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={handlePayWithPartyForPlayer}
                  className="text-[11px] font-bold px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] flex items-center gap-1 shadow-sm"
                >
                  <i className="ph-bold ph-coins text-xs"></i>
                  <span>Sí, pagar con la Party</span>
                </button>
              </div>
            </div>
          );
        })()}

        {feedback && (
          <div
            className={`text-xs font-bold px-2.5 py-1.5 rounded-lg ${
              feedback.ok
                ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35'
                : 'bg-[#7a1c1c]/15 text-[#7a1c1c] border border-[#7a1c1c]/35'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-bold px-3 py-1.5 rounded-lg bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/30"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className={`text-xs font-bold px-4 py-1.5 rounded-lg text-[#faf4e8] flex items-center gap-1.5 shadow-sm ${
              !isFree
                ? 'bg-[#1a5c2a] hover:bg-[#134520]'
                : 'bg-[#1a3a6b] hover:bg-[#0f2548]'
            }`}
          >
            <i className={`ph-bold ${!isFree ? 'ph-coins' : 'ph-gift'} text-sm`}></i>
            <span>
              {(() => {
                const isPartyTarget = target === 'party';
                const targetName = isPartyTarget
                  ? 'Tesorería'
                  : (players.find(p => p.id === target)?.name || 'PJ');
                const pricePart = finalTotalCp > 0 ? `${formatCopperReadable(finalTotalCp)} ` : '';
                if (!isFree) {
                  return isPartyTarget
                    ? `Cobrar ${pricePart}y guardar en Tesorería`
                    : `Cobrar ${pricePart}y entregar a ${targetName}`;
                }
                return isPartyTarget
                  ? 'Guardar gratis en Tesorería'
                  : `Entregar gratis a ${targetName}`;
              })()}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import { generateId } from '../utils/index.jsx';

const STORAGE_KEY = 'dndTracker_PartyTreasury';
const MAX_LOG_ENTRIES = 40;

const COIN_CP = { gold: 100, electrum: 50, silver: 10, copper: 1 };
export const COIN_LABELS = { gold: 'po', electrum: 'pe', silver: 'pp', copper: 'pc' };

const DEFAULT_TREASURY = {
  gold: 0,
  silver: 0,
  electrum: 0,
  copper: 0,
  items: [],
  log: [],
};

function loadTreasury() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TREASURY;
    const parsed = JSON.parse(raw);
    return {
      gold: Math.max(0, parseInt(parsed.gold, 10) || 0),
      silver: Math.max(0, parseInt(parsed.silver, 10) || 0),
      electrum: Math.max(0, parseInt(parsed.electrum, 10) || 0),
      copper: Math.max(0, parseInt(parsed.copper, 10) || 0),
      items: Array.isArray(parsed.items) ? parsed.items : [],
      log: Array.isArray(parsed.log) ? parsed.log : [],
    };
  } catch {
    return DEFAULT_TREASURY;
  }
}

export function formatCoinsSummary(entity) {
  const parts = [];
  if ((entity?.gold || 0) > 0)     parts.push(`${entity.gold} po`);
  if ((entity?.electrum || 0) > 0) parts.push(`${entity.electrum} pe`);
  if ((entity?.silver || 0) > 0)   parts.push(`${entity.silver} pp`);
  if ((entity?.copper || 0) > 0)   parts.push(`${entity.copper} pc`);
  return parts.length > 0 ? parts.join(' · ') : '0 po';
}

export function consolidatePurse(purse) {
  const totalCp =
    Math.max(0, parseInt(purse?.gold, 10) || 0) * 100 +
    Math.max(0, parseInt(purse?.electrum, 10) || 0) * 50 +
    Math.max(0, parseInt(purse?.silver, 10) || 0) * 10 +
    Math.max(0, parseInt(purse?.copper, 10) || 0);
  const gold = Math.floor(totalCp / 100);
  const rem = totalCp % 100;
  const silver = Math.floor(rem / 10);
  const copper = rem % 10;
  return { gold, silver, copper, electrum: 0 };
}

export function convertElectrumPurse(purse) {
  const ep = Math.max(0, parseInt(purse?.electrum, 10) || 0);
  const addGold = Math.floor(ep / 2);
  const addSilver = (ep % 2) * 5;
  return {
    gold: Math.max(0, parseInt(purse?.gold, 10) || 0) + addGold,
    silver: Math.max(0, parseInt(purse?.silver, 10) || 0) + addSilver,
    copper: Math.max(0, parseInt(purse?.copper, 10) || 0),
    electrum: 0,
  };
}

export function cpToCoins(totalCp) {
  const safe = Math.max(0, Math.floor(totalCp || 0));
  const gold = Math.floor(safe / 100);
  const rem = safe % 100;
  const silver = Math.floor(rem / 10);
  const copper = rem % 10;
  return { gold, silver, copper };
}

export function formatCpSummary(totalCp) {
  const { gold, silver, copper } = cpToCoins(totalCp);
  return formatCoinsSummary({ gold, silver, copper, electrum: 0 });
}

export function totalInGold(entity) {
  const cp =
    (entity?.gold || 0) * 100 +
    (entity?.electrum || 0) * 50 +
    (entity?.silver || 0) * 10 +
    (entity?.copper || 0);
  return cp / 100;
}

/**
 * Deducts `amount` of `coin` from a coin purse, breaking larger coins one by one
 * only as needed (e.g. 1 po -> 10 pp to pay 5 pp, leaving 5 pp), or consuming smaller
 * coins if no larger coin exists. Never re-consolidates unrelated coins.
 * Returns updated `{ gold, silver, electrum, copper }` or `null` if insufficient funds.
 */
export function deductFromPurse(purse, coin, amount) {
  const qty = Math.max(0, parseInt(amount, 10) || 0);
  if (qty <= 0) return null;

  const cur = {
    gold: Math.max(0, parseInt(purse.gold, 10) || 0),
    electrum: Math.max(0, parseInt(purse.electrum, 10) || 0),
    silver: Math.max(0, parseInt(purse.silver, 10) || 0),
    copper: Math.max(0, parseInt(purse.copper, 10) || 0),
  };

  const totalCp =
    cur.gold * 100 + cur.electrum * 50 + cur.silver * 10 + cur.copper;
  const costCp = qty * (COIN_CP[coin] || 100);
  if (costCp > totalCp) return null;

  // Fast path: enough of the exact coin
  if (cur[coin] >= qty) {
    return { ...cur, [coin]: cur[coin] - qty };
  }

  // Helper: break larger denominations into target coin (minimal coins broken)
  const breakInto = (target) => {
    if (target === 'copper') {
      while (cur.copper < qty) {
        if (cur.silver > 0) {
          cur.silver -= 1;
          cur.copper += 10;
        } else if (cur.electrum > 0) {
          cur.electrum -= 1;
          cur.silver += 5;
        } else if (cur.gold > 0) {
          cur.gold -= 1;
          cur.silver += 10;
        } else {
          break;
        }
      }
    } else if (target === 'silver') {
      while (cur.silver < qty) {
        if (cur.electrum > 0) {
          cur.electrum -= 1;
          cur.silver += 5;
        } else if (cur.gold > 0) {
          cur.gold -= 1;
          cur.silver += 10;
        } else {
          break;
        }
      }
    } else if (target === 'electrum') {
      while (cur.electrum < qty && cur.gold > 0) {
        cur.gold -= 1;
        cur.electrum += 2;
      }
    }
  };

  breakInto(coin);
  if (cur[coin] >= qty) {
    cur[coin] -= qty;
    return cur;
  }

  // Fallback when larger coins weren't enough (e.g. paying gold using silver/copper):
  // consume what we have of target coin first, then pay the remainder in cp from smaller coins
  let remCp = (qty - cur[coin]) * COIN_CP[coin];
  cur[coin] = 0;

  const order = ['electrum', 'silver', 'copper', 'gold'].filter(k => k !== coin);
  for (const k of order) {
    if (remCp <= 0) break;
    const val = COIN_CP[k];
    const take = Math.min(cur[k], Math.floor(remCp / val));
    if (take > 0) {
      cur[k] -= take;
      remCp -= take * val;
    }
  }

  // If a tiny remainder still exists, break 1 smallest available larger coin and return change
  if (remCp > 0) {
    for (const k of ['silver', 'electrum', 'gold']) {
      if (cur[k] > 0 && COIN_CP[k] > remCp) {
        cur[k] -= 1;
        let change = COIN_CP[k] - remCp;
        remCp = 0;
        if (k === 'gold') {
          cur.silver += Math.floor(change / 10);
          change %= 10;
        } else if (k === 'electrum') {
          cur.silver += Math.floor(change / 10);
          change %= 10;
        }
        cur.copper += change;
        break;
      }
    }
  }

  return remCp === 0 ? cur : null;
}

export function usePartyTreasury() {
  const [treasury, setTreasury] = useState(loadTreasury);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(treasury));
    } catch (err) {
      console.error('Error guardando tesorería de party:', err);
    }
  }, [treasury]);

  const appendLogEntry = (prevLog, entry) => [
    { id: generateId(), ts: Date.now(), ...entry },
    ...prevLog,
  ].slice(0, MAX_LOG_ENTRIES);

  const addPartyCoins = useCallback((coin, amount, note = '') => {
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (qty <= 0) return { ok: false, error: 'Ingresa una cantidad mayor a 0' };
    setTreasury(prev => ({
      ...prev,
      [coin]: (prev[coin] || 0) + qty,
      log: appendLogEntry(prev.log, {
        kind: 'in',
        amountStr: `+${qty} ${COIN_LABELS[coin]}`,
        text: note.trim() || 'Ingreso al fondo común',
      }),
    }));
    return { ok: true };
  }, []);

  const spendPartyCoins = useCallback((coin, amount, note = '') => {
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (qty <= 0) return { ok: false, error: 'Ingresa una cantidad mayor a 0' };
    const preview = deductFromPurse(treasury, coin, qty);
    if (!preview) return { ok: false, error: 'Fondos insuficientes en la Bolsa de la Party' };
    setTreasury(prev => {
      const nextPurse = deductFromPurse(prev, coin, qty);
      if (!nextPurse) return prev;
      return {
        ...prev,
        ...nextPurse,
        log: appendLogEntry(prev.log, {
          kind: 'out',
          amountStr: `−${qty} ${COIN_LABELS[coin]}`,
          text: note.trim() || 'Gasto del fondo común',
        }),
      };
    });
    return { ok: true };
  }, [treasury]);

  const setPartyCoinDirect = useCallback((coin, value) => {
    const parsed = Math.max(0, parseInt(value, 10) || 0);
    setTreasury(prev => ({ ...prev, [coin]: parsed }));
  }, []);

  const transferPartyToPlayer = useCallback((player, coin, amount, onUpdateCreature, note = '') => {
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (!player || qty <= 0) return { ok: false, error: 'Cantidad o PJ inválido' };
    const nextPurse = deductFromPurse(treasury, coin, qty);
    if (!nextPurse) return { ok: false, error: 'Fondos insuficientes en la Party' };

    setTreasury(prev => {
      const updated = deductFromPurse(prev, coin, qty);
      if (!updated) return prev;
      return {
        ...prev,
        ...updated,
        log: appendLogEntry(prev.log, {
          kind: 'transfer',
          amountStr: `${qty} ${COIN_LABELS[coin]}`,
          text: `Party → ${player.name}${note.trim() ? ` · ${note.trim()}` : ''}`,
        }),
      };
    });

    onUpdateCreature(player.id, { [coin]: (player[coin] || 0) + qty });
    return { ok: true };
  }, [treasury]);

  const transferPlayerToParty = useCallback((player, coin, amount, onUpdateCreature, note = '') => {
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (!player || qty <= 0) return { ok: false, error: 'Cantidad o PJ inválido' };
    const nextPlayerPurse = deductFromPurse(player, coin, qty);
    if (!nextPlayerPurse) return { ok: false, error: `${player.name} no tiene fondos suficientes` };

    onUpdateCreature(player.id, nextPlayerPurse);
    setTreasury(prev => ({
      ...prev,
      [coin]: (prev[coin] || 0) + qty,
      log: appendLogEntry(prev.log, {
        kind: 'transfer',
        amountStr: `${qty} ${COIN_LABELS[coin]}`,
        text: `${player.name} → Party${note.trim() ? ` · ${note.trim()}` : ''}`,
      }),
    }));
    return { ok: true };
  }, []);

  const transferBetweenPlayers = useCallback((fromPlayer, toPlayer, coin, amount, onUpdateCreature, note = '') => {
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (!fromPlayer || !toPlayer || qty <= 0) return { ok: false, error: 'Cantidad o PJ inválido' };
    if (fromPlayer.id === toPlayer.id) return { ok: false, error: 'El origen y el destino deben ser distintos' };
    const nextFromPurse = deductFromPurse(fromPlayer, coin, qty);
    if (!nextFromPurse) return { ok: false, error: `${fromPlayer.name} no tiene fondos suficientes` };

    onUpdateCreature(fromPlayer.id, nextFromPurse);
    onUpdateCreature(toPlayer.id, { [coin]: (toPlayer[coin] || 0) + qty });
    setTreasury(prev => ({
      ...prev,
      log: appendLogEntry(prev.log, {
        kind: 'transfer',
        amountStr: `${qty} ${COIN_LABELS[coin]}`,
        text: `${fromPlayer.name} → ${toPlayer.name}${note.trim() ? ` · ${note.trim()}` : ''}`,
      }),
    }));
    return { ok: true };
  }, []);

  const consolidatePartyCoins = useCallback(() => {
    setTreasury(prev => ({
      ...prev,
      ...consolidatePurse(prev),
      log: appendLogEntry(prev.log, {
        kind: 'transfer',
        amountStr: 'Cambio',
        text: 'Monedas del Fondo Común consolidadas',
      }),
    }));
  }, []);

  const convertPartyElectrum = useCallback(() => {
    setTreasury(prev => {
      if (!(prev.electrum > 0)) return prev;
      const converted = convertElectrumPurse(prev);
      return {
        ...prev,
        ...converted,
        log: appendLogEntry(prev.log, {
          kind: 'transfer',
          amountStr: `${prev.electrum} pe`,
          text: 'Electrum antiguo del Fondo Común convertido a po/pp',
        }),
      };
    });
  }, []);

  const addPartyItem = useCallback((itemObj, note = '') => {
    const cleanName = String(itemObj?.name || '').trim();
    const qty = Math.max(1, parseInt(itemObj?.quantity, 10) || 1);
    if (!cleanName) return;
    const preserved = {
      value: Number(itemObj?.value) || 0,
      weight: Number(itemObj?.weight) || 0,
      category: itemObj?.category || '',
      itemCategory: itemObj?.itemCategory || itemObj?.category || '',
      rarity: itemObj?.rarity || '',
      icon: itemObj?.icon || '',
      ...(itemObj?.isWeapon ? {
        isWeapon: true,
        weaponDmg: itemObj.weaponDmg || '',
        weaponExtraDmg: itemObj.weaponExtraDmg || '',
        weaponCategory: itemObj.weaponCategory || 'melee',
        weaponProficiency: itemObj.weaponProficiency || 'martial',
        weaponHitStat: itemObj.weaponHitStat || '',
        weaponMastery: itemObj.weaponMastery || null,
        weaponRange: itemObj.weaponRange || '',
        weaponMagicBonus: Number(itemObj.weaponMagicBonus) || 0,
      } : {}),
    };
    setTreasury(prev => {
      const existing = prev.items.find(it => it.name.toLowerCase() === cleanName.toLowerCase() && (it.rarity || '') === preserved.rarity);
      const nextItems = existing
        ? prev.items.map(it => it.id === existing.id ? { ...it, quantity: it.quantity + qty } : it)
        : [{ id: generateId(), name: cleanName, quantity: qty, description: itemObj.description || '', ...preserved }, ...prev.items];
      return {
        ...prev,
        items: nextItems,
        log: appendLogEntry(prev.log, {
          kind: 'item',
          amountStr: `×${qty}`,
          text: `Mochila Party: ${cleanName}${note.trim() ? ` · ${note.trim()}` : ''}`,
        }),
      };
    });
  }, []);

  const updatePartyItemQty = useCallback((itemId, delta) => {
    setTreasury(prev => ({
      ...prev,
      items: prev.items
        .map(it => it.id === itemId ? { ...it, quantity: it.quantity + delta } : it)
        .filter(it => it.quantity > 0),
    }));
  }, []);

  const removePartyItem = useCallback((itemId) => {
    setTreasury(prev => ({
      ...prev,
      items: prev.items.filter(it => it.id !== itemId),
    }));
  }, []);

  const splitCoinsAmongPlayers = useCallback((playersList, coin, amount, source, onUpdateCreature, note = '', { exactChange = false } = {}) => {
    const validPlayers = Array.isArray(playersList) ? playersList : [];
    if (validPlayers.length === 0) return { ok: false, error: 'Selecciona al menos un PJ para repartir' };
    const qty = Math.max(0, parseInt(amount, 10) || 0);
    if (qty <= 0) return { ok: false, error: 'Ingresa una cantidad mayor a 0' };

    const lbl = COIN_LABELS[coin] || 'po';
    const noteSuffix = note.trim() ? ` · ${note.trim()}` : '';

    if (exactChange) {
      const totalCp = qty * (COIN_CP[coin] || 100);
      const perPlayerCp = Math.floor(totalCp / validPlayers.length);
      const remCp = totalCp % validPlayers.length;
      if (perPlayerCp <= 0) {
        return { ok: false, error: 'La cantidad es demasiado pequeña para repartir entre los elegidos' };
      }
      const perCoins = cpToCoins(perPlayerCp);
      const perStr = formatCpSummary(perPlayerCp);

      if (source === 'party') {
        const preview = deductFromPurse(treasury, coin, qty);
        if (!preview) return { ok: false, error: 'Fondos insuficientes en el Fondo Común' };
        setTreasury(prev => {
          const updated = deductFromPurse(prev, coin, qty);
          if (!updated) return prev;
          return {
            ...prev,
            ...updated,
            ...(remCp > 0 ? { copper: (updated.copper || 0) + remCp } : {}),
            log: appendLogEntry(prev.log, {
              kind: 'transfer',
              amountStr: `${qty} ${lbl}`,
              text: `Reparto exacto desde Party (${validPlayers.length} PJs): ${perStr} c/u${noteSuffix}`,
            }),
          };
        });
      } else {
        setTreasury(prev => ({
          ...prev,
          ...(remCp > 0 ? { copper: (prev.copper || 0) + remCp } : {}),
          log: appendLogEntry(prev.log, {
            kind: 'in',
            amountStr: `+${qty} ${lbl}`,
            text: `Botín repartido (${validPlayers.length} PJs): ${perStr} c/u${remCp > 0 ? ` (+${remCp} pc a Party)` : ''}${noteSuffix}`,
          }),
        }));
      }

      if (onUpdateCreature) {
        validPlayers.forEach(p => {
          onUpdateCreature(p.id, {
            gold: (p.gold || 0) + perCoins.gold,
            silver: (p.silver || 0) + perCoins.silver,
            copper: (p.copper || 0) + perCoins.copper,
          });
        });
      }
      return { ok: true, exactStr: perStr, remainderCp: remCp };
    }

    const perPlayer = Math.floor(qty / validPlayers.length);
    const remainder = qty % validPlayers.length;
    const distributedTotal = perPlayer * validPlayers.length;

    if (source === 'party') {
      if (perPlayer <= 0) {
        return { ok: false, error: `Se necesitan al menos ${validPlayers.length} ${lbl} para repartir desde la Party` };
      }
      const preview = deductFromPurse(treasury, coin, distributedTotal);
      if (!preview) return { ok: false, error: 'Fondos insuficientes en la Bolsa de la Party' };

      setTreasury(prev => {
        const updated = deductFromPurse(prev, coin, distributedTotal);
        if (!updated) return prev;
        return {
          ...prev,
          ...updated,
          log: appendLogEntry(prev.log, {
            kind: 'transfer',
            amountStr: `${distributedTotal} ${lbl}`,
            text: `Reparto desde Party (${validPlayers.length} PJs): ${perPlayer} ${lbl} c/u${noteSuffix}`,
          }),
        };
      });
    } else {
      setTreasury(prev => ({
        ...prev,
        ...(remainder > 0 ? { [coin]: (prev[coin] || 0) + remainder } : {}),
        log: appendLogEntry(prev.log, {
          kind: 'in',
          amountStr: `+${qty} ${lbl}`,
          text: `Botín repartido (${validPlayers.length} PJs): ${perPlayer} ${lbl} c/u${remainder > 0 ? ` (+${remainder} ${lbl} a Party)` : ''}${noteSuffix}`,
        }),
      }));
    }

    if (perPlayer > 0 && onUpdateCreature) {
      validPlayers.forEach(p => {
        onUpdateCreature(p.id, { [coin]: (p[coin] || 0) + perPlayer });
      });
    }

    return { ok: true, perPlayer, remainder };
  }, [treasury]);

  const movePartyItemToPlayer = useCallback((itemId, player, onGiveItemToPlayer, qtyToMove = 1) => {
    const item = treasury.items.find(it => it.id === itemId);
    if (!item || !player) return;
    const qty = Math.max(1, Math.min(item.quantity, parseInt(qtyToMove, 10) || 1));
    onGiveItemToPlayer(player.id, {
      id: generateId(),
      name: item.name,
      description: item.description || '',
      quantity: qty,
      value: Number(item.value) || 0,
      weight: Number(item.weight) || 0,
      category: item.category || '',
      itemCategory: item.itemCategory || item.category || '',
      rarity: item.rarity || '',
      icon: item.icon || '',
      ...(item.isWeapon ? {
        isWeapon: true,
        weaponDmg: item.weaponDmg || '',
        weaponExtraDmg: item.weaponExtraDmg || '',
        weaponCategory: item.weaponCategory || 'melee',
        weaponProficiency: item.weaponProficiency || 'martial',
        weaponHitStat: item.weaponHitStat || '',
        weaponMastery: item.weaponMastery || null,
        weaponRange: item.weaponRange || '',
        weaponMagicBonus: Number(item.weaponMagicBonus) || 0,
      } : {}),
    });
    setTreasury(prev => ({
      ...prev,
      items: prev.items
        .map(it => it.id === itemId ? { ...it, quantity: it.quantity - qty } : it)
        .filter(it => it.quantity > 0),
      log: appendLogEntry(prev.log, {
        kind: 'item',
        amountStr: `×${qty}`,
        text: `${item.name} → ${player.name}`,
      }),
    }));
  }, [treasury.items]);

  const logExternalGift = useCallback((amountStr, text, kind = 'item') => {
    setTreasury(prev => ({
      ...prev,
      log: appendLogEntry(prev.log, { kind, amountStr, text }),
    }));
  }, []);

  const clearLog = useCallback(() => {
    setTreasury(prev => ({ ...prev, log: [] }));
  }, []);

  return {
    treasury,
    addPartyCoins,
    spendPartyCoins,
    setPartyCoinDirect,
    transferPartyToPlayer,
    transferPlayerToParty,
    transferBetweenPlayers,
    consolidatePartyCoins,
    convertPartyElectrum,
    splitCoinsAmongPlayers,
    addPartyItem,
    updatePartyItemQty,
    removePartyItem,
    movePartyItemToPlayer,
    logExternalGift,
    clearLog,
  };
}

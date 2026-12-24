import { useState, useEffect, useCallback } from 'react';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';

const AUTO_DICE_KEY = 'dndTracker_AutoDice';
const AUTO_DICE_EVENT = 'dnd-auto-dice-change';

function applyAutoDiceAttr(enabled) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.autoDice = enabled ? 'on' : 'off';
  }
}

export function getAutoDiceEnabled() {
  try {
    const raw = localStorage.getItem(AUTO_DICE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setAutoDiceEnabled(enabled) {
  const next = Boolean(enabled);
  try {
    localStorage.setItem(AUTO_DICE_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  applyAutoDiceAttr(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTO_DICE_EVENT, { detail: { enabled: next } }));
  }
  return next;
}

export function toggleAutoDice() {
  return setAutoDiceEnabled(!getAutoDiceEnabled());
}

// Initialize attribute on module load
applyAutoDiceAttr(getAutoDiceEnabled());

export function useAutoDice() {
  const [enabled, setEnabled] = useState(getAutoDiceEnabled);

  useEffect(() => {
    applyAutoDiceAttr(enabled);
  }, [enabled]);

  useEffect(() => {
    const onCustom = (e) => {
      if (typeof e.detail?.enabled === 'boolean') setEnabled(e.detail.enabled);
      else setEnabled(getAutoDiceEnabled());
    };
    const onStorage = (e) => {
      if (e.key === AUTO_DICE_KEY) setEnabled(getAutoDiceEnabled());
    };
    window.addEventListener(AUTO_DICE_EVENT, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(AUTO_DICE_EVENT, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback(() => {
    toggleAutoDice();
  }, []);

  return [enabled, setAutoDiceEnabled, toggle];
}

/**
 * Parse a multi-component damage formula string into an array of components.
 * Components are separated by " + " (spaces required so "1d10+5" stays intact).
 *
 * Examples:
 *   "1d8 cortante"               → [{ dice:"1d8", mod:null, flat:null, type:"Cortante" }]
 *   "1d10+5 fuego + 1d6 frío"    → [{ dice:"1d10", mod:"+5", type:"Fuego" }, { dice:"1d6", type:"Frío" }]
 *   "5 relámpago"                → [{ dice:null, mod:null, flat:"5", type:"Relámpago" }]
 *
 * @param {string} dmgStr  - Raw damage string from weapon.dmg
 * @returns {{ dice:string|null, mod:string|null, flat:string|null, type:string|null }[]}
 */
export function parseDamageFormula(dmgStr) {
  if (!dmgStr || !dmgStr.trim()) return [];

  const parts = dmgStr.split(/\s+\+\s+/);

  return parts
    .map(part => {
      part = part.trim();

      const diceMatch = part.match(/(\d*d\d+)/i);
      const dice = diceMatch ? diceMatch[1] : null;

      const modMatch = part.match(/\d*d\d+([+-]\d+)/i);
      const mod = modMatch ? modMatch[1] : null;

      const flatMatch = !dice ? part.match(/^([+-]?\d+)/) : null;
      const flat = flatMatch ? flatMatch[1] : null;

      const typeKey = Object.keys(DAMAGE_TYPE_STYLES).find(t =>
        part.toLowerCase().includes(t.toLowerCase())
      ) || null;

      return { dice, mod, flat, type: typeKey };
    })
    .filter(c => c.dice || c.flat);
}

/**
 * Dispatch a global roll-dice event. Any component can call this to trigger
 * a 3D dice roll without needing to prop-drill down to DiceTray.
 *
 * @param {string} notation  - e.g. "1d20", "2d6+3", "1d20+5"
 * @param {string} label     - Human-readable label shown above the roll result
 * @param {function} onResult - Optional callback(total, rolls) called when dice settle
 */
export function rollDice(notation, label = '', onResult = null, components = null, options = {}) {
  if (!options?.force && !getAutoDiceEnabled()) return false;
  window.dispatchEvent(new CustomEvent('roll-dice', {
    detail: { notation, label, onResult, components, skipLog: Boolean(options?.skipLog) }
  }));
  return true;
}

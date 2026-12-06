import { DAMAGE_TYPE_STYLES } from '../constants/index.js';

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
export function rollDice(notation, label = '', onResult = null, components = null) {
  window.dispatchEvent(new CustomEvent('roll-dice', {
    detail: { notation, label, onResult, components }
  }));
}

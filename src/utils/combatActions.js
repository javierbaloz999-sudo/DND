import weaponsData from '../data/weapons.json';

const KNOWN_WEAPON_NAMES = new Set(
  weaponsData.map(w => String(w.name || '').trim().toLowerCase())
);

/**
 * Classifies an entry inside `creature.weapons[]` into 'weapon' or 'attack'
 * while staying 100% backwards-compatible with existing saved creatures.
 */
export function getEntryKind(entry, creatureType = 'enemy') {
  if (!entry) return 'attack';
  if (entry.isSpell === true) return 'attack';
  if (entry.kind === 'weapon' || entry.kind === 'attack') return entry.kind;
  if (entry.saveDc || entry.recharge) return 'attack';
  const nameLower = String(entry.name || '').trim().toLowerCase();
  if (nameLower && KNOWN_WEAPON_NAMES.has(nameLower)) return 'weapon';
  // For PCs, custom/magic weapons (e.g. "Espada larga +1") default to 'weapon'
  if (creatureType === 'player') return 'weapon';
  return 'attack';
}

export function isKnownWeaponName(name) {
  return KNOWN_WEAPON_NAMES.has(String(name || '').trim().toLowerCase());
}

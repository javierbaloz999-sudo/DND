// Vite glob imports — eagerly load all icon URLs at build time

const classModules = import.meta.glob('./class/*.svg', { eager: true, query: '?url', import: 'default' });
const raceModules  = import.meta.glob('./Race/*.svg',  { eager: true, query: '?url', import: 'default' });
const diceModules  = import.meta.glob('./dice/*.svg',  { eager: true, query: '?url', import: 'default' });
const combatModules = import.meta.glob('./combat/*.svg', { eager: true, query: '?url', import: 'default' });
const monsterModules = import.meta.glob('./monster/*.svg', { eager: true, query: '?url', import: 'default' });

const toName = (path) => path.split('/').pop().replace('.svg', '').toLowerCase();

export const classIcons   = Object.fromEntries(Object.entries(classModules).map(([p, u])   => [toName(p), u]));
export const diceIcons    = Object.fromEntries(Object.entries(diceModules).map(([p, u])    => [toName(p), u]));
export const combatIcons  = Object.fromEntries(Object.entries(combatModules).map(([p, u])  => [toName(p), u]));
export const monsterIcons = Object.fromEntries(Object.entries(monsterModules).map(([p, u]) => [toName(p), u]));

// Race icons have spaces in filenames — key by lowercased race name
// e.g. "Race Icon - Air Genasi.svg" → "air genasi"
export const raceIcons = Object.fromEntries(
  Object.entries(raceModules).map(([p, u]) => {
    const filename = p.split('/').pop().replace('.svg', '');
    // "Race Icon - Air Genasi" → "air genasi"
    const key = filename.replace(/^Race Icon - /i, '').toLowerCase();
    return [key, u];
  })
);

// Spanish class → icon key mapping
export const CLASS_ICON_KEY = {
  'Artificiero': 'artificer',
  'Bárbaro':     'barbarian',
  'Bardo':       'bard',
  'Clérigo':     'cleric',
  'Druida':      'druid',
  'Explorador':  'ranger',
  'Guerrero':    'fighter',
  'Hechicero':   'sorcerer',
  'Mago':        'wizard',
  'Monje':       'monk',
  'Paladín':     'paladin',
  'Pícaro':      'rogue',
  'Brujo':       'warlock',
};

/** Returns the URL for a class icon given the Spanish class name, or null */
export function getClassIconUrl(spanishClassName) {
  const key = CLASS_ICON_KEY[spanishClassName];
  return key ? classIcons[key] ?? null : null;
}

// Spanish race ID → race icon key (only races that have icons)
const RACE_ICON_KEY = {
  'tiflin':   'tiefling',
  'elfo':     'high elf',
  'semielfo': 'drow',       // Drow is a subrace of Elf, closest available
};

/** Returns the URL for a race icon given the Spanish race id, or null */
export function getRaceIconUrl(raceId) {
  const key = RACE_ICON_KEY[raceId];
  return key ? raceIcons[key] ?? null : null;
}

/** Returns the URL for a dice icon given a damage string like "2d8+3 cortante" */
export function getDiceIconUrl(dmgString) {
  if (!dmgString) return null;
  const match = String(dmgString).match(/d(\d+)/i);
  if (!match) return null;
  const key = `d${match[1]}`;
  return diceIcons[key] ?? null;
}

/** Returns the dice icon key from a damage string */
export function getDiceKey(dmgString) {
  if (!dmgString) return null;
  const match = String(dmgString).match(/d(\d+)/i);
  return match ? `d${match[1]}` : null;
}

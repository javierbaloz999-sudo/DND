import { getClassIconUrl, monsterIcons } from '../icons/index.js';

export const generateId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
};

const MONSTER_TYPE_LABELS = {
  aberration:  'Aberración',
  beast:       'Bestia',
  celestial:   'Celestial',
  construct:   'Constructo',
  dragon:      'Dragón',
  elemental:   'Elemental',
  fae:         'Hada',
  fiend:       'Demonio',
  giant:       'Gigante',
  humanoid:    'Humanoide',
  monstrosity: 'Monstruo',
  ooze:        'Cieno',
  plant:       'Planta',
  undead:      'No-muerto',
};

const MONSTER_TYPE_FILTERS = {
  enemy:   'brightness(0.15) sepia(1) hue-rotate(330deg) saturate(3)',
  boss:    'brightness(0.15) sepia(1) hue-rotate(270deg) saturate(3)',
  neutral: 'brightness(0.3) sepia(1) hue-rotate(15deg) saturate(2)',
};

export const getTypeIcon = (type, characterClass, monsterType) => {
  if (type === 'player' && characterClass) {
    const iconUrl = getClassIconUrl(characterClass);
    if (iconUrl) {
      return (
        <img
          src={iconUrl}
          alt={characterClass}
          title={characterClass}
          className="w-6 h-6 flex-shrink-0"
          style={{ filter: 'brightness(0.25) sepia(1) hue-rotate(-10deg) saturate(3)' }}
        />
      );
    }
  }

  if (monsterType && monsterIcons[monsterType]) {
    return (
      <img
        src={monsterIcons[monsterType]}
        alt={monsterType}
        title={MONSTER_TYPE_LABELS[monsterType] || monsterType}
        className="w-6 h-6 flex-shrink-0"
        style={{ filter: MONSTER_TYPE_FILTERS[type] || MONSTER_TYPE_FILTERS.enemy }}
      />
    );
  }

  const icons = { player: 'ph-shield-star', enemy: 'ph-swords', neutral: 'ph-ghost', boss: 'ph-crown' };
  const fill  = type === 'boss' ? 'ph-fill ' : 'ph-bold ';
  const styles = {
    player:  { color: '#3d2512', filter: 'none' },
    enemy:   { color: '#c0392b', filter: 'drop-shadow(0 0 3px rgba(192,57,43,0.45))'  },
    neutral: { color: '#b8860b', filter: 'none'                                         },
    boss:    { color: '#7b2d8b', filter: 'drop-shadow(0 0 5px rgba(123,45,139,0.55))' },
  };

  return (
    <i
      className={`${fill}${icons[type] || 'ph-circle'} text-xl`}
      style={styles[type] || { color: '#888' }}
    />
  );
};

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

const MONSTER_TYPE_CLASSES = {
  player:  'svg-type-player',
  enemy:   'svg-type-enemy',
  boss:    'svg-type-boss',
  neutral: 'svg-type-neutral',
};

export const getTypeIcon = (type, characterClass, monsterType) => {
  if (characterClass) {
    const iconUrl = getClassIconUrl(characterClass);
    if (iconUrl) {
      return (
        <img
          src={iconUrl}
          alt={characterClass}
          title={characterClass}
          className={`w-6 h-6 flex-shrink-0 ${MONSTER_TYPE_CLASSES[type] || 'svg-type-neutral'}`}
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
        className={`w-6 h-6 flex-shrink-0 ${MONSTER_TYPE_CLASSES[type] || 'svg-type-enemy'}`}
      />
    );
  }

  const icons = { player: 'ph-shield-star', enemy: 'ph-swords', neutral: 'ph-ghost', boss: 'ph-crown' };
  const fill  = type === 'boss' ? 'ph-fill ' : 'ph-bold ';
  const styles = {
    player:  { className: 'text-[#3d2512]', style: undefined },
    enemy:   { className: '', style: { color: '#e05252', filter: 'drop-shadow(0 0 3px rgba(192,57,43,0.45))' } },
    neutral: { className: 'text-[#8b6914]', style: undefined },
    boss:    { className: 'text-[#4a1c6b]', style: { filter: 'drop-shadow(0 0 5px rgba(123,45,139,0.55))' } },
  };
  const st = styles[type] || { className: 'text-[#8a6d50]', style: undefined };

  return (
    <i
      className={`${fill}${icons[type] || 'ph-circle'} text-xl ${st.className}`}
      style={st.style}
    />
  );
};

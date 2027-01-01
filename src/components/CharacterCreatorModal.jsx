import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import {
  CHARACTER_CLASSES,
  SUBCLASSES,
  SUBCLASS_SOURCES,
  SUBCLASS_UNLOCK_LEVEL,
  PROF_BONUS,
  CLASS_SAVE_PROFS,
  CLASS_SPELL_ABILITY,
  CLASS_PROF_DEFAULTS,
  ARMOR_PROFS,
  WEAPON_PROFS,
  DAMAGE_TYPES,
  RACES,
  BACKGROUNDS,
  SKILLS,
  BACKGROUND_SKILL_PROFS,
  RACE_SKILL_PROFS,
  CLASS_SKILL_POOL,
} from '../constants/index.js';
import {
  FEATS,
  FEAT_CATEGORIES,
  STAT_LABELS_ES,
  getAsiLevelsForClass,
  getFightingStyleUnlockLevel,
  hasFightingStyleFeature,
} from '../data/feats.js';
import { FIGHTING_STYLES } from '../utils/weaponMath.js';
import {
  loadHomebrewRaces,
  saveHomebrewRaces,
  loadHomebrewClasses,
  saveHomebrewClasses,
} from '../utils/homebrewStore.js';
import { getAllSpellsMap } from '../utils/customSpells.js';
import FeatPickerModal from './FeatPickerModal.jsx';

const CharacterSheetExportModal = lazy(() => import('./CharacterSheetExportModal.jsx'));

const STAT_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const STAT_FULL_ES = {
  str: 'Fuerza',
  dex: 'Destreza',
  con: 'Constitución',
  int: 'Inteligencia',
  wis: 'Sabiduría',
  cha: 'Carisma',
};

const CLASS_HIT_DIE = {
  'Artificiero': 8,
  'Bárbaro': 12,
  'Bardo': 8,
  'Brujo': 8,
  'Clérigo': 8,
  'Druida': 8,
  'Explorador': 10,
  'Guerrero': 10,
  'Hechicero': 6,
  'Mago': 6,
  'Monje': 8,
  'Paladín': 10,
  'Pícaro': 8,
};

const CLASS_SKILL_COUNT = {
  'Artificiero': 2,
  'Bárbaro': 2,
  'Bardo': 3,
  'Brujo': 2,
  'Clérigo': 2,
  'Druida': 2,
  'Explorador': 3,
  'Guerrero': 2,
  'Hechicero': 2,
  'Mago': 2,
  'Monje': 2,
  'Paladín': 2,
  'Pícaro': 4,
};

// Priority order of stats per class (used for auto-assign in Standard Array / Rolled / Point Buy preset)
const CLASS_STAT_PRIORITY = {
  'Artificiero': ['int', 'con', 'dex', 'wis', 'cha', 'str'],
  'Bárbaro':     ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  'Bardo':       ['cha', 'dex', 'con', 'wis', 'int', 'str'],
  'Brujo':       ['cha', 'con', 'dex', 'wis', 'int', 'str'],
  'Clérigo':     ['wis', 'con', 'str', 'dex', 'cha', 'int'],
  'Druida':      ['wis', 'con', 'dex', 'int', 'cha', 'str'],
  'Explorador':  ['dex', 'wis', 'con', 'str', 'int', 'cha'],
  'Guerrero':    ['str', 'con', 'dex', 'wis', 'cha', 'int'],
  'Hechicero':   ['cha', 'con', 'dex', 'wis', 'int', 'str'],
  'Mago':        ['int', 'con', 'dex', 'wis', 'cha', 'str'],
  'Monje':       ['dex', 'wis', 'con', 'str', 'int', 'cha'],
  'Paladín':     ['str', 'cha', 'con', 'wis', 'dex', 'int'],
  'Pícaro':      ['dex', 'con', 'int', 'wis', 'cha', 'str'],
};

// Suggested Origin Feat per background (D&D 2024)
const BACKGROUND_ORIGIN_FEAT = {
  'acolito':      'iniciado-magia',
  'artesano':     'artesano',
  'charlatán':    'habil',
  'criminal':     'alerta',
  'entretenedor': 'musico',
  'ermitano':     'sanador',
  'escriba':      'habil',
  'granjero':     'duro',
  'guardia':      'alerta',
  'guia':         'iniciado-magia',
  'marinero':     'peleador-taberna',
  'mercader':     'afortunado',
  'noble':        'habil',
  'sabio':        'iniciado-magia',
  'soldado':      'atacante-salvaje',
  'vagabundo':    'afortunado',
  'heroe':        'duro',
  'forastero':    'duro',
};

// Starting equipment & gold packs per class
const CLASS_STARTER_PACK = {
  'Artificiero': {
    gold: 50,
    baseAcFormula: (m) => 12 + Math.min(2, m.dex) + 2, // Cuero tachonado / cota de escamas + escudo
    weapons: [{ name: 'Ballesta ligera', hit: '+0', dmg: '1d8 Perforante', ability: 'dex', proficient: true }, { name: 'Daga', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Armadura de cuero tachonado', 'Herramientas de ladrón', 'Herramientas de manitas', 'Paquete de explorador de mazmorras'],
  },
  'Bárbaro': {
    gold: 75,
    baseAcFormula: (m) => 10 + m.dex + m.con, // Defensa sin armadura
    weapons: [{ name: 'Gran hacha', hit: '+0', dmg: '1d12 Cortante', ability: 'str', proficient: true }, { name: 'Hacha de mano (×2)', hit: '+0', dmg: '1d6 Cortante', ability: 'str', proficient: true }],
    items: ['4 Jabalinas', 'Paquete de explorador'],
  },
  'Bardo': {
    gold: 90,
    baseAcFormula: (m) => 11 + m.dex, // Armadura de cuero
    weapons: [{ name: 'Estoque', hit: '+0', dmg: '1d8 Perforante', ability: 'dex', proficient: true }, { name: 'Daga', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Armadura de cuero', 'Instrumento musical', 'Paquete de artista'],
  },
  'Brujo': {
    gold: 100,
    baseAcFormula: (m) => 11 + m.dex,
    weapons: [{ name: 'Hoz', hit: '+0', dmg: '1d4 Cortante', ability: 'str', proficient: true }, { name: 'Daga (×2)', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Armadura de cuero', 'Foco arcano', 'Libro de sombras', 'Paquete de erudito'],
  },
  'Clérigo': {
    gold: 110,
    baseAcFormula: (m) => 14 + Math.min(2, m.dex) + 2, // Cota de escamas + escudo
    weapons: [{ name: 'Maza', hit: '+0', dmg: '1d6 Contundente', ability: 'str', proficient: true }],
    items: ['Camisa de malla / Cota de escamas', 'Escudo', 'Símbolo sagrado', 'Paquete de sacerdote'],
  },
  'Druida': {
    gold: 50,
    baseAcFormula: (m) => 11 + m.dex + 2, // Cuero + escudo de madera
    weapons: [{ name: 'Bastón', hit: '+0', dmg: '1d6 Contundente', ability: 'str', proficient: true }, { name: 'Hoz', hit: '+0', dmg: '1d4 Cortante', ability: 'str', proficient: true }],
    items: ['Armadura de cuero', 'Escudo de madera', 'Foco druídico', 'Paquete de explorador'],
  },
  'Explorador': {
    gold: 150,
    baseAcFormula: (m) => 12 + m.dex, // Cuero tachonado
    weapons: [{ name: 'Arco largo', hit: '+0', dmg: '1d8 Perforante', ability: 'dex', proficient: true }, { name: 'Espada corta (×2)', hit: '+0', dmg: '1d6 Perforante', ability: 'dex', proficient: true }],
    items: ['Armadura de cuero tachonado', 'Carcaj con 20 flechas', 'Paquete de explorador'],
  },
  'Guerrero': {
    gold: 155,
    baseAcFormula: () => 16 + 2, // Cota de malla + escudo
    weapons: [{ name: 'Espada larga', hit: '+0', dmg: '1d8 Cortante', ability: 'str', proficient: true }, { name: 'Arco largo', hit: '+0', dmg: '1d8 Perforante', ability: 'dex', proficient: true }],
    items: ['Cota de malla', 'Escudo', 'Paquete de explorador de mazmorras'],
  },
  'Hechicero': {
    gold: 50,
    baseAcFormula: (m) => 10 + m.dex,
    weapons: [{ name: 'Daga (×2)', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }, { name: 'Ballesta ligera', hit: '+0', dmg: '1d8 Perforante', ability: 'dex', proficient: true }],
    items: ['Foco arcano', 'Paquete de explorador de mazmorras'],
  },
  'Mago': {
    gold: 55,
    baseAcFormula: (m) => 10 + m.dex,
    weapons: [{ name: 'Bastón', hit: '+0', dmg: '1d6 Contundente', ability: 'str', proficient: true }, { name: 'Daga', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Libro de conjuros', 'Foco arcano', 'Túnica', 'Paquete de erudito'],
  },
  'Monje': {
    gold: 50,
    baseAcFormula: (m) => 10 + m.dex + m.wis, // Defensa sin armadura
    weapons: [{ name: 'Lanza', hit: '+0', dmg: '1d6 Perforante', ability: 'dex', proficient: true }, { name: 'Daga (×5)', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Paquete de explorador'],
  },
  'Paladín': {
    gold: 150,
    baseAcFormula: () => 16 + 2, // Cota de malla + escudo
    weapons: [{ name: 'Espada larga', hit: '+0', dmg: '1d8 Cortante', ability: 'str', proficient: true }, { name: 'Jabalina (×6)', hit: '+0', dmg: '1d6 Perforante', ability: 'str', proficient: true }],
    items: ['Cota de malla', 'Escudo', 'Símbolo sagrado', 'Paquete de sacerdote'],
  },
  'Pícaro': {
    gold: 100,
    baseAcFormula: (m) => 11 + m.dex,
    weapons: [{ name: 'Espada corta', hit: '+0', dmg: '1d6 Perforante', ability: 'dex', proficient: true }, { name: 'Arco corto', hit: '+0', dmg: '1d6 Perforante', ability: 'dex', proficient: true }, { name: 'Daga (×2)', hit: '+0', dmg: '1d4 Perforante', ability: 'dex', proficient: true }],
    items: ['Armadura de cuero', 'Herramientas de ladrón', 'Carcaj con 20 flechas', 'Paquete de ladrón'],
  },
};

const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
const POINT_BUY_COSTS = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
const POINT_BUY_BUDGET = 27;

const STEPS = [
  { id: 1, label: 'Identidad', icon: 'ph-user-circle' },
  { id: 2, label: 'Clase',     icon: 'ph-sword' },
  { id: 3, label: 'Trasfondo', icon: 'ph-scroll' },
  { id: 4, label: 'Atributos', icon: 'ph-dice-five' },
  { id: 5, label: 'Resumen',   icon: 'ph-check-circle' },
];

function abilityMod(score) {
  return Math.floor((Number(score || 10) - 10) / 2);
}

function fmtMod(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

function roll4d6DropLowest() {
  const rolls = [];
  for (let i = 0; i < 4; i++) {
    let v;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      v = (buf[0] % 6) + 1;
    } else {
      v = Math.floor(Math.random() * 6) + 1;
    }
    rolls.push(v);
  }
  let minIdx = 0;
  for (let i = 1; i < 4; i++) {
    if (rolls[i] < rolls[minIdx]) minIdx = i;
  }
  const total = rolls.reduce((acc, r, i) => (i === minIdx ? acc : acc + r), 0);
  return { rolls, droppedIdx: minIdx, total };
}

function makeFeatEntry(feat, levelTaken = 1, asiApplied = null) {
  return {
    id: `${feat.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    featId: feat.id,
    name: feat.name,
    category: feat.category,
    summary: feat.summary,
    description: feat.description,
    asiApplied: asiApplied || null,
    levelTaken,
  };
}

export default function CharacterCreatorModal({
  onCreateCreature,
  onClose,
  onSwitchToQuickForm,
}) {
  const [step, setStep] = useState(1);

  // Step 1: Identity & Species (+ Homebrew)
  const [name, setName] = useState('');
  const [level, setLevel] = useState(1);
  const [raceId, setRaceId] = useState('humano');
  const [backgroundLore, setBackgroundLore] = useState('');
  const [homebrewRaces, setHomebrewRaces] = useState(() => loadHomebrewRaces());
  const [showNewRaceForm, setShowNewRaceForm] = useState(false);
  const [editingRaceId, setEditingRaceId] = useState(null);
  const [hbRaceDraft, setHbRaceDraft] = useState({
    name: '',
    speed: 30,
    size: 'Mediano',
    darkvision: 0,
    extraSenses: '',
    hpPerLevel: 0,
    extraOriginFeat: false,
    resistances: [],
    traits: [], // [{ level, name, desc }]
    description: '',
  });
  const [hbTraitInput, setHbTraitInput] = useState({ level: 1, name: '', desc: '' });

  // Step 2: Class, Subclass, Fighting Style & Skills (+ Homebrew)
  const [characterClass, setCharacterClass] = useState('Guerrero');
  const [subclass, setSubclass] = useState('');
  const [fightingStyleId, setFightingStyleId] = useState('defense');
  const [classSkills, setClassSkills] = useState([]); // array of skill keys chosen from class pool
  const [unlockAllSkills, setUnlockAllSkills] = useState(false);
  const [homebrewClasses, setHomebrewClasses] = useState(() => loadHomebrewClasses());
  const [showNewClassForm, setShowNewClassForm] = useState(false);
  const [editingClassId, setEditingClassId] = useState(null);
  const [hbClassDraft, setHbClassDraft] = useState({
    name: '',
    hitDie: 8,
    save1: 'dex',
    save2: 'wis',
    casterType: 'none', // 'none' | 'wizard' | 'prepared_full' | 'known_full' | 'half' | 'pact'
    spellAbility: '',
    spellListClass: 'Mago',
    skillCount: 2,
    armorProf: ['Armadura ligera'],
    weaponProf: ['Armas simples'],
    hasFightingStyle: false,
    features: [], // [{ level, name, desc }]
    subclasses: [], // [{ name, features: [{ level, name, desc }], spells: [{ level, name }] }]
  });
  const [hbClassFeatInput, setHbClassFeatInput] = useState({ level: 1, name: '', desc: '' });
  const [hbSubclassNameInput, setHbSubclassNameInput] = useState('');
  const [hbSubFeatInput, setHbSubFeatInput] = useState({ subIdx: 0, level: 3, name: '', desc: '' });
  const [hbSubSpellInput, setHbSubSpellInput] = useState({ subIdx: 0, level: 3, name: '' });
  const allSpellNames = useMemo(() => Object.keys(getAllSpellsMap()).sort((a, b) => a.localeCompare(b, 'es')), []);

  // Step 3: Background, Origin Stat Bonuses (D&D 2024) & Feats
  const [backgroundId, setBackgroundId] = useState('soldado');
  const [bonusScheme, setBonusScheme] = useState('2-1'); // '2-1' | '1-1-1'
  const [freeOriginStats, setFreeOriginStats] = useState(false); // false = strict D&D 2024 3 background abilities
  const [originBonusPlus2, setOriginBonusPlus2] = useState('str');
  const [originBonusPlus1, setOriginBonusPlus1] = useState('con');
  const [originBonusTriple, setOriginBonusTriple] = useState(['str', 'dex', 'con']);
  const [originFeatId, setOriginFeatId] = useState(BACKGROUND_ORIGIN_FEAT['soldado'] || 'atacante-salvaje');
  const [humanFeatId, setHumanFeatId] = useState('afortunado');
  const [extraFeats, setExtraFeats] = useState([]); // feats picked for level >= 4 ASI milestones
  const [featPickerTarget, setFeatPickerTarget] = useState(null); // null | 'origin' | 'human' | 'extra'

  // Step 4: Ability Scores
  const [statMethod, setStatMethod] = useState('pointbuy'); // 'roll' | 'pointbuy' | 'standard' | 'manual'
  const userEditedStatsRef = useRef(false);
  const [pointBuyStats, setPointBuyStats] = useState({ str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 });
  const [manualStats, setManualStats] = useState({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 });
  // Standard array assignment: statKey -> index in STANDARD_ARRAY (or null)
  const [standardAssign, setStandardAssign] = useState({ str: 0, con: 1, dex: 2, wis: 3, cha: 4, int: 5 });
  // Rolled 4d6 pool
  const [rolledPool, setRolledPool] = useState(() => Array.from({ length: 6 }, () => roll4d6DropLowest()));
  const [rolledAssign, setRolledAssign] = useState({ str: 0, dex: 1, con: 2, int: 3, wis: 4, cha: 5 });

  // Step 5: Equipment & Derived Overrides
  const [includeStarterPack, setIncludeStarterPack] = useState(true);
  const [hpOverride, setHpOverride] = useState('');
  const [acOverride, setAcOverride] = useState('');
  const [goldOverride, setGoldOverride] = useState('');

  // Close on Escape (only if sub-modal isn't open)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !featPickerTarget) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, featPickerTarget]);

  const allRaces = useMemo(() => [...RACES, ...homebrewRaces], [homebrewRaces]);
  const raceData = useMemo(() => allRaces.find(r => r.id === raceId) || RACES[0], [allRaces, raceId]);
  const bgData = useMemo(() => BACKGROUNDS.find(b => b.id === backgroundId) || BACKGROUNDS[0], [backgroundId]);
  const activeHomebrewClass = useMemo(
    () => homebrewClasses.find(c => c.name === characterClass) || null,
    [homebrewClasses, characterClass]
  );
  const profBonus = PROF_BONUS[Math.max(0, Math.min(19, level - 1))] ?? 2;
  const hitDie = activeHomebrewClass?.hitDie || CLASS_HIT_DIE[characterClass] || 8;
  const maxClassSkills = activeHomebrewClass?.skillCount || CLASS_SKILL_COUNT[characterClass] || 2;
  const classSkillPool = useMemo(() => {
    if (activeHomebrewClass) return SKILLS.map(s => s.key);
    return CLASS_SKILL_POOL[characterClass] || [];
  }, [activeHomebrewClass, characterClass]);
  const classSaveProfsList = activeHomebrewClass?.saveProfs || CLASS_SAVE_PROFS[characterClass] || [];
  const classArmorProfs = activeHomebrewClass?.armorProf || CLASS_PROF_DEFAULTS[characterClass]?.armorProf || [];
  const classWeaponProfs = activeHomebrewClass?.weaponProf || CLASS_PROF_DEFAULTS[characterClass]?.weaponProf || [];
  const classSpellAbility = activeHomebrewClass ? (activeHomebrewClass.spellAbility || '') : (CLASS_SPELL_ABILITY[characterClass] || '');
  const asiMilestones = useMemo(
    () => getAsiLevelsForClass(characterClass).filter(lv => lv <= level),
    [characterClass, level]
  );

  const resetHbRaceDraft = () => {
    setEditingRaceId(null);
    setHbRaceDraft({
      name: '', speed: 30, size: 'Mediano', darkvision: 0, extraSenses: '',
      hpPerLevel: 0, extraOriginFeat: false, resistances: [], traits: [], description: '',
    });
    setHbTraitInput({ level: 1, name: '', desc: '' });
  };

  const handleEditHomebrewRace = (race, e) => {
    e.stopPropagation();
    setEditingRaceId(race.id);
    setHbRaceDraft({
      name: race.name || '',
      speed: race.speed ?? 30,
      size: race.size || 'Mediano',
      darkvision: race.darkvision ?? 0,
      extraSenses: race.extraSenses || '',
      hpPerLevel: race.hpPerLevel ?? 0,
      extraOriginFeat: Boolean(race.extraOriginFeat),
      resistances: Array.isArray(race.resistances) ? [...race.resistances] : [],
      traits: Array.isArray(race.traits) ? race.traits.map(t => ({ ...t })) : [],
      description: race.description || '',
    });
    setShowNewRaceForm(true);
  };

  const handleAddHbRaceTrait = () => {
    if (!hbTraitInput.name.trim()) return;
    const entry = {
      level: Math.max(1, Math.min(20, parseInt(hbTraitInput.level, 10) || 1)),
      name: hbTraitInput.name.trim(),
      desc: hbTraitInput.desc.trim(),
    };
    setHbRaceDraft(d => ({
      ...d,
      traits: [...(d.traits || []), entry].sort((a, b) => a.level - b.level),
    }));
    setHbTraitInput({ level: entry.level, name: '', desc: '' });
  };

  const handleCreateHomebrewRace = () => {
    const trimmed = hbRaceDraft.name.trim();
    if (!trimmed) return;
    const dv = Math.max(0, parseInt(hbRaceDraft.darkvision, 10) || 0);
    const autoParts = [];
    if (dv > 0) autoParts.push(`Visión en la oscuridad ${dv} pies.`);
    if (hbRaceDraft.extraSenses.trim()) autoParts.push(`${hbRaceDraft.extraSenses.trim()}.`);
    if (hbRaceDraft.resistances.length > 0) autoParts.push(`Resistencia: ${hbRaceDraft.resistances.join(', ')}.`);
    if (hbRaceDraft.traits.length > 0) {
      autoParts.push(hbRaceDraft.traits.map(t => `${t.name}${t.level > 1 ? ` (Nv.${t.level})` : ''}`).join(', ') + '.');
    }
    const newRace = {
      id: editingRaceId || `hb-race-${Date.now()}`,
      name: trimmed,
      speed: Math.max(5, parseInt(hbRaceDraft.speed, 10) || 30),
      size: hbRaceDraft.size || 'Mediano',
      darkvision: dv,
      extraSenses: hbRaceDraft.extraSenses.trim(),
      hpPerLevel: Math.max(0, parseInt(hbRaceDraft.hpPerLevel, 10) || 0),
      extraOriginFeat: Boolean(hbRaceDraft.extraOriginFeat),
      resistances: [...(hbRaceDraft.resistances || [])],
      traits: [...(hbRaceDraft.traits || [])].sort((a, b) => a.level - b.level),
      description: hbRaceDraft.description.trim() || autoParts.join(' ') || 'Especie personalizada (Homebrew).',
      isHomebrew: true,
    };
    const next = editingRaceId
      ? homebrewRaces.map(r => (r.id === editingRaceId ? newRace : r))
      : [...homebrewRaces, newRace];
    setHomebrewRaces(next);
    saveHomebrewRaces(next);
    setRaceId(newRace.id);
    resetHbRaceDraft();
    setShowNewRaceForm(false);
  };

  const handleDeleteHomebrewRace = (id, e) => {
    e.stopPropagation();
    const next = homebrewRaces.filter(r => r.id !== id);
    setHomebrewRaces(next);
    saveHomebrewRaces(next);
    if (raceId === id) setRaceId('humano');
  };

  const resetHbClassDraft = () => {
    setEditingClassId(null);
    setHbClassDraft({
      name: '', hitDie: 8, save1: 'dex', save2: 'wis',
      casterType: 'none', spellAbility: '', spellListClass: 'Mago', skillCount: 2,
      armorProf: ['Armadura ligera'], weaponProf: ['Armas simples'],
      hasFightingStyle: false, features: [], subclasses: [],
    });
    setHbClassFeatInput({ level: 1, name: '', desc: '' });
    setHbSubclassNameInput('');
    setHbSubFeatInput({ subIdx: 0, level: 3, name: '', desc: '' });
    setHbSubSpellInput({ subIdx: 0, level: 3, name: '' });
  };

  const handleEditHomebrewClass = (hc, e) => {
    e.stopPropagation();
    setEditingClassId(hc.id);
    const flatFeatures = [];
    if (hc.featuresByLevel && typeof hc.featuresByLevel === 'object') {
      Object.entries(hc.featuresByLevel).forEach(([lv, arr]) => {
        (arr || []).forEach(f => flatFeatures.push({ level: parseInt(lv, 10) || 1, name: f.name, desc: f.desc || '' }));
      });
    }
    const flatSubs = (hc.subclasses || []).map(sc => {
      const scFeats = [];
      if (sc.featuresByLevel && typeof sc.featuresByLevel === 'object') {
        Object.entries(sc.featuresByLevel).forEach(([lv, arr]) => {
          (arr || []).forEach(f => scFeats.push({ level: parseInt(lv, 10) || 3, name: f.name, desc: f.desc || '' }));
        });
      }
      const scSpells = [];
      if (sc.spellsByLevel && typeof sc.spellsByLevel === 'object') {
        Object.entries(sc.spellsByLevel).forEach(([lv, arr]) => {
          (arr || []).forEach(spName => scSpells.push({ level: parseInt(lv, 10) || 3, name: spName }));
        });
      }
      return {
        name: sc.name,
        features: scFeats.sort((a, b) => a.level - b.level),
        spells: scSpells.sort((a, b) => a.level - b.level),
      };
    });
    const normalizedCaster = hc.casterType === 'full' ? 'wizard' : (hc.casterType || (hc.spellAbility ? 'wizard' : 'none'));
    setHbClassDraft({
      name: hc.name || '',
      hitDie: hc.hitDie || 8,
      save1: hc.saveProfs?.[0] || 'dex',
      save2: hc.saveProfs?.[1] || 'wis',
      casterType: normalizedCaster,
      spellAbility: hc.spellAbility || '',
      spellListClass: hc.spellListClass || 'Mago',
      skillCount: hc.skillCount || 2,
      armorProf: Array.isArray(hc.armorProf) ? [...hc.armorProf] : [],
      weaponProf: Array.isArray(hc.weaponProf) ? [...hc.weaponProf] : [],
      hasFightingStyle: Boolean(hc.hasFightingStyle),
      features: flatFeatures.sort((a, b) => a.level - b.level),
      subclasses: flatSubs,
    });
    setShowNewClassForm(true);
  };

  const handleAddHbClassFeature = () => {
    if (!hbClassFeatInput.name.trim()) return;
    const entry = {
      level: Math.max(1, Math.min(20, parseInt(hbClassFeatInput.level, 10) || 1)),
      name: hbClassFeatInput.name.trim(),
      desc: hbClassFeatInput.desc.trim(),
    };
    setHbClassDraft(d => ({
      ...d,
      features: [...(d.features || []), entry].sort((a, b) => a.level - b.level),
    }));
    setHbClassFeatInput({ level: entry.level, name: '', desc: '' });
  };

  const handleAddHbSubclass = () => {
    const scName = hbSubclassNameInput.trim();
    if (!scName) return;
    setHbClassDraft(d => {
      if ((d.subclasses || []).some(s => s.name.toLowerCase() === scName.toLowerCase())) return d;
      return { ...d, subclasses: [...(d.subclasses || []), { name: scName, features: [], spells: [] }] };
    });
    setHbSubclassNameInput('');
  };

  const handleAddHbSubclassSpell = (subIdx) => {
    const spName = hbSubSpellInput.name.trim();
    if (!spName) return;
    const lv = Math.max(1, Math.min(20, parseInt(hbSubSpellInput.level, 10) || 3));
    setHbClassDraft(d => ({
      ...d,
      subclasses: (d.subclasses || []).map((sc, i) => {
        if (i !== subIdx) return sc;
        const cur = sc.spells || [];
        if (cur.some(s => s.name.toLowerCase() === spName.toLowerCase())) return sc;
        return { ...sc, spells: [...cur, { level: lv, name: spName }].sort((a, b) => a.level - b.level) };
      }),
    }));
    setHbSubSpellInput({ subIdx, level: lv, name: '' });
  };

  const handleAddHbSubclassFeature = (subIdx) => {
    if (!hbSubFeatInput.name.trim()) return;
    const entry = {
      level: Math.max(1, Math.min(20, parseInt(hbSubFeatInput.level, 10) || 3)),
      name: hbSubFeatInput.name.trim(),
      desc: hbSubFeatInput.desc.trim(),
    };
    setHbClassDraft(d => ({
      ...d,
      subclasses: (d.subclasses || []).map((sc, i) =>
        i === subIdx
          ? { ...sc, features: [...(sc.features || []), entry].sort((a, b) => a.level - b.level) }
          : sc
      ),
    }));
    setHbSubFeatInput({ subIdx, level: entry.level, name: '', desc: '' });
  };

  const handleCreateHomebrewClass = () => {
    const trimmed = hbClassDraft.name.trim();
    if (!trimmed) return;
    const saves = [...new Set([hbClassDraft.save1, hbClassDraft.save2].filter(Boolean))];
    const featuresByLevel = {};
    (hbClassDraft.features || []).forEach(f => {
      const lv = Math.max(1, Math.min(20, parseInt(f.level, 10) || 1));
      if (!featuresByLevel[lv]) featuresByLevel[lv] = [];
      featuresByLevel[lv].push({ name: f.name, desc: f.desc || '' });
    });
    const subclasses = (hbClassDraft.subclasses || []).map(sc => {
      const scMap = {};
      (sc.features || []).forEach(f => {
        const lv = Math.max(1, Math.min(20, parseInt(f.level, 10) || 3));
        if (!scMap[lv]) scMap[lv] = [];
        scMap[lv].push({ name: f.name, desc: f.desc || '' });
      });
      const spMap = {};
      (sc.spells || []).forEach(sp => {
        const lv = Math.max(1, Math.min(20, parseInt(sp.level, 10) || 3));
        if (!spMap[lv]) spMap[lv] = [];
        if (!spMap[lv].includes(sp.name)) spMap[lv].push(sp.name);
      });
      return { name: sc.name, featuresByLevel: scMap, spellsByLevel: spMap };
    });
    const resolvedSpellAb = hbClassDraft.casterType !== 'none'
      ? (hbClassDraft.spellAbility || 'int')
      : '';
    const newCls = {
      id: editingClassId || `hb-cls-${Date.now()}`,
      name: trimmed,
      hitDie: parseInt(hbClassDraft.hitDie, 10) || 8,
      saveProfs: saves.length > 0 ? saves : ['con', 'wis'],
      casterType: hbClassDraft.casterType || 'none',
      spellAbility: resolvedSpellAb,
      spellListClass: hbClassDraft.casterType !== 'none' ? (hbClassDraft.spellListClass || 'Mago') : '',
      skillCount: Math.max(1, Math.min(6, parseInt(hbClassDraft.skillCount, 10) || 2)),
      armorProf: [...(hbClassDraft.armorProf || [])],
      weaponProf: [...(hbClassDraft.weaponProf || [])],
      hasFightingStyle: Boolean(hbClassDraft.hasFightingStyle),
      featuresByLevel,
      subclasses,
      isHomebrew: true,
    };
    const next = editingClassId
      ? homebrewClasses.map(c => (c.id === editingClassId ? newCls : c))
      : [...homebrewClasses.filter(c => c.name !== trimmed), newCls];
    setHomebrewClasses(next);
    saveHomebrewClasses(next);
    setCharacterClass(newCls.name);
    setSubclass(subclasses[0]?.name || '');
    setShowNewClassForm(false);
    resetHbClassDraft();
  };

  const handleDeleteHomebrewClass = (clsName, e) => {
    e.stopPropagation();
    const next = homebrewClasses.filter(c => c.name !== clsName);
    setHomebrewClasses(next);
    saveHomebrewClasses(next);
    if (characterClass === clsName) setCharacterClass('Guerrero');
  };

  // Sync suggested origin feat, D&D 2024 background abilities & drop overlapping class skills when background changes
  const handleSelectBackground = (newBgId) => {
    setBackgroundId(newBgId);
    const suggestedFeat = BACKGROUND_ORIGIN_FEAT[newBgId];
    if (suggestedFeat) setOriginFeatId(suggestedFeat);
    const bgFixed = new Set(BACKGROUND_SKILL_PROFS[newBgId] || []);
    setClassSkills(prev => prev.filter(s => !bgFixed.has(s)));
    const bg = BACKGROUNDS.find(b => b.id === newBgId);
    const allowed = bg?.abilities2024 && bg.abilities2024.length >= 3
      ? bg.abilities2024
      : ['str', 'dex', 'con'];
    setOriginBonusPlus2(allowed[0]);
    setOriginBonusPlus1(allowed[1]);
    setOriginBonusTriple([allowed[0], allowed[1], allowed[2]]);
  };

  const allowedOriginStatKeys = useMemo(() => {
    if (freeOriginStats) return STAT_KEYS;
    return bgData?.abilities2024 && bgData.abilities2024.length >= 3
      ? bgData.abilities2024
      : STAT_KEYS;
  }, [freeOriginStats, bgData]);

  // Sync subclass & trim invalid class skills when class changes
  const handleSelectClass = (newCls) => {
    setCharacterClass(newCls);
    const subs = SUBCLASSES[newCls] || [];
    if (!subs.includes(subclass)) setSubclass('');
    const pool = CLASS_SKILL_POOL[newCls] || [];
    const allowedCount = CLASS_SKILL_COUNT[newCls] || 2;
    setClassSkills(prev => prev.filter(s => pool.includes(s)).slice(0, allowedCount));
    if (!userEditedStatsRef.current) {
      const prio = CLASS_STAT_PRIORITY[newCls] || STAT_KEYS;
      const pbVals = [15, 14, 13, 12, 10, 8];
      const nextPb = {};
      const nextStd = {};
      prio.forEach((k, i) => {
        nextPb[k] = pbVals[i];
        nextStd[k] = i;
      });
      setPointBuyStats(nextPb);
      setStandardAssign(nextStd);
    }
  };

  // Fixed skills from race + background
  const fixedRaceSkills = useMemo(() => new Set(RACE_SKILL_PROFS[raceId] || []), [raceId]);
  const fixedBgSkills = useMemo(() => new Set(BACKGROUND_SKILL_PROFS[backgroundId] || []), [backgroundId]);

  const toggleClassSkill = (skillKey) => {
    if (fixedRaceSkills.has(skillKey) || fixedBgSkills.has(skillKey)) return;
    setClassSkills(prev => {
      if (prev.includes(skillKey)) return prev.filter(k => k !== skillKey);
      if (prev.length >= maxClassSkills) return prev;
      return [...prev, skillKey];
    });
  };

  // Base stats according to active method
  const baseStats = useMemo(() => {
    if (statMethod === 'pointbuy') return { ...pointBuyStats };
    if (statMethod === 'manual') return { ...manualStats };
    if (statMethod === 'standard') {
      const out = {};
      STAT_KEYS.forEach(k => {
        const idx = standardAssign[k];
        out[k] = idx !== null && idx !== undefined ? STANDARD_ARRAY[idx] : 10;
      });
      return out;
    }
    // 'roll'
    const out = {};
    STAT_KEYS.forEach(k => {
      const idx = rolledAssign[k];
      out[k] = idx !== null && idx !== undefined && rolledPool[idx] ? rolledPool[idx].total : 10;
    });
    return out;
  }, [statMethod, pointBuyStats, manualStats, standardAssign, rolledAssign, rolledPool]);

  // Origin stat bonuses (D&D 2024: always from Background, not Species)
  const originBonuses = useMemo(() => {
    const b = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    if (bonusScheme === '2-1') {
      if (originBonusPlus2) b[originBonusPlus2] += 2;
      if (originBonusPlus1 && originBonusPlus1 !== originBonusPlus2) b[originBonusPlus1] += 1;
    } else if (bonusScheme === '1-1-1') {
      originBonusTriple.slice(0, 3).forEach(k => { b[k] = (b[k] || 0) + 1; });
    }
    return b;
  }, [bonusScheme, originBonusPlus2, originBonusPlus1, originBonusTriple]);

  // Feat stat bonuses (from extra level 4+ feats)
  const featBonuses = useMemo(() => {
    const b = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    extraFeats.forEach(f => {
      if (f.asiApplied) {
        Object.entries(f.asiApplied).forEach(([k, v]) => {
          if (b[k] !== undefined) b[k] += Number(v) || 0;
        });
      }
    });
    return b;
  }, [extraFeats]);

  // Final stats (capped at 20 unless epic)
  const finalStats = useMemo(() => {
    const out = {};
    STAT_KEYS.forEach(k => {
      const raw = (Number(baseStats[k]) || 10) + (originBonuses[k] || 0) + (featBonuses[k] || 0);
      out[k] = Math.min(20, Math.max(1, raw));
    });
    return out;
  }, [baseStats, originBonuses, featBonuses]);

  const finalMods = useMemo(() => {
    const out = {};
    STAT_KEYS.forEach(k => { out[k] = abilityMod(finalStats[k]); });
    return out;
  }, [finalStats]);

  // Point buy spent calculation
  const pointBuySpent = useMemo(
    () => STAT_KEYS.reduce((acc, k) => acc + (POINT_BUY_COSTS[pointBuyStats[k]] ?? 0), 0),
    [pointBuyStats]
  );
  const pointBuyRemaining = POINT_BUY_BUDGET - pointBuySpent;

  const adjustPointBuy = (statKey, delta) => {
    userEditedStatsRef.current = true;
    setPointBuyStats(prev => {
      const cur = prev[statKey] ?? 8;
      const next = cur + delta;
      if (next < 8 || next > 15) return prev;
      const curCost = POINT_BUY_COSTS[cur] ?? 0;
      const nextCost = POINT_BUY_COSTS[next] ?? 0;
      if (pointBuySpent - curCost + nextCost > POINT_BUY_BUDGET) return prev;
      return { ...prev, [statKey]: next };
    });
  };

  const applyOptimalStatsForClass = () => {
    const prio = CLASS_STAT_PRIORITY[characterClass] || STAT_KEYS;
    if (statMethod === 'pointbuy') {
      // Standard optimal 27-pt distribution: 15, 14, 13, 12, 10, 8 (costs 9+7+5+4+2+0 = 27)
      const vals = [15, 14, 13, 12, 10, 8];
      const next = {};
      prio.forEach((k, i) => { next[k] = vals[i]; });
      setPointBuyStats(next);
    } else if (statMethod === 'standard') {
      const next = {};
      prio.forEach((k, i) => { next[k] = i; });
      setStandardAssign(next);
    } else if (statMethod === 'roll') {
      // Sort rolled indices by highest total descending
      const sortedIndices = rolledPool
        .map((r, idx) => ({ idx, total: r.total }))
        .sort((a, b) => b.total - a.total)
        .map(x => x.idx);
      const next = {};
      prio.forEach((k, i) => { next[k] = sortedIndices[i]; });
      setRolledAssign(next);
    }
  };

  const rerollAll4d6 = () => {
    const nextPool = Array.from({ length: 6 }, () => roll4d6DropLowest());
    setRolledPool(nextPool);
    // Auto-assign highest to class priority
    const prio = CLASS_STAT_PRIORITY[characterClass] || STAT_KEYS;
    const sortedIndices = nextPool
      .map((r, idx) => ({ idx, total: r.total }))
      .sort((a, b) => b.total - a.total)
      .map(x => x.idx);
    const nextAssign = {};
    prio.forEach((k, i) => { nextAssign[k] = sortedIndices[i]; });
    setRolledAssign(nextAssign);
  };

  const rerollSingle4d6 = (idx) => {
    setRolledPool(prev => prev.map((item, i) => (i === idx ? roll4d6DropLowest() : item)));
  };

  const assignPoolSlot = (statKey, slotIdx, isStandard) => {
    userEditedStatsRef.current = true;
    const setter = isStandard ? setStandardAssign : setRolledAssign;
    setter(prev => {
      const next = { ...prev };
      // Swap if another stat already uses slotIdx
      const existingOwner = STAT_KEYS.find(k => k !== statKey && next[k] === slotIdx);
      if (existingOwner) {
        next[existingOwner] = prev[statKey];
      }
      next[statKey] = slotIdx;
      return next;
    });
  };

  // Resolved selected feats
  const originFeatObj = useMemo(() => FEATS.find(f => f.id === originFeatId) || null, [originFeatId]);
  const hasBonusOriginFeat = raceId === 'humano' || Boolean(raceData?.extraOriginFeat);
  const humanFeatObj = useMemo(
    () => (hasBonusOriginFeat ? (FEATS.find(f => f.id === humanFeatId) || null) : null),
    [hasBonusOriginFeat, humanFeatId]
  );

  const allSelectedFeats = useMemo(() => {
    const list = [];
    if (originFeatObj) list.push(makeFeatEntry(originFeatObj, 1));
    if (humanFeatObj && (humanFeatObj.repeatable || humanFeatObj.id !== originFeatObj?.id)) {
      list.push(makeFeatEntry(humanFeatObj, 1));
    }
    extraFeats.forEach(ef => list.push(ef));
    return list;
  }, [originFeatObj, humanFeatObj, extraFeats]);

  const hasToughFeat = allSelectedFeats.some(f => f.featId === 'duro');
  const hasAlertFeat = allSelectedFeats.some(f => f.featId === 'alerta');
  const raceHpPerLevel = Number(raceData?.hpPerLevel) || 0;

  // Auto-calculated HP & AC
  const avgPerLevel = Math.floor(hitDie / 2) + 1;
  const computedHp = useMemo(() => {
    const lv1 = Math.max(1, hitDie + finalMods.con);
    const extraLevels = (level - 1) * Math.max(1, avgPerLevel + finalMods.con);
    const toughBonus = hasToughFeat ? level * 2 : 0;
    const raceBonus = raceHpPerLevel * level;
    return Math.max(1, lv1 + extraLevels + toughBonus + raceBonus);
  }, [hitDie, avgPerLevel, level, finalMods.con, hasToughFeat, raceHpPerLevel]);

  const fightingStyleUnlockLv = activeHomebrewClass
    ? (activeHomebrewClass.hasFightingStyle ? 1 : null)
    : getFightingStyleUnlockLevel(characterClass);
  const hasFightingStyle = (activeHomebrewClass ? Boolean(activeHomebrewClass.hasFightingStyle) : hasFightingStyleFeature(characterClass, level))
    || (characterClass === 'Bardo' && level >= SUBCLASS_UNLOCK_LEVEL && subclass === 'Espadas');
  const selectedFightingStyleObj = useMemo(
    () => (hasFightingStyle ? (FIGHTING_STYLES.find(s => s.id === fightingStyleId) || null) : null),
    [hasFightingStyle, fightingStyleId]
  );

  const starterPack = CLASS_STARTER_PACK[characterClass] || { gold: 50, baseAcFormula: (m) => 10 + m.dex, weapons: [], items: [] };
  const hasDefenseStyle = hasFightingStyle && fightingStyleId === 'defense';
  const computedAc = useMemo(
    () => Math.max(10, starterPack.baseAcFormula(finalMods) + (hasDefenseStyle ? 1 : 0)),
    [starterPack, finalMods, hasDefenseStyle]
  );
  const computedInit = finalMods.dex + (hasAlertFeat ? profBonus : 0);

  const resolvedHp = hpOverride !== '' ? Math.max(1, parseInt(hpOverride, 10) || computedHp) : computedHp;
  const resolvedAc = acOverride !== '' ? Math.max(1, parseInt(acOverride, 10) || computedAc) : computedAc;
  const resolvedGold = goldOverride !== '' ? Math.max(0, parseInt(goldOverride, 10) || 0) : (includeStarterPack ? starterPack.gold : 0);

  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  // Full draft creature object for the Character Sheet PDF Exporter
  const exportDraftCreature = useMemo(() => {
    const dexMod = Math.floor(((finalStats.dex ?? 10) - 10) / 2);
    const strMod = Math.floor(((finalStats.str ?? 10) - 10) / 2);
    const pb = PROF_BONUS[Math.max(0, Math.min(19, level - 1))] ?? 2;
    const weapons = includeStarterPack
      ? (starterPack.weapons || []).map(w => {
          const statMod = w.ability === 'dex' ? dexMod : w.ability === 'str' ? strMod : Math.max(strMod, dexMod);
          const isArcheryRanged = hasFightingStyle && fightingStyleId === 'archery' && w.ability === 'dex' && /arco|ballesta|honda|cerbatana|pistola|mosquete/i.test(w.name || '');
          const atk = statMod + (w.proficient !== false ? pb : 0) + (isArcheryRanged ? 2 : 0);
          return { name: w.name, hit: `${atk >= 0 ? '+' : ''}${atk}`, dmg: w.dmg, ability: w.ability || 'str', hitStat: w.ability || 'str', hitProficient: w.proficient !== false, proficient: w.proficient !== false };
        })
      : [];
    const items = includeStarterPack
      ? (starterPack.items || []).map((itemName, idx) => ({ id: `starter-${idx}`, name: itemName, description: 'Equipo inicial de clase', qty: 1, quantity: 1 }))
      : [];
    const draftSkillProfs = {};
    fixedRaceSkills.forEach(s => { draftSkillProfs[s] = true; });
    fixedBgSkills.forEach(s => { draftSkillProfs[s] = true; });
    classSkills.forEach(s => { draftSkillProfs[s] = true; });
    return {
      id: 'creator-draft',
      name: name.trim() || 'Nuevo Aventurero',
      type: 'player',
      initiative: 0,
      maxHp: resolvedHp,
      currentHp: resolvedHp,
      ac: resolvedAc,
      speed: raceData?.speed ?? 30,
      characterLevel: level,
      level,
      race: raceData.isHomebrew ? raceData.name : raceId,
      background: bgData?.name || backgroundId,
      characterClass,
      characterSubclass: level >= SUBCLASS_UNLOCK_LEVEL ? subclass : '',
      subclass: level >= SUBCLASS_UNLOCK_LEVEL ? subclass : '',
      stats: { ...finalStats },
      skillProfs: draftSkillProfs,
      feats: allSelectedFeats,
      fightingStyle: selectedFightingStyleObj?.name || '',
      resistances: Array.isArray(raceData?.resistances) ? [...raceData.resistances] : [],
      armorProf: activeHomebrewClass ? classArmorProfs : (CLASS_PROF_DEFAULTS[characterClass]?.armor || []),
      weaponProf: activeHomebrewClass ? classWeaponProfs : (CLASS_PROF_DEFAULTS[characterClass]?.weapons || []),
      spellcastingAbility: classSpellAbility,
      weapons,
      items,
      gold: resolvedGold,
      notes: backgroundLore.trim(),
    };
  }, [name, resolvedHp, resolvedAc, raceData, raceId, bgData, backgroundId, level, characterClass, subclass, finalStats, fixedRaceSkills, fixedBgSkills, classSkills, allSelectedFeats, selectedFightingStyleObj, activeHomebrewClass, classArmorProfs, classWeaponProfs, classSpellAbility, includeStarterPack, starterPack, resolvedGold, backgroundLore]);

  // Preview creature object for FeatPickerModal prerequisite checks
  const previewCreature = useMemo(() => {
    return {
      name: name || 'Nuevo PJ',
      characterClass,
      characterLevel: level,
      stats: finalStats,
      armorProf: classArmorProfs,
      weaponProf: classWeaponProfs,
      spellcastingAbility: classSpellAbility,
      feats: allSelectedFeats,
    };
  }, [name, characterClass, level, finalStats, classArmorProfs, classWeaponProfs, classSpellAbility, allSelectedFeats]);

  const handleFeatPicked = ({ feat, asiChanges }) => {
    if (featPickerTarget === 'origin') {
      setOriginFeatId(feat.id);
    } else if (featPickerTarget === 'human') {
      setHumanFeatId(feat.id);
    } else if (featPickerTarget === 'extra') {
      const asiMap = asiChanges && Object.keys(asiChanges).length > 0 ? asiChanges : null;
      const milestoneLv = asiMilestones[extraFeats.length] || level;
      setExtraFeats(prev => [...prev, makeFeatEntry(feat, milestoneLv, asiMap)]);
    }
    setFeatPickerTarget(null);
  };

  const canCreate = name.trim().length > 0;

  const handleSubmit = () => {
    if (!canCreate) {
      setStep(1);
      return;
    }
    const skillProfs = {};
    fixedRaceSkills.forEach(s => { skillProfs[s] = true; });
    fixedBgSkills.forEach(s => { skillProfs[s] = true; });
    classSkills.forEach(s => { skillProfs[s] = true; });

    // Format starter weapons reactively (auto-calculated from stats, PB, and Fighting Styles)
    const weapons = includeStarterPack
      ? (starterPack.weapons || []).map(w => ({
          name: w.name,
          hit: '',
          dmg: w.dmg,
          hitStat: w.ability || 'str',
          hitProficient: w.proficient !== false,
          ability: w.ability || 'str',
          proficient: w.proficient !== false,
        }))
      : [];

    const items = includeStarterPack
      ? (starterPack.items || []).map((itemName, idx) => ({
          id: `starter-${Date.now()}-${idx}`,
          name: itemName,
          description: 'Equipo inicial de clase',
          quantity: 1,
          value: 0,
          weight: 0,
        }))
      : [];

    const customSaveProfs = activeHomebrewClass
      ? Object.fromEntries(STAT_KEYS.map(s => [s, classSaveProfsList.includes(s)]))
      : undefined;

    onCreateCreature({
      name: name.trim(),
      type: 'player',
      initiative: 0,
      hp: resolvedHp,
      ac: resolvedAc,
      speed: raceData?.speed ?? 30,
      quantity: 1,
      level,
      hitDiceCurrent: level,
      heroicInspiration: raceId === 'humano',
      ...(raceData?.darkvision > 0 ? { darkvision: raceData.darkvision } : {}),
      race: raceData.isHomebrew ? raceData.name : raceId,
      background: backgroundId,
      characterClass,
      subclass: level >= SUBCLASS_UNLOCK_LEVEL ? subclass : '',
      stats: { ...finalStats },
      skillProfs,
      feats: allSelectedFeats,
      fightingStyles: selectedFightingStyleObj ? [selectedFightingStyleObj.id] : [],
      ...(Array.isArray(raceData?.resistances) && raceData.resistances.length > 0 ? { resistances: [...raceData.resistances] } : {}),
      ...(activeHomebrewClass ? {
        armorProf: classArmorProfs,
        weaponProf: classWeaponProfs,
        savingThrowProfs: customSaveProfs,
        spellcastingAbility: classSpellAbility,
      } : {}),
      weapons,
      items,
      gold: resolvedGold,
      backgroundLore: backgroundLore.trim(),
    });
    onClose?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#1a0f08]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Asistente de Creación de Personaje"
      onClick={() => onClose?.()}
    >
      <div
        className="bg-[#f4ebd7] border-2 border-[#8b6914] rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '92vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div className="px-4 sm:px-6 py-3 bg-gradient-to-r from-[#1a3a6b] via-[#22477d] to-[#1a3a6b] text-[#f2e0b6] border-b border-[#8b6914]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#f2e0b6]/15 border border-[#f2e0b6]/35 flex items-center justify-center flex-shrink-0">
              <i className="ph-bold ph-sparkle text-lg text-[#f2c96d]"></i>
            </div>
            <div className="min-w-0">
              <h2 className="font-cinzel font-black text-sm sm:text-base tracking-wide truncate">
                Creador de Personaje (D&amp;D 2024 / 5e)
              </h2>
              <p className="text-[11px] text-[#f2e0b6]/80 truncate">
                {name.trim() || 'Nuevo Aventurero'} · {raceData.name} · {characterClass} Nv. {level}
                {level >= SUBCLASS_UNLOCK_LEVEL && subclass ? ` (${subclass})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {onSwitchToQuickForm && (
              <button
                type="button"
                onClick={onSwitchToQuickForm}
                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#f2e0b6]/15 hover:bg-[#f2e0b6]/25 text-[#f2e0b6] border border-[#f2e0b6]/30 transition-colors"
                title="Cambiar al formulario rápido clásico"
              >
                <i className="ph-bold ph-lightning text-xs"></i>
                Formulario rápido
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="p-1.5 text-[#f2e0b6]/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              aria-label="Cerrar"
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </div>
        </div>

        {/* ── Stepper Bar + Live Stats Strip ── */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#e8d9b8] border-b border-[#8b6914]/30 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
            {STEPS.map((s, idx) => {
              const isActive = step === s.id;
              const isDone = step > s.id;
              return (
                <div key={s.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1a3a6b] text-[#f2e0b6] shadow-sm'
                        : isDone
                          ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] hover:bg-[#1a5c2a]/25 border border-[#1a5c2a]/30'
                          : 'bg-[#faf4e8]/70 text-[#6b4c2a] hover:bg-[#faf4e8] border border-[#8b6914]/25'
                    }`}
                  >
                    <i className={`ph-bold ${isDone ? 'ph-check' : s.icon} text-xs`}></i>
                    <span className="hidden sm:inline">{s.id}. {s.label}</span>
                    <span className="sm:hidden">{s.id}</span>
                  </button>
                  {idx < STEPS.length - 1 && (
                    <i className="ph-bold ph-caret-right text-[10px] text-[#8b6914]/50"></i>
                  )}
                </div>
              );
            })}
          </div>

          {/* Live derived pills */}
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 text-[#7a1c1c]" title="Puntos de Golpe estimados">
              ♥ {resolvedHp} PG
            </span>
            <span className="px-2 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 text-[#1a3a6b]" title="Clase de Armadura estimada">
              🛡 CA {resolvedAc}
            </span>
            <span className="px-2 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 text-[#5c3317]" title="Bonificador de Competencia">
              BC +{profBonus}
            </span>
          </div>
        </div>

        {/* ── Scrollable Step Body ── */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-5">

          {/* ═══════════════ STEP 1: IDENTIDAD Y ESPECIE ═══════════════ */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#faf4e8] border border-[#8b6914]/30 rounded-xl p-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] mb-1">
                    Nombre del Personaje *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Ej. Lyra Sombraviento, Thorin, Enoch..."
                    autoFocus
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#8b6914]/40 text-sm font-bold text-[#2c1a0e] focus:outline-none focus:ring-2 focus:ring-[#1a3a6b]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] mb-1">
                    Nivel Inicial (1–20)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={level}
                      onChange={e => setLevel(Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)))}
                      className="w-16 px-2.5 py-2 rounded-lg bg-white border border-[#8b6914]/40 text-sm font-black text-center text-[#1a3a6b] focus:outline-none focus:ring-2 focus:ring-[#1a3a6b]"
                    />
                    <div className="flex gap-1">
                      {[1, 3, 5, 8].map(lv => (
                        <button
                          key={lv}
                          type="button"
                          onClick={() => setLevel(lv)}
                          className={`px-2 py-1.5 rounded text-[11px] font-bold border transition-colors ${
                            level === lv
                              ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                              : 'bg-[#f0e6cc] text-[#5c3317] border-[#8b6914]/30 hover:bg-[#e5d5b0]'
                          }`}
                        >
                          {lv}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Species / Race grid (D&D 2024 + Homebrew) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <h3 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e]">
                      Elige tu Especie (D&amp;D 2024)
                    </h3>
                    <p className="text-[10px] text-[#6b4c2a]">
                      En D&amp;D 2024 la especie otorga rasgos y velocidad; los bonos de atributo se eligen en el Trasfondo (Paso 3).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewRaceForm(v => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#6b1a8b] hover:bg-[#4e1266] text-white transition-colors shadow-sm"
                  >
                    <i className={`ph-bold ${showNewRaceForm ? 'ph-x' : 'ph-plus'} text-xs`}></i>
                    {showNewRaceForm ? 'Cancelar' : 'Nueva Especie Homebrew'}
                  </button>
                </div>

                {/* Inline Homebrew Species Creator */}
                {showNewRaceForm && (
                  <div className="mb-3 bg-[#f7effc] border border-[#6b1a8b]/40 rounded-xl p-3.5 space-y-3">
                    <div className="font-cinzel font-bold text-xs text-[#6b1a8b] flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <i className="ph-bold ph-flask text-sm"></i>
                        {editingRaceId ? 'Editar Especie Homebrew' : 'Crear Especie Homebrew (se guarda para futuros personajes)'}
                      </span>
                      {editingRaceId && (
                        <button type="button" onClick={() => { resetHbRaceDraft(); setShowNewRaceForm(false); }} className="text-[10px] underline">
                          Cancelar edición
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Nombre *</label>
                        <input
                          type="text"
                          value={hbRaceDraft.name}
                          onChange={e => setHbRaceDraft(d => ({ ...d, name: e.target.value }))}
                          placeholder="Ej. Tabaxi, Forjado, Genasi..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Velocidad (ft)</label>
                        <input
                          type="number"
                          min={5}
                          step={5}
                          value={hbRaceDraft.speed}
                          onChange={e => setHbRaceDraft(d => ({ ...d, speed: e.target.value }))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Visión oscuridad</label>
                        <select
                          value={hbRaceDraft.darkvision}
                          onChange={e => setHbRaceDraft(d => ({ ...d, darkvision: parseInt(e.target.value, 10) }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          <option value={0}>Normal (sin VO)</option>
                          <option value={30}>30 pies</option>
                          <option value={60}>60 pies</option>
                          <option value={90}>90 pies</option>
                          <option value={120}>120 pies</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Tamaño / PG+nv</label>
                        <div className="flex gap-1">
                          <select
                            value={hbRaceDraft.size}
                            onChange={e => setHbRaceDraft(d => ({ ...d, size: e.target.value }))}
                            className="flex-1 px-1.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-[11px] font-bold text-[#2c1a0e]"
                          >
                            <option value="Pequeño">Peq.</option>
                            <option value="Mediano">Med.</option>
                            <option value="Grande">Gra.</option>
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            title="PG extra por nivel"
                            value={hbRaceDraft.hpPerLevel}
                            onChange={e => setHbRaceDraft(d => ({ ...d, hpPerLevel: e.target.value }))}
                            className="w-11 px-1.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-center text-[#2c1a0e]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Otros sentidos (opcional)</label>
                        <input
                          type="text"
                          value={hbRaceDraft.extraSenses}
                          onChange={e => setHbRaceDraft(d => ({ ...d, extraSenses: e.target.value }))}
                          placeholder="Ej. Vista ciega 10 pies, Sentido vibración 30 pies..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs text-[#2c1a0e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Resistencias al daño (opcional)</label>
                        <div className="flex flex-wrap gap-1 max-h-14 overflow-y-auto custom-scrollbar">
                          {DAMAGE_TYPES.filter(dt => dt !== 'No mágico').map(dt => {
                            const on = (hbRaceDraft.resistances || []).includes(dt);
                            return (
                              <button
                                key={dt}
                                type="button"
                                onClick={() => setHbRaceDraft(d => ({
                                  ...d,
                                  resistances: on ? d.resistances.filter(x => x !== dt) : [...(d.resistances || []), dt],
                                }))}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                  on ? 'bg-[#6b1a8b] text-white border-[#6b1a8b]' : 'bg-white text-[#5c3317] border-[#8b6914]/30'
                                }`}
                              >
                                {dt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Racial traits by level (e.g., Lv.1 Healing Hands, Lv.3 Wings) */}
                    <div className="bg-white/75 border border-[#6b1a8b]/25 rounded-lg p-2.5 space-y-2">
                      <div className="text-[10px] font-bold uppercase text-[#6b1a8b]">
                        Rasgos por nivel (ej. Nv. 1 Garras, Nv. 3 Alas/Transformación, Nv. 5 Vuelo…)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                        <select
                          value={hbTraitInput.level}
                          onChange={e => setHbTraitInput(t => ({ ...t, level: parseInt(e.target.value, 10) }))}
                          className="sm:col-span-2 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {Array.from({ length: 20 }, (_, i) => i + 1).map(lv => (
                            <option key={lv} value={lv}>Nv. {lv}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={hbTraitInput.name}
                          onChange={e => setHbTraitInput(t => ({ ...t, name: e.target.value }))}
                          placeholder="Nombre (ej. Alas Celestiales)"
                          className="sm:col-span-4 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                        <input
                          type="text"
                          value={hbTraitInput.desc}
                          onChange={e => setHbTraitInput(t => ({ ...t, desc: e.target.value }))}
                          placeholder="Efecto (ej. Vuelo 30 ft durante 1 min, 1/descanso largo)"
                          className="sm:col-span-4 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs text-[#2c1a0e]"
                        />
                        <button
                          type="button"
                          onClick={handleAddHbRaceTrait}
                          disabled={!hbTraitInput.name.trim()}
                          className="sm:col-span-2 px-2 py-1 rounded bg-[#6b1a8b] hover:bg-[#4e1266] disabled:opacity-40 text-white text-xs font-bold"
                        >
                          + Añadir
                        </button>
                      </div>
                      {(hbRaceDraft.traits || []).length > 0 && (
                        <div className="space-y-1">
                          {hbRaceDraft.traits.map((tr, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2 text-[11px] bg-[#faf4e8] px-2.5 py-1 rounded border border-[#8b6914]/25">
                              <div className="min-w-0">
                                <span className="font-black text-[#6b1a8b] mr-1.5">Nv.{tr.level}</span>
                                <strong className="text-[#2c1a0e]">{tr.name}</strong>
                                {tr.desc && <span className="text-[#5c3317]"> — {tr.desc}</span>}
                              </div>
                              <button
                                type="button"
                                onClick={() => setHbRaceDraft(d => ({ ...d, traits: d.traits.filter((_, i) => i !== idx) }))}
                                className="text-[#7a1c1c] hover:opacity-75 p-0.5"
                              >
                                <i className="ph-bold ph-x text-xs"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5c3317] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hbRaceDraft.extraOriginFeat}
                          onChange={e => setHbRaceDraft(d => ({ ...d, extraOriginFeat: e.target.checked }))}
                          className="accent-[#6b1a8b]"
                        />
                        Otorga +1 Dote de Origen adicional (como Humano Versátil)
                      </label>
                      <button
                        type="button"
                        disabled={!hbRaceDraft.name.trim()}
                        onClick={handleCreateHomebrewRace}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#6b1a8b] hover:bg-[#4e1266] disabled:opacity-40 text-white transition-colors"
                      >
                        {editingRaceId ? 'Guardar cambios' : 'Guardar y elegir especie'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {allRaces.map(r => {
                    const selected = r.id === raceId;
                    return (
                      <div
                        key={r.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setRaceId(r.id)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRaceId(r.id); } }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer relative ${
                          selected
                            ? 'bg-[#1a3a6b]/10 border-[#1a3a6b] ring-2 ring-[#1a3a6b]/30 shadow-sm'
                            : 'bg-[#faf4e8] border-[#8b6914]/25 hover:border-[#8b6914]/60 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-cinzel font-bold text-sm text-[#2c1a0e] truncate flex items-center gap-1.5">
                            {r.name}
                            {r.isHomebrew && (
                              <span className="text-[9px] font-sans font-bold uppercase px-1.5 py-0.2 rounded bg-[#6b1a8b]/15 text-[#6b1a8b]">
                                Homebrew
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#e8d9b8] text-[#5c3317]">
                              {r.speed} ft
                            </span>
                            {r.isHomebrew && (
                              <>
                                <button
                                  type="button"
                                  onClick={(e) => handleEditHomebrewRace(r, e)}
                                  className="p-0.5 text-[#a08060] hover:text-[#6b1a8b] rounded"
                                  title="Editar especie Homebrew"
                                >
                                  <i className="ph-bold ph-pencil-simple text-xs"></i>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteHomebrewRace(r.id, e)}
                                  className="p-0.5 text-[#a08060] hover:text-[#7a1c1c] rounded"
                                  title="Eliminar especie Homebrew"
                                >
                                  <i className="ph-bold ph-trash text-xs"></i>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-[#5c3317] leading-snug line-clamp-3">
                          {r.description}
                        </p>
                        {(r.id === 'humano' || r.extraOriginFeat) && (
                          <span className="inline-block mt-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/30">
                            ★ Versátil: +1 Dote de Origen extra
                          </span>
                        )}
                        {r.hpPerLevel > 0 && (
                          <span className="inline-block mt-1.5 ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c]/12 text-[#7a1c1c] border border-[#7a1c1c]/25">
                            ♥ +{r.hpPerLevel} PG/nivel
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional short concept / lore */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-xl p-3.5">
                <label className="block text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] mb-1">
                  Concepto o historia breve (opcional)
                </label>
                <textarea
                  rows={2}
                  value={backgroundLore}
                  onChange={e => setBackgroundLore(e.target.value)}
                  placeholder="Ej. Antiguo guardia de la ciudad que busca a su hermano desaparecido..."
                  className="w-full px-3 py-2 rounded-lg bg-white border border-[#8b6914]/30 text-xs text-[#2c1a0e] focus:outline-none focus:ring-2 focus:ring-[#1a3a6b]"
                />
              </div>
            </div>
          )}

          {/* ═══════════════ STEP 2: CLASE Y HABILIDADES ═══════════════ */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Class grid (+ Homebrew) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e]">
                    Elige tu Clase
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowNewClassForm(v => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#6b1a8b] hover:bg-[#4e1266] text-white transition-colors shadow-sm"
                  >
                    <i className={`ph-bold ${showNewClassForm ? 'ph-x' : 'ph-plus'} text-xs`}></i>
                    {showNewClassForm ? 'Cancelar' : 'Nueva Clase Homebrew'}
                  </button>
                </div>

                {/* Inline Homebrew Class Creator */}
                {showNewClassForm && (
                  <div className="mb-3 bg-[#f7effc] border border-[#6b1a8b]/40 rounded-xl p-3.5 space-y-3">
                    <div className="font-cinzel font-bold text-xs text-[#6b1a8b] flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5">
                        <i className="ph-bold ph-flask text-sm"></i>
                        {editingClassId ? 'Editar Clase Homebrew' : 'Crear Clase Homebrew (se guarda para futuros personajes)'}
                      </span>
                      {editingClassId && (
                        <button type="button" onClick={() => { resetHbClassDraft(); setShowNewClassForm(false); }} className="text-[10px] underline">
                          Cancelar edición
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Nombre de la Clase *</label>
                        <input
                          type="text"
                          value={hbClassDraft.name}
                          onChange={e => setHbClassDraft(d => ({ ...d, name: e.target.value }))}
                          placeholder="Ej. Cazador de Sangre, Psiónico..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Dado de Golpe</label>
                        <select
                          value={hbClassDraft.hitDie}
                          onChange={e => setHbClassDraft(d => ({ ...d, hitDie: parseInt(e.target.value, 10) }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {[6, 8, 10, 12].map(hd => <option key={hd} value={hd}>d{hd}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Habilidades</label>
                        <select
                          value={hbClassDraft.skillCount}
                          onChange={e => setHbClassDraft(d => ({ ...d, skillCount: parseInt(e.target.value, 10) }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {[2, 3, 4].map(n => <option key={n} value={n}>{n} habilidades</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Salvación 1</label>
                        <select
                          value={hbClassDraft.save1}
                          onChange={e => setHbClassDraft(d => ({ ...d, save1: e.target.value }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {STAT_KEYS.map(k => <option key={k} value={k}>{STAT_FULL_ES[k]} ({STAT_LABELS_ES[k]})</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Salvación 2</label>
                        <select
                          value={hbClassDraft.save2}
                          onChange={e => setHbClassDraft(d => ({ ...d, save2: e.target.value }))}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {STAT_KEYS.map(k => <option key={k} value={k}>{STAT_FULL_ES[k]} ({STAT_LABELS_ES[k]})</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Modelo de Conjuros</label>
                        <select
                          value={hbClassDraft.casterType}
                          onChange={e => {
                            const ct = e.target.value;
                            const defaultList = ct === 'prepared_full' ? 'Clérigo'
                              : ct === 'pact' ? 'Brujo'
                              : ct === 'half' ? 'Paladín'
                              : ct === 'known_full' ? 'Hechicero'
                              : 'Mago';
                            const defaultAb = ct === 'prepared_full' ? 'wis'
                              : (ct === 'pact' || ct === 'known_full' || ct === 'half') ? 'cha'
                              : ct === 'wizard' ? 'int'
                              : '';
                            setHbClassDraft(d => ({
                              ...d,
                              casterType: ct,
                              spellAbility: ct === 'none' ? '' : (d.spellAbility || defaultAb),
                              spellListClass: defaultList,
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          <option value="none">Ninguno (Marcial)</option>
                          <option value="wizard">Tipo Mago (Nv.1–9 + Rec. Arcana)</option>
                          <option value="prepared_full">Tipo Clérigo/Druida (Nv.1–9 + Preparación)</option>
                          <option value="known_full">Tipo Bardo/Hechicero (Nv.1–9 + Conocidos)</option>
                          <option value="half">Tipo Paladín/Explorador (Medio Nv.1–5)</option>
                          <option value="pact">Tipo Brujo (Pacto · descanso corto)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-[#5c3317] mb-0.5">Aptitud / Lista Base</label>
                        <div className="flex gap-1">
                          <select
                            disabled={hbClassDraft.casterType === 'none'}
                            value={hbClassDraft.spellAbility}
                            onChange={e => setHbClassDraft(d => ({ ...d, spellAbility: e.target.value }))}
                            className="w-16 px-1.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-[11px] font-bold text-[#2c1a0e] disabled:opacity-45"
                          >
                            <option value="">—</option>
                            <option value="int">INT</option>
                            <option value="wis">SAB</option>
                            <option value="cha">CAR</option>
                          </select>
                          <select
                            disabled={hbClassDraft.casterType === 'none'}
                            value={hbClassDraft.spellListClass}
                            onChange={e => setHbClassDraft(d => ({ ...d, spellListClass: e.target.value }))}
                            title="Lista de conjuros base para el buscador de preparados"
                            className="flex-1 min-w-0 px-1.5 py-1.5 rounded-lg bg-white border border-[#6b1a8b]/35 text-[11px] font-bold text-[#2c1a0e] disabled:opacity-45"
                          >
                            {['Mago', 'Clérigo', 'Druida', 'Bardo', 'Brujo', 'Hechicero', 'Paladín', 'Explorador'].map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      <div>
                        <span className="block text-[10px] font-bold text-[#5c3317] mb-1">Armaduras</span>
                        <div className="flex flex-wrap gap-1">
                          {ARMOR_PROFS.map(ap => {
                            const on = hbClassDraft.armorProf.includes(ap);
                            return (
                              <button
                                key={ap}
                                type="button"
                                onClick={() => setHbClassDraft(d => ({
                                  ...d,
                                  armorProf: on ? d.armorProf.filter(x => x !== ap) : [...d.armorProf, ap],
                                }))}
                                className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                                  on ? 'bg-[#6b1a8b] text-white border-[#6b1a8b]' : 'bg-white text-[#5c3317] border-[#8b6914]/30'
                                }`}
                              >
                                {ap}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-[#5c3317] mb-1">Armas</span>
                        <div className="flex flex-wrap gap-1">
                          {WEAPON_PROFS.map(wp => {
                            const on = hbClassDraft.weaponProf.includes(wp);
                            return (
                              <button
                                key={wp}
                                type="button"
                                onClick={() => setHbClassDraft(d => ({
                                  ...d,
                                  weaponProf: on ? d.weaponProf.filter(x => x !== wp) : [...d.weaponProf, wp],
                                }))}
                                className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                                  on ? 'bg-[#6b1a8b] text-white border-[#6b1a8b]' : 'bg-white text-[#5c3317] border-[#8b6914]/30'
                                }`}
                              >
                                {wp}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Class Features by Level (Nv. 1 - 20) */}
                    <div className="bg-white/75 border border-[#6b1a8b]/25 rounded-lg p-2.5 space-y-2">
                      <div className="text-[10px] font-bold uppercase text-[#6b1a8b]">
                        Rasgos de Clase por nivel (Nv. 1, Nv. 2, Nv. 3… aparecerán en la barra de progresión de la ficha)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                        <select
                          value={hbClassFeatInput.level}
                          onChange={e => setHbClassFeatInput(f => ({ ...f, level: parseInt(e.target.value, 10) }))}
                          className="sm:col-span-2 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs font-bold text-[#2c1a0e]"
                        >
                          {Array.from({ length: 20 }, (_, i) => i + 1).map(lv => (
                            <option key={lv} value={lv}>Nv. {lv}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={hbClassFeatInput.name}
                          onChange={e => setHbClassFeatInput(f => ({ ...f, name: e.target.value }))}
                          placeholder="Nombre del rasgo (ej. Rito Carmesí)"
                          className="sm:col-span-4 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                        <input
                          type="text"
                          value={hbClassFeatInput.desc}
                          onChange={e => setHbClassFeatInput(f => ({ ...f, desc: e.target.value }))}
                          placeholder="Descripción breve del rasgo..."
                          className="sm:col-span-4 px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-xs text-[#2c1a0e]"
                        />
                        <button
                          type="button"
                          onClick={handleAddHbClassFeature}
                          disabled={!hbClassFeatInput.name.trim()}
                          className="sm:col-span-2 px-2 py-1 rounded bg-[#6b1a8b] hover:bg-[#4e1266] disabled:opacity-40 text-white text-xs font-bold"
                        >
                          + Añadir
                        </button>
                      </div>
                      {(hbClassDraft.features || []).length > 0 && (
                        <div className="space-y-1 max-h-32 overflow-y-auto custom-scrollbar">
                          {hbClassDraft.features.map((f, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2 text-[11px] bg-[#faf4e8] px-2.5 py-1 rounded border border-[#8b6914]/25">
                              <div className="min-w-0">
                                <span className="font-black text-[#6b1a8b] mr-1.5">Nv.{f.level}</span>
                                <strong className="text-[#2c1a0e]">{f.name}</strong>
                                {f.desc && <span className="text-[#5c3317]"> — {f.desc}</span>}
                              </div>
                              <button
                                type="button"
                                onClick={() => setHbClassDraft(d => ({ ...d, features: d.features.filter((_, i) => i !== idx) }))}
                                className="text-[#7a1c1c] hover:opacity-75 p-0.5"
                              >
                                <i className="ph-bold ph-x text-xs"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Subclasses (Nv. 3+) */}
                    <div className="bg-white/75 border border-[#6b1a8b]/25 rounded-lg p-2.5 space-y-2">
                      <div className="text-[10px] font-bold uppercase text-[#6b1a8b]">
                        Subclases Homebrew (opcional · se eligen a partir de Nv. 3)
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={hbSubclassNameInput}
                          onChange={e => setHbSubclassNameInput(e.target.value)}
                          placeholder="Nombre de subclase (ej. Orden del Espectro)"
                          className="flex-1 px-2.5 py-1 rounded bg-white border border-[#8b6914]/35 text-xs font-bold text-[#2c1a0e]"
                        />
                        <button
                          type="button"
                          onClick={handleAddHbSubclass}
                          disabled={!hbSubclassNameInput.trim()}
                          className="px-3 py-1 rounded bg-[#1a3a6b] hover:bg-[#0f2548] disabled:opacity-40 text-[#f2e0b6] text-xs font-bold"
                        >
                          + Subclase
                        </button>
                      </div>
                      {(hbClassDraft.subclasses || []).map((sc, sIdx) => (
                        <div key={sIdx} className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg p-2 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-cinzel font-bold text-xs text-[#1a3a6b]">{sc.name}</span>
                            <button
                              type="button"
                              onClick={() => setHbClassDraft(d => ({ ...d, subclasses: d.subclasses.filter((_, i) => i !== sIdx) }))}
                              className="text-[10px] text-[#7a1c1c] font-bold hover:underline"
                            >
                              Quitar subclase
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                            <select
                              value={hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.level : 3}
                              onChange={e => setHbSubFeatInput({ subIdx: sIdx, level: parseInt(e.target.value, 10), name: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.name : '', desc: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.desc : '' })}
                              className="sm:col-span-2 px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/30 text-[11px] font-bold text-[#2c1a0e]"
                            >
                              {Array.from({ length: 18 }, (_, i) => i + 3).map(lv => (
                                <option key={lv} value={lv}>Nv. {lv}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.name : ''}
                              onChange={e => setHbSubFeatInput({ subIdx: sIdx, level: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.level : 3, name: e.target.value, desc: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.desc : '' })}
                              placeholder="Rasgo de subclase..."
                              className="sm:col-span-4 px-2 py-0.5 rounded bg-white border border-[#8b6914]/30 text-[11px] font-bold text-[#2c1a0e]"
                            />
                            <input
                              type="text"
                              value={hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.desc : ''}
                              onChange={e => setHbSubFeatInput({ subIdx: sIdx, level: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.level : 3, name: hbSubFeatInput.subIdx === sIdx ? hbSubFeatInput.name : '', desc: e.target.value })}
                              placeholder="Descripción..."
                              className="sm:col-span-4 px-2 py-0.5 rounded bg-white border border-[#8b6914]/30 text-[11px] text-[#2c1a0e]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddHbSubclassFeature(sIdx)}
                              disabled={hbSubFeatInput.subIdx !== sIdx || !hbSubFeatInput.name.trim()}
                              className="sm:col-span-2 px-2 py-0.5 rounded bg-[#1a3a6b] disabled:opacity-40 text-[#f2e0b6] text-[11px] font-bold"
                            >
                              + Rasgo
                            </button>
                          </div>
                          {(sc.features || []).map((sf, fi) => (
                            <div key={fi} className="flex items-center justify-between gap-2 text-[10px] pl-2">
                              <span><strong className="text-[#6b1a8b]">Nv.{sf.level}</strong> <strong>{sf.name}</strong>{sf.desc ? ` — ${sf.desc}` : ''}</span>
                              <button
                                type="button"
                                onClick={() => setHbClassDraft(d => ({
                                  ...d,
                                  subclasses: d.subclasses.map((item, ii) => ii === sIdx ? { ...item, features: item.features.filter((_, jj) => jj !== fi) } : item),
                                }))}
                                className="text-[#7a1c1c]"
                              >
                                ×
                              </button>
                            </div>
                          ))}

                          {/* Subclass Always-Prepared Spells */}
                          <div className="pt-1.5 border-t border-[#8b6914]/20 space-y-1">
                            <div className="text-[9.5px] font-bold uppercase text-[#1a3a6b]">
                              Conjuros de subclase (siempre preparados al alcanzar el nivel)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1">
                              <select
                                value={hbSubSpellInput.subIdx === sIdx ? hbSubSpellInput.level : 3}
                                onChange={e => setHbSubSpellInput({ subIdx: sIdx, level: parseInt(e.target.value, 10), name: hbSubSpellInput.subIdx === sIdx ? hbSubSpellInput.name : '' })}
                                className="sm:col-span-2 px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/30 text-[11px] font-bold text-[#2c1a0e]"
                              >
                                {[1, 2, 3, 5, 7, 9, 11, 13, 15, 17].map(lv => (
                                  <option key={lv} value={lv}>Nv. {lv}</option>
                                ))}
                              </select>
                              <input
                                type="text"
                                list="hb-all-spells-datalist"
                                value={hbSubSpellInput.subIdx === sIdx ? hbSubSpellInput.name : ''}
                                onChange={e => setHbSubSpellInput({ subIdx: sIdx, level: hbSubSpellInput.subIdx === sIdx ? hbSubSpellInput.level : 3, name: e.target.value })}
                                placeholder="Buscar o escribir conjuro (ej. Escudo, Bola de fuego)..."
                                className="sm:col-span-8 px-2 py-0.5 rounded bg-white border border-[#8b6914]/30 text-[11px] text-[#2c1a0e]"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddHbSubclassSpell(sIdx)}
                                disabled={hbSubSpellInput.subIdx !== sIdx || !hbSubSpellInput.name.trim()}
                                className="sm:col-span-2 px-2 py-0.5 rounded bg-[#6b1a8b] disabled:opacity-40 text-white text-[11px] font-bold"
                              >
                                + Conjuro
                              </button>
                            </div>
                            {(sc.spells || []).length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {sc.spells.map((sp, spi) => (
                                  <span
                                    key={spi}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold feat-cat-epic"
                                  >
                                    <span>Nv.{sp.level}: {sp.name}</span>
                                    <button
                                      type="button"
                                      onClick={() => setHbClassDraft(d => ({
                                        ...d,
                                        subclasses: d.subclasses.map((item, ii) => ii === sIdx ? { ...item, spells: (item.spells || []).filter((_, jj) => jj !== spi) } : item),
                                      }))}
                                      className="hover:opacity-70"
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      <datalist id="hb-all-spells-datalist">
                        {allSpellNames.map(spName => <option key={spName} value={spName} />)}
                      </datalist>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5c3317] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hbClassDraft.hasFightingStyle}
                          onChange={e => setHbClassDraft(d => ({ ...d, hasFightingStyle: e.target.checked }))}
                          className="accent-[#6b1a8b]"
                        />
                        Incluye rasgo Estilo de Combate
                      </label>
                      <button
                        type="button"
                        disabled={!hbClassDraft.name.trim()}
                        onClick={handleCreateHomebrewClass}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#6b1a8b] hover:bg-[#4e1266] disabled:opacity-40 text-white transition-colors"
                      >
                        {editingClassId ? 'Guardar cambios' : 'Guardar y elegir clase'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {CHARACTER_CLASSES.map(cls => {
                    const selected = cls === characterClass;
                    const hd = CLASS_HIT_DIE[cls] || 8;
                    const saves = (CLASS_SAVE_PROFS[cls] || []).map(s => STAT_LABELS_ES[s]).join(', ');
                    const spellAb = CLASS_SPELL_ABILITY[cls];
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => handleSelectClass(cls)}
                        className={`text-left p-2.5 rounded-xl border transition-all ${
                          selected
                            ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b] shadow-md'
                            : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/25 hover:border-[#8b6914]/60 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-cinzel font-bold text-xs truncate">{cls}</span>
                          <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                            selected ? 'bg-white/20 text-[#f2c96d]' : 'bg-[#e8d9b8] text-[#7a1c1c]'
                          }`}>
                            d{hd}
                          </span>
                        </div>
                        <div className={`text-[10px] mt-1 ${selected ? 'text-[#f2e0b6]/80' : 'text-[#6b4c2a]'}`}>
                          Salv: {saves}
                          {spellAb ? ` · Magia: ${STAT_LABELS_ES[spellAb]}` : ''}
                        </div>
                      </button>
                    );
                  })}

                  {/* Homebrew Classes */}
                  {homebrewClasses.map(hc => {
                    const selected = hc.name === characterClass;
                    const saves = (hc.saveProfs || []).map(s => STAT_LABELS_ES[s]).join(', ');
                    return (
                      <div
                        key={hc.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectClass(hc.name)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectClass(hc.name); } }}
                        className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#6b1a8b] text-white border-[#6b1a8b] shadow-md'
                            : 'bg-[#f7effc] text-[#2c1a0e] border-[#6b1a8b]/35 hover:border-[#6b1a8b]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-cinzel font-bold text-xs truncate">{hc.name}</span>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                              selected ? 'bg-white/20 text-[#f2c96d]' : 'bg-[#6b1a8b]/15 text-[#6b1a8b]'
                            }`}>
                              d{hc.hitDie}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleEditHomebrewClass(hc, e)}
                              className={`p-0.5 rounded ${selected ? 'text-white/75 hover:text-white' : 'text-[#a08060] hover:text-[#6b1a8b]'}`}
                              title="Editar clase Homebrew"
                            >
                              <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteHomebrewClass(hc.name, e)}
                              className={`p-0.5 rounded ${selected ? 'text-white/75 hover:text-white' : 'text-[#a08060] hover:text-[#7a1c1c]'}`}
                              title="Eliminar clase Homebrew"
                            >
                              <i className="ph-bold ph-trash text-[11px]"></i>
                            </button>
                          </div>
                        </div>
                        <div className={`text-[10px] mt-1 ${selected ? 'text-white/85' : 'text-[#6b1a8b]'}`}>
                          HB · Salv: {saves}
                          {hc.spellAbility ? ` · ${STAT_LABELS_ES[hc.spellAbility]}` : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected class details + Subclass */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs text-[#2c1a0e]">
                  <div className="font-cinzel font-bold text-sm text-[#1a3a6b] flex items-center gap-2">
                    <span>{characterClass} · Dado de Golpe d{hitDie}</span>
                    {activeHomebrewClass && (
                      <span className="text-[9px] font-sans uppercase px-1.5 py-0.5 rounded bg-[#6b1a8b]/15 text-[#6b1a8b]">
                        Homebrew
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#5c3317]">
                    <strong>Armaduras:</strong> {classArmorProfs.join(', ') || 'Ninguna'}
                  </div>
                  <div className="text-[11px] text-[#5c3317]">
                    <strong>Armas:</strong> {classWeaponProfs.join(', ') || 'Armas simples'}
                  </div>
                </div>

                {level >= SUBCLASS_UNLOCK_LEVEL ? (
                  <div className="sm:w-64">
                    <label className="block text-[10px] font-cinzel font-bold uppercase text-[#5c3317] mb-1">
                      Subclase (desbloqueada en Nv. {SUBCLASS_UNLOCK_LEVEL})
                    </label>
                    {activeHomebrewClass ? (
                      (activeHomebrewClass.subclasses || []).length > 0 ? (
                        <select
                          value={subclass}
                          onChange={e => setSubclass(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-bold text-[#2c1a0e]"
                        >
                          <option value="">— Elegir subclase Homebrew —</option>
                          {activeHomebrewClass.subclasses.map(sc => (
                            <option key={sc.name} value={sc.name}>{sc.name}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={subclass}
                          onChange={e => setSubclass(e.target.value)}
                          placeholder="Escribe subclase Homebrew..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-bold text-[#2c1a0e]"
                        />
                      )
                    ) : (
                      <select
                        value={subclass}
                        onChange={e => setSubclass(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:ring-2 focus:ring-[#1a3a6b]"
                      >
                        <option value="">— Elegir subclase —</option>
                        {(SUBCLASSES[characterClass] || []).map(sub => {
                          const src = SUBCLASS_SOURCES[characterClass]?.[sub];
                          return (
                            <option key={sub} value={sub}>
                              {sub}{src ? ` (${src})` : ''}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                ) : (
                  <div className="text-[11px] text-[#8b6914] italic bg-[#f0e6cc] px-3 py-1.5 rounded-lg border border-[#8b6914]/25">
                    La subclase se elige a partir de Nivel {SUBCLASS_UNLOCK_LEVEL}.
                  </div>
                )}
              </div>

              {/* Fighting Style selector (native for Fighter Nv.1+, Paladin/Ranger Nv.2+, Swords Bard Nv.3+) */}
              {(hasFightingStyle || fightingStyleUnlockLv) && (
                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e] flex items-center gap-1.5">
                      <i className="ph-bold ph-medal text-sm text-[#8b6914]"></i>
                      Estilo de Combate (Rasgo de Clase)
                    </h4>
                    {hasFightingStyle ? (
                      <span className="text-[10px] text-[#1a5c2a] font-semibold">
                        Se aplica automáticamente a tus armas y ficha (sin duplicar en Dotes)
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#8b6914] italic">
                        {characterClass} desbloquea Estilo de Combate en Nivel {fightingStyleUnlockLv}
                      </span>
                    )}
                  </div>

                  {hasFightingStyle && (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {FIGHTING_STYLES.map(st => {
                          const active = fightingStyleId === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setFightingStyleId(st.id)}
                              title={st.desc}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                                active
                                  ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a] shadow-sm'
                                  : 'bg-white text-[#5c3317] border-[#8b6914]/30 hover:border-[#1a5c2a]'
                              }`}
                            >
                              {active && <i className="ph-bold ph-check text-[10px]"></i>}
                              <span>{st.label}</span>
                              <span className={`text-[10px] font-mono ${active ? 'text-[#c8f0b0]' : 'text-[#8b6914]'}`}>
                                {st.shortBonus}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {selectedFightingStyleObj && (
                        <p className="text-[11px] text-[#5c3317] bg-white/75 px-3 py-1.5 rounded-lg border border-[#8b6914]/20">
                          <strong>{selectedFightingStyleObj.label}:</strong> {selectedFightingStyleObj.desc}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

            </div>
          )}

          {/* ═══════════════ STEP 3: TRASFONDO, HABILIDADES Y DOTES ═══════════════ */}
          {step === 3 && (
            <div className="space-y-5">
              {/* Background grid */}
              <div>
                <h3 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e] mb-2">
                  Elige tu Trasfondo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {BACKGROUNDS.map(bg => {
                    const selected = bg.id === backgroundId;
                    const bgSkills = (BACKGROUND_SKILL_PROFS[bg.id] || [])
                      .map(k => SKILLS.find(s => s.key === k)?.label || k)
                      .join(', ');
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => handleSelectBackground(bg.id)}
                        className={`text-left p-2.5 rounded-xl border transition-all ${
                          selected
                            ? 'bg-[#1a3a6b]/10 border-[#1a3a6b] ring-2 ring-[#1a3a6b]/30 shadow-sm'
                            : 'bg-[#faf4e8] border-[#8b6914]/25 hover:border-[#8b6914]/60 hover:bg-white'
                        }`}
                      >
                        <div className="font-cinzel font-bold text-xs text-[#2c1a0e]">{bg.name}</div>
                        <div className="text-[10px] font-semibold text-[#1a5c2a] mt-0.5">{bgSkills}</div>
                        <p className="text-[10px] text-[#6b4c2a] mt-1 line-clamp-2">{bg.description}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Origin Ability Score Bonuses (D&D 2024: Background only) */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e]">
                      Bonificadores de Atributo del Trasfondo (D&amp;D 2024)
                    </h4>
                    <p className="text-[11px] text-[#6b4c2a]">
                      Elige <strong>+2 / +1</strong> o <strong>+1 / +1 / +1</strong>. Atributos oficiales de <strong>{bgData.name}</strong>:{' '}
                      <span className="font-bold text-[#1a3a6b]">
                        {(bgData.abilities2024 || ['str', 'dex', 'con']).map(k => STAT_LABELS_ES[k]).join(', ')}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5c3317] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={freeOriginStats}
                        onChange={e => setFreeOriginStats(e.target.checked)}
                        className="accent-[#1a3a6b]"
                      />
                      Elegir cualquiera
                    </label>
                    <div className="flex items-center gap-1 bg-[#e8d9b8] p-1 rounded-lg">
                      {[
                        { id: '2-1', label: '+2 / +1' },
                        { id: '1-1-1', label: '+1 / +1 / +1' },
                      ].map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setBonusScheme(opt.id);
                            if (opt.id === '1-1-1' && !freeOriginStats && bgData?.abilities2024?.length === 3) {
                              setOriginBonusTriple([...bgData.abilities2024]);
                            }
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                            bonusScheme === opt.id
                              ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                              : 'text-[#5c3317] hover:bg-[#faf4e8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {bonusScheme === '2-1' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-[#8b6914]/30">
                      <span className="text-xs font-black text-[#1a5c2a] bg-[#1a5c2a]/15 px-2 py-0.5 rounded">+2</span>
                      <select
                        value={originBonusPlus2}
                        onChange={e => {
                          const v = e.target.value;
                          setOriginBonusPlus2(v);
                          if (v === originBonusPlus1) {
                            setOriginBonusPlus1(allowedOriginStatKeys.find(k => k !== v) || 'con');
                          }
                        }}
                        className="flex-1 text-xs font-bold text-[#2c1a0e] bg-transparent focus:outline-none"
                      >
                        {allowedOriginStatKeys.map(k => (
                          <option key={k} value={k}>{STAT_FULL_ES[k]} ({STAT_LABELS_ES[k]})</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-[#8b6914]/30">
                      <span className="text-xs font-black text-[#1a3a6b] bg-[#1a3a6b]/15 px-2 py-0.5 rounded">+1</span>
                      <select
                        value={originBonusPlus1}
                        onChange={e => setOriginBonusPlus1(e.target.value)}
                        className="flex-1 text-xs font-bold text-[#2c1a0e] bg-transparent focus:outline-none"
                      >
                        {allowedOriginStatKeys.filter(k => k !== originBonusPlus2).map(k => (
                          <option key={k} value={k}>{STAT_FULL_ES[k]} ({STAT_LABELS_ES[k]})</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {bonusScheme === '1-1-1' && (
                  <div className="flex flex-wrap gap-2">
                    {allowedOriginStatKeys.map(k => {
                      const active = originBonusTriple.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            if (!freeOriginStats && allowedOriginStatKeys.length === 3) return;
                            setOriginBonusTriple(prev => {
                              if (prev.includes(k)) return prev.filter(x => x !== k);
                              if (prev.length >= 3) return [...prev.slice(1), k];
                              return [...prev, k];
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                            active
                              ? 'bg-[#1a5c2a] text-white border-[#1a5c2a]'
                              : 'bg-white text-[#5c3317] border-[#8b6914]/30 hover:border-[#1a5c2a]'
                          }`}
                        >
                          {STAT_LABELS_ES[k]} {active ? '+1' : ''}
                        </button>
                      );
                    })}
                    <span className="self-center text-[11px] text-[#6b4c2a] ml-1">
                      ({originBonusTriple.length}/3 · {freeOriginStats ? 'libre' : `3 atributos de ${bgData.name}`})
                    </span>
                  </div>
                )}
              </div>

              {/* Skill Proficiencies (Background + Species fixed + Class picks) */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e]">
                      Competencias de Habilidad ({classSkills.length} / {maxClassSkills} de {characterClass})
                    </h4>
                    <p className="text-[11px] text-[#6b4c2a]">
                      Las habilidades de tu Trasfondo (<strong>{bgData.name}</strong>) y Especie ya están marcadas en verde y no consumen cupo de clase.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5c3317] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={unlockAllSkills}
                      onChange={e => setUnlockAllSkills(e.target.checked)}
                      className="accent-[#1a3a6b]"
                    />
                    Permitir cualquiera
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SKILLS.map(sk => {
                    const fromRace = fixedRaceSkills.has(sk.key);
                    const fromBg = fixedBgSkills.has(sk.key);
                    const isFixed = fromRace || fromBg;
                    const inPool = unlockAllSkills || classSkillPool.includes(sk.key);
                    const picked = classSkills.includes(sk.key);
                    const disabled = isFixed || (!picked && (!inPool || classSkills.length >= maxClassSkills));

                    return (
                      <button
                        key={sk.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggleClassSkill(sk.key)}
                        className={`flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${
                          isFixed
                            ? 'bg-[#1a5c2a]/12 border-[#1a5c2a]/40 text-[#1a5c2a] cursor-default'
                            : picked
                              ? 'bg-[#1a3a6b] border-[#1a3a6b] text-[#f2e0b6] font-bold shadow-sm'
                              : inPool
                                ? 'bg-white border-[#8b6914]/30 text-[#2c1a0e] hover:border-[#1a3a6b]'
                                : 'bg-[#f0e6cc]/50 border-[#8b6914]/15 text-[#9a8060] opacity-50 cursor-not-allowed'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          <i className={`ph-bold ${isFixed || picked ? 'ph-check-circle' : 'ph-circle'} text-xs`}></i>
                          {sk.label}
                        </span>
                        <span className={`text-[9px] font-bold uppercase px-1 rounded ${
                          isFixed
                            ? 'bg-[#1a5c2a]/20 text-[#1a5c2a]'
                            : picked
                              ? 'bg-white/20 text-[#f2e0b6]'
                              : 'text-[#8b6914]'
                        }`}>
                          {fromRace ? 'Esp' : fromBg ? 'Trasf' : STAT_LABELS_ES[sk.ability]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Origin Feats + Level 4+ Feats */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 space-y-3">
                <h4 className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#2c1a0e]">
                  Dotes (Feats) de Origen y Nivel
                </h4>

                {/* Background Origin Feat */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-lg border border-[#1a5c2a]/35">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]">
                        Dote de Origen · {bgData.name}
                      </span>
                      <span className="font-cinzel font-bold text-sm text-[#2c1a0e]">
                        {originFeatObj?.name || 'Sin seleccionar'}
                      </span>
                    </div>
                    {originFeatObj && (
                      <p className="text-[11px] text-[#5c3317] mt-1">{originFeatObj.summary}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeatPickerTarget('origin')}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#12421e] text-white transition-colors flex items-center gap-1"
                  >
                    <i className="ph-bold ph-swap text-xs"></i>
                    Cambiar
                  </button>
                </div>

                {/* Human / Homebrew Versatile bonus Origin Feat */}
                {hasBonusOriginFeat && (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-lg border border-[#1a3a6b]/35">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#1a3a6b]/15 text-[#1a3a6b]">
                          Dote Extra · {raceData.name} Versátil
                        </span>
                        <span className="font-cinzel font-bold text-sm text-[#2c1a0e]">
                          {humanFeatObj?.name || 'Sin seleccionar'}
                        </span>
                      </div>
                      {humanFeatObj && (
                        <p className="text-[11px] text-[#5c3317] mt-1">{humanFeatObj.summary}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeatPickerTarget('human')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex items-center gap-1"
                    >
                      <i className="ph-bold ph-swap text-xs"></i>
                      Cambiar
                    </button>
                  </div>
                )}

                {/* ASI / Feats unlocked at Level 4+ */}
                {asiMilestones.length > 0 && (
                  <div className="pt-2 border-t border-[#8b6914]/20 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#5c3317]">
                        Hitos de Nivel {asiMilestones.join(', ')} ({extraFeats.length}/{asiMilestones.length} dotes elegidas)
                      </span>
                      <button
                        type="button"
                        onClick={() => setFeatPickerTarget('extra')}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#6b1a8b] hover:bg-[#4e1266] text-white transition-colors flex items-center gap-1"
                      >
                        <i className="ph-bold ph-plus text-xs"></i>
                        Añadir Dote Nv. 4+
                      </button>
                    </div>
                    {extraFeats.map(ef => (
                      <div key={ef.id} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-[#8b6914]/25 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-[#2c1a0e]">{ef.name}</span>
                          <span className="text-[10px] text-[#8b6914] ml-2">Nv. {ef.levelTaken}</span>
                          {ef.asiApplied && (
                            <span className="ml-2 text-[10px] font-bold text-[#1a5c2a]">
                              ({Object.entries(ef.asiApplied).map(([k, v]) => `+${v} ${STAT_LABELS_ES[k]}`).join(', ')})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setExtraFeats(prev => prev.filter(x => x.id !== ef.id))}
                          className="text-[#7a1c1c] hover:bg-[#7a1c1c]/10 p-1 rounded"
                          title="Quitar dote"
                        >
                          <i className="ph-bold ph-trash text-xs"></i>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════════ STEP 4: ATRIBUTOS (4 MÉTODOS) ═══════════════ */}
          {step === 4 && (
            <div className="space-y-4">
              {/* Method selector tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'pointbuy', label: 'Compra de Puntos (27)', icon: 'ph-scales' },
                    { id: 'roll',     label: 'Lanzar 4d6 (descarta menor)', icon: 'ph-dice-six' },
                    { id: 'standard', label: 'Matriz Estándar', icon: 'ph-list-numbers' },
                    { id: 'manual',   label: 'Manual', icon: 'ph-pencil-simple' },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setStatMethod(m.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        statMethod === m.id
                          ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b] shadow-sm'
                          : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/30 hover:bg-white'
                      }`}
                    >
                      <i className={`ph-bold ${m.icon} text-sm`}></i>
                      {m.label}
                    </button>
                  ))}
                </div>

                {statMethod !== 'manual' && (
                  <button
                    type="button"
                    onClick={applyOptimalStatsForClass}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#8b6914] hover:bg-[#6e520e] text-[#faf4e8] transition-colors shadow-sm"
                    title={`Asigna automáticamente los mejores valores según ${characterClass}`}
                  >
                    <i className="ph-bold ph-magic-wand text-xs"></i>
                    Auto-asignar para {characterClass}
                  </button>
                )}
              </div>

              {/* Method-specific controls */}
              {statMethod === 'pointbuy' && (
                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#2c1a0e]">Puntos disponibles:</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                      pointBuyRemaining === 0
                        ? 'bg-[#1a5c2a] text-white'
                        : pointBuyRemaining > 0
                          ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                          : 'bg-[#7a1c1c] text-white'
                    }`}>
                      {pointBuyRemaining} / {POINT_BUY_BUDGET}
                    </span>
                    <span className="text-[11px] text-[#6b4c2a] hidden sm:inline">
                      (Rango base 8–15 · subir a 14 o 15 cuesta 2 pts)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPointBuyStats({ str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })}
                    className="text-[11px] font-bold text-[#7a1c1c] hover:underline"
                  >
                    Reiniciar todos a 8
                  </button>
                </div>
              )}

              {statMethod === 'roll' && (
                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#2c1a0e]">
                      Resultados de 4d6 (el dado menor tachado se descarta):
                    </span>
                    <button
                      type="button"
                      onClick={rerollAll4d6}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] shadow-sm transition-colors"
                    >
                      <i className="ph-bold ph-dice-five text-sm"></i>
                      Tirar los 6 de nuevo
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {rolledPool.map((item, idx) => (
                      <div key={idx} className="bg-white border border-[#8b6914]/30 rounded-lg p-2 text-center relative">
                        <div className="text-[10px] font-bold text-[#8b6914]">Tirada #{idx + 1}</div>
                        <div className="text-xl font-black text-[#1a3a6b] leading-tight">{item.total}</div>
                        <div className="flex items-center justify-center gap-1 mt-1 text-[10px] font-mono">
                          {item.rolls.map((d, di) => (
                            <span
                              key={di}
                              className={di === item.droppedIdx ? 'line-through text-[#a08060] opacity-55' : 'font-bold text-[#2c1a0e]'}
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => rerollSingle4d6(idx)}
                          className="mt-1 text-[9px] font-bold text-[#6b4c2a] hover:text-[#7a1c1c]"
                          title="Volver a tirar solo esta ranura"
                        >
                          ↻ repetir
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {statMethod === 'standard' && (
                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#5c3317]">
                    Asigna cada valor de la Matriz Estándar a un atributo:
                  </span>
                  <div className="flex gap-1.5">
                    {STANDARD_ARRAY.map(v => (
                      <span key={v} className="px-2 py-0.5 rounded bg-white border border-[#8b6914]/35 font-black text-[#1a3a6b]">
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* 6 Ability Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {STAT_KEYS.map(k => {
                  const baseVal = baseStats[k] ?? 10;
                  const bonusVal = (originBonuses[k] || 0) + (featBonuses[k] || 0);
                  const totalVal = finalStats[k];
                  const mod = finalMods[k];
                  const nextCost = POINT_BUY_COSTS[baseVal + 1] !== undefined
                    ? POINT_BUY_COSTS[baseVal + 1] - POINT_BUY_COSTS[baseVal]
                    : null;

                  return (
                    <div
                      key={k}
                      className="bg-[#faf4e8] border border-[#8b6914]/40 rounded-xl p-3 flex flex-col items-center text-center shadow-sm"
                    >
                      <span className="font-cinzel font-black text-xs text-[#5c3317] tracking-wider">
                        {STAT_LABELS_ES[k]}
                      </span>
                      <span className="text-[10px] text-[#8b6914] mb-1.5">{STAT_FULL_ES[k]}</span>

                      {/* Final Score + Mod */}
                      <div className="w-14 h-14 rounded-full bg-white border-2 border-[#1a3a6b] flex flex-col items-center justify-center shadow-inner">
                        <span className="text-lg font-black text-[#1a3a6b] leading-none">{totalVal}</span>
                        <span className={`text-[11px] font-bold leading-none mt-0.5 ${mod >= 0 ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                          {fmtMod(mod)}
                        </span>
                      </div>

                      {/* Breakdown */}
                      <div className="text-[10px] text-[#6b4c2a] mt-1.5 mb-2 min-h-[14px]">
                        Base {baseVal}
                        {(originBonuses[k] || 0) > 0 && (
                          <span className="font-bold text-[#1a5c2a]" title={`Bono de Trasfondo (${bgData.name})`}>
                            {' '}+{originBonuses[k]} Trasf
                          </span>
                        )}
                        {(featBonuses[k] || 0) > 0 && (
                          <span className="font-bold text-[#6b1a8b]" title="Bono de Dote">
                            {' '}+{featBonuses[k]} Dote
                          </span>
                        )}
                      </div>

                      {/* Method input */}
                      {statMethod === 'pointbuy' && (
                        <div className="flex items-center gap-1.5 w-full justify-center">
                          <button
                            type="button"
                            disabled={baseVal <= 8}
                            onClick={() => adjustPointBuy(k, -1)}
                            className="w-7 h-7 rounded-lg bg-white border border-[#8b6914]/40 font-black text-[#7a1c1c] disabled:opacity-35 hover:bg-[#e8d9b8]"
                          >
                            −
                          </button>
                          <span className="text-xs font-bold w-6 text-center">{baseVal}</span>
                          <button
                            type="button"
                            disabled={baseVal >= 15 || (nextCost !== null && nextCost > pointBuyRemaining)}
                            onClick={() => adjustPointBuy(k, 1)}
                            className="w-7 h-7 rounded-lg bg-white border border-[#8b6914]/40 font-black text-[#1a5c2a] disabled:opacity-35 hover:bg-[#e8d9b8]"
                            title={nextCost ? `Subir cuesta ${nextCost} pt${nextCost > 1 ? 's' : ''}` : 'Máximo (15)'}
                          >
                            +
                          </button>
                        </div>
                      )}

                      {statMethod === 'standard' && (
                        <select
                          value={standardAssign[k]}
                          onChange={e => assignPoolSlot(k, parseInt(e.target.value, 10), true)}
                          className="w-full px-1.5 py-1 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-bold text-center text-[#2c1a0e]"
                        >
                          {STANDARD_ARRAY.map((val, idx) => (
                            <option key={idx} value={idx}>{val}</option>
                          ))}
                        </select>
                      )}

                      {statMethod === 'roll' && (
                        <select
                          value={rolledAssign[k]}
                          onChange={e => assignPoolSlot(k, parseInt(e.target.value, 10), false)}
                          className="w-full px-1.5 py-1 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-bold text-center text-[#2c1a0e]"
                        >
                          {rolledPool.map((item, idx) => (
                            <option key={idx} value={idx}>#{idx + 1}: {item.total}</option>
                          ))}
                        </select>
                      )}

                      {statMethod === 'manual' && (
                        <input
                          type="number"
                          min={3}
                          max={20}
                          value={manualStats[k]}
                          onChange={e => {
                            userEditedStatsRef.current = true;
                            setManualStats(prev => ({
                              ...prev,
                              [k]: Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1)),
                            }));
                          }}
                          className="w-16 px-2 py-1 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-black text-center text-[#2c1a0e]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ═══════════════ STEP 5: EQUIPO Y RESUMEN ═══════════════ */}
          {step === 5 && (
            <div className="space-y-4">
              {/* Combat numbers (editable overrides) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3.5">
                  <label className="block text-[10px] font-cinzel font-bold uppercase text-[#7a1c1c] mb-1">
                    PG Máximos (Auto: {computedHp})
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={hpOverride}
                    onChange={e => setHpOverride(e.target.value)}
                    placeholder={String(computedHp)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-base font-black text-[#7a1c1c]"
                  />
                  <p className="text-[10px] text-[#6b4c2a] mt-1">
                    d{hitDie} + CON ({fmtMod(finalMods.con)}) × Nv.{level}
                    {hasToughFeat ? ` + ${level * 2} (Duro)` : ''}
                    {raceHpPerLevel > 0 ? ` + ${raceHpPerLevel * level} (${raceData.name})` : ''}
                  </p>
                </div>

                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3.5">
                  <label className="block text-[10px] font-cinzel font-bold uppercase text-[#1a3a6b] mb-1">
                    Clase de Armadura (Auto: {computedAc})
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={acOverride}
                    onChange={e => setAcOverride(e.target.value)}
                    placeholder={String(computedAc)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-base font-black text-[#1a3a6b]"
                  />
                  <p className="text-[10px] text-[#6b4c2a] mt-1">
                    Iniciativa estimada: <strong>{fmtMod(computedInit)}</strong>
                    {hasAlertFeat ? ' (incl. Alerta)' : ''}
                    {hasDefenseStyle ? ' · +1 CA (Defensa)' : ''}
                  </p>
                </div>

                <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-3.5">
                  <label className="block text-[10px] font-cinzel font-bold uppercase text-[#8b6914] mb-1">
                    Oro Inicial (po)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={goldOverride}
                    onChange={e => setGoldOverride(e.target.value)}
                    placeholder={String(includeStarterPack ? starterPack.gold : 0)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-base font-black text-[#8b6914]"
                  />
                  <p className="text-[10px] text-[#6b4c2a] mt-1">
                    Velocidad: <strong>{raceData.speed} pies</strong> · BC <strong>+{profBonus}</strong>
                  </p>
                </div>
              </div>

              {/* Starter Pack Toggle */}
              <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeStarterPack}
                    onChange={e => setIncludeStarterPack(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-[#1a3a6b]"
                  />
                  <div className="flex-1">
                    <div className="font-cinzel font-bold text-xs text-[#2c1a0e]">
                      Incluir equipo y armas iniciales de {characterClass}
                    </div>
                    <div className="text-[11px] text-[#5c3317] mt-1">
                      <strong>Armas:</strong> {(starterPack.weapons || []).map(w => `${w.name} (${w.dmg})`).join(', ') || 'Ninguna'}
                    </div>
                    <div className="text-[11px] text-[#5c3317] mt-0.5">
                      <strong>Equipo:</strong> {(starterPack.items || []).join(', ') || 'Ninguno'}
                    </div>
                  </div>
                </label>
              </div>

              {/* Full Summary Card */}
              <div className="bg-white border-2 border-[#1a3a6b]/35 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#8b6914]/20">
                  <div>
                    <h3 className="font-cinzel font-black text-lg text-[#1a3a6b]">
                      {name.trim() || <span className="text-[#7a1c1c]">(Falta nombre en Paso 1)</span>}
                    </h3>
                    <p className="text-xs text-[#5c3317]">
                      {raceData.name} · {characterClass} Nv. {level}
                      {level >= SUBCLASS_UNLOCK_LEVEL && subclass ? ` (${subclass})` : ''} · {bgData.name}
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs font-black">
                    <span className="px-2.5 py-1 rounded-lg bg-[#7a1c1c]/10 text-[#7a1c1c]">♥ {resolvedHp}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#1a3a6b]/10 text-[#1a3a6b]">🛡 {resolvedAc}</span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#8b6914]/15 text-[#5c3317]">⚡ {raceData.speed} ft</span>
                  </div>
                </div>

                {/* Stats strip */}
                <div className="grid grid-cols-6 gap-1.5 text-center">
                  {STAT_KEYS.map(k => (
                    <div key={k} className="bg-[#faf4e8] rounded-lg py-1.5 border border-[#8b6914]/25">
                      <div className="text-[9px] font-bold text-[#8b6914]">{STAT_LABELS_ES[k]}</div>
                      <div className="text-sm font-black text-[#2c1a0e]">{finalStats[k]}</div>
                      <div className="text-[10px] font-bold text-[#1a3a6b]">{fmtMod(finalMods[k])}</div>
                    </div>
                  ))}
                </div>

                {/* Skills & Feats summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                  <div>
                    <div className="font-cinzel font-bold text-[10px] uppercase text-[#8b6914] mb-1">
                      Habilidades Competentes
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[...new Set([...fixedRaceSkills, ...fixedBgSkills, ...classSkills])].map(skKey => {
                        const label = SKILLS.find(s => s.key === skKey)?.label || skKey;
                        return (
                          <span key={skKey} className="px-2 py-0.5 rounded bg-[#1a3a6b]/10 text-[#1a3a6b] text-[11px] font-semibold">
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="font-cinzel font-bold text-[10px] uppercase text-[#8b6914] mb-1">
                      Dotes ({allSelectedFeats.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {selectedFightingStyleObj && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                          Estilo: {selectedFightingStyleObj.label} ({selectedFightingStyleObj.shortBonus})
                        </span>
                      )}
                      {allSelectedFeats.map(f => {
                        const cat = FEAT_CATEGORIES[f.category] || FEAT_CATEGORIES.origin;
                        return (
                          <span
                            key={f.id}
                            className={`px-2 py-0.5 rounded text-[11px] font-bold feat-cat-${f.category || 'origin'}`}
                          >
                            {f.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ── Footer Navigation ── */}
        <div className="px-4 sm:px-6 py-3 bg-[#e8d9b8] border-t border-[#8b6914]/35 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep(s => s - 1) : onClose?.())}
            className="px-3.5 py-2 rounded-lg text-xs font-bold text-[#5c3317] hover:bg-[#dcc69c] transition-colors flex items-center gap-1.5"
          >
            <i className={`ph-bold ${step > 1 ? 'ph-arrow-left' : 'ph-x'} text-sm`}></i>
            {step > 1 ? 'Anterior' : 'Cancelar'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExportSheetOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#3b2a1c] hover:bg-[#523926] border border-[#8b6914]/60 text-[#f2e0b6] shadow-sm transition-colors flex items-center gap-1.5"
              title="Exportar / imprimir hoja de personaje (Carta / A4)"
            >
              <i className="ph-bold ph-file-pdf text-sm text-[#d4a84b]"></i>
              Exportar PDF
            </button>
            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep(s => Math.min(5, s + 1))}
                className="px-5 py-2 rounded-lg text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] shadow-sm transition-colors flex items-center gap-1.5"
              >
                Siguiente
                <i className="ph-bold ph-arrow-right text-sm"></i>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canCreate}
                onClick={handleSubmit}
                className="px-5 py-2 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#12421e] disabled:opacity-45 text-white shadow-md transition-colors flex items-center gap-1.5"
              >
                <i className="ph-bold ph-check-circle text-sm"></i>
                Crear Personaje
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sub-modal for Origin / Human / Level 4+ Feats */}
      {featPickerTarget && (
        <FeatPickerModal
          creature={previewCreature}
          restrictCategory={featPickerTarget === 'extra' ? null : 'origin'}
          initialCategory={featPickerTarget === 'extra' ? 'general' : 'origin'}
          title={
            featPickerTarget === 'origin'
              ? `Dote de Origen (${bgData.name})`
              : featPickerTarget === 'human'
                ? 'Dote de Origen adicional (Humano Versátil)'
                : 'Elegir Dote por Nivel'
          }
          subtitle="Solo las dotes cuyos prerrequisitos cumple tu personaje aparecen desbloqueadas."
          onSelect={handleFeatPicked}
          onClose={() => setFeatPickerTarget(null)}
        />
      )}

      {exportSheetOpen && (
        <Suspense fallback={null}>
          <CharacterSheetExportModal
            creature={exportDraftCreature}
            onClose={() => setExportSheetOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}

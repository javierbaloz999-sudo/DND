import {
  // Weapons
  GiBroadsword,
  GiBowArrow,
  GiCrossbow,
  GiSlingshot,
  GiPlainDagger,
  GiBattleAxe,
  GiWarhammer,
  GiMaceHead,
  GiFlail,
  GiSpearHook,
  GiWizardStaff,
  GiWhip,
  GiFist,
  // Tactical actions
  GiPush,
  GiJumpAcross,
  GiShakingHands,
  GiSprint,
  GiHoodedFigure,
  GiDodge,
  GiSparkles,
  // Spells (Game-Icons.net, CC-BY 3.0)
  GiHeartPlus,
  GiHealing,
  GiAnkh,
  GiAngelWings,
  GiPrayer,
  GiCometSpark,
  GiLaserBlast,
  GiRuneSword,
  GiSwordWound,
  GiStarSwirl,
  GiSunbeams,
  GiFireRay,
  GiExplosionRays,
  GiFireball,
  GiTemplarShield,
  GiMagicShield,
  GiCancel,
  GiPentacle,
  GiSpiderWeb,
  GiEnergyShield,
  GiAllSeeingEye,
  GiScrollUnfurled,
  GiEvilEyes,
  GiTargeted,
  GiLightningBranches,
  GiGrab,
  GiFloatingTentacles,
  GiSonicBoom,
  GiIceBolt,
  GiAcidBlob,
  GiPoisonGas,
  GiDeathSkull,
  GiPsychicWaves,
  GiSleepy,
  GiHearts,
  GiInvisible,
  GiMirrorMirror,
  GiSmokeBomb,
  GiWingfoot,
  GiTornado,
  GiThornyVine,
  GiOakLeaf,
  GiPawPrint,
  GiFallingRocks,
  GiWaveCrest,
  GiMagicPortal,
} from 'react-icons/gi';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const SPELL_ICON_SPECS = {
  'heal-word': {
    key: 'heal-word',
    Icon: GiHeartPlus,
    color: '#34d399',
    bg: 'radial-gradient(circle at 35% 30%, rgba(16,185,129,0.34), rgba(6,38,26,0.92))',
    glow: 'rgba(52,211,153,0.55)',
  },
  'heal-holy': {
    key: 'heal-holy',
    Icon: GiAnkh,
    color: '#fde047',
    bg: 'radial-gradient(circle at 35% 30%, rgba(234,179,8,0.36), rgba(42,26,4,0.92))',
    glow: 'rgba(253,224,71,0.55)',
  },
  heal: {
    key: 'heal',
    Icon: GiHealing,
    color: '#4ade80',
    bg: 'radial-gradient(circle at 35% 30%, rgba(34,197,94,0.32), rgba(7,35,18,0.92))',
    glow: 'rgba(74,222,128,0.55)',
  },
  bless: {
    key: 'bless',
    Icon: GiAngelWings,
    color: '#fcd34d',
    bg: 'radial-gradient(circle at 35% 30%, rgba(245,158,11,0.34), rgba(40,24,6,0.92))',
    glow: 'rgba(252,211,77,0.55)',
  },
  guidance: {
    key: 'guidance',
    Icon: GiPrayer,
    color: '#fde68a',
    bg: 'radial-gradient(circle at 35% 30%, rgba(217,119,6,0.30), rgba(38,24,7,0.92))',
    glow: 'rgba(253,230,138,0.5)',
  },
  'magic-missile': {
    key: 'magic-missile',
    Icon: GiCometSpark,
    color: '#e879f9',
    bg: 'radial-gradient(circle at 35% 30%, rgba(192,38,211,0.34), rgba(34,8,44,0.92))',
    glow: 'rgba(232,121,249,0.55)',
  },
  eldritch: {
    key: 'eldritch',
    Icon: GiLaserBlast,
    color: '#c084fc',
    bg: 'radial-gradient(circle at 35% 30%, rgba(147,51,234,0.36), rgba(28,10,46,0.92))',
    glow: 'rgba(192,132,252,0.55)',
  },
  'enchant-weapon': {
    key: 'enchant-weapon',
    Icon: GiRuneSword,
    color: '#fb923c',
    bg: 'radial-gradient(circle at 35% 30%, rgba(234,88,12,0.34), rgba(42,16,6,0.92))',
    glow: 'rgba(251,146,60,0.55)',
  },
  smite: {
    key: 'smite',
    Icon: GiSwordWound,
    color: '#fbbf24',
    bg: 'radial-gradient(circle at 35% 30%, rgba(217,119,6,0.36), rgba(44,20,4,0.92))',
    glow: 'rgba(251,191,36,0.55)',
  },
  radiant: {
    key: 'radiant',
    Icon: GiSunbeams,
    color: '#fef08a',
    bg: 'radial-gradient(circle at 35% 30%, rgba(250,204,21,0.34), rgba(46,32,6,0.92))',
    glow: 'rgba(254,240,138,0.6)',
  },
  'fire-beam': {
    key: 'fire-beam',
    Icon: GiFireRay,
    color: '#fb923c',
    bg: 'radial-gradient(circle at 35% 30%, rgba(234,88,12,0.36), rgba(48,14,6,0.92))',
    glow: 'rgba(251,146,60,0.58)',
  },
  explosion: {
    key: 'explosion',
    Icon: GiExplosionRays,
    color: '#f97316',
    bg: 'radial-gradient(circle at 35% 30%, rgba(220,38,38,0.36), rgba(46,12,6,0.92))',
    glow: 'rgba(249,115,22,0.58)',
  },
  fireball: {
    key: 'fireball',
    Icon: GiFireball,
    color: '#f87171',
    bg: 'radial-gradient(circle at 35% 30%, rgba(239,68,68,0.38), rgba(48,10,8,0.92))',
    glow: 'rgba(248,113,113,0.6)',
  },
  'shield-holy': {
    key: 'shield-holy',
    Icon: GiTemplarShield,
    color: '#fcd34d',
    bg: 'radial-gradient(circle at 35% 30%, rgba(234,179,8,0.32), rgba(38,26,6,0.92))',
    glow: 'rgba(252,211,77,0.52)',
  },
  shield: {
    key: 'shield',
    Icon: GiMagicShield,
    color: '#60a5fa',
    bg: 'radial-gradient(circle at 35% 30%, rgba(37,99,235,0.34), rgba(10,24,48,0.92))',
    glow: 'rgba(96,165,250,0.55)',
  },
  counterspell: {
    key: 'counterspell',
    Icon: GiCancel,
    color: '#f472b6',
    bg: 'radial-gradient(circle at 35% 30%, rgba(219,39,119,0.34), rgba(44,10,28,0.92))',
    glow: 'rgba(244,114,182,0.55)',
  },
  'ward-rune': {
    key: 'ward-rune',
    Icon: GiPentacle,
    color: '#fbbf24',
    bg: 'radial-gradient(circle at 35% 30%, rgba(217,119,6,0.30), rgba(34,20,8,0.92))',
    glow: 'rgba(251,191,36,0.5)',
  },
  web: {
    key: 'web',
    Icon: GiSpiderWeb,
    color: '#e2e8f0',
    bg: 'radial-gradient(circle at 35% 30%, rgba(148,163,184,0.28), rgba(20,24,32,0.92))',
    glow: 'rgba(226,232,240,0.45)',
  },
  barrier: {
    key: 'barrier',
    Icon: GiEnergyShield,
    color: '#38bdf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(14,165,233,0.34), rgba(8,26,44,0.92))',
    glow: 'rgba(56,189,248,0.55)',
  },
  divination: {
    key: 'divination',
    Icon: GiAllSeeingEye,
    color: '#38bdf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(2,132,199,0.32), rgba(8,24,42,0.92))',
    glow: 'rgba(56,189,248,0.52)',
  },
  languages: {
    key: 'languages',
    Icon: GiScrollUnfurled,
    color: '#93c5fd',
    bg: 'radial-gradient(circle at 35% 30%, rgba(59,130,246,0.28), rgba(12,24,46,0.92))',
    glow: 'rgba(147,197,253,0.48)',
  },
  curse: {
    key: 'curse',
    Icon: GiEvilEyes,
    color: '#a855f7',
    bg: 'radial-gradient(circle at 35% 30%, rgba(126,34,206,0.36), rgba(26,8,40,0.92))',
    glow: 'rgba(168,85,247,0.55)',
  },
  mark: {
    key: 'mark',
    Icon: GiTargeted,
    color: '#f87171',
    bg: 'radial-gradient(circle at 35% 30%, rgba(220,38,38,0.32), rgba(42,10,12,0.92))',
    glow: 'rgba(248,113,113,0.55)',
  },
  lightning: {
    key: 'lightning',
    Icon: GiLightningBranches,
    color: '#38bdf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(14,165,233,0.38), rgba(8,22,46,0.92))',
    glow: 'rgba(56,189,248,0.6)',
  },
  tentacles: {
    key: 'tentacles',
    Icon: GiFloatingTentacles,
    color: '#818cf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(79,70,229,0.34), rgba(16,14,42,0.92))',
    glow: 'rgba(129,140,248,0.52)',
  },
  hold: {
    key: 'hold',
    Icon: GiGrab,
    color: '#c084fc',
    bg: 'radial-gradient(circle at 35% 30%, rgba(147,51,234,0.32), rgba(26,12,42,0.92))',
    glow: 'rgba(192,132,252,0.52)',
  },
  thunder: {
    key: 'thunder',
    Icon: GiSonicBoom,
    color: '#7dd3fc',
    bg: 'radial-gradient(circle at 35% 30%, rgba(56,189,248,0.34), rgba(10,24,44,0.92))',
    glow: 'rgba(125,211,252,0.55)',
  },
  frost: {
    key: 'frost',
    Icon: GiIceBolt,
    color: '#67e8f9',
    bg: 'radial-gradient(circle at 35% 30%, rgba(6,182,212,0.34), rgba(6,28,38,0.92))',
    glow: 'rgba(103,232,249,0.58)',
  },
  acid: {
    key: 'acid',
    Icon: GiAcidBlob,
    color: '#a3e635',
    bg: 'radial-gradient(circle at 35% 30%, rgba(101,163,13,0.36), rgba(18,34,6,0.92))',
    glow: 'rgba(163,230,53,0.55)',
  },
  poison: {
    key: 'poison',
    Icon: GiPoisonGas,
    color: '#4ade80',
    bg: 'radial-gradient(circle at 35% 30%, rgba(22,163,74,0.34), rgba(8,32,14,0.92))',
    glow: 'rgba(74,222,128,0.52)',
  },
  necrotic: {
    key: 'necrotic',
    Icon: GiDeathSkull,
    color: '#d9f99d',
    bg: 'radial-gradient(circle at 35% 30%, rgba(101,163,13,0.30), rgba(16,22,14,0.94))',
    glow: 'rgba(163,230,53,0.5)',
  },
  psychic: {
    key: 'psychic',
    Icon: GiPsychicWaves,
    color: '#f0abfc',
    bg: 'radial-gradient(circle at 35% 30%, rgba(192,38,211,0.34), rgba(38,10,44,0.92))',
    glow: 'rgba(240,171,252,0.55)',
  },
  sleep: {
    key: 'sleep',
    Icon: GiSleepy,
    color: '#93c5fd',
    bg: 'radial-gradient(circle at 35% 30%, rgba(59,130,246,0.30), rgba(14,20,44,0.92))',
    glow: 'rgba(147,197,253,0.5)',
  },
  charm: {
    key: 'charm',
    Icon: GiHearts,
    color: '#f472b6',
    bg: 'radial-gradient(circle at 35% 30%, rgba(236,72,153,0.34), rgba(44,10,28,0.92))',
    glow: 'rgba(244,114,182,0.55)',
  },
  invisible: {
    key: 'invisible',
    Icon: GiInvisible,
    color: '#cbd5e1',
    bg: 'radial-gradient(circle at 35% 30%, rgba(148,163,184,0.28), rgba(18,22,34,0.92))',
    glow: 'rgba(203,213,225,0.48)',
  },
  mirror: {
    key: 'mirror',
    Icon: GiMirrorMirror,
    color: '#c4b5fd',
    bg: 'radial-gradient(circle at 35% 30%, rgba(139,92,246,0.32), rgba(24,14,44,0.92))',
    glow: 'rgba(196,181,253,0.52)',
  },
  mist: {
    key: 'mist',
    Icon: GiSmokeBomb,
    color: '#a5b4fc',
    bg: 'radial-gradient(circle at 35% 30%, rgba(99,102,241,0.32), rgba(16,18,44,0.92))',
    glow: 'rgba(165,180,252,0.52)',
  },
  haste: {
    key: 'haste',
    Icon: GiWingfoot,
    color: '#38bdf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(14,165,233,0.32), rgba(8,26,42,0.92))',
    glow: 'rgba(56,189,248,0.55)',
  },
  wind: {
    key: 'wind',
    Icon: GiTornado,
    color: '#bae6fd',
    bg: 'radial-gradient(circle at 35% 30%, rgba(56,189,248,0.28), rgba(12,26,38,0.92))',
    glow: 'rgba(186,230,253,0.5)',
  },
  nature: {
    key: 'nature',
    Icon: GiThornyVine,
    color: '#4ade80',
    bg: 'radial-gradient(circle at 35% 30%, rgba(22,163,74,0.34), rgba(8,32,14,0.92))',
    glow: 'rgba(74,222,128,0.52)',
  },
  leaf: {
    key: 'leaf',
    Icon: GiOakLeaf,
    color: '#86efac',
    bg: 'radial-gradient(circle at 35% 30%, rgba(34,197,94,0.30), rgba(10,32,16,0.92))',
    glow: 'rgba(134,239,172,0.5)',
  },
  beast: {
    key: 'beast',
    Icon: GiPawPrint,
    color: '#fbbf24',
    bg: 'radial-gradient(circle at 35% 30%, rgba(180,83,9,0.34), rgba(34,20,8,0.92))',
    glow: 'rgba(251,191,36,0.52)',
  },
  earth: {
    key: 'earth',
    Icon: GiFallingRocks,
    color: '#f59e0b',
    bg: 'radial-gradient(circle at 35% 30%, rgba(180,83,9,0.34), rgba(34,20,8,0.92))',
    glow: 'rgba(245,158,11,0.5)',
  },
  water: {
    key: 'water',
    Icon: GiWaveCrest,
    color: '#38bdf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(2,132,199,0.36), rgba(6,24,44,0.92))',
    glow: 'rgba(56,189,248,0.55)',
  },
  conjuration: {
    key: 'conjuration',
    Icon: GiMagicPortal,
    color: '#818cf8',
    bg: 'radial-gradient(circle at 35% 30%, rgba(99,102,241,0.34), rgba(18,16,46,0.92))',
    glow: 'rgba(129,140,248,0.55)',
  },
  arcane: {
    key: 'arcane',
    Icon: GiStarSwirl,
    color: '#e879f9',
    bg: 'radial-gradient(circle at 35% 30%, rgba(168,85,247,0.34), rgba(28,12,44,0.92))',
    glow: 'rgba(232,121,249,0.55)',
  },
};

/**
 * Resolves a semantic Game-Icons.net key for any D&D 5e spell
 * by specific Spanish/English name, damage type, description, or school.
 */
export function resolveSpellIconKey(spellName = '', damageType = '', school = '', description = '') {
  const name = normalizeText(spellName);
  const dmg = normalizeText(damageType);
  const sch = normalizeText(school);
  const desc = normalizeText(description);

  // 1. Specific D&D 5e spell name matches (Spanish catalog + English aliases)
  // Healing & resurrection
  if (/palabra sanadora|oracion de sanacion|plegaria de curacion|sanar a las masas|curar heridas en masa|mass cure|healing word|prayer of healing/.test(name)) {
    return 'heal-word';
  }
  if (/^curar$|palabra de poder sanar|revivir|resurreccion|regenerar|restauracion mayor|piedad con los moribundos|aura de vida|aura de vitalidad|revivify|resurrection|\bheal$/.test(name)) {
    return 'heal-holy';
  }
  if (/curar heridas|espiritu sanador|restauracion|cure wounds|lesser restoration/.test(name)) {
    return 'heal';
  }

  // Guidance & blessings
  if (/guia\b|guidance|orientacion|inspiracion|circulo de poder/.test(name)) {
    return 'guidance';
  }
  if (/bendicion|bless\b|heroismo|heroism|\bayuda\b|auxilio|\baid\b|farol de esperanza|faro de esperanza|aura sagrada|aura de pureza/.test(name)) {
    return 'bless';
  }

  // Iconic force projectiles & beams
  if (/proyectil magico|magic missile|lluvia de estrellas/.test(name)) {
    return 'magic-missile';
  }
  if (/estallido arcano|descarga sobrenatural|eldritch blast|desintegrar|rayo desintegrador|orbe cromatico|rayo cromatico|descarga caotica/.test(name)) {
    return 'eldritch';
  }

  // Enchanted / summoned weapons
  if (/arma magica|arma elemental|arma sagrada|arma espiritual|espada de llama|espada de mordenkainen|filo de llamas|hoja resonante|shillelagh|\bgarrote\b|flecha flamigera|aljaba veloz|nube de dagas|daga de nubes|barrera de espada|colmillo magico|magic weapon|spiritual weapon/.test(name)) {
    return 'enchant-weapon';
  }

  // Smites & martial strikes
  if (/castigo divino|divine smite|destruccion|golpe abrasador|golpe cegador|golpe aturdidor|golpe de destierro|golpe de marcacion|golpe lleno de ira|golpe trueno|golpe de viento|golpe de cefiro/.test(name)) {
    return 'smite';
  }

  // Light & radiant magic
  if (/llama sagrada|sacred flame|rayo orientador|guiding bolt|rayo solar|rayo de sol|explosion solar|luz del dia|\bluz\b|\blight\b|fuego feerico|rayo de luna|llama continua|muro de luz|aura solar|estrella/.test(name)) {
    return 'radiant';
  }

  // Fire spells
  if (/rayo abrasador|scorching ray|rayo de fuego|rayo de llamas|virote de fuego|fire ?bolt/.test(name)) {
    return 'fire-beam';
  }
  if (/explosion|inmolacion|nube incendiaria|bola de fuego retrasada|lluvia de meteoros/.test(name)) {
    return 'explosion';
  }
  if (/bola de fuego|fireball|manos ardientes|burning hands|esfera flamigera|muro de fuego|tormenta de fuego|escudo de fuego|producir llama|controlar llamas|indumentaria de llamas/.test(name)) {
    return 'fireball';
  }

  // Shields & sacred/arcane wards
  if (/escudo de la fe|escudo de fe|shield of faith|santuario|sanctuary|custodia contra la muerte|proteccion contra|caparazon antivida|guardas y custodias|templo de los dioses/.test(name)) {
    return 'shield-holy';
  }
  if (/\bescudo\b|\bshield\b|armadura de mago|mage armor|armadura de agathys|custodia contra filos|esfera resistente/.test(name)) {
    return 'shield';
  }

  // Countermagic & abjuration runes
  if (/contrahechizo|contraconjuro|counterspell|disipar magia|disipar el mal|dispel magic|destierro/.test(name)) {
    return 'counterspell';
  }
  if (/circulo magico|glifo custodio|\bsimbolo\b|\balarma\b|sello|circulo de teletransporte|ancla/.test(name)) {
    return 'ward-rune';
  }

  // Webs & force barriers
  if (/telarana|\bweb\b/.test(name)) {
    return 'web';
  }
  if (/muro de fuerza|jaula de fuerza|cupula pequena|conjurar barrera|muro prismatico|\bbarrera\b/.test(name)) {
    return 'barrier';
  }

  // Divination, languages & detection
  if (/comprension idiomatica|don de lenguas|\benviar\b|\bmensaje\b/.test(name)) {
    return 'languages';
  }
  if (/detectar magia|detectar el mal|detectar veneno|detect magic|identificar|identify|localizar|clarividencia|presagio|adivinacion|vision verdadera|encontrar la senda|encontrar trampas/.test(name)) {
    return 'divination';
  }

  // Marks & curses
  if (/marca del cazador|hunter'?s mark/.test(name)) {
    return 'mark';
  }
  if (/maleficio|\bhex\b|maldicion|bestow curse|perdicion|\bbane\b|ceguera|ojo arcano|ojo maligno|ver lo invisible|escudrinar|detectar pensamientos|mirada/.test(name)) {
    return 'curse';
  }

  // Lightning (before hold so "agarre electrizante" matches lightning)
  if (/agarre electrizante|shocking grasp|rayo relampago|relampago|lightning|rayo de bruja|flecha relampago|tormenta electrica/.test(name)) {
    return 'lightning';
  }

  // Tentacles & physical control / restraints
  if (/tentaculos negros|hambre de hadar|brazos de hadar/.test(name)) {
    return 'tentacles';
  }
  if (/inmovilizar|hold person|hold monster|levitar|telequinesis|mano de mago|mage hand|mano de bigby|atadura|\blazo\b|trampa|enlace|atrapar|agarre\b/.test(name)) {
    return 'hold';
  }

  // Thunder, frost, acid, poison
  if (/onda atronadora|thunderwave|estallido\b|shatter|hacer anicos|trueno|retumb|paso atronador/.test(name)) {
    return 'thunder';
  }
  if (/rayo de escarcha|escarcha|frost|cono de frio|hielo|\bice\b|ventisca|esfera helada|tormenta de granizo/.test(name)) {
    return 'frost';
  }
  if (/salpicadura acida|acid splash|rayo acido|flecha acida|acido|vitriol/.test(name)) {
    return 'acid';
  }
  if (/rociado venenoso|rociada venenosa|poison spray|nube apestosa|nube mortal|rayo de enfermedad|contagio|veneno|poison/.test(name)) {
    return 'poison';
  }

  // Necromancy, death & fear
  if (/toque helado|chill touch|heridas infligidas|infligir heridas|inflict wounds|marchitar|\bblight\b|animar muertos|crear no muerto|toque vampirico|drenar vida|transferir vida|rayo de debilidad|dedo de la muerte|palabra de poder matar|causa miedo|\bmiedo\b|vida falsa|hablar con los muertos|mortaja espiritual|encarcelar alma/.test(name)) {
    return 'necrotic';
  }

  // Psychic, sleep & charm
  if (/burla cruel|burla danina|vicious mockery|susurros disonantes|dissonant whispers|explosion mental|vinculo telepatico|pua mental|latigo mental|fuerza fantasmal|confusion|corona de locura/.test(name)) {
    return 'psychic';
  }
  if (/dormir|\bsleep\b|sueno del velo/.test(name)) {
    return 'sleep';
  }
  if (/hechizar|\bcharm\b|sugestion|suggestion|dominar|comando|orden imperiosa|command|calmar emociones|cautivar|amistad\b|geas|compulsion|\bsueno\b/.test(name)) {
    return 'charm';
  }

  // Illusion sub-archetypes
  if (/invisibilidad|invisibility|desdibujar|desenfoque|disfraz/.test(name)) {
    return 'invisible';
  }
  if (/imagen espejo|mirror image|simulacro|imagen silenciosa|imagen mayor|ilusion/.test(name)) {
    return 'mirror';
  }
  if (/paso brumoso|misty step|puerta dimensional|parpadear|oscuridad|silencio|espejismo/.test(name)) {
    return 'mist';
  }

  // Speed & flight
  if (/aceleracion|acelerar|haste|volar|\bfly\b|paso veloz|longstrider|retirada expedita|expeditious|saltar|zancada|libertad de movimiento|caminar sobre el agua|trepar como aracnido/.test(name)) {
    return 'haste';
  }

  // Wind & fog
  if (/caida de pluma|feather fall|rafaga de viento|\bgust\b|viento|torbellino|nube de niebla|fog cloud|forma gaseosa/.test(name)) {
    return 'wind';
  }

  // Vines, plants & beasts
  if (/golpe enredante|enredar|entangle|latigo de espinas|thorn whip|crecimiento de espinas|crecimiento espinoso|muro de espinas|tormenta de espinas|espina|raiz/.test(name)) {
    return 'nature';
  }
  if (/baya de buenberry|buenas bayas|goodberry|hablar con las plantas|druidismo|piel de corteza|barkskin|pasar sin rastro|crecimiento vegetal|purificar comida|planta|bosque|arbol/.test(name)) {
    return 'leaf';
  }
  if (/polimorf|formas de animal|cambiar de forma|forma animal|hablar con los animales|amistad animal|mensajero animal|sentido de bestia|vinculo con bestia|conjurar animales|encontrar familiar|encontrar corcel|vision en la oscuridad|alterar el propio aspecto|agrandar|perro fiel/.test(name)) {
    return 'beast';
  }

  // Earth, water & portals
  if (/temblor|terremoto|earth tremor|piedra|roca|meteoro|catapulta|erupcion de tierra|huesos de la tierra|muro de arena|arena/.test(name)) {
    return 'earth';
  }
  if (/controlar agua|crear o destruir agua|ola de marea|muro de agua|maremoto|esfera acuosa/.test(name)) {
    return 'water';
  }
  if (/teletransporte|cambio de plano|desplazamiento de plano|portal|invocar|conjurar/.test(name)) {
    return 'conjuration';
  }

  // 2. Fallback by explicit damage type
  if (/fuego|fire/.test(dmg)) return 'explosion';
  if (/frio|cold|hielo/.test(dmg)) return 'frost';
  if (/relampago|electric|lightning/.test(dmg)) return 'lightning';
  if (/trueno|thunder/.test(dmg)) return 'thunder';
  if (/acido|acid/.test(dmg)) return 'acid';
  if (/veneno|poison/.test(dmg)) return 'poison';
  if (/necrot|necrotic/.test(dmg)) return 'necrotic';
  if (/radiante|radiant/.test(dmg)) return 'radiant';
  if (/psiquic|psychic/.test(dmg)) return 'psychic';
  if (/fuerza|force/.test(dmg)) return 'eldritch';

  // 3. Inference from Spanish description (spells.json lacks explicit damageType)
  if (desc) {
    if (
      /(?:recupera|restaura)[\s\w,+.0-9]*puntos de golpe(?!\s+temporales)/.test(desc) &&
      !/no pueden?\s+recuperar|forma normal|drenar el vigor/.test(desc)
    ) {
      return 'heal';
    }
    if (/dano (?:de |por )?fuego/.test(desc)) return 'explosion';
    if (/dano (?:de |por )?frio/.test(desc)) return 'frost';
    if (/dano (?:de |por )?(?:relampago|rayo|electric)/.test(desc)) return 'lightning';
    if (/dano (?:de |por )?trueno/.test(desc)) return 'thunder';
    if (/dano (?:de |por )?acido/.test(desc)) return 'acid';
    if (/dano (?:de |por )?veneno/.test(desc)) return 'poison';
    if (/dano necrotico/.test(desc)) return 'necrotic';
    if (/dano radiante/.test(desc)) return 'radiant';
    if (/dano psiquico/.test(desc)) return 'psychic';
    if (/dano (?:de |por )?fuerza/.test(desc)) return 'eldritch';
  }

  // 4. Fallback by school of magic
  if (/abjur/.test(sch)) return 'shield';
  if (/adivin|divin/.test(sch)) return 'divination';
  if (/conjur/.test(sch)) return 'conjuration';
  if (/encant|enchant/.test(sch)) return 'charm';
  if (/evoc/.test(sch)) return 'arcane';
  if (/ilus|illus/.test(sch)) return 'mirror';
  if (/nigrom|necrom/.test(sch)) return 'necrotic';
  if (/transmut/.test(sch)) return 'haste';

  return 'arcane';
}

export const SPELL_ENGRAVING_COLOR = '#f2d08b';

export const SPELL_ROLE_ACCENTS = {
  heal: {
    border: 'rgba(74, 222, 128, 0.48)',
    glow: 'rgba(74, 222, 128, 0.28)',
    shadow: '0 0 10px rgba(74, 222, 128, 0.16), inset 0 1px 0 rgba(74, 222, 128, 0.10)',
    tint: 'rgba(74, 222, 128, 0.08)',
    pillColor: '#15803d',
  },
  damage: {
    border: 'rgba(248, 113, 113, 0.44)',
    glow: 'rgba(248, 113, 113, 0.26)',
    shadow: '0 0 10px rgba(248, 113, 113, 0.14), inset 0 1px 0 rgba(248, 113, 113, 0.09)',
    tint: 'rgba(248, 113, 113, 0.07)',
    pillColor: '#991b1b',
  },
  control: {
    border: 'rgba(96, 165, 250, 0.44)',
    glow: 'rgba(96, 165, 250, 0.26)',
    shadow: '0 0 10px rgba(96, 165, 250, 0.14), inset 0 1px 0 rgba(96, 165, 250, 0.09)',
    tint: 'rgba(96, 165, 250, 0.07)',
    pillColor: '#1d4ed8',
  },
};

const HEAL_SPELL_KEYS = new Set(['heal', 'heal-word', 'heal-holy']);
const DAMAGE_SPELL_KEYS = new Set([
  'fireball', 'fire-beam', 'explosion', 'smite', 'magic-missile', 'eldritch',
  'enchant-weapon', 'radiant', 'lightning', 'thunder', 'frost', 'acid',
  'poison', 'necrotic', 'psychic', 'earth', 'water', 'mark', 'curse',
]);

export function resolveSpellRoleFromKey(key) {
  if (HEAL_SPELL_KEYS.has(key)) return 'heal';
  if (DAMAGE_SPELL_KEYS.has(key)) return 'damage';
  return 'control';
}

export function resolveSpellRole(spellName = '', damageType = '', school = '', description = '') {
  return resolveSpellRoleFromKey(resolveSpellIconKey(spellName, damageType, school, description));
}

export function resolveSpellIconSpec(spellName = '', damageType = '', school = '', description = '') {
  const key = resolveSpellIconKey(spellName, damageType, school, description);
  const base = SPELL_ICON_SPECS[key] || SPELL_ICON_SPECS.arcane;
  const role = resolveSpellRoleFromKey(key);
  const accent = SPELL_ROLE_ACCENTS[role];
  return { ...base, role, accent, engravingColor: SPELL_ENGRAVING_COLOR };
}

function getWeaponIconSpec(subkind = '', label = '') {
  const w = normalizeText(`${label} ${subkind}`);
  const gold = '#f2d08b';
  const glow = 'rgba(212,168,75,0.34)';
  if (/ballesta|crossbow/.test(w)) return { Icon: GiCrossbow, color: gold, glow };
  if (/honda|sling/.test(w)) return { Icon: GiSlingshot, color: gold, glow };
  if (/arco|bow|ranged/.test(w)) return { Icon: GiBowArrow, color: gold, glow };
  if (/daga|dagger|estilete|cuchillo/.test(w)) return { Icon: GiPlainDagger, color: gold, glow };
  if (/hacha|axe|alabarda|guja/.test(w)) return { Icon: GiBattleAxe, color: gold, glow };
  if (/martillo|hammer|maul|mazo/.test(w)) return { Icon: GiWarhammer, color: gold, glow };
  if (/maza|mace|lucero/.test(w)) return { Icon: GiMaceHead, color: gold, glow };
  if (/mangual|flail/.test(w)) return { Icon: GiFlail, color: gold, glow };
  if (/lanza|spear|jabalina|tridente|pica|asta/.test(w)) return { Icon: GiSpearHook, color: gold, glow };
  if (/baston|staff|vara|cetro/.test(w)) return { Icon: GiWizardStaff, color: gold, glow };
  if (/latigo|whip/.test(w)) return { Icon: GiWhip, color: gold, glow };
  if (/puno|unarmed|desarmad|garra|mordisc/.test(w)) return { Icon: GiFist, color: gold, glow };
  return { Icon: GiBroadsword, color: gold, glow };
}

const TACTICAL_ICONS = {
  shove:     { Icon: GiPush,         color: '#fb923c', glow: 'rgba(251,146,60,0.5)' },
  jump:      { Icon: GiJumpAcross,   color: '#7dd3fc', glow: 'rgba(125,211,252,0.5)' },
  help:      { Icon: GiShakingHands, color: '#86efac', glow: 'rgba(134,239,172,0.5)' },
  dash:      { Icon: GiSprint,       color: '#38bdf8', glow: 'rgba(56,189,248,0.5)' },
  hide:      { Icon: GiHoodedFigure, color: '#cbd5e1', glow: 'rgba(148,163,184,0.48)' },
  disengage: { Icon: GiDodge,        color: '#c4b5fd', glow: 'rgba(196,181,253,0.5)' },
};

/**
 * Unified Game-Icons.net (react-icons/gi, CC-BY 3.0) RPG icon renderer:
 *  - Backpack items / potions -> ItemRpgIcon
 *  - Spells -> Game-Icons.net semantic medallions
 *  - Weapons & Tactical actions -> Game-Icons.net SVGs
 */
export default function Bg3HotbarIcon({
  kind,
  subkind = '',
  label = '',
  item = null,
  damageType = '',
  spellName = '',
  school = '',
  description = '',
  size = 'hotbar',
}) {
  const isSm = size === 'sm';

  if (item && (item.cardImage || item.imageUrl || kind === 'item' || kind === 'potion')) {
    return (
      <ItemRpgIcon
        item={item}
        size={isSm ? 22 : 26}
        className={isSm ? 'w-[22px] h-[22px] object-cover rounded' : 'w-[26px] h-[26px] object-cover rounded'}
      />
    );
  }

  if (kind === 'spell') {
    const { Icon, accent, engravingColor } = resolveSpellIconSpec(spellName || label, damageType, school, description);
    if (isSm) {
      return (
        <Icon
          aria-hidden="true"
          className="w-[18px] h-[18px]"
          style={{ color: engravingColor, filter: `drop-shadow(0 1px 4px ${accent.glow})` }}
        />
      );
    }
    if (size === 'card' || size === 'picker') {
      const boxCls = size === 'picker'
        ? 'w-[30px] h-[30px] rounded-[6px]'
        : 'w-6 h-6 rounded-[5px]';
      const iconCls = size === 'picker' ? 'w-[19px] h-[19px]' : 'w-4 h-4';
      return (
        <div
          className={`${boxCls} flex items-center justify-center flex-shrink-0 border shadow-[0_1px_4px_rgba(0,0,0,0.55)]`}
          style={{
            background: `radial-gradient(circle at 35% 30%, ${accent.tint}, rgba(20,13,7,0.96))`,
            borderColor: accent.border,
          }}
        >
          <Icon
            aria-hidden="true"
            className={iconCls}
            style={{ color: engravingColor, filter: `drop-shadow(0 1px 3px ${accent.glow})` }}
          />
        </div>
      );
    }
    // Hotbar default: clean golden engraving directly inside the slot (no inner box)
    return (
      <Icon
        aria-hidden="true"
        className="w-[25px] h-[25px] flex-shrink-0"
        style={{ color: engravingColor, filter: 'drop-shadow(0 1px 4px rgba(212,168,75,0.34))' }}
      />
    );
  }

  if (kind === 'weapon') {
    const { Icon, color, glow } = getWeaponIconSpec(subkind, label);
    return (
      <Icon
        aria-hidden="true"
        className={isSm ? 'w-[18px] h-[18px]' : 'w-[26px] h-[26px]'}
        style={{ color, filter: `drop-shadow(0 2px 5px ${glow})` }}
      />
    );
  }

  const tactical = TACTICAL_ICONS[subkind];
  if (tactical) {
    const { Icon, color, glow } = tactical;
    return (
      <Icon
        aria-hidden="true"
        className={isSm ? 'w-[18px] h-[18px]' : 'w-[26px] h-[26px]'}
        style={{ color, filter: `drop-shadow(0 2px 5px ${glow})` }}
      />
    );
  }

  return (
    <GiSparkles
      aria-hidden="true"
      className={isSm ? 'w-4 h-4 text-[#f5d07a]' : 'w-6 h-6 text-[#f5d07a]'}
    />
  );
}

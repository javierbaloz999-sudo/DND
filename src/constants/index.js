export const SUBCLASS_UNLOCK_LEVEL = 3;

export const CONDITIONS = [
  'Cegado', 'Hechizado', 'Sordo', 'Asustado', 'Agarrado',
  'Incapacitado', 'Invisible', 'Paralizado', 'Petrificado',
  'Envenenado', 'Tumbado', 'Apresado', 'Aturdido', 'Inconsciente', 'Agotado', 'Sorprendido', 'Concentración',
];

export const CONDITION_DESCRIPTIONS = {
  'Cegado':        'No puedes ver. Tus tiradas de ataque tienen desventaja y las tiradas de ataque contra ti tienen ventaja.',
  'Hechizado':     'No puedes atacar al hechizador ni afectarlo con efectos dañinos. El hechizador tiene ventaja en las tiradas de característica para interactuar socialmente contigo.',
  'Sordo':         'No puedes oír y fallas automáticamente cualquier tirada de característica que requiera oído.',
  'Asustado':      'Tienes desventaja en tiradas de ataque y de característica mientras puedas ver la fuente de tu miedo. No puedes acercarte voluntariamente a ella.',
  'Agarrado':      'Tu velocidad es 0 y no puede aumentar. Tienes desventaja en tiradas de ataque contra cualquier objetivo distinto de quien te agarra. Termina si el agarrador queda incapacitado o te separan de su alcance.',
  'Incapacitado':  'No puedes realizar acciones, acciones adicionales ni reacciones, pierdes concentración y tienes desventaja en Iniciativa.',
  'Invisible':     'No puedes ser visto sin magia especial. Tienes ventaja en Iniciativa. Tus tiradas de ataque tienen ventaja y los ataques contra ti tienen desventaja si el atacante no puede verte.',
  'Paralizado':    'Estás incapacitado y no puedes moverte ni hablar. Fallas automáticamente las salvaciones de FUE y DES. Las tiradas de ataque contra ti tienen ventaja. Cualquier ataque que te impacte a 5 pies es un golpe crítico.',
  'Petrificado':   'Estás transformado en sustancia inerte, incapacitado y no puedes moverte ni hablar. Tienes resistencia a todo el daño. Eres inmune al veneno. Fallas automáticamente las salvaciones de FUE y DES. Los ataques contra ti tienen ventaja.',
  'Envenenado':    'Tienes desventaja en tiradas de ataque y de característica.',
  'Tumbado':       'Solo puedes moverte arrastrándote (cuesta el doble). Tienes desventaja en tiradas de ataque. Los ataques contra ti tienen ventaja si el atacante está a 5 pies; de lo contrario tienen desventaja.',
  'Apresado':      'Tu velocidad es 0 y no puede aumentar. Tienes desventaja en tiradas de ataque y salvaciones de DES, y las tiradas de ataque contra ti tienen ventaja.',
  'Aturdido':      'Estás incapacitado y no puedes moverte. Fallas automáticamente las salvaciones de FUE y DES. Las tiradas de ataque contra ti tienen ventaja.',
  'Inconsciente':  'Estás incapacitado, no puedes moverte ni hablar, y caes tumbado. Fallas automáticamente las salvaciones de FUE y DES. Los ataques contra ti tienen ventaja y todo ataque a 5 pies es un crítico automático.',
  'Agotado':       'Regla 2024: cada nivel de Agotamiento aplica -2 a todas las pruebas d20 y -5 pies a tu velocidad. Si llegas a nivel 6, mueres. Un descanso largo reduce 1 nivel.',
  'Sorprendido':   'Regla 2024: no pierdes tu turno; tienes Desventaja en tu tirada de Iniciativa.',
  'Concentración': 'Mantienes concentración en un conjuro. La pierdes si recibes daño y fallas la salvación de CON (CD 10 o la mitad del daño), lanzas otro conjuro de concentración, quedas incapacitado o mueres.',
};

export const CONDITION_ICONS = {
  'Cegado':        'ph-eye-slash',
  'Hechizado':     'ph-magic-wand',
  'Sordo':         'ph-ear-slash',
  'Asustado':      'ph-warning',
  'Agarrado':      'ph-hand',
  'Incapacitado':  'ph-prohibit',
  'Invisible':     'ph-ghost',
  'Paralizado':    'ph-lightning-slash',
  'Petrificado':   'ph-diamond',
  'Envenenado':    'ph-skull',
  'Tumbado':       'ph-arrow-fat-down',
  'Apresado':      'ph-link',
  'Aturdido':      'ph-spiral',
  'Inconsciente':  'ph-moon',
  'Agotado':       'ph-battery-low',
  'Sorprendido':   'ph-lightning',
  'Concentración': 'ph-brain',
};

export const DAMAGE_TYPES = [
  'Ácido', 'Contundente', 'Frío', 'Fuego', 'Fuerza', 'Relámpago',
  'Necrótico', 'Perforante', 'Veneno', 'Psíquico', 'Radiante', 'Cortante', 'Trueno', 'No mágico',
];

export const SCHOOL_COLORS = {
  'Evocación':     { color: '#9c2020', icon: 'ph-fire'        },
  'Abjuración':    { color: '#1a3a6b', icon: 'ph-shield'      },
  'Conjuración':   { color: '#1a6b35', icon: 'ph-sparkle'     },
  'Ilusión':       { color: '#5a1a8b', icon: 'ph-eye'         },
  'Transmutación': { color: '#8b6914', icon: 'ph-flask'       },
  'Nigromancia':   { color: '#5c3317', icon: 'ph-skull'       },
  'Necromancia':   { color: '#5c3317', icon: 'ph-skull'       },
  'Adivinación':   { color: '#1a5c8b', icon: 'ph-crystal-ball'},
  'Encantamiento': { color: '#8b1a60', icon: 'ph-heart'       },
};

export const DAMAGE_TYPE_STYLES = {
  'Ácido':       { color: '#5a9c1a', icon: 'ph-drop'         },
  'Contundente': { color: '#7a6040', icon: 'ph-hammer'       },
  'Frío':        { color: '#1a8bb0', icon: 'ph-snowflake'    },
  'Fuego':       { color: '#d44a08', icon: 'ph-fire'         },
  'Fuerza':      { color: '#7a1ab0', icon: 'ph-hand-fist'    },
  'Relámpago':   { color: '#c8a000', icon: 'ph-lightning'    },
  'Necrótico':   { color: '#6b3a9c', icon: 'ph-skull'        },
  'Perforante':  { color: '#7a5030', icon: 'ph-arrow-up-right'},
  'Veneno':      { color: '#2a8c1a', icon: 'ph-biohazard'    },
  'Psíquico':    { color: '#b01a70', icon: 'ph-brain'        },
  'Radiante':    { color: '#b08c00', icon: 'ph-sun'          },
  'Cortante':    { color: '#8c1a1a', icon: 'ph-knife'        },
  'Trueno':      { color: '#1a3a8c', icon: 'ph-speaker-high' },
  'No mágico':   { color: '#6a6a6a', icon: 'ph-prohibition'  },
};

export const ARMOR_PROFS = [
  'Armadura ligera', 'Armadura media', 'Armadura pesada', 'Escudos',
];

export const WEAPON_PROFS = [
  'Armas simples', 'Armas marciales', 'Ballestas', 'Armas de fuego',
];

export const CHARACTER_CLASSES = [
  'Artificiero', 'Bárbaro', 'Bardo', 'Clérigo', 'Druida',
  'Explorador', 'Guerrero', 'Hechicero', 'Mago', 'Monje',
  'Paladín', 'Pícaro', 'Brujo',
];

export const SUBCLASSES = {
  'Artificiero': ['Alquimista', 'Artillero', 'Armero', 'Herrero de Batalla'],
  'Bárbaro':     ['Berserker', 'Guerrero Tótem', 'Ancestro Ancestral', 'Tormenta Desatada'],
  'Bardo':       ['Valor', 'Conocimiento', 'Espadas', 'Susurros'],
  'Brujo':       ['el Archifey', 'el Gran Antiguo', 'el Demonio', 'Celestial', 'el Genio'],
  'Clérigo':     ['Vida', 'Luz', 'Engaño', 'Conocimiento', 'Naturaleza', 'Tormenta', 'Guerra'],
  'Druida':      ['Luna', 'Tierra', 'Mar', 'Estrellas', 'Esporas', 'Sueños', 'Pastor'],
  'Explorador':  ['Cazador', 'Maestro de Bestias', 'Acechador de las Sombras', 'Viajero Feérico', 'Acechador del Horizonte'],
  'Guerrero':    ['Campeón', 'Maestro de Batalla', 'Caballero Mágico'],
  'Hechicero':   ['Linaje Dracónico', 'Magia Salvaje', 'Mente Aberrante', 'Alma Relojera', 'Alma de Tormenta'],
  'Mago':        ['Abjuración', 'Evocación', 'Ilusión', 'Transmutación', 'Nigromancia', 'Adivinación', 'Encantamiento', 'Invocación'],
  'Monje':       ['Puño Abierto', 'Sombra', 'Cuatro Elementos'],
  'Paladín':     ['Devoción', 'Antiguos', 'Venganza', 'Corona'],
  'Pícaro':      ['Ladrón', 'Asesino', 'Embaucador Arcano'],
};

// Fuente de cada subclase: 'PHB' = PHB 2024, 'TCoE' = Tasha's CoE, 'XGtE' = Xanathar's GtE, 'SCAG' = Sword Coast AG
export const SUBCLASS_SOURCES = {
  'Artificiero': {
    'Alquimista': 'TCoE', 'Artillero': 'TCoE', 'Armero': 'TCoE', 'Herrero de Batalla': 'TCoE',
  },
  'Bárbaro': {
    'Berserker': 'PHB', 'Guerrero Tótem': 'PHB', 'Ancestro Ancestral': 'XGtE', 'Tormenta Desatada': 'XGtE',
  },
  'Bardo': {
    'Valor': 'PHB', 'Conocimiento': 'PHB', 'Espadas': 'XGtE', 'Susurros': 'XGtE',
  },
  'Brujo': {
    'el Archifey': 'PHB', 'el Gran Antiguo': 'PHB', 'el Demonio': 'PHB', 'Celestial': 'PHB',
    'el Genio': 'TCoE',
  },
  'Clérigo': {
    'Vida': 'PHB', 'Luz': 'PHB', 'Engaño': 'PHB', 'Conocimiento': 'PHB',
    'Naturaleza': 'PHB', 'Tormenta': 'PHB', 'Guerra': 'PHB',
  },
  'Druida': {
    'Luna': 'PHB', 'Tierra': 'PHB', 'Mar': 'PHB', 'Estrellas': 'PHB',
    'Esporas': 'TCoE',
    'Sueños': 'XGtE', 'Pastor': 'XGtE',
  },
  'Explorador': {
    'Cazador': 'PHB', 'Maestro de Bestias': 'PHB', 'Acechador de las Sombras': 'PHB', 'Viajero Feérico': 'PHB',
    'Acechador del Horizonte': 'XGtE',
  },
  'Guerrero': {
    'Campeón': 'PHB', 'Maestro de Batalla': 'PHB', 'Caballero Mágico': 'PHB',
  },
  'Hechicero': {
    'Linaje Dracónico': 'PHB', 'Magia Salvaje': 'PHB', 'Mente Aberrante': 'PHB', 'Alma Relojera': 'PHB',
    'Alma de Tormenta': 'XGtE',
  },
  'Mago': {
    'Abjuración': 'PHB', 'Evocación': 'PHB', 'Ilusión': 'PHB', 'Transmutación': 'PHB',
    'Nigromancia': 'PHB', 'Adivinación': 'PHB', 'Encantamiento': 'PHB', 'Invocación': 'PHB',
  },
  'Monje': {
    'Puño Abierto': 'PHB', 'Sombra': 'PHB', 'Cuatro Elementos': 'PHB',
  },
  'Paladín': {
    'Devoción': 'PHB', 'Antiguos': 'PHB', 'Venganza': 'PHB', 'Corona': 'SCAG',
  },
  'Pícaro': {
    'Ladrón': 'PHB', 'Asesino': 'PHB', 'Embaucador Arcano': 'PHB',
  },
};

// Proficiency bonus by level (index = level - 1)
export const PROF_BONUS = [2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,6,6,6,6];

export const CLASS_SAVE_PROFS = {
  'Artificiero': ['con', 'int'],
  'Bárbaro':     ['str', 'con'],
  'Bardo':       ['dex', 'cha'],
  'Clérigo':     ['wis', 'cha'],
  'Druida':      ['int', 'wis'],
  'Explorador':  ['str', 'dex'],
  'Guerrero':    ['str', 'con'],
  'Hechicero':   ['con', 'cha'],
  'Mago':        ['int', 'wis'],
  'Monje':       ['str', 'dex'],
  'Paladín':     ['wis', 'cha'],
  'Pícaro':      ['dex', 'int'],
  'Brujo':       ['wis', 'cha'],
};

// Default spellcasting ability per class
export const CLASS_SPELL_ABILITY = {
  'Artificiero': 'int',
  'Bárbaro':     '',
  'Bardo':       'cha',
  'Clérigo':     'wis',
  'Druida':      'wis',
  'Explorador':  'wis',
  'Guerrero':    '',
  'Hechicero':   'cha',
  'Mago':        'int',
  'Monje':       'wis',
  'Paladín':     'cha',
  'Pícaro':      '',
  'Brujo':       'cha',
};

// Spell slot tables (index = level - 1)
export const FULL_CASTER_SLOTS = [
  [2,0,0,0,0,0,0,0,0],[3,0,0,0,0,0,0,0,0],[4,2,0,0,0,0,0,0,0],[4,3,0,0,0,0,0,0,0],
  [4,3,2,0,0,0,0,0,0],[4,3,3,0,0,0,0,0,0],[4,3,3,1,0,0,0,0,0],[4,3,3,2,0,0,0,0,0],
  [4,3,3,3,1,0,0,0,0],[4,3,3,3,2,0,0,0,0],[4,3,3,3,2,1,0,0,0],[4,3,3,3,2,1,0,0,0],
  [4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,1,0],[4,3,3,3,2,1,1,1,0],
  [4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1],
];

// D&D 2024 PHB: Paladin & Ranger gain 2 Level-1 spell slots starting at Level 1
export const HALF_CASTER_SLOTS = [
  [2,0,0,0,0],[2,0,0,0,0],[3,0,0,0,0],[3,0,0,0,0],[4,2,0,0,0],
  [4,2,0,0,0],[4,3,0,0,0],[4,3,0,0,0],[4,3,2,0,0],[4,3,2,0,0],
  [4,3,3,0,0],[4,3,3,0,0],[4,3,3,1,0],[4,3,3,1,0],[4,3,3,2,0],
  [4,3,3,2,0],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2],
];

export const ARTIFICER_SLOTS = [
  [2,0,0,0,0],[2,0,0,0,0],[3,0,0,0,0],[3,0,0,0,0],[4,2,0,0,0],
  [4,2,0,0,0],[4,3,0,0,0],[4,3,0,0,0],[4,3,2,0,0],[4,3,2,0,0],
  [4,3,3,0,0],[4,3,3,0,0],[4,3,3,1,0],[4,3,3,1,0],[4,3,3,2,0],
  [4,3,3,2,0],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2],
];

// Warlock pact magic: [pactSlots, pactSlotLevel] by level
export const WARLOCK_SLOTS = [
  [1,1],[2,1],[2,2],[2,2],[2,3],[2,3],[2,4],[2,4],[2,5],[2,5],
  [3,5],[3,5],[3,5],[3,5],[3,5],[3,5],[4,5],[4,5],[4,5],[4,5],
];

export function getClassResources(cls, level) {
  const lv = Math.max(1, Math.min(20, level || 1));
  const idx = lv - 1;
  const prof = PROF_BONUS[idx];

  const buildSpellSlots = (table, maxSlotLevel) => {
    const slots = table[idx];
    const entries = {};
    for (let i = 0; i < maxSlotLevel; i++) {
      if (slots[i] > 0)
        entries[`slot${i + 1}`] = { label: `Espacios Nv.${i + 1}`, current: slots[i], max: slots[i], restType: 'long' };
    }
    return entries;
  };

  const cantrips = (n) => ({ cantrips: { label: 'Trucos', current: n, max: n, restType: 'cantrip' } });

  switch (cls) {
    case 'Artificiero': return {
      ...cantrips(lv >= 14 ? 4 : lv >= 10 ? 3 : 2),
      ...buildSpellSlots(ARTIFICER_SLOTS, 5),
    };
    case 'Bárbaro': {
      const rageCounts = [2,2,3,3,3,4,4,4,4,4,4,5,5,5,5,5,6,6,6,6];
      return { rages: { label: 'Furia', current: rageCounts[idx], max: rageCounts[idx], restType: 'long' } };
    }
    case 'Bardo': return {
      ...cantrips(lv >= 10 ? 4 : lv >= 4 ? 3 : 2),
      bardicInspiration: { label: 'Insp. Bárdica', current: prof, max: prof, restType: lv >= 5 ? 'short' : 'long' },
      ...buildSpellSlots(FULL_CASTER_SLOTS, 9),
    };
    case 'Brujo': {
      const [ps, pl] = WARLOCK_SLOTS[idx];
      return {
        ...cantrips(lv >= 10 ? 4 : lv >= 4 ? 3 : 2),
        pactSlots: { label: `Pacto Nv.${pl}`, current: ps, max: ps, restType: 'short' },
      };
    }
    case 'Clérigo': return {
      ...cantrips(lv >= 10 ? 5 : lv >= 4 ? 4 : 3),
      ...(lv >= 2 ? { channelDivinity: { label: 'Canal. Divinidad', current: lv >= 18 ? 4 : lv >= 6 ? 3 : 2, max: lv >= 18 ? 4 : lv >= 6 ? 3 : 2, restType: 'short' } } : {}),
      ...buildSpellSlots(FULL_CASTER_SLOTS, 9),
    };
    case 'Druida': return {
      ...cantrips(lv >= 10 ? 4 : lv >= 4 ? 3 : 2),
      ...(lv >= 2 ? { wildShape: { label: 'F. Salvaje', current: lv >= 17 ? 4 : lv >= 6 ? 3 : 2, max: lv >= 17 ? 4 : lv >= 6 ? 3 : 2, restType: 'short' } } : {}),
      ...buildSpellSlots(FULL_CASTER_SLOTS, 9),
    };
    case 'Explorador': {
      const hunterMarks = lv >= 17 ? 6 : lv >= 13 ? 5 : lv >= 9 ? 4 : lv >= 5 ? 3 : 2;
      return {
        favoredEnemy: { label: 'Marca Cazador', current: hunterMarks, max: hunterMarks, restType: 'long' },
        ...buildSpellSlots(HALF_CASTER_SLOTS, 5),
      };
    }
    case 'Guerrero': {
      const sw = lv >= 10 ? 4 : lv >= 4 ? 3 : 2;
      const as = lv >= 17 ? 2 : 1;
      const indomable = lv >= 17 ? 3 : lv >= 13 ? 2 : lv >= 9 ? 1 : 0;
      return {
        secondWind:  { label: 'Seg. Aliento',  current: sw, max: sw, restType: 'short' },
        ...(lv >= 2 ? { actionSurge: { label: 'Oleada', current: as, max: as, restType: 'short' } } : {}),
        ...(indomable > 0 ? { indomable: { label: 'Indomable', current: indomable, max: indomable, restType: 'long' } } : {}),
      };
    }
    case 'Hechicero': return {
      ...cantrips(lv >= 10 ? 6 : lv >= 4 ? 5 : 4),
      innateSorcery: { label: 'Hech. Innata', current: 2, max: 2, restType: 'long' },
      ...(lv >= 2 ? { sorceryPoints: { label: 'Hechicería', current: lv, max: lv, restType: 'long' } } : {}),
      ...buildSpellSlots(FULL_CASTER_SLOTS, 9),
    };
    case 'Mago': return {
      ...cantrips(lv >= 10 ? 5 : lv >= 4 ? 4 : 3),
      arcaneRecovery: { label: 'Rec. Arcana', current: 1, max: 1, restType: 'long' },
      ...buildSpellSlots(FULL_CASTER_SLOTS, 9),
    };
    case 'Monje': return {
      ...(lv >= 2 ? { disciplinePoints: { label: 'Enfoque', current: lv, max: lv, restType: 'short' } } : {}),
    };
    case 'Paladín': return {
      layOnHands: { label: 'Imp. de Manos', current: lv * 5, max: lv * 5, restType: 'long' },
      ...(lv >= 3 ? { channelDivinity: { label: 'Canal. Divinidad', current: lv >= 11 ? 3 : 2, max: lv >= 11 ? 3 : 2, restType: 'short' } } : {}),
      ...buildSpellSlots(HALF_CASTER_SLOTS, 5),
    };
    case 'Pícaro': return {
      sneakAttackUsed: { label: 'Atq. Furtivo', current: 0, max: 1, restType: 'turn' },
    };
    default: return {};
  }
}

export const PROF_ABBR = {
  'Armadura ligera': 'Lig', 'Armadura media': 'Med', 'Armadura pesada': 'Pes', 'Escudos': 'Esc',
  'Armas simples': 'Sim', 'Armas marciales': 'Mar', 'Ballestas': 'Bal', 'Armas de fuego': 'Fue',
};

export const CLASS_PROF_DEFAULTS = {
  'Artificiero': { armorProf: ['Armadura ligera', 'Armadura media', 'Escudos'],                          weaponProf: ['Armas simples', 'Ballestas'] },
  'Bárbaro':     { armorProf: ['Armadura ligera', 'Armadura media', 'Escudos'],                          weaponProf: ['Armas simples', 'Armas marciales'] },
  'Bardo':       { armorProf: ['Armadura ligera'],                                                        weaponProf: ['Armas simples', 'Ballestas'] },
  'Brujo':       { armorProf: ['Armadura ligera'],                                                        weaponProf: ['Armas simples'] },
  'Clérigo':     { armorProf: ['Armadura ligera', 'Armadura media', 'Escudos'],                          weaponProf: ['Armas simples'] },
  'Druida':      { armorProf: ['Armadura ligera', 'Armadura media', 'Escudos'],                          weaponProf: ['Armas simples'] },
  'Explorador':  { armorProf: ['Armadura ligera', 'Armadura media', 'Escudos'],                          weaponProf: ['Armas simples', 'Armas marciales'] },
  'Guerrero':    { armorProf: ['Armadura ligera', 'Armadura media', 'Armadura pesada', 'Escudos'],       weaponProf: ['Armas simples', 'Armas marciales'] },
  'Hechicero':   { armorProf: [],                                                                         weaponProf: ['Armas simples'] },
  'Mago':        { armorProf: [],                                                                         weaponProf: ['Armas simples'] },
  'Monje':       { armorProf: [],                                                                         weaponProf: ['Armas simples'] },
  'Paladín':     { armorProf: ['Armadura ligera', 'Armadura media', 'Armadura pesada', 'Escudos'],       weaponProf: ['Armas simples', 'Armas marciales'] },
  'Pícaro':      { armorProf: ['Armadura ligera'],                                                        weaponProf: ['Armas simples', 'Ballestas'] },
};

export const TYPE_STYLES = {
  player:  { border: 'border-[#1a3a6b]',   borderL: 'border-l-[#1a3a6b]',   text: 'text-[#1a3a6b]',   ring: 'focus:ring-[#1a3a6b]',   checkedCls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/50',    glow: 'rgba(26,58,107,0.55)'   },
  enemy:   { border: 'border-[#7a1c1c]',   borderL: 'border-l-[#7a1c1c]',   text: 'text-[#7a1c1c]',   ring: 'focus:ring-[#7a1c1c]',   checkedCls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/50',    glow: 'rgba(122,28,28,0.55)'   },
  neutral: { border: 'border-[#8b6914]',   borderL: 'border-l-[#8b6914]',   text: 'text-[#8b6914]',   ring: 'focus:ring-[#8b6914]',   checkedCls: 'bg-[#8b6914]/15 text-[#8b6914] border-[#8b6914]/50',    glow: 'rgba(139,105,20,0.55)'  },
  boss:    { border: 'border-[#4a1c6b]',   borderL: 'border-l-[#4a1c6b]',   text: 'text-[#4a1c6b]',   ring: 'focus:ring-[#4a1c6b]',   checkedCls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/50',    glow: 'rgba(74,28,107,0.55)'   },
};

export const RACES = [
  { id: 'humano',    name: 'Humano',    speed: 30, statBonuses: { str:1, dex:1, con:1, int:1, wis:1, cha:1 }, description: 'Ingenioso (Inspiración Heroica tras descanso largo), Hábil (1 habilidad adicional) y Versátil (+1 Dote de Origen extra).' },
  { id: 'elfo',      name: 'Elfo',      speed: 30, statBonuses: { str:0, dex:2, con:0, int:0, wis:0, cha:0 }, description: 'Visión en la oscuridad 60 pies. Sentidos agudos (Percepción, Perspicacia o Supervivencia). Ascendencia feérica, Trance (4 h) y Linaje élfico (Alto, Bosque o Drow).' },
  { id: 'enano',     name: 'Enano',     speed: 30, statBonuses: { str:0, dex:0, con:2, int:0, wis:0, cha:0 }, hpPerLevel: 1, description: 'Visión en la oscuridad 120 pies. Resistencia enana (veneno). Dureza enana (+1 PG máx. por nivel). Sentido de la piedra (vibraciones a 60 pies).' },
  { id: 'mediano',   name: 'Mediano',   speed: 30, statBonuses: { str:0, dex:2, con:0, int:0, wis:0, cha:0 }, description: 'Suerte (repite 1s en pruebas d20). Valiente (ventaja contra Asustado). Agilidad mediana (pasa por espacios más grandes). Sigiloso por naturaleza.' },
  { id: 'gnomo',     name: 'Gnomo',     speed: 30, statBonuses: { str:0, dex:0, con:0, int:2, wis:0, cha:0 }, description: 'Visión en la oscuridad 60 pies. Astucia gnómica (ventaja en salvaciones de INT, SAB y CAR). Linaje gnómico (Bosque o Rocas).' },
  { id: 'draconido', name: 'Dracónido', speed: 30, statBonuses: { str:2, dex:0, con:0, int:0, wis:0, cha:1 }, description: 'Ascendencia dracónica (resistencia elemental), Arma de aliento (usos = BC), Visión en la oscuridad 60 pies y Vuelo dracónico a Nv. 5.' },
  { id: 'tiflin',    name: 'Tiflín',    speed: 30, statBonuses: { str:0, dex:0, con:0, int:1, wis:0, cha:2 }, description: 'Visión en la oscuridad 60 pies. Legado infernal (Abisal, Ctónico o Infernal: resistencia + conjuros a Nv. 1/3/5) y Presencia sobrenatural (Taumaturgia).' },
  { id: 'aasimar',   name: 'Aasimar',   speed: 30, statBonuses: { str:0, dex:0, con:0, int:0, wis:0, cha:2 }, description: 'Visión en la oscuridad 60 pies. Resistencia necrótica y radiante. Manos sanadoras (curación = BC d4), Portador de luz y Revelación celestial a Nv. 3.' },
  { id: 'goliat',    name: 'Goliat',    speed: 35, statBonuses: { str:2, dex:0, con:1, int:0, wis:0, cha:0 }, description: 'Velocidad 35 pies. Ascendencia gigante (Nube, Fuego, Escarcha, Colina, Piedra o Tormenta), Forma grande a Nv. 5 y Complexión poderosa.' },
  { id: 'orco',      name: 'Orco',      speed: 30, statBonuses: { str:2, dex:0, con:1, int:0, wis:0, cha:0 }, description: 'Visión en la oscuridad 120 pies. Subidón de adrenalina (Correr como acción adicional + PG temporales = BC) y Resistencia implacable (vuelve a 1 PG).' },
  { id: 'semielfo',  name: 'Semielfo (2014)', speed: 30, legacy: true, statBonuses: { str:0, dex:0, con:0, int:0, wis:0, cha:2 }, description: 'Legado 2014. Visión en la oscuridad 60 pies. Herencia feérica: ventaja contra hechizado e inmune al sueño mágico. Competencia en dos habilidades adicionales.' },
  { id: 'semiorco',  name: 'Semiorco (2014)', speed: 30, legacy: true, statBonuses: { str:2, dex:0, con:1, int:0, wis:0, cha:0 }, description: 'Legado 2014. Visión en la oscuridad 60 pies. Aguante implacable (1/descanso largo queda en 1 PG) y Ataques salvajes (+1 dado de daño en crítico).' },
];

export const BACKGROUNDS = [
  { id: 'acolito',      name: 'Acólito',           abilities2024: ['int', 'wis', 'cha'], statBonuses: { str:0, dex:0, con:0, int:1, wis:2, cha:0 }, description: 'Atributos 2024: INT, SAB, CAR · Habilidades: Perspicacia, Religión · Dote de Origen: Iniciado en la Magia (Clérigo).' },
  { id: 'artesano',     name: 'Artesano',          abilities2024: ['str', 'dex', 'int'], statBonuses: { str:0, dex:0, con:0, int:2, wis:0, cha:1 }, description: 'Atributos 2024: FUE, DES, INT · Habilidades: Investigación, Persuasión · Dote de Origen: Artesano.' },
  { id: 'charlatán',    name: 'Charlatán',         abilities2024: ['dex', 'con', 'cha'], statBonuses: { str:0, dex:1, con:0, int:0, wis:0, cha:2 }, description: 'Atributos 2024: DES, CON, CAR · Habilidades: Engaño, Juego de Manos · Dote de Origen: Hábil.' },
  { id: 'criminal',     name: 'Criminal',          abilities2024: ['dex', 'con', 'int'], statBonuses: { str:0, dex:2, con:0, int:1, wis:0, cha:0 }, description: 'Atributos 2024: DES, CON, INT · Habilidades: Juego de Manos, Sigilo · Dote de Origen: Alerta.' },
  { id: 'entretenedor', name: 'Entretenedor',      abilities2024: ['str', 'dex', 'cha'], statBonuses: { str:0, dex:1, con:0, int:0, wis:0, cha:2 }, description: 'Atributos 2024: FUE, DES, CAR · Habilidades: Acrobacias, Actuación · Dote de Origen: Músico.' },
  { id: 'ermitano',     name: 'Ermitaño',          abilities2024: ['con', 'wis', 'cha'], statBonuses: { str:0, dex:0, con:1, int:0, wis:2, cha:0 }, description: 'Atributos 2024: CON, SAB, CAR · Habilidades: Medicina, Religión · Dote de Origen: Sanador.' },
  { id: 'escriba',      name: 'Escriba',           abilities2024: ['dex', 'int', 'wis'], statBonuses: { str:0, dex:0, con:0, int:2, wis:1, cha:0 }, description: 'Atributos 2024: DES, INT, SAB · Habilidades: Investigación, Percepción · Dote de Origen: Hábil.' },
  { id: 'granjero',     name: 'Granjero',          abilities2024: ['str', 'con', 'wis'], statBonuses: { str:1, dex:0, con:2, int:0, wis:0, cha:0 }, description: 'Atributos 2024: FUE, CON, SAB · Habilidades: Trato con Animales, Naturaleza · Dote de Origen: Duro.' },
  { id: 'guardia',      name: 'Guardia',           abilities2024: ['str', 'int', 'wis'], statBonuses: { str:2, dex:0, con:0, int:0, wis:1, cha:0 }, description: 'Atributos 2024: FUE, INT, SAB · Habilidades: Atletismo, Percepción · Dote de Origen: Alerta.' },
  { id: 'guia',         name: 'Guía',              abilities2024: ['dex', 'con', 'wis'], statBonuses: { str:0, dex:1, con:0, int:0, wis:2, cha:0 }, description: 'Atributos 2024: DES, CON, SAB · Habilidades: Sigilo, Supervivencia · Dote de Origen: Iniciado en la Magia (Druida).' },
  { id: 'marinero',     name: 'Marinero',          abilities2024: ['str', 'dex', 'wis'], statBonuses: { str:2, dex:1, con:0, int:0, wis:0, cha:0 }, description: 'Atributos 2024: FUE, DES, SAB · Habilidades: Acrobacias, Percepción · Dote de Origen: Peleador de taberna.' },
  { id: 'mercader',     name: 'Mercader',          abilities2024: ['con', 'int', 'cha'], statBonuses: { str:0, dex:0, con:0, int:1, wis:0, cha:2 }, description: 'Atributos 2024: CON, INT, CAR · Habilidades: Trato con Animales, Persuasión · Dote de Origen: Afortunado.' },
  { id: 'noble',        name: 'Noble',             abilities2024: ['str', 'int', 'cha'], statBonuses: { str:0, dex:0, con:0, int:1, wis:0, cha:2 }, description: 'Atributos 2024: FUE, INT, CAR · Habilidades: Historia, Persuasión · Dote de Origen: Hábil.' },
  { id: 'sabio',        name: 'Sabio',             abilities2024: ['con', 'int', 'wis'], statBonuses: { str:0, dex:0, con:0, int:2, wis:1, cha:0 }, description: 'Atributos 2024: CON, INT, SAB · Habilidades: Arcanos, Historia · Dote de Origen: Iniciado en la Magia (Mago).' },
  { id: 'soldado',      name: 'Soldado',           abilities2024: ['str', 'dex', 'con'], statBonuses: { str:2, dex:0, con:1, int:0, wis:0, cha:0 }, description: 'Atributos 2024: FUE, DES, CON · Habilidades: Atletismo, Intimidación · Dote de Origen: Atacante salvaje.' },
  { id: 'vagabundo',    name: 'Vagabundo',         abilities2024: ['dex', 'wis', 'cha'], statBonuses: { str:0, dex:2, con:0, int:0, wis:1, cha:0 }, description: 'Atributos 2024: DES, SAB, CAR · Habilidades: Perspicacia, Sigilo · Dote de Origen: Afortunado.' },
  { id: 'heroe',        name: 'Héroe Popular (2014)', abilities2024: ['str', 'con', 'wis'], statBonuses: { str:1, dex:0, con:2, int:0, wis:0, cha:0 }, description: 'Legado 2014 · Habilidades: Trato con Animales, Supervivencia · Rasgo: Hospitalidad rústica.' },
  { id: 'forastero',    name: 'Forastero (2014)',     abilities2024: ['str', 'con', 'wis'], statBonuses: { str:1, dex:0, con:0, int:0, wis:2, cha:0 }, description: 'Legado 2014 · Habilidades: Atletismo, Supervivencia · Rasgo: Naturaleza salvaje.' },
];

export const SKILLS = [
  { key: 'atletismo',      label: 'Atletismo',       ability: 'str' },
  { key: 'acrobacias',     label: 'Acrobacias',      ability: 'dex' },
  { key: 'juegoDeManos',   label: 'Juego de Manos',  ability: 'dex' },
  { key: 'sigilo',         label: 'Sigilo',           ability: 'dex' },
  { key: 'arcanos',        label: 'Arcanos',          ability: 'int' },
  { key: 'historia',       label: 'Historia',         ability: 'int' },
  { key: 'investigacion',  label: 'Investigación',    ability: 'int' },
  { key: 'naturaleza',     label: 'Naturaleza',       ability: 'int' },
  { key: 'religion',       label: 'Religión',         ability: 'int' },
  { key: 'tratoAnimales',  label: 'T. Animales',      ability: 'wis' },
  { key: 'perspicacia',    label: 'Perspicacia',      ability: 'wis' },
  { key: 'medicina',       label: 'Medicina',         ability: 'wis' },
  { key: 'percepcion',     label: 'Percepción',       ability: 'wis' },
  { key: 'supervivencia',  label: 'Supervivencia',    ability: 'wis' },
  { key: 'engano',         label: 'Engaño',           ability: 'cha' },
  { key: 'intimidacion',   label: 'Intimidación',     ability: 'cha' },
  { key: 'actuacion',      label: 'Actuación',        ability: 'cha' },
  { key: 'persuasion',     label: 'Persuasión',       ability: 'cha' },
];

// Fixed skill proficiencies granted by each background (by background id)
export const BACKGROUND_SKILL_PROFS = {
  'acolito':      ['perspicacia', 'religion'],
  'artesano':     ['investigacion', 'persuasion'],
  'charlatán':    ['engano', 'juegoDeManos'],
  'criminal':     ['juegoDeManos', 'sigilo'],
  'entretenedor': ['acrobacias', 'actuacion'],
  'ermitano':     ['medicina', 'religion'],
  'escriba':      ['investigacion', 'percepcion'],
  'granjero':     ['tratoAnimales', 'naturaleza'],
  'guardia':      ['atletismo', 'percepcion'],
  'guia':         ['sigilo', 'supervivencia'],
  'marinero':     ['acrobacias', 'percepcion'],
  'mercader':     ['tratoAnimales', 'persuasion'],
  'noble':        ['historia', 'persuasion'],
  'sabio':        ['arcanos', 'historia'],
  'soldado':      ['atletismo', 'intimidacion'],
  'vagabundo':    ['perspicacia', 'sigilo'],
  'heroe':        ['tratoAnimales', 'supervivencia'],
  'forastero':    ['atletismo', 'supervivencia'],
};

// Fixed skill proficiencies granted by each race (by race id)
export const RACE_SKILL_PROFS = {
  'elfo': ['percepcion'],
};

// Skill pool available for class skill proficiency picks (not auto-applied, used for UI hints)
export const CLASS_SKILL_POOL = {
  'Artificiero': ['arcanos', 'historia', 'investigacion', 'medicina', 'naturaleza', 'percepcion', 'sigilo'],
  'Bárbaro':     ['tratoAnimales', 'atletismo', 'intimidacion', 'naturaleza', 'percepcion', 'supervivencia'],
  'Bardo':       ['acrobacias', 'tratoAnimales', 'arcanos', 'atletismo', 'engano', 'historia', 'perspicacia', 'intimidacion', 'investigacion', 'naturaleza', 'percepcion', 'actuacion', 'persuasion', 'religion', 'juegoDeManos', 'sigilo', 'medicina', 'supervivencia'],
  'Clérigo':     ['historia', 'perspicacia', 'medicina', 'persuasion', 'religion'],
  'Druida':      ['arcanos', 'tratoAnimales', 'perspicacia', 'medicina', 'naturaleza', 'percepcion', 'religion', 'supervivencia'],
  'Explorador':  ['tratoAnimales', 'atletismo', 'perspicacia', 'investigacion', 'naturaleza', 'percepcion', 'sigilo', 'supervivencia'],
  'Guerrero':    ['acrobacias', 'tratoAnimales', 'atletismo', 'historia', 'perspicacia', 'intimidacion', 'percepcion', 'supervivencia'],
  'Hechicero':   ['arcanos', 'engano', 'perspicacia', 'intimidacion', 'persuasion', 'religion'],
  'Mago':        ['arcanos', 'historia', 'perspicacia', 'investigacion', 'medicina', 'religion'],
  'Monje':       ['acrobacias', 'atletismo', 'historia', 'perspicacia', 'religion', 'sigilo'],
  'Paladín':     ['atletismo', 'perspicacia', 'intimidacion', 'medicina', 'persuasion', 'religion'],
  'Pícaro':      ['acrobacias', 'atletismo', 'engano', 'perspicacia', 'intimidacion', 'investigacion', 'percepcion', 'actuacion', 'persuasion', 'juegoDeManos', 'sigilo'],
  'Brujo':       ['arcanos', 'engano', 'historia', 'intimidacion', 'investigacion', 'naturaleza', 'religion'],
};

// ── Open5e translation maps (UI labels only, data files stay in English) ──

export const OPEN5E_DAMAGE_TYPE_ES = {
  'slashing':    'Cortante',
  'piercing':    'Perforante',
  'bludgeoning': 'Contundente',
  'acid':        'Ácido',
  'cold':        'Frío',
  'fire':        'Fuego',
  'force':       'Fuerza',
  'lightning':   'Relámpago',
  'necrotic':    'Necrótico',
  'poison':      'Veneno',
  'psychic':     'Psíquico',
  'radiant':     'Radiante',
  'thunder':     'Trueno',
};

export const OPEN5E_CATEGORY_ES = {
  'Simple Melee Weapons':    'Armas Simples CaC',
  'Simple Ranged Weapons':   'Armas Simples a Distancia',
  'Martial Melee Weapons':   'Armas Marciales CaC',
  'Martial Ranged Weapons':  'Armas Marciales a Distancia',
  'Ammunition':              'Munición',
  'Adventuring Gear':        'Equipo de Aventurero',
  'Armor':                   'Armadura',
  'Tool':                    'Herramienta',
  'Vehicle':                 'Vehículo',
  'Treasure':                'Tesoro',
  'Scroll':                  'Pergamino',
  'Ring':                    'Anillo',
  'Rod':                     'Vara',
  'Staff':                   'Bastón',
  'Wand':                    'Varita',
  'Wondrous Item':           'Objeto Maravilloso',
  'Weapon':                  'Arma',
  'Potion':                  'Poción',
  'Armor (light)':           'Armadura (ligera)',
  'Armor (medium)':          'Armadura (media)',
  'Armor (heavy)':           'Armadura (pesada)',
  'Shield':                  'Escudo',
};

export const OPEN5E_PROPERTY_ES = {
  'finesse':      'Sutileza',
  'light':        'Ligera',
  'thrown':       'Arrojadiza',
  'two-handed':   'A dos manos',
  'versatile':    'Versátil',
  'reach':        'Alcance',
  'heavy':        'Pesada',
  'loading':      'Carga',
  'ammunition':   'Munición',
  'special':      'Especial',
  'ranged':       'A distancia',
  'silvered':     'Plateada',
  'lance':        'Lanza',
  'net':          'Red',
};

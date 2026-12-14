// D&D 2024 / 5e Feats (Dotes) catalog in Spanish with structured prerequisite validation.

export const FEAT_CATEGORIES = {
  origin:   { id: 'origin',   label: 'Origen (Nv. 1+)',      short: 'Origen',  color: '#1a5c2a', bg: 'rgba(26,92,42,0.12)',   border: 'rgba(26,92,42,0.35)' },
  general:  { id: 'general',  label: 'General (Nv. 4+)',     short: 'General', color: '#1a3a6b', bg: 'rgba(26,58,107,0.12)',  border: 'rgba(26,58,107,0.35)' },
  fighting: { id: 'fighting', label: 'Estilo de Combate',    short: 'Estilo',  color: '#7a1c1c', bg: 'rgba(122,28,28,0.12)',  border: 'rgba(122,28,28,0.35)' },
  epic:     { id: 'epic',     label: 'Bendición Épica (19+)',short: 'Épica',   color: '#6b1a8b', bg: 'rgba(107,26,139,0.12)', border: 'rgba(107,26,139,0.38)' },
};

export const STAT_LABELS_ES = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

const SPELLCASTING_CLASSES = new Set([
  'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Hechicero', 'Mago', 'Paladín', 'Artífice', 'Artificiero',
]);

const FIGHTING_STYLE_UNLOCK_LEVEL = {
  'Guerrero': 1,
  'Paladín': 2,
  'Explorador': 2,
};

export function getFightingStyleUnlockLevel(characterClass = '') {
  return FIGHTING_STYLE_UNLOCK_LEVEL[characterClass] ?? null;
}

export function hasFightingStyleFeature(characterClass = '', level = 1) {
  const unlockLv = getFightingStyleUnlockLevel(characterClass);
  if (!unlockLv) return false;
  return (parseInt(level, 10) || 1) >= unlockLv;
}

export function getAsiLevelsForClass(characterClass = '') {
  if (characterClass === 'Guerrero') return [4, 6, 8, 12, 14, 16, 19];
  if (characterClass === 'Pícaro') return [4, 8, 10, 12, 16, 19];
  return [4, 8, 12, 16, 19];
}

export const FEATS = [
  // ═══════════════════════════════════════════════════════════════════════════
  // DOTES DE ORIGEN (Nivel 1+ · Trasfondos / Humano / cualquier nivel)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'alerta',
    name: 'Alerta',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Sumas tu Bonificador de Competencia a Iniciativa y puedes intercambiar iniciativa con un aliado voluntario.',
    description: 'Competencia en Iniciativa: cuando tiras Iniciativa, puedes sumar tu Bonificador de Competencia a la tirada. Intercambio de Iniciativa: justo después de tirar Iniciativa, puedes intercambiar tu resultado con el de un aliado voluntario en el mismo combate (no puede usarse si tú o el aliado estáis Incapacitados).',
  },
  {
    id: 'afortunado',
    name: 'Afortunado',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Puntos de Suerte iguales a tu Bon. Competencia para darte Ventaja o imponer Desventaja a un ataque contra ti.',
    description: 'Tienes un número de puntos de Suerte igual a tu Bonificador de Competencia (se recuperan con un Descanso Largo). Ventaja: al hacer una Prueba d20, puedes gastar 1 punto de Suerte para tener Ventaja. Desventaja: cuando una criatura hace una tirada de ataque contra ti, puedes gastar 1 punto de Suerte para imponer Desventaja en esa tirada.',
  },
  {
    id: 'duro',
    name: 'Duro',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    hpPerLevel: 2,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Tus PG máximos aumentan en +2 por cada nivel de personaje (ahora y cada vez que subas de nivel).',
    description: 'Tus Puntos de Golpe máximos aumentan en una cantidad igual al doble de tu nivel de personaje cuando obtienes esta dote. Cada vez que subes de nivel posteriormente, tus PG máximos aumentan en 2 puntos adicionales.',
  },
  {
    id: 'iniciado-magia',
    name: 'Iniciado en la Magia',
    category: 'origin',
    repeatable: true,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Aprendes 2 trucos y 1 conjuro de nivel 1 (Clérigo, Druida o Mago) que puedes lanzar 1 vez gratis por Descanso Largo.',
    description: 'Elige la lista de Clérigo, Druida o Mago y tu aptitud mágica (INT, SAB o CAR). Aprendes 2 trucos y siempre tienes preparado 1 conjuro de nivel 1 de esa lista. Puedes lanzarlo una vez sin gastar espacio de conjuro (se recarga en Descanso Largo) y también usando tus propios espacios.',
  },
  {
    id: 'atacante-salvaje',
    name: 'Atacante salvaje',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Una vez por turno al impactar con un arma, tira dos veces los dados de daño del arma y elige el mayor.',
    description: 'Te has entrenado para infligir golpes particularmente dañinos. Una vez por turno cuando impactes a un objetivo con un arma, puedes tirar dos veces los dados de daño del arma y usar cualquiera de los dos resultados contra el objetivo.',
  },
  {
    id: 'sanador',
    name: 'Sanador',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Usa botiquín de sanador para curar (Dado de Golpe + BC) y repite los 1 en tus dados de curación.',
    description: 'Médico de combate: con una acción de Utilizar y 1 uso de un botiquín de sanador, una criatura a 5 pies puede gastar 1 de sus Dados de Golpe y recuperar ese resultado + tu Bonificador de Competencia. Repetición curativa: cuando tires dados para restaurar PG con un conjuro o esta dote, puedes repetir cualquier 1 (debes quedarte con el nuevo resultado).',
  },
  {
    id: 'habil',
    name: 'Hábil',
    category: 'origin',
    repeatable: true,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Ganas competencia en cualquier combinación de 3 habilidades o herramientas a tu elección.',
    description: 'Ganas competencia en cualquier combinación de tres habilidades o herramientas de tu elección. Puedes elegir esta dote más de una vez.',
  },
  {
    id: 'peleador-taberna',
    name: 'Peleador de taberna',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Golpes desarmados hacen 1d4+FUE, repites 1 en daño, competencia en armas improvisadas y empujas 5 pies.',
    description: 'Golpe desarmado mejorado: haces 1d4 + mod. FUE contundente y puedes repetir los 1 en daño desarmado. Armas improvisadas: tienes competencia con ellas. Empujón: una vez por turno al impactar con un golpe desarmado en tu acción de Atacar, puedes empujar al objetivo 5 pies.',
  },
  {
    id: 'musico',
    name: 'Músico',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Competencia en 3 instrumentos musicales; al terminar un Descanso Corto/Largo das Inspiración Heroica a aliados.',
    description: 'Ganas competencia con 3 instrumentos musicales. Canción alentadora: al terminar un Descanso Corto o Largo, puedes tocar una melodía para otorgar Inspiración Heroica a un número de aliados que te escuchen igual a tu Bonificador de Competencia.',
  },
  {
    id: 'artesano',
    name: 'Artesano',
    category: 'origin',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, label: 'Ninguno' },
    summary: 'Competencia en 3 herramientas de artesano, 20% de descuento en objetos no mágicos y fabricación rápida tras descanso.',
    description: 'Ganas competencia con 3 herramientas de artesano. Descuento: obtienes un 20% de descuento al comprar equipo no mágico. Fabricación rápida: tras un Descanso Largo puedes fabricar temporalmente un objeto sencillo de equipo hasta el siguiente descanso largo.',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DOTES GENERALES (Nivel 4+)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'asi',
    name: 'Mejora de Característica (ASI)',
    category: 'general',
    repeatable: true,
    asiMode: 'asi2', // +2 to one stat OR +1 to two stats (max 20)
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: 'Aumenta una puntuación de característica en +2, o dos puntuaciones en +1 cada una (máximo 20).',
    description: 'Aumenta una característica de tu elección en 2, o dos características de tu elección en 1 (hasta un máximo de 20). Puedes tomar esta dote varias veces al subir de nivel.',
  },
  {
    id: 'conjurador-guerra',
    name: 'Conjurador de guerra',
    category: 'general',
    repeatable: false,
    asiOptions: ['int', 'wis', 'cha'],
    prereq: { minLevel: 4, spellcasting: true, label: 'Nivel 4+, Lanzador de conjuros' },
    summary: '+1 INT/SAB/CAR, Ventaja en Concentración, conjuros como Ataque de Oportunidad y somáticos con armas/escudo.',
    description: 'Mejora de característica: +1 INT, SAB o CAR (máx. 20). Concentración: tienes Ventaja en salvaciones de CON para mantener Concentración. Conjuro reactivo: cuando una criatura provoca un ataque de oportunidad, puedes usar tu Reacción para lanzarle un conjuro de 1 acción dirigido solo a ella. Componentes somáticos: puedes hacerlos incluso sosteniendo armas o un escudo.',
  },
  {
    id: 'centinela',
    name: 'Centinela',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 FUE/DES, tus Ataques de Oportunidad reducen velocidad a 0 y castigas a quien ataque a aliados o use Retirarse.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Guardián: inmediatamente después de que una criatura a 5 pies use Retirarse o ataque a un objetivo distinto de ti, puedes hacer un ataque de oportunidad contra ella. Detener: cuando impactas con un ataque de oportunidad, la velocidad del objetivo se reduce a 0 hasta el final del turno actual.',
  },
  {
    id: 'maestro-armas-pesadas',
    name: 'Maestro de armas pesadas',
    category: 'general',
    repeatable: false,
    asiOptions: ['str'],
    prereq: { minLevel: 4, stats: { str: 13 }, label: 'Nivel 4+, FUE 13+' },
    summary: '+1 FUE, añades tu Bon. Competencia al daño con armas Pesadas y ataque extra como Acción Adicional al hacer crítico o derrotar.',
    description: 'Mejora de característica: +1 FUE (máx. 20). Maestría con armas pesadas: al impactar con un arma con la propiedad Pesada durante tu acción de Atacar, sumas tu Bonificador de Competencia al daño. Hender: al lograr un crítico o reducir una criatura a 0 PG con arma cuerpo a cuerpo, puedes hacer 1 ataque adicional como Acción Adicional.',
  },
  {
    id: 'francotirador',
    name: 'Francotirador',
    category: 'general',
    repeatable: false,
    asiOptions: ['dex'],
    prereq: { minLevel: 4, stats: { dex: 13 }, label: 'Nivel 4+, DES 13+' },
    summary: '+1 DES, ignoras cobertura ½ y ¾ a distancia, sin desventaja a 5 pies ni en alcance largo.',
    description: 'Mejora de característica: +1 DES (máx. 20). Ignorar cobertura: tus ataques a distancia ignoran cobertura media y tres cuartos. Disparo a bocajarro: estar a 5 pies de un enemigo no impone Desventaja a tus ataques a distancia. Largo alcance: atacar a alcance largo no impone Desventaja.',
  },
  {
    id: 'experto-ballestas',
    name: 'Experto en ballestas',
    category: 'general',
    repeatable: false,
    asiOptions: ['dex'],
    prereq: { minLevel: 4, stats: { dex: 13 }, label: 'Nivel 4+, DES 13+' },
    summary: '+1 DES, ignoras Recarga en ballestas, disparas cuerpo a cuerpo sin desventaja y sumas mod. al ataque adicional con ballesta de mano.',
    description: 'Mejora de característica: +1 DES (máx. 20). Ignorar Recarga: ignoras la propiedad Recarga de las ballestas y puedes cargarlas aunque no tengas una mano libre. Disparo a bocajarro: no tienes Desventaja al disparar a 5 pies de un enemigo. Doble empuñadura: sumas tu modificador al daño del ataque adicional de la propiedad Ligera con ballestas.',
  },
  {
    id: 'maestro-armas-asta',
    name: 'Maestro de armas de asta',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, anyStat: { str: 13, dex: 13 }, label: 'Nivel 4+, FUE o DES 13+' },
    summary: '+1 FUE/DES, ataque adicional 1d4 con el extremo opuesto y golpe reactivo cuando un enemigo entra en tu alcance.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Golpe con el asta: tras usar la acción de Atacar con bastón, lanza o arma Pesada con Alcance, puedes atacar como Acción Adicional (1d4 contundente). Golpe reactivo: cuando una criatura entra en tu alcance, puedes usar tu Reacción para hacer un ataque cuerpo a cuerpo contra ella.',
  },
  {
    id: 'resistente',
    name: 'Resistente',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 a una característica elegida y ganas competencia en las tiradas de salvación de esa característica.',
    description: 'Elige una característica en la que aún no tengas competencia en salvaciones. Aumenta esa característica en +1 (máx. 20) y ganas competencia en las tiradas de salvación con esa característica.',
  },
  {
    id: 'veloz',
    name: 'Veloz',
    category: 'general',
    repeatable: false,
    asiOptions: ['dex', 'con'],
    prereq: { minLevel: 4, stats: { con: 13 }, label: 'Nivel 4+, CON 13+' },
    summary: '+1 DES/CON, +10 pies a tu velocidad, ignoras terreno difícil al Correr y los ataques de oportunidad contra ti tienen Desventaja.',
    description: 'Mejora de característica: +1 DES o CON (máx. 20). Aumento de velocidad: tu velocidad aumenta en 10 pies. Correr por terreno difícil: al usar la acción de Correr, el terreno difícil no te cuesta movimiento extra. Movimiento ágil: los ataques de oportunidad contra ti se hacen con Desventaja.',
  },
  {
    id: 'tocado-feericos',
    name: 'Tocado por los feéricos',
    category: 'general',
    repeatable: false,
    asiOptions: ['int', 'wis', 'cha'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 INT/SAB/CAR, aprendes Paso brumoso y 1 conjuro de Nv. 1 (Adivinación o Encantamiento), 1 uso gratis por Descanso Largo.',
    description: 'Mejora de característica: +1 INT, SAB o CAR (máx. 20). Magia feérica: siempre tienes preparados Paso brumoso y un conjuro de nivel 1 de Adivinación o Encantamiento. Puedes lanzar cada uno 1 vez sin espacio por Descanso Largo y también con tus espacios de conjuro.',
  },
  {
    id: 'tocado-sombras',
    name: 'Tocado por las sombras',
    category: 'general',
    repeatable: false,
    asiOptions: ['int', 'wis', 'cha'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 INT/SAB/CAR, aprendes Invisibilidad y 1 conjuro de Nv. 1 (Ilusión o Nigromancia), 1 uso gratis por Descanso Largo.',
    description: 'Mejora de característica: +1 INT, SAB o CAR (máx. 20). Magia sombría: siempre tienes preparados Invisibilidad y un conjuro de nivel 1 de Ilusión o Nigromancia. Puedes lanzar cada uno 1 vez sin espacio por Descanso Largo y también con tus espacios.',
  },
  {
    id: 'telequinetico',
    name: 'Telequinético',
    category: 'general',
    repeatable: false,
    asiOptions: ['int', 'wis', 'cha'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 INT/SAB/CAR, Mano de mago invisible (+30 pies si ya la tienes) y empujón telequinético de 5 pies como Acción Adicional.',
    description: 'Mejora de característica: +1 INT, SAB o CAR (máx. 20). Telequinesis menor: aprendes Mano de mago (invisible, sin componentes; +30 pies de alcance si ya la conocías). Empujón telequinético: como Acción Adicional, intenta empujar o atraer 5 pies a una criatura a 30 pies (salvación FUE CD 8 + BC + mod.).',
  },
  {
    id: 'maestro-escudos',
    name: 'Maestro de escudos',
    category: 'general',
    repeatable: false,
    asiOptions: ['str'],
    prereq: { minLevel: 4, armorProf: 'shield', label: 'Nivel 4+, Competencia con Escudos' },
    summary: '+1 FUE, golpe con escudo (derribar o empujar 5 pies) tras atacar y Reacción para anular daño en salvaciones de DES superadas.',
    description: 'Mejora de característica: +1 FUE (máx. 20). Golpe con escudo: una vez por turno al impactar con arma en tu acción de Atacar, el objetivo hace salvación FUE o queda Derribado o empujado 5 pies. Interponer escudo: si superas una salvación de DES para recibir mitad de daño, usa tu Reacción para no recibir daño alguno.',
  },
  {
    id: 'maestro-armaduras-pesadas',
    name: 'Maestro de armaduras pesadas',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'con'],
    prereq: { minLevel: 4, armorProf: 'heavy', label: 'Nivel 4+, Competencia en Armadura Pesada' },
    summary: '+1 FUE/CON y reduces el daño contundente, perforante y cortante recibido en una cantidad igual a tu Bon. Competencia.',
    description: 'Mejora de característica: +1 FUE o CON (máx. 20). Reducción de daño: mientras llevas armadura pesada, cualquier daño contundente, perforante o cortante que recibas de ataques se reduce en una cantidad igual a tu Bonificador de Competencia.',
  },
  {
    id: 'maestro-armaduras-medias',
    name: 'Maestro de armaduras medias',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, armorProf: 'medium', label: 'Nivel 4+, Competencia en Armadura Media' },
    summary: '+1 FUE/DES y puedes sumar hasta +3 de DES (en lugar de +2) a tu CA con armadura media.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Portador ágil: mientras llevas armadura media, puedes sumar hasta +3 de tu modificador de Destreza a tu Clase de Armadura (en vez de +2) si tienes DES 16 o superior.',
  },
  {
    id: 'luchador-dos-armas',
    name: 'Luchador con dos armas',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 FUE/DES, ataque extra como Acción Adicional con cualquier arma de una mano y desenfundas/guardas 2 armas a la vez.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Combate dual mejorado: al atacar con un arma Ligera en tu acción de Atacar, puedes hacer un ataque extra como Acción Adicional con otra arma cuerpo a cuerpo que no tenga la propiedad Dos Manos. Desenfundado rápido: puedes sacar o guardar dos armas a la vez.',
  },
  {
    id: 'lider-inspirador',
    name: 'Líder inspirador',
    category: 'general',
    repeatable: false,
    asiOptions: ['wis', 'cha'],
    prereq: { minLevel: 4, anyStat: { wis: 13, cha: 13 }, label: 'Nivel 4+, SAB o CAR 13+' },
    summary: '+1 SAB/CAR; tras un Descanso Corto o Largo otorgas PG temporales (tu nivel + mod. SAB/CAR) hasta a 6 aliados.',
    description: 'Mejora de característica: +1 SAB o CAR (máx. 20). Actuación alentadora: al terminar un Descanso Corto o Largo, hasta 6 aliados a 30 pies que te escuchen ganan Puntos de Golpe temporales iguales a tu nivel + tu modificador de SAB o CAR.',
  },
  {
    id: 'adepto-elemental',
    name: 'Adepto elemental',
    category: 'general',
    repeatable: true,
    asiOptions: ['int', 'wis', 'cha'],
    prereq: { minLevel: 4, spellcasting: true, label: 'Nivel 4+, Lanzador de conjuros' },
    summary: '+1 INT/SAB/CAR, elige un elemento (Ácido/Frío/Fuego/Relámpago/Trueno): ignoras Resistencia y los 1 en daño cuentan como 2.',
    description: 'Mejora de característica: +1 INT, SAB o CAR (máx. 20). Maestría energética: elige Ácido, Frío, Fuego, Relámpago o Trueno. Los conjuros que lances ignoran la Resistencia a ese tipo de daño, y cualquier 1 en los dados de daño de ese tipo cuenta como 2.',
  },
  {
    id: 'observador',
    name: 'Observador',
    category: 'general',
    repeatable: false,
    asiOptions: ['int', 'wis'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 INT/SAB, competencia o pericia en Perspicacia/Investigación/Percepción y acción de Buscar como Acción Adicional.',
    description: 'Mejora de característica: +1 INT o SAB (máx. 20). Observador perspicaz: elige Perspicacia, Investigación o Percepción; ganas competencia (o Pericia si ya la tenías). Búsqueda rápida: puedes usar la acción de Buscar como Acción Adicional.',
  },
  {
    id: 'aplastador',
    name: 'Aplastador',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'con'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 FUE/CON, 1 vez/turno empujas 5 pies con daño contundente y tus críticos dan Ventaja a todos los ataques contra ese objetivo.',
    description: 'Mejora de característica: +1 FUE o CON (máx. 20). Empujón: una vez por turno al hacer daño contundente, puedes mover al objetivo 5 pies a un espacio desocupado (hasta un tamaño mayor que tú). Crítico mejorado: si logras un crítico contundente, todas las tiradas de ataque contra esa criatura tienen Ventaja hasta el inicio de tu siguiente turno.',
  },
  {
    id: 'perforador',
    name: 'Perforador',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 FUE/DES, 1 vez/turno repites 1 dado de daño perforante y tus críticos perforantes añaden +1 dado de daño extra.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Perforar: una vez por turno al hacer daño perforante, puedes repetir uno de los dados de daño. Crítico mejorado: cuando logras un golpe crítico perforante, tiras un dado de daño adicional del arma.',
  },
  {
    id: 'cortador',
    name: 'Cortador',
    category: 'general',
    repeatable: false,
    asiOptions: ['str', 'dex'],
    prereq: { minLevel: 4, label: 'Nivel 4+' },
    summary: '+1 FUE/DES, 1 vez/turno reduces en 10 pies la velocidad con daño cortante y tus críticos imponen Desventaja a sus ataques.',
    description: 'Mejora de característica: +1 FUE o DES (máx. 20). Desgarro: una vez por turno al infligir daño cortante, reduces la velocidad del objetivo en 10 pies hasta el inicio de tu siguiente turno. Crítico mejorado: al lograr un crítico cortante, el objetivo tiene Desventaja en tiradas de ataque hasta tu siguiente turno.',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // ESTILOS DE COMBATE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'estilo-arqueria',
    name: 'Estilo: Arquería',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate (Guerrero, Paladín, Explorador)' },
    summary: 'Ganas un bonificador de +2 a las tiradas de ataque que realices con armas a distancia.',
    description: 'Ganas un bonificador de +2 a las tiradas de ataque que hagas con armas a distancia.',
  },
  {
    id: 'estilo-defensa',
    name: 'Estilo: Defensa',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate' },
    summary: 'Ganas +1 a tu Clase de Armadura mientras lleves armadura ligera, media o pesada.',
    description: 'Mientras lleves armadura ligera, media o pesada, ganas un bonificador de +1 a tu Clase de Armadura.',
  },
  {
    id: 'estilo-duelo',
    name: 'Estilo: Duelo',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate' },
    summary: '+2 al daño cuando empuñas un arma cuerpo a cuerpo en una mano y ninguna otra arma (puedes usar escudo).',
    description: 'Cuando sostienes un arma cuerpo a cuerpo en una mano y ninguna otra arma, ganas un bonificador de +2 a las tiradas de daño con esa arma.',
  },
  {
    id: 'estilo-armas-grandes',
    name: 'Estilo: Armas grandes',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate' },
    summary: 'Con armas a dos manos o versátiles (a 2 manos), cualquier 1 o 2 en los dados de daño cuenta como 3.',
    description: 'Cuando tiras daño por un ataque con un arma cuerpo a cuerpo que sostienes con dos manos (propiedad Dos Manos o Versátil), puedes tratar cualquier resultado de 1 o 2 en el dado de daño como un 3.',
  },
  {
    id: 'estilo-dos-armas',
    name: 'Estilo: Combate con dos armas',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate' },
    summary: 'Sumas tu modificador de característica al daño del ataque adicional de la propiedad Ligera.',
    description: 'Cuando haces un ataque extra como resultado de usar un arma con la propiedad Ligera, puedes sumar tu modificador de característica al daño de ese ataque si aún no lo estás sumando.',
  },
  {
    id: 'estilo-proteccion',
    name: 'Estilo: Protección',
    category: 'fighting',
    repeatable: false,
    asiOptions: null,
    prereq: { minLevel: 1, fightingStyle: true, label: 'Rasgo Estilo de Combate' },
    summary: 'Reacción con escudo para imponer Desventaja a ataques contra un aliado a 5 pies hasta tu siguiente turno.',
    description: 'Cuando una criatura que puedas ver ataca a un objetivo distinto de ti a 5 pies, puedes usar tu Reacción para interponer tu escudo e imponer Desventaja en esa tirada de ataque y en las siguientes contra ese aliado hasta el inicio de tu siguiente turno.',
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // BENDICIONES ÉPICAS (Nivel 19+)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'epica-combate',
    name: 'Bendición de Destreza en Combate',
    category: 'epic',
    repeatable: false,
    maxStatCap: 30,
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 19, label: 'Nivel 19+' },
    summary: '+1 a cualquier atributo (máx. 30); una vez por turno puedes convertir un ataque fallado en impacto.',
    description: 'Aumenta una característica en +1 (máx. 30). Puntería sin par: cuando fallas una tirada de ataque, puedes elegir impactar en su lugar (una vez por turno).',
  },
  {
    id: 'epica-velocidad',
    name: 'Bendición de la Velocidad',
    category: 'epic',
    repeatable: false,
    maxStatCap: 30,
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 19, label: 'Nivel 19+' },
    summary: '+1 a cualquier atributo (máx. 30), +30 pies a tu velocidad y Acción Adicional para Retirarse y librarte de Apresado.',
    description: 'Aumenta una característica en +1 (máx. 30). Velocidad prodigiosa: tu velocidad aumenta en 30 pies. Artista del escape: como Acción Adicional puedes usar Retirarse y terminar la condición Apresado sobre ti.',
  },
  {
    id: 'epica-recuperacion',
    name: 'Bendición de la Recuperación',
    category: 'epic',
    repeatable: false,
    maxStatCap: 30,
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 19, label: 'Nivel 19+' },
    summary: '+1 a cualquier atributo (máx. 30), sobrevives al caer a 0 PG (1/Descanso Largo) y reserva de 10d10 de curación.',
    description: 'Aumenta una característica en +1 (máx. 30). Último aliento: si bajas a 0 PG, quedas con la mitad de tus PG máximos (1 vez por Descanso Largo). Recuperar vitalidad: tienes una reserva de 10d10 que puedes gastar como Acción Adicional para curarte.',
  },
  {
    id: 'epica-viaje',
    name: 'Bendición del Viaje Dimensional',
    category: 'epic',
    repeatable: false,
    maxStatCap: 30,
    asiOptions: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
    prereq: { minLevel: 19, label: 'Nivel 19+' },
    summary: '+1 a cualquier atributo (máx. 30); tras Atacar o lanzar Magia puedes teletransportarte 30 pies.',
    description: 'Aumenta una característica en +1 (máx. 30). Pasos parpadeantes: inmediatamente después de realizar la acción de Atacar o de Magia, puedes teletransportarte hasta 30 pies a un espacio desocupado que puedas ver.',
  },
];

/**
 * Evaluates whether `creature` meets all prerequisites for `feat`.
 * Returns { eligible: boolean, reasons: string[] }.
 */
export function getFeatEligibility(feat, creature) {
  if (!feat) return { eligible: false, reasons: ['Dote inválida'] };
  const reasons = [];
  const existingFeats = Array.isArray(creature?.feats) ? creature.feats : [];

  if (!feat.repeatable && existingFeats.some(f => f.id === feat.id || f.name === feat.name)) {
    reasons.push('Ya tienes esta dote');
  }

  const pr = feat.prereq || {};
  const level = Math.max(1, parseInt(creature?.characterLevel, 10) || 1);
  if (pr.minLevel && level < pr.minLevel) {
    reasons.push(`Requiere Nivel ${pr.minLevel}+ (actual: Nv. ${level})`);
  }

  if (pr.stats) {
    for (const [statKey, minVal] of Object.entries(pr.stats)) {
      const cur = parseInt(creature?.stats?.[statKey], 10);
      if (Number.isNaN(cur) || cur < minVal) {
        reasons.push(`Requiere ${STAT_LABELS_ES[statKey] || statKey} ${minVal}+ (actual: ${Number.isNaN(cur) ? '—' : cur})`);
      }
    }
  }

  if (pr.anyStat) {
    const entries = Object.entries(pr.anyStat);
    const passesAny = entries.some(([statKey, minVal]) => {
      const cur = parseInt(creature?.stats?.[statKey], 10);
      return !Number.isNaN(cur) && cur >= minVal;
    });
    if (!passesAny) {
      const text = entries.map(([k, v]) => `${STAT_LABELS_ES[k] || k} ${v}+`).join(' o ');
      reasons.push(`Requiere ${text}`);
    }
  }

  if (pr.spellcasting) {
    const isCasterClass = SPELLCASTING_CLASSES.has(creature?.characterClass);
    const hasSpells = (creature?.spells || []).length > 0;
    const hasSpellAbility = Boolean(creature?.spellcastingAbility);
    if (!isCasterClass && !hasSpells && !hasSpellAbility) {
      reasons.push('Requiere rasgo Lanzamiento de Conjuros o Magia de Pacto');
    }
  }

  if (pr.armorProf) {
    const profs = Array.isArray(creature?.armorProf) ? creature.armorProf : [];
    const labelMap = { light: 'Armadura Ligera', medium: 'Armadura Media', heavy: 'Armadura Pesada', shield: 'Escudos' };
    if (!profs.includes(pr.armorProf)) {
      reasons.push(`Requiere competencia en ${labelMap[pr.armorProf] || pr.armorProf}`);
    }
  }

  if (pr.fightingStyle) {
    const unlockLv = getFightingStyleUnlockLevel(creature?.characterClass);
    if (!unlockLv) {
      reasons.push('Requiere rasgo Estilo de Combate (Guerrero Nv. 1, Paladín o Explorador Nv. 2)');
    } else if (level < unlockLv) {
      reasons.push(`${creature.characterClass} desbloquea Estilo de Combate en Nivel ${unlockLv} (actual: Nv. ${level})`);
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
  };
}

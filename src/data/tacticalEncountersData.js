/**
 * Catálogo curado de Mecánicas de Combate, Superficies (DOS2/BG3),
 * Peligros Ambientales (Threats), Relojes (Timers) y Juguetes del Mapa (Treats).
 *
 * 100% offline, determinista y agnóstico al monstruo (ideal para homebrew).
 * Todas las CDs, bonos de ataque y dados de daño escalan automáticamente al nivel del grupo.
 */

export function getTierScaling(level = 3) {
  const lv = Math.max(1, Math.min(20, parseInt(level, 10) || 3));
  if (lv <= 4) {
    return { tier: 1, dc: 12, highDc: 13, hit: '+4', light: '1d6', medium: '2d6', heavy: '3d6' };
  }
  if (lv <= 8) {
    return { tier: 2, dc: 14, highDc: 15, hit: '+6', light: '2d6', medium: '3d6', heavy: '5d6' };
  }
  if (lv <= 12) {
    return { tier: 3, dc: 15, highDc: 17, hit: '+8', light: '2d8', medium: '4d6', heavy: '6d8' };
  }
  if (lv <= 16) {
    return { tier: 4, dc: 17, highDc: 18, hit: '+10', light: '3d8', medium: '5d8', heavy: '8d8' };
  }
  return { tier: 5, dc: 19, highDc: 20, hit: '+12', light: '4d8', medium: '6d10', heavy: '10d10' };
}

export function interpolateScale(text, level = 3) {
  if (!text) return '';
  const s = getTierScaling(level);
  return String(text)
    .replace(/\{DC\}/g, String(s.dc))
    .replace(/\{HDC\}/g, String(s.highDc))
    .replace(/\{HIT\}/g, s.hit)
    .replace(/\{LIGHT\}/g, s.light)
    .replace(/\{MED\}/g, s.medium)
    .replace(/\{HEAVY\}/g, s.heavy);
}

/**
 * Official D&D 2024 Dungeon Master's Guide (DMG 2024) XP Budget per character by level.
 * No monster-count multipliers are used in 2024.
 */
export const DMG_2024_XP_BUDGET_BY_LEVEL = {
  1:  { low: 50,   moderate: 75,    high: 100 },
  2:  { low: 100,  moderate: 150,   high: 200 },
  3:  { low: 150,  moderate: 225,   high: 400 },
  4:  { low: 250,  moderate: 375,   high: 500 },
  5:  { low: 500,  moderate: 750,   high: 1100 },
  6:  { low: 600,  moderate: 1000,  high: 1400 },
  7:  { low: 750,  moderate: 1300,  high: 1700 },
  8:  { low: 1000, moderate: 1700,  high: 2100 },
  9:  { low: 1300, moderate: 2000,  high: 2600 },
  10: { low: 1600, moderate: 2300,  high: 3100 },
  11: { low: 1900, moderate: 2900,  high: 4100 },
  12: { low: 2200, moderate: 3700,  high: 4700 },
  13: { low: 2600, moderate: 4200,  high: 5400 },
  14: { low: 2900, moderate: 4900,  high: 6200 },
  15: { low: 3300, moderate: 5400,  high: 7800 },
  16: { low: 3800, moderate: 6100,  high: 9800 },
  17: { low: 4500, moderate: 7200,  high: 11700 },
  18: { low: 5000, moderate: 8700,  high: 14200 },
  19: { low: 5500, moderate: 10700, high: 17200 },
  20: { low: 6400, moderate: 13200, high: 22000 },
};

export const CR_TO_XP_2024 = {
  '0': 10, '1/8': 25, '0.125': 25, '1/4': 50, '0.25': 50, '1/2': 100, '0.5': 100,
  '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900,
  '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000,
  '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000,
  '20': 25000, '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000,
  '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000,
};

export function getXpForCr(crRaw) {
  if (crRaw === null || crRaw === undefined || crRaw === '') return 0;
  const cleaned = String(crRaw)
    .replace(/^(?:cr|vd|nd|nc)\s*[:.]?\s*/i, '')
    .trim();
  if (!cleaned) return 0;
  if (Object.prototype.hasOwnProperty.call(CR_TO_XP_2024, cleaned)) {
    return CR_TO_XP_2024[cleaned];
  }
  const num = Number(cleaned);
  if (Number.isFinite(num) && num >= 0) {
    if (num === 0) return 10;
    if (num <= 0.13) return 25;
    if (num <= 0.26) return 50;
    if (num <= 0.51) return 100;
    const key = String(Math.round(num));
    return CR_TO_XP_2024[key] || 0;
  }
  return 0;
}

export function evaluateEncounterBudget2024({ players = [], partyLevel = 3, partySize = 4, enemies = [] } = {}) {
  const validPlayers = (Array.isArray(players) ? players : []).filter(Boolean);
  let partyCount = 0;
  let avgLevel = Math.max(1, Math.min(20, parseInt(partyLevel, 10) || 3));
  let budgets = { low: 0, moderate: 0, high: 0 };

  if (validPlayers.length > 0) {
    partyCount = validPlayers.length;
    let levelSum = 0;
    for (const p of validPlayers) {
      const lv = Math.max(1, Math.min(20, parseInt(p.characterLevel ?? p.level ?? partyLevel, 10) || avgLevel));
      levelSum += lv;
      const row = DMG_2024_XP_BUDGET_BY_LEVEL[lv] || DMG_2024_XP_BUDGET_BY_LEVEL[3];
      budgets.low += row.low;
      budgets.moderate += row.moderate;
      budgets.high += row.high;
    }
    avgLevel = Math.max(1, Math.min(20, Math.round(levelSum / partyCount)));
  } else {
    partyCount = Math.max(1, parseInt(partySize, 10) || 4);
    const row = DMG_2024_XP_BUDGET_BY_LEVEL[avgLevel] || DMG_2024_XP_BUDGET_BY_LEVEL[3];
    budgets = {
      low: row.low * partyCount,
      moderate: row.moderate * partyCount,
      high: row.high * partyCount,
    };
  }

  let totalXp = 0;
  let enemyCount = 0;
  let unknownCrCount = 0;
  for (const e of Array.isArray(enemies) ? enemies : []) {
    if (!e) continue;
    const count = Math.max(1, parseInt(e.count, 10) || 1);
    const explicitXp = Number(e.xp);
    const xpEach = Number.isFinite(explicitXp) && explicitXp > 0
      ? explicitXp
      : getXpForCr(e.cr ?? e.challengeRating ?? e.vd ?? '');
    enemyCount += count;
    if (xpEach > 0) totalXp += xpEach * count;
    else unknownCrCount += count;
  }

  let tier = { id: 'none', label: 'Sin enemigos', tone: 'muted' };
  if (enemyCount > 0 && totalXp > 0) {
    if (totalXp <= budgets.low) tier = { id: 'low', label: 'Baja', tone: 'emerald' };
    else if (totalXp <= budgets.moderate) tier = { id: 'moderate', label: 'Moderada', tone: 'amber' };
    else if (totalXp <= budgets.high) tier = { id: 'high', label: 'Alta', tone: 'orange' };
    else tier = { id: 'extreme', label: 'Extrema', tone: 'red' };
  } else if (enemyCount > 0) {
    tier = { id: 'unknown', label: 'VD s/d', tone: 'muted' };
  }

  const pctOfHigh = budgets.high > 0 ? Math.min(100, Math.round((totalXp / budgets.high) * 100)) : 0;
  return { partyCount, avgLevel, budgets, totalXp, enemyCount, unknownCrCount, tier, pctOfHigh };
}

export const MYSTIC_COMBAT_TYPES = [
  {
    id: 'skirmish',
    label: 'Escaramuza',
    enLabel: 'Skirmish',
    icon: 'ph-sword',
    color: '#d4a84b',
    objective: 'Combate ágil de desgaste: forzar decisiones tácticas y consumo de recursos sin alargar demasiado la escena.',
    composition: '1–2 frentes resistentes + 2–3 apoyos móviles o a distancia.',
    tacticTip: 'Usa cobertura, flanqueo y retirada o rendición cuando los enemigos pierdan más de la mitad de su grupo.',
  },
  {
    id: 'ambush',
    label: 'Emboscada',
    enLabel: 'Ambush',
    icon: 'ph-eye-slash',
    color: '#38bdf8',
    objective: 'Sobrevivir a la sorpresa inicial, identificar de dónde vienen los ataques y dar la vuelta a la ventaja de posición.',
    composition: '1 líder emboscador + 2–4 tiradores/sigilosos en altura o cobertura.',
    tacticTip: 'Tira Sigilo enemigo contra Percepción pasiva de los PJs; empieza con enemigos ocultos o en terreno elevado.',
  },
  {
    id: 'targeted_strike',
    label: 'Golpe dirigido',
    enLabel: 'Targeted Strike',
    icon: 'ph-crosshair',
    color: '#f472b6',
    objective: 'Alcanzar, capturar, frenar o eliminar a 1 objetivo clave antes de que cumpla su meta (huir, dar la alarma o completar un ritual).',
    composition: '1 objetivo prioritario + 3–5 escoltas dedicados a bloquear el paso.',
    tacticTip: 'Ponle un reloj de 3–4 rondas al objetivo clave; la pelea se gana o se pierde por ese objetivo, no por matar a cada escolta.',
  },
  {
    id: 'horde',
    label: 'Horda',
    enLabel: 'Horde of Bad Guys',
    icon: 'ph-users-four',
    color: '#fb923c',
    objective: 'Contener una oleada abrumadora de enemigos débiles usando control de área (AoE), cuellos de botella y posicionamiento.',
    composition: '6–12 esbirros débiles (opcional: regla de 1 PG) + 1 líder que los dirige.',
    tacticTip: 'Haz entrar una segunda oleada en la Ronda 2 por otro flanco para que los PJs tengan que cubrir varios ángulos.',
  },
  {
    id: 'elite_team',
    label: 'Equipo de élite',
    enLabel: 'Elite Team',
    icon: 'ph-shield-star',
    color: '#a78bfa',
    objective: 'Desarmar la sinergia de un escuadrón rival pequeño pero letal que pelea como un grupo aventurero espejo.',
    composition: '2–4 rivales fuertes con roles distintos (vanguardia + lanzador/sanador + escaramuzador).',
    tacticTip: 'Haz que se coordinen de verdad: el tanque bloquea, el lanzador apoya o controla y el escaramuzador busca al sanador PJ.',
  },
  {
    id: 'stomping_ground',
    label: 'Terreno táctico',
    enLabel: 'Stomping Ground',
    icon: 'ph-mountains',
    color: '#34d399',
    objective: 'Superar un campo de batalla hostil que los enemigos conocen de memoria y usan como su arma principal.',
    composition: 'Enemigos adaptados al entorno + 1–2 peligros ambientales activos en Iniciativa 20.',
    tacticTip: 'Los enemigos empujan, atraen o acorralan a los PJs hacia las zonas de peligro; premia a los PJs si voltean el terreno a su favor.',
  },
  {
    id: 'boss_battle',
    label: 'Batalla de Jefe',
    enLabel: 'Boss Battle',
    icon: 'ph-crown',
    color: '#ef4444',
    objective: 'Derrotar a un villano memorable con presencia escénica, acciones de guarida y cambio de fase a mitad del combate.',
    composition: '1 jefe dominante + 2–4 secuaces o elementos de guarida que rompan la economía de acciones.',
    tacticTip: 'Dale una acción de guarida en Iniciativa 20 y activa una «2ª fase» al bajar del 50% de PG (cambia el mapa o su patrón de ataque).',
  },
  {
    id: 'puzzle',
    label: 'Combate-Puzle',
    enLabel: 'The Puzzle, Actually',
    icon: 'ph-puzzle-piece',
    color: '#c084fc',
    objective: 'Resolver una mecánica o condición de victoria (romper tótems, activar palancas, usar debilidad ambiental) mientras combates.',
    composition: 'Guardianes o jefe protegido + 2–3 elementos interactivos claros en el mapa.',
    tacticTip: 'Telegrafía la pista del puzle en la primera ronda para que los PJs entiendan rápido que golpear sin más no es suficiente.',
  },
];

export const THEME_CATEGORIES = [
  { id: 'all',      label: 'Todos' },
  { id: 'control',  label: 'Control y Superficies' },
  { id: 'posicion', label: 'Posición y Asedio' },
  { id: 'jefe',     label: 'Jefe y Puzle' },
  { id: 'objetivo', label: 'Objetivo y Caos' },
];

export const TACTICAL_THEMES = [
  // ── CONTROL Y SUPERFICIES ────────────────────────────────────────────────
  {
    id: 'grapple_drag',
    category: 'control',
    label: 'Agarre y Arrastre',
    source: 'Clásico / BG3',
    icon: 'ph-hand-grabbing',
    color: '#f97316',
    summary: 'Los enemigos inmovilizan a un PJ clave y lo arrastran hacia la oscuridad, un peligro o lejos del sanador.',
    howToRun: 'Usa 1–2 capturadores para aislar a los lanzadores o arqueros mientras el resto bloquea a los aliados que intentan rescatarlos.',
    counterplay: 'Romper el agarre (Atletismo/Acrobacias), empujar al capturador (Onda atronadora) o teletransportarse (Paso brumoso).',
    actions: [
      {
        id: 'act_weighted_net',
        name: 'Red lastrada / Telaraña',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Restringido (CD {DC})',
        desc: 'Ataque a distancia ({HIT}, alcance 15/30 pies). Al impactar, el objetivo queda Restringido (escapar: Acción, FUE CD {DC} o 5 de daño cortante a la red, CA 10).',
      },
      {
        id: 'act_drag_hook',
        name: 'Gancho / Garra de arrastre',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'perforante + Agarrado',
        desc: 'Ataque cuerpo a cuerpo ({HIT}, alcance 10 pies): {LIGHT} perforante y el objetivo queda Agarrado (escapar CD {DC}) y es arrastrado 10 pies hacia el atacante.',
      },
      {
        id: 'act_predator_haul',
        name: 'Táctica de captura (Rasgo)',
        kind: 'trait',
        desc: 'La criatura no ve reducida su velocidad al arrastrar a una criatura Agarrada de su tamaño o menor.',
      },
    ],
  },
  {
    id: 'grease_fire',
    category: 'control',
    label: 'Grasa, Aceite y Fuego',
    source: 'BG3 / DOS2',
    icon: 'ph-flame',
    color: '#ef4444',
    summary: 'Cubren el suelo de grasa o aceite para derribar al grupo y luego encienden la zona entera.',
    howToRun: 'Ronda 1: lanzan frascos de grasa en cuellos de botella. Ronda 2: arqueros o magos prenden la mancha mientras bloquean la salida.',
    counterplay: 'Apagar con agua/frío, saltar el charco, empujar a los enemigos dentro de su propia grasa.',
    actions: [
      {
        id: 'act_grease_flask',
        name: 'Frasco de grasa',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Grasa 10×10 (CD {DC})',
        desc: 'Alcance 30 pies. Cubre un cuadrado de 10×10 pies de terreno difícil resbaladizo (1 min). Al entrar o terminar turno: TS DES CD {DC} o cae Derribado. Inflamable.',
      },
      {
        id: 'act_fire_arrow',
        name: 'Flecha / Antorcha incendiaria',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'fuego (enciende grasa)',
        desc: 'Ataque a distancia ({HIT}, 60 pies): {LIGHT} de fuego. Si golpea grasa, aceite o telaraña, toda la superficie arde 3 rondas ({MED} fuego al entrar o terminar turno, TS DES CD {DC} mitad).',
      },
      {
        id: 'act_pyro_fanatic',
        name: 'A prueba de chispas (Rasgo)',
        kind: 'trait',
        desc: 'Tiene ventaja en salvaciones contra caer Derribado en grasa y resistencia al fuego de superficies no mágicas.',
      },
    ],
  },
  {
    id: 'water_lightning',
    category: 'control',
    label: 'Agua y Rayo (Superficie Eléctrica)',
    source: 'DOS2',
    icon: 'ph-lightning',
    color: '#38bdf8',
    summary: 'Combinación elemental: inundan o aprovechan charcos y lluvia para electrificar a todo el que pise el agua.',
    howToRun: 'Coloca canales o charcos conectados en el mapa. Un enemigo moja/empuja al agua y otro descarga electricidad en cadena.',
    counterplay: 'Subir a cajas, pilares o terreno seco; congelar el agua antes de que la electrifiquen.',
    actions: [
      {
        id: 'act_water_bomb',
        name: 'Ánfora de agua / Lluvia',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Mojado 15 pies',
        desc: 'Alcance 30 pies. Crea un charco de 15 pies de radio y deja a las criaturas Mojadas (vulnerables al próximo daño de relámpago o frío hasta secarse).',
      },
      {
        id: 'act_arc_jolt',
        name: 'Descarga conductora',
        kind: 'attack',
        dmgTier: 'med',
        dmgType: 'relámpago (electrifica agua)',
        desc: 'Ataque ({HIT}, 60 pies): {MED} relámpago. Si impacta un charco de agua, toda la superficie conectada se electrifica 1 ronda: TS DES CD {DC} o {LIGHT} relámpago y sin reacciones.',
      },
    ],
  },
  {
    id: 'prone_punish',
    category: 'control',
    label: 'Derribo y Remate',
    source: 'Clásico / MCDM',
    icon: 'ph-person-simple-throw',
    color: '#eab308',
    summary: 'Tumban a los PJs al suelo para ganar ventaja cuerpo a cuerpo y drenar su movimiento al levantarse.',
    howToRun: 'Los vanguardistas embisten o lanzan boleadoras primero; los rematadores actúan después aprovechando la ventaja sobre objetivos Derribados.',
    counterplay: 'Atacar a distancia (tiene desventaja contra objetivos derribados, pero el enemigo cuerpo a cuerpo sufre al acercarse), hechizos de control o postura defensiva.',
    actions: [
      {
        id: 'act_bolas',
        name: 'Boleadoras / Barrido',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'contundente + Derribado',
        desc: 'Ataque ({HIT}, 20/40 pies): {LIGHT} contundente y TS FUE/DES CD {DC} o cae Derribado y su velocidad baja a 0 hasta el final de su próximo turno.',
      },
      {
        id: 'act_shield_slam',
        name: 'Embestida de escudo',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'contundente + Derribado',
        desc: 'Si se movió al menos 15 pies en línea recta: {LIGHT} contundente y TS FUE CD {DC} o cae Derribado.',
      },
      {
        id: 'act_merciless_finisher',
        name: 'Remate oportunista (Rasgo)',
        kind: 'trait',
        desc: 'Una vez por turno, inflige +{LIGHT} de daño extra a una criatura que esté Derribada.',
      },
    ],
  },
  {
    id: 'necrofire_antiheal',
    category: 'control',
    label: 'Necrofuego / Anti-Curación',
    source: 'DOS2 / BG3 (Myrkul)',
    icon: 'ph-skull',
    color: '#a855f7',
    summary: 'Maldiciones o auras que bloquean la curación (o la invierten), obligando a sacar a los heridos antes de sanarlos.',
    howToRun: 'Aplica la marca o zona maldita sobre los PJs en primera línea para que el clérigo no pueda curar en piloto automático.',
    counterplay: 'Sacar al aliado del aura (empujón aliado, Paso brumoso, Puerta dimensional) o usar PG temporales / Restablecimiento menor.',
    actions: [
      {
        id: 'act_bone_chill',
        name: 'Toque marchito (Anti-curación)',
        kind: 'attack',
        dmgTier: 'med',
        dmgType: 'necrótico (sin curación)',
        desc: 'Ataque ({HIT}, 60 pies): {MED} necrótico y el objetivo no puede recuperar PG hasta el inicio del próximo turno del atacante.',
      },
      {
        id: 'act_decay_aura',
        name: 'Aura de Necrofuego (Rasgo)',
        kind: 'trait',
        desc: 'En un radio de 10 pies alrededor de la criatura (o dentro de la zona maldita), cualquier curación mágica se reduce a la mitad (o inflige daño necrótico si falla TS CON CD {DC}).',
      },
    ],
  },
  {
    id: 'debuff_blind',
    category: 'control',
    label: 'Ceguera, Esporas y Concentración',
    source: 'Clásico / BG3',
    icon: 'ph-eye-closed',
    color: '#84cc16',
    summary: 'Atacan los sentidos, las reacciones y la concentración de los lanzadores en lugar de limitarse a bajar PG.',
    howToRun: 'Ciega al atacante más peligroso y fuerza salvaciones de Concentración constantes sobre los magos.',
    counterplay: 'Sentido ciego, atacar en área (no requiere ver al objetivo), Restablecimiento menor o cobertura total.',
    actions: [
      {
        id: 'act_blinding_dust',
        name: 'Polvo cegador / Esporas',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Cegado (CD {DC})',
        desc: 'Cono de 15 pies (Recarga 5–6). TS CON CD {DC} o queda Cegado hasta el final de su próximo turno.',
      },
      {
        id: 'act_mind_disruptor',
        name: 'Dardo rompe-concentración',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'psíquico (desv. Conc.)',
        desc: 'Ataque a distancia ({HIT}, 60 pies): {LIGHT} psíquico. Si el objetivo mantiene Concentración, tira la salvación con desventaja.',
      },
    ],
  },

  // ── POSICIÓN Y ASEDIO ────────────────────────────────────────────────────
  {
    id: 'siege_climbers',
    category: 'posicion',
    label: 'Asedio y Escaladores',
    source: 'BG3 (Arboleda)',
    icon: 'ph-castle-turret',
    color: '#d4a84b',
    summary: 'Defensa de una posición contra oleadas que ignoran la línea frontal trepando muros, techos o abriendo brechas.',
    howToRun: 'Mientras un ariete presiona la puerta principal, 2–3 escaladores rodean por muros o balcones para atacar a los arqueros.',
    counterplay: 'Empujar desde lo alto del muro, incendiar escaleras/cuerdas, cerrar brechas con hechizos de muro.',
    actions: [
      {
        id: 'act_wall_crawler',
        name: 'Trepamuros / Ganchos de asedio (Rasgo)',
        kind: 'trait',
        desc: 'Tiene velocidad de trepar igual a su velocidad normal y puede moverse por superficies verticales o techos sin hacer pruebas de Atletismo.',
      },
      {
        id: 'act_siege_ram',
        name: 'Golpe demoledor',
        kind: 'attack',
        dmgTier: 'med',
        dmgType: 'contundente (×2 objetos)',
        desc: 'Ataque cuerpo a cuerpo ({HIT}): {MED} contundente. Inflige el doble de daño a puertas, barricadas y estructuras.',
      },
      {
        id: 'act_suppress_volley',
        name: 'Descarga de supresión',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'perforante (área 10 pies)',
        desc: 'Elige un área de 10×10 pies a 80 pies: TS DES CD {DC} o {LIGHT} perforante y su velocidad se reduce a la mitad hasta su próximo turno.',
      },
    ],
  },
  {
    id: 'forced_movement',
    category: 'posicion',
    label: 'Empuje y Precipicios',
    source: 'BG3 / DOS2',
    icon: 'ph-wind',
    color: '#2dd4bf',
    summary: 'El verdadero peligro es la caída o la trampa: los enemigos empujan y jalan hacia bordes, fosos o superficies.',
    howToRun: 'Diseña el mapa con al menos un precipicio, puente estrecho o foso central. Los enemigos buscan ángulos para empujar al vacío.',
    counterplay: 'Pegarse a paredes/pilares para no ser empujado, Caída de pluma, devolver el empujón.',
    actions: [
      {
        id: 'act_brutal_shove',
        name: 'Empujón brutal / Onda de choque',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'fuerza + empuja 15 pies',
        desc: 'Ataque ({HIT}): {LIGHT} de fuerza y TS FUE CD {DC} o es empujado 15 pies en línea recta (si choca contra muro o cae, recibe daño adicional).',
      },
      {
        id: 'act_pull_whip',
        name: 'Látigo / Cadena tractora',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'cortante + jala 15 pies',
        desc: 'Ataque ({HIT}, alcance 20 pies): {LIGHT} cortante y TS FUE CD {DC} o es jalado hasta 15 pies hacia el atacante.',
      },
    ],
  },
  {
    id: 'darkness_ambush',
    category: 'posicion',
    label: 'Oscuridad y Paso Sombrío',
    source: 'BG3 (Casa del Dolor)',
    icon: 'ph-moon-stars',
    color: '#6366f1',
    summary: 'Saturan el mapa con oscuridad mágica o humo, rompen la línea de visión y se teletransportan a la retaguardia.',
    howToRun: 'Coloca 1–2 zonas de oscuridad sobre los arqueros/magos PJs; los escaramuzadores entran, golpean con ventaja y salen.',
    counterplay: 'Luz del día, hechizos en área que no requieren ver, preparar acciones para cuando salgan del humo.',
    actions: [
      {
        id: 'act_smoke_darkness',
        name: 'Bomba de humo / Oscuridad',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Oscuridad 15 pies',
        desc: 'Acción o adicional (1/combate). Crea una esfera de 15 pies de oscuridad/humo denso durante 3 rondas (fuertemente oscurecido).',
      },
      {
        id: 'act_shadowstep',
        name: 'Paso sombrío (Acción adicional)',
        kind: 'trait',
        desc: 'Mientras esté en luz tenue u oscuridad, puede teletransportarse hasta 30 pies a otro espacio en penumbra/oscuridad y gana ventaja en su próximo ataque cuerpo a cuerpo.',
      },
    ],
  },
  {
    id: 'divide_conquer',
    category: 'posicion',
    label: 'Divide y Vencerás',
    source: 'Clásico / Reddit',
    icon: 'ph-split-horizontal',
    color: '#f43f5e',
    summary: 'Aíslan al tanque del sanador con barreras temporales, rejas que caen o miedo que dispersa la formación.',
    howToRun: 'Espera a que la vanguardia cruce una puerta o puente y entonces baja la reja o levanta un muro temporal.',
    counterplay: 'Palancas en ambos lados, romper la concentración del muro, teletransporte.',
    actions: [
      {
        id: 'act_barrier_wall',
        name: 'Barrera separadora / Reja',
        kind: 'trait',
        desc: '1/combate (Acción): Levanta una barrera de 20 pies de largo y 10 de alto durante 3 rondas (CA 14, 25 PG o Concentración). Cruzarla inflige {MED} de daño.',
      },
      {
        id: 'act_scatter_howl',
        name: 'Aullido dispersor',
        kind: 'attack',
        dmgTier: 'none',
        dmgType: 'Asustado (CD {DC})',
        desc: 'Radio de 20 pies (Recarga 5–6): TS SAB CD {DC} o queda Asustado 1 ronda y debe usar su reacción para alejarse la mitad de su velocidad.',
      },
    ],
  },

  // ── JEFE Y PUZLE ─────────────────────────────────────────────────────────
  {
    id: 'grymforge_weakness',
    category: 'jefe',
    label: 'Debilidad Ambiental (Puzle de Jefe)',
    source: 'BG3 (Grymforge)',
    icon: 'ph-anvil',
    color: '#f59e0b',
    summary: 'Un jefe con resistencias masivas que solo se vuelve vulnerable si los PJs lo atraen a un elemento del mapa.',
    howToRun: 'Anuncia claramente al primer golpe que su coraza absorbe casi todo el daño, pero muestra visualmente cómo el entorno (lava, luz, martillo, agua bendita) la debilita.',
    counterplay: 'Atraerlo con el último PJ que lo golpeó (se fija en él), empujarlo a la zona o activar la trampa central.',
    actions: [
      {
        id: 'act_impervious_shell',
        name: 'Coraza invulnerable (Rasgo)',
        kind: 'trait',
        desc: 'Tiene resistencia a todo el daño (o inmunidad a no mágico) hasta que entre en contacto con el disparador ambiental del mapa (ej. lava, luz solar, agua bendita), momento en que queda Vulnerable por 2 rondas.',
      },
      {
        id: 'act_prime_target',
        name: 'Fijar presa (Rasgo)',
        kind: 'trait',
        desc: 'El último PJ que le infligió daño queda Marcado: en su turno, el jefe se moverá en línea recta hacia ese PJ, permitiendo que el grupo lo guíe hacia trampas.',
      },
    ],
  },
  {
    id: 'ritual_conduit',
    category: 'jefe',
    label: 'Ritual y Tótems Protectores',
    source: 'BG3 (Ketheric) / MCDM',
    icon: 'ph-sparkle',
    color: '#c084fc',
    summary: 'Un canalizador está protegido por tótems o escoltas; hay que destruir los nexos o cortar el ritual antes del reloj.',
    howToRun: 'Coloca 2–3 tótems/cristales visibles en puntos separados del mapa (CA 13, 15–25 PG). Cada tótem activo reduce el daño al jefe o acelera el ritual.',
    counterplay: 'Dividir el daño para destruir tótems primero, Disipar magia o silenciar al canalizador.',
    actions: [
      {
        id: 'act_conduit_link',
        name: 'Vínculo protector (Rasgo)',
        kind: 'trait',
        desc: 'Mientras exista al menos un tótem/cristal activo en el mapa, el jefe reduce a la mitad todo el daño recibido (o redirige ese daño al tótem).',
      },
      {
        id: 'act_ritual_pulse',
        name: 'Pulso del ritual (Iniciativa 20)',
        kind: 'trait',
        desc: 'En Iniciativa 20, el reloj del ritual avanza 1 paso y emite una onda: TS CON CD {DC} en 20 pies o {LIGHT} necrótico/arcano.',
      },
    ],
  },
  {
    id: 'armor_gate_retort',
    category: 'jefe',
    label: 'Barrera Elemental y Represalia',
    source: 'DOS2 / BG3 (Viconia)',
    icon: 'ph-shield-chevron',
    color: '#ec4899',
    summary: 'Un escudo que bloquea estados alterados hasta romperse, o un aura que devuelve un tipo concreto de daño.',
    howToRun: 'Avisa la primera vez que reciben represalia (ej. brillo morado/radiante) para que cambien de estrategia y no se suiciden con su combo habitual.',
    counterplay: 'Cambiar tipo de daño, romper la barrera física/mágica primero con ataques coordinados.',
    actions: [
      {
        id: 'act_elemental_retort',
        name: 'Represalia elemental (Reacción)',
        kind: 'trait',
        desc: 'Cuando recibe daño del tipo elegido (ej. Radiante o Fuego), refleja {LIGHT} de daño de fuerza/necrótico al atacante.',
      },
      {
        id: 'act_armor_gate',
        name: 'Barrera táctica (Rasgo)',
        kind: 'trait',
        desc: 'Empieza con 20–40 PG temporales de Barrera. Mientras conserve Barrera, es inmune a estados de control (Aturdido, Paralizado, Derribado, Hechizado).',
      },
    ],
  },
  {
    id: 'locational_parts',
    category: 'jefe',
    label: 'Jefe por Partes Destructibles',
    source: 'Reddit (r/DMAcademy)',
    icon: 'ph-puzzle-piece',
    color: '#14b8a6',
    summary: 'Un monstruo enorme con partes atacables (alas, garras, cola, coraza): romper cada parte le quita un ataque o rasgo.',
    howToRun: 'Permite declarar ataques apuntados (+2 a la CA del objetivo). Al hacer X daño a esa parte, el jefe pierde esa habilidad definitivamente.',
    counterplay: 'Priorizar romper las alas (para bajarlo a tierra) o la cola/glándula de veneno antes de rematar el cuerpo.',
    actions: [
      {
        id: 'act_breakable_part',
        name: 'Partes destruibles (Rasgo)',
        kind: 'trait',
        desc: 'Los PJs pueden apuntar a una parte (+2 CA). Al recibir un 25% de los PG del jefe en esa parte, se destruye: Alas (pierde vuelo), Garra/Tentáculo (pierde agarre), Glándula (pierde aliento/veneno).',
      },
    ],
  },

  // ── OBJETIVO Y CAOS ──────────────────────────────────────────────────────
  {
    id: 'keep_away_disarm',
    category: 'objetivo',
    label: '«Papa Caliente» / Robo del Objeto',
    source: 'Reddit (r/DMAcademy)',
    icon: 'ph-hand-coins',
    color: '#fbbf24',
    summary: 'Hay un objeto vital en juego (reliquia, llave, arma solar). Los enemigos desarman, agarran y huyen con él.',
    howToRun: 'Los enemigos priorizan a quien lleva el objeto. Permite a los PJs lanzar el objeto a un aliado (hasta 20 pies) usando su interacción gratuita o acción adicional.',
    counterplay: 'Pasarse el objeto entre PJs, bloquear el paso al ladrón, usar Custodia o hechizos de retención.',
    actions: [
      {
        id: 'act_disarm_snatch',
        name: 'Desarmar y arrebatar',
        kind: 'attack',
        dmgTier: 'light',
        dmgType: 'contundente + Desarme',
        desc: 'Ataque ({HIT}): {LIGHT} y TS FUE/DES CD {DC} o suelta el objeto que lleva en mano; el atacante puede recogerlo con su interacción y moverse.',
      },
      {
        id: 'act_relay_runner',
        name: 'Corredor de relevos (Acción adicional)',
        kind: 'trait',
        desc: 'Si lleva el objeto clave, puede usar Correr o Destrabarse como acción adicional (o lanzárselo a un aliado a 20 pies).',
      },
    ],
  },
  {
    id: 'swarm_explode_scavenge',
    category: 'objetivo',
    label: 'Esbirros Volátiles / Carroñeros',
    source: 'MCDM / Reddit',
    icon: 'ph-bomb',
    color: '#fb923c',
    summary: 'Esbirros frágiles (1 PG) que explotan al morir, o carroñeros que devoran cadáveres para curarse y mutar.',
    howToRun: 'Coloca 5–8 esbirros de 1 PG que corren a abrazar a los PJs antes de detonar, o haz que los carroñeros corran hacia cada cuerpo caído.',
    counterplay: 'Matarlos a distancia antes de que lleguen, empujarlos contra otros enemigos antes de rematarlos, quemar cadáveres.',
    actions: [
      {
        id: 'act_death_burst',
        name: 'Estallido final (Al llegar a 0 PG)',
        kind: 'trait',
        desc: 'Al morir, explota en un radio de 5–10 pies: TS DES CD {DC} o {MED} de daño (fuego/ácido/veneno), mitad si supera.',
      },
      {
        id: 'act_corpse_feast',
        name: 'Devorar cadáver (Acción adicional)',
        kind: 'trait',
        desc: 'Si termina adyacente a una criatura caída, la devora: recupera {MED} PG y gana ventaja en su próximo ataque.',
      },
    ],
  },
];

export const HAZARD_CATEGORIES = [
  { id: 'all',         label: 'Todos' },
  { id: 'terreno',     label: 'Terreno y Colapso' },
  { id: 'superficies', label: 'Superficies (DOS2/BG3)' },
  { id: 'reloj',       label: 'Relojes y Extracción' },
  { id: 'caos',        label: 'Clima y Caos' },
];

export const ENVIRONMENTAL_HAZARDS = [
  // ── TERRENO Y COLAPSO ────────────────────────────────────────────────────
  {
    id: 'haz_rising_lava',
    category: 'terreno',
    label: 'Lava / Ácido / Agua Subiendo',
    source: 'Clásico / BG3',
    icon: 'ph-fire',
    color: '#ef4444',
    mapIdea: 'Crea 3 niveles de altura en el mapa (suelo bajo, plataformas medias, balcones altos) conectados por escaleras o saltos.',
    init20Rule: 'En Iniciativa 20 el nivel sube 1 peldaño. Empezar o entrar en la zona inundada inflige {MED} de daño (fuego/ácido) o exige nadar (terreno difícil).',
    escalation: 'Ronda 1: Suelo bajo se cubre · Ronda 3: Plataformas medias en riesgo · Ronda 5: Solo quedan los puntos altos.',
  },
  {
    id: 'haz_crumbling_floor',
    category: 'terreno',
    label: 'Piso Colapsando Bajo los Pies',
    source: 'Reddit / BG3',
    icon: 'ph-grid-four',
    color: '#d97706',
    mapIdea: 'Divide el mapa en losas o pasarelas sobre un foso/abismo. Marca con un pin o capa las casillas agrietadas.',
    init20Rule: 'Toda casilla donde alguien terminó su turno se agrieta. En la siguiente Iniciativa 20, las casillas agrietadas caen: TS DES CD {DC} para saltar 5 pies o caer ({MED} contundente).',
    escalation: 'Obliga a no quedarse quieto nunca; los tanques deben moverse cada turno.',
  },
  {
    id: 'haz_dam_break',
    category: 'terreno',
    label: 'Represa / Dique a Punto de Romperse',
    source: 'Escenario Dinámico',
    icon: 'ph-waves',
    color: '#0ea5e9',
    mapIdea: 'Un valle, túnel o alcantarilla con una pared de agua contenida en un extremo y alcobas/terreno elevado en los costados.',
    init20Rule: 'Reloj de 3 rondas: al llegar a 0, una ola barre todo el nivel bajo. TS FUE CD {HDC} o arrastrado 25 pies, Derribado y {MED} contundente. Todo el nivel bajo queda como terreno difícil.',
    escalation: 'Ronda 1: Grietas y chorros · Ronda 2: Crujido ensordecedor · Ronda 3: ¡Ruptura total!',
  },
  {
    id: 'haz_shrinking_ring',
    category: 'terreno',
    label: 'Arena que se Encoge (Anillo Mortal)',
    source: 'Reddit (Battle Royale)',
    icon: 'ph-arrows-in-simple',
    color: '#f43f5e',
    mapIdea: 'Un claro, azotea o círculo ritual rodeado de fuego, derrumbe o tormenta arcana.',
    init20Rule: 'Cada ronda el borde exterior (10 pies hacia adentro) se vuelve zona letal ({MED} de daño al entrar o terminar turno). Empuja a todos hacia el centro.',
    escalation: 'Ronda 1: Borde exterior · Ronda 2: Anillo medio · Ronda 4: Combate cuerpo a cuerpo en el centro.',
  },
  {
    id: 'haz_moving_vehicle',
    category: 'terreno',
    label: 'Barco / Tren / Carruaje en Movimiento',
    source: 'Reddit (r/DMAcademy)',
    icon: 'ph-anchor',
    color: '#38bdf8',
    mapIdea: 'Cubierta estrecha con mástiles/vagones y bordes abiertos al agua o precipicio.',
    init20Rule: 'En Iniciativa 20 una ola o curva brusca sacude el vehículo: TS FUE o DES CD {DC} o deslizarse 10 pies hacia un lado y caer Derribado (si llega al borde, TS DES para agarrarse).',
    escalation: 'Moverse hacia adelante cuesta doble en viento en contra; caer del vehículo exige rescate inmediato.',
  },
  {
    id: 'haz_shifting_gears',
    category: 'terreno',
    label: 'Engranajes / Plataformas Móviles',
    source: 'Mazmorra Mecánica',
    icon: 'ph-gear-six',
    color: '#a3a3a3',
    mapIdea: '2 o 3 discos/plataformas giratorias o puentes que se abren y cierran cada turno.',
    init20Rule: 'En Iniciativa 20 las plataformas rotan 90° (cambiando quién está en rango cuerpo a cuerpo y qué pasillos quedan conectados).',
    escalation: 'Permite separar enemigos o acercar un arquero a la vanguardia sin gastar movimiento.',
  },

  // ── SUPERFICIES (DOS2 / BG3) ─────────────────────────────────────────────
  {
    id: 'haz_volatile_alchemy',
    category: 'superficies',
    label: 'Laboratorio Alquímico (Reacción en Cadena)',
    source: 'DOS2',
    icon: 'ph-flask',
    color: '#84cc16',
    mapIdea: 'Pinta zonas de aceite, veneno y agua en el mapa, conectadas entre sí cerca de mesas y barriles.',
    init20Rule: 'Fuego + Aceite/Veneno = Explosión ({MED} fuego, TS DES CD {DC}) y suelo ardiendo. Agua + Rayo = Electrificado ({LIGHT} y sin reacciones). Agua + Frío = Hielo (TS DES o Derribado).',
    escalation: 'Cualquier hechizo elemental de PJs o enemigos transforma el mapa entero.',
  },
  {
    id: 'haz_burning_building',
    category: 'superficies',
    label: 'Edificio en Llamas y Humo Asfixiante',
    source: 'BG3 / Clásico',
    icon: 'ph-house-line',
    color: '#f97316',
    mapIdea: 'Interior con vigas de madera, muebles y 2 salidas (una bloqueada por fuego).',
    init20Rule: 'El fuego se expande 5 pies cada ronda ({LIGHT} fuego). El humo da visibilidad reducida a >20 pies; terminar en humo denso pide TS CON CD {DC} o toser (desventaja en el siguiente ataque).',
    escalation: 'Ronda 2: Cae una viga ardiendo · Ronda 4: El techo amenaza colapso total.',
  },
  {
    id: 'haz_toxic_vents',
    category: 'superficies',
    label: 'Respiraderos de Gas Tóxico Cíclicos',
    source: 'DOS2 / Mazmorra',
    icon: 'ph-cloud-fog',
    color: '#22c55e',
    mapIdea: 'Coloca 3–4 rejillas o grietas en el suelo (numéralas 1 a 4).',
    init20Rule: 'En Iniciativa 20 se activan las grietas pares o impares (alternando): radio de 10 pies con gas venenoso (TS CON CD {DC} o {MED} veneno y Envenenado 1 turno). Se pueden tapar con rocas/cajas.',
    escalation: 'Se telegrafía qué grieta silba antes de estallar para premiar la observación.',
  },
  {
    id: 'haz_fragile_ice',
    category: 'superficies',
    label: 'Lago Helado / Hielo Quebradizo',
    source: 'Clásico / DOS2',
    icon: 'ph-snowflake',
    color: '#67e8f9',
    mapIdea: 'Superficie congelada con zonas de hielo fino y agua helada debajo.',
    init20Rule: 'Correr o recibir daño contundente/fuego sobre hielo fino lo rompe: TS DES CD {DC} o caer al agua helada ({LIGHT} frío por turno y salir cuesta mitad de movimiento).',
    escalation: 'Las explosiones de fuego crean pozas de agua que luego pueden congelarse o electrificarse.',
  },

  // ── RELOJES Y EXTRACCIÓN ─────────────────────────────────────────────────
  {
    id: 'haz_iron_throne',
    category: 'reloj',
    label: 'Extracción Contrarreloj con Rehenes',
    source: 'BG3 (Trono de Hierro)',
    icon: 'ph-timer',
    color: '#fbbf24',
    mapIdea: '3 pasillos divergentes con celdas/rehenes al fondo y una única salida/portal en el centro.',
    init20Rule: 'Reloj visible de 5 rondas. Abrir una celda cuesta 1 interacción; los civiles corren 30 pies/turno hacia la salida mientras enemigos intentan interceptarlos.',
    escalation: 'Ronda 3: Se cierra un pasillo · Ronda 5: La zona colapsa/se inunda; quien no haya salido queda atrapado.',
  },
  {
    id: 'haz_alarm_drums',
    category: 'reloj',
    label: 'Tambores de Alarma / Refuerzos',
    source: 'BG3 (Campamento Goblin)',
    icon: 'ph-bell-ringing',
    color: '#eab308',
    mapIdea: 'Coloca 1–2 tambores, campanas o cuernos en extremos opuestos del mapa (CA 12, 10 PG).',
    init20Rule: 'Si un enemigo llega al tambor y usa su acción para tocarlo, en la siguiente Iniciativa 20 entran refuerzos por las puertas cercanas.',
    escalation: 'Los PJs pueden destruir el tambor, cerrar/trancar puertas o silenciar la zona.',
  },

  // ── CLIMA Y CAOS ─────────────────────────────────────────────────────────
  {
    id: 'haz_lightning_storm',
    category: 'caos',
    label: 'Tormenta Eléctrica (Atrae Metales)',
    source: 'DOS2 / Montaña',
    icon: 'ph-cloud-lightning',
    color: '#60a5fa',
    mapIdea: 'Cima expuesta o llanura bajo lluvia fuerte (todo el suelo está Mojado).',
    init20Rule: 'En Iniciativa 20 cae un rayo en el punto más alto (o en una criatura con armadura metálica al azar): TS DES CD {DC} o {MED} relámpago (y electrifica charcos adyacentes).',
    escalation: 'Premia usar pararrayos improvisados o empujar enemigos a lo alto de la colina.',
  },
  {
    id: 'haz_wildcard_beast',
    category: 'caos',
    label: 'El Tercero en Discordia (Bestia / Facción)',
    source: 'Reddit (r/DMAcademy)',
    icon: 'ph-paw-print',
    color: '#a855f7',
    mapIdea: 'Una jaula frágil, un nido o suelo arenoso donde algo se mueve bajo tierra.',
    init20Rule: 'En Ronda 2 (Iniciativa 20), una criatura salvaje irrumpe y ataca a la criatura más cercana (sea PJ o enemigo).',
    escalation: 'Los PJs pueden atraer a la bestia hacia los enemigos o liberar la jaula a propósito.',
  },
  {
    id: 'haz_mass_battle',
    category: 'caos',
    label: 'Guerra Alrededor (Tabla de Caos)',
    source: 'Reddit (r/DMAcademy)',
    icon: 'ph-flag-banner',
    color: '#dc2626',
    mapIdea: 'Combate de los PJs en el centro mientras dos ejércitos chocan a su alrededor.',
    init20Rule: 'En Iniciativa 20 tira 1d4: (1) Lluvia de flechas en 15 pies (TS DES CD {DC} o {LIGHT}), (2) Empujón de la multitud (desplaza 10 pies), (3) Muro/carro cede creando cobertura nueva, (4) Aliado herido pide ayuda.',
    escalation: 'Da sensación de batalla épica sin tener que llevar 30 turnos de PNJs.',
  },
];

export const MAP_TREATS = [
  {
    id: 'treat_chandelier',
    label: 'Candelabro / Estalactita colgante',
    icon: 'ph-lamp-pendant',
    color: '#fbbf24',
    mapIdea: 'Márcalo sobre el centro de la sala o un cuello de botella.',
    rule: 'Cortar la cuerda o dispararle (CA 12) lo desploma en 10×10 pies: TS DES CD {DC} o {MED} contundente/fuego y Derribado.',
  },
  {
    id: 'treat_oil_barrels',
    label: 'Barriles de aceite / Pólvora',
    icon: 'ph-cylinder',
    color: '#f97316',
    mapIdea: 'Coloca 2–3 barriles junto a puestos de guardia o puertas.',
    rule: 'Romperlo (CA 10) derrama grasa en 10 pies. Con fuego explota inmediatamente: TS DES CD {DC} o {HEAVY} de fuego (mitad si supera).',
  },
  {
    id: 'treat_portcullis',
    label: 'Compuerta / Puente levadizo',
    icon: 'ph-door',
    color: '#94a3b8',
    mapIdea: 'Un pasillo o puente con una palanca visible a 10–15 pies.',
    rule: 'Usar una interacción (o disparar a la cadena CA 13) cierra el paso, cortando refuerzos o dividiendo a los enemigos en dos grupos.',
  },
  {
    id: 'treat_cracked_pillar',
    label: 'Pilar / Muro agrietado',
    icon: 'ph-columns',
    color: '#d4a84b',
    mapIdea: 'Columnas viejas flanqueando el pasillo central.',
    rule: 'Prueba de FUE CD {DC} o 15 de daño contundente lo derriba en línea de 15 pies: TS DES CD {DC} o {MED} contundente + crea cobertura media.',
  },
  {
    id: 'treat_forge_hammer',
    label: 'Mecanismo central (Martillo / Prensa)',
    icon: 'ph-hammer',
    color: '#ef4444',
    mapIdea: 'Un yunque/plataforma central y una palanca a 25 pies (estilo Grymforge).',
    rule: 'Activar la palanca (Acción) golpea el área central de 10×10 pies: TS DES CD {HDC} o {HEAVY} contundente y Derribado.',
  },
  {
    id: 'treat_siege_weapon',
    label: 'Ballesta pesada / Caldero hirviendo',
    icon: 'ph-crosshair',
    color: '#f59e0b',
    mapIdea: 'Montada en un balcón, muralla o torre defensiva.',
    rule: 'Cargar (1 interacción) y disparar (Acción, {HIT}): inflige {HEAVY} de daño o cubre 10×10 pies de aceite hirviendo debajo del muro.',
  },
  {
    id: 'treat_unstable_crystal',
    label: 'Cristal / Generador arcano inestable',
    icon: 'ph-diamond',
    color: '#38bdf8',
    mapIdea: '1 o 2 nodos brillantes alimentando trampas o escudos.',
    rule: 'Destruirlo (CA 13, 15 PG) detona una onda de 15 pies ({MED} fuerza/relámpago, TS CON CD {DC}) y apaga la ventaja enemiga vinculada.',
  },
  {
    id: 'treat_brazier_coal',
    label: 'Brasero volcable / Antorchas',
    icon: 'ph-campfire',
    color: '#fb923c',
    mapIdea: 'Repartidos por los bordes de la habitación o pasillo.',
    rule: 'Acción adicional o interacción para volcarlo: crea una línea de 10 pies de brasas ({LIGHT} fuego) y enciende cualquier grasa/telaraña.',
  },
  {
    id: 'treat_high_ground',
    label: 'Balcón / Terreno elevado táctico',
    icon: 'ph-stairs',
    color: '#34d399',
    mapIdea: 'Elevación de +10 a +20 pies accesible por escalera o salto.',
    rule: 'Da +2 a ataques a distancia hacia abajo y cobertura media, pero expone a ser empujado al vacío si suben enemigos.',
  },
  {
    id: 'treat_caged_ally',
    label: 'Jaula / Prisionero / Bestia encerrada',
    icon: 'ph-lock-key-open',
    color: '#c084fc',
    mapIdea: 'Una jaula con cerradura (Herramientas de ladrón CD {DC} o romper candado CA 14).',
    rule: 'Liberarlo suma un aliado temporal o suelta una bestia furiosa en medio de la retaguardia enemiga.',
  },
];

/**
 * Builds the weapon entry (for creature.weapons) and formatted action text
 * (for creature.actionDescription) when injecting a tactical action into a creature.
 */
export function buildInjectedActionPayload(action, partyLevel = 3) {
  const s = getTierScaling(partyLevel);
  const desc = interpolateScale(action.desc, partyLevel);
  const dmgType = interpolateScale(action.dmgType || '', partyLevel);

  let weapon = null;
  if (action.kind === 'attack') {
    const dmgDice = action.dmgTier === 'light'
      ? s.light
      : action.dmgTier === 'med'
        ? s.medium
        : action.dmgTier === 'heavy'
          ? s.heavy
          : '';
    weapon = {
      name: action.name,
      hit: s.hit,
      dmg: dmgDice ? `${dmgDice} ${dmgType}`.trim() : (dmgType || 'Especial'),
    };
  }

  return {
    weapon,
    textLine: `• ${action.name}: ${desc}`,
  };
}

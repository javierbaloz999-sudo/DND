// Scalable D&D 2024 / 5e Companion, Familiar & Summon templates for Player Characters.
import { PROF_BONUS, CLASS_SPELL_ABILITY } from '../constants/index.js';

export const COMPANION_CLASSES = new Set([
  'Explorador', 'Druida', 'Mago', 'Brujo', 'Artificiero', 'Paladín',
]);

function abilityMod(score) {
  const n = parseInt(score, 10);
  if (Number.isNaN(n)) return 0;
  return Math.floor((n - 10) / 2);
}

function getOwnerMetrics(owner) {
  const lv = Math.max(1, Math.min(20, parseInt(owner?.characterLevel, 10) || 1));
  const pb = PROF_BONUS[lv - 1] ?? 2;
  const spellAb = owner?.spellcastingAbility || CLASS_SPELL_ABILITY[owner?.characterClass] || 'wis';
  const spellMod = Math.max(0, abilityMod(owner?.stats?.[spellAb] ?? 14));
  const atkBonus = spellMod + pb;
  return { lv, pb, spellAb, spellMod, atkBonus };
}

function fmtSign(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

export const COMPANION_TEMPLATES = [
  {
    id: 'beast-land',
    name: 'Bestia de la Tierra',
    tag: 'Explorador · Maestro de Bestias',
    recommendedClasses: ['Explorador'],
    icon: 'ph-paw-print',
    build(owner) {
      const { lv, pb, atkBonus } = getOwnerMetrics(owner);
      return {
        ac: 13 + pb,
        maxHp: 5 + 5 * lv,
        speed: 40,
        monsterType: 'Bestia',
        stats: { str: 14, dex: 14, con: 15, int: 8, wis: 14, cha: 11 },
        weapons: [
          { name: 'Golpe de la Bestia', hit: fmtSign(atkBonus), dmg: `1d8+${2 + pb} Cortante` },
        ],
        actionDescription: `Embestida: si se mueve al menos 20 pies en línea recta hacia el objetivo e impacta con Golpe de la Bestia, inflige +1d6 de daño y un objetivo Grande o menor cae Tumbado. Vínculo Primigenio: suma +${pb} a cualquier prueba o salvación.`,
      };
    },
  },
  {
    id: 'beast-sky',
    name: 'Bestia del Cielo',
    tag: 'Explorador · Maestro de Bestias',
    recommendedClasses: ['Explorador'],
    icon: 'ph-bird',
    build(owner) {
      const { lv, pb, atkBonus } = getOwnerMetrics(owner);
      return {
        ac: 13 + pb,
        maxHp: 4 + 4 * lv,
        speed: 60,
        monsterType: 'Bestia',
        stats: { str: 6, dex: 16, con: 13, int: 8, wis: 14, cha: 11 },
        weapons: [
          { name: 'Desgarro Aéreo', hit: fmtSign(atkBonus), dmg: `1d4+${3 + pb} Cortante` },
        ],
        actionDescription: `Vuelo 60 pies (caminar 10 pies). Sobrevuelo: no provoca ataques de oportunidad al salir volando del alcance de un enemigo. Vínculo Primigenio: suma +${pb} a pruebas y salvaciones.`,
      };
    },
  },
  {
    id: 'beast-sea',
    name: 'Bestia del Mar',
    tag: 'Explorador · Maestro de Bestias',
    recommendedClasses: ['Explorador'],
    icon: 'ph-waves',
    build(owner) {
      const { lv, pb, atkBonus } = getOwnerMetrics(owner);
      return {
        ac: 13 + pb,
        maxHp: 5 + 5 * lv,
        speed: 60,
        monsterType: 'Bestia',
        stats: { str: 14, dex: 14, con: 15, int: 8, wis: 14, cha: 11 },
        weapons: [
          { name: 'Golpe Vinculante', hit: fmtSign(atkBonus), dmg: `1d6+${2 + pb} Perforante` },
        ],
        actionDescription: `Anfibio (nado 60 pies, caminar 5 pies). Al impactar con Golpe Vinculante, el objetivo queda Agarrado (CD escape = CD de conjuros del Explorador).`,
      };
    },
  },
  {
    id: 'steel-defender',
    name: 'Defensor de Acero',
    tag: 'Artificiero · Herrero de Batalla',
    recommendedClasses: ['Artificiero'],
    icon: 'ph-robot',
    build(owner) {
      const { lv, pb, spellMod, atkBonus } = getOwnerMetrics(owner);
      return {
        ac: 15,
        maxHp: 2 + spellMod + 5 * lv,
        speed: 40,
        monsterType: 'Constructo',
        stats: { str: 14, dex: 12, con: 14, int: 4, wis: 10, cha: 6 },
        weapons: [
          { name: 'Desgarro de Fuerza', hit: fmtSign(atkBonus), dmg: `1d8+${pb} Fuerza` },
        ],
        actionDescription: `Vigilante: no puede ser sorprendido. Reacción — Desviar Ataque: impone desventaja a un ataque contra otra criatura a 5 pies. Reparar (3/día): recupera 2d8+${pb} PG.`,
      };
    },
  },
  {
    id: 'familiar-owl',
    name: 'Familiar (Búho / Espíritu)',
    tag: 'Mago · Brujo · Encontrar Familiar',
    recommendedClasses: ['Mago', 'Brujo'],
    icon: 'ph-feather',
    build() {
      return {
        ac: 11,
        maxHp: 1,
        speed: 60,
        monsterType: 'Feérico',
        stats: { str: 3, dex: 13, con: 8, int: 2, wis: 12, cha: 7 },
        weapons: [],
        actionDescription: `Vuelo 60 pies. Sobrevuelo: no provoca ataques de oportunidad al volar. No puede atacar, pero puede usar la acción de Ayudar, explorar con sentidos compartidos (100 pies) y entregar conjuros de toque como reacción.`,
      };
    },
  },
  {
    id: 'wildfire-spirit',
    name: 'Espíritu de Fuego Salvaje',
    tag: 'Druida · Fuego Salvaje',
    recommendedClasses: ['Druida'],
    icon: 'ph-fire',
    build(owner) {
      const { lv, pb, atkBonus } = getOwnerMetrics(owner);
      return {
        ac: 13,
        maxHp: 5 + 5 * lv,
        speed: 30,
        monsterType: 'Elemental',
        stats: { str: 10, dex: 14, con: 14, int: 13, wis: 15, cha: 11 },
        weapons: [
          { name: 'Semilla de Llama (60 ft)', hit: fmtSign(atkBonus), dmg: `1d6+${pb} Fuego` },
        ],
        actionDescription: `Vuelo 30 pies (levitar). Inmune a Fuego. Teletransporte Ígneo: el espíritu y aliados voluntarios a 5 pies se teletransportan hasta 15 pies; criaturas hostiles en el origen hacen salvación de DES o reciben 1d6+${pb} de daño de Fuego.`,
      };
    },
  },
  {
    id: 'paladin-steed',
    name: 'Corcel de Otro Mundo',
    tag: 'Paladín · Encontrar Corcel (2024)',
    recommendedClasses: ['Paladín'],
    icon: 'ph-horse',
    build(owner) {
      const { lv, atkBonus } = getOwnerMetrics(owner);
      const slotLv = Math.min(5, Math.max(2, Math.ceil(lv / 4) + 1));
      return {
        ac: 10 + slotLv,
        maxHp: 5 + 10 * slotLv,
        speed: 60,
        monsterType: 'Celestial',
        stats: { str: 18, dex: 12, con: 14, int: 6, wis: 12, cha: 8 },
        weapons: [
          { name: 'Golpe de Otro Mundo', hit: fmtSign(atkBonus), dmg: `1d8+${slotLv} Radiante` },
        ],
        actionDescription: `Vínculo Telepático (1 milla). Sanación Compartida: cuando recuperas PG con un conjuro, el corcel recupera la misma cantidad si está a 5 pies. Paso de Otro Mundo (1/descanso largo).`,
      };
    },
  },
  {
    id: 'custom',
    name: 'Compañero Personalizado',
    tag: 'Lobo, Gólem, Mascota o Aliado de Campaña',
    recommendedClasses: [],
    icon: 'ph-sparkle',
    build() {
      return {
        ac: 13,
        maxHp: 15,
        speed: 30,
        monsterType: 'Bestia',
        stats: { str: 12, dex: 14, con: 12, int: 6, wis: 12, cha: 8 },
        weapons: [
          { name: 'Mordisco / Ataque', hit: '+4', dmg: '1d6+2 Perforante' },
        ],
        actionDescription: 'Compañero o invocación de campaña en bloque con su dueño.',
      };
    },
  },
];

export function buildCompanionCreaturePayload(companionDef, owner) {
  // Imported directly from MonsterPickerModal (bestiary / custom / module)
  if (companionDef.templateId === 'monster' && companionDef.monsterTemplate) {
    const m = companionDef.monsterTemplate;
    return {
      name: companionDef.name || m.name || 'Compañero',
      ac: parseInt(m.ac, 10) || 12,
      maxHp: parseInt(m.maxHp ?? m.hp, 10) || 10,
      speed: parseInt(m.speed, 10) || 30,
      cr: m.cr ? String(m.cr) : '',
      monsterType: m.monsterType || 'Bestia',
      stats: m.stats ? { ...m.stats } : { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      weapons: Array.isArray(m.weapons) ? m.weapons.map(w => ({ ...w })) : [],
      spells: Array.isArray(m.spells) ? [...m.spells] : [],
      resistances: Array.isArray(m.resistances) ? [...m.resistances] : [],
      immunities: Array.isArray(m.immunities) ? [...m.immunities] : [],
      vulnerabilities: Array.isArray(m.vulnerabilities) ? [...m.vulnerabilities] : [],
      savingThrowProfs: m.savingThrowProfs ? { ...m.savingThrowProfs } : null,
      actionDescription: companionDef.notes?.trim() || m.actionDescription || '',
      token: companionDef.token ?? m.token ?? '',
      tokenFrame: companionDef.tokenFrame ?? m.tokenFrame ?? 'auto',
      tokenMode: companionDef.tokenMode ?? m.tokenMode ?? 'circle',
    };
  }

  const tpl = COMPANION_TEMPLATES.find(t => t.id === companionDef.templateId);
  const computed = tpl && companionDef.templateId !== 'custom'
    ? tpl.build(owner)
    : null;

  const ac = companionDef.templateId === 'custom'
    ? (parseInt(companionDef.ac, 10) || 12)
    : (computed?.ac ?? 13);
  const maxHp = companionDef.templateId === 'custom'
    ? (parseInt(companionDef.maxHp, 10) || 15)
    : (computed?.maxHp ?? 15);
  const speed = companionDef.templateId === 'custom'
    ? (parseInt(companionDef.speed, 10) || 30)
    : (computed?.speed ?? 30);

  return {
    name: companionDef.name || tpl?.name || 'Compañero',
    ac,
    maxHp,
    speed,
    cr: '',
    monsterType: computed?.monsterType || companionDef.monsterType || 'Bestia',
    stats: computed?.stats || { str: 12, dex: 14, con: 12, int: 6, wis: 12, cha: 8 },
    weapons: companionDef.templateId === 'custom'
      ? (companionDef.attackName
          ? [{ name: companionDef.attackName, hit: companionDef.attackHit || '+4', dmg: companionDef.attackDmg || '1d6+2' }]
          : [])
      : (computed?.weapons || []),
    spells: [],
    resistances: [],
    immunities: [],
    vulnerabilities: [],
    savingThrowProfs: null,
    actionDescription: companionDef.notes?.trim()
      || computed?.actionDescription
      || '',
  };
}

import { CLASS_SAVE_PROFS, PROF_BONUS } from './index.js';
import { getExhaustionPenalty } from '../utils/combatHelpers.js';

export const DND_CHECK_GROUPS = [
  {
    label: 'Habilidades (D&D 5e / 2024)',
    options: [
      { value: 'Acrobacias', label: 'Acrobacias (DES)' },
      { value: 'Atletismo', label: 'Atletismo (FUE)' },
      { value: 'Conocimiento Arcano', label: 'Conocimiento Arcano (INT)' },
      { value: 'Engaño', label: 'Engaño (CAR)' },
      { value: 'Historia', label: 'Historia (INT)' },
      { value: 'Interpretación', label: 'Interpretación (CAR)' },
      { value: 'Intimidación', label: 'Intimidación (CAR)' },
      { value: 'Investigación', label: 'Investigación (INT)' },
      { value: 'Juego de Manos', label: 'Juego de Manos (DES)' },
      { value: 'Medicina', label: 'Medicina (SAB)' },
      { value: 'Naturaleza', label: 'Naturaleza (INT)' },
      { value: 'Percepción', label: 'Percepción (SAB)' },
      { value: 'Perspicacia', label: 'Perspicacia (SAB)' },
      { value: 'Persuasión', label: 'Persuasión (CAR)' },
      { value: 'Religión', label: 'Religión (INT)' },
      { value: 'Sigilo', label: 'Sigilo (DES)' },
      { value: 'Supervivencia', label: 'Supervivencia (SAB)' },
      { value: 'Trato con Animales', label: 'Trato con Animales (SAB)' },
    ],
  },
  {
    label: 'Tiradas de Salvación',
    options: [
      { value: 'Salvación de Fuerza', label: 'Salvación de Fuerza (FUE)' },
      { value: 'Salvación de Destreza', label: 'Salvación de Destreza (DES)' },
      { value: 'Salvación de Constitución', label: 'Salvación de Constitución (CON)' },
      { value: 'Salvación de Inteligencia', label: 'Salvación de Inteligencia (INT)' },
      { value: 'Salvación de Sabiduría', label: 'Salvación de Sabiduría (SAB)' },
      { value: 'Salvación de Carisma', label: 'Salvación de Carisma (CAR)' },
    ],
  },
  {
    label: 'Pruebas de Característica',
    options: [
      { value: 'Fuerza', label: 'Fuerza (FUE)' },
      { value: 'Destreza', label: 'Destreza (DES)' },
      { value: 'Constitución', label: 'Constitución (CON)' },
      { value: 'Inteligencia', label: 'Inteligencia (INT)' },
      { value: 'Sabiduría', label: 'Sabiduría (SAB)' },
      { value: 'Carisma', label: 'Carisma (CAR)' },
    ],
  },
];

export const ALL_DND_CHECK_VALUES = new Set(
  DND_CHECK_GROUPS.flatMap(g => g.options.map(o => o.value))
);

const ABILITY_LABELS = {
  str: 'FUE',
  dex: 'DES',
  con: 'CON',
  int: 'INT',
  wis: 'SAB',
  cha: 'CAR',
};

const SKILL_LOOKUP = {
  acrobacias: { type: 'skill', key: 'acrobacias', ability: 'dex' },
  atletismo: { type: 'skill', key: 'atletismo', ability: 'str' },
  'conocimiento arcano': { type: 'skill', key: 'arcanos', ability: 'int' },
  arcanos: { type: 'skill', key: 'arcanos', ability: 'int' },
  engano: { type: 'skill', key: 'engano', ability: 'cha' },
  historia: { type: 'skill', key: 'historia', ability: 'int' },
  interpretacion: { type: 'skill', key: 'actuacion', ability: 'cha' },
  actuacion: { type: 'skill', key: 'actuacion', ability: 'cha' },
  intimidacion: { type: 'skill', key: 'intimidacion', ability: 'cha' },
  investigacion: { type: 'skill', key: 'investigacion', ability: 'int' },
  'juego de manos': { type: 'skill', key: 'juegoDeManos', ability: 'dex' },
  medicina: { type: 'skill', key: 'medicina', ability: 'wis' },
  naturaleza: { type: 'skill', key: 'naturaleza', ability: 'int' },
  percepcion: { type: 'skill', key: 'percepcion', ability: 'wis' },
  perspicacia: { type: 'skill', key: 'perspicacia', ability: 'wis' },
  persuasion: { type: 'skill', key: 'persuasion', ability: 'cha' },
  religion: { type: 'skill', key: 'religion', ability: 'int' },
  sigilo: { type: 'skill', key: 'sigilo', ability: 'dex' },
  supervivencia: { type: 'skill', key: 'supervivencia', ability: 'wis' },
  'trato con animales': { type: 'skill', key: 'tratoAnimales', ability: 'wis' },
  't. animales': { type: 'skill', key: 'tratoAnimales', ability: 'wis' },
  // Saving throws
  'salvacion de fuerza': { type: 'save', ability: 'str' },
  'salvacion de destreza': { type: 'save', ability: 'dex' },
  'salvacion de constitucion': { type: 'save', ability: 'con' },
  'salvacion de inteligencia': { type: 'save', ability: 'int' },
  'salvacion de sabiduria': { type: 'save', ability: 'wis' },
  'salvacion de carisma': { type: 'save', ability: 'cha' },
  // Pure ability checks
  fuerza: { type: 'ability', ability: 'str' },
  destreza: { type: 'ability', ability: 'dex' },
  constitucion: { type: 'ability', ability: 'con' },
  inteligencia: { type: 'ability', ability: 'int' },
  sabiduria: { type: 'ability', ability: 'wis' },
  carisma: { type: 'ability', ability: 'cha' },
};

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Computes the exact modifier for any D&D 5e / 2024 skill, saving throw, or ability check
 * directly from a player creature's character sheet.
 */
export function getCheckModifierDetails(creature, checkName) {
  const norm = normalizeKey(checkName);
  const meta = SKILL_LOOKUP[norm] || { type: 'ability', ability: 'wis' };
  const ability = meta.ability;
  const abilityLabel = ABILITY_LABELS[ability] || 'MOD';

  if (!creature) {
    return { ability, abilityLabel, abilityMod: 0, profMult: 0, profBonus: 2, totalMod: 0, breakdown: `${abilityLabel} +0` };
  }

  const score = Number(creature.stats?.[ability] ?? 10);
  const abilityMod = Math.floor((score - 10) / 2);
  const lvlIdx = Math.max(0, Math.min(19, (Number(creature.characterLevel || creature.level) || 1) - 1));
  const profBonus = Number(creature.profBonus ?? PROF_BONUS[lvlIdx] ?? 2);

  let profMult = 0;
  if (meta.type === 'skill' && meta.key) {
    const val = creature.skillProfs?.[meta.key];
    profMult = val === 'expert' || val === 'expertise' || val === 2 ? 2 : (val ? 1 : 0);
  } else if (meta.type === 'save') {
    const explicitSave = creature.savingThrowProfs?.[ability] ?? creature.saveProfs?.[ability];
    const classSaves = CLASS_SAVE_PROFS[creature.characterClass] || [];
    const hasSaveProf = explicitSave !== undefined ? Boolean(explicitSave) : classSaves.includes(ability);
    profMult = hasSaveProf ? 1 : 0;
  }

  const exhPen = getExhaustionPenalty(creature);
  const totalMod = abilityMod + profMult * profBonus - exhPen;
  const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const parts = [`${abilityLabel} ${fmt(abilityMod)}`];
  if (profMult === 1) parts.push(`Comp. ${fmt(profBonus)}`);
  if (profMult === 2) parts.push(`Pericia ${fmt(profBonus * 2)}`);
  if (exhPen > 0) parts.push(`Agot. -${exhPen}`);

  return {
    ability,
    abilityLabel,
    abilityMod,
    profMult,
    profBonus,
    exhaustionPenalty: exhPen,
    totalMod,
    breakdown: parts.join(', '),
  };
}

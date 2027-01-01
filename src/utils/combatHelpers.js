import { getClassResources, DAMAGE_TYPE_STYLES, CLASS_SAVE_PROFS, PROF_BONUS } from '../constants/index.js';
import { inferWeaponCategory, isThrownWeapon, formatSigned } from './weaponMath.js';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Quick Combat Consumables & Ammo
// ─────────────────────────────────────────────────────────────────────────────
const QUICK_ITEM_KEYWORDS = [
  'flecha', 'virote', 'dardo', 'munici', 'bala', 'piedra de honda',
  'poci', 'elixir', 'pergamino', 'bomba', 'frasco', 'aceite',
  'veneno', 'agua bendita', 'fuego alqu', 'ácido', 'acido',
  'caltrops', 'abrojo', 'red ', 'antorcha', 'jabalina',
];

const DICE_EXPR_RE = /(?:\+|-)?\s*\d+d\d+(?:\s*[+-]\s*\d+)?/i;

export function extractItemDiceFormula(item) {
  if (!item) return null;
  const text = `${item.description || ''} ${item.name || ''}`;
  const match = text.match(DICE_EXPR_RE);
  if (!match) return null;
  return match[0].replace(/\s+/g, '').replace(/^\+/, '');
}

export function isQuickCombatItem(item) {
  if (!item || !(item.name || '').trim()) return false;
  if (item.showInCombat === true) return true;
  if (item.showInCombat === false) return false;
  const lower = (item.name || '').toLowerCase();
  if (QUICK_ITEM_KEYWORDS.some(kw => lower.includes(kw))) return true;
  if ((Number(item.quantity) || 1) > 1 && extractItemDiceFormula(item)) return true;
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Condition Mechanical Warnings (D&D 2024 / 5e)
// ─────────────────────────────────────────────────────────────────────────────
const DISADV_ATTACK_CONDS = ['Envenenado', 'Cegado', 'Asustado', 'Apresado', 'Inmovilizado', 'Tumbado', 'Derribado'];
const DISADV_CHECK_CONDS  = ['Envenenado', 'Asustado'];
const INCAPACITATED_CONDS = ['Aturdido', 'Paralizado', 'Inconsciente', 'Petrificado', 'Incapacitado'];

/**
 * D&D 2024 Exhaustion penalty on d20 tests (-2 per exhaustion level, levels 1 to 6).
 */
export function getExhaustionPenalty(creature) {
  const conds = Array.isArray(creature?.conditions) ? creature.conditions : [];
  if (!conds.includes('Agotado')) return 0;
  const lv = Math.max(1, Math.min(6, Number(creature?.exhaustionLevel) || 1));
  return lv * 2;
}

/**
 * D&D 2024 Constitution saving throw modifier (includes CLASS_SAVE_PROFS fallback,
 * level-based proficiency fallback when profBonus is empty, and Exhaustion penalty).
 */
export function computeConSaveMod(creature) {
  if (!creature) return { total: 0, base: 0, pb: 2, hasProf: false, exhaustionPenalty: 0 };
  const conScore = parseInt(creature.stats?.con, 10);
  const base = Number.isNaN(conScore) ? 0 : Math.floor((conScore - 10) / 2);
  const lv = Math.max(1, Math.min(20, Number(creature.characterLevel) || 1));
  const pb = Number(creature.profBonus) || PROF_BONUS[lv - 1] || 2;
  const hasProf = creature.savingThrowProfs?.con !== undefined
    ? Boolean(creature.savingThrowProfs.con)
    : Boolean(creature.characterClass && CLASS_SAVE_PROFS[creature.characterClass]?.includes('con'));
  const exhaustionPenalty = getExhaustionPenalty(creature);
  return {
    total: base + (hasProf ? pb : 0) - exhaustionPenalty,
    base,
    pb,
    hasProf,
    exhaustionPenalty,
  };
}

/**
 * D&D 2024 Bloodied (Ensangrentado): active when 0 < HP <= floor(maxHP / 2).
 */
export function isCreatureBloodied(creature) {
  const maxHp = Number(creature?.maxHp) || 0;
  const curHp = Number(creature?.currentHp) || 0;
  return maxHp > 0 && curHp > 0 && curHp <= Math.floor(maxHp / 2);
}

/**
 * D&D 2024 Initiative roll mode:
 *  - Invisible => Advantage
 *  - Sorprendido / Incapacitado (or Aturdido/Paralizado/Petrificado/Inconsciente) => Disadvantage
 *  - Both cancel out to normal
 */
export function getInitiativeRollMode(creature) {
  const conds = (Array.isArray(creature?.conditions) ? creature.conditions : []).map(c =>
    String(c || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  );
  const advReasons = [];
  const disadvReasons = [];
  if (conds.some(k => k.includes('invisible'))) advReasons.push('Invisible');
  if (conds.some(k => k.includes('sorprendido') || k.includes('surprised'))) disadvReasons.push('Sorprendido');
  if (conds.some(k => k.includes('incapacitado') || k.includes('aturdido') || k.includes('paralizado') || k.includes('petrificado') || k.includes('inconsciente'))) {
    disadvReasons.push('Incapacitado');
  }
  let rollMode = 'normal';
  if (advReasons.length > 0 && disadvReasons.length === 0) rollMode = 'advantage';
  else if (disadvReasons.length > 0 && advReasons.length === 0) rollMode = 'disadvantage';
  return { rollMode, advReasons, disadvReasons };
}

export function getConditionCombatWarnings(conditions = [], exhaustionLevel = 1) {
  const list = Array.isArray(conditions) ? conditions : [];
  const disadvAtkSources = list.filter(c => DISADV_ATTACK_CONDS.includes(c));
  const disadvChkSources = list.filter(c => DISADV_CHECK_CONDS.includes(c));
  const incapSources     = list.filter(c => INCAPACITATED_CONDS.includes(c));
  const hasExhaustion    = list.includes('Agotado');
  const exhLv            = Math.max(1, Math.min(6, Number(exhaustionLevel) || 1));
  const exhaustionPenalty = hasExhaustion ? exhLv * 2 : 0;

  const badges = [];
  if (incapSources.length > 0) {
    badges.push({
      id: 'incap',
      label: `Sin acciones (${incapSources.join(', ')})`,
      tone: 'crimson',
      icon: 'ph-prohibit',
    });
  }
  if (disadvAtkSources.length > 0) {
    badges.push({
      id: 'disadv-atk',
      label: `Desventaja en ataques (${disadvAtkSources.join(', ')})`,
      tone: 'amber',
      icon: 'ph-warning',
    });
  }
  if (hasExhaustion) {
    badges.push({
      id: 'exhaustion',
      label: `Agotado Nv.${exhLv}: −${exhaustionPenalty} a d20 y −${exhLv * 5} ft`,
      tone: 'amber',
      icon: 'ph-battery-warning',
    });
  }

  return {
    hasDisadvantageAttack: disadvAtkSources.length > 0,
    hasDisadvantageCheck: disadvChkSources.length > 0,
    isIncapacitated: incapSources.length > 0,
    exhaustionPenalty,
    badges,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Empty Weapon Row Detection
// ─────────────────────────────────────────────────────────────────────────────
export function isWeaponEntryEmpty(w) {
  if (!w || typeof w !== 'object') return true;
  return !(
    (w.name || '').trim() ||
    (w.hit || '').trim() ||
    (w.dmg || '').trim() ||
    (w.saveDc || '').trim() ||
    (w.description || '').trim()
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Passive Traits Extractor & 0-HP Relentless Reminder
// ─────────────────────────────────────────────────────────────────────────────
export function parsePassiveTraits(actionDescription = '') {
  const text = String(actionDescription || '').trim();
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  const traits = [];
  let inTraitsSection = false;
  let sawExplicitHeader = false;

  const SECTION_STOP_RE = /^(ACCIONES|ACCIÓN ADICIONAL|ACCION ADICIONAL|ACCIONES ADICIONALES|REACCIÓN|REACCION|REACCIONES|ACCIONES LEGENDARIAS|ACCIONES DE GUARIDA)\b/i;
  const TRAITS_HEADER_RE = /^(RASGOS|RASGOS PASIVOS|PASIVAS|HABILIDADES PASIVAS|TRAITS)\b/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (TRAITS_HEADER_RE.test(line)) {
      inTraitsSection = true;
      sawExplicitHeader = true;
      continue;
    }
    if (SECTION_STOP_RE.test(line)) {
      inTraitsSection = false;
      continue;
    }

    if (inTraitsSection) {
      const m = line.match(/^[•\-*·]?\s*([^:.]{2,50})[:.]\s*(.+)$/);
      if (m) {
        traits.push({ name: m[1].trim(), text: m[2].trim() });
      }
    }
  }

  // Fallback for statblocks without explicit "RASGOS" header: look for known passive bullet lines before ACCIONES
  if (!sawExplicitHeader) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (SECTION_STOP_RE.test(line)) break;
      const m = line.match(/^[•\-*·]\s*([^:.]{2,45})[:.]\s*(.+)$/);
      if (m) {
        traits.push({ name: m[1].trim(), text: m[2].trim() });
      }
    }
  }

  return traits;
}

const RELENTLESS_RE = /\b(implacable|relentless|fortaleza de no[- ]?muerto|undead fortitude|resistencia implacable|furia implacable)\b/i;

export function findZeroHpPassiveTrait(creature) {
  if (!creature) return null;
  const traits = parsePassiveTraits(creature.actionDescription || '');
  const found = traits.find(t => RELENTLESS_RE.test(`${t.name} ${t.text}`));
  if (found) return found;
  if (Array.isArray(creature.customMechanics)) {
    const cm = creature.customMechanics.find(m => RELENTLESS_RE.test(`${m?.title || ''} ${m?.description || ''}`));
    if (cm) return { name: cm.title || 'Implacable', text: cm.description || '' };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Non-destructive Class/Level Resource Sync (D&D 2024)
// ─────────────────────────────────────────────────────────────────────────────
export function computeSyncedClassResources(creature) {
  const cls = creature?.characterClass || '';
  const lv  = Math.max(1, Math.min(20, parseInt(creature?.characterLevel, 10) || 1));
  if (!cls) {
    return { nextResources: creature?.classResources || {}, missingCount: 0, outdatedCount: 0, needsSync: false };
  }

  const expected = getClassResources(cls, lv);
  const currentMap = creature?.classResources && typeof creature.classResources === 'object'
    ? creature.classResources
    : {};

  let missingCount = 0;
  let outdatedCount = 0;
  const nextResources = { ...currentMap };

  Object.entries(expected).forEach(([key, spec]) => {
    const existing = currentMap[key];
    if (!existing) {
      missingCount += 1;
      nextResources[key] = { ...spec };
      return;
    }
    const maxChanged = existing.max !== spec.max;
    const labelChanged = existing.label !== spec.label;
    const restChanged = existing.restType !== spec.restType;
    if (maxChanged || labelChanged || restChanged) {
      outdatedCount += 1;
      const spent = Math.max(0, (existing.max ?? spec.max) - (existing.current ?? spec.max));
      nextResources[key] = {
        ...existing,
        label: spec.label,
        max: spec.max,
        restType: spec.restType,
        current: Math.max(0, Math.min(spec.max, spec.max - spent)),
      };
    }
  });

  return {
    nextResources,
    missingCount,
    outdatedCount,
    needsSync: missingCount > 0 || outdatedCount > 0,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Weapon Ammunition & Thrown Auto-Effect Support
// ─────────────────────────────────────────────────────────────────────────────
const normalizeText = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const AMMO_EXCLUDE_RE = /\b(pocion|elixir|pergamino|scroll|racion|antorcha|antidoto|cuerda|agua bendita)\b/;
const AMMO_ITEM_KEYWORDS = [
  'flecha', 'virote', 'dardo', 'bala', 'munici', 'piedra',
  'jabalina', 'hacha de mano', 'daga', 'lanza', 'tridente',
  'martillo ligero', 'cuchillo', 'shuriken',
  'arrow', 'bolt', 'dart', 'bullet', 'javelin', 'dagger',
  'spear', 'handaxe', 'trident',
];

const DAMAGE_TYPE_ENTRIES = Object.keys(DAMAGE_TYPE_STYLES).map(key => ({
  key,
  norm: normalizeText(key),
}));

/**
 * Determines whether a weapon supports an ammunition / thrown selector.
 * Respects explicit boolean `weapon.usesAmmo` override (checkbox in weapon config).
 */
export function weaponSupportsAmmo(weapon, fallbackCategory = null) {
  if (!weapon || typeof weapon !== 'object') return false;
  if (typeof weapon.usesAmmo === 'boolean') return weapon.usesAmmo;

  const cat = inferWeaponCategory(weapon, fallbackCategory);
  if (cat === 'ranged') return true;
  if (isThrownWeapon(weapon.name)) return true;
  if (/\d+\s*\/\s*\d+/.test(String(weapon.range || ''))) return true;

  const extraText = normalizeText(`${weapon.properties || ''} ${weapon.description || ''} ${weapon.notes || ''}`);
  if (/\b(arrojadiz\w*|municion\w*|thrown|ammunition)\b/.test(extraText)) return true;

  return false;
}

/**
 * Checks if an inventory item can be selected as ammunition / thrown projectile.
 */
export function isAmmoItem(item) {
  if (!item || !(item.name || '').trim()) return false;
  if (item.isAmmo === true) return true;
  const normName = normalizeText(item.name);
  if (AMMO_EXCLUDE_RE.test(normName)) return false;
  return AMMO_ITEM_KEYWORDS.some(kw => normName.includes(kw));
}

/**
 * Parses an ammo item's name and description to extract:
 * - magicBonus (+1, +2, +3 to attack & damage)
 * - extraComps (extra damage dice + damage type, e.g. +1d4 Fuego)
 * - note (any remaining special rule text like save DC / condition)
 * - summary (short UI summary string)
 */
export function parseAmmoEffect(item) {
  if (!item) return { magicBonus: 0, extraComps: [], note: '', summary: '' };

  const rawName = String(item.name || '');
  const rawDesc = String(item.description || '').trim();

  // 1. Magic bonus (+1 / +2 / +3), avoiding dice expressions like +1d4
  let magicBonus = 0;
  const nameBonusMatch = rawName.match(/(?:^|\s)([+-]\d+)(?!\s*d\d)(?=\s|$|[),.;:])/i);
  if (nameBonusMatch) {
    magicBonus = parseInt(nameBonusMatch[1], 10) || 0;
  } else if (rawDesc) {
    const descBonusMatch = rawDesc.match(/([+-]\d+)(?!\s*d\d)\s*(?:a\s+)?(?:ataque|atq|impacto|daño|dano|tiradas)/i);
    if (descBonusMatch) {
      magicBonus = parseInt(descBonusMatch[1], 10) || 0;
    }
  }

  // 2. Extra damage dice (e.g. "+1d4 daño de fuego", "1d6 frío + 1d4 ácido")
  const extraComps = [];
  const diceSource = rawDesc || rawName;
  const segments = diceSource.split(/(?:[,;•\n]+|\s+\+\s+)/);
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;
    const diceMatch = trimmed.match(/(\d*d\d+)(?:\s*([+-]\s*\d+))?/i);
    if (!diceMatch) continue;
    const dice = diceMatch[1].replace(/\s+/g, '');
    const mod = diceMatch[2] ? diceMatch[2].replace(/\s+/g, '') : null;
    const normSeg = normalizeText(trimmed);
    const typeEntry = DAMAGE_TYPE_ENTRIES.find(t => normSeg.includes(t.norm));
    extraComps.push({
      dice,
      mod,
      flat: null,
      type: typeEntry ? typeEntry.key : null,
    });
  }

  // 3. Summary parts
  const summaryParts = [];
  if (magicBonus !== 0) {
    summaryParts.push(`${formatSigned(magicBonus)} Atq/Daño`);
  }
  for (const c of extraComps) {
    const formula = `+${c.dice}${c.mod || ''}`;
    summaryParts.push(c.type ? `${formula} ${c.type}` : formula);
  }

  // 4. Residual special note (e.g., "CD 13 CON o Envenenado") if description has more than just the parsed bonus/dice
  let note = '';
  if (rawDesc) {
    let cleaned = rawDesc
      .replace(/[+-]?\d+\s*(?:a\s+)?(?:ataque|atq|impacto)(?:\s*y\s*(?:daño|dano))?/gi, '')
      .replace(/[+-]?\s*\d*d\d+(?:\s*[+-]\s*\d+)?(?:\s*(?:de\s+)?(?:daño|dano))?(?:\s*(?:de\s+)?[a-záéíóúñ]+)?/gi, '')
      .replace(/^[\s,.;:·+-]+|[\s,.;:·+-]+$/g, '')
      .trim();
    if (cleaned.length >= 4) {
      note = rawDesc;
    }
  }

  return {
    magicBonus,
    extraComps,
    note,
    summary: summaryParts.join(' · '),
  };
}

/**
 * Applies an active ammunition item's bonuses and extra damage dice to the result of computeWeaponRolls.
 */
export function applyAmmoToWeaponCalc(calc, ammoItem) {
  if (!calc || !ammoItem) return { ...calc, ammoEffect: null };

  const ammoEffect = parseAmmoEffect(ammoItem);
  const { magicBonus, extraComps } = ammoEffect;
  if (magicBonus === 0 && extraComps.length === 0) {
    return { ...calc, ammoEffect };
  }

  // Attack bonus adjustment
  let hitTotal = calc.hitTotal;
  let hitDisplay = calc.hitDisplay;
  let hitBreakdown = calc.hitBreakdown || '';

  if (magicBonus !== 0 && hitTotal !== null) {
    hitTotal = hitTotal + magicBonus;
    hitDisplay = formatSigned(hitTotal);
    hitBreakdown = hitBreakdown
      ? `${hitBreakdown} · ${ammoItem.name} ${formatSigned(magicBonus)}`
      : `${ammoItem.name} ${formatSigned(magicBonus)}`;
  }

  // Damage components adjustment
  let effectiveComps = (calc.effectiveComps || []).map(c => ({ ...c }));
  const dmgPartsBreakdown = calc.dmgBreakdown ? [calc.dmgBreakdown] : [];

  if (magicBonus !== 0) {
    let applied = false;
    effectiveComps = effectiveComps.map(c => {
      if (!applied && c.dice) {
        applied = true;
        const curMod = c.mod ? parseInt(c.mod, 10) || 0 : 0;
        const nextMod = curMod + magicBonus;
        return { ...c, mod: nextMod === 0 ? '' : formatSigned(nextMod) };
      }
      return c;
    });
    if (!applied && effectiveComps.length > 0 && effectiveComps[0].flat) {
      const curFlat = parseInt(effectiveComps[0].flat, 10) || 0;
      effectiveComps[0] = { ...effectiveComps[0], flat: String(curFlat + magicBonus) };
    }
    dmgPartsBreakdown.push(`${ammoItem.name} ${formatSigned(magicBonus)}`);
  }

  if (extraComps.length > 0) {
    effectiveComps = [...effectiveComps, ...extraComps.map(c => ({ ...c }))];
    extraComps.forEach(c => {
      dmgPartsBreakdown.push(`+${c.dice}${c.mod || ''}${c.type ? ` ${c.type}` : ''}`);
    });
  }

  const dmgNotationParts = effectiveComps.map(c => {
    if (c.dice) return c.dice + (c.mod || '');
    if (c.flat) {
      const n = parseInt(c.flat, 10);
      return Number.isNaN(n) || n === 0 ? '' : (n > 0 ? `+${n}` : `${n}`);
    }
    return '';
  }).filter(Boolean);

  const dmgNotation = dmgNotationParts
    .join('+')
    .replace(/^\+/, '')
    .replace(/\+\+/g, '+')
    .replace(/\+-/g, '-');
  const hasDmgRoll = /\d*d\d+/i.test(dmgNotation);

  return {
    ...calc,
    hitTotal,
    hitDisplay,
    hitBreakdown,
    effectiveComps,
    dmgNotation,
    hasDmgRoll,
    dmgBreakdown: dmgPartsBreakdown.join(' · '),
    ammoEffect,
  };
}

/**
 * D&D 2024 Hit Dice helper:
 *  - Barbarian d12, Fighter/Paladin/Ranger d10, Wizard/Sorcerer d6, others d8.
 *  - Long Rest restores 100% of spent Hit Dice (D&D 2024 official rule).
 */
export function getCreatureHitDiceInfo(creature) {
  const cls = String(creature?.characterClass || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  let sides = 8;
  if (/barbar/.test(cls)) sides = 12;
  else if (/guerrer|fighter|palad|explor|ranger/.test(cls)) sides = 10;
  else if (/mago|wizard|hechicer|sorcerer/.test(cls)) sides = 6;
  const max = Math.max(1, Number(creature?.characterLevel) || 1);
  const current = creature?.hitDiceCurrent != null
    ? Math.max(0, Math.min(max, Number(creature.hitDiceCurrent)))
    : max;
  return { sides, max, current };
}

/**
 * Detects whether a D&D 2024 spell creates an Emanation / personal aura centered on the caster
 * and returns its radius in feet (0 if not an emanation).
 */
export function detectEmanationRadiusFt(spellName = '', spellData = null) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const hay = norm(`${spellName} ${spellData?.range || ''} ${spellData?.area || ''} ${spellData?.description || ''}`);
  const nameNorm = norm(spellName);
  const isEmanation = /emanaci|emanation/.test(hay)
    || /espiritus guardianes|spirit guardians|aura de|aura of|escudo de fuego|fire shield/.test(nameNorm)
    || (/personal|self/.test(norm(spellData?.range || '')) && /\b(pies|ft|m)\b/.test(norm(spellData?.range || '')));
  if (!isEmanation) return 0;

  const rangeTxt = norm(`${spellData?.range || ''} ${spellData?.area || ''}`);
  const m = rangeTxt.match(/(\d+)\s*(pies|ft|metros|m)\b/);
  if (m) {
    let val = parseInt(m[1], 10);
    if (/metro|\bm\b/.test(m[2])) val = Math.round((val * 3.28084) / 5) * 5;
    if (Number.isFinite(val) && val >= 5 && val <= 120) return val;
  }
  const descMatch = hay.match(/(?:emanaci|aura)[^.]{0,40}?(\d+)\s*(pies|ft|metros|m)\b/);
  if (descMatch) {
    let val = parseInt(descMatch[1], 10);
    if (/metro|\bm\b/.test(descMatch[2])) val = Math.round((val * 3.28084) / 5) * 5;
    if (Number.isFinite(val) && val >= 5 && val <= 120) return val;
  }
  if (/espiritus guardianes|spirit guardians/.test(nameNorm)) return 15;
  if (/aura de|aura of/.test(nameNorm)) return 10;
  return 0;
}

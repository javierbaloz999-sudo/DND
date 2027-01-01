import { getExhaustionPenalty } from './combatHelpers.js';

export const DEFAULT_HAGGLE_TIERS = [
  { dc: 12, pct: 5 },
  { dc: 14, pct: 10 },
  { dc: 20, pct: 20 },
];

export const MERCHANT_PRESETS = [
  {
    id: 'standard',
    label: 'Estándar',
    note: '',
    tiers: [
      { dc: 12, pct: 5 },
      { dc: 14, pct: 10 },
      { dc: 20, pct: 20 },
    ],
  },
  {
    id: 'stingy',
    label: 'Tacaño / Duro',
    note: 'a regañadientes',
    tiers: [
      { dc: 14, pct: 2 },
      { dc: 18, pct: 5 },
      { dc: 20, pct: 10 },
    ],
  },
  {
    id: 'generous',
    label: 'Generoso',
    note: 'encantado de hacer trato',
    tiers: [
      { dc: 10, pct: 15 },
      { dc: 14, pct: 35 },
      { dc: 20, pct: 80 },
    ],
  },
  {
    id: 'inflexible',
    label: 'Inflexible',
    note: 'casi no cede',
    tiers: [
      { dc: 16, pct: 3 },
      { dc: 19, pct: 5 },
      { dc: 22, pct: 10 },
    ],
  },
];

export function normalizeHaggleTiers(tiers) {
  const src = Array.isArray(tiers) && tiers.length > 0 ? tiers : DEFAULT_HAGGLE_TIERS;
  return src
    .map(t => ({
      dc: Math.max(1, Math.min(35, Number(t?.dc) || 12)),
      pct: Math.max(0, Math.min(95, Number(t?.pct) || 0)),
    }))
    .sort((a, b) => a.dc - b.dc);
}

export function evaluateHaggleRoll(total, rawTiers, merchantNote = '') {
  const tiers = normalizeHaggleTiers(rawTiers);
  let matched = null;
  for (const t of tiers) {
    if (total >= t.dc) matched = t;
  }
  const minDc = tiers[0]?.dc ?? 12;
  if (!matched || matched.pct <= 0) {
    return {
      discountPct: 0,
      matchedDc: null,
      explanation: `No supera CD ${minDc}: el mercader mantiene el precio original.`,
    };
  }
  const suffix = merchantNote?.trim() ? ` (${merchantNote.trim()})` : '';
  return {
    discountPct: matched.pct,
    matchedDc: matched.dc,
    explanation: `¡Supera CD ${matched.dc}! Consigue una rebaja del ${matched.pct}%${suffix}.`,
  };
}

export function formatTiersSummary(rawTiers) {
  return normalizeHaggleTiers(rawTiers)
    .map(t => `CD ${t.dc} (-${t.pct}%)`)
    .join(' · ');
}

export function parseCopperPrice(raw) {
  if (!raw) return 0;
  const s = String(raw).trim().toLowerCase().replace(/,/g, '.');
  const tokens = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(po|gp|pp|sp|pe|ep|pc|cp)?/g)];
  if (tokens.length === 0) return 0;
  let totalCp = 0;
  for (const [, numStr, unit] of tokens) {
    const num = parseFloat(numStr);
    if (Number.isNaN(num) || num < 0) continue;
    switch (unit || 'po') {
      case 'po':
      case 'gp':
        totalCp += num * 100;
        break;
      case 'pe':
      case 'ep':
        totalCp += num * 50;
        break;
      case 'pp':
      case 'sp':
        totalCp += num * 10;
        break;
      case 'pc':
      case 'cp':
        totalCp += num;
        break;
      default:
        totalCp += num * 100;
        break;
    }
  }
  return Math.max(0, Math.round(totalCp));
}

export function formatCopperReadable(cp) {
  const total = Math.max(0, Math.round(cp || 0));
  if (total === 0) return '0 po';
  const po = Math.floor(total / 100);
  const pp = Math.floor((total % 100) / 10);
  const pc = total % 10;
  const parts = [];
  if (po > 0) parts.push(`${po} po`);
  if (pp > 0) parts.push(`${pp} pp`);
  if (pc > 0) parts.push(`${pc} pc`);
  return parts.join(' ');
}

export function getPersuasionDetails(player) {
  if (!player) return { chaScore: 10, chaMod: 0, profMult: 0, profBonus: 2, exhaustionPenalty: 0, totalMod: 0 };
  const chaScore = Number(player.stats?.cha ?? 10);
  const chaMod = Math.floor((chaScore - 10) / 2);
  const rawLevel = Number(player.characterLevel || player.level || 1);
  const parsedPb = parseInt(player.profBonus, 10);
  const profBonus = !Number.isNaN(parsedPb) && parsedPb > 0
    ? parsedPb
    : (Math.ceil(Math.max(1, rawLevel) / 4) + 1);
  const skillVal = player.skillProfs?.persuasion;
  const profMult = skillVal === 'expert' || skillVal === 'expertise' || skillVal === 2 ? 2 : (skillVal ? 1 : 0);
  const exhPen = getExhaustionPenalty(player);
  const totalMod = chaMod + profMult * profBonus - exhPen;
  return { chaScore, chaMod, profMult, profBonus, exhaustionPenalty: exhPen, totalMod };
}

export function formatMod(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

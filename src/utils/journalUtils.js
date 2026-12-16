// Helpers & constants for the Baldur's Gate 3-style Clue & Story Journal system.

export const CLUE_CATEGORIES = [
  { id: 'quest',  label: 'Misión',  icon: 'ph-scroll',       color: '#b45309', badgeCls: 'bg-[#fef3c7] text-[#92400e] border-[#d97706]/45' },
  { id: 'clue',   label: 'Pista',   icon: 'ph-magnifying-glass', color: '#1d4ed8', badgeCls: 'bg-[#dbeafe] text-[#1e40af] border-[#3b82f6]/45' },
  { id: 'secret', label: 'Secreto', icon: 'ph-key',          color: '#6d28d9', badgeCls: 'bg-[#ede9fe] text-[#5b21b6] border-[#7c3aed]/45' },
  { id: 'rumor',  label: 'Rumor',   icon: 'ph-chats-circle', color: '#0f766e', badgeCls: 'bg-[#ccfbf1] text-[#115e59] border-[#14b8a6]/45' },
  { id: 'danger', label: 'Peligro', icon: 'ph-warning',      color: '#b91c1c', badgeCls: 'bg-[#fee2e2] text-[#991b1b] border-[#ef4444]/45' },
];

export const CLUE_CATEGORY_MAP = Object.fromEntries(CLUE_CATEGORIES.map(c => [c.id, c]));

export function formatJournalDate(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Collects all unique Quest / Trama names across all creatures' clues for autocomplete.
 */
export function collectKnownQuests(creatures = []) {
  const set = new Set();
  for (const c of creatures || []) {
    for (const clue of c?.clues || []) {
      const q = String(clue?.quest || '').trim();
      if (q) set.add(q);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Extracts all REVEALED clues across all creatures into a clean, Fog-of-War-safe
 * array of journal entries (never includes unrevealed clues or DM-only DC checks).
 */
export function extractRevealedJournalEntries(creatures = []) {
  const entries = [];
  for (const c of creatures || []) {
    if (!Array.isArray(c?.clues) || c.clues.length === 0) continue;
    for (const clue of c.clues) {
      if (!clue || !clue.revealed) continue;
      entries.push({
        id: `${c.id}_${clue.id}`,
        clueId: clue.id,
        title: String(clue.title || 'Pista descubierta').trim(),
        detail: String(clue.detail || '').trim(),
        category: CLUE_CATEGORY_MAP[clue.category] ? clue.category : 'clue',
        quest: String(clue.quest || '').trim(),
        sourceId: c.id,
        sourceName: c.name || 'Desconocido',
        sourceType: c.type || 'neutral',
        revealedAt: Number(clue.revealedAt) || Date.now(),
        sessionLabel: String(clue.sessionLabel || '').trim(),
        targetPlayerIds: Array.isArray(clue.targetPlayerIds) ? clue.targetPlayerIds.filter(Boolean) : [],
      });
    }
  }
  return entries.sort((a, b) => (b.revealedAt || 0) - (a.revealedAt || 0));
}

/**
 * Converts revealed journal entries array to a Firestore-friendly map keyed by entry.id.
 */
export function buildJournalEntriesMap(creatures = []) {
  const entries = extractRevealedJournalEntries(creatures);
  const map = {};
  for (const e of entries) {
    map[e.id] = e;
  }
  return map;
}

/**
 * Filters revealed entries visible to a specific player creatureId.
 */
export function filterJournalEntriesForPlayer(entries = [], playerCreatureId = null) {
  if (!playerCreatureId) return entries;
  return (entries || []).filter(e =>
    !Array.isArray(e.targetPlayerIds)
    || e.targetPlayerIds.length === 0
    || e.targetPlayerIds.includes(playerCreatureId)
  );
}

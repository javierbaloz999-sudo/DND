import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'dndTracker_Factions';
const FACTIONS_UPDATED_EVENT = 'dnd-factions-updated';

export const FACTION_COLORS = [
  { id: 'crimson',  label: 'Carmesí',   hex: '#dc2626', bg: 'rgba(220,38,38,0.16)',  border: 'rgba(220,38,38,0.55)',  text: '#fca5a5' },
  { id: 'sapphire', label: 'Zafiro',    hex: '#2563eb', bg: 'rgba(37,99,235,0.16)',  border: 'rgba(37,99,235,0.55)',  text: '#93c5fd' },
  { id: 'emerald',  label: 'Esmeralda', hex: '#16a34a', bg: 'rgba(22,163,74,0.16)',  border: 'rgba(22,163,74,0.55)',  text: '#86efac' },
  { id: 'amber',    label: 'Ámbar',     hex: '#d97706', bg: 'rgba(217,119,6,0.16)',  border: 'rgba(217,119,6,0.55)',  text: '#fcd34d' },
  { id: 'violet',   label: 'Violeta',   hex: '#9333ea', bg: 'rgba(147,51,234,0.16)', border: 'rgba(147,51,234,0.55)', text: '#d8b4fe' },
  { id: 'teal',     label: 'Turquesa',  hex: '#0d9488', bg: 'rgba(13,148,136,0.16)', border: 'rgba(13,148,136,0.55)', text: '#5eead4' },
  { id: 'rose',     label: 'Rosa',      hex: '#e11d48', bg: 'rgba(225,29,72,0.16)',  border: 'rgba(225,29,72,0.55)',  text: '#fda4af' },
  { id: 'orange',   label: 'Naranja',   hex: '#ea580c', bg: 'rgba(234,88,12,0.16)',  border: 'rgba(234,88,12,0.55)',  text: '#fdba74' },
  { id: 'indigo',   label: 'Índigo',    hex: '#4f46e5', bg: 'rgba(79,70,229,0.16)',  border: 'rgba(79,70,229,0.55)',  text: '#a5b4fc' },
  { id: 'slate',    label: 'Acero',     hex: '#64748b', bg: 'rgba(100,116,139,0.18)',border: 'rgba(100,116,139,0.55)',text: '#cbd5e1' },
];

export function getFactionColorMeta(colorOrHex) {
  if (!colorOrHex) return FACTION_COLORS[0];
  const byId = FACTION_COLORS.find(c => c.id === colorOrHex || c.hex.toLowerCase() === String(colorOrHex).toLowerCase());
  if (byId) return byId;
  return {
    id: 'custom',
    label: 'Personalizado',
    hex: colorOrHex,
    bg: `${colorOrHex}26`,
    border: `${colorOrHex}88`,
    text: colorOrHex,
  };
}

export function loadFactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFactions(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list || []));
    window.dispatchEvent(new Event(FACTIONS_UPDATED_EVENT));
  } catch {
    // ignore storage errors
  }
}

const normFactionName = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/**
 * Finds an existing faction by name (case/accent-insensitive) or creates a new one
 * with the next available palette color.
 */
export function findOrCreateFactionByName(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return null;
  const current = loadFactions();
  const key = normFactionName(cleanName);
  const existing = current.find(f => normFactionName(f.name) === key);
  if (existing) return existing;

  const colorObj = FACTION_COLORS[current.length % FACTION_COLORS.length] || FACTION_COLORS[0];
  const created = {
    id: `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    color: colorObj.hex,
    icon: 'ph-flag-banner',
    iconImage: '',
    iconFrame: 'gold',
    iconMode: 'circle',
    notes: '',
    createdAt: Date.now(),
  };
  saveFactions([...current, created]);
  return created;
}

export function useFactions() {
  const [factions, setFactions] = useState(() => loadFactions());

  useEffect(() => {
    const sync = () => setFactions(loadFactions());
    window.addEventListener(FACTIONS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FACTIONS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const addFaction = useCallback(({ name, color = '#dc2626', icon = 'ph-flag-banner', iconImage = '', iconFrame = 'gold', iconMode = 'circle', notes = '' }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const item = {
      id: `fac_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      color: color || FACTION_COLORS[0].hex,
      icon: icon || 'ph-flag-banner',
      iconImage: iconImage || '',
      iconFrame: iconFrame || 'gold',
      iconMode: iconMode || 'circle',
      notes: String(notes || '').trim(),
      createdAt: Date.now(),
    };
    const next = [...loadFactions(), item];
    saveFactions(next);
    setFactions(next);
    return item;
  }, []);

  const updateFaction = useCallback((id, patch) => {
    if (!id) return;
    const next = loadFactions().map(f => (f.id === id ? { ...f, ...patch } : f));
    saveFactions(next);
    setFactions(next);
  }, []);

  const removeFaction = useCallback((id) => {
    if (!id) return;
    const next = loadFactions().filter(f => f.id !== id);
    saveFactions(next);
    setFactions(next);
  }, []);

  const getFactionById = useCallback(
    (id) => (id ? factions.find(f => f.id === id) || null : null),
    [factions]
  );

  return {
    factions,
    addFaction,
    updateFaction,
    removeFaction,
    getFactionById,
  };
}

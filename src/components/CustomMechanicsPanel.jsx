import { useState, lazy, Suspense } from 'react';
import { generateId } from '../utils/index.jsx';
import { rollDice, parseDamageFormula } from '../utils/dice.js';
import TokenAvatar from './TokenAvatar.jsx';
import { loadFactions, useFactions, FACTION_COLORS } from '../utils/factions.js';

const TokenEditorModal = lazy(() => import('./TokenEditorModal.jsx'));

export const MECHANIC_CATEGORIES = {
  mecanica:  { id: 'mecanica',  label: 'Mecánica',    icon: 'ph-gear-six',     color: '#5c3317', bg: 'rgba(92,51,23,0.10)',   border: 'rgba(92,51,23,0.35)'   },
  bendicion: { id: 'bendicion', label: 'Bendición',   icon: 'ph-sun',          color: '#8b6914', bg: 'rgba(139,105,20,0.12)', border: 'rgba(139,105,20,0.40)' },
  faccion:   { id: 'faccion',   label: 'Facción',     icon: 'ph-flag-banner',  color: '#1a5c2a', bg: 'rgba(26,92,42,0.10)',   border: 'rgba(26,92,42,0.38)'   },
  maldicion: { id: 'maldicion', label: 'Maldición',   icon: 'ph-skull',        color: '#7a1c1c', bg: 'rgba(122,28,28,0.10)',  border: 'rgba(122,28,28,0.38)'  },
  pacto:     { id: 'pacto',     label: 'Pacto',       icon: 'ph-flame',        color: '#4a1c6b', bg: 'rgba(74,28,107,0.10)',  border: 'rgba(74,28,107,0.38)'  },
  reliquia:  { id: 'reliquia',  label: 'Reliquia',    icon: 'ph-diamond',      color: '#1a5c6b', bg: 'rgba(26,92,107,0.10)',  border: 'rgba(26,92,107,0.38)'  },
  lore:      { id: 'lore',      label: 'Lore',        icon: 'ph-book-open',    color: '#1a3a6b', bg: 'rgba(26,58,107,0.10)',  border: 'rgba(26,58,107,0.35)'  },
  secreto:   { id: 'secreto',   label: 'Secreto DM',  icon: 'ph-eye-slash',    color: '#2c1a0e', bg: 'rgba(44,26,14,0.10)',   border: 'rgba(44,26,14,0.40)'   },
};

export const FACET_CATEGORY_IDS = ['bendicion', 'faccion', 'maldicion', 'pacto', 'reliquia', 'mecanica', 'lore'];

export const FACET_ICON_PRESETS = [
  { icon: 'ph-sun',            label: 'Sol' },
  { icon: 'ph-moon-stars',     label: 'Luna' },
  { icon: 'ph-crown',          label: 'Corona' },
  { icon: 'ph-flame',          label: 'Llama' },
  { icon: 'ph-skull',          label: 'Calavera' },
  { icon: 'ph-eye',            label: 'Ojo' },
  { icon: 'ph-shield-chevron', label: 'Escudo' },
  { icon: 'ph-sword',          label: 'Espada' },
  { icon: 'ph-sparkle',        label: 'Estrella' },
  { icon: 'ph-feather',        label: 'Pluma' },
  { icon: 'ph-compass',        label: 'Brújula' },
  { icon: 'ph-tree',           label: 'Árbol' },
  { icon: 'ph-scales',         label: 'Balanza' },
  { icon: 'ph-mask-happy',     label: 'Máscara' },
  { icon: 'ph-lightning',      label: 'Rayo' },
  { icon: 'ph-paw-print',      label: 'Garra' },
  { icon: 'ph-diamond',        label: 'Diamante' },
  { icon: 'ph-scroll',         label: 'Pergamino' },
  { icon: 'ph-flower-lotus',   label: 'Loto' },
  { icon: 'ph-anchor',         label: 'Ancla' },
];

/**
 * Normalizes a creature's special facets into an array (migrating legacy single `specialFacet` automatically).
 */
export function getCreatureSpecialFacets(creature) {
  if (Array.isArray(creature?.specialFacets)) {
    return creature.specialFacets;
  }
  const legacy = creature?.specialFacet;
  if (legacy && typeof legacy === 'object' && (legacy.title?.trim() || legacy.mechanicsNotes?.trim() || legacy.iconImage || legacy.icon)) {
    return [{
      id: legacy.id || 'facet_legacy',
      title: legacy.title || '',
      category: legacy.category || 'bendicion',
      mechanicsNotes: legacy.mechanicsNotes || '',
      icon: legacy.icon || '',
      iconImage: legacy.iconImage || '',
      iconFrame: legacy.iconFrame || 'gold',
      iconMode: legacy.iconMode || 'circle',
    }];
  }
  return [];
}

/**
 * Returns ALL compact badges `[{ id, title, category, iconImage, iconFrame, iconMode, creatureType, icon }]`
 * to display beside the character's peana and under their name.
 */
export function getSpecialFacetBadges(creature, { isPlayerView = false } = {}) {
  const facets = getCreatureSpecialFacets(creature);
  const badges = [];

  // Shared Faction Emblem (auto-reflected across every creature in this faction)
  if (creature?.factionId) {
    const fac = loadFactions().find(f => f.id === creature.factionId);
    if (fac) {
      const facColor = fac.color || MECHANIC_CATEGORIES.faccion.color;
      badges.push({
        id: `faction_${fac.id}`,
        title: fac.name || 'Facción',
        category: {
          ...MECHANIC_CATEGORIES.faccion,
          color: facColor,
          bg: `${facColor}22`,
          border: `${facColor}88`,
        },
        iconImage: fac.iconImage || '',
        iconFrame: fac.iconFrame || 'gold',
        iconMode: fac.iconMode || 'circle',
        creatureType: creature?.type || 'neutral',
        icon: fac.icon || 'ph-flag-banner',
        isSharedFaction: true,
      });
    }
  }

  for (const facet of facets) {
    if (!(facet?.title?.trim() || facet?.iconImage || facet?.icon)) continue;
    const cat = MECHANIC_CATEGORIES[facet.category] || MECHANIC_CATEGORIES.bendicion;
    badges.push({
      id: facet.id || facet.title || `facet_${badges.length}`,
      title: (facet.title || '').trim(),
      category: cat,
      iconImage: facet.iconImage || '',
      iconFrame: facet.iconFrame || 'gold',
      iconMode: facet.iconMode || 'circle',
      creatureType: creature?.type || 'player',
      icon: facet.icon || cat.icon,
    });
  }
  if (badges.length > 0) return badges;

  // Fallback: if no facet was configured yet, show the first active non-secret customMechanic title
  const list = Array.isArray(creature?.customMechanics) ? creature.customMechanics : [];
  const first = list.find(m =>
    m?.title?.trim() &&
    m.active !== false &&
    (!isPlayerView || (!m.dmOnly && m.category !== 'secreto'))
  );
  if (first) {
    const cat = MECHANIC_CATEGORIES[first.category] || MECHANIC_CATEGORIES.bendicion;
    return [{
      id: first.id || 'mech_fallback',
      title: first.title.trim(),
      category: cat,
      iconImage: '',
      iconFrame: 'gold',
      iconMode: 'circle',
      creatureType: creature?.type || 'player',
      icon: cat.icon,
    }];
  }
  return [];
}

export function getSpecialFacetBadge(creature, opts) {
  return getSpecialFacetBadges(creature, opts)[0] || null;
}

/**
 * Compact recognizable emblem/symbol for a character's faction, blessing, or special facet.
 */
export function SpecialEmblem({ badge, size = 'sm', className = '' }) {
  if (!badge) return null;

  if (badge.iconImage) {
    const avatarSize =
      size === 'xs' ? 'badge' :
      size === 'lg' ? 'crest' :
      size === 'md' ? 'sm' :
      'emblemSm';
    return (
      <TokenAvatar
        token={badge.iconImage}
        tokenFrame={badge.iconFrame || 'gold'}
        tokenMode={badge.iconMode || 'circle'}
        creatureType={badge.creatureType || 'player'}
        name={badge.title || badge.category.label}
        size={avatarSize}
        className={className}
      />
    );
  }

  const dims =
    size === 'xs' ? 'w-[22px] h-[22px] text-[11px]' :
    size === 'lg' ? 'w-[52px] h-[52px] text-xl' :
    size === 'md' ? 'w-8 h-8 text-sm' :
    'w-7 h-7 text-sm';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full flex-shrink-0 border shadow-sm ${dims} ${className}`}
      style={{
        color: '#ffffff',
        backgroundColor: badge.category.color,
        borderColor: 'rgba(255,255,255,0.28)',
      }}
    >
      <i className={`ph-bold ${badge.icon || badge.category.icon}`}></i>
    </span>
  );
}

const RECHARGE_LABELS = {
  none:  'Manual',
  short: 'Descanso Corto',
  long:  'Descanso Largo',
  dawn:  'Al amanecer',
};

const QUICK_STARTERS = [
  { category: 'bendicion', title: 'Don / Bendición',         hasCharges: true,  chargesMax: 1, recharge: 'long',  placeholder: 'Efecto especial otorgado por una deidad, patrón o evento de campaña...' },
  { category: 'maldicion', title: 'Maldición / Corrupción',  hasCharges: true,  chargesMax: 3, recharge: 'none',  placeholder: 'Condición, detonante y efecto progresivo...' },
  { category: 'pacto',     title: 'Pacto / Juramento',       hasCharges: false, chargesMax: 0, recharge: 'none',  placeholder: 'Términos del pacto, beneficios y consecuencias si se rompe...' },
  { category: 'lore',      title: 'Historia / Secreto DM',   hasCharges: false, chargesMax: 0, recharge: 'none',  placeholder: 'Vínculos, pistas personales o secretos que el jugador aún no descubre...' },
];

const EMPTY_DRAFT = {
  title: '',
  category: 'mecanica',
  description: '',
  hasCharges: false,
  chargesCurrent: 1,
  chargesMax: 1,
  recharge: 'long',
  rollFormula: '',
  active: true,
};

function rollMechanicFormula(formula, title) {
  const clean = String(formula || '').trim();
  if (!clean) return;
  const comps = parseDamageFormula(clean);
  if (comps.length > 0) {
    const parts = comps.map(c => {
      if (c.dice) return c.dice + (c.mod || '');
      if (c.flat) {
        const n = parseInt(c.flat, 10);
        return Number.isNaN(n) || n === 0 ? '' : n > 0 ? `+${n}` : `${n}`;
      }
      return '';
    }).filter(Boolean);
    const notation = parts.join('+').replace(/\+\+/g, '+').replace(/\+-/g, '-');
    if (/\d*d\d+/i.test(notation)) {
      rollDice(notation, title || 'Mecánica especial', null, comps);
      return;
    }
  }
  const direct = clean.match(/\d*d\d+(?:\s*[+-]\s*\d+)?/i)?.[0]?.replace(/\s+/g, '');
  if (direct) {
    rollDice(direct, title || 'Mecánica especial');
  }
}

export default function CustomMechanicsPanel({
  creature,
  onUpdate,
  onApplyRest = null,
  readOnly = false,
  isPlayerView = false,
}) {
  const dmLocked = readOnly || isPlayerView;
  const rawMechanics = Array.isArray(creature.customMechanics) ? creature.customMechanics : [];
  const mechanics = isPlayerView
    ? rawMechanics.filter(m => !m?.dmOnly && m?.category !== 'secreto')
    : rawMechanics;
  const facets = getCreatureSpecialFacets(creature);

  const [filterCat, setFilterCat] = useState('all');
  const [editingId, setEditingId] = useState(null); // null | 'new' | mechanic.id
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [confirmDelId, setConfirmDelId] = useState(null);
  const [iconPickerFacetId, setIconPickerFacetId] = useState(null);
  const [emblemEditorFacetId, setEmblemEditorFacetId] = useState(null);
  const [confirmDelFacetId, setConfirmDelFacetId] = useState(null);
  const [collapsedFacets, setCollapsedFacets] = useState({});
  const { factions, updateFaction, getFactionById } = useFactions();
  const activeFaction = getFactionById(creature.factionId);
  const [factionIconPickerOpen, setFactionIconPickerOpen] = useState(false);
  const [editingFactionEmblem, setEditingFactionEmblem] = useState(false);

  const commitFacets = (nextFacets) => {
    if (dmLocked) return;
    onUpdate(creature.id, { specialFacets: nextFacets, specialFacet: null });
  };

  const addFacet = (category = 'bendicion') => {
    if (dmLocked) return;
    const newFacet = {
      id: `facet_${generateId()}`,
      title: '',
      category,
      mechanicsNotes: '',
      icon: '',
      iconImage: '',
      iconFrame: 'gold',
      iconMode: 'circle',
    };
    commitFacets([...facets, newFacet]);
  };

  const updateFacetById = (facetId, fields) => {
    if (dmLocked) return;
    commitFacets(facets.map(f => (f.id === facetId ? { ...f, ...fields } : f)));
  };

  const moveFacet = (facetId, dir) => {
    const idx = facets.findIndex(f => f.id === facetId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= facets.length) return;
    const copy = [...facets];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    commitFacets(copy);
  };

  const removeFacet = (facetId) => {
    commitFacets(facets.filter(f => f.id !== facetId));
    setConfirmDelFacetId(null);
    if (iconPickerFacetId === facetId) setIconPickerFacetId(null);
    if (emblemEditorFacetId === facetId) setEmblemEditorFacetId(null);
  };

  const editingEmblemFacet = emblemEditorFacetId
    ? facets.find(f => f.id === emblemEditorFacetId) || null
    : null;

  const commitMechanics = (nextList) => {
    if (readOnly) return;
    onUpdate(creature.id, { customMechanics: nextList });
  };

  const openNew = (preset = null) => {
    setDraft({
      ...EMPTY_DRAFT,
      ...(preset ? {
        category: preset.category,
        title: '',
        hasCharges: preset.hasCharges,
        chargesMax: preset.chargesMax || 1,
        chargesCurrent: preset.chargesMax || 1,
        recharge: preset.recharge || 'long',
      } : {}),
    });
    setEditingId('new');
  };

  const openEdit = (m) => {
    setDraft({
      title: m.title || '',
      category: m.category || 'mecanica',
      description: m.description || '',
      hasCharges: Boolean(m.hasCharges),
      chargesCurrent: m.chargesCurrent ?? 0,
      chargesMax: Math.max(1, parseInt(m.chargesMax, 10) || 1),
      recharge: m.recharge || 'none',
      rollFormula: m.rollFormula || '',
      active: m.active !== false,
    });
    setEditingId(m.id);
  };

  const handleSaveDraft = (e) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const maxC = Math.max(1, parseInt(draft.chargesMax, 10) || 1);
    const curC = Math.max(0, Math.min(maxC, parseInt(draft.chargesCurrent, 10) || 0));

    const payload = {
      id: editingId === 'new' ? `mech_${generateId()}` : editingId,
      title,
      category: draft.category || 'mecanica',
      dmOnly: draft.category === 'secreto',
      description: draft.description.trim(),
      hasCharges: Boolean(draft.hasCharges),
      chargesCurrent: draft.hasCharges ? curC : 0,
      chargesMax: draft.hasCharges ? maxC : 0,
      recharge: draft.hasCharges ? (draft.recharge || 'none') : 'none',
      rollFormula: draft.rollFormula.trim(),
      active: draft.active !== false,
    };

    if (editingId === 'new') {
      commitMechanics([...rawMechanics, payload]);
    } else {
      commitMechanics(rawMechanics.map(m => (m.id === editingId ? payload : m)));
    }
    setEditingId(null);
  };

  const updateCharges = (id, delta) => {
    commitMechanics(rawMechanics.map(m => {
      if (m.id !== id) return m;
      const maxC = Math.max(1, parseInt(m.chargesMax, 10) || 1);
      const next = Math.max(0, Math.min(maxC, (m.chargesCurrent ?? 0) + delta));
      return { ...m, chargesCurrent: next };
    }));
  };

  const setChargesExact = (id, val) => {
    commitMechanics(rawMechanics.map(m => {
      if (m.id !== id) return m;
      const maxC = Math.max(1, parseInt(m.chargesMax, 10) || 1);
      return { ...m, chargesCurrent: Math.max(0, Math.min(maxC, val)) };
    }));
  };

  const toggleActive = (id) => {
    commitMechanics(rawMechanics.map(m => (m.id === id ? { ...m, active: m.active === false } : m)));
  };

  const moveMechanic = (id, dir) => {
    const idx = rawMechanics.findIndex(m => m.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= rawMechanics.length) return;
    const copy = [...rawMechanics];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    commitMechanics(copy);
  };

  const deleteMechanic = (id) => {
    commitMechanics(rawMechanics.filter(m => m.id !== id));
    setConfirmDelId(null);
    if (editingId === id) setEditingId(null);
  };

  const presentCategories = [...new Set(mechanics.map(m => m.category || 'mecanica'))];
  const filtered = filterCat === 'all'
    ? mechanics
    : mechanics.filter(m => (m.category || 'mecanica') === filterCat);

  const hasRechargeable = mechanics.some(m => m.hasCharges && m.recharge && m.recharge !== 'none');

  return (
    <div className="flex flex-col gap-3">
      {/* ── Shared Faction Emblem Card (reflected across ALL members of the faction) ── */}
      {(!dmLocked ? (factions.length > 0 || Boolean(activeFaction)) : Boolean(activeFaction)) && (
        <div
          className="rounded-xl bg-[#faf4e8]/95 border border-[#8b6914]/35 border-l-4 p-3 flex flex-col gap-2 shadow-sm"
          style={{ borderLeftColor: activeFaction?.color || MECHANIC_CATEGORIES.faccion.color }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              {activeFaction && (
                <SpecialEmblem
                  badge={{
                    title: activeFaction.name,
                    category: {
                      ...MECHANIC_CATEGORIES.faccion,
                      color: activeFaction.color || MECHANIC_CATEGORIES.faccion.color,
                      bg: `${activeFaction.color || MECHANIC_CATEGORIES.faccion.color}22`,
                      border: `${activeFaction.color || MECHANIC_CATEGORIES.faccion.color}88`,
                    },
                    iconImage: activeFaction.iconImage || '',
                    iconFrame: activeFaction.iconFrame || 'gold',
                    iconMode: activeFaction.iconMode || 'circle',
                    creatureType: creature.type || 'neutral',
                    icon: activeFaction.icon || 'ph-flag-banner',
                  }}
                  size="md"
                />
              )}
              <div className="min-w-0">
                <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#6b4c2a] block">
                  Facción Compartida
                </span>
                {!dmLocked ? (
                  <select
                    value={creature.factionId || ''}
                    onChange={e => onUpdate(creature.id, { factionId: e.target.value || null })}
                    className="mt-0.5 text-xs font-cinzel font-bold bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  >
                    <option value="">Sin facción</option>
                    {factions.map(f => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                ) : (
                  <h3 className="font-cinzel font-black text-sm text-[#2c1a0e] truncate">
                    {activeFaction?.name}
                  </h3>
                )}
              </div>
            </div>

            {!dmLocked && activeFaction && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setFactionIconPickerOpen(v => !v)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] transition-colors"
                  title="Elegir icono o subir imagen para toda la facción"
                >
                  <i className="ph-bold ph-image-square text-xs text-[#f2c96d]"></i>
                  <span>{factionIconPickerOpen ? 'Cerrar icono' : 'Cambiar icono / emblema'}</span>
                </button>
              </div>
            )}
          </div>

          {!dmLocked && activeFaction && (
            <div className="flex items-center justify-between gap-2 flex-wrap text-[10px] text-[#6b4c2a]">
              <span>El icono y color se reflejan automáticamente en todos los miembros de <strong>{activeFaction.name}</strong>.</span>
              <div className="flex items-center gap-1">
                {FACTION_COLORS.map(col => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => updateFaction(activeFaction.id, { color: col.hex })}
                    title={`Color de facción: ${col.label}`}
                    className={`w-3.5 h-3.5 rounded-full transition-transform ${
                      activeFaction.color === col.hex ? 'ring-2 ring-[#2c1a0e] scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: col.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          {!dmLocked && activeFaction && factionIconPickerOpen && (
            <div className="rounded-lg bg-white border border-[#8b6914]/40 p-2.5 flex flex-col gap-2 shadow-inner">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317]">
                  Emblema de {activeFaction.name}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setFactionIconPickerOpen(false); setEditingFactionEmblem(true); }}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors"
                  >
                    <i className="ph-bold ph-crop text-xs"></i>
                    {activeFaction.iconImage ? 'Editar / Recortar imagen' : 'Subir y recortar imagen'}
                  </button>
                  {activeFaction.iconImage && (
                    <button
                      type="button"
                      onClick={() => updateFaction(activeFaction.id, { iconImage: '', icon: 'ph-flag-banner' })}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/22 text-[#7a1c1c] border border-[#7a1c1c]/30 transition-colors"
                    >
                      Usar icono
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {FACET_ICON_PRESETS.map(p => {
                  const selected = !activeFaction.iconImage && (activeFaction.icon || 'ph-flag-banner') === p.icon;
                  const fCol = activeFaction.color || MECHANIC_CATEGORIES.faccion.color;
                  return (
                    <button
                      key={p.icon}
                      type="button"
                      onClick={() => {
                        updateFaction(activeFaction.id, { icon: p.icon, iconImage: '' });
                        setFactionIconPickerOpen(false);
                      }}
                      title={p.label}
                      className={`h-7 rounded border flex items-center justify-center transition-all ${
                        selected ? 'ring-2 ring-offset-1 scale-105' : 'hover:brightness-95'
                      }`}
                      style={selected
                        ? { backgroundColor: fCol, color: '#f2e0b6', borderColor: fCol }
                        : { backgroundColor: `${fCol}18`, color: fCol, borderColor: `${fCol}55` }
                      }
                    >
                      <i className={`ph-bold ${p.icon} text-sm`}></i>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Facetas Especiales de Campaña (múltiples: bendiciones, facciones, marcas, etc.) ── */}
      {(!dmLocked || facets.length > 0) && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <i className="ph-bold ph-sun text-[#8b6914] text-sm"></i>
              <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                Facetas Especiales y Facciones ({facets.length})
              </span>
            </div>
            {!dmLocked && (
              <button
                type="button"
                onClick={() => addFacet('bendicion')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8b6914] hover:bg-[#6e520e] text-[#f2e0b6] text-[11px] font-bold transition-colors"
              >
                <i className="ph-bold ph-plus text-[10px]"></i>
                Nueva faceta
              </button>
            )}
          </div>

          {facets.length === 0 && !dmLocked && (
            <div className="rounded-xl bg-[#faf4e8]/80 border border-dashed border-[#8b6914]/40 p-3 flex flex-col gap-2">
              <p className="text-[11px] text-[#6b4c2a] leading-snug">
                Añade una o varias facetas únicas de campaña (p. ej. una <strong>Bendición</strong> como <em>Macuil</em>, un símbolo de <strong>Facción</strong> o una <strong>Maldición</strong>). Sus emblemas aparecerán junto a la peana del personaje.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { cat: 'bendicion', label: '+ Bendición' },
                  { cat: 'faccion',   label: '+ Facción'   },
                  { cat: 'maldicion', label: '+ Maldición' },
                  { cat: 'pacto',     label: '+ Pacto'     },
                ].map(item => {
                  const c = MECHANIC_CATEGORIES[item.cat];
                  return (
                    <button
                      key={item.cat}
                      type="button"
                      onClick={() => addFacet(item.cat)}
                      className="facet-quick-btn inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg border hover:brightness-95 transition-all"
                      style={{ color: c.color, backgroundColor: c.bg, borderColor: c.border }}
                    >
                      <i className={`ph-bold ${c.icon} text-xs`}></i>
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {facets.map((facet, fIdx) => {
            const facetCat = MECHANIC_CATEGORIES[facet.category] || MECHANIC_CATEGORIES.bendicion;
            const isPickerOpen = iconPickerFacetId === facet.id;
            const isCollapsed = Boolean(collapsedFacets[facet.id]);
            const isConfirmDel = confirmDelFacetId === facet.id;

            return (
              <div
                key={facet.id}
                className="rounded-xl bg-[#faf4e8]/95 border border-[#8b6914]/35 border-l-4 p-3 flex flex-col gap-2 shadow-sm"
                style={{ borderLeftColor: facetCat.color }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {!dmLocked ? (
                      <select
                        value={facet.category || 'bendicion'}
                        onChange={e => updateFacetById(facet.id, { category: e.target.value })}
                        title="Tipo de faceta especial"
                        className="text-[10px] font-bold rounded-full px-2 py-0.5 border cursor-pointer focus:outline-none"
                        style={{ color: facetCat.color, backgroundColor: facetCat.bg, borderColor: facetCat.border }}
                      >
                        {FACET_CATEGORY_IDS.map(id => {
                          const c = MECHANIC_CATEGORIES[id];
                          return <option key={id} value={id}>{c.label}</option>;
                        })}
                      </select>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                        style={{ color: facetCat.color, backgroundColor: facetCat.bg, borderColor: facetCat.border }}
                      >
                        <i className={`ph-bold ${facetCat.icon} text-[10px]`}></i>
                        {facetCat.label}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-0.5">
                    {!dmLocked && facets.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={fIdx === 0}
                          onClick={() => moveFacet(facet.id, -1)}
                          title="Subir faceta"
                          className="p-0.5 text-[#8a6d50] hover:text-[#2c1a0e] disabled:opacity-25"
                        >
                          <i className="ph-bold ph-caret-up text-[11px]"></i>
                        </button>
                        <button
                          type="button"
                          disabled={fIdx === facets.length - 1}
                          onClick={() => moveFacet(facet.id, 1)}
                          title="Bajar faceta"
                          className="p-0.5 text-[#8a6d50] hover:text-[#2c1a0e] disabled:opacity-25"
                        >
                          <i className="ph-bold ph-caret-down text-[11px]"></i>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setCollapsedFacets(prev => ({ ...prev, [facet.id]: !prev[facet.id] }))}
                      title={isCollapsed ? 'Mostrar mecánicas' : 'Plegar mecánicas'}
                      className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] rounded transition-colors"
                    >
                      <i className={`ph-bold ${isCollapsed ? 'ph-caret-right' : 'ph-caret-down'} text-xs`}></i>
                    </button>
                    {!dmLocked && (
                      isConfirmDel ? (
                        <div className="inline-flex items-center gap-1 pl-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDelFacetId(null)}
                            className="text-[10px] font-bold text-[#6b4c2a]"
                          >
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFacet(facet.id)}
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] text-[#f2e0b6]"
                          >
                            Sí
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelFacetId(facet.id)}
                          title="Eliminar faceta"
                          className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c] rounded transition-colors"
                        >
                          <i className="ph-bold ph-trash text-xs"></i>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {!dmLocked ? (
                  <>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIconPickerFacetId(prev => prev === facet.id ? null : facet.id)}
                        title="Elegir icono RPG o subir y recortar imagen de símbolo/facción"
                        className="w-10 h-10 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all hover:scale-105 relative bg-white shadow-sm"
                        style={{
                          borderColor: isPickerOpen ? facetCat.color : facetCat.border,
                          color: facetCat.color,
                        }}
                      >
                        {facet.iconImage ? (
                          <TokenAvatar
                            token={facet.iconImage}
                            tokenFrame={facet.iconFrame || 'gold'}
                            tokenMode={facet.iconMode || 'circle'}
                            creatureType={creature.type || 'player'}
                            name={facet.title || 'Símbolo'}
                            size="md"
                          />
                        ) : (
                          <i className={`ph-bold ${facet.icon || facetCat.icon} text-lg`}></i>
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[#3d2512] text-[#f2e0b6] flex items-center justify-center rounded-full border border-[#f0e6cc] text-[8px] z-[3]">
                          <i className="ph-bold ph-pencil-simple"></i>
                        </span>
                      </button>

                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={facet.title || ''}
                          onChange={e => updateFacetById(facet.id, { title: e.target.value })}
                          placeholder="Título único (ej. Macuil, Orden del Sol, Marca del Vacío…)"
                          className="w-full font-cinzel font-black text-sm bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none placeholder:font-sans placeholder:font-normal placeholder:text-xs placeholder-[#a08060]"
                        />
                      </div>
                    </div>

                    {isPickerOpen && (
                      <div className="rounded-lg bg-white border border-[#8b6914]/40 p-2.5 flex flex-col gap-2 shadow-inner">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317]">
                            Símbolo / Emblema
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => { setIconPickerFacetId(null); setEmblemEditorFacetId(facet.id); }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors"
                            >
                              <i className="ph-bold ph-crop text-xs"></i>
                              {facet.iconImage ? 'Editar / Recortar imagen' : 'Subir y recortar imagen'}
                            </button>
                            {(facet.iconImage || facet.icon) && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateFacetById(facet.id, { iconImage: '', icon: '', iconFrame: 'gold', iconMode: 'circle' });
                                  setIconPickerFacetId(null);
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/22 text-[#7a1c1c] border border-[#7a1c1c]/30 transition-colors"
                              >
                                Quitar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setIconPickerFacetId(null)}
                              className="p-0.5 text-[#6b4c2a] hover:text-[#2c1a0e]"
                              aria-label="Cerrar selector de símbolo"
                            >
                              <i className="ph-bold ph-x text-xs"></i>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-10 gap-1">
                          {FACET_ICON_PRESETS.map(p => {
                            const selected = !facet.iconImage && facet.icon === p.icon;
                            return (
                              <button
                                key={p.icon}
                                type="button"
                                onClick={() => { updateFacetById(facet.id, { icon: p.icon, iconImage: '' }); setIconPickerFacetId(null); }}
                                title={p.label}
                                className={`h-7 rounded border flex items-center justify-center transition-all ${
                                  selected ? 'ring-2 ring-offset-1 scale-105' : 'hover:brightness-95'
                                }`}
                                style={selected
                                  ? { backgroundColor: facetCat.color, color: '#f2e0b6', borderColor: facetCat.color }
                                  : { backgroundColor: facetCat.bg, color: facetCat.color, borderColor: facetCat.border }
                                }
                              >
                                <i className={`ph-bold ${p.icon} text-sm`}></i>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!isCollapsed && (
                      <div>
                        <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1">
                          Mecánicas y reglas a mano
                        </label>
                        <textarea
                          rows={3}
                          value={facet.mechanicsNotes || ''}
                          onChange={e => updateFacetById(facet.id, { mechanicsNotes: e.target.value })}
                          placeholder="Anota aquí las mecánicas, efectos, triggers, beneficios de facción o lore..."
                          className="w-full bg-white border border-[#8b6914]/35 rounded-lg p-2 text-xs text-[#2c1a0e] leading-relaxed focus:border-[#8b6914] focus:outline-none resize-y custom-scrollbar placeholder-[#a08060]"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      {(facet.iconImage || facet.icon) && (
                        <SpecialEmblem
                          badge={{
                            title: facet.title || '',
                            category: facetCat,
                            iconImage: facet.iconImage || '',
                            iconFrame: facet.iconFrame || 'gold',
                            iconMode: facet.iconMode || 'circle',
                            creatureType: creature.type || 'player',
                            icon: facet.icon || facetCat.icon,
                          }}
                          size="md"
                        />
                      )}
                      {facet.title?.trim() && (
                        <h3 className="font-cinzel font-black text-base text-[#2c1a0e] leading-tight">
                          {facet.title.trim()}
                        </h3>
                      )}
                    </div>
                    {!isCollapsed && facet.mechanicsNotes?.trim() && (
                      <div className="bg-white/75 border border-[#8b6914]/25 rounded-lg p-2.5 text-xs text-[#2c1a0e] leading-relaxed whitespace-pre-line">
                        {facet.mechanicsNotes.trim()}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Header + Rest recharge + Add button */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-sparkle text-[#8b6914] text-sm"></i>
          <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
            Cargas, Poderes y Detalles ({mechanics.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {!dmLocked && hasRechargeable && onApplyRest && (
            <>
              <button
                type="button"
                onClick={() => onApplyRest(creature.id, 'short')}
                title="Aplicar Descanso Corto (recarga cargas de descanso corto)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 text-[#1a3a6b] border border-[#1a3a6b]/30 text-[10px] font-bold transition-colors"
              >
                <i className="ph-bold ph-moon text-[10px]"></i>
                D. Corto
              </button>
              <button
                type="button"
                onClick={() => onApplyRest(creature.id, 'long')}
                title="Aplicar Descanso Largo (recarga todas las cargas de descanso/amanecer y PV)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/22 text-[#4a1c6b] border border-[#4a1c6b]/30 text-[10px] font-bold transition-colors"
              >
                <i className="ph-bold ph-moon-stars text-[10px]"></i>
                D. Largo
              </button>
            </>
          )}
          {!dmLocked && editingId !== 'new' && (
            <button
              type="button"
              onClick={() => openNew()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3d2512] hover:bg-[#2c1a0e] text-[#f2e0b6] text-[11px] font-bold transition-colors"
            >
              <i className="ph-bold ph-plus text-[10px]"></i>
              Añadir poder / carga
            </button>
          )}
        </div>
      </div>

      {/* Category filter strip (only when multiple categories exist) */}
      {presentCategories.length > 1 && (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
              filterCat === 'all'
                ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                : 'bg-[#e8d4a8]/70 text-[#6b4c2a] border-[#8b6914]/30 hover:text-[#2c1a0e]'
            }`}
          >
            Todas ({mechanics.length})
          </button>
          {presentCategories.map(catId => {
            const cat = MECHANIC_CATEGORIES[catId] || MECHANIC_CATEGORIES.mecanica;
            const active = filterCat === catId;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => setFilterCat(catId)}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors"
                style={active
                  ? { backgroundColor: cat.color, color: '#f2e0b6', borderColor: cat.color }
                  : { backgroundColor: cat.bg, color: cat.color, borderColor: cat.border }
                }
              >
                <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
                {cat.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Create / Edit Form ── */}
      {editingId !== null && (
        <form
          onSubmit={handleSaveDraft}
          className="rounded-xl bg-[#faf4e8] border-2 border-[#8b6914]/55 p-3 flex flex-col gap-2.5 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="font-cinzel text-xs font-black text-[#2c1a0e]">
              {editingId === 'new' ? 'Nueva mecánica / bloque de lore' : 'Editar mecánica'}
            </span>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-[#6b4c2a] hover:text-[#2c1a0e] p-0.5"
              aria-label="Cancelar"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>

          {/* Category chips */}
          <div className="flex flex-wrap gap-1">
            {Object.values(MECHANIC_CATEGORIES)
              .filter(cat => !isPlayerView || cat.id !== 'secreto')
              .map(cat => {
              const active = draft.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setDraft(d => ({ ...d, category: cat.id }))}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg border transition-all"
                  style={active
                    ? { backgroundColor: cat.color, color: '#f2e0b6', borderColor: cat.color }
                    : { backgroundColor: cat.bg, color: cat.color, borderColor: cat.border }
                  }
                >
                  <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Title */}
          <input
            type="text"
            required
            autoFocus
            placeholder="Título (ej. Marca del Abismo, Bendición de la Luna, Pacto de Sangre...)"
            value={draft.title}
            onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
            className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none"
          />

          {/* Description */}
          <textarea
            rows={3}
            placeholder="Reglas, condiciones, efecto narrativo o secreto de campaña..."
            value={draft.description}
            onChange={e => setDraft(d => ({ ...d, description: e.target.value }))}
            className="w-full bg-white border border-[#8b6914]/35 rounded-lg p-2 text-xs text-[#2c1a0e] leading-snug focus:border-[#8b6914] focus:outline-none resize-y custom-scrollbar"
          />

          {/* Optional Charges + Recharge + Roll formula */}
          <div className="flex flex-col gap-2 rounded-lg bg-[#e8d4a8]/45 border border-[#8b6914]/25 p-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2c1a0e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.hasCharges}
                  onChange={e => setDraft(d => ({
                    ...d,
                    hasCharges: e.target.checked,
                    chargesMax: d.chargesMax || 3,
                    chargesCurrent: d.chargesMax || 3,
                  }))}
                  className="accent-[#8b6914]"
                />
                Usar contador / cargas
              </label>

              {draft.hasCharges && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-[#6b4c2a]">Actual</span>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    value={draft.chargesCurrent}
                    onChange={e => setDraft(d => ({ ...d, chargesCurrent: e.target.value }))}
                    className="w-11 text-center bg-white border border-[#8b6914]/40 rounded py-0.5 text-xs font-mono font-bold text-[#2c1a0e]"
                  />
                  <span className="text-[10px] text-[#6b4c2a]">/</span>
                  <span className="text-[10px] font-bold text-[#6b4c2a]">Máx</span>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    value={draft.chargesMax}
                    onChange={e => setDraft(d => ({ ...d, chargesMax: e.target.value }))}
                    className="w-11 text-center bg-white border border-[#8b6914]/40 rounded py-0.5 text-xs font-mono font-bold text-[#2c1a0e]"
                  />
                  <select
                    value={draft.recharge}
                    onChange={e => setDraft(d => ({ ...d, recharge: e.target.value }))}
                    title="Cuándo se recuperan las cargas"
                    className="bg-white border border-[#8b6914]/40 rounded px-1.5 py-0.5 text-[11px] font-bold text-[#2c1a0e] focus:outline-none"
                  >
                    <option value="none">Recarga: Manual</option>
                    <option value="short">Recarga: D. Corto</option>
                    <option value="long">Recarga: D. Largo</option>
                    <option value="dawn">Recarga: Al amanecer</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <i className="ph-bold ph-dice-five text-[#8b6914] text-sm flex-shrink-0"></i>
              <input
                type="text"
                placeholder="Tirada rápida opcional (ej. 2d6 Necrótico, 1d20+5, 1d4)"
                value={draft.rollFormula}
                onChange={e => setDraft(d => ({ ...d, rollFormula: e.target.value }))}
                className="flex-1 bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] font-mono text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none placeholder-[#a08060]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="px-3 py-1 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e8d4a8] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6] text-xs font-bold transition-colors"
            >
              <i className="ph-bold ph-check text-xs"></i>
              {editingId === 'new' ? 'Añadir' : 'Guardar'}
            </button>
          </div>
        </form>
      )}

      {/* ── Empty state with quick starter templates ── */}
      {!dmLocked && mechanics.length === 0 && editingId === null && (
        <div className="rounded-xl bg-[#faf4e8]/75 border border-dashed border-[#8b6914]/40 p-4 flex flex-col gap-3">
          <p className="text-xs text-[#6b4c2a] leading-snug">
            Registra aquí <strong>bendiciones, maldiciones, pactos, reliquias, mecánicas homebrew o secretos</strong> propios de <span className="font-bold text-[#2c1a0e]">{creature.name}</span>. Si añades cargas con descanso corto o largo, se recuperan automáticamente al descansar.
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_STARTERS.map(st => {
              const cat = MECHANIC_CATEGORIES[st.category];
              return (
                <button
                  key={st.title}
                  type="button"
                  onClick={() => openNew(st)}
                  className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-left text-[11px] font-bold hover:brightness-95 transition-all"
                  style={{ backgroundColor: cat.bg, borderColor: cat.border, color: cat.color }}
                >
                  <i className={`ph-bold ${cat.icon} text-sm flex-shrink-0`}></i>
                  <span className="truncate">+ {st.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Mechanics Cards List ── */}
      {filtered.length > 0 && (
        <div className="flex flex-col gap-2">
          {filtered.map((m, i) => {
            const cat = MECHANIC_CATEGORIES[m.category] || MECHANIC_CATEGORIES.mecanica;
            const isInactive = m.active === false;
            const hasRoll = Boolean(m.rollFormula && /\d*d\d+/i.test(m.rollFormula));
            const maxC = Math.max(1, parseInt(m.chargesMax, 10) || 1);
            const curC = Math.max(0, Math.min(maxC, m.chargesCurrent ?? 0));

            return (
              <div
                key={m.id}
                className={`rounded-xl bg-[#faf4e8]/90 border border-[#8b6914]/30 border-l-4 p-2.5 flex flex-col gap-1.5 transition-opacity ${
                  isInactive ? 'opacity-55' : ''
                }`}
                style={{ borderLeftColor: cat.color }}
              >
                {/* Row 1: Category badge + Title + Actions */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                    <span
                      className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border flex-shrink-0"
                      style={{ color: cat.color, backgroundColor: cat.bg, borderColor: cat.border }}
                    >
                      <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
                      {cat.label}
                    </span>
                    <h4 className={`font-cinzel font-bold text-xs text-[#2c1a0e] ${isInactive ? 'line-through' : ''}`}>
                      {m.title}
                    </h4>
                    {m.hasCharges && m.recharge && m.recharge !== 'none' && (
                      <span className="text-[9px] font-semibold text-[#6b4c2a] bg-[#e8d4a8]/70 px-1.5 py-0.5 rounded-full">
                        {RECHARGE_LABELS[m.recharge]}
                      </span>
                    )}
                  </div>

                  {/* Card actions */}
                  {!dmLocked && (
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleActive(m.id)}
                        title={isInactive ? 'Marcar como activa' : 'Marcar como inactiva / suspendida'}
                        className={`p-1 rounded text-xs transition-colors ${
                          isInactive ? 'text-[#8a6d50] hover:text-[#1a5c2a]' : 'text-[#1a5c2a] hover:text-[#6b4c2a]'
                        }`}
                      >
                        <i className={`ph-bold ${isInactive ? 'ph-toggle-left' : 'ph-toggle-right'}`}></i>
                      </button>
                      {mechanics.length > 1 && filterCat === 'all' && (
                        <>
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => moveMechanic(m.id, -1)}
                            title="Subir"
                            className="p-0.5 text-[#8a6d50] hover:text-[#2c1a0e] disabled:opacity-25"
                          >
                            <i className="ph-bold ph-caret-up text-[11px]"></i>
                          </button>
                          <button
                            type="button"
                            disabled={i === mechanics.length - 1}
                            onClick={() => moveMechanic(m.id, 1)}
                            title="Bajar"
                            className="p-0.5 text-[#8a6d50] hover:text-[#2c1a0e] disabled:opacity-25"
                          >
                            <i className="ph-bold ph-caret-down text-[11px]"></i>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(m)}
                        title="Editar"
                        className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] rounded transition-colors"
                      >
                        <i className="ph-bold ph-pencil-simple text-xs"></i>
                      </button>
                      {confirmDelId === m.id ? (
                        <div className="inline-flex items-center gap-1 pl-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDelId(null)}
                            className="text-[10px] font-bold text-[#6b4c2a]"
                          >
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMechanic(m.id)}
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] text-[#f2e0b6]"
                          >
                            Sí
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelId(m.id)}
                          title="Eliminar"
                          className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c] rounded transition-colors"
                        >
                          <i className="ph-bold ph-x text-xs"></i>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Row 2: Description */}
                {m.description && (
                  <p className="text-[11px] text-[#3d2512] leading-relaxed whitespace-pre-line">
                    {m.description}
                  </p>
                )}

                {/* Row 3: Charges tracker + Quick roll button */}
                {(m.hasCharges || hasRoll) && (
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1.5 mt-0.5 border-t border-[#8b6914]/20">
                    {m.hasCharges ? (
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="inline-flex items-center gap-1 bg-[#e8d4a8]/60 border border-[#8b6914]/30 rounded-lg px-1.5 py-0.5">
                          <button
                            type="button"
                            disabled={readOnly || curC <= 0}
                            onClick={() => updateCharges(m.id, -1)}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] font-bold text-xs disabled:opacity-30"
                            title="Gastar 1 carga"
                          >
                            −
                          </button>
                          <span className="font-mono font-black text-xs text-[#2c1a0e] px-1">
                            {curC} / {maxC}
                          </span>
                          <button
                            type="button"
                            disabled={readOnly || curC >= maxC}
                            onClick={() => updateCharges(m.id, 1)}
                            className="w-5 h-5 flex items-center justify-center rounded bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] font-bold text-xs disabled:opacity-30"
                            title="Añadir 1 carga"
                          >
                            +
                          </button>
                        </div>

                        {/* Interactive charge pips when max <= 10 */}
                        {maxC <= 10 && (
                          <div className="flex items-center gap-1">
                            {Array.from({ length: maxC }, (_, idx) => {
                              const filled = idx < curC;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setChargesExact(m.id, filled ? idx : idx + 1)}
                                  title={filled ? 'Marcar como gastada' : 'Marcar como disponible'}
                                  className="w-3.5 h-3.5 rounded-full border-2 transition-transform hover:scale-110"
                                  style={filled
                                    ? { backgroundColor: cat.color, borderColor: cat.color }
                                    : { backgroundColor: '#faf4e8', borderColor: cat.border }
                                  }
                                />
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : <span />}

                    {hasRoll && (
                      <button
                        type="button"
                        onClick={() => rollMechanicFormula(m.rollFormula, `${creature.name} — ${m.title}`)}
                        title={`Tirar ${m.rollFormula}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#8b6914]/15 hover:bg-[#8b6914]/30 text-[#5c3317] border border-[#8b6914]/40 text-[10px] font-mono font-bold transition-colors"
                      >
                        <i className="ph-bold ph-dice-five text-xs text-[#8b6914]"></i>
                        Tirar {m.rollFormula}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Crop / Cutout / Frame Editor for Shared Faction Emblem */}
      {editingFactionEmblem && activeFaction && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={activeFaction.name}
            creatureType={creature.type || 'neutral'}
            initialToken={activeFaction.iconImage || ''}
            initialFrame={activeFaction.iconFrame || 'gold'}
            initialMode={activeFaction.iconMode || 'circle'}
            titleLabel={`Emblema de Facción: ${activeFaction.name}`}
            saveLabel="Guardar emblema para toda la facción"
            removeLabel="Quitar imagen"
            outputSize={128}
            onSave={({ token, tokenFrame, tokenMode }) => {
              updateFaction(activeFaction.id, {
                iconImage: token,
                iconFrame: tokenFrame,
                iconMode: tokenMode,
              });
              setEditingFactionEmblem(false);
            }}
            onRemove={() => {
              updateFaction(activeFaction.id, { iconImage: '', icon: 'ph-flag-banner' });
              setEditingFactionEmblem(false);
            }}
            onClose={() => setEditingFactionEmblem(false)}
          />
        </Suspense>
      )}

      {/* Interactive Crop / Cutout / Frame Editor for the selected Special Facet Emblem */}
      {editingEmblemFacet && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={editingEmblemFacet.title?.trim() || creature.name}
            creatureType={creature.type || 'player'}
            initialToken={editingEmblemFacet.iconImage || ''}
            initialFrame={editingEmblemFacet.iconFrame || 'gold'}
            initialMode={editingEmblemFacet.iconMode || 'circle'}
            titleLabel="Símbolo / Emblema"
            saveLabel="Guardar símbolo"
            removeLabel="Quitar símbolo"
            outputSize={128}
            onSave={({ token, tokenFrame, tokenMode }) => {
              updateFacetById(editingEmblemFacet.id, {
                iconImage: token,
                iconFrame: tokenFrame,
                iconMode: tokenMode,
                icon: '',
              });
              setEmblemEditorFacetId(null);
            }}
            onRemove={() => {
              updateFacetById(editingEmblemFacet.id, { iconImage: '', iconFrame: 'gold', iconMode: 'circle' });
              setEmblemEditorFacetId(null);
            }}
            onClose={() => setEmblemEditorFacetId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

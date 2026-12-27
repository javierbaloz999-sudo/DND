import { useRef, useEffect, useState, lazy, Suspense } from 'react';
import CreatureCard from './CreatureCard.jsx';
import CreatureGroupCard from './CreatureGroupCard.jsx';
import { useFactions, FACTION_COLORS } from '../utils/factions.js';
import { FACET_ICON_PRESETS } from './CustomMechanicsPanel.jsx';

const TokenEditorModal = lazy(() => import('./TokenEditorModal.jsx'));

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-[#6b4c2a] space-y-6 py-16 px-8">
      <i className="ph-bold ph-swords text-6xl empty-sword-icon"></i>
      <p className="font-cinzel font-bold text-base tracking-wide text-[#8b6914]">La arena está vacía</p>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        {[
          { n: '1', icon: 'ph-user-plus',   text: 'Pulsa "Nueva Entidad" en el panel lateral' },
          { n: '2', icon: 'ph-users-three', text: 'Puedes añadir grupos (ej. 4 Goblins) con iniciativa compartida' },
          { n: '3', icon: 'ph-sword',       text: 'Haz clic en cualquier ficha para ver sus detalles a la derecha' },
        ].map(s => (
          <div key={s.n} className="flex items-center gap-3 text-sm">
            <span className="w-6 h-6 rounded-full empty-step-number text-xs font-bold flex items-center justify-center flex-shrink-0">{s.n}</span>
            <i className={`ph-bold ${s.icon} text-base text-[#6b4c2a] flex-shrink-0`}></i>
            <span className="text-[#6b4c2a]">{s.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CombatList({
  creatures,
  turnIndex,
  nextCreatureIndex,
  hpFlash,
  viewMode,
  selectedCreatureId,
  selectedTab,
  onSelectCreature,
  onExitCombat,
  onToggleInCombat,
  onUpdate,
  onRemove,
  onDuplicate,
  onAddMemberToGroup,
  onRemoveGroup,
  onUpdateGroupInitiative,
  onUpdateGroupName,
  onToggleGroupInCombat,
  onReorderPrepItems,
  onLinkCreatures,
  onUnlinkGroup,
  onUnlinkCreatureFromGroup,
  onRestoreAllHp,
  onPartyRest,
  skipDefeated,
  onToggleSkipDefeated,
  followTurn,
  onToggleFollowTurn,
  onApplyHpChange,
  onToggleCondition,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleDeathSave,
  onToggleBossStat,
  onOpenAoeModal = null,
  partyTreasury,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const activeCreatureRef = useRef(null);
  const [dragKeys, setDragKeys] = useState([]);
  const [dropTarget, setDropTarget] = useState(null); // { key, position: 'before' | 'after' }
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [anchorKey, setAnchorKey] = useState(null);
  const [linkNameDraft, setLinkNameDraft] = useState('');
  const { factions, addFaction, updateFaction, removeFaction } = useFactions();
  const [groupByFaction, setGroupByFaction] = useState(() => {
    try {
      const saved = localStorage.getItem('dndTracker_FactionsPaneOpen');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    } catch { /* ignore */ }
    return factions.length > 0;
  });
  const toggleFactionsPane = (nextVal) => {
    setGroupByFaction(prev => {
      const resolved = typeof nextVal === 'boolean' ? nextVal : !prev;
      try { localStorage.setItem('dndTracker_FactionsPaneOpen', String(resolved)); } catch { /* ignore */ }
      return resolved;
    });
  };
  const [filterFactionId, setFilterFactionId] = useState(null); // null | 'unassigned' | factionId
  const [dropFactionId, setDropFactionId] = useState(null);
  const [facFormMode, setFacFormMode] = useState(null); // null | 'new' | factionId
  const [facDraftName, setFacDraftName] = useState('');
  const [facDraftColor, setFacDraftColor] = useState(FACTION_COLORS[0].hex);
  const [facDraftIcon, setFacDraftIcon] = useState('ph-flag-banner');
  const [facDraftImage, setFacDraftImage] = useState('');
  const [facDraftFrame, setFacDraftFrame] = useState('gold');
  const [facDraftMode, setFacDraftMode] = useState('circle');
  const [facImgModalOpen, setFacImgModalOpen] = useState(false);

  const openNewFacForm = () => {
    setFacFormMode('new');
    setFacDraftName('');
    setFacDraftColor(FACTION_COLORS[factions.length % FACTION_COLORS.length]?.hex || FACTION_COLORS[0].hex);
    setFacDraftIcon('ph-flag-banner');
    setFacDraftImage('');
    setFacDraftFrame('gold');
    setFacDraftMode('circle');
    toggleFactionsPane(true);
  };

  const openEditFacForm = (fac) => {
    if (!fac) return;
    setFacFormMode(fac.id);
    setFacDraftName(fac.name || '');
    setFacDraftColor(fac.color || FACTION_COLORS[0].hex);
    setFacDraftIcon(fac.icon || 'ph-flag-banner');
    setFacDraftImage(fac.iconImage || '');
    setFacDraftFrame(fac.iconFrame || 'gold');
    setFacDraftMode(fac.iconMode || 'circle');
  };

  const handleSaveFacForm = (e) => {
    e.preventDefault();
    const clean = facDraftName.trim();
    if (!clean) return;
    if (facFormMode === 'new') {
      const created = addFaction({
        name: clean,
        color: facDraftColor,
        icon: facDraftIcon,
        iconImage: facDraftImage,
        iconFrame: facDraftFrame,
        iconMode: facDraftMode,
      });
      if (created) {
        setFilterFactionId(null);
      }
    } else if (facFormMode) {
      updateFaction(facFormMode, {
        name: clean,
        color: facDraftColor,
        icon: facDraftIcon,
        iconImage: facDraftImage,
        iconFrame: facDraftFrame,
        iconMode: facDraftMode,
      });
    }
    setFacFormMode(null);
  };

  const assignKeysToFaction = (keys, targetFacId) => {
    if (!onUpdate || !keys?.length) return;
    const nextFac = targetFacId === 'unassigned' ? null : targetFacId;
    keys.forEach(k => {
      if (k.startsWith('single:')) {
        const cid = k.slice(7);
        const c = creatures.find(x => x.id === cid);
        if (c) onUpdate(cid, { factionId: nextFac });
      } else if (k.startsWith('group:')) {
        const gid = k.slice(6);
        creatures
          .filter(x => x.groupId === gid)
          .forEach(x => onUpdate(x.id, { factionId: nextFac }));
      }
    });
  };

  useEffect(() => {
    activeCreatureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turnIndex]);

  useEffect(() => {
    if (viewMode !== 'module') {
      setDragKeys([]);
      setDropTarget(null);
      setSelectedKeys(new Set());
      setAnchorKey(null);
      setLinkNameDraft('');
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'module' || selectedKeys.size === 0) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setSelectedKeys(new Set());
        setLinkNameDraft('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, selectedKeys.size]);

  const visibleEntries = creatures
    .map((creature, index) => ({ creature, index }))
    .filter(({ creature }) => viewMode !== 'combat' || creature.inCombat);

  // Build renderable items: single creatures and grouped clusters
  const renderItems = [];
  const groupBuckets = new Map();
  for (const entry of visibleEntries) {
    const { creature, index } = entry;
    if (creature.groupId) {
      if (!groupBuckets.has(creature.groupId)) {
        const bucket = {
          kind: 'group',
          groupId: creature.groupId,
          groupName: creature.groupName || creature.name.replace(/\s+\d+$/, ''),
          entries: [entry],
        };
        groupBuckets.set(creature.groupId, bucket);
        renderItems.push(bucket);
      } else {
        groupBuckets.get(creature.groupId).entries.push(entry);
      }
    } else {
      renderItems.push({ kind: 'single', creature, index });
    }
  }

  const inCombatCount = creatures.filter(c => c.inCombat).length;
  const anyHurt = creatures.some(c => c.maxHp > 0 && c.currentHp < c.maxHp);
  const isPrepMode = viewMode === 'module';

  // Compute valid multi-selected items in Prep mode
  const renderKeys = renderItems.map(it => (it.kind === 'group' ? `group:${it.groupId}` : `single:${it.creature.id}`));
  const activeSelectedKeys = isPrepMode ? renderKeys.filter(k => selectedKeys.has(k)) : [];
  const selectedCreatureTotal = activeSelectedKeys.reduce((acc, key) => {
    const it = renderItems.find(r => (r.kind === 'group' ? `group:${r.groupId}` : `single:${r.creature.id}`) === key);
    if (!it) return acc;
    return acc + (it.kind === 'group' ? it.entries.length : 1);
  }, 0);
  const selectedGroupIds = activeSelectedKeys
    .filter(k => k.startsWith('group:'))
    .map(k => k.slice('group:'.length));
  const canLinkSelected = activeSelectedKeys.length >= 2 && selectedCreatureTotal >= 2;

  // Key of the currently open creature/group in the Inspector (for natural Ctrl+click seeding)
  const inspectedKey = (() => {
    if (!selectedCreatureId) return null;
    const found = creatures.find(c => c.id === selectedCreatureId);
    if (!found) return null;
    return found.groupId ? `group:${found.groupId}` : `single:${found.id}`;
  })();

  const handleMultiClick = (e, itemKey) => {
    if (!isPrepMode) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setSelectedKeys(prev => {
        const next = new Set(prev);
        // If starting a Ctrl+click multi-selection while a creature is already focused
        // in the Inspector, include that first creature automatically (standard OS behavior)
        if (next.size === 0 && inspectedKey && inspectedKey !== itemKey && renderKeys.includes(inspectedKey)) {
          next.add(inspectedKey);
          next.add(itemKey);
          return next;
        }
        if (next.has(itemKey)) next.delete(itemKey);
        else next.add(itemKey);
        return next;
      });
      setAnchorKey(itemKey);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const baseAnchor = anchorKey || inspectedKey || itemKey;
      const startIdx = renderKeys.indexOf(baseAnchor);
      const endIdx = renderKeys.indexOf(itemKey);
      if (startIdx >= 0 && endIdx >= 0) {
        const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setSelectedKeys(new Set(renderKeys.slice(lo, hi + 1)));
      }
      return;
    }
    if (selectedKeys.size > 0) {
      setSelectedKeys(new Set());
      setLinkNameDraft('');
    }
    setAnchorKey(itemKey);
  };

  const handleConfirmLink = (e) => {
    e?.preventDefault?.();
    if (!canLinkSelected || !onLinkCreatures) return;
    onLinkCreatures(activeSelectedKeys, linkNameDraft);
    setSelectedKeys(new Set());
    setLinkNameDraft('');
  };

  const handleUnlinkSelectedGroups = () => {
    if (!onUnlinkGroup || selectedGroupIds.length === 0) return;
    selectedGroupIds.forEach(gid => onUnlinkGroup(gid));
    setSelectedKeys(new Set());
    setLinkNameDraft('');
  };

  return (
    <section className="flex-1 min-w-0 min-h-0 lg:h-full flex flex-col overflow-x-clip combat-list-section rounded-xl shadow-2xl relative">
      {/* Mode-aware Combat / Preparation List Header */}
      <div
        className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 flex-shrink-0 ${
          isPrepMode
            ? 'bg-[#e8d4a8]/65 border-[#8b6914]/35'
            : 'bg-[#7a1c1c]/12 border-[#7a1c1c]/30'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-cinzel font-black uppercase tracking-wider px-2 py-0.5 rounded-full border flex-shrink-0 ${
              isPrepMode
                ? 'bg-[#faf4e8] text-[#8b6914] border-[#8b6914]/45'
                : 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c]'
            }`}
          >
            <i className={`ph-bold ${isPrepMode ? 'ph-pencil-simple' : 'ph-swords'} text-[10px]`}></i>
            {isPrepMode ? 'Preparación' : 'Combate Activo'}
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#faf4e8] border border-[#8b6914]/30 text-[#5c3317] truncate">
            {isPrepMode
              ? `${creatures.length} ${creatures.length === 1 ? 'entidad' : 'entidades'}`
              : `${visibleEntries.length} en combate`}
          </span>
          {isPrepMode && renderItems.length > 1 && activeSelectedKeys.length === 0 && (
            <span className="hidden xl:inline text-[10px] text-[#6b4c2a]/85 truncate" title="Usa Ctrl+clic para seleccionar varias unidades, vincular su iniciativa o moverlas juntas">
              Ctrl+clic: vincular / mover juntas
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
          {isPrepMode ? (
            <>
              <button
                type="button"
                onClick={() => toggleFactionsPane()}
                title={groupByFaction ? 'Contraer panel derecho de Facciones' : 'Desplegar panel derecho de Facciones'}
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                  groupByFaction
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                }`}
              >
                <i className="ph-bold ph-flag-banner text-[10px]"></i>
                Facciones{factions.length > 0 ? ` (${factions.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => (facFormMode ? setFacFormMode(null) : openNewFacForm())}
                title="Crear una nueva facción con título, color y símbolo"
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] border border-[#8b6914]/45 transition-colors"
              >
                <i className={`ph-bold ${facFormMode ? 'ph-x' : 'ph-plus'} text-[10px]`}></i>
                Facción
              </button>
              {onPartyRest && creatures.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onPartyRest('short')}
                    title="Aplicar Descanso Corto a toda la party (recarga recursos y mecánicas de descanso corto)"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                  >
                    <i className="ph-bold ph-moon text-[10px]"></i>
                    D. Corto
                  </button>
                  <button
                    type="button"
                    onClick={() => onPartyRest('long')}
                    title="Aplicar Descanso Largo a toda la party (cura PV, restaura espacios, recursos y mecánicas)"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/22 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                  >
                    <i className="ph-bold ph-moon-stars text-[10px]"></i>
                    D. Largo
                  </button>
                </>
              )}
              {anyHurt && onRestoreAllHp && (
                <button
                  type="button"
                  onClick={onRestoreAllHp}
                  title="Restaurar PV al máximo a todas las criaturas"
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a5c2a]/15 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] border border-[#1a5c2a]/35 transition-colors"
                >
                  <i className="ph-bold ph-heart text-[10px]"></i>
                  Curar todos
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => toggleFactionsPane()}
                title={groupByFaction ? 'Contraer panel derecho de Facciones' : 'Desplegar panel derecho de Facciones'}
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                  groupByFaction
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                }`}
              >
                <i className="ph-bold ph-flag-banner text-[10px]"></i>
                Facciones{factions.length > 0 ? ` (${factions.length})` : ''}
              </button>
              {onOpenAoeModal && (
                <button
                  type="button"
                  onClick={() => onOpenAoeModal(creatures.filter(c => c.inCombat !== false))}
                  title="Daño en Área y Salvaciones en Grupo (Bola de Fuego, Aliento, etc.)"
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] border-[#7a1c1c] transition-colors shadow-sm"
                >
                  <i className="ph-bold ph-fire text-[10px]"></i>
                  AoE / Salv.
                </button>
              )}
              {onToggleSkipDefeated && (
                <button
                  type="button"
                  onClick={onToggleSkipDefeated}
                  title="Saltar automáticamente enemigos/PNJs en 0 PV al avanzar turno (los PJ nunca se saltan)"
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                    skipDefeated
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <i className="ph-bold ph-skip-forward text-[10px]"></i>
                  Saltar caídos
                </button>
              )}
              {onToggleFollowTurn && (
                <button
                  type="button"
                  onClick={onToggleFollowTurn}
                  title="Cambiar automáticamente el Inspector a la criatura cuyo turno comienza"
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                    followTurn
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <i className="ph-bold ph-crosshair text-[10px]"></i>
                  Seguir turno
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Contextual Multi-Select Action Bar (Prep mode, Ctrl+click / Shift+click) */}
      {isPrepMode && activeSelectedKeys.length > 0 && (
        <form
          onSubmit={handleConfirmLink}
          className="px-3 py-2 bg-[#1a3a6b]/12 border-b border-[#1a3a6b]/30 flex flex-wrap items-center gap-2 flex-shrink-0"
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b] text-[#f2e0b6] flex-shrink-0">
            <i className="ph-bold ph-check-square text-xs"></i>
            {activeSelectedKeys.length} {activeSelectedKeys.length === 1 ? 'seleccionada' : 'seleccionadas'}
            {selectedCreatureTotal > activeSelectedKeys.length ? ` (${selectedCreatureTotal})` : ''}
          </span>

          {canLinkSelected ? (
            <>
              <input
                type="text"
                value={linkNameDraft}
                onChange={e => setLinkNameDraft(e.target.value)}
                placeholder="Nombre del grupo (opcional)…"
                className="flex-1 min-w-[9rem] max-w-[14rem] bg-white border border-[#1a3a6b]/40 rounded-lg px-2 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
              />
              <button
                type="submit"
                title="Unir en un grupo visual con iniciativa compartida"
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex-shrink-0"
              >
                <i className="ph-bold ph-link text-xs"></i>
                Vincular iniciativa
              </button>
            </>
          ) : (
            <span className="text-[11px] text-[#1a3a6b] font-medium">
              Ctrl+clic en otra ficha para vincular o arrastrar juntas
            </span>
          )}

          {selectedGroupIds.length > 0 && onUnlinkGroup && (
            <button
              type="button"
              onClick={handleUnlinkSelectedGroups}
              title="Desvincular los grupos seleccionados en fichas individuales"
              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/40 transition-colors flex-shrink-0"
            >
              <i className="ph-bold ph-link-break text-xs"></i>
              Separar
            </button>
          )}

          {activeSelectedKeys.length >= 2 && (
            <span className="hidden 2xl:inline text-[10px] text-[#1a3a6b]/80">
              · Arrastra cualquiera para mover juntas
            </span>
          )}

          {factions.length > 0 && (
            <select
              defaultValue=""
              onChange={e => {
                if (!e.target.value) return;
                assignKeysToFaction(activeSelectedKeys, e.target.value);
                e.target.value = '';
              }}
              className="text-[11px] font-bold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none"
              title="Asignar todas las fichas seleccionadas a una facción"
            >
              <option value="">Asignar a facción…</option>
              {factions.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
              <option value="unassigned">Quitar facción</option>
            </select>
          )}

          <button
            type="button"
            onClick={() => { setSelectedKeys(new Set()); setLinkNameDraft(''); }}
            title="Limpiar selección (Esc)"
            className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-1 rounded-lg text-[#5c3317] hover:bg-[#e8d4a8]/70 transition-colors flex-shrink-0"
          >
            <i className="ph-bold ph-x text-xs"></i>
            Limpiar
          </button>
        </form>
      )}

      {/* Inline Create / Edit Faction form */}
      {facFormMode && (
        <form
          onSubmit={handleSaveFacForm}
          className="px-3 py-2.5 bg-[#f5ead4] border-b border-[#8b6914]/35 flex flex-col gap-2 flex-shrink-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317]">
              {facFormMode === 'new' ? 'Nueva Facción (símbolo y color compartidos)' : 'Editar Facción'}
            </span>
            <button type="button" onClick={() => setFacFormMode(null)} className="text-[#6b4c2a] hover:text-[#2c1a0e]">
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setFacImgModalOpen(true)}
              title="Subir y recortar imagen para el símbolo de la facción"
              className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border-2 overflow-hidden transition-transform hover:scale-105"
              style={{ borderColor: facDraftColor, backgroundColor: facDraftImage ? `${facDraftColor}20` : facDraftColor, color: '#ffffff' }}
            >
              {facDraftImage ? (
                <img src={facDraftImage} alt="Símbolo" className="w-full h-full object-cover" />
              ) : (
                <i className={`ph-bold ${facDraftIcon} text-base`}></i>
              )}
            </button>
            <input
              type="text"
              value={facDraftName}
              onChange={e => setFacDraftName(e.target.value)}
              placeholder="Nombre de la facción (ej. Leones Azules, Culto de la Ceniza...)"
              className="flex-1 min-w-[12rem] text-xs font-bold bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setFacImgModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
            >
              <i className="ph-bold ph-crop text-xs"></i>
              {facDraftImage ? 'Cambiar imagen' : 'Subir imagen'}
            </button>
            <button
              type="submit"
              disabled={!facDraftName.trim()}
              className="px-3 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] text-[10.5px] font-bold shadow-sm transition-colors"
            >
              {facFormMode === 'new' ? 'Crear Facción' : 'Guardar'}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {FACTION_COLORS.map(col => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setFacDraftColor(col.hex)}
                  title={col.label}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    facDraftColor === col.hex ? 'ring-2 ring-[#2c1a0e] scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: col.hex }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {FACET_ICON_PRESETS.map(p => {
                const selected = !facDraftImage && facDraftIcon === p.icon;
                return (
                  <button
                    key={p.icon}
                    type="button"
                    onClick={() => { setFacDraftIcon(p.icon); setFacDraftImage(''); }}
                    title={p.label}
                    className={`w-6 h-6 rounded border flex items-center justify-center transition-all ${
                      selected ? 'ring-2 ring-offset-1 scale-105' : 'text-[#2c1a0e] bg-[#faf4e8] hover:bg-[#e8d4a8]'
                    }`}
                    style={selected
                      ? { backgroundColor: facDraftColor, color: '#fff', borderColor: facDraftColor }
                      : { borderColor: `${facDraftColor}77` }
                    }
                  >
                    <i className={`ph-bold ${p.icon} text-xs`}></i>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      )}

      {/* Body: Scrollable Creature List + Sticky Right Factions Panel */}
      <div className="flex-1 min-h-0 flex items-stretch">
      <div className="flex-1 min-w-0 overflow-y-auto p-2 space-y-1.5 pb-20 custom-scrollbar">
        {creatures.length === 0 ? (
          <EmptyState />
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3 text-[#6b4c2a]">
            <i className="ph-bold ph-users-three text-4xl opacity-50"></i>
            <p className="font-cinzel font-bold text-sm text-[#5c3317]">
              No hay criaturas marcadas en combate
            </p>
            <p className="text-xs max-w-xs">
              Añade refuerzos con &quot;Nueva Entidad&quot; o vuelve al modo módulo para elegir quién participa.
            </p>
            {onExitCombat && (
              <button
                type="button"
                onClick={onExitCombat}
                className="mt-1 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#8b6914] hover:bg-[#a07820] text-[#f2e0b6] transition-colors"
              >
                Volver al Módulo
              </button>
            )}
          </div>
        ) : (() => {
          const renderItemRow = (item) => {
            const itemKey = item.kind === 'group' ? `group:${item.groupId}` : `single:${item.creature.id}`;
            const isMultiSelected = isPrepMode && selectedKeys.has(itemKey);
            const isDragging = isPrepMode && dragKeys.includes(itemKey);
            const showDropBefore = isPrepMode && dropTarget?.key === itemKey && dropTarget.position === 'before' && !dragKeys.includes(itemKey);
            const showDropAfter  = isPrepMode && dropTarget?.key === itemKey && dropTarget.position === 'after'  && !dragKeys.includes(itemKey);

            const cardEl = item.kind === 'group' ? (() => {
              const members = item.entries.map(e => e.creature);
              const isTurn = item.entries.some(e => e.index === turnIndex);
              const isNext = !isTurn && item.entries.some(e => e.index === nextCreatureIndex);
              return (
                <CreatureGroupCard
                  groupId={item.groupId}
                  groupName={item.groupName}
                  members={members}
                  isTurn={isTurn}
                  isNext={isNext}
                  selectedCreatureId={selectedCreatureId}
                  hpFlash={hpFlash}
                  cardRef={isTurn ? activeCreatureRef : null}
                  viewMode={viewMode}
                  onSelect={onSelectCreature}
                  onUpdate={onUpdate}
                  onUpdateGroupInitiative={onUpdateGroupInitiative}
                  onUpdateGroupName={onUpdateGroupName}
                  onToggleGroupInCombat={onToggleGroupInCombat}
                  onAddMemberToGroup={onAddMemberToGroup}
                  onRemoveGroup={onRemoveGroup}
                  onUnlinkGroup={onUnlinkGroup}
                  onUnlinkMember={onUnlinkCreatureFromGroup}
                  onApplyHpChange={onApplyHpChange}
                  onToggleCondition={onToggleCondition}
                  onToggleResistance={onToggleResistance}
                  onToggleImmunity={onToggleImmunity}
                  onToggleVulnerability={onToggleVulnerability}
                  onToggleDeathSave={onToggleDeathSave}
                  onRemove={onRemove}
                  partyTreasury={partyTreasury}
                  onTransferPartyToPlayer={onTransferPartyToPlayer}
                  onTransferPlayerToParty={onTransferPlayerToParty}
                />
              );
            })() : (() => {
              const { creature, index } = item;
              const isTurn = index === turnIndex;
              const isNext = index === nextCreatureIndex && !isTurn;
              const flashCls = hpFlash[creature.id] === 'damage' ? 'flash-damage'
                             : hpFlash[creature.id] === 'heal'   ? 'flash-heal'
                             : '';
              return (
                <CreatureCard
                  creature={creature}
                  isTurn={isTurn}
                  isNext={isNext}
                  isSelected={selectedCreatureId === creature.id}
                  flashCls={flashCls}
                  cardRef={isTurn ? activeCreatureRef : null}
                  viewMode={viewMode}
                  onSelect={onSelectCreature}
                  onToggleInCombat={onToggleInCombat}
                  onUpdate={onUpdate}
                  onRemove={onRemove}
                  onDuplicate={onDuplicate}
                  onApplyHpChange={onApplyHpChange}
                  onToggleCondition={onToggleCondition}
                  onToggleResistance={onToggleResistance}
                  onToggleImmunity={onToggleImmunity}
                  onToggleVulnerability={onToggleVulnerability}
                  onToggleDeathSave={onToggleDeathSave}
                  onToggleBossStat={onToggleBossStat}
                  partyTreasury={partyTreasury}
                  onTransferPartyToPlayer={onTransferPartyToPlayer}
                  onTransferPlayerToParty={onTransferPlayerToParty}
                />
              );
            })();

            if (!isPrepMode) {
              if (!groupByFaction) return <div key={itemKey}>{cardEl}</div>;
              return (
                <div
                  key={itemKey}
                  draggable
                  onDragStart={e => {
                    if (e.target.closest('input, textarea, select')) {
                      e.preventDefault();
                      return;
                    }
                    const keysToMove = [itemKey];
                    setDragKeys(keysToMove);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', JSON.stringify(keysToMove));
                  }}
                  onDragEnd={() => {
                    setDragKeys([]);
                    setDropFactionId(null);
                  }}
                >
                  {cardEl}
                </div>
              );
            }

            return (
              <div
                key={itemKey}
                draggable
                onClickCapture={e => handleMultiClick(e, itemKey)}
                onDragStart={e => {
                  if (e.target.closest('input, textarea, select')) {
                    e.preventDefault();
                    return;
                  }
                  const keysToMove = selectedKeys.has(itemKey) && activeSelectedKeys.length > 1
                    ? activeSelectedKeys
                    : [itemKey];
                  setDragKeys(keysToMove);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', JSON.stringify(keysToMove));
                }}
                onDragOver={e => {
                  if (dragKeys.length === 0 || dragKeys.includes(itemKey)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (dropTarget?.key !== itemKey || dropTarget?.position !== position) {
                    setDropTarget({ key: itemKey, position });
                  }
                }}
                onDrop={e => {
                  e.preventDefault();
                  let sourceKeys = dragKeys;
                  if (sourceKeys.length === 0) {
                    try { sourceKeys = JSON.parse(e.dataTransfer.getData('text/plain') || '[]'); }
                    catch { sourceKeys = []; }
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (sourceKeys.length > 0 && !sourceKeys.includes(itemKey) && onReorderPrepItems) {
                    onReorderPrepItems(sourceKeys, itemKey, position);
                  }
                  setDragKeys([]);
                  setDropTarget(null);
                }}
                onDragEnd={() => {
                  setDragKeys([]);
                  setDropTarget(null);
                }}
                className={`relative transition-all rounded-lg ${isDragging ? 'opacity-40' : ''} ${
                  isMultiSelected ? 'ring-2 ring-[#1a3a6b] shadow-md' : ''
                }`}
              >
                {isMultiSelected && (
                  <span
                    className="absolute -top-1.5 -left-1.5 z-20 w-4 h-4 rounded-full bg-[#1a3a6b] text-[#f2e0b6] border border-[#faf4e8] flex items-center justify-center shadow pointer-events-none"
                    aria-hidden="true"
                  >
                    <i className="ph-bold ph-check text-[9px]"></i>
                  </span>
                )}
                {showDropBefore && (
                  <div className="absolute -top-1 left-1 right-1 h-[3px] rounded-full bg-[#8b6914] shadow-sm pointer-events-none z-20" />
                )}
                {cardEl}
                {showDropAfter && (
                  <div className="absolute -bottom-1 left-1 right-1 h-[3px] rounded-full bg-[#8b6914] shadow-sm pointer-events-none z-20" />
                )}
              </div>
            );
          };

          const getItemType = (it) => (it.kind === 'group' ? it.entries[0]?.creature?.type : it.creature?.type);
          const getItemFactionId = (it) => (it.kind === 'group' ? it.entries[0]?.creature?.factionId : it.creature?.factionId);
          const facIdSet = new Set(factions.map(f => f.id));

          const activeItems = (groupByFaction && filterFactionId)
            ? renderItems.filter(it => {
                const fid = getItemFactionId(it);
                if (filterFactionId === 'unassigned') return !fid || !facIdSet.has(fid);
                return fid === filterFactionId;
              })
            : renderItems;

          if (activeItems.length === 0) {
            return (
              <div className="py-12 px-4 text-center text-xs text-[#6b4c2a] space-y-2">
                <p className="font-semibold">No hay fichas en esta facción todavía.</p>
                <p className="text-[11px] opacity-80">Haz clic en &quot;Todas&quot; o &quot;Sin facción&quot; a la derecha y arrastra tus personajes aquí.</p>
                {filterFactionId && (
                  <button
                    type="button"
                    onClick={() => setFilterFactionId(null)}
                    className="px-3 py-1 rounded-lg bg-[#3d2512] text-[#f2e0b6] text-[11px] font-bold"
                  >
                    Ver todas las fichas
                  </button>
                )}
              </div>
            );
          }

          return activeItems.map(renderItemRow);
        })()}
      </div>

      {/* Collapsible Sticky Right Factions Drop-Zone Column (always visible while scrolling creatures) */}
      {!groupByFaction && (
        <aside className="sticky top-2 self-start flex-shrink-0 border-l border-[#8b6914]/30 bg-[#f0e6cc]/40 rounded-br-xl p-1 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleFactionsPane(true)}
            title="Expandir panel de Facciones"
            className="w-7 py-2 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/40 text-[#5c3317] flex flex-col items-center gap-1.5 transition-colors shadow-sm"
          >
            <i className="ph-bold ph-caret-double-left text-xs text-[#8b6914]"></i>
            <i className="ph-bold ph-flag-banner text-xs text-[#8b6914]"></i>
            {factions.length > 0 && (
              <span className="text-[9px] font-mono font-bold px-1 rounded bg-[#3d2512] text-[#f2e0b6]">
                {factions.length}
              </span>
            )}
          </button>
        </aside>
      )}
      {groupByFaction && (() => {
        const getItemFactionId = (it) => (it.kind === 'group' ? it.entries[0]?.creature?.factionId : it.creature?.factionId);
        const facIdSet = new Set(factions.map(f => f.id));
        const allFactionableItems = renderItems;
        const unassignedCount = allFactionableItems.filter(it => {
          const fid = getItemFactionId(it);
          return !fid || !facIdSet.has(fid);
        }).length;

        const handleSectionDrop = (e, targetFacId) => {
          e.preventDefault();
          e.stopPropagation();
          setDropFactionId(null);
          let sourceKeys = dragKeys;
          if (!sourceKeys.length) {
            try { sourceKeys = JSON.parse(e.dataTransfer.getData('text/plain') || '[]'); }
            catch { sourceKeys = []; }
          }
          if (sourceKeys.length > 0) {
            assignKeysToFaction(sourceKeys, targetFacId);
          }
          setDragKeys([]);
          setDropTarget(null);
        };

        return (
          <aside className="sticky top-2 self-start max-h-[calc(100vh-10rem)] w-52 sm:w-56 xl:w-64 flex-shrink-0 border-l border-[#8b6914]/35 bg-[#f0e6cc]/45 overflow-y-auto p-2 space-y-2 custom-scrollbar rounded-br-xl">
            <div className="flex items-center justify-between gap-1 px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1">
                <i className="ph-bold ph-flag-banner text-[#8b6914]"></i>
                Facciones
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openNewFacForm()}
                  className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] transition-colors"
                  title="Crear nueva facción"
                >
                  + Nueva
                </button>
                <button
                  type="button"
                  onClick={() => toggleFactionsPane(false)}
                  className="p-1 rounded bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/35 text-[#6b4c2a] transition-colors"
                  title="Contraer panel de Facciones"
                >
                  <i className="ph-bold ph-caret-double-right text-[11px]"></i>
                </button>
              </div>
            </div>

            <p className="text-[9.5px] text-[#6b4c2a] px-1 leading-snug">
              Arrastra fichas de la izquierda y suéltalas aquí. Haz clic en una facción para filtrar.
            </p>

            {/* All filter button */}
            <button
              type="button"
              onClick={() => setFilterFactionId(null)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                filterFactionId === null
                  ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/75'
                  : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]/70'
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <i className="ph-bold ph-list-bullets text-xs"></i>
                Todas
              </span>
              <span className="text-[10px] opacity-80">{renderItems.length}</span>
            </button>

            {/* Faction Drop-Zone Cards */}
            {factions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#8b6914]/45 p-2.5 text-center text-[10.5px] text-[#6b4c2a]">
                Crea tu primera facción con <strong>+ Nueva</strong> para clasificar tus personajes.
              </div>
            ) : (
              factions.map(fac => {
                const count = allFactionableItems.filter(it => getItemFactionId(it) === fac.id).length;
                const isSelectedFilter = filterFactionId === fac.id;
                const isDropTarget = dropFactionId === fac.id;

                return (
                  <div
                    key={fac.id}
                    onDragOver={e => {
                      e.preventDefault();
                      if (dropFactionId !== fac.id) setDropFactionId(fac.id);
                    }}
                    onDragLeave={e => {
                      if (!e.currentTarget.contains(e.relatedTarget)) {
                        setDropFactionId(prev => (prev === fac.id ? null : prev));
                      }
                    }}
                    onDrop={e => handleSectionDrop(e, fac.id)}
                    className={`rounded-xl border border-l-4 transition-all p-2 flex flex-col gap-1 ${
                      isDropTarget
                        ? 'scale-[1.02] ring-2 ring-offset-1 bg-[#e8d4a8] border-[#d4a84b]'
                        : isSelectedFilter
                        ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/75 shadow-sm'
                        : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:border-[#8b6914]/65'
                    }`}
                    style={{
                      borderLeftColor: fac.color || '#8b6914',
                      ...(isDropTarget ? { boxShadow: `0 0 0 2px ${fac.color || '#8b6914'}` } : {}),
                    }}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFilterFactionId(prev => (prev === fac.id ? null : fac.id))}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        {fac.iconImage ? (
                          <img
                            src={fac.iconImage}
                            alt={fac.name}
                            className="w-6 h-6 rounded-full object-cover flex-shrink-0 border"
                            style={{ borderColor: fac.color || '#8b6914' }}
                          />
                        ) : (
                          <span
                            className="w-6 h-6 rounded-full inline-flex items-center justify-center flex-shrink-0"
                            style={{
                              backgroundColor: fac.color || '#8b6914',
                              color: '#ffffff',
                              border: '1px solid rgba(255,255,255,0.22)',
                            }}
                          >
                            <i className={`ph-bold ${fac.icon || 'ph-flag-banner'} text-xs`}></i>
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className={`font-cinzel font-bold text-[11px] truncate ${isSelectedFilter ? 'text-[#f2e0b6]' : 'text-[#2c1a0e]'}`}>
                            {fac.name}
                          </div>
                          <div className={`text-[9.5px] ${isSelectedFilter ? 'text-[#d4a84b]' : 'text-[#6b4c2a]'}`}>
                            {count} {count === 1 ? 'ficha' : 'fichas'}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditFacForm(fac)}
                          className={`p-1 rounded ${isSelectedFilter ? 'text-[#f2d08b] hover:bg-[#5c3317]' : 'text-[#6b4c2a] hover:text-[#1a3a6b]'}`}
                          title="Editar facción"
                        >
                          <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar la facción "${fac.name}"? Sus personajes pasarán a "Sin facción".`)) {
                              if (filterFactionId === fac.id) setFilterFactionId(null);
                              removeFaction(fac.id);
                            }
                          }}
                          className={`p-1 rounded ${isSelectedFilter ? 'text-[#fca5a5] hover:bg-[#5c3317]' : 'text-[#a08060] hover:text-[#7a1c1c]'}`}
                          title="Eliminar facción"
                        >
                          <i className="ph-bold ph-trash text-[11px]"></i>
                        </button>
                      </div>
                    </div>

                    {isDropTarget && (
                      <div className="text-[10px] font-bold text-center py-0.5 rounded bg-[#1a5c2a] text-white">
                        Soltar para asignar
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Unassigned Drop-Zone Card */}
            <div
              onDragOver={e => {
                e.preventDefault();
                if (dropFactionId !== 'unassigned') setDropFactionId('unassigned');
              }}
              onDragLeave={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setDropFactionId(prev => (prev === 'unassigned' ? null : prev));
                }
              }}
              onDrop={e => handleSectionDrop(e, 'unassigned')}
              className={`rounded-xl border border-l-4 border-l-[#64748b] transition-all p-2 ${
                dropFactionId === 'unassigned'
                  ? 'scale-[1.02] ring-2 ring-[#64748b] bg-[#e8d4a8]'
                  : filterFactionId === 'unassigned'
                  ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/75'
                  : 'bg-[#faf4e8]/90 text-[#2c1a0e] border-[#8b6914]/30 hover:border-[#8b6914]/60'
              }`}
            >
              <button
                type="button"
                onClick={() => setFilterFactionId(prev => (prev === 'unassigned' ? null : 'unassigned'))}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className={`flex items-center gap-1.5 text-[11px] font-cinzel font-bold truncate ${filterFactionId === 'unassigned' ? 'text-[#f2e0b6]' : 'text-[#2c1a0e]'}`}>
                  <i className={`ph-bold ph-users text-xs ${filterFactionId === 'unassigned' ? 'text-[#d4a84b]' : 'text-[#8a6d50]'}`}></i>
                  Sin facción
                </span>
                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                  filterFactionId === 'unassigned' ? 'bg-[#d4a84b]/25 text-[#f2d08b]' : 'bg-[#8b6914]/15 text-[#5c3317]'
                }`}>
                  {unassignedCount}
                </span>
              </button>
              {dropFactionId === 'unassigned' && (
                <div className="text-[10px] font-bold text-center py-0.5 mt-1 rounded bg-[#64748b] text-white">
                  Soltar para quitar facción
                </div>
              )}
            </div>
          </aside>
        );
      })()}
      </div>

      {facImgModalOpen && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={facDraftName.trim() || 'Facción'}
            creatureType="neutral"
            initialToken={facDraftImage}
            initialFrame={facDraftFrame}
            initialMode={facDraftMode}
            titleLabel="Símbolo / Emblema de Facción"
            saveLabel="Usar símbolo"
            removeLabel="Quitar imagen"
            outputSize={128}
            onSave={({ token, tokenFrame, tokenMode }) => {
              setFacDraftImage(token);
              setFacDraftFrame(tokenFrame);
              setFacDraftMode(tokenMode);
              setFacImgModalOpen(false);
            }}
            onRemove={() => {
              setFacDraftImage('');
              setFacImgModalOpen(false);
            }}
            onClose={() => setFacImgModalOpen(false)}
          />
        </Suspense>
      )}
    </section>
  );
}

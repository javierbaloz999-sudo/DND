import { memo } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { FACTION_COLORS } from '../../utils/factions.js';
import { FACET_ICON_PRESETS } from '../CustomMechanicsPanel.jsx';

/**
 * Floating left drawer ("Disponibles para hoy") extracted from ModuleSessionsPanel
 * and wrapped in React.memo so hover highlights on the active block never re-render
 * the entire resource/creature accordion list.
 */
function SessionResourcesDrawer({
  onClose,
  moduleId,
  sessionId,
  paletteTab,
  setPaletteTab,
  pickerOpen,
  setPickerOpen,
  paletteSearch,
  setPaletteSearch,
  charGroupMode,
  setCharGroupMode,
  charScope,
  setCharScope,
  openResAccordions,
  setOpenResAccordions,
  openCharAccordions,
  setOpenCharAccordions,
  openFactionAccordions,
  setOpenFactionAccordions,
  toggleAllAccordions,
  dragOverFactionId,
  setDragOverFactionId,
  handleDropOnFaction,
  factions = [],
  removeFaction,
  getFactionById,
  factionFormMode,
  setFactionFormMode,
  openNewFactionForm,
  openEditFactionForm,
  handleSaveFactionForm,
  facDraftName,
  setFacDraftName,
  facDraftColor,
  setFacDraftColor,
  facDraftIcon,
  setFacDraftIcon,
  facDraftImage,
  setFacDraftImage,
  setFacImageEditorOpen,
  linkedResources = [],
  linkedCreatures = [],
  linkableResources = [],
  allModuleEntities = [],
  filteredPaletteResources = [],
  paletteCreatures = [],
  sessionLinkedResourceSet,
  sessionLinkedCreatureSet,
  resourceBlockBadges,
  creatureBlockBadges,
  scenes = [],
  effectiveActiveSceneId,
  activeSceneIndex = -1,
  blockPickerTarget,
  localThumbs = {},
  resourceAccordions = [],
  creatureAccordions = [],
  typeMeta = {},
  onAddResource,
  setAddModalType,
  onToggleLinkedResource,
  onToggleLinkedCreature,
  handleRemoveFromSession,
  handleAssignButtonClick,
  handleDragStart,
  renderInlineBlockPicker,
  setPreviewResourceId,
  setEditingResourceId,
  onOpenCreatureSheet,
}) {
  return (
    <div className="fixed top-[64px] left-2 bottom-2 z-[55] w-[320px] max-w-[92vw] bg-[#f0e6cc] border-2 border-[#d4a84b]/75 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      <div className="p-3 border-b border-[#8b6914]/25 bg-[#e8d4a8]/45 flex flex-col gap-2 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
            <i className="ph-bold ph-package text-[#8b6914]"></i>
            <span>Disponibles para hoy</span>
          </h4>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {paletteTab === 'resources' ? (
              <button
                type="button"
                onClick={() => setPickerOpen(o => !o)}
                className="text-[10px] font-bold text-[#1a3a6b] hover:underline flex items-center gap-1"
              >
                <i className={`ph-bold ${pickerOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                <span>{pickerOpen ? 'Cerrar' : 'Del Módulo'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {onToggleLinkedCreature && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen(o => !o)}
                    className="text-[10px] font-bold text-[#1a3a6b] hover:underline flex items-center gap-1"
                  >
                    <i className={`ph-bold ${pickerOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                    <span>{pickerOpen ? 'Cerrar' : 'Del Módulo'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (factionFormMode ? setFactionFormMode(null) : openNewFactionForm())}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold bg-[#d4a84b] hover:bg-[#e5be67] text-[#1a0e05] shadow-sm transition-colors inline-flex items-center gap-1"
                  title="Crear una nueva facción con título, color y símbolo"
                >
                  <i className={`ph-bold ${factionFormMode ? 'ph-x' : 'ph-plus-circle'} text-xs`}></i>
                  <span>{factionFormMode ? 'Cerrar' : 'Facción'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-6 h-6 rounded-md bg-[#3d2512]/15 hover:bg-[#7a1c1c] text-[#2c1a0e] hover:text-white inline-flex items-center justify-center transition-colors flex-shrink-0"
              title="Cerrar cajón de recursos"
              aria-label="Cerrar cajón de recursos"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>
        </div>

        {/* Palette Tabs: Resources of Session vs Characters */}
        <div className="grid grid-cols-2 gap-1 bg-[#faf4e8] p-0.5 rounded-lg border border-[#8b6914]/30">
          <button
            type="button"
            onClick={() => setPaletteTab('resources')}
            className={`text-[11px] font-bold py-1 rounded-md transition-colors flex items-center justify-center gap-1 ${
              paletteTab === 'resources'
                ? 'bg-[#3d2512] text-[#f2e0b6]'
                : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-map-trifold text-xs"></i>
            <span>Recursos ({linkedResources.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setPaletteTab('creatures')}
            className={`text-[11px] font-bold py-1 rounded-md transition-colors flex items-center justify-center gap-1 ${
              paletteTab === 'creatures'
                ? 'bg-[#3d2512] text-[#f2e0b6]'
                : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
            }`}
          >
            <i className="ph-bold ph-users text-xs"></i>
            <span>Personajes ({linkedCreatures.length})</span>
          </button>
        </div>

        {/* Quick pull from Module resources */}
        {pickerOpen && paletteTab === 'resources' && (
          <div className="p-2 bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg max-h-36 overflow-y-auto custom-scrollbar">
            <div className="text-[9.5px] font-bold uppercase text-[#6b4c2a] mb-1.5">
              Añadir recursos del Módulo a esta sesión:
            </div>
            {linkableResources.length === 0 ? (
              <p className="text-[10.5px] text-[#8b6914] italic">
                No hay recursos en el Módulo todavía.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {linkableResources.map(r => {
                  const meta = typeMeta[r.type] || typeMeta.description;
                  const isLinked = sessionLinkedResourceSet.has(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onToggleLinkedResource?.(moduleId, sessionId, r.id)}
                      className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors flex items-center gap-1 ${
                        isLinked
                          ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                          : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className={`ph-bold ${isLinked ? 'ph-check' : meta.icon} text-[9px]`}></i>
                      <span className="truncate max-w-[140px]">{r.title || 'Sin título'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Quick pull from Module entities */}
        {pickerOpen && paletteTab === 'creatures' && (
          <div className="p-2 bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg max-h-40 overflow-y-auto custom-scrollbar">
            <div className="text-[9.5px] font-bold uppercase text-[#6b4c2a] mb-1.5">
              Añadir personajes del Módulo a esta sesión:
            </div>
            {allModuleEntities.length === 0 ? (
              <p className="text-[10.5px] text-[#8b6914] italic">
                No hay Enemigos, PNJ ni Jefes en el Módulo todavía.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {allModuleEntities.map(c => {
                  const isLinked = sessionLinkedCreatureSet.has(c.id);
                  const roleIcon = c.type === 'boss' ? 'ph-crown-simple' : c.type === 'enemy' ? 'ph-skull' : 'ph-person-simple';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onToggleLinkedCreature?.(moduleId, sessionId, c.id)}
                      className={`text-[10px] px-2 py-0.5 rounded-md border transition-colors flex items-center gap-1 ${
                        isLinked
                          ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                          : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className={`ph-bold ${isLinked ? 'ph-check' : roleIcon} text-[9px]`}></i>
                      <span className="truncate max-w-[140px]">{c.name || 'Sin nombre'}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Search + Expand/Collapse all */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
            <input
              type="text"
              value={paletteSearch}
              onChange={e => setPaletteSearch(e.target.value)}
              placeholder={paletteTab === 'resources' ? 'Buscar recurso...' : 'Buscar personaje...'}
              className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-7 pr-2.5 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>
          <button
            type="button"
            onClick={() => toggleAllAccordions(true)}
            className="p-1.5 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/30 text-[#6b4c2a]"
            title="Expandir todas las categorías"
          >
            <i className="ph-bold ph-arrows-out-line-vertical text-xs"></i>
          </button>
          <button
            type="button"
            onClick={() => toggleAllAccordions(false)}
            className="p-1.5 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/30 text-[#6b4c2a]"
            title="Contraer todas las categorías"
          >
            <i className="ph-bold ph-arrows-in-line-vertical text-xs"></i>
          </button>
        </div>

        {paletteTab === 'creatures' && (
          <div className="space-y-1">
            <div className="grid grid-cols-2 gap-1 bg-[#faf4e8] p-0.5 rounded-lg border border-[#8b6914]/35">
              <button
                type="button"
                onClick={() => setCharGroupMode('faction')}
                className={`py-1 rounded-md text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                  charGroupMode === 'faction'
                    ? 'bg-[#d4a84b] text-[#1a0e05] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
              >
                <i className="ph-bold ph-flag-banner text-xs"></i>
                <span>Por Facciones ({factions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCharGroupMode('role')}
                className={`py-1 rounded-md text-[11px] font-bold transition-colors flex items-center justify-center gap-1 ${
                  charGroupMode === 'role'
                    ? 'bg-[#d4a84b] text-[#1a0e05] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
              >
                <i className="ph-bold ph-users text-xs"></i>
                <span>Por Rol</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 bg-[#faf4e8]/75 p-0.5 rounded-lg border border-[#8b6914]/25">
              <button
                type="button"
                onClick={() => setCharScope('all')}
                className={`py-0.5 rounded text-[10px] font-bold transition-colors ${
                  charScope === 'all'
                    ? 'bg-[#3d2512] text-[#f2e0b6]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
                title="Ver todos los personajes del módulo para clasificarlos en facciones"
              >
                Todos del módulo ({allModuleEntities.length})
              </button>
              <button
                type="button"
                onClick={() => setCharScope('session')}
                className={`py-0.5 rounded text-[10px] font-bold transition-colors ${
                  charScope === 'session'
                    ? 'bg-[#3d2512] text-[#f2e0b6]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
                title="Ver solo los personajes añadidos a esta sesión"
              >
                Solo sesión ({linkedCreatures.length})
              </button>
            </div>
          </div>
        )}

        <div className="text-[10px] text-[#6b4c2a] flex items-center gap-1">
          <i className="ph-bold ph-hand-grabbing text-[#8b6914]"></i>
          <span>
            Arrastra directo al <strong>mapa</strong> para vincular y ubicar en 1 paso, o pulsa <strong>+</strong> para añadir a{' '}
            <strong>{activeSceneIndex >= 0 ? `Bloque #${activeSceneIndex + 1}` : 'un bloque'}</strong>.
          </span>
        </div>

        {/* Inline Create / Edit Faction form */}
        {paletteTab === 'creatures' && factionFormMode && (
          <form
            onSubmit={handleSaveFactionForm}
            className="p-2.5 rounded-xl bg-[#faf4e8] border-2 border-[#8b6914]/55 shadow-sm flex flex-col gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317]">
                {factionFormMode === 'new' ? 'Nueva Facción' : 'Editar Facción'}
              </span>
              <button
                type="button"
                onClick={() => setFactionFormMode(null)}
                className="text-[#6b4c2a] hover:text-[#2c1a0e]"
              >
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFacImageEditorOpen(true)}
                title="Subir y recortar imagen para el símbolo de la facción"
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border-2 overflow-hidden transition-transform hover:scale-105"
                style={{
                  borderColor: facDraftColor,
                  backgroundColor: facDraftImage ? `${facDraftColor}20` : facDraftColor,
                  color: '#ffffff',
                }}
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
                placeholder="Nombre (ej. Leones Azules, Culto...)"
                className="flex-1 min-w-0 text-xs font-bold bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1 flex-wrap">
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
              <button
                type="button"
                onClick={() => setFacImageEditorOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] text-[10px] font-bold transition-colors"
              >
                <i className="ph-bold ph-crop text-[11px]"></i>
                {facDraftImage ? 'Cambiar imagen' : 'Subir imagen'}
              </button>
            </div>

            <div className="grid grid-cols-10 gap-1">
              {FACET_ICON_PRESETS.map(p => {
                const isSelected = !facDraftImage && facDraftIcon === p.icon;
                return (
                  <button
                    key={p.icon}
                    type="button"
                    onClick={() => { setFacDraftIcon(p.icon); setFacDraftImage(''); }}
                    title={p.label}
                    className={`h-6 rounded border flex items-center justify-center transition-all ${
                      isSelected ? 'ring-2 ring-offset-1 scale-105' : 'text-[#2c1a0e] bg-[#faf4e8] hover:bg-[#e8d4a8]'
                    }`}
                    style={isSelected
                      ? { backgroundColor: facDraftColor, color: '#fff', borderColor: facDraftColor }
                      : { borderColor: `${facDraftColor}77` }
                    }
                  >
                    <i className={`ph-bold ${p.icon} text-xs`}></i>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setFactionFormMode(null)}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-[#6b4c2a] hover:bg-[#e8d4a8]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!facDraftName.trim()}
                className="px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] text-[10.5px] font-bold shadow-sm transition-colors"
              >
                {factionFormMode === 'new' ? 'Crear Facción' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Scrollable Accordion Folders */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2 pb-12 space-y-2">
        {paletteTab === 'resources' ? (
          resourceAccordions.map(acc => {
            const group = filteredPaletteResources.filter(r => r.type === acc.id);
            const isOpen = Boolean(openResAccordions[acc.id] || paletteSearch.trim());

            return (
              <div
                key={acc.id}
                className={`rounded-xl border border-[#8b6914]/30 border-l-4 ${acc.accentBorder} bg-[#faf4e8] overflow-hidden shadow-sm`}
              >
                <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors">
                  <button
                    type="button"
                    onClick={() => setOpenResAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                    className="flex items-center gap-2 flex-1 text-left min-w-0"
                  >
                    <i className={`ph-bold ${acc.icon} ${acc.iconCls} text-sm flex-shrink-0`}></i>
                    <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                      {acc.label}
                    </span>
                    <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
                      {group.length}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {onAddResource && (
                      <button
                        type="button"
                        onClick={() => setAddModalType(acc.id)}
                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-md bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex items-center gap-0.5"
                        title={`Crear o importar ${acc.label} para esta sesión`}
                      >
                        <i className="ph-bold ph-plus text-[9px]"></i>
                        <span>Crear</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpenResAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                      className="p-0.5 text-[#6b4c2a]"
                    >
                      <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                    {group.length === 0 ? (
                      <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                        Sin recursos aquí. Pulsa &ldquo;+ Crear&rdquo; arriba o &ldquo;+ Del Módulo&rdquo;.
                      </p>
                    ) : (
                      group.map(r => {
                        const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
                        const usedInBlocks = resourceBlockBadges.get(r.id) || [];
                        const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);
                        const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.resourceIds || []).includes(r.id));

                        const isPickerOpenForItem = Boolean(
                          scenes.length > 1 &&
                          blockPickerTarget?.kind === 'resource' &&
                          blockPickerTarget?.id === r.id
                        );
                        const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                        return (
                          <div
                            key={r.id}
                            className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                              isPickerOpenForItem
                                ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                            }`}
                          >
                            <div
                              draggable
                              onDragStart={e => handleDragStart(e, 'resource', r.id)}
                              className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                            >
                              <div
                                className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                onClick={() => setPreviewResourceId(r.id)}
                              >
                                {thumbSrc && (
                                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden border border-[#8b6914]/45 ${r.imageUrl?.includes('/vtt-props/') ? 'bg-[#1a120a] p-0.5' : ''}`}>
                                    <img
                                      src={thumbSrc}
                                      alt={r.title || 'Recurso'}
                                      className={`w-full h-full ${r.imageUrl?.includes('/vtt-props/') ? 'vtt-prop-icon object-contain' : 'object-cover'}`}
                                    />
                                  </span>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                                    {r.title || 'Sin título'}
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {r.price && (
                                      <span className="text-[9px] font-bold text-[#8b6914]">{r.price}</span>
                                    )}
                                    {r.cr && (
                                      <span className="text-[9px] font-bold text-[#7a1c1c]">VD {r.cr}</span>
                                    )}
                                    {usedInBlocks.map(bNum => (
                                      <span
                                        key={bNum}
                                        className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                        title={`Usado en Bloque #${bNum}`}
                                      >
                                        B{bNum}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingResourceId(r.id)}
                                  className="p-1 text-[#6b4c2a] hover:text-[#1a3a6b]"
                                  title="Editar recurso"
                                >
                                  <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                                </button>
                                {onToggleLinkedResource && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFromSession(r.id)}
                                    className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                    title="Quitar de esta sesión (sigue guardado en el Módulo)"
                                  >
                                    <i className="ph-bold ph-trash text-[11px]"></i>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleAssignButtonClick('resource', r.id)}
                                  className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors inline-flex items-center gap-0.5 ${
                                    btnActive
                                      ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                      : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                  }`}
                                  title={
                                    scenes.length > 1
                                      ? 'Elegir en qué bloques incluir este recurso'
                                      : isInActiveBlock
                                      ? 'Quitar del bloque activo'
                                      : 'Añadir al bloque activo'
                                  }
                                >
                                  <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                  {scenes.length > 1 && usedInBlocks.length > 0 && (
                                    <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                  )}
                                </button>
                              </div>
                            </div>
                            {renderInlineBlockPicker('resource', r.id)}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        ) : charGroupMode === 'faction' ? (
          (() => {
            const sortByInSession = (arr) =>
              [...arr].sort((a, b) => {
                const aScore = (sessionLinkedCreatureSet.has(a.id) ? 2 : 0) + ((creatureBlockBadges.get(a.id)?.length || 0) > 0 ? 1 : 0);
                const bScore = (sessionLinkedCreatureSet.has(b.id) ? 2 : 0) + ((creatureBlockBadges.get(b.id)?.length || 0) > 0 ? 1 : 0);
                return bScore - aScore;
              });

            const facIds = new Set(factions.map(f => f.id));
            const sections = [
              ...factions.map(fac => ({
                id: fac.id,
                label: fac.name,
                color: fac.color || '#8b6914',
                icon: fac.icon || 'ph-flag-banner',
                iconImage: fac.iconImage || '',
                items: sortByInSession(paletteCreatures.filter(c => c.factionId === fac.id)),
              })),
              {
                id: 'unassigned',
                label: 'Sin facción',
                color: '#64748b',
                icon: 'ph-users',
                iconImage: '',
                items: sortByInSession(paletteCreatures.filter(c => !c.factionId || !facIds.has(c.factionId))),
              },
            ];

            const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);

            return sections.map(sec => {
              const inSessionCount = sec.items.filter(c => sessionLinkedCreatureSet.has(c.id)).length;
              const isOpen = paletteSearch.trim()
                ? sec.items.length > 0
                : (openFactionAccordions[sec.id] !== undefined ? Boolean(openFactionAccordions[sec.id]) : false);
              const isDropTarget = dragOverFactionId === sec.id;
              const facObj = sec.id !== 'unassigned' ? factions.find(f => f.id === sec.id) : null;

              return (
                <div
                  key={sec.id}
                  onDragOver={e => {
                    e.preventDefault();
                    if (dragOverFactionId !== sec.id) setDragOverFactionId(sec.id);
                  }}
                  onDragLeave={e => {
                    if (!e.currentTarget.contains(e.relatedTarget)) {
                      setDragOverFactionId(prev => (prev === sec.id ? null : prev));
                    }
                  }}
                  onDrop={e => handleDropOnFaction(e, sec.id)}
                  className={`rounded-xl border border-l-4 overflow-hidden shadow-sm transition-all ${
                    isDropTarget
                      ? 'ring-2 ring-offset-1 bg-[#f0e6cc] border-[#d4a84b]'
                      : 'border-[#8b6914]/30 bg-[#faf4e8]'
                  }`}
                  style={{
                    borderLeftColor: sec.color,
                    ...(isDropTarget ? { boxShadow: `0 0 0 2px ${sec.color}88` } : {}),
                  }}
                >
                  <div className="w-full flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors">
                    <button
                      type="button"
                      onClick={() => setOpenFactionAccordions(prev => ({ ...prev, [sec.id]: !isOpen }))}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      {sec.iconImage ? (
                        <img src={sec.iconImage} alt={sec.label} className="w-5 h-5 rounded-full object-cover flex-shrink-0 border" style={{ borderColor: sec.color }} />
                      ) : (
                        <span
                          className="w-5 h-5 rounded-full inline-flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: sec.color, color: '#ffffff', border: '1px solid rgba(255,255,255,0.22)' }}
                        >
                          <i className={`ph-bold ${sec.icon} text-[11px]`}></i>
                        </span>
                      )}
                      <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                        {sec.label}
                      </span>
                      <span
                        className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]"
                        title={inSessionCount > 0 ? `${inSessionCount} participan en esta sesión de ${sec.items.length} totales` : `${sec.items.length} totales`}
                      >
                        {inSessionCount > 0 ? `${inSessionCount}/${sec.items.length}` : sec.items.length}
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      {isDropTarget && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a] text-white mr-1">
                          Soltar aquí
                        </span>
                      )}
                      {facObj && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditFactionForm(facObj)}
                            className="p-1 text-[#6b4c2a] hover:text-[#1a3a6b] rounded"
                            title="Editar título, color o símbolo de la facción"
                          >
                            <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`¿Eliminar la facción "${facObj.name}"? Sus personajes pasarán a "Sin facción".`)) {
                                removeFaction(facObj.id);
                              }
                            }}
                            className="p-1 text-[#a08060] hover:text-[#7a1c1c] rounded"
                            title="Eliminar facción"
                          >
                            <i className="ph-bold ph-trash text-[11px]"></i>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setOpenFactionAccordions(prev => ({ ...prev, [sec.id]: !isOpen }))}
                        className="p-1 text-[#6b4c2a]"
                      >
                        <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                      {sec.items.length === 0 ? (
                        <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                          Sin personajes en esta sesión. Pulsa &ldquo;+ Del Módulo&rdquo; arriba o pásalos desde Recursos.
                        </p>
                      ) : (
                        sec.items.map(c => {
                          const usedInBlocks = creatureBlockBadges.get(c.id) || [];
                          const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.creatureIds || []).includes(c.id));
                          const initials = (c.name || '?').slice(0, 2).toUpperCase();

                          const isPickerOpenForItem = Boolean(
                            scenes.length > 1 &&
                            blockPickerTarget?.kind === 'creature' &&
                            blockPickerTarget?.id === c.id
                          );
                          const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                          return (
                            <div
                              key={c.id}
                              className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                                isPickerOpenForItem
                                  ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                  : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                              }`}
                            >
                              <div
                                draggable
                                onDragStart={e => handleDragStart(e, 'creature', c.id)}
                                className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                              >
                                <div
                                  className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                  onClick={() => onOpenCreatureSheet?.(c.id)}
                                >
                                  {c.token ? (
                                    <TokenAvatar
                                      token={c.token}
                                      tokenFrame={c.tokenFrame}
                                      tokenMode={c.tokenMode}
                                      creatureType={c.type}
                                      name={c.name}
                                      size="badge"
                                    />
                                  ) : (
                                    <span className="w-6 h-6 rounded-full bg-[#3d2512] text-[#f2e0b6] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                      {initials}
                                    </span>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate flex items-center gap-1">
                                      <span className="truncate">{c.name}</span>
                                    </div>
                                    {usedInBlocks.length > 0 ? (
                                      <div className="flex items-center gap-1">
                                        {usedInBlocks.map(bNum => (
                                          <span
                                            key={bNum}
                                            className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                          >
                                            B{bNum}
                                          </span>
                                        ))}
                                      </div>
                                    ) : sessionLinkedCreatureSet.has(c.id) ? (
                                      <span className="inline-block text-[8px] font-bold px-1 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                        En sesión
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5 flex-shrink-0">
                                  {onToggleLinkedCreature && (
                                    <button
                                      type="button"
                                      onClick={() => onToggleLinkedCreature(moduleId, sessionId, c.id)}
                                      className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                      title="Quitar de esta sesión (sigue en el Módulo)"
                                    >
                                      <i className="ph-bold ph-trash text-[11px]"></i>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleAssignButtonClick('creature', c.id)}
                                    className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors flex-shrink-0 inline-flex items-center gap-0.5 ${
                                      btnActive
                                        ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                        : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                    }`}
                                    title={
                                      scenes.length > 1
                                        ? 'Elegir en qué bloques incluir este personaje'
                                        : isInActiveBlock
                                        ? 'Quitar del bloque activo'
                                        : 'Añadir al bloque activo'
                                    }
                                  >
                                    <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                    {scenes.length > 1 && usedInBlocks.length > 0 && (
                                      <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                    )}
                                  </button>
                                </div>
                              </div>
                              {renderInlineBlockPicker('creature', c.id)}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            });
          })()
        ) : (
          creatureAccordions.map(acc => {
            const group = paletteCreatures
              .filter(c => c.type === acc.id)
              .sort((a, b) => {
                const aScore = (sessionLinkedCreatureSet.has(a.id) ? 2 : 0) + ((creatureBlockBadges.get(a.id)?.length || 0) > 0 ? 1 : 0);
                const bScore = (sessionLinkedCreatureSet.has(b.id) ? 2 : 0) + ((creatureBlockBadges.get(b.id)?.length || 0) > 0 ? 1 : 0);
                return bScore - aScore;
              });
            const inSessionCount = group.filter(c => sessionLinkedCreatureSet.has(c.id)).length;
            const isOpen = Boolean(openCharAccordions[acc.id] || paletteSearch.trim());

            return (
              <div
                key={acc.id}
                className={`rounded-xl border border-[#8b6914]/30 border-l-4 ${acc.accentBorder} bg-[#faf4e8] overflow-hidden shadow-sm`}
              >
                <button
                  type="button"
                  onClick={() => setOpenCharAccordions(prev => ({ ...prev, [acc.id]: !prev[acc.id] }))}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#e8d4a8]/45 transition-colors text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <i className={`ph-bold ${acc.icon} ${acc.iconCls} text-sm flex-shrink-0`}></i>
                    <span className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate">
                      {acc.label}
                    </span>
                    <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]" title={inSessionCount > 0 ? `${inSessionCount} participan en esta sesión de ${group.length} totales` : `${group.length} totales`}>
                      {inSessionCount > 0 ? `${inSessionCount}/${group.length}` : group.length}
                    </span>
                  </div>
                  <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#6b4c2a]`}></i>
                </button>

                {isOpen && (
                  <div className="px-2 pb-2 pt-1.5 border-t border-[#8b6914]/20 flex flex-col gap-1.5 bg-[#f0e6cc]/45">
                    {group.length === 0 ? (
                      <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                        Sin personajes en esta sesión. Pulsa &ldquo;+ Del Módulo&rdquo; arriba o pásalos desde Recursos.
                      </p>
                    ) : (
                      group.map(c => {
                        const usedInBlocks = creatureBlockBadges.get(c.id) || [];
                        const activeSceneObj = scenes.find(sc => sc.id === effectiveActiveSceneId);
                        const isInActiveBlock = Boolean(activeSceneObj && (activeSceneObj.creatureIds || []).includes(c.id));
                        const initials = (c.name || '?').slice(0, 2).toUpperCase();

                        const isPickerOpenForItem = Boolean(
                          scenes.length > 1 &&
                          blockPickerTarget?.kind === 'creature' &&
                          blockPickerTarget?.id === c.id
                        );
                        const btnActive = scenes.length > 1 ? usedInBlocks.length > 0 : isInActiveBlock;

                        return (
                          <div
                            key={c.id}
                            className={`bg-[#faf4e8] border rounded-lg overflow-hidden transition-colors flex flex-col ${
                              isPickerOpenForItem
                                ? 'border-[#d4a84b] ring-1 ring-[#d4a84b]/60'
                                : 'border-[#8b6914]/25 hover:border-[#8b6914]/60'
                            }`}
                          >
                            <div
                              draggable
                              onDragStart={e => handleDragStart(e, 'creature', c.id)}
                              className="p-1.5 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing"
                            >
                              <div
                                className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer"
                                onClick={() => onOpenCreatureSheet?.(c.id)}
                              >
                                {c.token ? (
                                  <TokenAvatar
                                    token={c.token}
                                    tokenFrame={c.tokenFrame}
                                    tokenMode={c.tokenMode}
                                    creatureType={c.type}
                                    name={c.name}
                                    size="badge"
                                  />
                                ) : (
                                  <span className="w-6 h-6 rounded-full bg-[#3d2512] text-[#f2e0b6] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                    {initials}
                                  </span>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="font-cinzel font-bold text-[11px] text-[#2c1a0e] truncate flex items-center gap-1">
                                    {(() => {
                                      const fac = getFactionById(c.factionId);
                                      return fac ? (
                                        <span
                                          className="w-2 h-2 rounded-full flex-shrink-0"
                                          style={{ backgroundColor: fac.color }}
                                          title={`Facción: ${fac.name}`}
                                        />
                                      ) : null;
                                    })()}
                                    <span className="truncate">{c.name}</span>
                                  </div>
                                  {usedInBlocks.length > 0 ? (
                                    <div className="flex items-center gap-1">
                                      {usedInBlocks.map(bNum => (
                                        <span
                                          key={bNum}
                                          className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]"
                                        >
                                          B{bNum}
                                        </span>
                                      ))}
                                    </div>
                                  ) : sessionLinkedCreatureSet.has(c.id) ? (
                                    <span className="inline-block text-[8px] font-bold px-1 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                      En sesión
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 flex-shrink-0">
                                {onToggleLinkedCreature && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleLinkedCreature(moduleId, sessionId, c.id)}
                                    className="p-1 text-[#a08060] hover:text-[#7a1c1c]"
                                    title="Quitar de esta sesión (sigue en el Módulo)"
                                  >
                                    <i className="ph-bold ph-trash text-[11px]"></i>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleAssignButtonClick('creature', c.id)}
                                  className={`text-[10px] font-bold px-1.5 py-1 rounded-md border transition-colors flex-shrink-0 inline-flex items-center gap-0.5 ${
                                    btnActive
                                      ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                                      : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/35'
                                  }`}
                                  title={
                                    scenes.length > 1
                                      ? 'Elegir en qué bloques incluir este personaje'
                                      : isInActiveBlock
                                      ? 'Quitar del bloque activo'
                                      : 'Añadir personaje al bloque activo'
                                  }
                                >
                                  <i className={`ph-bold ${btnActive ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                  {scenes.length > 1 && usedInBlocks.length > 0 && (
                                    <span className="text-[9px] leading-none">{usedInBlocks.length}</span>
                                  )}
                                </button>
                              </div>
                            </div>
                            {renderInlineBlockPicker('creature', c.id)}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default memo(SessionResourcesDrawer);

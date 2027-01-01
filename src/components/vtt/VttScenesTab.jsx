import { useState, useEffect } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { getCreatureForSaleItems } from '../../utils/merchantInventory.js';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';
import { getLocalImage } from '../../utils/moduleImageStore.js';
import TacticalPlanBanner from '../modules/TacticalPlanBanner.jsx';
import { getZoneHazardId } from '../../utils/vttStagingStore.js';

export default function VttScenesTab({
  allMaps = [],
  allModuleMaps = [],
  groupedMaps = null,
  selectedMapId = null,
  liveMapId = null,
  sessionActive = false,
  publishing = false,
  selectedModuleSession = null,
  sessionBlocks = [],
  activeSceneBlockId = null,
  moduleResources = [],
  creatures = [],
  placements = {},
  onSelectDmMap,
  onTogglePlayersMap,
  onToggleMapRecurring = null,
  onActivateSceneBlock = null,
  onLaunchFullSceneBlock = null,
  onProjectSceneBlock = null,
  onOpenResourcePreview = null,
  onGiveBlockItem = null,
  onSendReadAloud = null,
  onUpdateBlockNotes = null,
  onUpdateBlockTacticalPlan = null,
  onSetAmbushEnemiesHidden = null,
  onSendLogEntry = null,
  onPlaceCreature = null,
  mapPins = [],
  onPlaceResourcePin = null,
  onRemoveResourcePin = null,
  onPlaceContainerPin = null,
  onRemoveContainerPin = null,
  mapProps = [],
  checkZones = [],
  drawingCheckZone = null,
  onStartDrawCheckZone = null,
  onStartDrawHazardZone = null,
  onFocusCheckZone = null,
  onRemoveCheckZone = null,
  hubMapId = null,
  onToggleHubMap = null,
  players = [],
  playerLocations = {},
}) {
  const [search, setSearch] = useState('');
  const [showAllMapsFallback, setShowAllMapsFallback] = useState(false);
  const [openMerchantId, setOpenMerchantId] = useState(null);
  const [editingNotesBlockId, setEditingNotesBlockId] = useState(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [recurringOpen, setRecurringOpen] = useState(true);
  const [activeSubTabByBlock, setActiveSubTabByBlock] = useState({});
  const [mapThumbs, setMapThumbs] = useState({});

  const lookupMapPool = allModuleMaps.length ? allModuleMaps : allMaps;
  const mapThumbKey = lookupMapPool.map(m => `${m.id}:${m.imageId || ''}`).join('|');

  useEffect(() => {
    let cancelled = false;
    const toLoad = lookupMapPool.filter(m => m.imageId && !mapThumbs[m.id]);
    if (toLoad.length === 0) return undefined;
    Promise.all(
      toLoad.map(async m => {
        try {
          const data = await getLocalImage(m.imageId);
          return [m.id, data?.dataUrl || ''];
        } catch {
          return [m.id, ''];
        }
      })
    ).then(entries => {
      if (cancelled) return;
      const updates = {};
      entries.forEach(([id, src]) => { if (src) updates[id] = src; });
      if (Object.keys(updates).length > 0) {
        setMapThumbs(prev => ({ ...prev, ...updates }));
      }
    });
    return () => { cancelled = true; };
  }, [mapThumbKey]);

  const getMapThumb = (map) => (map ? (mapThumbs[map.id] || map.imageUrl || '') : '');
  const placedResourceIds = new Set([
    ...(mapPins || []).map(p => p.resourceId),
    ...(mapProps || []).map(pr => pr.resourceId),
  ].filter(Boolean));
  const placedContainerPinMap = new Map((mapPins || []).filter(p => p.containerId).map(p => [p.containerId, p]));
  const placedCheckZoneMap = new Map(
    (checkZones || []).filter(z => z.zoneType !== 'hazard' && z.checkId).map(z => [z.checkId, z])
  );
  const placedHazardZoneMap = new Map(
    (checkZones || [])
      .filter(z => z.zoneType === 'hazard' && getZoneHazardId(z))
      .map(z => [getZoneHazardId(z), z])
  );

  const hasSessionBlocks = Boolean(selectedModuleSession && sessionBlocks.length > 0 && !showAllMapsFallback);

  const mapsToDisplay = showAllMapsFallback ? (allModuleMaps.length ? allModuleMaps : allMaps) : allMaps;
  const filteredMaps = mapsToDisplay.filter(m => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (m.title || '').toLowerCase().includes(q) ||
      (m.moduleName || '').toLowerCase().includes(q)
    );
  });

  const recurringMaps = lookupMapPool.filter(m => Boolean(m.pinnedToModule) || (hubMapId && m.id === hubMapId));
  const sessionMapIds = new Set((groupedMaps?.sessionMaps || []).map(m => m.id));
  const activeModMapIds = new Set((groupedMaps?.activeModuleMaps || []).map(m => m.id));

  const renderMapCard = (map) => {
    const isDmActive = map.id === selectedMapId;
    const isPlayersActive = Boolean(sessionActive && liveMapId === map.id);
    const isHub = Boolean(hubMapId && hubMapId === map.id);
    const isRecurring = Boolean(map.pinnedToModule);
    const playersInMap = players.filter(p => playerLocations?.get?.(p.id)?.mapId === map.id);

    return (
      <div
        key={map.id}
        className={`rounded-xl border p-2.5 transition-colors flex flex-col gap-1.5 ${
          isDmActive || isPlayersActive
            ? 'bg-[#2a1c10] border-[#d4a84b]/55 shadow-sm'
            : isHub || isRecurring
            ? 'bg-[#24190d]/95 border-[#f59e0b]/45 hover:border-[#f59e0b]/70'
            : 'bg-[#1c120a]/90 border-[#8b6914]/30 hover:border-[#8b6914]/55'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          {(() => {
            const thumb = getMapThumb(map);
            return thumb ? (
              <img
                src={thumb}
                alt={map.title || 'Mapa'}
                onClick={() => onSelectDmMap?.(map.id)}
                className="w-11 h-9 rounded-lg object-cover border border-[#8b6914]/45 flex-shrink-0 cursor-pointer"
              />
            ) : (
              <div
                onClick={() => onSelectDmMap?.(map.id)}
                className="w-11 h-9 rounded-lg bg-[#140d07] border border-[#8b6914]/35 flex items-center justify-center flex-shrink-0 text-[#8b6914]/70 cursor-pointer"
              >
                <i className="ph-bold ph-map-trifold text-sm"></i>
              </div>
            );
          })()}
          <div className="min-w-0 flex-1">
            <div className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate flex items-center gap-1.5">
              <span className="truncate">{map.title || 'Escena sin título'}</span>
              {isHub && (
                <span className="text-[8.5px] font-sans font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#f59e0b]/20 text-[#fde68a] border border-[#f59e0b]/45 flex-shrink-0">
                  🏛️ Principal
                </span>
              )}
              {isRecurring && !isHub && (
                <span className="text-[8.5px] font-sans font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 flex-shrink-0">
                  Recurrente
                </span>
              )}
            </div>
            <div className="text-[9.5px] text-[#a08060] truncate mt-0.5">
              {map.moduleName || 'Módulo'}
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {onToggleMapRecurring && (
              <button
                type="button"
                onClick={() => onToggleMapRecurring(map.id)}
                title={
                  isRecurring
                    ? 'Mapa recurrente del módulo (visible en todas las sesiones) — clic para quitar pin'
                    : 'Marcar como mapa recurrente del módulo (ej. pueblo, taberna, mapa base)'
                }
                className={`p-1 rounded-md text-xs transition-colors border ${
                  isRecurring
                    ? 'bg-emerald-900/70 border-emerald-500/60 text-emerald-200'
                    : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/35 text-[#a08060] hover:text-[#f2e0b6]'
                }`}
              >
                <i className={`${isRecurring ? 'ph-fill' : 'ph-bold'} ph-push-pin`}></i>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectDmMap?.(map.id)}
              title={
                isDmActive
                  ? 'Escena activa en tu pantalla de DM'
                  : 'Ver y preparar esta escena solo en tu pantalla de DM'
              }
              className={`px-2 py-1 rounded-md text-[10px] font-black tracking-wide transition-colors border ${
                isDmActive
                  ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
              }`}
            >
              DM
            </button>

            <button
              type="button"
              disabled={!sessionActive || publishing}
              onClick={() => onTogglePlayersMap?.(map)}
              title={
                !sessionActive
                  ? 'Inicia una Sesión Online para proyectar a los jugadores'
                  : isPlayersActive
                  ? 'Visible para los jugadores (clic para ocultar proyección)'
                  : 'Mostrar esta escena a todos los jugadores ahora'
              }
              className={`px-2 py-1 rounded-md text-xs font-bold transition-colors border disabled:opacity-35 ${
                isPlayersActive
                  ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
              }`}
            >
              <i className="ph-bold ph-users-three"></i>
            </button>
          </div>
        </div>

        {playersInMap.length > 0 && (
          <div className="flex items-center gap-1.5 pt-1 border-t border-[#8b6914]/20">
            <div className="flex -space-x-1.5">
              {playersInMap.slice(0, 6).map(p => (
                <div
                  key={p.id}
                  title={`${p.name} está en esta escena`}
                  className="rounded-full overflow-hidden border border-sky-400/80 bg-[#1a1008] flex items-center justify-center flex-shrink-0"
                >
                  <TokenAvatar
                    name={p.name}
                    type="player"
                    token={p.token}
                    tokenFrame={p.tokenFrame}
                    tokenMode={p.tokenMode}
                    size="xs"
                  />
                </div>
              ))}
            </div>
            <span className="text-[9.5px] text-sky-300/90 truncate">
              {playersInMap.map(p => p.name).join(', ')}
            </span>
          </div>
        )}
      </div>
    );
  };

  const filteredBlocks = sessionBlocks.filter(b => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (b.title || '').toLowerCase().includes(q) ||
      (b.notes || '').toLowerCase().includes(q)
    );
  });

  const dmMap = lookupMapPool.find(m => m.id === selectedMapId);
  const playersMap = lookupMapPool.find(m => m.id === liveMapId);
  const isPreparingDifferentScene = Boolean(
    sessionActive && liveMapId && selectedMapId && liveMapId !== selectedMapId
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className="ph-bold ph-images text-[#d4a84b] text-sm"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
            {hasSessionBlocks ? 'Bloques de Sesión' : 'Escenas'}
          </span>
          <span className="text-[10px] text-[#a08060]">
            ({hasSessionBlocks ? sessionBlocks.length : mapsToDisplay.length})
          </span>
        </div>

        {selectedModuleSession && sessionBlocks.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowAllMapsFallback(v => !v)}
            className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[#d4a84b] transition-colors flex-shrink-0"
          >
            {showAllMapsFallback ? 'Ver Bloques' : 'Todos los mapas'}
          </button>
        ) : (
          <span className="text-[9px] text-[#a08060]" title="Los mapas vienen automáticamente de la pestaña Módulos">
            Desde Módulos
          </span>
        )}
      </div>

      {/* Search & live status */}
      <div className="p-2.5 border-b border-[#8b6914]/20 flex-shrink-0 space-y-2">
        <div className="relative">
          <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={hasSessionBlocks ? 'Buscar bloques de la sesión...' : 'Buscar escenas...'}
            className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
          />
        </div>

        {isPreparingDifferentScene && (
          <div className="rounded-lg bg-[#7a3c10]/30 border border-[#d4a84b]/45 px-2.5 py-1.5 text-[10px] text-[#f2e0b6] leading-snug">
            <div className="font-bold text-[#f2d08b] flex items-center gap-1">
              <i className="ph-bold ph-eye-slash text-xs"></i>
              Preparando escena en privado
            </div>
            <div className="text-[#c9a96e] mt-0.5">
              Tú ves <strong>{dmMap?.title || 'Mapa'}</strong> · Jugadores ven <strong>{playersMap?.title || 'Mapa'}</strong>.
            </div>
          </div>
        )}

        {!sessionActive && (
          <div className="text-[10px] text-[#a08060] leading-snug">
            Inicia una <strong>Sesión Online</strong> para proyectar escenas a los jugadores con el botón de grupo.
          </div>
        )}
      </div>

      {/* Content list */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2.5 min-h-0">
        {hasSessionBlocks ? (
          filteredBlocks.length === 0 ? (
            <div className="py-10 text-center px-3">
              <i className="ph-bold ph-squares-four text-2xl text-[#8b6914]/50 mb-1.5 block"></i>
              <p className="text-xs text-[#c9a96e]">No se encontraron bloques con ese texto.</p>
            </div>
          ) : (
            <>
            {filteredBlocks.map((block, idx) => {
              const blockRes = (block.resourceIds || [])
                .map(id => moduleResources.find(r => r.id === id))
                .filter(Boolean);
              const blockMaps = blockRes
                .filter(r => r.type === 'map')
                .map(r => lookupMapPool.find(m => m.id === r.id))
                .filter(Boolean);
              const primaryMap = blockMaps[0] || null;
              const blockDescriptions = blockRes.filter(r => r.type === 'description');
              const blockItems = blockRes.filter(r => r.type === 'item');
              const blockHazards = blockRes.filter(r => r.type === 'hazard');
              const blockMonsters = blockRes.filter(r => r.type === 'monster' || r.type === 'encounter');
              const blockCreatures = (block.creatureIds || [])
                .map(id => creatures.find(c => c.id === id))
                .filter(Boolean);

              const isDmActive = block.id === activeSceneBlockId;
              const isPlayersActive = Boolean(sessionActive && primaryMap && liveMapId === primaryMap.id);

              return (
                <div
                  key={block.id}
                  className={`rounded-xl border transition-colors overflow-hidden ${
                    isDmActive || isPlayersActive
                      ? 'bg-[#2a1c10] border-[#d4a84b]/65 shadow-md'
                      : 'bg-[#1c120a]/90 border-[#8b6914]/30 hover:border-[#8b6914]/55'
                  }`}
                >
                  {/* Block header */}
                  <div className="p-2.5 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onActivateSceneBlock?.(block)}
                      className="min-w-0 flex-1 text-left flex items-start gap-2"
                    >
                      {primaryMap && (() => {
                        const thumb = getMapThumb(primaryMap);
                        return thumb ? (
                          <img
                            src={thumb}
                            alt={primaryMap.title || 'Mapa'}
                            className="w-11 h-9 rounded-lg object-cover border border-[#8b6914]/50 flex-shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-11 h-9 rounded-lg bg-[#140d07] border border-[#8b6914]/35 flex items-center justify-center flex-shrink-0 mt-0.5 text-[#8b6914]/70">
                            <i className="ph-bold ph-map-trifold text-sm"></i>
                          </div>
                        );
                      })()}
                      <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-[#3d2512] text-[#f2c96d] flex-shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
                          {block.title || `Bloque ${idx + 1}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[9.5px] text-[#a08060]">
                        {primaryMap && (
                          <span className="text-[#86efac] inline-flex items-center gap-0.5">
                            <i className="ph-bold ph-map-trifold"></i>
                            {primaryMap.title}
                          </span>
                        )}
                        {blockCreatures.length > 0 && (
                          <span>· {blockCreatures.length} PNJ</span>
                        )}
                        {blockDescriptions.length > 0 && (
                          <span>· {blockDescriptions.length} pistas</span>
                        )}
                        {blockItems.length > 0 && (
                          <span>· {blockItems.length} objetos</span>
                        )}
                        {blockHazards.length > 0 && (
                          <span className="text-[#fca5a5]">· {blockHazards.length} peligros</span>
                        )}
                        {blockMonsters.length > 0 && (
                          <span>· {blockMonsters.length} combates</span>
                        )}
                      </div>
                      </div>
                    </button>

                    {/* Independent DM & Players controls */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => onActivateSceneBlock?.(block)}
                        title={
                          isDmActive
                            ? 'Bloque activo en tu pantalla de DM'
                            : 'Cargar este bloque (mapa + recursos + personajes) en tu pantalla de DM'
                        }
                        className={`px-2 py-1 rounded-md text-[10px] font-black tracking-wide transition-colors border ${
                          isDmActive
                            ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
                        }`}
                      >
                        DM
                      </button>

                      <button
                        type="button"
                        disabled={!sessionActive || publishing || !primaryMap}
                        onClick={() => onProjectSceneBlock?.(block, primaryMap)}
                        title={
                          !primaryMap
                            ? 'Este bloque no tiene un mapa asignado'
                            : !sessionActive
                            ? 'Inicia una Sesión Online para proyectar a los jugadores'
                            : isPlayersActive
                            ? 'Visible para los jugadores (clic para ocultar)'
                            : 'Mostrar el mapa de este bloque a todos los jugadores'
                        }
                        className={`px-2 py-1 rounded-md text-xs font-bold transition-colors border disabled:opacity-35 ${
                          isPlayersActive
                            ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
                        }`}
                      >
                        <i className="ph-bold ph-users-three"></i>
                      </button>
                    </div>
                  </div>

                  {/* Expanded quick-access panel when this block is active — clean tabbed layout */}
                  {isDmActive && (() => {
                    const blockChecks = Array.isArray(block.checks) ? block.checks : [];
                    const hasGuion = Boolean(
                      (block.readAloud || '').trim()
                      || (block.connectedSceneIds || []).length > 0
                      || (block.notes || '').trim()
                      || onUpdateBlockNotes
                    );
                    const hazardAndCombatCount = blockHazards.length + blockMonsters.length;
                    const blockContainers = Array.isArray(block.containers) ? block.containers : [];
                    const availableTabs = [
                      blockCreatures.length > 0 ? { id: 'pnj', label: 'PNJ', icon: 'ph-users', count: blockCreatures.length } : null,
                      blockDescriptions.length > 0 ? { id: 'pistas', label: 'Pistas', icon: 'ph-scroll', count: blockDescriptions.length } : null,
                      (blockItems.length > 0 || blockContainers.length > 0) ? { id: 'objetos', label: 'Objetos', icon: 'ph-backpack', count: blockItems.length } : null,
                      blockChecks.length > 0 ? { id: 'pruebas', label: 'Pruebas', icon: 'ph-dice-twenty', count: blockChecks.length } : null,
                      hazardAndCombatCount > 0 ? { id: 'peligros', label: 'Peligros', icon: 'ph-warning-octagon', count: hazardAndCombatCount } : null,
                      hasGuion ? { id: 'guion', label: 'Guion', icon: 'ph-book-open-text', count: null } : null,
                    ].filter(Boolean);

                    const savedTab = activeSubTabByBlock[block.id];
                    const currentTab = availableTabs.some(t => t.id === savedTab)
                      ? savedTab
                      : (availableTabs[0]?.id || null);

                    return (
                      <div className="px-2.5 pb-2.5 pt-2 border-t border-[#8b6914]/30 bg-[#140d07]/75 space-y-2">
                        {/* Compact 1-line action bar: Launch Scene + Map switcher */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(block.mood || blockCreatures.length > 0) && onLaunchFullSceneBlock && (
                            <button
                              type="button"
                              onClick={() => onLaunchFullSceneBlock(block, primaryMap)}
                              className="flex-1 min-w-[140px] py-1.5 px-2.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] border border-[#4ade80]/40 text-[#dcfce7] text-[10.5px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
                              title={block.mood ? 'Carga el mapa, activa la música del bloque y coloca las peanas' : 'Carga el mapa y coloca las peanas del bloque'}
                            >
                              <i className="ph-bold ph-play-circle text-sm text-[#86efac] flex-shrink-0"></i>
                              <span>Lanzar escena</span>
                            </button>
                          )}

                          {blockMaps.length > 1 && (
                            <div className="grid grid-cols-2 gap-1.5 w-full pt-0.5">
                              {blockMaps.map(m => {
                                const thumb = getMapThumb(m);
                                const isSel = m.id === selectedMapId;
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => onSelectDmMap?.(m.id)}
                                    className={`p-1 rounded-lg border flex items-center gap-1.5 text-left transition-colors min-w-0 ${
                                      isSel
                                        ? 'bg-[#d4a84b]/25 text-[#fde68a] border-[#d4a84b]'
                                        : 'bg-[#22160c] text-[#c9a96e] border-[#8b6914]/40 hover:border-[#d4a84b]/60 hover:text-white'
                                    }`}
                                  >
                                    {thumb ? (
                                      <img
                                        src={thumb}
                                        alt={m.title || 'Mapa'}
                                        className="w-8 h-6 rounded object-cover flex-shrink-0 border border-black/40"
                                      />
                                    ) : (
                                      <span className="w-8 h-6 rounded bg-[#140d07] flex items-center justify-center flex-shrink-0 text-[#8b6914]">
                                        <i className="ph-bold ph-map-trifold text-[11px]"></i>
                                      </span>
                                    )}
                                    <span className="text-[10px] font-bold truncate">{m.title}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Compact Tactical Encounter Plan (Ambush controls, Clocks, Init 20, Themes) */}
                        {block.tacticalPlan && (() => {
                          const byId = new Map((creatures || []).map(c => [c.id, c]));
                          let totalEnemies = 0;
                          let hiddenEnemies = 0;
                          Object.entries(placements || {}).forEach(([cid, entry]) => {
                            const cr = byId.get(cid);
                            if (cr && (cr.type === 'enemy' || cr.type === 'boss')) {
                              totalEnemies += 1;
                              if (entry?.hidden) hiddenEnemies += 1;
                            }
                          });
                          return (
                            <TacticalPlanBanner
                              plan={block.tacticalPlan}
                              ambushStats={{ totalEnemies, hiddenEnemies }}
                              hasMap={Boolean(selectedMapId)}
                              onToggleHideEnemies={onSetAmbushEnemiesHidden ? () => onSetAmbushEnemiesHidden(true) : null}
                              onRevealAllEnemies={onSetAmbushEnemiesHidden ? () => onSetAmbushEnemiesHidden(false) : null}
                              onUpdatePlan={onUpdateBlockTacticalPlan ? (nextPlan) => onUpdateBlockTacticalPlan(block.id, nextPlan) : null}
                              onSendLogEntry={onSendLogEntry}
                            />
                          );
                        })()}

                        {/* Segmented sub-tabs for clean, uncluttered navigation */}
                        {availableTabs.length > 0 && (
                          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0d0804] border border-[#8b6914]/25 overflow-x-auto custom-scrollbar">
                            {availableTabs.map(tab => {
                              const active = currentTab === tab.id;
                              return (
                                <button
                                  key={tab.id}
                                  type="button"
                                  onClick={() => setActiveSubTabByBlock(prev => ({ ...prev, [block.id]: tab.id }))}
                                  className={`flex-1 min-w-fit px-2 py-1 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#3d2512] text-[#f2d08b] border border-[#d4a84b]/50 shadow-sm'
                                      : 'text-[#a08060] hover:text-[#f2e0b6] border border-transparent'
                                  }`}
                                >
                                  <i className={`ph-bold ${tab.icon} text-[10px]`}></i>
                                  <span>{tab.label}</span>
                                  {tab.count !== null && (
                                    <span className={`text-[9px] px-1 rounded-full ${active ? 'bg-[#d4a84b]/25 text-[#fde68a]' : 'bg-[#22160c] text-[#a08060]'}`}>
                                      {tab.count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* TAB: PNJ (uniform list rows + merchant shop drawer) */}
                        {currentTab === 'pnj' && blockCreatures.length > 0 && (
                          <div className="space-y-1">
                            {blockCreatures.map(c => {
                              const isPlaced = Boolean(placements?.[c.id]);
                              const initials = (c.name || '?').slice(0, 2).toUpperCase();
                              const stock = c.isMerchant ? getCreatureForSaleItems(c) : [];
                              const isShopOpen = openMerchantId === `${block.id}_${c.id}`;
                              return (
                                <div key={c.id} className="space-y-1">
                                  <div className="px-2 py-1.5 rounded-lg bg-[#22160c] border border-[#8b6914]/30 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {c.token ? (
                                        <TokenAvatar
                                          token={c.token}
                                          tokenFrame={c.tokenFrame}
                                          tokenMode={c.tokenMode}
                                          creatureType={c.type}
                                          name={c.name}
                                          size="xs"
                                        />
                                      ) : (
                                        <span className="w-6 h-6 rounded-full bg-[#3d2512] text-[#f2c96d] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                          {initials}
                                        </span>
                                      )}
                                      <span className="text-[11px] font-bold text-[#f2e0b6] truncate">
                                        {c.name}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      {c.isMerchant && stock.length > 0 && onGiveBlockItem && (
                                        <button
                                          type="button"
                                          onClick={() => setOpenMerchantId(isShopOpen ? null : `${block.id}_${c.id}`)}
                                          className={`px-1.5 py-1 rounded-md text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                                            isShopOpen
                                              ? 'bg-[#d4a84b] text-[#1a0e05] border-[#d4a84b]'
                                              : 'bg-[#2a1d0c] hover:bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]/45'
                                          }`}
                                          title={`Abrir tienda de ${c.name}`}
                                        >
                                          <i className="ph-bold ph-storefront text-[10px]"></i>
                                          <span>{stock.length}</span>
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => onPlaceCreature?.(c.id)}
                                        className={`px-2 py-1 rounded-md text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                                          isPlaced
                                            ? 'bg-[#1a5c2a]/35 text-[#86efac] border-[#4ade80]/45'
                                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/45'
                                        }`}
                                        title={isPlaced ? 'Ya está en el mapa (clic para recolocar)' : 'Colocar peana en el mapa'}
                                      >
                                        <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                        <span>{isPlaced ? 'En mapa' : 'Colocar'}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {isShopOpen && c.isMerchant && (
                                    <div className="ml-2 p-2 rounded-lg bg-[#100a05] border border-[#d4a84b]/40 space-y-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[9.5px] font-bold uppercase text-[#d4a84b] flex items-center gap-1">
                                          <i className="ph-bold ph-storefront"></i>
                                          Tienda de {c.name}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: c.id } }))}
                                          className="px-1.5 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#c9a227]/50 text-[9px] font-bold inline-flex items-center gap-1"
                                        >
                                          <i className="ph-fill ph-storefront text-[10px]"></i>
                                          Vista gráfica
                                        </button>
                                      </div>
                                      {c.haggleNote && (
                                        <p className="text-[9.5px] italic text-[#c9a96e]">{c.haggleNote}</p>
                                      )}
                                      <div className="space-y-1">
                                        {stock.map(it => (
                                          <div key={it.id} className="px-2 py-1 rounded bg-[#22160c] border border-[#8b6914]/30 flex items-center justify-between gap-1.5 text-[10px]">
                                            <span className="inline-flex items-center gap-1.5 truncate text-[#f2e0b6] font-semibold">
                                              <span className="w-4 h-4 rounded bg-[#140d07] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                                <ItemRpgIcon item={it} size={11} />
                                              </span>
                                              <span className="truncate">{it.title}</span>
                                              {(Number(it.quantity) || 1) > 1 && (
                                                <span className="text-[9px] text-[#f5d07a] font-bold">×{it.quantity}</span>
                                              )}
                                              {(it.price || it.subtitle) && (
                                                <span className="text-[#86efac] font-normal">({it.price || it.subtitle})</span>
                                              )}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => onGiveBlockItem({
                                                id: it.id,
                                                title: it.title,
                                                price: it.price || it.subtitle || '',
                                                subtitle: it.subtitle || it.price || '',
                                                content: it.content || it.description || '',
                                                description: it.description || it.content || '',
                                                itemCategory: it.itemCategory || it.category || '',
                                                rarity: it.rarity || '',
                                                icon: it.icon || '',
                                              }, c.id)}
                                              className="px-1.5 py-0.5 rounded bg-[#2e6b3e] hover:bg-[#3a824d] text-white text-[9px] font-bold flex-shrink-0"
                                            >
                                              Vender
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* TAB: PISTAS / LORE (colocables en escena + vista rápida) */}
                        {currentTab === 'pistas' && blockDescriptions.length > 0 && (
                          <div className="space-y-1">
                            {blockDescriptions.map(d => {
                              const isPlaced = placedResourceIds.has(d.id);
                              return (
                                <div
                                  key={d.id}
                                  className="px-2 py-1.5 rounded-lg bg-[#22160c] border border-[#8b6914]/30 flex items-center justify-between gap-1.5"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenResourcePreview?.(d)}
                                    className="min-w-0 flex-1 text-left inline-flex items-center gap-2 text-[11px] text-[#f2e0b6] hover:text-[#93c5fd] transition-colors"
                                    title="Leer pista o compartir a celulares"
                                  >
                                    <i className="ph-bold ph-scroll text-[#93c5fd] text-xs flex-shrink-0"></i>
                                    <span className="truncate font-semibold">{d.title || 'Sin título'}</span>
                                  </button>
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    {onGiveBlockItem && (
                                      <button
                                        type="button"
                                        onClick={() => onGiveBlockItem(d)}
                                        className="p-1 rounded-md bg-[#2c1a0e] hover:bg-[#1a5c2a] text-[#86efac] border border-[#4ade80]/35 transition-colors"
                                        title="Entregar esta pista al inventario de un jugador"
                                      >
                                        <i className="ph-bold ph-gift text-[11px]"></i>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenResourcePreview?.(d)}
                                      className="p-1 rounded-md bg-[#1a3a6b]/45 hover:bg-[#1a3a6b] text-[#bfdbfe] border border-[#60a5fa]/35 transition-colors"
                                      title="Ver detalle o enviar a celulares"
                                    >
                                      <i className="ph-bold ph-paper-plane-tilt text-[10px]"></i>
                                    </button>
                                    {onPlaceResourcePin && (
                                      <button
                                        type="button"
                                        onClick={() => onPlaceResourcePin(d)}
                                        className={`px-2 py-1 rounded-md text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                                          isPlaced
                                            ? 'bg-[#1a5c2a]/35 text-[#86efac] border-[#4ade80]/45'
                                            : 'bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/45'
                                        }`}
                                        title={isPlaced ? 'Pista colocada en el mapa (clic para abrir)' : 'Colocar esta pista como marcador en la escena'}
                                      >
                                        <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                        <span>{isPlaced ? 'En mapa' : 'Colocar'}</span>
                                      </button>
                                    )}
                                    {isPlaced && onRemoveResourcePin && (
                                      <button
                                        type="button"
                                        onClick={() => onRemoveResourcePin(d.id)}
                                        className="p-1 rounded-md text-[#a08060] hover:text-[#fca5a5] transition-colors"
                                        title="Quitar marcador de la escena"
                                      >
                                        <i className="ph-bold ph-x text-[10px]"></i>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* TAB: OBJETOS / TESOROS (contenedores colocables + entrega individual + sueltos) */}
                        {currentTab === 'objetos' && (blockItems.length > 0 || blockContainers.length > 0) && (() => {
                          const groupedIds = new Set();
                          const usedContainerResIds = new Set();
                          blockContainers.forEach(c => {
                            (c.itemIds || []).forEach(id => groupedIds.add(id));
                            if (c.containerResourceId) usedContainerResIds.add(c.containerResourceId);
                          });
                          const looseItems = blockItems.filter(it => !groupedIds.has(it.id) && !usedContainerResIds.has(it.id));

                          return (
                            <div className="space-y-1.5">
                              {/* Contenedores agrupados */}
                              {blockContainers.map(ctr => {
                                const contained = (ctr.itemIds || [])
                                  .map(id => blockItems.find(it => it.id === id) || moduleResources.find(r => r.id === id))
                                  .filter(Boolean);
                                const placedPin = placedContainerPinMap.get(ctr.id) || null;
                                const isPlaced = Boolean(placedPin);
                                return (
                                  <div
                                    key={ctr.id}
                                    className="rounded-lg bg-[#1d130a] border border-[#d4a84b]/40 overflow-hidden"
                                  >
                                    <div className="px-2 py-1.5 bg-[#2a1c10] border-b border-[#8b6914]/30 flex items-center justify-between gap-1.5">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <i className="ph-bold ph-package text-[#f59e0b] text-xs flex-shrink-0"></i>
                                        <span className="text-[11px] font-bold text-[#fde68a] truncate">
                                          {ctr.title || 'Contenedor'}
                                        </span>
                                        <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-[#3d2512] text-[#c9a96e] flex-shrink-0">
                                          {contained.length}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        {onPlaceContainerPin && (
                                          <button
                                            type="button"
                                            onClick={() => onPlaceContainerPin(ctr, contained)}
                                            className={`px-2 py-0.5 rounded-md text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                                              isPlaced
                                                ? 'bg-[#1a5c2a]/35 text-[#86efac] border-[#4ade80]/45'
                                                : 'bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/45'
                                            }`}
                                            title={isPlaced ? 'Contenedor colocado en el mapa (clic para abrir su contenido)' : 'Colocar este contenedor con todos sus objetos en el mapa'}
                                          >
                                            <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                            <span>{isPlaced ? 'En mapa' : 'Colocar'}</span>
                                          </button>
                                        )}
                                        {isPlaced && onRemoveContainerPin && (
                                          <button
                                            type="button"
                                            onClick={() => onRemoveContainerPin(ctr.id)}
                                            className="p-0.5 text-[#a08060] hover:text-[#fca5a5]"
                                            title="Quitar contenedor del mapa"
                                          >
                                            <i className="ph-bold ph-x text-[10px]"></i>
                                          </button>
                                        )}
                                      </div>
                                    </div>

                                    {contained.length > 0 && (
                                      <div className="p-1.5 space-y-1">
                                        {contained.map(it => {
                                          const deliveredTo = placedPin?.deliveredItems?.[it.id] || '';
                                          return (
                                            <div
                                              key={it.id}
                                              className="px-2 py-1 rounded bg-[#22160c] border border-[#8b6914]/25 flex items-center justify-between gap-1.5"
                                            >
                                              <button
                                                type="button"
                                                onClick={() => onOpenResourcePreview?.(it)}
                                                className="min-w-0 flex-1 text-left inline-flex items-center gap-1.5 hover:text-[#f2c96d]"
                                              >
                                                <span className="w-4 h-4 rounded bg-[#140d07] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                                  <ItemRpgIcon item={it} size={11} />
                                                </span>
                                                <span className={`text-[10.5px] font-semibold truncate ${deliveredTo ? 'text-[#86efac]' : 'text-[#f2e0b6]'}`}>
                                                  {it.title || 'Objeto'}
                                                </span>
                                              </button>
                                              {deliveredTo ? (
                                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#14532d]/60 text-[#dcfce7] border border-[#4ade80]/40 flex-shrink-0 truncate max-w-[110px]">
                                                  → {deliveredTo}
                                                </span>
                                              ) : onGiveBlockItem ? (
                                                <button
                                                  type="button"
                                                  onClick={() => onGiveBlockItem(it, '', placedPin?.id || '', it.id)}
                                                  className="px-1.5 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#1a5c2a] text-[#86efac] border border-[#4ade80]/35 text-[9px] font-bold inline-flex items-center gap-1 flex-shrink-0 transition-colors"
                                                  title="Entregar este objeto individualmente a un jugador o al grupo"
                                                >
                                                  <i className="ph-bold ph-gift text-[10px]"></i>
                                                  <span>Dar</span>
                                                </button>
                                              ) : null}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Objetos sueltos */}
                              {looseItems.map(it => {
                                const isPlaced = placedResourceIds.has(it.id);
                                return (
                                  <div
                                    key={it.id}
                                    className="px-2 py-1.5 rounded-lg bg-[#22160c] border border-[#8b6914]/30 flex items-center justify-between gap-1.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => onOpenResourcePreview?.(it)}
                                      className="min-w-0 flex-1 text-left inline-flex items-center gap-2 hover:text-[#f2c96d] transition-colors"
                                      title="Ver detalle del objeto"
                                    >
                                      <span className="w-5 h-5 rounded bg-[#140d07] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                                        <ItemRpgIcon item={it} size={13} />
                                      </span>
                                      <span className="text-[11px] font-semibold text-[#f2e0b6] truncate">
                                        {it.title || 'Objeto'}
                                      </span>
                                    </button>
                                    <div className="flex items-center gap-1 flex-shrink-0">
                                      {onGiveBlockItem && (
                                        <button
                                          type="button"
                                          onClick={() => onGiveBlockItem(it)}
                                          className="p-1 rounded-md bg-[#2c1a0e] hover:bg-[#1a5c2a] text-[#86efac] border border-[#4ade80]/35 transition-colors"
                                          title="Entregar este objeto encontrado a un jugador"
                                        >
                                          <i className="ph-bold ph-gift text-[11px]"></i>
                                        </button>
                                      )}
                                      {onPlaceResourcePin && (
                                        <button
                                          type="button"
                                          onClick={() => onPlaceResourcePin(it)}
                                          className={`px-2 py-1 rounded-md text-[9.5px] font-bold border transition-colors inline-flex items-center gap-1 ${
                                            isPlaced
                                              ? 'bg-[#1a5c2a]/35 text-[#86efac] border-[#4ade80]/45'
                                              : 'bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/45'
                                          }`}
                                          title={isPlaced ? 'Objeto colocado en el mapa (clic para abrir)' : 'Colocar este objeto como marcador en la escena'}
                                        >
                                          <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-plus'} text-[10px]`}></i>
                                          <span>{isPlaced ? 'En mapa' : 'Colocar'}</span>
                                        </button>
                                      )}
                                      {isPlaced && onRemoveResourcePin && (
                                        <button
                                          type="button"
                                          onClick={() => onRemoveResourcePin(it.id)}
                                          className="p-1 rounded-md text-[#a08060] hover:text-[#fca5a5] transition-colors"
                                          title="Quitar marcador de la escena"
                                        >
                                          <i className="ph-bold ph-x text-[10px]"></i>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}

                        {/* TAB: PRUEBAS / CDs (áreas en el mapa: círculo, cuadrado o forma libre — nunca entregables) */}
                        {currentTab === 'pruebas' && blockChecks.length > 0 && (
                          <div className="space-y-1.5">
                            {blockChecks.map(ch => {
                              const placedZone = placedCheckZoneMap.get(ch.id) || null;
                              const isDrawingThis = drawingCheckZone?.check?.id === ch.id;
                              return (
                                <div
                                  key={ch.id}
                                  className={`px-2 py-1.5 rounded-lg border space-y-1.5 ${
                                    isDrawingThis
                                      ? 'bg-[#0c4a6e]/45 border-[#38bdf8]'
                                      : 'bg-[#22160c] border-[#38bdf8]/35'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[11px] font-bold text-[#7dd3fc] flex items-center gap-1.5">
                                        <i className="ph-bold ph-dice-twenty text-xs flex-shrink-0"></i>
                                        <span className="truncate">{ch.skill} · CD {ch.dc}</span>
                                      </div>
                                      {ch.note && (
                                        <p className="text-[10px] text-[#bae6fd]/90 leading-snug mt-0.5">
                                          {ch.note}
                                        </p>
                                      )}
                                    </div>
                                    {placedZone && (
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => onFocusCheckZone?.(placedZone)}
                                          className="px-2 py-0.5 rounded-md bg-[#1a5c2a]/35 text-[#86efac] border border-[#4ade80]/45 text-[9.5px] font-bold inline-flex items-center gap-1"
                                          title="Ver opciones de esta zona en el mapa"
                                        >
                                          <i className="ph-bold ph-check text-[10px]"></i>
                                          <span>En mapa</span>
                                        </button>
                                        {onRemoveCheckZone && (
                                          <button
                                            type="button"
                                            onClick={() => onRemoveCheckZone(placedZone.id)}
                                            className="p-0.5 text-[#a08060] hover:text-[#fca5a5]"
                                            title="Quitar zona de prueba del mapa"
                                          >
                                            <i className="ph-bold ph-x text-[10px]"></i>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {onStartDrawCheckZone && (
                                    <div className="flex items-center gap-1 pt-0.5">
                                      <span className="text-[9px] text-[#a08060] mr-0.5">
                                        {placedZone ? 'Redibujar:' : 'Dibujar área:'}
                                      </span>
                                      {[
                                        { id: 'circle', label: 'Círculo', icon: 'ph-circle-dashed' },
                                        { id: 'rect', label: 'Cuadrado', icon: 'ph-square' },
                                        { id: 'freehand', label: 'Libre', icon: 'ph-scribble-loop' },
                                      ].map(sh => (
                                        <button
                                          key={sh.id}
                                          type="button"
                                          onClick={() => onStartDrawCheckZone(ch, sh.id, placedZone?.id || null)}
                                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                                            isDrawingThis && drawingCheckZone?.shape === sh.id
                                              ? 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]'
                                              : 'bg-[#140d07] hover:bg-[#0c4a6e]/60 text-[#bae6fd] border-[#38bdf8]/35'
                                          }`}
                                          title={`Dibujar zona (${sh.label}) en el mapa para esta prueba`}
                                        >
                                          <i className={`ph-bold ${sh.icon} text-[10px]`}></i>
                                          <span>{sh.label}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* TAB: PELIGROS Y COMBATE */}
                        {currentTab === 'peligros' && hazardAndCombatCount > 0 && (
                          <div className="space-y-1.5">
                            {blockHazards.map(hz => {
                              const placedZone = placedHazardZoneMap.get(hz.id) || null;
                              const isDrawingThis = drawingCheckZone?.zoneType === 'hazard' && drawingCheckZone?.hazard?.id === hz.id;
                              return (
                                <div
                                  key={hz.id}
                                  className={`px-2 py-1.5 rounded-lg border space-y-1.5 ${
                                    isDrawingThis
                                      ? 'bg-[#450a0a]/70 border-[#ef4444]'
                                      : 'bg-[#2a1212] border-[#ef4444]/40'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => onOpenResourcePreview?.(hz)}
                                      className="min-w-0 flex-1 text-left space-y-0.5 hover:opacity-90"
                                    >
                                      <div className="text-[11px] font-bold text-[#fca5a5] truncate flex items-center gap-1.5">
                                        <i className="ph-bold ph-warning-octagon text-[#f87171] text-xs flex-shrink-0"></i>
                                        <span className="truncate">{hz.title || 'Peligro / Trampa'}</span>
                                      </div>
                                      {(hz.detectDc || hz.disarmDc || hz.damageOrEffect) && (
                                        <div className="text-[9.5px] text-[#fecaca]/90 flex flex-wrap gap-x-2 pl-4">
                                          {hz.detectDc && <span>Detectar CD {hz.detectDc}</span>}
                                          {hz.disarmDc && <span>Desarme/Salv. {hz.disarmDc}</span>}
                                          {hz.damageOrEffect && <span>{hz.damageOrEffect}</span>}
                                        </div>
                                      )}
                                    </button>
                                    {placedZone && (
                                      <div className="flex items-center gap-1 flex-shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => onFocusCheckZone?.(placedZone)}
                                          className="px-2 py-0.5 rounded-md bg-[#1a5c2a]/35 text-[#86efac] border border-[#4ade80]/45 text-[9.5px] font-bold inline-flex items-center gap-1"
                                          title="Ver opciones de este peligro en el mapa"
                                        >
                                          <i className="ph-bold ph-check text-[10px]"></i>
                                          <span>En mapa</span>
                                        </button>
                                        {onRemoveCheckZone && (
                                          <button
                                            type="button"
                                            onClick={() => onRemoveCheckZone(placedZone.id)}
                                            className="p-0.5 text-[#a08060] hover:text-[#fca5a5]"
                                            title="Quitar zona de peligro del mapa"
                                          >
                                            <i className="ph-bold ph-x text-[10px]"></i>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {onStartDrawHazardZone && (
                                    <div className="flex items-center gap-1 pt-0.5">
                                      <span className="text-[9px] text-[#fca5a5]/75 mr-0.5">
                                        {placedZone ? 'Redibujar:' : 'Dibujar área:'}
                                      </span>
                                      {[
                                        { id: 'circle', label: 'Círculo', icon: 'ph-circle-dashed' },
                                        { id: 'rect', label: 'Cuadrado', icon: 'ph-square' },
                                        { id: 'freehand', label: 'Libre', icon: 'ph-scribble-loop' },
                                      ].map(sh => (
                                        <button
                                          key={sh.id}
                                          type="button"
                                          onClick={() => onStartDrawHazardZone(hz, sh.id, placedZone?.id || null)}
                                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                                            isDrawingThis && drawingCheckZone?.shape === sh.id
                                              ? 'bg-[#ef4444] text-white border-[#fca5a5]'
                                              : 'bg-[#140d07] hover:bg-[#450a0a]/70 text-[#fecaca] border-[#ef4444]/40'
                                          }`}
                                          title={`Dibujar zona (${sh.label}) en el mapa para este peligro`}
                                        >
                                          <i className={`ph-bold ${sh.icon} text-[10px]`}></i>
                                          <span>{sh.label}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {blockMonsters.map(m => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => onOpenResourcePreview?.(m)}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#22160c] hover:bg-[#3d2512] border border-[#ef4444]/35 text-[10.5px] text-[#fecaca] flex items-center justify-between gap-2"
                              >
                                <span className="inline-flex items-center gap-1.5 truncate font-semibold">
                                  <i className={`ph-bold ${m.type === 'monster' ? 'ph-skull' : 'ph-swords'} text-[#f87171] text-xs`}></i>
                                  <span className="truncate">{m.title || 'Encuentro'}</span>
                                </span>
                                {m.cr && <span className="text-[9.5px] opacity-80 flex-shrink-0">VD {m.cr}</span>}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* TAB: GUION (Leer en voz alta, CDs, Salidas y Notas) */}
                        {currentTab === 'guion' && hasGuion && (
                          <div className="space-y-2">
                            {(block.readAloud || '').trim() && (
                              <div className="p-2 rounded-lg bg-[#2a1c10] border border-[#d4a84b]/40 border-l-4 border-l-[#d4a84b] space-y-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[8.5px] uppercase font-bold text-[#f2c96d] flex items-center gap-1">
                                    <i className="ph-bold ph-megaphone"></i>
                                    Leer en voz alta
                                  </span>
                                  {onSendReadAloud && (
                                    <button
                                      type="button"
                                      onClick={() => onSendReadAloud(block)}
                                      className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#234d8c] text-[#e0f2fe] flex items-center gap-1"
                                    >
                                      <i className="ph-bold ph-paper-plane-tilt text-[9px]"></i>
                                      <span>Al Chat</span>
                                    </button>
                                  )}
                                </div>
                                <p className="text-[10.5px] italic text-[#f2e0b6] whitespace-pre-wrap leading-snug">
                                  {block.readAloud}
                                </p>
                              </div>
                            )}

                            {(block.connectedSceneIds || []).length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {(block.connectedSceneIds || []).map(targetId => {
                                  const tIdx = sessionBlocks.findIndex(x => x.id === targetId);
                                  const targetBlock = sessionBlocks[tIdx];
                                  if (!targetBlock) return null;
                                  return (
                                    <button
                                      key={targetId}
                                      type="button"
                                      onClick={() => onActivateSceneBlock?.(targetBlock)}
                                      className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#3d2512] hover:bg-[#5c3317] border border-[#d4a84b]/45 text-[#f2c96d] inline-flex items-center gap-1 transition-colors"
                                    >
                                      <i className="ph-bold ph-arrow-right text-[9px]"></i>
                                      <span>#{tIdx + 1} {targetBlock.title || `Bloque ${tIdx + 1}`}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {editingNotesBlockId === block.id ? (
                              <div className="p-2 rounded-lg bg-[#22160c] border border-[#d4a84b]/60 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[8.5px] uppercase font-bold text-[#f2c96d]">
                                    Editando notas (Solo DM)
                                  </span>
                                </div>
                                <textarea
                                  value={notesDraft}
                                  onChange={e => setNotesDraft(e.target.value)}
                                  rows={4}
                                  autoFocus
                                  placeholder="Anota decisiones, nombres improvisados, secretos..."
                                  className="w-full bg-[#140d07] border border-[#8b6914]/45 rounded-md p-1.5 text-[10.5px] text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b] resize-y leading-snug"
                                />
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingNotesBlockId(null)}
                                    className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] text-[#c9a96e] text-[9.5px] font-bold"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateBlockNotes?.(block.id, notesDraft);
                                      setEditingNotesBlockId(null);
                                    }}
                                    className="px-2.5 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#237a38] text-white text-[9.5px] font-bold"
                                  >
                                    Guardar
                                  </button>
                                </div>
                              </div>
                            ) : (block.notes || '').trim() ? (
                              <div className="p-2 rounded-lg bg-[#22160c]/85 border border-[#8b6914]/30 text-[10.5px] text-[#e2cfa9] whitespace-pre-wrap">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <span className="text-[8.5px] uppercase font-bold text-[#d4a84b]">
                                    Notas (Solo DM)
                                  </span>
                                  {onUpdateBlockNotes && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNotesDraft(block.notes || '');
                                        setEditingNotesBlockId(block.id);
                                      }}
                                      className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#3d2512] hover:bg-[#5c3317] text-[#f2d08b] inline-flex items-center gap-0.5"
                                    >
                                      <i className="ph-bold ph-pencil-simple text-[9px]"></i>
                                      <span>Editar</span>
                                    </button>
                                  )}
                                </div>
                                {block.notes}
                              </div>
                            ) : onUpdateBlockNotes ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotesDraft('');
                                  setEditingNotesBlockId(block.id);
                                }}
                                className="w-full py-1.5 px-2 rounded-lg border border-dashed border-[#8b6914]/45 hover:border-[#d4a84b] bg-[#22160c]/50 hover:bg-[#2a1c10] text-[10px] font-bold text-[#c9a96e] hover:text-[#f2e0b6] transition-colors inline-flex items-center justify-center gap-1"
                              >
                                <i className="ph-bold ph-note-pencil text-xs"></i>
                                <span>+ Añadir nota en vivo (Solo DM)</span>
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
            {recurringMaps.length > 0 && (
              <div className="pt-2 mt-1 border-t border-[#8b6914]/30 space-y-1.5">
                <button
                  type="button"
                  onClick={() => setRecurringOpen(v => !v)}
                  className="w-full flex items-center justify-between gap-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300/90 hover:text-emerald-200"
                >
                  <span className="flex items-center gap-1">
                    <i className="ph-fill ph-push-pin text-[11px]"></i>
                    <span>Mapas recurrentes del módulo ({recurringMaps.length})</span>
                  </span>
                  <i className={`ph-bold ${recurringOpen ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                </button>
                {recurringOpen && recurringMaps.map(renderMapCard)}
              </div>
            )}
          </>
          )
        ) : filteredMaps.length === 0 ? (
          <div className="py-10 text-center px-3">
            <i className="ph-bold ph-map-trifold text-2xl text-[#8b6914]/50 mb-1.5 block"></i>
            <p className="text-xs text-[#c9a96e]">
              {mapsToDisplay.length === 0
                ? 'No hay mapas en tu Módulo todavía.'
                : 'No se encontraron escenas con ese nombre.'}
            </p>
            {mapsToDisplay.length === 0 && (
              <p className="text-[10px] text-[#8b6914] mt-1">
                Ve a Módulos &gt; Recursos y crea un Mapa / Plano para que aparezca aquí.
              </p>
            )}
          </div>
        ) : (() => {
          const inSession = selectedModuleSession ? filteredMaps.filter(m => sessionMapIds.has(m.id)) : [];
          const inSessionSet = new Set(inSession.map(m => m.id));
          const recurring = filteredMaps.filter(m => !inSessionSet.has(m.id) && (Boolean(m.pinnedToModule) || (hubMapId && m.id === hubMapId)));
          const recurringSet = new Set(recurring.map(m => m.id));
          const restActiveMod = filteredMaps.filter(m => !inSessionSet.has(m.id) && !recurringSet.has(m.id) && (activeModMapIds.has(m.id) || !groupedMaps));
          const restActiveSet = new Set(restActiveMod.map(m => m.id));
          const otherMods = filteredMaps.filter(m => !inSessionSet.has(m.id) && !recurringSet.has(m.id) && !restActiveSet.has(m.id));

          const sections = [
            { id: 'session', label: 'En esta sesión', icon: 'ph-calendar-check', color: 'text-amber-300', items: inSession },
            { id: 'recurring', label: 'Recurrentes del módulo', icon: 'ph-push-pin', color: 'text-emerald-300', items: recurring },
            { id: 'module', label: 'Otros del módulo', icon: 'ph-books', color: 'text-[#c9a96e]', items: restActiveMod },
            { id: 'other', label: 'Otros módulos', icon: 'ph-folder', color: 'text-[#a08060]', items: otherMods },
          ].filter(s => s.items.length > 0);

          if (sections.length <= 1) {
            return filteredMaps.map(renderMapCard);
          }

          return sections.map(sec => (
            <div key={sec.id} className="space-y-1.5">
              <div className={`flex items-center gap-1.5 px-1 pt-1 text-[9.5px] font-bold uppercase tracking-wider ${sec.color}`}>
                <i className={`ph-bold ${sec.icon} text-[11px]`}></i>
                <span>{sec.label}</span>
                <span className="opacity-70">({sec.items.length})</span>
              </div>
              {sec.items.map(renderMapCard)}
            </div>
          ));
        })()}
      </div>

      {/* Legend footer */}
      <div className="px-3 py-2 border-t border-[#8b6914]/25 bg-[#140d07]/80 text-[9.5px] text-[#a08060] flex items-center justify-between gap-2 flex-shrink-0">
        <span><strong className="text-[#f87171]">DM</strong> = Tu vista</span>
        <span><i className="ph-bold ph-users-three text-[#f87171]"></i> = Vista jugadores</span>
      </div>
    </div>
  );
}

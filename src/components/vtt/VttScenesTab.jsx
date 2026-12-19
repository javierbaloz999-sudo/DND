import { useState } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { getCreatureForSaleItems } from '../../utils/merchantInventory.js';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';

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
  onPlaceCreature = null,
  hubMapId = null,
  onToggleHubMap = null,
  players = [],
  playerLocations = {},
}) {
  const [search, setSearch] = useState('');
  const [showAllMapsFallback, setShowAllMapsFallback] = useState(false);
  const [openMerchantId, setOpenMerchantId] = useState(null);
  const [recurringOpen, setRecurringOpen] = useState(true);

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

  const lookupMapPool = allModuleMaps.length ? allModuleMaps : allMaps;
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
                      className="min-w-0 flex-1 text-left"
                    >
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

                  {/* Expanded quick-access panel when this block is active */}
                  {isDmActive && (
                    <div className="px-2.5 pb-2.5 pt-2 border-t border-[#8b6914]/30 bg-[#140d07]/60 space-y-2">
                      {/* 1-Click Full Scene Trigger (Map + Music Mood + Place Block NPCs) */}
                      {(block.mood || blockCreatures.length > 0) && onLaunchFullSceneBlock && (
                        <button
                          type="button"
                          onClick={() => onLaunchFullSceneBlock(block, primaryMap)}
                          className="w-full py-1.5 px-2.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] border border-[#4ade80]/40 text-[#dcfce7] text-[10.5px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                          title="Carga el mapa, activa el ambiente musical del bloque y coloca las peanas de sus personajes en el tablero"
                        >
                          <i className="ph-bold ph-play-circle text-sm text-[#86efac]"></i>
                          <span>
                            Lanzar escena completa
                            {block.mood ? ' (Mapa + Música + Peanas)' : ' (Mapa + Peanas)'}
                          </span>
                        </button>
                      )}

                      {/* Read-Aloud Narrative Box */}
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

                      {/* Skill Checks / CDs */}
                      {(block.checks || []).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#93c5fd] tracking-wider">
                            Pruebas / CDs
                          </div>
                          <div className="flex flex-col gap-1">
                            {(block.checks || []).map(ch => (
                              <div
                                key={ch.id}
                                className="px-2 py-1 rounded-md bg-[#0c4a6e]/30 border border-[#38bdf8]/35 text-[10px] text-[#e0f2fe]"
                              >
                                <strong className="text-[#7dd3fc]">{ch.skill} CD {ch.dc}</strong>
                                {ch.note && <span className="text-[#bae6fd]"> · {ch.note}</span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Extra maps in this block */}
                      {blockMaps.length > 1 && (
                        <div className="flex flex-wrap gap-1">
                          {blockMaps.map(m => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onSelectDmMap?.(m.id)}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                m.id === selectedMapId
                                  ? 'bg-[#d4a84b] text-[#1a0e05] border-[#d4a84b]'
                                  : 'bg-[#22160c] text-[#c9a96e] border-[#8b6914]/40 hover:text-white'
                              }`}
                            >
                              <i className="ph-bold ph-map-trifold mr-1"></i>
                              {m.title}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Characters in this block */}
                      {blockCreatures.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#d4a84b] tracking-wider">
                            Personajes en escena
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {blockCreatures.map(c => {
                              const isPlaced = Boolean(placements?.[c.id]);
                              const initials = (c.name || '?').slice(0, 2).toUpperCase();
                              const stock = c.isMerchant ? getCreatureForSaleItems(c) : [];
                              const isShopOpen = openMerchantId === `${block.id}_${c.id}`;
                              return (
                                <div key={c.id} className="inline-flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onPlaceCreature?.(c.id)}
                                    className={`inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                                      isPlaced
                                        ? 'bg-[#1a5c2a]/35 text-[#86efac] border-[#4ade80]/45'
                                        : 'bg-[#22160c] hover:bg-[#3d2512] text-[#f2e0b6] border-[#8b6914]/40'
                                    }`}
                                    title={isPlaced ? 'Ya está en el mapa (clic para recolocar)' : 'Colocar peana en el mapa'}
                                  >
                                    {c.token ? (
                                      <TokenAvatar
                                        token={c.token}
                                        tokenFrame={c.tokenFrame}
                                        tokenMode={c.tokenMode}
                                        creatureType={c.type}
                                        name={c.name}
                                        size="xxs"
                                      />
                                    ) : (
                                      <span className="w-4 h-4 rounded-full bg-[#3d2512] text-[#f2c96d] text-[8px] inline-flex items-center justify-center">
                                        {initials}
                                      </span>
                                    )}
                                    <span>{c.name}</span>
                                    <i className={`ph-bold ${isPlaced ? 'ph-check' : 'ph-plus'} text-[9px]`}></i>
                                  </button>
                                  {c.isMerchant && stock.length > 0 && onGiveBlockItem && (
                                    <button
                                      type="button"
                                      onClick={() => setOpenMerchantId(isShopOpen ? null : `${block.id}_${c.id}`)}
                                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border transition-colors inline-flex items-center gap-0.5 ${
                                        isShopOpen
                                          ? 'bg-[#d4a84b] text-[#1a0e05] border-[#d4a84b]'
                                          : 'bg-[#2a1d0c] hover:bg-[#3d2512] text-[#f2d08b] border-[#d4a84b]/45'
                                      }`}
                                      title={`Abrir tienda de ${c.name}`}
                                    >
                                      <i className="ph-bold ph-storefront text-[9px]"></i>
                                      <span>{stock.length}</span>
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {blockCreatures.map(c => {
                            if (openMerchantId !== `${block.id}_${c.id}` || !c.isMerchant) return null;
                            const stock = getCreatureForSaleItems(c);
                            return (
                              <div key={`vtt_shop_${c.id}`} className="mt-1.5 p-2 rounded-lg bg-[#140d07] border border-[#d4a84b]/40 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="text-[9.5px] font-bold uppercase text-[#d4a84b] flex items-center gap-1">
                                    <i className="ph-bold ph-storefront"></i>
                                    <span>Tienda de {c.name}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: c.id } }))}
                                    className="px-1.5 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#c9a227]/50 text-[9px] font-bold flex items-center gap-1"
                                  >
                                    <i className="ph-fill ph-storefront text-[10px]"></i>
                                    <span>Vista gráfica</span>
                                  </button>
                                </div>
                                {c.haggleNote && (
                                  <p className="text-[9.5px] italic text-[#c9a96e]">{c.haggleNote}</p>
                                )}
                                <div className="flex flex-col gap-1">
                                  {stock.map(it => (
                                    <div key={it.id} className="px-2 py-1 rounded bg-[#22160c] border border-[#8b6914]/35 flex items-center justify-between gap-1.5 text-[10px]">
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
                                        Vender / Regatear
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Hazards & Traps (DMG 2024) */}
                      {blockHazards.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#fca5a5] tracking-wider flex items-center gap-1">
                            <i className="ph-bold ph-warning-octagon"></i>
                            <span>Peligros y Trampas</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            {blockHazards.map(hz => (
                              <button
                                key={hz.id}
                                type="button"
                                onClick={() => onOpenResourcePreview?.(hz)}
                                className="w-full text-left px-2 py-1.5 rounded-lg bg-[#2a1212] hover:bg-[#3d1818] border border-[#ef4444]/40 text-[10px] text-[#fecaca] space-y-0.5"
                              >
                                <div className="font-bold truncate">{hz.title || 'Peligro / Trampa'}</div>
                                <div className="text-[9px] text-[#fca5a5] flex flex-wrap gap-x-2">
                                  {hz.detectDc && <span>Detectar CD {hz.detectDc}</span>}
                                  {hz.disarmDc && <span>Desarme/Salv. {hz.disarmDc}</span>}
                                  {hz.damageOrEffect && <span>{hz.damageOrEffect}</span>}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Descriptions / Notes */}
                      {blockDescriptions.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#93c5fd] tracking-wider">
                            Descripciones y Pistas
                          </div>
                          <div className="flex flex-col gap-1">
                            {blockDescriptions.map(d => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => onOpenResourcePreview?.(d)}
                                className="w-full text-left px-2 py-1 rounded-lg bg-[#22160c] hover:bg-[#3d2512] border border-[#8b6914]/35 text-[10.5px] text-[#f2e0b6] flex items-center justify-between gap-2"
                              >
                                <span className="truncate font-semibold">{d.title || 'Sin título'}</span>
                                <i className="ph-bold ph-paper-plane-tilt text-[#93c5fd] text-xs flex-shrink-0"></i>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Items / Menu / Shop with Give/Charge action */}
                      {blockItems.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#f2c96d] tracking-wider">
                            Objetos / Menú / Tienda
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {blockItems.map(it => (
                              <div
                                key={it.id}
                                className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-md bg-[#22160c] border border-[#8b6914]/35 text-[10px] text-[#f2e0b6]"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpenResourcePreview?.(it)}
                                  className="hover:text-[#f2c96d] inline-flex items-center gap-1"
                                >
                                  <span>{it.title || 'Objeto'}</span>
                                  {it.price && <span className="text-[#d4a84b] font-bold">{it.price}</span>}
                                </button>
                                {onGiveBlockItem && (
                                  <button
                                    type="button"
                                    onClick={() => onGiveBlockItem(it)}
                                    className="px-1 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#dcfce7] text-[9px]"
                                    title="Entregar o cobrar este ítem a un PJ"
                                  >
                                    <i className={`ph-bold ${it.price ? 'ph-coins' : 'ph-gift'}`}></i>
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Monsters & Encounters */}
                      {blockMonsters.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#fca5a5] tracking-wider">
                            Monstruos y Encuentros
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {blockMonsters.map(m => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => onOpenResourcePreview?.(m)}
                                className="text-[10px] px-2 py-0.5 rounded-md bg-[#7a1c1c]/25 hover:bg-[#7a1c1c]/45 border border-[#ef4444]/40 text-[#fecaca] inline-flex items-center gap-1"
                              >
                                <i className={`ph-bold ${m.type === 'monster' ? 'ph-skull' : 'ph-swords'} text-[10px]`}></i>
                                <span>{m.title || 'Sin título'}</span>
                                {m.cr && <span className="opacity-80">VD {m.cr}</span>}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Non-linear Connected Exits / Next Blocks */}
                      {(block.connectedSceneIds || []).length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[9px] uppercase font-bold text-[#c9a96e] tracking-wider">
                            Salidas / Caminos
                          </div>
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
                        </div>
                      )}

                      {/* DM Block Notes */}
                      {block.notes && (
                        <div className="p-2 rounded-lg bg-[#22160c]/85 border border-[#8b6914]/30 text-[10.5px] text-[#e2cfa9] whitespace-pre-wrap">
                          <div className="text-[8.5px] uppercase font-bold text-[#d4a84b] mb-0.5">
                            Notas del bloque (DM)
                          </div>
                          {block.notes}
                        </div>
                      )}
                    </div>
                  )}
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

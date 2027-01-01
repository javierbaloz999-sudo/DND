import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useModules } from '../../hooks/useModules.js';
import { shareResourceToSession } from '../../firebase/sessionService.js';
import { compressImageFile } from '../../utils/moduleImageStore.js';
import { buildSharedResourcePayload } from './ResourceShareBar.jsx';
import TokenAvatar from '../TokenAvatar.jsx';
import ModuleSessionsPanel from './ModuleSessionsPanel.jsx';
import ModuleResourcesPanel from './ModuleResourcesPanel.jsx';
import ModulePlayersPanel from './ModulePlayersPanel.jsx';

const AddCreatureModal = lazy(() => import('../AddCreatureModal.jsx'));
const CharacterCreatorModal = lazy(() => import('../CharacterCreatorModal.jsx'));

const ACTIVE_MODULE_KEY = 'dndTracker_ActiveModuleId';

const SUB_TABS = [
  { id: 'sessions',  label: 'Sesiones',  icon: 'ph-calendar-check' },
  { id: 'resources', label: 'Recursos',  icon: 'ph-map-trifold'    },
  { id: 'players',   label: 'Jugadores', icon: 'ph-users-three'    },
];

const COVER_PRESETS = [
  { id: 'tavern',  label: 'Ciudad / Taberna', src: '/themes/cover-tavern.jpg'  },
  { id: 'dungeon', label: 'Mazmorra',         src: '/themes/cover-dungeon.jpg' },
  { id: 'wilds',   label: 'Bosque Salvaje',   src: '/themes/cover-wilds.jpg'   },
  { id: 'castle',  label: 'Castillo',         src: '/themes/cover-castle.jpg'  },
];

function formatPlayersSubtitle(players = []) {
  if (!players.length) return 'Sin jugadores asignados';
  return players
    .map(p => (p.playerName ? `${p.name} (${p.playerName})` : p.name))
    .join(', ');
}

function pickInitialModule(modules) {
  if (!modules.length) return null;
  const savedId = localStorage.getItem(ACTIVE_MODULE_KEY);
  if (savedId) {
    const found = modules.find(m => m.id === savedId);
    if (found) return found;
  }
  return (
    modules.find(m => (m.players || []).length > 0 || (m.resources || []).length > 0) ||
    modules[0]
  );
}

export default function ModulesManager({
  combatPlayers = [],
  allCreatures = [],
  onCreateCombatPlayer,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onOpenTacticalMap = null,
  onLaunchEncounterToCombat = null,
  entityRosterView = null,
  onOpenShop = null,
  partyTreasury = null,
  onGiveItemToPlayer = null,
  onAddPartyItem = null,
  onSpendPartyCoins = null,
  onUpdateCreature = null,
  onRemoveCreature = null,
  onSendLogEntry = null,
  rollLog = [],
  onOpenPlayerSheet = null,
}) {
  const {
    modules,
    updateModule,
    addPlayerFromCombat,
    syncCombatPlayers,
    updateModulePlayer,
    removeModulePlayer,
    addResource,
    addResourceWithData,
    importNpcAsCharacter,
    updateResource,
    removeResource,
    setResourceLocalImage,
    clearResourceLocalImage,
    addSession,
    updateSession,
    removeSession,
    addScene,
    updateScene,
    removeScene,
    carryOverPendingScenes,
    toggleSceneResource,
    toggleSceneCreature,
    moveScene,
    toggleLinkedResource,
    toggleLinkedCreature,
  } = useModules();

  const [activeSubTab, setActiveSubTab] = useState('sessions');
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [showAddEntityModal, setShowAddEntityModal] = useState(false);
  const [showCharCreatorModal, setShowCharCreatorModal] = useState(false);
  const autoSyncedSessionRef = useRef(null);

  const activeModule = pickInitialModule(modules);

  const handleCreatedEntityOrPJ = (form) => {
    if (!onCreateCombatPlayer) return;
    const created = onCreateCombatPlayer(form);
    if (activeModule && Array.isArray(created)) {
      created.forEach(c => {
        if (c && c.type === 'player') {
          addPlayerFromCombat(activeModule.id, c);
        }
      });
    }
  };

  useEffect(() => {
    if (activeModule?.id) {
      localStorage.setItem(ACTIVE_MODULE_KEY, activeModule.id);
    }
    setSelectedSessionId(null);
  }, [activeModule?.id]);

  // Keep module players synced with combat/entity PJs (respecting explicit removals)
  const combatPlayersSig = combatPlayers
    .map(c => `${c.id}:${c.name || ''}:${c.characterClass || ''}:${c.characterLevel ?? c.level ?? ''}`)
    .join('|');

  useEffect(() => {
    if (!activeModule?.id) return;
    syncCombatPlayers(activeModule.id, combatPlayers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModule?.id, combatPlayersSig, syncCombatPlayers]);

  // Auto-resync previously shared resources when a live session becomes active
  useEffect(() => {
    if (!sessionActive || !sessionId || !activeModule) {
      autoSyncedSessionRef.current = null;
      return;
    }
    const activeIds = new Set(Object.keys(sessionPlayerUrls || {}));
    if (activeIds.size === 0) return;
    const syncKey = `${sessionId}:${activeModule.id}:${[...activeIds].sort().join(',')}`;
    if (autoSyncedSessionRef.current === syncKey) return;
    autoSyncedSessionRef.current = syncKey;

    (async () => {
      for (const res of activeModule.resources || []) {
        if (!res.sharedWith || res.sharedWith.length === 0) continue;
        try {
          const payload = await buildSharedResourcePayload(activeModule, res, res.sharedWith, activeIds);
          if (payload.targetCreatureIds.length > 0) {
            await shareResourceToSession(sessionId, payload);
          }
        } catch (err) {
          console.error('[modules] auto-resync error:', err);
        }
      }
    })();
  }, [sessionActive, sessionId, sessionPlayerUrls, activeModule]);

  const [coverPickerOpen, setCoverPickerOpen] = useState(false);
  const coverFileInputRef = useRef(null);

  if (!activeModule) return null;

  const activeCoverSrc = activeModule.coverTheme === 'custom' && activeModule.coverCustomUrl
    ? activeModule.coverCustomUrl
    : (COVER_PRESETS.find(c => c.id === activeModule.coverTheme) || COVER_PRESETS[0]).src;

  const handleUploadCustomCover = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { dataUrl } = await compressImageFile(file, { maxDimension: 1400, quality: 0.82 });
      updateModule(activeModule.id, { coverTheme: 'custom', coverCustomUrl: dataUrl });
      setCoverPickerOpen(false);
    } catch {
      // ignore invalid image
    }
  };

  return (
    <div className="flex-grow flex flex-col overflow-hidden rounded-xl border border-[#8b6914]/25 bg-[#f7efe0]/70 shadow-sm">
      <section className={`flex-1 overflow-y-auto custom-scrollbar ${activeSubTab === 'sessions' ? 'p-2.5 md:p-3' : 'p-4 md:p-5'}`}>
        <div className={`w-full flex flex-col ${activeSubTab === 'sessions' ? 'gap-2.5' : 'gap-4'}`}>
          {/* Illustrated Campaign Banner Header */}
          <div className={`ornate-frame relative rounded-2xl overflow-hidden border-2 border-[#8b6914]/55 shadow-lg bg-[#1c120a] flex flex-col justify-end ${activeSubTab === 'sessions' ? 'min-h-[80px]' : 'min-h-[146px]'}`}>
            <img
              src={activeCoverSrc}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(180deg, rgba(20,12,7,0.35) 0%, rgba(20,12,7,0.68) 52%, rgba(20,12,7,0.94) 100%)',
              }}
            />

            {/* Top-right cover picker button */}
            <div className="absolute top-3 right-3 z-20">
              <button
                type="button"
                onClick={() => setCoverPickerOpen(v => !v)}
                title="Cambiar ilustración de portada del módulo"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#140d07]/80 hover:bg-[#2c1a0e] border border-[#d4a84b]/55 text-[#f2d08b] text-[10.5px] font-bold backdrop-blur-md transition-colors shadow"
              >
                <i className="ph-bold ph-image text-xs"></i>
                <span>Portada</span>
              </button>

              {coverPickerOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[#18100a]/98 border-2 border-[#d4a84b]/65 shadow-2xl p-2 z-30 backdrop-blur-md space-y-2">
                  <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b] px-1">
                    Elegir portada de campaña
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {COVER_PRESETS.map(preset => {
                      const selected = (activeModule.coverTheme || 'tavern') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            updateModule(activeModule.id, { coverTheme: preset.id });
                            setCoverPickerOpen(false);
                          }}
                          className={`relative rounded-lg overflow-hidden border-2 h-14 text-left transition-all ${
                            selected ? 'border-[#f59e0b] ring-1 ring-[#fde68a]' : 'border-[#8b6914]/40 hover:border-[#d4a84b]'
                          }`}
                        >
                          <img src={preset.src} alt={preset.label} className="w-full h-full object-cover" />
                          <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[9px] font-bold text-[#f2e0b6] truncate">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => coverFileInputRef.current?.click()}
                    className="w-full py-1.5 px-2 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/45 text-[#f2d08b] text-[10.5px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <i className="ph-bold ph-upload-simple text-xs"></i>
                    <span>Subir imagen propia…</span>
                  </button>
                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadCustomCover}
                  />
                </div>
              )}
            </div>

            <div className="relative z-10 p-4 md:p-5 flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <input
                  type="text"
                  value={activeModule.name}
                  onChange={e => updateModule(activeModule.id, { name: e.target.value })}
                  placeholder="Nombre del módulo (ej. La Mina Perdida de Phandelver)..."
                  className="font-cinzel font-bold text-xl md:text-2xl text-[#f7ebd2] placeholder-[#c9a96e]/70 bg-transparent border-b border-[#d4a84b]/40 focus:outline-none focus:border-[#f2d08b] pb-0.5 w-full drop-shadow"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#e8d5b0]">
                  {(activeModule.players || []).length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('players')}
                      className="inline-flex items-center gap-1.5 text-[11px] text-[#f2d08b] hover:underline"
                    >
                      <i className="ph-bold ph-users-three"></i>
                      <span>Sin jugadores asignados (clic para añadir grupo)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('players')}
                      className="inline-flex flex-wrap items-center gap-1.5 group text-left"
                      title={`Grupo del módulo: ${formatPlayersSubtitle(activeModule.players)}`}
                    >
                      {(activeModule.players || []).map(p => {
                        const combatMatch = combatPlayers.find(c => c.id === p.combatCreatureId);
                        const initials = (p.name || '?').slice(0, 2).toUpperCase();
                        return (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-[#1a1109]/80 border border-[#d4a84b]/45 group-hover:border-[#f2d08b] transition-colors backdrop-blur-sm"
                          >
                            {combatMatch?.token ? (
                              <TokenAvatar
                                token={combatMatch.token}
                                tokenFrame={combatMatch.tokenFrame}
                                tokenMode={combatMatch.tokenMode}
                                creatureType="player"
                                name={p.name}
                                size="badge"
                              />
                            ) : (
                              <span className="w-5 h-5 rounded-full bg-[#1a3a6b] text-[#f2e0b6] text-[9px] font-bold inline-flex items-center justify-center flex-shrink-0">
                                {initials}
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-[#f2e0b6] leading-none">
                              {p.name}
                            </span>
                            {p.playerName && (
                              <span className="text-[10px] text-[#c9a96e] leading-none">
                                ({p.playerName})
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </button>
                  )}
                </div>
              </div>

              {/* Sub-navigation tabs */}
              <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                {SUB_TABS.map(tab => {
                  const count =
                    tab.id === 'sessions'
                      ? (activeModule.sessions || []).length
                      : tab.id === 'resources'
                      ? (activeModule.resources || []).filter(r => r.type !== 'character').length
                      : (activeModule.players || []).length;
                  const active = activeSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors border backdrop-blur-sm ${
                        active
                          ? 'bg-[#d4a84b] text-[#1a0e05] border-[#fde68a] shadow-md'
                          : 'bg-[#1a1109]/75 text-[#f2e0b6] border-[#d4a84b]/40 hover:bg-[#2c1a0e]/90'
                      }`}
                    >
                      <i className={`ph-bold ${tab.icon} text-sm`}></i>
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-[#1a0e05]/20 text-[#1a0e05]' : 'bg-[#d4a84b]/20 text-[#f2d08b]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Active sub-tab content */}
          {activeSubTab === 'sessions' && (
            <ModuleSessionsPanel
              module={activeModule}
              allCreatures={allCreatures}
              sessionActive={sessionActive}
              sessionId={sessionId}
              sessionPlayerUrls={sessionPlayerUrls}
              sessionSharedResources={sessionSharedResources}
              onUpdateResource={updateResource}
              onAddResource={addResource}
              onAddResourceWithData={addResourceWithData}
              onRemoveResource={removeResource}
              onSetLocalImage={setResourceLocalImage}
              onClearLocalImage={clearResourceLocalImage}
              onAddSession={addSession}
              onUpdateSession={updateSession}
              onRemoveSession={removeSession}
              onAddScene={addScene}
              onUpdateScene={updateScene}
              onRemoveScene={removeScene}
              onCarryOverPendingScenes={carryOverPendingScenes}
              onToggleSceneResource={toggleSceneResource}
              onToggleSceneCreature={toggleSceneCreature}
              onMoveScene={moveScene}
              onToggleLinkedResource={toggleLinkedResource}
              onToggleLinkedCreature={toggleLinkedCreature}
              selectedSessionId={selectedSessionId}
              onSelectSessionId={setSelectedSessionId}
              onOpenCreatureSheet={onOpenPlayerSheet}
              combatPlayers={combatPlayers}
              partyTreasury={partyTreasury}
              onGiveItemToPlayer={onGiveItemToPlayer}
              onAddPartyItem={onAddPartyItem}
              onSpendPartyCoins={onSpendPartyCoins}
              onUpdateCreature={onUpdateCreature}
              onSendLogEntry={onSendLogEntry}
              rollLog={rollLog}
              onOpenTacticalSession={(sessionObj, firstMap, sceneId = null) =>
                onOpenTacticalMap?.(firstMap || null, sessionObj?.id || null, sceneId || null)
              }
            />
          )}

          {activeSubTab === 'resources' && (
            <ModuleResourcesPanel
              module={activeModule}
              sessionActive={sessionActive}
              sessionId={sessionId}
              sessionPlayerUrls={sessionPlayerUrls}
              sessionSharedResources={sessionSharedResources}
              onAddResource={addResource}
              onAddResourceWithData={addResourceWithData}
              onAddSession={addSession}
              onImportNpc={importNpcAsCharacter}
              onUpdateResource={updateResource}
              onRemoveResource={removeResource}
              onSetLocalImage={setResourceLocalImage}
              onClearLocalImage={clearResourceLocalImage}
              onToggleLinkedResource={toggleLinkedResource}
              onToggleLinkedCreature={toggleLinkedCreature}
              selectedSessionId={selectedSessionId}
              onSelectSessionId={setSelectedSessionId}
              onOpenTacticalMap={onOpenTacticalMap}
              allModules={modules}
              onLaunchEncounterToCombat={onLaunchEncounterToCombat}
              entityRosterView={entityRosterView}
              onOpenShop={onOpenShop}
              onCreateCombatCreature={onCreateCombatPlayer}
              allCreatures={allCreatures}
              onOpenCreatureSheet={onOpenPlayerSheet}
              onRemoveCreature={onRemoveCreature}
              onOpenAddEntity={onCreateCombatPlayer ? () => setShowAddEntityModal(true) : null}
              onOpenCharCreator={onCreateCombatPlayer ? () => setShowCharCreatorModal(true) : null}
            />
          )}

          {activeSubTab === 'players' && (
            <ModulePlayersPanel
              module={activeModule}
              combatPlayers={combatPlayers}
              onAddFromCombat={addPlayerFromCombat}
              onCreateCombatPlayer={onCreateCombatPlayer}
              onUpdatePlayer={updateModulePlayer}
              onRemovePlayer={removeModulePlayer}
              onOpenPlayerSheet={onOpenPlayerSheet}
            />
          )}
        </div>
      </section>

      {showAddEntityModal && (
        <Suspense fallback={null}>
          <AddCreatureModal
            onAddCreature={handleCreatedEntityOrPJ}
            onClose={() => setShowAddEntityModal(false)}
          />
        </Suspense>
      )}

      {showCharCreatorModal && (
        <Suspense fallback={null}>
          <CharacterCreatorModal
            onCreateCreature={handleCreatedEntityOrPJ}
            onClose={() => setShowCharCreatorModal(false)}
            onSwitchToQuickForm={() => {
              setShowCharCreatorModal(false);
              setShowAddEntityModal(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

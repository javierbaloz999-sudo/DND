import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useModules } from '../../hooks/useModules.js';
import { shareResourceToSession } from '../../firebase/sessionService.js';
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
  onSendLogEntry = null,
  rollLog = [],
  onOpenPlayerSheet = null,
}) {
  const {
    modules,
    updateModule,
    addPlayerFromCombat,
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
  } = useModules();

  const [activeSubTab, setActiveSubTab] = useState('sessions');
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
  }, [activeModule?.id]);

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

  if (!activeModule) return null;

  return (
    <div className="flex-grow flex flex-col overflow-hidden rounded-xl border border-[#8b6914]/25 bg-[#f7efe0]/70 shadow-sm">
      <section className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-5">
        <div className="w-full flex flex-col gap-4">
          {/* Compact full-width Module header */}
          <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-3.5 md:p-4 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <input
                  type="text"
                  value={activeModule.name}
                  onChange={e => updateModule(activeModule.id, { name: e.target.value })}
                  placeholder="Nombre del módulo (ej. La Mina Perdida de Phandelver)..."
                  className="font-cinzel font-bold text-xl text-[#2c1a0e] bg-transparent border-b border-[#8b6914]/35 focus:outline-none focus:border-[#d4a84b] pb-0.5 w-full"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b4c2a]">
                  {(activeModule.players || []).length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('players')}
                      className="inline-flex items-center gap-1.5 text-[11px] text-[#8b6914] hover:underline"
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
                            className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full bg-[#faf4e8] border border-[#8b6914]/30 group-hover:border-[#8b6914]/60 transition-colors"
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
                            <span className="text-[11px] font-semibold text-[#2c1a0e] leading-none">
                              {p.name}
                            </span>
                            {p.playerName && (
                              <span className="text-[10px] text-[#6b4c2a] leading-none">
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
                      className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors border ${
                        active
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/60 shadow-sm'
                          : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <i className={`ph-bold ${tab.icon} text-sm`}></i>
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          active ? 'bg-[#d4a84b]/25 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#6b4c2a]'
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
              onOpenCreatureSheet={onOpenPlayerSheet}
              combatPlayers={combatPlayers}
              partyTreasury={partyTreasury}
              onGiveItemToPlayer={onGiveItemToPlayer}
              onAddPartyItem={onAddPartyItem}
              onSpendPartyCoins={onSpendPartyCoins}
              onUpdateCreature={onUpdateCreature}
              onSendLogEntry={onSendLogEntry}
              rollLog={rollLog}
              onOpenTacticalSession={(sessionObj, firstMap) =>
                onOpenTacticalMap?.(firstMap || null, sessionObj?.id || null)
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
              onOpenTacticalMap={onOpenTacticalMap}
              allModules={modules}
              onLaunchEncounterToCombat={onLaunchEncounterToCombat}
              entityRosterView={entityRosterView}
              onOpenShop={onOpenShop}
              onCreateCombatCreature={onCreateCombatPlayer}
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

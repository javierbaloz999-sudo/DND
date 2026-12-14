import { useState, useEffect, useRef } from 'react';
import { useModules } from '../../hooks/useModules.js';
import { shareResourceToSession } from '../../firebase/sessionService.js';
import { buildSharedResourcePayload } from './ResourceShareBar.jsx';
import ModuleSessionsPanel from './ModuleSessionsPanel.jsx';
import ModuleResourcesPanel from './ModuleResourcesPanel.jsx';
import ModulePlayersPanel from './ModulePlayersPanel.jsx';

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
  onCreateCombatPlayer,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onOpenTacticalMap = null,
  onLaunchEncounterToCombat = null,
}) {
  const {
    modules,
    updateModule,
    addPlayerFromCombat,
    updateModulePlayer,
    removeModulePlayer,
    addResource,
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
    toggleLinkedResource,
  } = useModules();

  const [activeSubTab, setActiveSubTab] = useState('sessions');
  const autoSyncedSessionRef = useRef(null);

  const activeModule = pickInitialModule(modules);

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
              <div className="flex-1 min-w-0 flex flex-col gap-1">
                <input
                  type="text"
                  value={activeModule.name}
                  onChange={e => updateModule(activeModule.id, { name: e.target.value })}
                  placeholder="Nombre del módulo (ej. La Mina Perdida de Phandelver)..."
                  className="font-cinzel font-bold text-xl text-[#2c1a0e] bg-transparent border-b border-[#8b6914]/35 focus:outline-none focus:border-[#1a3a6b] pb-0.5 w-full"
                />
                <div className="flex items-center gap-1.5 text-xs text-[#6b4c2a]">
                  <i className="ph-bold ph-users-three text-[#8b6914] flex-shrink-0"></i>
                  <span className="truncate" title={formatPlayersSubtitle(activeModule.players)}>
                    {formatPlayersSubtitle(activeModule.players)}
                  </span>
                </div>
              </div>

              {/* Sub-navigation tabs */}
              <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                {SUB_TABS.map(tab => {
                  const count =
                    tab.id === 'sessions'
                      ? (activeModule.sessions || []).length
                      : tab.id === 'resources'
                      ? (activeModule.resources || []).length
                      : (activeModule.players || []).length;
                  const active = activeSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSubTab(tab.id)}
                      className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors ${
                        active
                          ? 'bg-[#2c1a0e] text-[#f2e0b6] shadow-sm'
                          : 'bg-[#faf4e8] text-[#6b4c2a] border border-[#8b6914]/25 hover:bg-[#e8d4a8]'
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
              sessionActive={sessionActive}
              sessionId={sessionId}
              sessionPlayerUrls={sessionPlayerUrls}
              sessionSharedResources={sessionSharedResources}
              onUpdateResource={updateResource}
              onAddSession={addSession}
              onUpdateSession={updateSession}
              onRemoveSession={removeSession}
              onAddScene={addScene}
              onUpdateScene={updateScene}
              onRemoveScene={removeScene}
              onToggleLinkedResource={toggleLinkedResource}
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
              onImportNpc={importNpcAsCharacter}
              onUpdateResource={updateResource}
              onRemoveResource={removeResource}
              onSetLocalImage={setResourceLocalImage}
              onClearLocalImage={clearResourceLocalImage}
              onToggleLinkedResource={toggleLinkedResource}
              onOpenTacticalMap={onOpenTacticalMap}
              allModules={modules}
              onLaunchEncounterToCombat={onLaunchEncounterToCombat}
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
            />
          )}
        </div>
      </section>
    </div>
  );
}

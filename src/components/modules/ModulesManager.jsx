import { useState, useRef, useEffect } from 'react';
import { useModules } from '../../hooks/useModules.js';
import { shareResourceToSession } from '../../firebase/sessionService.js';
import { buildSharedResourcePayload } from './ResourceShareBar.jsx';
import ModuleSessionsPanel from './ModuleSessionsPanel.jsx';
import ModuleResourcesPanel from './ModuleResourcesPanel.jsx';
import ModulePlayersPanel from './ModulePlayersPanel.jsx';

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

export default function ModulesManager({
  combatPlayers = [],
  onCreateCombatPlayer,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
}) {
  const {
    modules,
    addModule,
    updateModule,
    removeModule,
    addPlayerFromCombat,
    addManualPlayer,
    updateModulePlayer,
    removeModulePlayer,
    addResource,
    importNpcAsCharacter,
    updateResource,
    removeResource,
    setResourceLocalImage,
    clearResourceLocalImage,
    exportModule,
    importModule,
    addSession,
    updateSession,
    removeSession,
    addScene,
    updateScene,
    removeScene,
    toggleLinkedResource,
  } = useModules();

  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [activeSubTab, setActiveSubTab] = useState('sessions');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null); // { type: 'ok' | 'err', text: string }
  const [busyTransfer, setBusyTransfer] = useState(false);
  const importInputRef = useRef(null);
  const autoSyncedSessionRef = useRef(null);

  // Auto-resync previously shared resources when a live session becomes active
  useEffect(() => {
    if (!sessionActive || !sessionId) {
      autoSyncedSessionRef.current = null;
      return;
    }
    const activeIds = new Set(Object.keys(sessionPlayerUrls || {}));
    if (activeIds.size === 0) return;
    const syncKey = `${sessionId}:${[...activeIds].sort().join(',')}`;
    if (autoSyncedSessionRef.current === syncKey) return;
    autoSyncedSessionRef.current = syncKey;

    (async () => {
      for (const mod of modules) {
        for (const res of mod.resources || []) {
          if (!res.sharedWith || res.sharedWith.length === 0) continue;
          try {
            const payload = await buildSharedResourcePayload(mod, res, res.sharedWith, activeIds);
            if (payload.targetCreatureIds.length > 0) {
              await shareResourceToSession(sessionId, payload);
            }
          } catch (err) {
            console.error('[modules] auto-resync error:', err);
          }
        }
      }
    })();
  }, [sessionActive, sessionId, sessionPlayerUrls, modules]);

  const showNotice = (type, text) => {
    setStatusMsg({ type, text });
    setTimeout(() => {
      setStatusMsg(prev => (prev?.text === text ? null : prev));
    }, 5000);
  };

  const handleExportModule = async () => {
    if (!selectedModule || busyTransfer) return;
    setBusyTransfer(true);
    try {
      const res = await exportModule(selectedModule.id);
      showNotice(
        'ok',
        `Módulo "${res.name}" exportado con ${res.imageCount} ${res.imageCount === 1 ? 'imagen local' : 'imágenes locales'}.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'Error al exportar el módulo.');
    } finally {
      setBusyTransfer(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyTransfer(true);
    try {
      const res = await importModule(file);
      setSelectedModuleId(res.moduleId);
      setActiveSubTab('sessions');
      showNotice(
        'ok',
        `Módulo "${res.name}" importado con ${res.imageCount} ${res.imageCount === 1 ? 'imagen local' : 'imágenes locales'}.`
      );
    } catch (err) {
      showNotice('err', err?.message || 'No se pudo importar el archivo.');
    } finally {
      setBusyTransfer(false);
    }
  };

  const selectedModule =
    modules.find(m => m.id === selectedModuleId) || modules[0] || null;

  const handleCreateModule = () => {
    const id = addModule(`Módulo ${modules.length + 1}`);
    setSelectedModuleId(id);
    setActiveSubTab('sessions');
    setConfirmDeleteId(null);
  };

  const handleConfirmDelete = (id) => {
    removeModule(id);
    setConfirmDeleteId(null);
    if (selectedModuleId === id) setSelectedModuleId(null);
  };

  return (
    <div className="flex-grow flex flex-col lg:flex-row overflow-hidden rounded-xl border border-[#8b6914]/25 bg-[#f7efe0]/70 shadow-sm">
      {/* Left sidebar: Modules list */}
      <aside className="lg:w-64 flex-shrink-0 border-b lg:border-b-0 lg:border-r border-[#8b6914]/25 flex flex-col bg-[#f0e6cc]/80">
        <div className="flex items-center justify-between gap-1.5 px-3 py-3 border-b border-[#8b6914]/20">
          <h3 className="font-cinzel font-bold text-sm text-[#2c1a0e] flex items-center gap-1.5">
            <i className="ph-bold ph-books text-[#8b6914]"></i>
            Módulos
          </h3>
          <div className="flex items-center gap-1">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,.dndmod.json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={busyTransfer}
              onClick={() => importInputRef.current?.click()}
              className="text-[10px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 px-2 py-1 rounded transition-colors flex items-center gap-1"
              title="Importar módulo desde un archivo (.dndmod.json)"
            >
              <i className="ph-bold ph-upload-simple text-[10px]"></i>
              <span>Importar</span>
            </button>
            <button
              type="button"
              onClick={handleCreateModule}
              className="text-[10px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-2 py-1 rounded hover:bg-[#0f2548] transition-colors flex items-center gap-1"
            >
              <i className="ph-bold ph-plus text-[9px]"></i> Nuevo
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar max-h-48 lg:max-h-none">
          {modules.length === 0 ? (
            <p className="text-[11px] text-[#8b6914] italic text-center py-6 px-3">
              Aún no tienes módulos. Crea el primero para comenzar.
            </p>
          ) : (
            modules.map(mod => {
              const isSelected = selectedModule?.id === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => { setSelectedModuleId(mod.id); setConfirmDeleteId(null); }}
                  className={`w-full text-left px-3.5 py-3 border-b border-[#8b6914]/15 transition-colors ${
                    isSelected
                      ? 'bg-[#e8d4a8] border-l-4 border-l-[#8b6914]'
                      : 'hover:bg-[#e8d4a8]/50'
                  }`}
                >
                  <div className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                    {mod.name || 'Módulo sin nombre'}
                  </div>
                  <div className="text-[10px] text-[#6b4c2a] truncate mt-0.5 flex items-center gap-1" title={formatPlayersSubtitle(mod.players)}>
                    <i className="ph-bold ph-users-three text-[#8b6914] text-[10px] flex-shrink-0"></i>
                    <span className="truncate">{formatPlayersSubtitle(mod.players)}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-[9px] text-[#8b6914] mt-1.5">
                    <span title="Sesiones">
                      <i className="ph-bold ph-calendar-check mr-0.5"></i>
                      {(mod.sessions || []).length}
                    </span>
                    <span title="Recursos">
                      <i className="ph-bold ph-map-trifold mr-0.5"></i>
                      {(mod.resources || []).length}
                    </span>
                    <span title="Jugadores">
                      <i className="ph-bold ph-users-three mr-0.5"></i>
                      {(mod.players || []).length}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right workspace: Selected module */}
      <section className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6">
        {statusMsg && (
          <div
            className={`max-w-5xl mx-auto mb-3 px-3.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/35 text-[#1a5c2a]'
                : 'bg-[#7a1c1c]/10 border-[#7a1c1c]/35 text-[#7a1c1c]'
            }`}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <i className={`ph-bold ${statusMsg.type === 'ok' ? 'ph-check-circle' : 'ph-warning-circle'}`}></i>
              {statusMsg.text}
            </span>
            <button type="button" onClick={() => setStatusMsg(null)} className="opacity-70 hover:opacity-100">
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>
        )}

        {selectedModule ? (
          <div className="max-w-5xl mx-auto flex flex-col gap-5">
            {/* Module header */}
            <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <input
                    type="text"
                    value={selectedModule.name}
                    onChange={e => updateModule(selectedModule.id, { name: e.target.value })}
                    placeholder="Nombre del módulo (ej. La Mina Perdida de Phandelver)..."
                    className="font-cinzel font-bold text-xl text-[#2c1a0e] bg-transparent border-b border-[#8b6914]/35 focus:outline-none focus:border-[#1a3a6b] pb-0.5 w-full"
                  />
                  <div className="flex items-center gap-1.5 text-xs text-[#6b4c2a]">
                    <i className="ph-bold ph-users-three text-[#8b6914] flex-shrink-0"></i>
                    <span className="truncate" title={formatPlayersSubtitle(selectedModule.players)}>
                      {formatPlayersSubtitle(selectedModule.players)}
                    </span>
                  </div>
                </div>

                {/* Export & Delete module */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    disabled={busyTransfer}
                    onClick={handleExportModule}
                    className="text-[10px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#1a3a6b] border border-[#1a3a6b]/35 px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
                    title="Exportar módulo completo (con todas sus imágenes locales) para llevarlo a otra PC"
                  >
                    <i className={`ph-bold ${busyTransfer ? 'ph-spinner animate-spin' : 'ph-download-simple'} text-xs`}></i>
                    <span>Exportar</span>
                  </button>

                  {confirmDeleteId === selectedModule.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(selectedModule.id)}
                        className="text-[10px] font-bold bg-[#7a1c1c] text-[#faf4e8] px-2.5 py-1 rounded hover:bg-[#5e1414] transition-colors"
                      >
                        Confirmar borrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[10px] font-bold bg-[#faf4e8] text-[#6b4c2a] border border-[#8b6914]/30 px-2 py-1 rounded hover:bg-[#e8d4a8]"
                      >
                        Cancelar
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedModule.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1.5 rounded hover:bg-[#7a1c1c]/10"
                      title="Eliminar módulo"
                    >
                      <i className="ph-bold ph-trash text-base"></i>
                    </button>
                  )}
                </div>
              </div>

              {/* Sub-navigation tabs */}
              <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-3 border-t border-[#8b6914]/20">
                {SUB_TABS.map(tab => {
                  const count =
                    tab.id === 'sessions'
                      ? (selectedModule.sessions || []).length
                      : tab.id === 'resources'
                      ? (selectedModule.resources || []).length
                      : (selectedModule.players || []).length;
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

            {/* Active sub-tab content */}
            {activeSubTab === 'sessions' && (
              <ModuleSessionsPanel
                module={selectedModule}
                sessionActive={sessionActive}
                sessionId={sessionId}
                sessionPlayerUrls={sessionPlayerUrls}
                onUpdateResource={updateResource}
                onAddSession={addSession}
                onUpdateSession={updateSession}
                onRemoveSession={removeSession}
                onAddScene={addScene}
                onUpdateScene={updateScene}
                onRemoveScene={removeScene}
                onToggleLinkedResource={toggleLinkedResource}
              />
            )}

            {activeSubTab === 'resources' && (
              <ModuleResourcesPanel
                module={selectedModule}
                sessionActive={sessionActive}
                sessionId={sessionId}
                sessionPlayerUrls={sessionPlayerUrls}
                onAddResource={addResource}
                onImportNpc={importNpcAsCharacter}
                onUpdateResource={updateResource}
                onRemoveResource={removeResource}
                onSetLocalImage={setResourceLocalImage}
                onClearLocalImage={clearResourceLocalImage}
              />
            )}

            {activeSubTab === 'players' && (
              <ModulePlayersPanel
                module={selectedModule}
                combatPlayers={combatPlayers}
                onAddFromCombat={addPlayerFromCombat}
                onCreateCombatPlayer={onCreateCombatPlayer}
                onUpdatePlayer={updateModulePlayer}
                onRemovePlayer={removeModulePlayer}
              />
            )}
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center py-16 px-4">
            <div className="w-14 h-14 rounded-full bg-[#e8d4a8] border border-[#8b6914]/40 flex items-center justify-center mb-3 shadow-sm">
              <i className="ph-bold ph-books text-2xl text-[#8b6914]"></i>
            </div>
            <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e]">
              Tu biblioteca de Módulos
            </h3>
            <p className="text-xs text-[#6b4c2a] max-w-md mt-1.5">
              Crea un módulo para organizar tus campañas o aventuras: asigna qué personajes participan, guarda mapas, descripciones, diálogos y notas, y planifica cada día de juego.
            </p>
            <button
              type="button"
              onClick={handleCreateModule}
              className="mt-4 text-xs font-bold bg-[#1a3a6b] text-[#f2e0b6] px-4 py-2 rounded-lg hover:bg-[#0f2548] transition-colors flex items-center gap-1.5 shadow"
            >
              <i className="ph-bold ph-plus"></i> Crear primer módulo
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

import { useState, useRef, useEffect, useMemo } from 'react';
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
  onOpenTacticalMap = null,
  onLaunchEncounterToCombat = null,
}) {
  const {
    modules,
    addModule,
    updateModule,
    removeModule,
    addPlayerFromCombat,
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

  const [selectedModuleId, setSelectedModuleId] = useState(() => modules[0]?.id || null);
  const [showLibrary, setShowLibrary] = useState(() => modules.length === 0);
  const [librarySearch, setLibrarySearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState('resources');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null); // { type: 'ok' | 'err', text: string }
  const [busyTransfer, setBusyTransfer] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const importInputRef = useRef(null);
  const switcherRef = useRef(null);
  const autoSyncedSessionRef = useRef(null);

  // Close module switcher dropdown on outside click
  useEffect(() => {
    if (!switcherOpen) return;
    const onDocClick = (e) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [switcherOpen]);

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

  const selectedModule = useMemo(
    () => modules.find(m => m.id === selectedModuleId) || modules[0] || null,
    [modules, selectedModuleId]
  );

  const filteredModules = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter(m =>
      (m.name || '').toLowerCase().includes(q) ||
      (m.setting || '').toLowerCase().includes(q) ||
      formatPlayersSubtitle(m.players).toLowerCase().includes(q)
    );
  }, [modules, librarySearch]);

  const handleExportModule = async (modId) => {
    const targetId = modId || selectedModule?.id;
    if (!targetId || busyTransfer) return;
    setBusyTransfer(true);
    try {
      const res = await exportModule(targetId);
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
      setShowLibrary(false);
      setActiveSubTab('resources');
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

  const handleCreateModule = () => {
    const id = addModule(`Módulo ${modules.length + 1}`);
    setSelectedModuleId(id);
    setShowLibrary(false);
    setActiveSubTab('resources');
    setConfirmDeleteId(null);
    setSwitcherOpen(false);
  };

  const handleOpenModule = (id, tab = null) => {
    setSelectedModuleId(id);
    setShowLibrary(false);
    if (tab) setActiveSubTab(tab);
    setConfirmDeleteId(null);
    setSwitcherOpen(false);
  };

  const handleConfirmDelete = (id) => {
    removeModule(id);
    setConfirmDeleteId(null);
    if (selectedModuleId === id) {
      const remaining = modules.filter(m => m.id !== id);
      setSelectedModuleId(remaining[0]?.id || null);
      if (remaining.length === 0) setShowLibrary(true);
    }
  };

  return (
    <div className="flex-grow flex flex-col w-full max-w-[1680px] mx-auto px-3 sm:px-5 py-4 gap-4">
      {/* Hidden shared import input */}
      <input
        ref={importInputRef}
        type="file"
        accept=".json,.dndmod.json,application/json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Status notification banner */}
      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 shadow-sm ${
            statusMsg.type === 'ok'
              ? 'bg-[#1a5c2a]/12 border-[#1a5c2a]/35 text-[#1a5c2a]'
              : 'bg-[#7a1c1c]/12 border-[#7a1c1c]/35 text-[#7a1c1c]'
          }`}
        >
          <span className="flex items-center gap-2 font-semibold">
            <i className={`ph-bold ${statusMsg.type === 'ok' ? 'ph-check-circle' : 'ph-warning-circle'} text-sm`}></i>
            {statusMsg.text}
          </span>
          <button type="button" onClick={() => setStatusMsg(null)} className="opacity-70 hover:opacity-100 p-0.5">
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          VIEW 1: MODULES LIBRARY (Card Grid)
         ═══════════════════════════════════════════════════════════════════════ */}
      {showLibrary || !selectedModule ? (
        <div className="flex flex-col gap-5">
          {/* Library Hero Header */}
          <div className="sidebar-panel rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#3d2512] to-[#1a0e05] border border-[#d4a84b]/60 flex items-center justify-center shadow-md flex-shrink-0">
                <i className="ph-bold ph-books text-[#d4a84b] text-2xl"></i>
              </div>
              <div>
                <h2 className="font-cinzel font-bold text-xl text-[#2c1a0e] leading-tight">
                  Biblioteca de Módulos
                </h2>
                <p className="text-xs text-[#6b4c2a] mt-0.5">
                  Organiza tus campañas, mapas con cuadrícula, PNJs, sesiones y recursos compartidos con tus jugadores.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {modules.length >= 2 && (
                <div className="relative">
                  <i className="ph-bold ph-magnifying-glass text-xs text-[#8b6914] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                  <input
                    type="text"
                    value={librarySearch}
                    onChange={e => setLibrarySearch(e.target.value)}
                    placeholder="Buscar módulo…"
                    className="pl-7 pr-3 py-2 text-xs rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] w-44 sm:w-52"
                  />
                </div>
              )}
              <button
                type="button"
                disabled={busyTransfer}
                onClick={() => importInputRef.current?.click()}
                className="text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/40 px-3.5 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-sm"
                title="Importar módulo desde un archivo (.dndmod.json)"
              >
                <i className="ph-bold ph-upload-simple text-sm"></i>
                <span>Importar</span>
              </button>
              <button
                type="button"
                onClick={handleCreateModule}
                className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-4 py-2 rounded-xl transition-colors flex items-center gap-1.5 shadow-md"
              >
                <i className="ph-bold ph-plus text-sm"></i>
                <span>Nuevo Módulo</span>
              </button>
            </div>
          </div>

          {/* Empty state or Module Cards Grid */}
          {modules.length === 0 ? (
            <div className="sidebar-panel rounded-2xl p-12 flex flex-col items-center justify-center text-center border-dashed">
              <div className="w-16 h-16 rounded-2xl bg-[#e8d4a8] border border-[#8b6914]/45 flex items-center justify-center mb-4 shadow-sm">
                <i className="ph-bold ph-compass text-3xl text-[#8b6914]"></i>
              </div>
              <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e]">
                Empieza tu primera aventura
              </h3>
              <p className="text-xs text-[#6b4c2a] max-w-md mt-1.5 leading-relaxed">
                Crea un módulo para guardar tus mapas en calidad original con cuadrícula cuadrada o hexagonal, preparar sesiones y enviar pistas al celular de tus jugadores.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={handleCreateModule}
                  className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-5 py-2.5 rounded-xl transition-colors flex items-center gap-1.5 shadow"
                >
                  <i className="ph-bold ph-plus"></i> Crear primer módulo
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/40 px-4 py-2.5 rounded-xl transition-colors flex items-center gap-1.5"
                >
                  <i className="ph-bold ph-upload-simple"></i> Importar archivo
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredModules.map(mod => {
                const mapCount = (mod.resources || []).filter(r => r.type === 'map').length;
                const resCount = (mod.resources || []).length;
                const sesCount = (mod.sessions || []).length;
                const plyCount = (mod.players || []).length;
                const isConfirming = confirmDeleteId === mod.id;

                return (
                  <div
                    key={mod.id}
                    className="group bg-[#faf4e8] border border-[#8b6914]/35 hover:border-[#8b6914] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
                  >
                    {/* Card accent header */}
                    <div
                      onClick={() => handleOpenModule(mod.id)}
                      className="cursor-pointer px-4 pt-4 pb-3 bg-gradient-to-r from-[#f0e6cc] to-[#e8d4a8]/60 border-b border-[#8b6914]/25 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <i className="ph-bold ph-book-open-text text-[#8b6914] text-sm flex-shrink-0"></i>
                          <h3 className="font-cinzel font-bold text-base text-[#2c1a0e] truncate group-hover:text-[#1a3a6b] transition-colors">
                            {mod.name || 'Módulo sin nombre'}
                          </h3>
                        </div>
                        <p
                          className="text-[11px] text-[#6b4c2a] truncate mt-1 flex items-center gap-1"
                          title={formatPlayersSubtitle(mod.players)}
                        >
                          <i className="ph-bold ph-users-three text-[#8b6914] text-[10px] flex-shrink-0"></i>
                          <span className="truncate">{formatPlayersSubtitle(mod.players)}</span>
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#3d2512]/10 text-[#6b4c2a] flex-shrink-0">
                        {mod.system || 'D&D 5e'}
                      </span>
                    </div>

                    {/* Quick stats pills */}
                    <div className="px-4 py-3 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenModule(mod.id, 'sessions')}
                        className="rounded-xl bg-[#f0e6cc]/75 hover:bg-[#e8d4a8] border border-[#8b6914]/20 py-2 px-2 text-center transition-colors"
                      >
                        <div className="font-mono font-bold text-sm text-[#2c1a0e]">{sesCount}</div>
                        <div className="text-[10px] text-[#6b4c2a] font-semibold">Sesiones</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenModule(mod.id, 'resources')}
                        className="rounded-xl bg-[#f0e6cc]/75 hover:bg-[#e8d4a8] border border-[#8b6914]/20 py-2 px-2 text-center transition-colors"
                      >
                        <div className="font-mono font-bold text-sm text-[#1a5c2a]">{resCount}</div>
                        <div className="text-[10px] text-[#6b4c2a] font-semibold">
                          {mapCount > 0 ? `Rec. (${mapCount} map)` : 'Recursos'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenModule(mod.id, 'players')}
                        className="rounded-xl bg-[#f0e6cc]/75 hover:bg-[#e8d4a8] border border-[#8b6914]/20 py-2 px-2 text-center transition-colors"
                      >
                        <div className="font-mono font-bold text-sm text-[#1a3a6b]">{plyCount}</div>
                        <div className="text-[10px] text-[#6b4c2a] font-semibold">Jugadores</div>
                      </button>
                    </div>

                    {/* Card footer actions */}
                    <div className="mt-auto px-4 py-2.5 bg-[#f0e6cc]/45 border-t border-[#8b6914]/20 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenModule(mod.id)}
                        className="text-xs font-bold bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2e0b6] px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
                      >
                        <span>Abrir</span>
                        <i className="ph-bold ph-arrow-right text-xs"></i>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyTransfer}
                          onClick={() => handleExportModule(mod.id)}
                          className="p-1.5 rounded-lg text-[#1a3a6b] hover:bg-[#1a3a6b]/10 transition-colors"
                          title="Exportar módulo (.dndmod.json)"
                        >
                          <i className="ph-bold ph-download-simple text-sm"></i>
                        </button>
                        {isConfirming ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(mod.id)}
                              className="text-[10px] font-bold bg-[#7a1c1c] text-white px-2 py-1 rounded-lg hover:bg-[#5e1414]"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[10px] font-bold bg-[#faf4e8] text-[#6b4c2a] border border-[#8b6914]/30 px-2 py-1 rounded-lg"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(mod.id)}
                            className="p-1.5 rounded-lg text-[#a08060] hover:text-[#7a1c1c] hover:bg-[#7a1c1c]/10 transition-colors"
                            title="Eliminar módulo"
                          >
                            <i className="ph-bold ph-trash text-sm"></i>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ═══════════════════════════════════════════════════════════════════════
            VIEW 2: ACTIVE MODULE WORKSPACE (Full Width, Unified Command Bar)
           ═══════════════════════════════════════════════════════════════════════ */
        <div className="flex flex-col gap-4">
          {/* Unified top command bar */}
          <div className="sidebar-panel rounded-2xl p-3.5 sm:p-4 shadow-sm flex flex-col gap-3">
            {/* Row 1: Library back + Quick switcher + Editable title + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
                <button
                  type="button"
                  onClick={() => { setShowLibrary(true); setConfirmDeleteId(null); }}
                  className="px-2.5 py-1.5 rounded-xl bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/35 text-[#6b4c2a] hover:text-[#2c1a0e] text-xs font-bold flex items-center gap-1.5 transition-colors flex-shrink-0"
                  title="Ver biblioteca de módulos"
                >
                  <i className="ph-bold ph-squares-four text-sm text-[#8b6914]"></i>
                  <span className="hidden sm:inline">Biblioteca</span>
                  <span className="text-[10px] px-1.5 rounded-full bg-[#8b6914]/15 font-mono">
                    {modules.length}
                  </span>
                </button>

                {/* Quick module dropdown switcher */}
                {modules.length > 1 && (
                  <div ref={switcherRef} className="relative flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setSwitcherOpen(o => !o)}
                      className="p-1.5 rounded-xl bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/35 text-[#6b4c2a] transition-colors"
                      title="Cambiar rápido de módulo"
                    >
                      <i className={`ph-bold ${switcherOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                    </button>

                    {switcherOpen && (
                      <div className="absolute left-0 top-full mt-1.5 z-40 w-64 bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl shadow-2xl overflow-hidden">
                        <div className="px-3 py-2 bg-[#e8d4a8]/70 border-b border-[#8b6914]/25 text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a]">
                          Cambiar de módulo
                        </div>
                        <div className="max-h-60 overflow-y-auto custom-scrollbar divide-y divide-[#8b6914]/15">
                          {modules.map(m => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => handleOpenModule(m.id)}
                              className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                                m.id === selectedModule.id
                                  ? 'bg-[#e8d4a8] font-bold text-[#2c1a0e]'
                                  : 'hover:bg-[#f0e6cc] text-[#2c1a0e]'
                              }`}
                            >
                              <span className="truncate font-cinzel">{m.name || 'Sin nombre'}</span>
                              {m.id === selectedModule.id && (
                                <i className="ph-bold ph-check text-[#1a5c2a] flex-shrink-0"></i>
                              )}
                            </button>
                          ))}
                        </div>
                        <div className="p-2 bg-[#f0e6cc]/70 border-t border-[#8b6914]/20 flex gap-1.5">
                          <button
                            type="button"
                            onClick={handleCreateModule}
                            className="flex-1 text-[11px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] py-1.5 rounded-lg flex items-center justify-center gap-1"
                          >
                            <i className="ph-bold ph-plus text-xs"></i> Nuevo
                          </button>
                          <button
                            type="button"
                            onClick={() => { setSwitcherOpen(false); importInputRef.current?.click(); }}
                            className="flex-1 text-[11px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 py-1.5 rounded-lg flex items-center justify-center gap-1"
                          >
                            <i className="ph-bold ph-upload-simple text-xs"></i> Importar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Editable Module Title */}
                <div className="flex-1 min-w-0 flex items-center gap-1.5 group">
                  <input
                    type="text"
                    value={selectedModule.name}
                    onChange={e => updateModule(selectedModule.id, { name: e.target.value })}
                    placeholder="Nombre del módulo..."
                    className="font-cinzel font-bold text-lg sm:text-xl text-[#2c1a0e] bg-transparent border-b border-transparent hover:border-[#8b6914]/40 focus:border-[#1a3a6b] focus:outline-none pb-0.5 w-full truncate transition-colors"
                  />
                  <i className="ph-bold ph-pencil-simple text-xs text-[#8b6914]/50 group-hover:text-[#8b6914] flex-shrink-0 pointer-events-none"></i>
                </div>
              </div>

              {/* Right module actions */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleCreateModule}
                  className="text-[11px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 px-2.5 py-1.5 rounded-xl transition-colors flex items-center gap-1"
                  title="Crear nuevo módulo"
                >
                  <i className="ph-bold ph-plus text-xs"></i>
                  <span className="hidden md:inline">Nuevo</span>
                </button>
                <button
                  type="button"
                  disabled={busyTransfer}
                  onClick={() => handleExportModule(selectedModule.id)}
                  className="text-[11px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#1a3a6b] border border-[#1a3a6b]/35 px-2.5 py-1.5 rounded-xl transition-colors flex items-center gap-1"
                  title="Exportar módulo completo (con imágenes locales)"
                >
                  <i className={`ph-bold ${busyTransfer ? 'ph-spinner animate-spin' : 'ph-download-simple'} text-xs`}></i>
                  <span className="hidden sm:inline">Exportar</span>
                </button>

                {confirmDeleteId === selectedModule.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(selectedModule.id)}
                      className="text-[11px] font-bold bg-[#7a1c1c] text-[#faf4e8] px-2.5 py-1.5 rounded-xl hover:bg-[#5e1414] transition-colors"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-[11px] font-bold bg-[#faf4e8] text-[#6b4c2a] border border-[#8b6914]/30 px-2.5 py-1.5 rounded-xl hover:bg-[#e8d4a8]"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedModule.id)}
                    className="p-1.5 rounded-xl text-[#a08060] hover:text-[#7a1c1c] hover:bg-[#7a1c1c]/10 transition-colors"
                    title="Eliminar módulo"
                  >
                    <i className="ph-bold ph-trash text-sm"></i>
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Segmented sub-navigation + Players pill summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#8b6914]/20">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#e8d4a8]/65 border border-[#8b6914]/25">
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
                      className={`flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all ${
                        active
                          ? 'bg-[#2c1a0e] text-[#f2e0b6] shadow-sm'
                          : 'text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#faf4e8]/60'
                      }`}
                    >
                      <i className={`ph-bold ${tab.icon} text-sm`}></i>
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0 rounded-full font-mono ${
                          active ? 'bg-[#d4a84b]/25 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#6b4c2a]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div
                className="flex items-center gap-1.5 text-[11px] text-[#6b4c2a] bg-[#faf4e8]/75 border border-[#8b6914]/25 px-3 py-1 rounded-full max-w-full sm:max-w-md"
                title={formatPlayersSubtitle(selectedModule.players)}
              >
                <i className="ph-bold ph-users-three text-[#8b6914] flex-shrink-0"></i>
                <span className="truncate">{formatPlayersSubtitle(selectedModule.players)}</span>
              </div>
            </div>
          </div>

          {/* Active sub-tab content (full width!) */}
          <div className="w-full">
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
                onOpenTacticalMap={onOpenTacticalMap}
                allModules={modules}
                onLaunchEncounterToCombat={onLaunchEncounterToCombat}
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
        </div>
      )}
    </div>
  );
}

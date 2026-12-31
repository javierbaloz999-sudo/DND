import { useState, useEffect } from 'react';
import { diceIcons, combatIcons } from '../icons/index.js';
import { useDistanceUnit } from '../utils/distanceUnits.js';
import { useAutoDice } from '../utils/dice.js';
import SettingsModal from './SettingsModal.jsx';

export default function Header({
  round,
  viewMode,
  activeView,
  sidebarOpen,
  onToggleSidebar,
  onNextTurn,
  onPrevTurn,
  onReset,
  onViewChange,
  tacticalMapLive = false,
  sessionActive = false,
  sessionSyncing = false,
  onStopSession = null,
  pendingRequestsCount = 0,
  onOpenRequests = null,
  isDark = false,
  onToggleTheme = null,
  canUndo = false,
  canRedo = false,
  undoLabel = '',
  redoLabel = '',
  onUndo = null,
  onRedo = null,
  onOpenCommandPalette = null,
  onOpenTreasury = null,
  onOpenDmScreen = null,
  musicOpen = false,
  onToggleMusic = null,
}) {
  const [confirmEndSession, setConfirmEndSession] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [distanceUnit, setDistanceUnit] = useDistanceUnit();
  const [autoDice, , toggleAutoDice] = useAutoDice();

  useEffect(() => {
    if (!sessionActive) setConfirmEndSession(false);
  }, [sessionActive]);

  const isCombatToolbarActive = (activeView === 'combat' || activeView === 'tabletop') && viewMode === 'combat';

  return (
    <header className="header-gradient px-3 md:px-4 h-14 z-40 sticky top-0 flex items-center overflow-hidden">
      <div className="header-heraldic-pattern" aria-hidden="true" />

      <div className="w-full max-w-[1760px] mx-auto flex items-center justify-between gap-2 md:gap-3 relative min-w-0">

        {/* Left-anchored Brand + Primary Navigation (never shifts when right-side controls change) */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="header-crest flex-shrink-0">
              {diceIcons['d20'] ? (
                <img src={diceIcons['d20']} alt="d20" className="w-7 h-7" style={{ filter: 'brightness(0) saturate(100%) invert(72%) sepia(45%) saturate(600%) hue-rotate(5deg) brightness(105%)' }} />
              ) : (
                <i className="ph-bold ph-shield-star text-[#d4a84b] text-xl"></i>
              )}
            </div>
            <h1 className={`title-cinzel text-lg leading-none whitespace-nowrap ${isCombatToolbarActive ? 'hidden 2xl:block' : 'hidden xl:block'}`}>Tablero de DM</h1>
          </div>

          <nav aria-label="Navegación principal" className="flex-shrink-0 flex items-center gap-1.5">
            {onViewChange && (
              <div className="flex items-center gap-0.5 sm:gap-1 bg-[#1c1109]/75 border border-[#d4a84b]/35 rounded-xl p-1 shadow-inner">
                {[
                  { id: 'modules', label: 'Módulos',      icon: 'ph-books',       title: 'Inicio · Módulos, sesiones, personajes y recursos' },
                  { id: 'map',     label: 'VTT',          icon: 'ph-map-trifold', title: 'Tablero Táctico Interactivo VTT', live: tacticalMapLive },
                  { id: 'combat',  label: 'Herramientas', icon: 'ph-toolbox',     title: 'Herramientas del DM: PNJs, tienda, peanas, música y sesión online' },
                ].map(v => {
                  const isActive = activeView === v.id || (v.id === 'combat' && (activeView === 'npcs' || activeView === 'tabletop'));
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onViewChange(v.id)}
                      title={v.title}
                      className={`relative flex items-center gap-1.5 text-xs font-bold ${isCombatToolbarActive ? 'px-2 sm:px-2.5' : 'px-2.5 sm:px-3.5'} py-1.5 rounded-lg transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-[#d4a84b] text-[#1a0e05] shadow-sm'
                          : v.live
                            ? 'text-[#a7f3d0] hover:text-white bg-[#1a5c2a]/50'
                            : 'text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#5c3317]/45'
                      }`}
                    >
                      <i className={`ph-bold ${v.icon} text-sm`}></i>
                      <span className="hidden md:inline">{v.label}</span>
                      {v.live && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse"
                          title="Mapa proyectado en vivo a jugadores"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {onToggleMusic && (
              <button
                type="button"
                onClick={onToggleMusic}
                title={musicOpen ? 'Ocultar panel de música' : 'Abrir panel de música (Spotify / Kenku FM / Enlaces)'}
                className={`flex items-center gap-1.5 text-xs font-bold ${isCombatToolbarActive ? 'px-2 py-1.5' : 'px-2.5 sm:px-3 py-2'} rounded-xl border transition-all whitespace-nowrap ${
                  musicOpen
                    ? 'bg-[#1db954] border-[#4ade80]/70 text-[#0b1f12] shadow-sm'
                    : 'bg-[#1c1109]/75 border-[#d4a84b]/35 text-[#c9a96e] hover:text-[#86efac] hover:border-[#1db954]/55'
                }`}
              >
                <i className="ph-bold ph-music-notes text-sm"></i>
                <span className={isCombatToolbarActive ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Música</span>
              </button>
            )}
          </nav>
        </div>

        {/* Right: Utility controls (bounded scrollable container so it never overlaps left nav) */}
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto w-max">

            {/* Active Firebase session pill + Terminar sesión button (always visible) */}
            {sessionActive && onStopSession && (
              confirmEndSession ? (
                <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#3a1212] border border-[#a83232]/70 text-[#f2e0b6] text-[11px] font-bold shadow-sm">
                  <span className="hidden sm:inline">¿Terminar?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmEndSession(false)}
                    className="px-1.5 py-0.5 rounded bg-[#5c3317] hover:bg-[#6e3e1c] text-[#f2e0b6] text-[10px]"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => { setConfirmEndSession(false); onStopSession(); }}
                    className="px-2 py-0.5 rounded bg-[#a82424] hover:bg-[#8a1a1a] text-white text-[10px]"
                  >
                    Sí
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEndSession(true)}
                  title="Sesión online activa (clic para terminar la sesión de los jugadores)"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#5c1616]/85 hover:bg-[#7a1c1c] border border-[#d46b6b]/45 text-[#f7d8d8] transition-colors shadow-sm text-xs font-bold"
                >
                  <span className="w-2 h-2 rounded-full bg-[#5aaa5a] animate-pulse flex-shrink-0" />
                  {sessionSyncing && (
                    <i className="ph-bold ph-circle-notch text-[11px] animate-spin text-[#f2d08b]" />
                  )}
                  <i className="ph-bold ph-wifi-slash text-sm"></i>
                  <span className={isCombatToolbarActive ? 'hidden 2xl:inline whitespace-nowrap' : 'hidden xl:inline whitespace-nowrap'}>Terminar sesión</span>
                </button>
              )
            )}

            {/* Combat-only controls */}
            {(activeView === 'combat' || activeView === 'tabletop') && (
              <>
                {/* Combat mode badge */}
                {viewMode === 'combat' && (
                  <span className="hidden 2xl:inline-flex whitespace-nowrap text-[9px] font-bold px-2 py-1 rounded-full bg-[#7a1c1c]/20 text-[#e87070] border border-[#7a1c1c]/30 animate-pulse">
                    COMBATE ACTIVO
                  </span>
                )}

                {/* Round plaque */}
                {viewMode === 'combat' && (
                  <>
                    <div className="round-plaque">
                      {combatIcons['round'] && (
                        <img src={combatIcons['round']} alt="" className="w-4 h-4 opacity-70" style={{ filter: 'brightness(0) saturate(100%) invert(72%) sepia(45%) saturate(600%) hue-rotate(5deg) brightness(105%)' }} />
                      )}
                      <span className="round-plaque-label">Ronda</span>
                      <span className="round-counter leading-none">{round}</span>
                    </div>

                    <div className="header-controls-divider" />

                    {/* Turn controls */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={onPrevTurn}
                        title="Turno anterior (←)"
                        className="header-btn-prev"
                      >
                        <i className="ph-bold ph-caret-left text-base"></i>
                      </button>

                      <button
                        onClick={onNextTurn}
                        title="Siguiente turno (→ o Espacio)"
                        className="btn-siguiente"
                      >
                        <span className="btn-siguiente-shimmer" aria-hidden="true" />
                        <i className="ph-bold ph-caret-double-right text-sm"></i>
                        <span>Siguiente</span>
                      </button>
                    </div>

                    <div className="header-controls-divider" />
                  </>
                )}

                {/* Undo / Redo history pair */}
                {onUndo && onRedo && (
                  <div className="hidden lg:flex items-center gap-0.5 bg-[#3d2512]/35 rounded-lg p-0.5 border border-[#d4a84b]/20">
                    <button
                      type="button"
                      onClick={onUndo}
                      disabled={!canUndo}
                      title={canUndo ? `Deshacer: ${undoLabel} (Ctrl+Z)` : 'Nada que deshacer (Ctrl+Z)'}
                      aria-label="Deshacer"
                      className={`p-1.5 rounded transition-colors ${
                        canUndo
                          ? 'text-[#f2e0b6] hover:bg-[#5c3317]/80 hover:text-[#f2d08b]'
                          : 'text-[#8b6914]/40 cursor-not-allowed'
                      }`}
                    >
                      <i className="ph-bold ph-arrow-u-up-left text-sm" />
                    </button>
                    <button
                      type="button"
                      onClick={onRedo}
                      disabled={!canRedo}
                      title={canRedo ? `Rehacer: ${redoLabel} (Ctrl+Y)` : 'Nada que rehacer (Ctrl+Y)'}
                      aria-label="Rehacer"
                      className={`p-1.5 rounded transition-colors ${
                        canRedo
                          ? 'text-[#f2e0b6] hover:bg-[#5c3317]/80 hover:text-[#f2d08b]'
                          : 'text-[#8b6914]/40 cursor-not-allowed'
                      }`}
                    >
                      <i className="ph-bold ph-arrow-u-up-right text-sm" />
                    </button>
                  </div>
                )}

                <button
                  onClick={onReset}
                  title="Reiniciar Combate"
                  className="header-btn-reset"
                >
                  <i className="ph-bold ph-arrow-counter-clockwise text-base"></i>
                </button>
              </>
            )}

            {/* Player Permission Requests inbox button (visible when online session is active) */}
            {sessionActive && onOpenRequests && (
              <button
                type="button"
                onClick={onOpenRequests}
                title={
                  pendingRequestsCount > 0
                    ? `${pendingRequestsCount} solicitud(es) pendiente(s) de jugadores (clic para revisar)`
                    : 'Solicitudes de jugadores'
                }
                className={`relative flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors shadow-sm ${
                  pendingRequestsCount > 0
                    ? 'bg-[#7a1c1c] hover:bg-[#991b1b] border-[#f2d08b]/70 text-[#f2e0b6] animate-pulse'
                    : 'bg-[#5c3317]/40 hover:bg-[#5c3317] border-[#d4a84b]/35 text-[#f2d08b]'
                }`}
              >
                <i className="ph-bold ph-bell-ringing text-sm"></i>
                {pendingRequestsCount > 0 && (
                  <span className="font-mono text-[10px] font-black">{pendingRequestsCount}</span>
                )}
              </button>
            )}

            {/* Quick global DM Screen button (Passives, Group Rest, Campaign Clock, 5e Reference) */}
            {onOpenDmScreen && (
              <button
                type="button"
                onClick={onOpenDmScreen}
                title="Pantalla de DM (pasivas del grupo, descanso grupal, reloj de campaña, notas en vivo y chuleta 5e)"
                aria-label="Abrir Pantalla de DM"
                className={`flex items-center justify-center gap-1.5 ${isCombatToolbarActive ? 'px-2' : 'px-2.5'} py-1.5 rounded-lg bg-[#2c1a0e]/85 hover:bg-[#3d2512] border border-[#d4a84b]/45 text-[#f2d08b] transition-colors shadow-sm text-xs font-bold`}
              >
                <i className="ph-bold ph-book-open-text text-sm text-[#d4a84b]" />
                <span className={isCombatToolbarActive ? 'hidden 2xl:inline' : 'hidden xl:inline'}>Pantalla DM</span>
              </button>
            )}

            {/* Quick global Treasury / Purse button (always accessible from any tab) */}
            {onOpenTreasury && (
              <button
                type="button"
                onClick={onOpenTreasury}
                title="Monedero y Tesorería (dar/cobrar monedas, transferencias entre PJs y reparto de botín)"
                aria-label="Abrir Monedero"
                className={`flex items-center justify-center gap-1.5 ${isCombatToolbarActive ? 'px-2' : 'px-2.5'} py-1.5 rounded-lg bg-[#d4a84b]/20 hover:bg-[#d4a84b]/35 border border-[#d4a84b]/55 text-[#f2d08b] transition-colors shadow-sm text-xs font-bold`}
              >
                <i className="ph-fill ph-coins text-sm text-[#f5d07a]" />
                <span className={isCombatToolbarActive ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Monedero</span>
              </button>
            )}

            {/* Quick global Command Palette button (Ctrl+K) */}
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title="Buscador rápido global: mapas, PJs, PNJs, música y herramientas (Ctrl+K)"
                aria-label="Abrir buscador rápido"
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#2c1a0e]/80 hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#c9a96e] hover:text-[#f2e0b6] transition-colors shadow-sm text-xs font-bold"
              >
                <i className="ph-bold ph-magnifying-glass text-sm" />
                <kbd className={`${isCombatToolbarActive ? 'hidden 2xl:inline' : 'hidden lg:inline'} font-mono text-[9.5px] opacity-80`}>Ctrl+K</kbd>
              </button>
            )}

            {/* Unified Settings button (opens SettingsModal: theme, units, dice, backup, shortcuts) */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Ajustes generales (tema Día/Noche, pies/metros, dados, backup y atajos)"
              aria-label="Abrir ajustes generales"
              className={`flex items-center justify-center gap-1.5 ${isCombatToolbarActive ? 'px-2' : 'px-2.5'} py-1.5 rounded-lg bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/40 text-[#f2d08b] transition-colors shadow-sm text-xs font-bold`}
            >
              <i className="ph-bold ph-gear-six text-base" />
              <span className={isCombatToolbarActive ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Ajustes</span>
            </button>

          </div>
        </div>
      </div>

      {settingsOpen && (
        <SettingsModal
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          distanceUnit={distanceUnit}
          onSetDistanceUnit={setDistanceUnit}
          autoDice={autoDice}
          onToggleAutoDice={toggleAutoDice}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </header>
  );
}

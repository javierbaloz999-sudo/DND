import { useState, useEffect } from 'react';
import { diceIcons, combatIcons } from '../icons/index.js';
import { formatCoinsSummary } from '../hooks/usePartyTreasury.js';
import { useDistanceUnit } from '../utils/distanceUnits.js';
import { useAutoDice } from '../utils/dice.js';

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
  partyTreasury,
  onOpenTreasury,
  onOpenShop,
  musicOpen = false,
  onToggleMusic = null,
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
}) {
  const [confirmEndSession, setConfirmEndSession] = useState(false);
  const [distanceUnit, , toggleDistanceUnit] = useDistanceUnit();
  const [autoDice, , toggleAutoDice] = useAutoDice();

  useEffect(() => {
    if (!sessionActive) setConfirmEndSession(false);
  }, [sessionActive]);
  return (
    <header className="header-gradient p-3 md:p-4 z-20 sticky top-0">
      <div className="header-heraldic-pattern" aria-hidden="true" />

      <div className="max-w-[1760px] mx-auto flex flex-col md:flex-row justify-between items-center gap-3 md:gap-4 relative">

        {/* Left: toggle + title */}
        <div className="flex items-center gap-3">
          {activeView === 'combat' && (
            <button
              onClick={onToggleSidebar}
              className="hidden lg:flex p-2 text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#5c3317]/60 rounded-lg transition-colors"
              title={sidebarOpen ? 'Ocultar panel' : 'Mostrar panel'}
            >
              <i className={`ph-bold ${sidebarOpen ? 'ph-sidebar-simple' : 'ph-sidebar-simple-fill'} text-xl`}></i>
            </button>
          )}

          <div className="header-crest">
            {diceIcons['d20'] ? (
              <img src={diceIcons['d20']} alt="d20" className="w-8 h-8" style={{ filter: 'brightness(0) saturate(100%) invert(72%) sepia(45%) saturate(600%) hue-rotate(5deg) brightness(105%)' }} />
            ) : (
              <i className="ph-bold ph-shield-star text-[#d4a84b] text-2xl"></i>
            )}
          </div>

          <div>
            <h1 className="title-cinzel text-xl md:text-2xl leading-none">Tablero de DM</h1>
            {activeView === 'combat' && viewMode === 'combat' && (
              <div className="header-subtitle hidden md:flex">
                <span className="header-subtitle-key">← →</span>
                <span className="header-subtitle-text">cambiar turno</span>
                <span className="header-subtitle-key ml-1">Espacio</span>
                <span className="header-subtitle-text">siguiente</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: view tabs + round + controls */}
        <div className="flex items-center gap-2 md:gap-3">

          {/* View navigation tabs */}
          {onViewChange && (
            <div className="flex items-center gap-0.5 bg-[#3d2512]/30 rounded-lg p-0.5">
              {[
                { id: 'modules', label: 'Módulos', icon: 'ph-books',              title: 'Inicio · Módulos, sesiones, personajes y recursos' },
                { id: 'map',     label: 'Mapa',    icon: 'ph-map-trifold',        title: 'Tablero Táctico Interactivo VTT (atajo: M)', live: tacticalMapLive },
                { id: 'npcs',    label: 'PNJs',    icon: 'ph-users',              title: 'Gestión de PNJs' },
                { id: 'combat',  label: 'Ajustes', icon: 'ph-sliders-horizontal', title: 'Ajustes, sesión online, iniciativa e importar/exportar (atajo: M alterna con Mapa)' },
              ].map(v => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onViewChange(v.id)}
                  title={v.title}
                  className={`relative flex items-center gap-1.5 text-[10px] font-bold px-3 py-1.5 rounded transition-colors ${
                    activeView === v.id
                      ? 'bg-[#d4a84b] text-[#1a0e05]'
                      : v.live
                        ? 'text-[#a7f3d0] hover:text-white bg-[#1a5c2a]/45'
                        : 'text-[#c9a96e] hover:text-[#f2e0b6]'
                  }`}
                >
                  <i className={`ph-bold ${v.icon} text-xs`}></i>
                  <span className="hidden sm:inline">{v.label}</span>
                  {v.live && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse"
                      title="Mapa proyectado en vivo a jugadores"
                    />
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Party Treasury + Shop quick buttons (always visible across tabs) */}
          {partyTreasury && onOpenTreasury && (
            <button
              type="button"
              onClick={onOpenTreasury}
              title="Bolsa de la Party (oro compartido, transferencias y mochila del grupo)"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#5c3317]/60 hover:bg-[#5c3317] border border-[#d4a84b]/50 text-[#f2e0b6] transition-colors shadow-sm"
            >
              <i className="ph-bold ph-coins text-[#d4a84b] text-sm"></i>
              <span className="font-mono font-bold text-xs text-[#f2d08b] whitespace-nowrap">
                {formatCoinsSummary(partyTreasury)}
              </span>
              {(partyTreasury.items?.length || 0) > 0 && (
                <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0 rounded-full bg-[#d4a84b]/20 text-[#f2e0b6]">
                  <i className="ph-bold ph-backpack text-[10px]"></i>
                  {partyTreasury.items.length}
                </span>
              )}
            </button>
          )}
          {onOpenShop && (
            <button
              type="button"
              onClick={() => onOpenShop()}
              title="Abrir Tienda (precios ajustables por actitud, cobro a PJ o Party)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/35 text-[#f2e0b6] transition-colors shadow-sm text-xs font-bold"
            >
              <i className="ph-bold ph-storefront text-[#d4a84b] text-sm"></i>
              <span className="hidden xl:inline">Tienda</span>
            </button>
          )}
          {onToggleMusic && (
            <button
              type="button"
              onClick={() => onToggleMusic()}
              title="DJ del DM · Música de ambiente y combate (Spotify)"
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border transition-colors shadow-sm text-xs font-bold ${
                musicOpen
                  ? 'bg-[#1db954]/25 border-[#1db954]/70 text-[#86efac]'
                  : 'bg-[#5c3317]/45 hover:bg-[#5c3317] border-[#d4a84b]/35 text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-music-notes text-[#1db954] text-sm"></i>
              <span className="hidden xl:inline">Música</span>
            </button>
          )}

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
                title="Sesión online activa — clic para terminar la sesión de los jugadores"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#5c1616]/85 hover:bg-[#7a1c1c] border border-[#d46b6b]/45 text-[#f7d8d8] transition-colors shadow-sm text-xs font-bold"
              >
                <span className="w-2 h-2 rounded-full bg-[#5aaa5a] animate-pulse flex-shrink-0" />
                {sessionSyncing && (
                  <i className="ph-bold ph-circle-notch text-[11px] animate-spin text-[#f2d08b]" />
                )}
                <i className="ph-bold ph-wifi-slash text-sm"></i>
                <span className="whitespace-nowrap">Terminar sesión</span>
              </button>
            )
          )}

          {/* Combat-only controls */}
          {activeView === 'combat' && (
            <>
              {/* Combat mode badge */}
              {viewMode === 'combat' && (
                <span className="text-[9px] font-bold px-2 py-1 rounded-full bg-[#7a1c1c]/20 text-[#e87070] border border-[#7a1c1c]/30 animate-pulse">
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
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={onPrevTurn}
                      title="Turno anterior (←)"
                      className="header-btn-prev"
                    >
                      <i className="ph-bold ph-caret-left text-lg"></i>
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
                <div className="flex items-center gap-0.5 bg-[#3d2512]/35 rounded-lg p-0.5 border border-[#d4a84b]/20">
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
                <i className="ph-bold ph-arrow-counter-clockwise text-xl"></i>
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
                  ? `${pendingRequestsCount} solicitud(es) pendiente(s) de jugadores — clic para revisar`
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

          {/* Global Auto-Dice toggle (ON / OFF) */}
          <button
            type="button"
            onClick={toggleAutoDice}
            title={autoDice
              ? 'Tirada automática de dados: ACTIVADA — clic para desactivar en toda la app (modo dados físicos / manual)'
              : 'Tirada automática de dados: DESACTIVADA — clic para activar en toda la app'}
            aria-label={autoDice ? 'Desactivar tirada automática de dados' : 'Activar tirada automática de dados'}
            className={`flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors shadow-sm ${
              autoDice
                ? 'bg-[#5c3317]/45 hover:bg-[#5c3317] border-[#d4a84b]/45 text-[#f2d08b]'
                : 'bg-[#2c1a0e]/70 hover:bg-[#3d2512] border-[#8b6914]/30 text-[#a08060]'
            }`}
          >
            <i className="ph-bold ph-dice-five text-sm"></i>
            <span className="font-mono text-[10px] font-black">{autoDice ? 'ON' : 'OFF'}</span>
          </button>

          {/* Distance unit toggle (ft / m) */}
          <button
            type="button"
            onClick={toggleDistanceUnit}
            title={distanceUnit === 'ft'
              ? 'Mostrando distancias en pies (ft · 5 ft = 1,5 m) — clic para cambiar a metros'
              : 'Mostrando distancias en metros (m · 1,5 m = 5 ft) — clic para cambiar a pies (ft)'}
            aria-label="Cambiar unidad de distancia entre pies y metros"
            className="flex items-center justify-center px-2 py-1.5 rounded-lg bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/35 text-[#f2d08b] font-mono text-[11px] font-black tracking-tight transition-colors shadow-sm min-w-[2.2rem]"
          >
            {distanceUnit}
          </button>

          {/* Theme toggle (Pergamino / Grimorio Oscuro) */}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? 'Cambiar a tema Pergamino (claro)' : 'Cambiar a tema Grimorio Oscuro'}
              aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              className="flex items-center justify-center p-2 rounded-lg bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/35 text-[#f2d08b] transition-colors shadow-sm"
            >
              <i className={`ph-bold ${isDark ? 'ph-sun' : 'ph-moon-stars'} text-base`} />
            </button>
          )}

        </div>
      </div>
    </header>
  );
}

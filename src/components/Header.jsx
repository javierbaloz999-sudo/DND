import { diceIcons, combatIcons } from '../icons/index.js';

export default function Header({ round, viewMode, activeView, sidebarOpen, onToggleSidebar, onNextTurn, onPrevTurn, onReset, onViewChange }) {
  return (
    <header className="header-gradient p-3 md:p-4 z-20 sticky top-0">
      <div className="header-heraldic-pattern" aria-hidden="true" />

      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-3 md:gap-4 relative">

        {/* Left: toggle + title */}
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleSidebar}
            className="hidden lg:flex p-2 text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#5c3317]/60 rounded-lg transition-colors"
            title={sidebarOpen ? 'Ocultar panel' : 'Mostrar panel'}
          >
            <i className={`ph-bold ${sidebarOpen ? 'ph-sidebar-simple' : 'ph-sidebar-simple-fill'} text-xl`}></i>
          </button>

          <div className="header-crest">
            {diceIcons['d20'] ? (
              <img src={diceIcons['d20']} alt="d20" className="w-8 h-8" style={{ filter: 'brightness(0) saturate(100%) invert(72%) sepia(45%) saturate(600%) hue-rotate(5deg) brightness(105%)' }} />
            ) : (
              <i className="ph-bold ph-shield-star text-[#d4a84b] text-2xl"></i>
            )}
          </div>

          <div>
            <h1 className="title-cinzel text-xl md:text-2xl leading-none">Tablero de DM</h1>
            <div className="header-subtitle hidden md:flex">
              <span className="header-subtitle-key">← →</span>
              <span className="header-subtitle-text">cambiar turno</span>
              <span className="header-subtitle-key ml-1">Espacio</span>
              <span className="header-subtitle-text">siguiente</span>
            </div>
          </div>
        </div>

        {/* Right: view tabs + round + controls */}
        <div className="flex items-center gap-2 md:gap-3">

          {/* View navigation tabs */}
          {onViewChange && (
            <div className="flex items-center gap-0.5 bg-[#3d2512]/30 rounded-lg p-0.5">
              {[
                { id: 'combat',  label: 'Combate', icon: 'ph-swords'    },
                { id: 'npcs',    label: 'PNJs',    icon: 'ph-users'     },
                { id: 'session', label: 'Sesión',  icon: 'ph-book-open' },
              ].map(v => (
                <button
                  key={v.id}
                  onClick={() => onViewChange(v.id)}
                  className={`flex items-center gap-1.5 text-[10px] font-bold px-3 py-1.5 rounded transition-colors ${
                    activeView === v.id
                      ? 'bg-[#d4a84b] text-[#1a0e05]'
                      : 'text-[#c9a96e] hover:text-[#f2e0b6]'
                  }`}
                >
                  <i className={`ph-bold ${v.icon} text-xs`}></i>
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              ))}
            </div>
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

              <button
                onClick={onReset}
                title="Reiniciar Combate"
                className="header-btn-reset"
              >
                <i className="ph-bold ph-arrow-counter-clockwise text-xl"></i>
              </button>
            </>
          )}

        </div>
      </div>
    </header>
  );
}

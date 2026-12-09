import { useDistanceUnit } from '../utils/distanceUnits.js';
import { useAutoDice } from '../utils/dice.js';

export default function PlayerHeader({ characterName, combatInfo, onPopOut, isDark = false, onToggleTheme = null }) {
  const { round, activeCreatureName } = combatInfo || {};
  const [distanceUnit, , toggleDistanceUnit] = useDistanceUnit();
  const [autoDice, , toggleAutoDice] = useAutoDice();

  return (
    <header className="header-gradient sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/30">
      {/* Character name */}
      <div className="flex items-center gap-2 min-w-0">
        <i className="ph-bold ph-shield-star text-[#3d2512] text-xl flex-shrink-0"></i>
        <h1 className="font-cinzel text-[#2c1a0e] text-base font-bold truncate">{characterName || 'Hoja de Personaje'}</h1>
      </div>

      {/* Combat state */}
      <div className="flex items-center gap-3 flex-shrink-0">
        {round > 0 && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[#6b4c2a] font-cinzel">Ronda</span>
            <span className="round-counter text-sm">{round}</span>
          </div>
        )}
        {activeCreatureName && (
          <div className="flex items-center gap-1 text-xs bg-[#1a3a1a]/30 border border-[#3d7a3d]/40 rounded-full px-2.5 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#5aaa5a] animate-pulse flex-shrink-0"></span>
            <span className="text-[#3a6a3a] font-medium truncate max-w-[140px]">{activeCreatureName}</span>
          </div>
        )}
        <div className="flex items-center gap-1 text-[10px] text-[#8b6914]">
          <i className="ph-bold ph-wifi-high text-[#3d7a3d] text-sm"></i>
          En vivo
        </div>
        <button
          type="button"
          onClick={toggleAutoDice}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg border transition-colors text-[10px] font-mono font-black ${
            autoDice
              ? 'text-[#f2d08b] bg-[#5c3317]/45 hover:bg-[#5c3317] border-[#d4a84b]/45'
              : 'text-[#a08060] bg-[#2c1a0e]/70 hover:bg-[#3d2512] border-[#8b6914]/30'
          }`}
          title={autoDice
            ? 'Dados automáticos: ACTIVADOS — clic para desactivar (modo dados físicos)'
            : 'Dados automáticos: DESACTIVADOS — clic para activar'}
          aria-label={autoDice ? 'Desactivar dados automáticos' : 'Activar dados automáticos'}
        >
          <i className="ph-bold ph-dice-five text-xs"></i>
          <span>{autoDice ? 'ON' : 'OFF'}</span>
        </button>
        <button
          type="button"
          onClick={toggleDistanceUnit}
          className="px-2 py-1 rounded-lg transition-colors text-[#f2d08b] bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/35 font-mono text-[11px] font-black"
          title={distanceUnit === 'ft'
            ? 'Distancias en pies (ft) — clic para cambiar a metros'
            : 'Distancias en metros (m) — clic para cambiar a pies (ft)'}
          aria-label="Cambiar unidad de distancia entre pies y metros"
        >
          {distanceUnit}
        </button>
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-1.5 rounded-lg transition-colors text-[#f2d08b] bg-[#5c3317]/45 hover:bg-[#5c3317] border border-[#d4a84b]/35"
            title={isDark ? 'Cambiar a tema Pergamino (claro)' : 'Cambiar a tema Grimorio Oscuro'}
            aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          >
            <i className={`ph-bold ${isDark ? 'ph-sun' : 'ph-moon-stars'} text-sm`}></i>
          </button>
        )}
        {onPopOut && (
          <button
            onClick={onPopOut}
            className="p-1 rounded transition-colors text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa]/60"
            title="Abrir como panel lateral"
          >
            <i className="ph-bold ph-sidebar-simple text-sm"></i>
          </button>
        )}
      </div>
    </header>
  );
}

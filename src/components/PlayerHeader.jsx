export default function PlayerHeader({ characterName, combatInfo, onPopOut }) {
  const { round, activeCreatureName } = combatInfo || {};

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

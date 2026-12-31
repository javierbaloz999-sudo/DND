import { useRef, useState } from 'react';

/**
 * Pure visual overlay for multi-select squad rings + live drag marquee box.
 * Works natively with the main Move/Select tool (no separate blocking layer needed!).
 */
export function VttMultiSelectSvg({
  refW,
  refH,
  marqueeBox = null,
  placements,
  selectedIds = [],
  tokenRadiusPx = 22,
}) {
  const hasSelection = Array.isArray(selectedIds) && selectedIds.length > 0;
  if (!marqueeBox && !hasSelection) return null;

  const rx = marqueeBox ? Math.min(marqueeBox.x1, marqueeBox.x2) * refW : 0;
  const ry = marqueeBox ? Math.min(marqueeBox.y1, marqueeBox.y2) * refH : 0;
  const rw = marqueeBox ? Math.abs(marqueeBox.x2 - marqueeBox.x1) * refW : 0;
  const rh = marqueeBox ? Math.abs(marqueeBox.y2 - marqueeBox.y1) * refH : 0;

  return (
    <svg
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 42 }}
    >
      {/* Selected token rings */}
      {selectedIds.map(id => {
        const pl = placements?.[id];
        if (!pl || typeof pl.x !== 'number' || typeof pl.y !== 'number') return null;
        const cx = pl.x * refW;
        const cy = pl.y * refH;
        const r = Math.max(tokenRadiusPx, (pl.size || 1) * tokenRadiusPx) * 1.18;
        return (
          <g key={id} pointerEvents="none">
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="rgba(245,208,122,0.12)"
              stroke="#f5d07a"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
            <circle
              cx={cx}
              cy={cy}
              r={r + 3}
              fill="none"
              stroke="rgba(0,0,0,0.55)"
              strokeWidth="1.2"
            />
          </g>
        );
      })}

      {/* Live drag marquee box */}
      {marqueeBox && (
        <rect
          x={rx}
          y={ry}
          width={rw}
          height={rh}
          fill="rgba(245, 208, 122, 0.16)"
          stroke="#f5d07a"
          strokeWidth="2"
          strokeDasharray="6 4"
          rx="4"
        />
      )}
    </svg>
  );
}

/**
 * Compact floating control pill for multi-selected squad movement.
 * Supports nudging the entire selected group in cardinal directions by 1 grid cell.
 */
export function VttMultiSelectBar({
  selectedIds,
  onSelectGroupType,
  onNudge,
  onClear,
  onClose,
}) {
  const count = selectedIds.length;
  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#160f09]/95 border border-[#d4a84b]/55 shadow-2xl backdrop-blur-md text-[#f2e0b6]"
    >
      <div className="flex items-center gap-1 pr-1 border-r border-[#8b6914]/35">
        <i className="ph-bold ph-selection text-sm text-[#f5d07a]"></i>
        <span className="text-[11px] font-cinzel font-bold whitespace-nowrap">
          {count > 0 ? `${count} sel.` : 'Arrastra'}
        </span>
      </div>

      {/* Quick squad selection presets */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onSelectGroupType('player')}
          title="Seleccionar todos los PJs en el mapa"
          className="px-1.5 py-0.5 rounded bg-[#1a3a6b]/60 hover:bg-[#1a3a6b] border border-[#60a5fa]/40 text-[10px] font-bold text-[#dbeafe]"
        >
          PJs
        </button>
        <button
          type="button"
          onClick={() => onSelectGroupType('enemy')}
          title="Seleccionar todos los enemigos en el mapa"
          className="px-1.5 py-0.5 rounded bg-[#7f1d1d]/60 hover:bg-[#7f1d1d] border border-[#f87171]/40 text-[10px] font-bold text-[#fee2e2]"
        >
          Enem.
        </button>
      </div>

      {/* Cardinal group nudge controls (moves the entire selected formation together) */}
      <div className="flex items-center gap-0.5 pl-1 border-l border-[#8b6914]/35">
        <button type="button" disabled={count === 0} onClick={() => onNudge(-1, 0)} title="Mover grupo ←" className="w-6 h-6 rounded hover:bg-[#3d2512] disabled:opacity-30 flex items-center justify-center"><i className="ph-bold ph-arrow-left text-xs"></i></button>
        <button type="button" disabled={count === 0} onClick={() => onNudge(0, -1)} title="Mover grupo ↑" className="w-6 h-6 rounded hover:bg-[#3d2512] disabled:opacity-30 flex items-center justify-center"><i className="ph-bold ph-arrow-up text-xs"></i></button>
        <button type="button" disabled={count === 0} onClick={() => onNudge(0, 1)} title="Mover grupo ↓" className="w-6 h-6 rounded hover:bg-[#3d2512] disabled:opacity-30 flex items-center justify-center"><i className="ph-bold ph-arrow-down text-xs"></i></button>
        <button type="button" disabled={count === 0} onClick={() => onNudge(1, 0)} title="Mover grupo →" className="w-6 h-6 rounded hover:bg-[#3d2512] disabled:opacity-30 flex items-center justify-center"><i className="ph-bold ph-arrow-right text-xs"></i></button>
      </div>

      {count > 0 && (
        <button
          type="button"
          onClick={onClear}
          title="Limpiar selección"
          className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#fca5a5] hover:bg-[#7f1d1d]/40"
        >
          Limpiar
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        title="Salir de selección múltiple"
        className="p-1 rounded-lg text-[#c9a96e] hover:bg-[#2c1a0e] hover:text-white"
      >
        <i className="ph-bold ph-x text-sm"></i>
      </button>
    </div>
  );
}

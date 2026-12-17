import { useRef } from 'react';

const MIN_SIZE = 0.08;

export function clampViewBounds(b) {
  if (!b || typeof b !== 'object') return { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
  let w = Math.max(MIN_SIZE, Math.min(1, Number(b.w) || 0.45));
  let h = Math.max(MIN_SIZE, Math.min(1, Number(b.h) || 0.45));
  let x = Math.max(0, Math.min(1 - w, Number(b.x) || 0));
  let y = Math.max(0, Math.min(1 - h, Number(b.y) || 0));
  return {
    x: +x.toFixed(4),
    y: +y.toFixed(4),
    w: +w.toFixed(4),
    h: +h.toFixed(4),
  };
}

/**
 * Computes a sensible initial viewBounds centered around placed PJ tokens
 * (or centered on the map if no PJs are placed yet).
 */
export function computeDefaultBoundsAroundPlayers(playerPositions = []) {
  if (!Array.isArray(playerPositions) || playerPositions.length === 0) {
    return { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
  }
  let minX = 1, minY = 1, maxX = 0, maxY = 0;
  for (const p of playerPositions) {
    if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') continue;
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const pad = 0.14;
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const right = Math.min(1, maxX + pad);
  const bottom = Math.min(1, maxY + pad);
  const w = Math.max(0.28, right - x);
  const h = Math.max(0.28, bottom - y);
  return clampViewBounds({
    x: Math.min(x, 1 - w),
    y: Math.min(y, 1 - h),
    w,
    h,
  });
}

/**
 * Overlay rendered inside the map box (normalized 0..1 coordinates):
 *  - In playerView=true (Player screen or DM "Vista PJ"): solid black void mask outside viewBounds
 *    so players never see the true map borders or dimensions.
 *  - In playerView=false (DM screen): subtle outer tint + draggable/resizable dashed frame
 *    with 8 handles so the DM can move, expand, or shrink the players' accessible map area live.
 */
export default function VttViewBoundsOverlay({
  bounds,
  mapBoxRef,
  playerView = false,
  onChange,
  onCommit,
  onFitToPlayers,
}) {
  const dragRef = useRef(null);
  if (!bounds) return null;

  const b = clampViewBounds(bounds);
  const topPct = b.y * 100;
  const leftPct = b.x * 100;
  const widthPct = b.w * 100;
  const heightPct = b.h * 100;
  const rightPct = (b.x + b.w) * 100;
  const bottomPct = (b.y + b.h) * 100;

  // Player / Preview mode: seamless infinite-void black mask outside bounds
  if (playerView) {
    return (
      <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 42 }}>
        {/* Top mask */}
        {topPct > 0 && (
          <div
            className="absolute left-0 right-0 top-0 bg-[#050403]"
            style={{ height: `${topPct}%` }}
          />
        )}
        {/* Bottom mask */}
        {bottomPct < 100 && (
          <div
            className="absolute left-0 right-0 bottom-0 bg-[#050403]"
            style={{ height: `${Math.max(0, 100 - bottomPct)}%` }}
          />
        )}
        {/* Left mask */}
        {leftPct > 0 && (
          <div
            className="absolute left-0 bg-[#050403]"
            style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${leftPct}%` }}
          />
        )}
        {/* Right mask */}
        {rightPct < 100 && (
          <div
            className="absolute right-0 bg-[#050403]"
            style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${Math.max(0, 100 - rightPct)}%` }}
          />
        )}
      </div>
    );
  }

  // DM interactive draggable/resizable frame
  const startDrag = (mode) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    const box = mapBoxRef?.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;

    dragRef.current = {
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      boxW: box.width,
      boxH: box.height,
      orig: { ...b },
      latest: { ...b },
    };

    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (ev.clientX - d.startClientX) / d.boxW;
      const dy = (ev.clientY - d.startClientY) / d.boxH;
      let { x, y, w, h } = d.orig;

      if (d.mode === 'move') {
        x = Math.max(0, Math.min(1 - w, x + dx));
        y = Math.max(0, Math.min(1 - h, y + dy));
      } else {
        if (d.mode.includes('w')) {
          const maxLeft = d.orig.x + d.orig.w - MIN_SIZE;
          const nextX = Math.max(0, Math.min(maxLeft, d.orig.x + dx));
          w = d.orig.w + (d.orig.x - nextX);
          x = nextX;
        }
        if (d.mode.includes('e')) {
          w = Math.max(MIN_SIZE, Math.min(1 - x, d.orig.w + dx));
        }
        if (d.mode.includes('n')) {
          const maxTop = d.orig.y + d.orig.h - MIN_SIZE;
          const nextY = Math.max(0, Math.min(maxTop, d.orig.y + dy));
          h = d.orig.h + (d.orig.y - nextY);
          y = nextY;
        }
        if (d.mode.includes('s')) {
          h = Math.max(MIN_SIZE, Math.min(1 - y, d.orig.h + dy));
        }
      }

      const next = clampViewBounds({ x, y, w, h });
      d.latest = next;
      onChange?.(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      const finalBounds = dragRef.current?.latest;
      dragRef.current = null;
      if (finalBounds) onCommit?.(finalBounds);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 32 }}>
      {/* Subtle outer dim so DM sees the whole map clearly while distinguishing player zone */}
      {topPct > 0 && (
        <div
          className="absolute left-0 right-0 top-0 bg-black/40"
          style={{ height: `${topPct}%` }}
        />
      )}
      {bottomPct < 100 && (
        <div
          className="absolute left-0 right-0 bottom-0 bg-black/40"
          style={{ height: `${Math.max(0, 100 - bottomPct)}%` }}
        />
      )}
      {leftPct > 0 && (
        <div
          className="absolute left-0 bg-black/40"
          style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${leftPct}%` }}
        />
      )}
      {rightPct < 100 && (
        <div
          className="absolute right-0 bg-black/40"
          style={{ top: `${topPct}%`, height: `${heightPct}%`, width: `${Math.max(0, 100 - rightPct)}%` }}
        />
      )}

      {/* Draggable / Resizable Frame */}
      <div
        className="absolute border-2 border-dashed border-[#38bdf8] rounded-sm"
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${widthPct}%`,
          height: `${heightPct}%`,
          boxShadow: '0 0 0 1px rgba(0,0,0,0.7), inset 0 0 12px rgba(56,189,248,0.12)',
        }}
      >
        {/* Top draggable label bar */}
        <div
          onPointerDown={startDrag('move')}
          className="pointer-events-auto absolute -top-6 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#0f172a]/95 border border-[#38bdf8]/80 text-[#e0f2fe] text-[9.5px] font-bold whitespace-nowrap shadow-lg cursor-grab active:cursor-grabbing select-none"
          title="Arrastra para mover la zona visible de los jugadores"
        >
          <i className="ph-bold ph-frame-corners text-[#38bdf8] text-[11px]"></i>
          <span>Zona visible PJ</span>
          {typeof onFitToPlayers === 'function' && (
            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={onFitToPlayers}
              className="ml-0.5 px-1.5 py-px rounded bg-[#1e293b] hover:bg-[#38bdf8] hover:text-[#0f172a] text-[#7dd3fc] text-[8.5px] font-extrabold transition-colors"
              title="Ajustar cuadro alrededor de los PJs"
            >
              PJs
            </button>
          )}
          <button
            type="button"
            onPointerDown={e => e.stopPropagation()}
            onClick={() => {
              const full = { x: 0, y: 0, w: 1, h: 1 };
              onChange?.(full);
              onCommit?.(full);
            }}
            className="px-1.5 py-px rounded bg-[#1e293b] hover:bg-[#38bdf8] hover:text-[#0f172a] text-[#7dd3fc] text-[8.5px] font-extrabold transition-colors"
            title="Expandir al 100% del mapa"
          >
            100%
          </button>
        </div>

        {/* 4 Edge resize strips */}
        <div
          onPointerDown={startDrag('n')}
          className="pointer-events-auto absolute -top-1.5 left-3 right-3 h-3 cursor-ns-resize"
        />
        <div
          onPointerDown={startDrag('s')}
          className="pointer-events-auto absolute -bottom-1.5 left-3 right-3 h-3 cursor-ns-resize"
        />
        <div
          onPointerDown={startDrag('w')}
          className="pointer-events-auto absolute top-3 bottom-3 -left-1.5 w-3 cursor-ew-resize"
        />
        <div
          onPointerDown={startDrag('e')}
          className="pointer-events-auto absolute top-3 bottom-3 -right-1.5 w-3 cursor-ew-resize"
        />

        {/* 4 Corner resize handles */}
        <div
          onPointerDown={startDrag('nw')}
          className="pointer-events-auto absolute -top-2 -left-2 w-4 h-4 rounded-full bg-[#38bdf8] border-2 border-[#0f172a] shadow cursor-nwse-resize hover:scale-125 transition-transform"
        />
        <div
          onPointerDown={startDrag('ne')}
          className="pointer-events-auto absolute -top-2 -right-2 w-4 h-4 rounded-full bg-[#38bdf8] border-2 border-[#0f172a] shadow cursor-nesw-resize hover:scale-125 transition-transform"
        />
        <div
          onPointerDown={startDrag('sw')}
          className="pointer-events-auto absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-[#38bdf8] border-2 border-[#0f172a] shadow cursor-nesw-resize hover:scale-125 transition-transform"
        />
        <div
          onPointerDown={startDrag('se')}
          className="pointer-events-auto absolute -bottom-2 -right-2 w-4 h-4 rounded-full bg-[#38bdf8] border-2 border-[#0f172a] shadow cursor-nwse-resize hover:scale-125 transition-transform"
        />
      </div>
    </div>
  );
}

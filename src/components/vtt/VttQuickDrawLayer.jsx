import { useEffect, useRef, useState } from 'react';

const QUICK_DRAW_LIFETIME_MS = 4500;

export const QUICK_DRAW_COLORS = [
  { id: 'gold',    hex: '#f5d07a', label: 'Dorado' },
  { id: 'crimson', hex: '#ef4444', label: 'Carmesí' },
  { id: 'azure',   hex: '#38bdf8', label: 'Zafiro' },
  { id: 'emerald', hex: '#4ade80', label: 'Esmeralda' },
  { id: 'white',   hex: '#f8fafc', label: 'Blanco' },
];

export const QUICK_DRAW_SIZES = [
  { id: 'sm', px: 3, label: 'Fino' },
  { id: 'md', px: 5.5, label: 'Medio' },
  { id: 'lg', px: 9.5, label: 'Grueso' },
];

function buildArrowHeadPoints(x1, y1, x2, y2, size = 16) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const spread = 0.52;
  const ax = x2 - size * Math.cos(angle - spread);
  const ay = y2 - size * Math.sin(angle - spread);
  const bx = x2 - size * Math.cos(angle + spread);
  const by = y2 - size * Math.sin(angle + spread);
  return `${x2.toFixed(1)},${y2.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
}

/**
 * Ephemeral tactical quick-draw layer (freehand strokes + arrows) rendered
 * directly inside the transformed VTT map layer so strokes lock 1:1 to zoom/pan.
 */
export function VttQuickDrawSvg({
  refW,
  refH,
  strokes,
  setStrokes,
  active,
  mode,
  color,
  size,
}) {
  const svgRef = useRef(null);
  const [draft, setDraft] = useState(null);

  const getNormPoint = (e) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e) => {
    if (!active || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const p = getNormPoint(e);
    if (!p) return;
    svgRef.current?.setPointerCapture?.(e.pointerId);
    setDraft({
      id: `qd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode,
      color,
      size,
      points: [p],
    });
  };

  const handlePointerMove = (e) => {
    if (!draft) return;
    e.stopPropagation();
    const p = getNormPoint(e);
    if (!p) return;
    setDraft(prev => {
      if (!prev) return null;
      if (prev.mode === 'arrow') {
        return { ...prev, points: [prev.points[0], p] };
      }
      const last = prev.points[prev.points.length - 1];
      const dx = (p.x - last.x) * refW;
      const dy = (p.y - last.y) * refH;
      if (dx * dx + dy * dy < 9) return prev;
      return { ...prev, points: [...prev.points, p] };
    });
  };

  const finishDraft = (e) => {
    if (!draft) return;
    e.stopPropagation();
    const pts = draft.points;
    const isValid = draft.mode === 'arrow'
      ? pts.length === 2 && Math.hypot((pts[1].x - pts[0].x) * refW, (pts[1].y - pts[0].y) * refH) > 6
      : pts.length >= 2;
    if (isValid) {
      setStrokes(prev => [...prev, { ...draft, createdAt: Date.now() }]);
    }
    setDraft(null);
  };

  // Automatically remove strokes after ~4.5s (matches CSS fade-out animation)
  useEffect(() => {
    if (!Array.isArray(strokes) || strokes.length === 0) return undefined;
    const now = Date.now();
    const nextExpiry = strokes.reduce((min, s) => {
      const exp = (s.createdAt || now) + QUICK_DRAW_LIFETIME_MS;
      return Math.min(min, exp);
    }, Infinity);
    const delay = Math.max(50, nextExpiry - now);
    const timer = setTimeout(() => {
      const cutoff = Date.now() - QUICK_DRAW_LIFETIME_MS + 40;
      setStrokes(prev => prev.filter(s => (s.createdAt || 0) > cutoff));
    }, delay);
    return () => clearTimeout(timer);
  }, [strokes, setStrokes]);

  const allStrokes = draft ? [...strokes, draft] : strokes;
  if (!active && allStrokes.length === 0) return null;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDraft}
      onPointerCancel={() => setDraft(null)}
      onMouseDown={e => { if (active) e.stopPropagation(); }}
      className={`absolute inset-0 w-full h-full ${active ? 'cursor-crosshair' : ''}`}
      style={{ zIndex: active ? 43 : 28, pointerEvents: active ? 'all' : 'none', touchAction: active ? 'none' : 'auto' }}
    >
      {/* Invisible hit-surface so empty SVG space always receives pointer drags in all browsers */}
      {active && <rect x="0" y="0" width={refW} height={refH} fill="rgba(0,0,0,0.001)" pointerEvents="all" />}
      {allStrokes.map(s => {
        if (!s.points || s.points.length < 2) return null;
        const isLiveDraft = Boolean(draft && s.id === draft.id);
        const fadeCls = isLiveDraft ? '' : 'vtt-quickdraw-fade';
        if (s.mode === 'arrow') {
          const x1 = s.points[0].x * refW;
          const y1 = s.points[0].y * refH;
          const x2 = s.points[1].x * refW;
          const y2 = s.points[1].y * refH;
          const headSize = Math.max(12, s.size * 3.1);
          return (
            <g key={s.id} className={fadeCls} style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}>
              <line
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={s.color}
                strokeWidth={s.size}
                strokeLinecap="round"
              />
              <polygon
                points={buildArrowHeadPoints(x1, y1, x2, y2, headSize)}
                fill={s.color}
              />
            </g>
          );
        }
        const d = s.points
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${(p.x * refW).toFixed(1)},${(p.y * refH).toFixed(1)}`)
          .join(' ');
        return (
          <path
            key={s.id}
            d={d}
            className={fadeCls}
            fill="none"
            stroke={s.color}
            strokeWidth={s.size}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
          />
        );
      })}
    </svg>
  );
}

/**
 * Compact floating pill bar for quick tactical drawing (freehand, arrow, color, size, undo, clear).
 */
export function VttQuickDrawBar({
  mode,
  setMode,
  color,
  setColor,
  size,
  setSize,
  count,
  onUndo,
  onClear,
  onClose,
}) {
  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#160f09]/95 border border-[#d4a84b]/55 shadow-2xl backdrop-blur-md text-[#f2e0b6]"
    >
      <div className="flex items-center gap-0.5 bg-black/35 p-0.5 rounded-lg border border-[#8b6914]/30">
        <button
          type="button"
          onClick={() => setMode('freehand')}
          title="Mano alzada"
          className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${mode === 'freehand' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:text-white'}`}
        >
          <i className="ph-bold ph-scribble-loop text-xs"></i>
          <span>Trazo</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('arrow')}
          title="Flecha táctica"
          className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${mode === 'arrow' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:text-white'}`}
        >
          <i className="ph-bold ph-arrow-up-right text-xs"></i>
          <span>Flecha</span>
        </button>
      </div>

      <div className="w-px h-5 bg-[#8b6914]/35" />

      <div className="flex items-center gap-1">
        {QUICK_DRAW_COLORS.map(c => (
          <button
            key={c.id}
            type="button"
            onClick={() => setColor(c.hex)}
            title={c.label}
            className={`w-4.5 h-4.5 w-[18px] h-[18px] rounded-full border transition-transform ${color === c.hex ? 'border-white scale-110 ring-1 ring-[#d4a84b]' : 'border-black/60 opacity-80 hover:opacity-100'}`}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>

      <div className="w-px h-5 bg-[#8b6914]/35" />

      <div className="flex items-center gap-0.5">
        {QUICK_DRAW_SIZES.map(sz => (
          <button
            key={sz.id}
            type="button"
            onClick={() => setSize(sz.px)}
            title={`Grosor ${sz.label}`}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${size === sz.px ? 'bg-[#3d2512] border border-[#d4a84b]/70' : 'hover:bg-white/10'}`}
          >
            <span className="rounded-full bg-[#f2e0b6]" style={{ width: Math.min(12, sz.px + 2), height: Math.min(12, sz.px + 2) }} />
          </button>
        ))}
      </div>

      <div className="w-px h-5 bg-[#8b6914]/35" />

      <button
        type="button"
        disabled={count === 0}
        onClick={onUndo}
        title="Deshacer último trazo"
        className="p-1.5 rounded-lg text-[#e2c27f] hover:bg-[#2c1a0e] disabled:opacity-35 transition-colors"
      >
        <i className="ph-bold ph-arrow-u-up-left text-sm"></i>
      </button>
      <button
        type="button"
        disabled={count === 0}
        onClick={onClear}
        title={`Limpiar anotaciones (${count})`}
        className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-[#fca5a5] hover:bg-[#7f1d1d]/40 disabled:opacity-35 flex items-center gap-1 transition-colors"
      >
        <i className="ph-bold ph-trash text-xs"></i>
        {count > 0 && <span>{count}</span>}
      </button>
      <button
        type="button"
        onClick={onClose}
        title="Salir de anotaciones rápidas"
        className="p-1.5 rounded-lg text-[#c9a96e] hover:bg-[#2c1a0e] hover:text-white transition-colors"
      >
        <i className="ph-bold ph-x text-sm"></i>
      </button>
    </div>
  );
}

import { useState, useMemo, useRef, useEffect } from 'react';
import {
  normalizeMapConfig,
  buildGridGeometry,
  getGridStrokeDasharray,
  measureMapDistance,
  formatScaleLabel,
  exportMapToPng,
  fitRectToBounds,
} from '../../utils/mapGrid.js';

/**
 * Computes the rotated stage dimensions and CSS layout for non-destructive
 * crop + rotation so preview, editor, lightbox and PNG export match pixel-for-pixel.
 */
export function computeCroppedStageMetrics(natW, natH, cfg) {
  const safeW = natW || 1600;
  const safeH = natH || 900;
  const rad = (cfg.rotation * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const rotW = safeW * absCos + safeH * absSin;
  const rotH = safeW * absSin + safeH * absCos;

  const cropW = Math.max(1, (cfg.crop.w / 100) * rotW);
  const cropH = Math.max(1, (cfg.crop.h / 100) * rotH);

  return {
    natW: safeW,
    natH: safeH,
    rotW,
    rotH,
    cropW,
    cropH,
    aspect: cropW / cropH,
    stageStyle: {
      position: 'absolute',
      width: `${(100 / cfg.crop.w) * 100}%`,
      height: `${(100 / cfg.crop.h) * 100}%`,
      left: `${-(cfg.crop.x / cfg.crop.w) * 100}%`,
      top: `${-(cfg.crop.y / cfg.crop.h) * 100}%`,
    },
    imgStyle: {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: `${(safeW / rotW) * 100}%`,
      height: `${(safeH / rotH) * 100}%`,
      maxWidth: 'none',
      maxHeight: 'none',
      transform: `translate(-50%, -50%) rotate(${cfg.rotation}deg)`,
      transformOrigin: 'center center',
    },
  };
}

/**
 * Renders the cropped/rotated map image + live SVG grid overlay.
 *
 * Props:
 * - src: image URL or dataURL
 * - mapConfig: { crop, rotation, grid } | null
 * - alt: string
 * - title: string (used for PNG export filename)
 * - interactive: boolean — enables pan/zoom, ruler distance tool, grid toggle & PNG export
 * - maxHeightClass: string (for non-interactive preview mode)
 * - onClick: () => void (in preview mode, e.g. open lightbox)
 * - onError: () => void
 * - showDownload: boolean (default true in interactive mode)
 * - onClose: () => void (optional close button inside interactive toolbar)
 */
export default function MapCanvasView({
  src,
  mapConfig = null,
  alt = 'Mapa',
  title = 'mapa',
  interactive = false,
  maxHeightClass = 'max-h-64',
  className = '',
  onClick = null,
  onError = null,
  showDownload = true,
  onClose = null,
}) {
  const cfg = useMemo(() => normalizeMapConfig(mapConfig), [mapConfig]);
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [showGrid, setShowGrid] = useState(true);
  const [showCoords, setShowCoords] = useState(true);

  // Interactive viewport state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState('pan'); // 'pan' | 'ruler'
  const [ruler, setRuler] = useState(null); // { p1: {x,y}, p2: {x,y} } normalized 0..1
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState('');

  const viewportRef = useRef(null);
  const previewWrapRef = useRef(null);
  const mapBoxRef = useRef(null);
  const dragRef = useRef(null);
  const [availSize, setAvailSize] = useState({ w: 0, h: 0 });

  // Reset natural size & view when src changes
  useEffect(() => {
    setNatSize({ w: 0, h: 0 });
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRuler(null);
  }, [src]);

  // Measure available container so the map box ALWAYS keeps exact aspect ratio
  useEffect(() => {
    const el = interactive ? viewportRef.current : previewWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setAvailSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [interactive]);

  const metrics = useMemo(
    () => computeCroppedStageMetrics(natSize.w, natSize.h, cfg),
    [natSize.w, natSize.h, cfg]
  );

  const refW = 1000;
  const refH = useMemo(() => {
    const h = refW / (metrics.aspect || 1);
    return Number.isFinite(h) && h > 10 ? h : 562.5;
  }, [metrics.aspect]);

  // Exact pixel box dimensions that strictly preserve metrics.aspect (never squashed)
  const fittedBox = useMemo(() => {
    if (interactive) {
      const maxW = Math.max(240, (availSize.w || 800) - 24);
      const maxH = Math.max(200, (availSize.h || 520) - 24);
      return fitRectToBounds(maxW, maxH, metrics.aspect);
    }
    const maxW = Math.max(120, availSize.w || 480);
    // Derive max pixel height from maxHeightClass (max-h-36 = 144, max-h-64 = 256, max-h-72 = 288)
    const maxH = maxHeightClass.includes('36') ? 144
      : maxHeightClass.includes('72') ? 288
      : maxHeightClass.includes('80') ? 320
      : 256;
    return fitRectToBounds(maxW, maxH, metrics.aspect);
  }, [interactive, availSize.w, availSize.h, metrics.aspect, maxHeightClass]);

  const effectiveGrid = useMemo(() => {
    if (!showGrid || cfg.grid.type === 'none') return null;
    return showCoords ? cfg.grid : { ...cfg.grid, coords: 'none' };
  }, [cfg.grid, showGrid, showCoords]);

  const gridGeom = useMemo(
    () => (effectiveGrid ? buildGridGeometry(effectiveGrid, refW, refH) : null),
    [effectiveGrid, refW, refH]
  );

  const rulerMeasurement = useMemo(() => {
    if (!ruler?.p1 || !ruler?.p2) return null;
    return measureMapDistance(ruler.p1, ruler.p2, cfg.grid, refW, refH);
  }, [ruler, cfg.grid, refW, refH]);

  const scaleLabel = useMemo(() => formatScaleLabel(cfg.grid), [cfg.grid]);

  // Helper to convert client pointer to normalized (0..1) coords inside the cropped map box
  const clientToMapNorm = (clientX, clientY) => {
    const rect = mapBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleWheel = (e) => {
    if (!interactive) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoom(z => Math.max(0.5, Math.min(5, Number((z * factor).toFixed(3)))));
  };

  const handlePointerDown = (e) => {
    if (!interactive) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const useRuler = tool === 'ruler' || e.shiftKey;
    if (useRuler) {
      const pt = clientToMapNorm(e.clientX, e.clientY);
      if (pt) {
        dragRef.current = { mode: 'ruler', startPt: pt };
        setRuler({ p1: pt, p2: pt });
      }
      return;
    }

    dragRef.current = {
      mode: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    if (dragRef.current.mode === 'ruler') {
      const pt = clientToMapNorm(e.clientX, e.clientY);
      if (pt) setRuler({ p1: dragRef.current.startPt, p2: pt });
      return;
    }
    if (dragRef.current.mode === 'pan') {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
    }
  };

  const handlePointerUp = (e) => {
    if (dragRef.current) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      dragRef.current = null;
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRuler(null);
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    setExportErr('');
    try {
      await exportMapToPng(src, cfg, title);
    } catch (err) {
      setExportErr(err?.message || 'No se pudo exportar la imagen.');
    } finally {
      setExporting(false);
    }
  };

  const renderMapSurface = (boxExtraStyle = {}, boxExtraClass = '') => (
    <div
      ref={mapBoxRef}
      className={`relative overflow-hidden select-none bg-[#120c07] ${boxExtraClass}`}
      style={{
        aspectRatio: `${metrics.cropW} / ${metrics.cropH}`,
        ...boxExtraStyle,
      }}
    >
      {/* Non-destructive rotated & cropped image stage */}
      <div style={metrics.stageStyle}>
        <img
          src={src}
          alt={alt}
          draggable={false}
          onLoad={e => {
            const w = e.currentTarget.naturalWidth;
            const h = e.currentTarget.naturalHeight;
            if (w && h) setNatSize({ w, h });
          }}
          onError={onError}
          style={metrics.imgStyle}
        />
      </div>

      {/* Live SVG Grid & Coordinates (strict uniform scaling — never squashed) */}
      {gridGeom && (gridGeom.pathD || gridGeom.labels.length > 0) && (
        <svg
          viewBox={`0 0 ${refW} ${refH}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {gridGeom.pathD && (
            <path
              d={gridGeom.pathD}
              fill="none"
              stroke={cfg.grid.color}
              strokeOpacity={cfg.grid.opacity}
              strokeWidth={cfg.grid.lineWidth}
              strokeDasharray={getGridStrokeDasharray(cfg.grid)}
              strokeLinecap={cfg.grid.lineStyle === 'dotted' ? 'round' : undefined}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {gridGeom.labels.length > 0 && (
            <g
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fontWeight="700"
              fontSize={gridGeom.fontSize}
              fill={cfg.grid.color}
              fillOpacity={Math.min(1, cfg.grid.opacity + 0.35)}
              stroke="rgba(0,0,0,0.75)"
              strokeWidth={Math.max(1.8, gridGeom.fontSize * 0.22)}
              paintOrder="stroke"
            >
              {gridGeom.labels.map((lbl, idx) => (
                <text key={idx} x={lbl.x} y={lbl.y} textAnchor={lbl.anchor}>
                  {lbl.text}
                </text>
              ))}
            </g>
          )}
        </svg>
      )}

      {/* Interactive Ruler Overlay */}
      {interactive && ruler?.p1 && ruler?.p2 && (
        <svg
          viewBox={`0 0 ${refW} ${refH}`}
          preserveAspectRatio="xMidYMid meet"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <line
            x1={ruler.p1.x * refW}
            y1={ruler.p1.y * refH}
            x2={ruler.p2.x * refW}
            y2={ruler.p2.y * refH}
            stroke="#1a0e05"
            strokeWidth={6}
            strokeLinecap="round"
            strokeOpacity={0.75}
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={ruler.p1.x * refW}
            y1={ruler.p1.y * refH}
            x2={ruler.p2.x * refW}
            y2={ruler.p2.y * refH}
            stroke="#f5c542"
            strokeWidth={3}
            strokeDasharray="8 6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={ruler.p1.x * refW} cy={ruler.p1.y * refH} r={5} fill="#f5c542" stroke="#1a0e05" strokeWidth={2} />
          <circle cx={ruler.p2.x * refW} cy={ruler.p2.y * refH} r={5} fill="#f5c542" stroke="#1a0e05" strokeWidth={2} />
        </svg>
      )}
    </div>
  );

  // ── Non-interactive compact preview mode ───────────────────────────────────
  if (!interactive) {
    return (
      <div
        ref={previewWrapRef}
        onClick={onClick || undefined}
        className={`relative w-full flex items-center justify-center bg-[#1a120b]/10 overflow-hidden ${onClick ? 'cursor-zoom-in' : ''} ${className}`}
      >
        {renderMapSurface(
          { width: `${fittedBox.width}px`, height: `${fittedBox.height}px` },
          'flex-shrink-0'
        )}
        {scaleLabel && (
          <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-black/65 text-[#f2e0b6] text-[10px] font-mono font-bold pointer-events-none shadow">
            {scaleLabel}
          </div>
        )}
      </div>
    );
  }

  // ── Interactive full viewer (Zoom + Pan + Ruler + Grid toggles + PNG) ──────
  return (
    <div className={`flex flex-col w-full h-full bg-[#120c07] rounded-xl overflow-hidden border border-[#8b6914]/50 ${className}`}>
      {/* Top interactive toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#1f140c] border-b border-[#8b6914]/35 text-[#f2e0b6]">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Tool switcher: Pan vs Ruler */}
          <div className="inline-flex rounded-lg bg-[#2c1a0e] p-0.5 border border-[#8b6914]/35">
            <button
              type="button"
              onClick={() => setTool('pan')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${
                tool === 'pan' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'
              }`}
              title="Arrastrar para mover el mapa"
            >
              <i className="ph-bold ph-hand text-xs"></i>
              <span>Mover</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('ruler')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors ${
                tool === 'ruler' ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'
              }`}
              title="Clic y arrastra para medir distancia (también con Shift + arrastrar)"
            >
              <i className="ph-bold ph-ruler text-xs"></i>
              <span>Regla</span>
            </button>
          </div>

          {/* Zoom controls */}
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-[#2c1a0e] px-1 py-0.5 border border-[#8b6914]/35">
            <button
              type="button"
              onClick={() => setZoom(z => Math.max(0.5, Number((z / 1.25).toFixed(2))))}
              className="px-1.5 py-0.5 text-xs hover:text-[#d4a84b]"
              title="Alejar"
            >
              <i className="ph-bold ph-minus"></i>
            </button>
            <span className="text-[11px] font-mono font-bold px-1.5 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom(z => Math.min(5, Number((z * 1.25).toFixed(2))))}
              className="px-1.5 py-0.5 text-xs hover:text-[#d4a84b]"
              title="Acercar"
            >
              <i className="ph-bold ph-plus"></i>
            </button>
            <button
              type="button"
              onClick={resetView}
              className="px-1.5 py-0.5 text-[10px] font-bold text-[#c9a96e] hover:text-[#f2e0b6] border-l border-[#8b6914]/30 ml-0.5"
              title="Ajustar vista"
            >
              Ajustar
            </button>
          </div>

          {/* Grid & coords quick toggles */}
          {cfg.grid.type !== 'none' && (
            <>
              <button
                type="button"
                onClick={() => setShowGrid(v => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-colors ${
                  showGrid
                    ? 'bg-[#1a5c2a]/30 text-[#9ae6b4] border-[#1a5c2a]/60'
                    : 'bg-[#2c1a0e] text-[#c9a96e] border-[#8b6914]/35'
                }`}
                title="Mostrar u ocultar cuadrícula"
              >
                <i className="ph-bold ph-grid-four text-xs"></i>
                <span className="hidden sm:inline">Grid</span>
              </button>
              {cfg.grid.coords !== 'none' && showGrid && (
                <button
                  type="button"
                  onClick={() => setShowCoords(v => !v)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-colors ${
                    showCoords
                      ? 'bg-[#1a3a6b]/40 text-[#bfdbfe] border-[#38bdf8]/45'
                      : 'bg-[#2c1a0e] text-[#c9a96e] border-[#8b6914]/35'
                  }`}
                  title="Mostrar u ocultar coordenadas"
                >
                  <i className="ph-bold ph-hash text-xs"></i>
                  <span className="hidden sm:inline">Coords</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showDownload && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPng}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-50 text-[#faf4e8] flex items-center gap-1 transition-colors"
              title="Descargar mapa recortado con cuadrícula en PNG"
            >
              <i className={`ph-bold ${exporting ? 'ph-spinner animate-spin' : 'ph-download-simple'} text-xs`}></i>
              <span className="hidden sm:inline">{exporting ? 'Exportando…' : 'Descargar PNG'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#faf4e8] text-[#2c1a0e] hover:bg-[#e8d4a8] flex items-center gap-1 transition-colors"
            >
              <i className="ph-bold ph-x text-xs"></i>
              <span>Cerrar</span>
            </button>
          )}
        </div>
      </div>

      {exportErr && (
        <div className="px-3 py-1.5 bg-[#7a1c1c] text-white text-[11px] flex items-center justify-between gap-2">
          <span>{exportErr}</span>
          <button type="button" onClick={() => setExportErr('')} className="opacity-80 hover:opacity-100">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>
      )}

      {/* Interactive pan/zoom canvas */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 min-h-[320px] flex items-center justify-center overflow-hidden touch-none ${
          tool === 'ruler' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: dragRef.current ? 'none' : 'transform 80ms ease-out',
            maxWidth: '100%',
            maxHeight: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {renderMapSurface(
            {
              width: `${fittedBox.width}px`,
              height: `${fittedBox.height}px`,
            },
            'shadow-2xl rounded flex-shrink-0'
          )}
        </div>

        {/* Floating ruler measurement pill */}
        {rulerMeasurement && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#1a0e05]/90 border border-[#f5c542]/70 text-[#f5c542] text-xs font-mono font-bold shadow-xl flex items-center gap-2">
            <i className="ph-bold ph-ruler text-sm"></i>
            <span>{rulerMeasurement.label}</span>
            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={() => setRuler(null)}
              className="text-[#c9a96e] hover:text-white ml-1"
              title="Limpiar medición"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          </div>
        )}

        {/* Bottom-right scale & hint badge */}
        <div className="absolute bottom-2.5 right-3 flex items-center gap-2 pointer-events-none">
          {scaleLabel && (
            <span className="px-2.5 py-1 rounded-md bg-black/75 border border-[#8b6914]/45 text-[#f2e0b6] text-[11px] font-mono font-bold shadow">
              {scaleLabel}
            </span>
          )}
          <span className="hidden md:inline-block px-2 py-1 rounded-md bg-black/60 text-[#c9a96e] text-[10px]">
            Rueda: zoom · {tool === 'ruler' ? 'Arrastra para medir' : 'Shift + arrastrar: regla'}
          </span>
        </div>
      </div>
    </div>
  );
}

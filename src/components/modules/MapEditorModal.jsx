import { useState, useMemo, useRef, useEffect } from 'react';
import {
  GRID_TYPES,
  COORD_STYLES,
  SCALE_UNITS,
  GRID_COLOR_PRESETS,
  GRID_LINE_STYLES,
  getGridStrokeDasharray,
  DEFAULT_CROP,
  DEFAULT_MAP_CONFIG,
  normalizeMapConfig,
  buildGridGeometry,
  formatScaleLabel,
  exportMapToPng,
  fitRectToBounds,
} from '../../utils/mapGrid.js';
import { computeCroppedStageMetrics } from './MapCanvasView.jsx';
import {
  PRINT_PAPER_SIZES,
  PHYSICAL_CELL_PRESETS,
  PRINT_MARGIN_PRESETS,
  computePrintLayout,
  sheetCode,
  openPrintPosterWindow,
} from '../../utils/mapPrintPoster.js';

const ASPECT_PRESETS = [
  { id: 'free',     label: 'Libre',    ratio: null },
  { id: 'original', label: 'Original', ratio: 'original' },
  { id: '16:9',     label: '16:9',     ratio: 16 / 9 },
  { id: '4:3',      label: '4:3',      ratio: 4 / 3 },
  { id: '1:1',      label: '1:1',      ratio: 1 },
];

const SCALE_PRESETS = [
  { label: '5 ft',      value: 5,   unit: 'ft' },
  { label: '1,5 m',     value: 1.5, unit: 'm' },
  { label: '6 millas',  value: 6,   unit: 'mi' },
  { label: '24 millas', value: 24,  unit: 'mi' },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export default function MapEditorModal({
  imageSrc,
  initialConfig = null,
  title = 'Mapa',
  onSave,
  onClose,
}) {
  const [cfg, setCfg] = useState(() => normalizeMapConfig(initialConfig));
  const [tab, setTab] = useState('grid');
  const [showFineGrid, setShowFineGrid] = useState(false);
  const [showPrintPanel, setShowPrintPanel] = useState(false);
  const [printPaperId, setPrintPaperId] = useState('letter');
  const [printOrientation, setPrintOrientation] = useState('auto');
  const [printCellMm, setPrintCellMm] = useState(25.4);
  const [printMarginMm, setPrintMarginMm] = useState(10);
  const [showPrintOverlay, setShowPrintOverlay] = useState(false);
  const [printingPoster, setPrintingPoster] = useState(false);
  const [aspectLock, setAspectLock] = useState('free');
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [previewZoom, setPreviewZoom] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportErr, setExportErr] = useState('');

  const stageWrapRef = useRef(null);
  const cropStageRef = useRef(null);
  const cropDragRef = useRef(null);
  const [stageBounds, setStageBounds] = useState({ w: 680, h: 460 });

  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Metrics for full rotated image (crop tab) and cropped image (grid tab)
  const fullStageMetrics = useMemo(() => {
    const fullCfg = { ...cfg, crop: DEFAULT_CROP };
    return computeCroppedStageMetrics(natSize.w, natSize.h, fullCfg);
  }, [natSize.w, natSize.h, cfg]);

  const croppedMetrics = useMemo(
    () => computeCroppedStageMetrics(natSize.w, natSize.h, cfg),
    [natSize.w, natSize.h, cfg]
  );

  const refW = 1000;
  const refH = useMemo(() => {
    const h = refW / (croppedMetrics.aspect || 1);
    return Number.isFinite(h) && h > 10 ? h : 562.5;
  }, [croppedMetrics.aspect]);

  const cropBoxPx = useMemo(
    () => fitRectToBounds(Math.max(220, stageBounds.w - 36), Math.max(200, stageBounds.h - 56), fullStageMetrics.aspect),
    [stageBounds.w, stageBounds.h, fullStageMetrics.aspect]
  );

  const gridBoxPx = useMemo(
    () => fitRectToBounds(Math.max(220, stageBounds.w - 36), Math.max(200, stageBounds.h - 44), croppedMetrics.aspect),
    [stageBounds.w, stageBounds.h, croppedMetrics.aspect]
  );

  const gridGeom = useMemo(
    () => (cfg.grid.type !== 'none' ? buildGridGeometry(cfg.grid, refW, refH) : null),
    [cfg.grid, refW, refH]
  );

  const printLayout = useMemo(
    () => (cfg.grid.type !== 'none'
      ? computePrintLayout(cfg.grid, croppedMetrics.aspect, {
          paperId: printPaperId,
          orientation: printOrientation,
          cellSizeMm: printCellMm,
          marginMm: printMarginMm,
        })
      : null),
    [cfg.grid, croppedMetrics.aspect, printPaperId, printOrientation, printCellMm, printMarginMm]
  );

  const handleOpenPrintPoster = async () => {
    setPrintingPoster(true);
    setExportErr('');
    try {
      await openPrintPosterWindow(imageSrc, cfg, title, {
        paperId: printPaperId,
        orientation: printOrientation,
        cellSizeMm: printCellMm,
        marginMm: printMarginMm,
        includeGuide: false,
      });
    } catch (err) {
      setExportErr(err?.message || 'No se pudo generar el imprimible.');
    } finally {
      setPrintingPoster(false);
    }
  };

  const updateCrop = (patch) => {
    setCfg(prev => {
      const next = { ...prev.crop, ...patch };
      next.w = clamp(next.w, 8, 100);
      next.h = clamp(next.h, 8, 100);
      next.x = clamp(next.x, 0, 100 - next.w);
      next.y = clamp(next.y, 0, 100 - next.h);
      return { ...prev, crop: next };
    });
  };

  const updateGrid = (patch) => {
    setCfg(prev => ({ ...prev, grid: { ...prev.grid, ...patch } }));
  };

  const applyAspectPreset = (preset) => {
    setAspectLock(preset.id);
    if (preset.id === 'free') return;
    const stageRatio = fullStageMetrics.rotW / fullStageMetrics.rotH;
    const targetRatio = preset.ratio === 'original' ? stageRatio : preset.ratio;

    // Fit largest rectangle of targetRatio inside 100x100% of stage
    let wPct = 100;
    let hPct = (stageRatio / targetRatio) * 100;
    if (hPct > 100) {
      hPct = 100;
      wPct = (targetRatio / stageRatio) * 100;
    }
    wPct = clamp(wPct, 10, 100);
    hPct = clamp(hPct, 10, 100);
    updateCrop({
      w: Number(wPct.toFixed(2)),
      h: Number(hPct.toFixed(2)),
      x: Number(((100 - wPct) / 2).toFixed(2)),
      y: Number(((100 - hPct) / 2).toFixed(2)),
    });
  };

  const rotateBy = (delta) => {
    setCfg(prev => {
      let next = prev.rotation + delta;
      if (next > 180) next -= 360;
      if (next < -180) next += 360;
      return { ...prev, rotation: Math.round(next) };
    });
  };

  // ── Interactive Crop Box Pointer Handlers ──────────────────────────────────
  const startCropDrag = (mode, e) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = cropStageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const isSingleEdge = mode === 'n' || mode === 's' || mode === 'e' || mode === 'w';
    if (isSingleEdge && aspectLock !== 'free') {
      setAspectLock('free');
    }
    cropDragRef.current = {
      mode, // 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w'
      isSingleEdge,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      orig: { ...cfg.crop },
    };
  };

  const onCropPointerMove = (e) => {
    const d = cropDragRef.current;
    if (!d) return;
    const dxPct = ((e.clientX - d.startX) / d.rect.width) * 100;
    const dyPct = ((e.clientY - d.startY) / d.rect.height) * 100;
    const { x, y, w, h } = d.orig;

    if (d.mode === 'move') {
      updateCrop({
        x: clamp(x + dxPct, 0, 100 - w),
        y: clamp(y + dyPct, 0, 100 - h),
      });
      return;
    }

    const stageRatio = fullStageMetrics.rotW / fullStageMetrics.rotH;
    const presetObj = ASPECT_PRESETS.find(p => p.id === aspectLock);
    const lockedRatio = d.isSingleEdge
      ? null
      : (presetObj?.ratio === 'original' ? stageRatio : presetObj?.ratio);

    let nx = x, ny = y, nw = w, nh = h;
    if (d.mode.includes('e')) {
      nw = clamp(w + dxPct, 8, 100 - x);
    }
    if (d.mode.includes('s')) {
      nh = clamp(h + dyPct, 8, 100 - y);
    }
    if (d.mode.includes('w')) {
      const right = x + w;
      nx = clamp(x + dxPct, 0, right - 8);
      nw = right - nx;
    }
    if (d.mode.includes('n')) {
      const bottom = y + h;
      ny = clamp(y + dyPct, 0, bottom - 8);
      nh = bottom - ny;
    }

    if (lockedRatio) {
      // Keep aspect ratio: hPct = wPct * (stageRatio / lockedRatio)
      const ratioFactor = stageRatio / lockedRatio;
      nh = nw * ratioFactor;
      if (d.mode.includes('n')) {
        ny = (y + h) - nh;
      }
      if (ny < 0) {
        ny = 0;
        nh = y + h;
        nw = nh / ratioFactor;
        if (d.mode.includes('w')) nx = (x + w) - nw;
      }
      if (ny + nh > 100) {
        nh = 100 - ny;
        nw = nh / ratioFactor;
        if (d.mode.includes('w')) nx = (x + w) - nw;
      }
    }

    updateCrop({
      x: Number(nx.toFixed(2)),
      y: Number(ny.toFixed(2)),
      w: Number(nw.toFixed(2)),
      h: Number(nh.toFixed(2)),
    });
  };

  const endCropDrag = (e) => {
    if (cropDragRef.current) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      cropDragRef.current = null;
    }
  };

  const handleExportPng = async () => {
    setExporting(true);
    setExportErr('');
    try {
      await exportMapToPng(imageSrc, cfg, title);
    } catch (err) {
      setExportErr(err?.message || 'No se pudo exportar la imagen.');
    } finally {
      setExporting(false);
    }
  };

  const handleResetAll = () => {
    setCfg({
      crop: { ...DEFAULT_CROP },
      rotation: 0,
      grid: { ...DEFAULT_MAP_CONFIG.grid },
    });
    setAspectLock('free');
    setPreviewZoom(1);
  };

  const scaleLabel = formatScaleLabel(cfg.grid);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Estudio de Mapa: Encuadre y Cuadrícula"
      onClick={onClose}
    >
      <div
        className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#e8d4a8]/80 border-b border-[#8b6914]/40 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-map-trifold text-[#1a5c2a] text-lg flex-shrink-0"></i>
            <div className="min-w-0">
              <h3 className="font-cinzel font-bold text-sm sm:text-base text-[#2c1a0e] truncate">
                Estudio de Mapa — {title || 'Sin título'}
              </h3>
              <p className="text-[10px] text-[#6b4c2a]">
                Encuadre no destructivo y cuadrícula viva (Cuadrados / Hexágonos) sincronizable con jugadores
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#d4a84b]/25 rounded-lg transition-colors"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Main body: Left live canvas + Right controls */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: Live Interactive Stage */}
          <div
            ref={stageWrapRef}
            className="flex-1 min-h-[280px] bg-[#16100b] relative flex flex-col items-center justify-center p-4 overflow-hidden select-none"
          >
            {tab === 'crop' ? (
              <>
                <div
                  ref={cropStageRef}
                  className="relative overflow-hidden shadow-2xl border border-[#8b6914]/40 bg-[#0d0906] flex-shrink-0"
                  style={{
                    width: `${cropBoxPx.width}px`,
                    height: `${cropBoxPx.height}px`,
                  }}
                >
                  {/* Full rotated image */}
                  <img
                    src={imageSrc}
                    alt={title}
                    draggable={false}
                    onLoad={e => {
                      const w = e.currentTarget.naturalWidth;
                      const h = e.currentTarget.naturalHeight;
                      if (w && h) setNatSize({ w, h });
                    }}
                    style={fullStageMetrics.imgStyle}
                  />

                  {/* Dimmed masks outside crop rectangle */}
                  <div
                    className="absolute left-0 top-0 right-0 bg-black/55 pointer-events-none"
                    style={{ height: `${cfg.crop.y}%` }}
                  />
                  <div
                    className="absolute left-0 bottom-0 right-0 bg-black/55 pointer-events-none"
                    style={{ height: `${Math.max(0, 100 - (cfg.crop.y + cfg.crop.h))}%` }}
                  />
                  <div
                    className="absolute left-0 bg-black/55 pointer-events-none"
                    style={{ top: `${cfg.crop.y}%`, height: `${cfg.crop.h}%`, width: `${cfg.crop.x}%` }}
                  />
                  <div
                    className="absolute right-0 bg-black/55 pointer-events-none"
                    style={{
                      top: `${cfg.crop.y}%`,
                      height: `${cfg.crop.h}%`,
                      width: `${Math.max(0, 100 - (cfg.crop.x + cfg.crop.w))}%`,
                    }}
                  />

                  {/* Interactive Crop Rectangle */}
                  <div
                    onPointerDown={e => startCropDrag('move', e)}
                    onPointerMove={onCropPointerMove}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    className="absolute border-2 border-[#f5c542] cursor-move touch-none"
                    style={{
                      left: `${cfg.crop.x}%`,
                      top: `${cfg.crop.y}%`,
                      width: `${cfg.crop.w}%`,
                      height: `${cfg.crop.h}%`,
                      boxShadow: '0 0 0 1px rgba(0,0,0,0.65) inset',
                    }}
                  >
                    {/* Live Print Sheet Cuts overlay inside Crop Box (or rule-of-thirds when off) */}
                    {showPrintOverlay && printLayout ? (
                      <div className="absolute inset-0 pointer-events-none overflow-hidden">
                        {Array.from({ length: printLayout.rowsPages }, (_, r) =>
                          Array.from({ length: printLayout.colsPages }, (_, c) => {
                            const leftPct = ((c * printLayout.printableWidthMm) / printLayout.mapWidthMm) * 100;
                            const topPct = ((r * printLayout.printableHeightMm) / printLayout.mapHeightMm) * 100;
                            const wPct = (Math.min(printLayout.printableWidthMm, printLayout.mapWidthMm - c * printLayout.printableWidthMm) / printLayout.mapWidthMm) * 100;
                            const hPct = (Math.min(printLayout.printableHeightMm, printLayout.mapHeightMm - r * printLayout.printableHeightMm) / printLayout.mapHeightMm) * 100;
                            return (
                              <div
                                key={`${r}_${c}`}
                                style={{
                                  position: 'absolute',
                                  left: `${leftPct}%`,
                                  top: `${topPct}%`,
                                  width: `${wPct}%`,
                                  height: `${hPct}%`,
                                }}
                                className="border-2 border-dashed border-[#38bdf8]/90 bg-[#0284c7]/10 flex items-start justify-start p-1"
                              >
                                <span className="px-1.5 py-0.5 rounded bg-[#0c4a6e]/90 text-[#e0f2fe] text-[10px] font-mono font-black shadow">
                                  {sheetCode(r, c)}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      <div className="absolute inset-0 pointer-events-none">
                        <div className="absolute top-1/3 left-0 right-0 border-t border-white/25" />
                        <div className="absolute top-2/3 left-0 right-0 border-t border-white/25" />
                        <div className="absolute left-1/3 top-0 bottom-0 border-l border-white/25" />
                        <div className="absolute left-2/3 top-0 bottom-0 border-l border-white/25" />
                      </div>
                    )}

                    {/* 4 single-axis edge handles (crop ONLY vertical or ONLY horizontal) */}
                    {[
                      { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 w-10 h-3 cursor-ns-resize', title: 'Recortar borde superior' },
                      { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 w-10 h-3 cursor-ns-resize', title: 'Recortar borde inferior' },
                      { id: 'w', cls: 'top-1/2 -left-1.5 -translate-y-1/2 w-3 h-10 cursor-ew-resize', title: 'Recortar borde izquierdo' },
                      { id: 'e', cls: 'top-1/2 -right-1.5 -translate-y-1/2 w-3 h-10 cursor-ew-resize', title: 'Recortar borde derecho' },
                    ].map(h => (
                      <div
                        key={h.id}
                        title={h.title}
                        onPointerDown={e => startCropDrag(h.id, e)}
                        onPointerMove={onCropPointerMove}
                        onPointerUp={endCropDrag}
                        onPointerCancel={endCropDrag}
                        className={`absolute rounded-full bg-[#f5c542] border-2 border-[#1a0e05] shadow ${h.cls}`}
                      />
                    ))}

                    {/* 4 corner resize handles */}
                    {[
                      { id: 'nw', cls: '-top-2 -left-2 cursor-nwse-resize' },
                      { id: 'ne', cls: '-top-2 -right-2 cursor-nesw-resize' },
                      { id: 'sw', cls: '-bottom-2 -left-2 cursor-nesw-resize' },
                      { id: 'se', cls: '-bottom-2 -right-2 cursor-nwse-resize' },
                    ].map(h => (
                      <div
                        key={h.id}
                        onPointerDown={e => startCropDrag(h.id, e)}
                        onPointerMove={onCropPointerMove}
                        onPointerUp={endCropDrag}
                        onPointerCancel={endCropDrag}
                        className={`absolute w-4 h-4 rounded-full bg-[#f5c542] border-2 border-[#1a0e05] shadow ${h.cls}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-2 text-[11px] text-[#c9a96e] flex items-center gap-3">
                  <span>
                    Recorte: <strong className="font-mono text-[#f2e0b6]">{Math.round(cfg.crop.w)}% × {Math.round(cfg.crop.h)}%</strong>
                  </span>
                  {cfg.rotation !== 0 && (
                    <span>
                      Rotación: <strong className="font-mono text-[#f2e0b6]">{cfg.rotation}°</strong>
                    </span>
                  )}
                  <span className="hidden sm:inline opacity-75">Arrastra los bordes (solo H/V) o las esquinas</span>
                </div>
              </>
            ) : (
              /* GRID TAB: Show cropped view with live SVG grid + preview zoom */
              <>
                <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 bg-black/70 border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#f2e0b6] text-[11px]">
                  <span className="text-[10px] text-[#c9a96e] mr-1">Zoom:</span>
                  {[1, 1.5, 2].map(z => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setPreviewZoom(z)}
                      className={`px-1.5 py-0.5 rounded font-mono font-bold transition-colors ${
                        previewZoom === z ? 'bg-[#d4a84b] text-[#1a0e05]' : 'hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>

                <div className="w-full h-full flex items-center justify-center overflow-auto custom-scrollbar">
                  <div
                    className="relative overflow-hidden shadow-2xl border border-[#8b6914]/50 bg-[#0d0906] flex-shrink-0"
                    style={{
                      width: `${Math.round(gridBoxPx.width * previewZoom)}px`,
                      height: `${Math.round(gridBoxPx.height * previewZoom)}px`,
                    }}
                  >
                    <div style={croppedMetrics.stageStyle}>
                      <img
                        src={imageSrc}
                        alt={title}
                        draggable={false}
                        onLoad={e => {
                          const w = e.currentTarget.naturalWidth;
                          const h = e.currentTarget.naturalHeight;
                          if (w && h) setNatSize({ w, h });
                        }}
                        style={croppedMetrics.imgStyle}
                      />
                    </div>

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

                    {/* Optional live Sheet-Cut Print Preview Overlay (A1, A2, B1...) */}
                    {showPrintOverlay && printLayout && (
                      <div className="absolute inset-0 pointer-events-none">
                        {Array.from({ length: printLayout.rowsPages }, (_, r) =>
                          Array.from({ length: printLayout.colsPages }, (_, c) => {
                            const leftPct = ((c * printLayout.printableWidthMm) / printLayout.mapWidthMm) * 100;
                            const topPct = ((r * printLayout.printableHeightMm) / printLayout.mapHeightMm) * 100;
                            const wPct = (Math.min(printLayout.printableWidthMm, printLayout.mapWidthMm - c * printLayout.printableWidthMm) / printLayout.mapWidthMm) * 100;
                            const hPct = (Math.min(printLayout.printableHeightMm, printLayout.mapHeightMm - r * printLayout.printableHeightMm) / printLayout.mapHeightMm) * 100;
                            return (
                              <div
                                key={`${r}_${c}`}
                                style={{
                                  position: 'absolute',
                                  left: `${leftPct}%`,
                                  top: `${topPct}%`,
                                  width: `${wPct}%`,
                                  height: `${hPct}%`,
                                }}
                                className="border-2 border-dashed border-[#38bdf8]/85 bg-[#0284c7]/10 flex items-start justify-start p-1"
                              >
                                <span className="px-1.5 py-0.5 rounded bg-[#0c4a6e]/90 text-[#e0f2fe] text-[10px] font-mono font-black shadow">
                                  {sheetCode(r, c)}
                                </span>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}

                    {scaleLabel && (
                      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 border border-[#8b6914]/45 text-[#f2e0b6] text-[10px] font-mono font-bold pointer-events-none">
                        {scaleLabel}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Controls sidebar */}
          <div className="w-full lg:w-80 xl:w-96 flex-shrink-0 border-t lg:border-t-0 lg:border-l border-[#8b6914]/35 bg-[#f0e6cc]/70 flex flex-col overflow-hidden">
            {/* Control tabs: Cuadrícula first (primary), Encuadre second */}
            <div className="grid grid-cols-2 gap-1 p-2 bg-[#e8d4a8]/60 border-b border-[#8b6914]/30 flex-shrink-0">
              <button
                type="button"
                onClick={() => setTab('grid')}
                className={`py-1.5 px-3 rounded-lg text-xs font-cinzel font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'grid'
                    ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#d4a84b]/20'
                }`}
              >
                <i className="ph-bold ph-grid-four text-sm"></i>
                <span>Cuadrícula</span>
                {cfg.grid.type !== 'none' && (
                  <span className="w-2 h-2 rounded-full bg-[#4ade80]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('crop')}
                className={`py-1.5 px-3 rounded-lg text-xs font-cinzel font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  tab === 'crop'
                    ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#d4a84b]/20'
                }`}
              >
                <i className="ph-bold ph-crop text-sm"></i>
                <span>Encuadre</span>
              </button>
            </div>

            {/* Scrollable control content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 flex flex-col gap-4">
              {tab === 'crop' ? (
                <>
                  {/* Live Print Sheet Cuts toggle inside Crop tab */}
                  {printLayout && (
                    <div className="bg-[#faf4e8] border border-[#0284c7]/45 rounded-xl p-2.5 space-y-1.5 flex-shrink-0">
                      <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#2c1a0e] cursor-pointer">
                        <span className="inline-flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={showPrintOverlay}
                            onChange={e => setShowPrintOverlay(e.target.checked)}
                            className="accent-[#0284c7]"
                          />
                          <span>Ver cortes de impresión (A1, A2…)</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[#0c4a6e] text-[#e0f2fe] text-[9.5px] font-mono">
                          {printLayout.colsPages}×{printLayout.rowsPages} = {printLayout.totalPages} {printLayout.paperLabel}
                        </span>
                      </label>
                      <div className="text-[10px] text-[#6b4c2a] flex items-center justify-between">
                        <span>Tamaño real: {printLayout.mapWidthCm.toFixed(1)} × {printLayout.mapHeightCm.toFixed(1)} cm</span>
                        <span>1 casilla = {printLayout.cellSizeMm.toFixed(1)} mm</span>
                      </div>
                    </div>
                  )}

                  {/* Aspect ratio presets */}
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1.5">
                      Proporción del recorte
                    </label>
                    <div className="grid grid-cols-5 gap-1">
                      {ASPECT_PRESETS.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyAspectPreset(p)}
                          className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition-colors ${
                            aspectLock === p.id
                              ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                              : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Independent Horizontal / Vertical crop sliders */}
                  <div className="bg-[#faf4e8] border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                        Recorte por eje (sin deformar)
                      </label>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                        <span className="font-bold flex items-center gap-1">
                          <i className="ph-bold ph-arrows-horizontal text-[#8b6914]"></i>
                          Solo Horizontal (Ancho)
                        </span>
                        <span className="font-mono font-bold text-[#2c1a0e]">{Math.round(cfg.crop.w)}%</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        step="1"
                        value={Math.round(cfg.crop.w)}
                        onChange={e => {
                          setAspectLock('free');
                          const nextW = Number(e.target.value);
                          const centerX = cfg.crop.x + cfg.crop.w / 2;
                          updateCrop({
                            w: nextW,
                            x: Number(clamp(centerX - nextW / 2, 0, 100 - nextW).toFixed(2)),
                          });
                        }}
                        className="w-full accent-[#1a3a6b]"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                        <span className="font-bold flex items-center gap-1">
                          <i className="ph-bold ph-arrows-vertical text-[#8b6914]"></i>
                          Solo Vertical (Alto)
                        </span>
                        <span className="font-mono font-bold text-[#2c1a0e]">{Math.round(cfg.crop.h)}%</span>
                      </div>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        step="1"
                        value={Math.round(cfg.crop.h)}
                        onChange={e => {
                          setAspectLock('free');
                          const nextH = Number(e.target.value);
                          const centerY = cfg.crop.y + cfg.crop.h / 2;
                          updateCrop({
                            h: nextH,
                            y: Number(clamp(centerY - nextH / 2, 0, 100 - nextH).toFixed(2)),
                          });
                        }}
                        className="w-full accent-[#1a3a6b]"
                      />
                    </div>
                  </div>

                  {/* Rotation controls */}
                  <div className="bg-[#faf4e8] border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                        Rotación
                      </label>
                      <span className="text-xs font-mono font-bold text-[#2c1a0e]">
                        {cfg.rotation}°
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => rotateBy(-90)}
                        className="py-1.5 rounded-lg text-[11px] font-bold bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/30 flex items-center justify-center gap-1"
                      >
                        <i className="ph-bold ph-arrow-counter-clockwise"></i> -90°
                      </button>
                      <button
                        type="button"
                        onClick={() => setCfg(prev => ({ ...prev, rotation: 0 }))}
                        className="py-1.5 rounded-lg text-[11px] font-bold bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/30"
                      >
                        0°
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateBy(90)}
                        className="py-1.5 rounded-lg text-[11px] font-bold bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/30 flex items-center justify-center gap-1"
                      >
                        +90° <i className="ph-bold ph-arrow-clockwise"></i>
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                        <span>Ángulo fino</span>
                        <span>-45° a +45°</span>
                      </div>
                      <input
                        type="range"
                        min="-45"
                        max="45"
                        step="1"
                        value={clamp(cfg.rotation, -45, 45)}
                        onChange={e => setCfg(prev => ({ ...prev, rotation: Number(e.target.value) }))}
                        className="w-full accent-[#8b6914]"
                      />
                    </div>
                  </div>

                  {/* Quick reset crop */}
                  <button
                    type="button"
                    onClick={() => {
                      setCfg(prev => ({ ...prev, crop: { ...DEFAULT_CROP }, rotation: 0 }));
                      setAspectLock('free');
                    }}
                    className="w-full py-2 rounded-lg text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <i className="ph-bold ph-arrows-out-simple"></i>
                    <span>Restaurar encuadre completo</span>
                  </button>

                  <p className="text-[11px] text-[#6b4c2a] leading-relaxed bg-[#faf4e8]/70 border border-[#8b6914]/20 rounded-lg p-2.5">
                    <i className="ph-bold ph-info text-[#1a3a6b] mr-1"></i>
                    La imagen original siempre se conserva intacta. Puedes volver a ajustar o ampliar el encuadre en cualquier momento.
                  </p>
                </>
              ) : (
                <>
                  {/* Grid Type Selector */}
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1.5">
                      Tipo de cuadrícula
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {GRID_TYPES.map(gt => (
                        <button
                          key={gt.id}
                          type="button"
                          onClick={() => updateGrid({ type: gt.id })}
                          className={`py-2 px-2.5 rounded-lg text-xs font-bold border flex items-center gap-2 transition-colors ${
                            cfg.grid.type === gt.id
                              ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b] shadow-sm'
                              : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          <i className={`ph-bold ${gt.icon} text-sm`}></i>
                          <span>{gt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {cfg.grid.type !== 'none' && (
                    <>
                      {/* Essential Grid Controls: Size, Line Style, Color & Opacity */}
                      <div className="bg-[#faf4e8] border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-3">
                        {/* Columns (Cell Size) */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                              Columnas (tamaño)
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateGrid({ columns: clamp(cfg.grid.columns - 1, 4, 80) })}
                                className="w-5 h-5 rounded bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] text-xs font-bold"
                              >
                                −
                              </button>
                              <input
                                type="number"
                                min="4"
                                max="80"
                                step="0.5"
                                value={cfg.grid.columns}
                                onChange={e => {
                                  const v = parseFloat(e.target.value);
                                  if (!Number.isNaN(v)) updateGrid({ columns: clamp(v, 4, 80) });
                                }}
                                className="w-12 text-center text-xs font-mono font-bold bg-white border border-[#8b6914]/35 rounded py-0.5 text-[#2c1a0e]"
                              />
                              <button
                                type="button"
                                onClick={() => updateGrid({ columns: clamp(cfg.grid.columns + 1, 4, 80) })}
                                className="w-5 h-5 rounded bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#2c1a0e] text-xs font-bold"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            min="4"
                            max="60"
                            step="0.5"
                            value={clamp(cfg.grid.columns, 4, 60)}
                            onChange={e => updateGrid({ columns: Number(e.target.value) })}
                            className="w-full accent-[#1a3a6b]"
                          />
                        </div>

                        {/* Line Style: Sólida / Guiones / Punteada */}
                        <div className="pt-2 border-t border-[#8b6914]/15">
                          <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1.5">
                            Estilo de línea
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {GRID_LINE_STYLES.map(ls => (
                              <button
                                key={ls.id}
                                type="button"
                                onClick={() => updateGrid({ lineStyle: ls.id })}
                                className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold border flex flex-col items-center gap-1 transition-colors ${
                                  (cfg.grid.lineStyle || 'solid') === ls.id
                                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                    : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                }`}
                              >
                                <svg width="34" height="6" viewBox="0 0 34 6" className="overflow-visible">
                                  <line
                                    x1="1"
                                    y1="3"
                                    x2="33"
                                    y2="3"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                    strokeDasharray={ls.id === 'dashed' ? '6 4' : ls.id === 'dotted' ? '1.5 4.5' : undefined}
                                    strokeLinecap={ls.id === 'dotted' ? 'round' : undefined}
                                  />
                                </svg>
                                <span>{ls.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Color & Opacity */}
                        <div className="pt-2 border-t border-[#8b6914]/15 space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                              Color
                            </label>
                            <div className="flex items-center gap-1.5">
                              {GRID_COLOR_PRESETS.map(c => (
                                <button
                                  key={c.hex}
                                  type="button"
                                  onClick={() => updateGrid({ color: c.hex })}
                                  title={c.label}
                                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                                    cfg.grid.color.toLowerCase() === c.hex
                                      ? 'border-[#1a3a6b] scale-110 shadow'
                                      : 'border-[#8b6914]/40 hover:scale-105'
                                  }`}
                                  style={{ backgroundColor: c.hex }}
                                />
                              ))}
                              <input
                                type="color"
                                value={cfg.grid.color}
                                onChange={e => updateGrid({ color: e.target.value })}
                                title="Color personalizado"
                                className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                              <span className="font-bold">Opacidad</span>
                              <span className="font-mono">{Math.round(cfg.grid.opacity * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min="0.05"
                              max="1"
                              step="0.05"
                              value={cfg.grid.opacity}
                              onChange={e => updateGrid({ opacity: Number(e.target.value) })}
                              className="w-full accent-[#8b6914]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Quick Scale */}
                      <div className="bg-[#faf4e8] border border-[#8b6914]/25 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                            Escala
                          </label>
                          <div className="flex flex-wrap gap-1">
                            {SCALE_PRESETS.map(sp => (
                              <button
                                key={sp.label}
                                type="button"
                                onClick={() => updateGrid({ scaleValue: sp.value, scaleUnit: sp.unit })}
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                                  cfg.grid.scaleValue === sp.value && cfg.grid.scaleUnit === sp.unit
                                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                    : 'bg-[#f0e6cc] hover:bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/25'
                                }`}
                              >
                                {sp.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[#6b4c2a] whitespace-nowrap">
                            1 {cfg.grid.type === 'square' ? 'casilla' : 'hex'} =
                          </span>
                          <input
                            type="number"
                            min="0.1"
                            step="0.5"
                            value={cfg.grid.scaleValue}
                            onChange={e => {
                              const v = parseFloat(e.target.value);
                              if (!Number.isNaN(v) && v > 0) updateGrid({ scaleValue: v });
                            }}
                            className="w-16 text-center text-xs font-mono font-bold bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-[#2c1a0e]"
                          />
                          <select
                            value={cfg.grid.scaleUnit}
                            onChange={e => updateGrid({ scaleUnit: e.target.value })}
                            className="flex-1 text-xs font-bold bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e] cursor-pointer"
                          >
                            {SCALE_UNITS.map(u => (
                              <option key={u.id} value={u.id}>{u.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Collapsible Fine Tuning: Offset X/Y, Line Width & Coordinates */}
                      <div className="bg-[#faf4e8] border border-[#8b6914]/25 rounded-xl overflow-hidden flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowFineGrid(v => !v)}
                          className="w-full px-3 py-2 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-[#5c3317] hover:bg-[#e8d4a8]/50 transition-colors"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <i className="ph-bold ph-sliders-horizontal text-xs text-[#8b6914]"></i>
                            <span>Ajuste fino y coordenadas</span>
                          </span>
                          <i className={`ph-bold ${showFineGrid ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                        </button>

                        {showFineGrid && (
                          <div className="px-3 pb-3 pt-1.5 border-t border-[#8b6914]/15 flex flex-col gap-3">
                            {/* Offset X / Y */}
                            <div className="grid grid-cols-2 gap-2.5">
                              <div>
                                <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                                  <span className="font-bold">Desplaz. X</span>
                                  <span className="font-mono">{cfg.grid.offsetX}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="-100"
                                  max="100"
                                  step="1"
                                  value={cfg.grid.offsetX}
                                  onChange={e => updateGrid({ offsetX: Number(e.target.value) })}
                                  className="w-full accent-[#8b6914]"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                                  <span className="font-bold">Desplaz. Y</span>
                                  <span className="font-mono">{cfg.grid.offsetY}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="-100"
                                  max="100"
                                  step="1"
                                  value={cfg.grid.offsetY}
                                  onChange={e => updateGrid({ offsetY: Number(e.target.value) })}
                                  className="w-full accent-[#8b6914]"
                                />
                              </div>
                            </div>

                            {(cfg.grid.offsetX !== 0 || cfg.grid.offsetY !== 0) && (
                              <button
                                type="button"
                                onClick={() => updateGrid({ offsetX: 0, offsetY: 0 })}
                                className="text-[10px] font-bold text-[#8b6914] hover:text-[#2c1a0e] self-end underline"
                              >
                                Centrar desplazamiento (0, 0)
                              </button>
                            )}

                            {/* Line Width */}
                            <div>
                              <div className="flex items-center justify-between text-[10px] text-[#6b4c2a] mb-0.5">
                                <span className="font-bold">Grosor de línea</span>
                                <span className="font-mono">{cfg.grid.lineWidth.toFixed(1)}</span>
                              </div>
                              <input
                                type="range"
                                min="0.5"
                                max="4"
                                step="0.1"
                                value={cfg.grid.lineWidth}
                                onChange={e => updateGrid({ lineWidth: Number(e.target.value) })}
                                className="w-full accent-[#8b6914]"
                              />
                            </div>

                            {/* Coordinates */}
                            <div className="pt-2 border-t border-[#8b6914]/15">
                              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1.5">
                                Coordenadas en casillas
                              </label>
                              <div className="grid grid-cols-3 gap-1">
                                {COORD_STYLES.map(cs => (
                                  <button
                                    key={cs.id}
                                    type="button"
                                    onClick={() => updateGrid({ coords: cs.id })}
                                    className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                      cfg.grid.coords === cs.id
                                        ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                        : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                    }`}
                                  >
                                    {cs.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* ── AJUSTAR PARA IMPRESIÓN 1:1 (Hojas Carta / A4 con márgenes y guías) ── */}
                      {printLayout && (
                        <div className="bg-[#faf4e8] border-2 border-[#16a34a]/55 rounded-xl overflow-hidden flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowPrintPanel(v => !v)}
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] font-bold uppercase tracking-wider text-[#2c1a0e] bg-[#16a34a]/15 hover:bg-[#16a34a]/25 transition-colors"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <i className="ph-bold ph-printer text-sm text-[#16a34a]"></i>
                              <span>Ajustar para Impresión (1:1)</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded-full bg-[#1a5c2a] text-white text-[9.5px] font-mono">
                                {printLayout.totalPages} {printLayout.paperLabel}
                              </span>
                              <i className={`ph-bold ${showPrintPanel ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                            </span>
                          </button>

                          {showPrintPanel && (
                            <div className="p-3 space-y-2.5 border-t border-[#16a34a]/25 text-[11px]">
                              {/* Live physical dimensions summary */}
                              <div className="rounded-lg bg-[#e8d4a8]/65 border border-[#16a34a]/45 px-2.5 py-2 text-[#2c1a0e] space-y-0.5">
                                <div className="font-bold flex items-center justify-between">
                                  <span>Tamaño real: {printLayout.mapWidthCm.toFixed(1)} × {printLayout.mapHeightCm.toFixed(1)} cm</span>
                                  <span className="font-mono text-[10px] text-[#6b4c2a]">
                                    {printLayout.mapWidthIn.toFixed(1)}" × {printLayout.mapHeightIn.toFixed(1)}"
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-[#5c3317]">
                                  <strong>{printLayout.colsPages} × {printLayout.rowsPages} = {printLayout.totalPages} hojas {printLayout.paperLabel}</strong> ({printLayout.orientation === 'landscape' ? 'Horizontal' : 'Vertical'} · margen {printLayout.marginMm} mm)
                                </div>
                              </div>

                              {/* Physical cell size */}
                              <div>
                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">
                                  <span>Tamaño físico por {cfg.grid.type === 'square' ? 'casilla' : 'hex'}</span>
                                  <span className="font-mono text-[#2c1a0e]">{printCellMm.toFixed(1)} mm</span>
                                </div>
                                <div className="grid grid-cols-2 gap-1">
                                  {PHYSICAL_CELL_PRESETS.map(p => (
                                    <button
                                      key={p.label}
                                      type="button"
                                      onClick={() => setPrintCellMm(p.mm)}
                                      className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                        Math.abs(printCellMm - p.mm) < 0.05
                                          ? 'bg-[#1a5c2a] text-white border-[#1a5c2a]'
                                          : 'bg-[#f0e6cc] text-[#2c1a0e] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                      }`}
                                    >
                                      {p.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Paper & Orientation */}
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">
                                    Hoja
                                  </label>
                                  <select
                                    value={printPaperId}
                                    onChange={e => setPrintPaperId(e.target.value)}
                                    className="w-full text-xs font-bold bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[#2c1a0e]"
                                  >
                                    {PRINT_PAPER_SIZES.map(p => (
                                      <option key={p.id} value={p.id}>{p.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">
                                    Orientación
                                  </label>
                                  <select
                                    value={printOrientation}
                                    onChange={e => setPrintOrientation(e.target.value)}
                                    className="w-full text-xs font-bold bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[#2c1a0e]"
                                  >
                                    <option value="auto">Auto (menos hojas)</option>
                                    <option value="portrait">Vertical</option>
                                    <option value="landscape">Horizontal</option>
                                  </select>
                                </div>
                              </div>

                              {/* Margin selector */}
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">
                                  Margen para guías y corte
                                </label>
                                <div className="grid grid-cols-3 gap-1">
                                  {PRINT_MARGIN_PRESETS.map(mp => (
                                    <button
                                      key={mp.mm}
                                      type="button"
                                      onClick={() => setPrintMarginMm(mp.mm)}
                                      className={`py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                        printMarginMm === mp.mm
                                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                          : 'bg-[#f0e6cc] text-[#2c1a0e] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                      }`}
                                    >
                                      {mp.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Toggle sheet overlay */}
                              <div className="pt-1">
                                <label className="flex items-center gap-2 text-[10.5px] text-[#2c1a0e] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={showPrintOverlay}
                                    onChange={e => setShowPrintOverlay(e.target.checked)}
                                    className="accent-[#0284c7]"
                                  />
                                  <span>Ver cortes de hojas (A1, A2…) sobre el mapa</span>
                                </label>
                              </div>

                              <button
                                type="button"
                                disabled={printingPoster}
                                onClick={handleOpenPrintPoster}
                                className="w-full py-2 px-3 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                              >
                                <i className={`ph-bold ${printingPoster ? 'ph-spinner animate-spin' : 'ph-printer'} text-sm`}></i>
                                <span>{printingPoster ? 'Preparando hojas…' : 'Generar Imprimible / PDF (1:1)'}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/70 border-t border-[#8b6914]/40 flex-shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPng}
              className="text-xs font-bold bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-50 text-[#faf4e8] px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <i className={`ph-bold ${exporting ? 'ph-spinner animate-spin' : 'ph-download-simple'}`}></i>
              <span>{exporting ? 'Exportando…' : 'Descargar PNG'}</span>
            </button>
            {printLayout && (
              <button
                type="button"
                disabled={printingPoster}
                onClick={handleOpenPrintPoster}
                title={`Imprimir o guardar PDF en ${printLayout.totalPages} hojas ${printLayout.paperLabel} a escala exacta 1:1`}
                className="text-xs font-bold bg-[#0c4a6e] hover:bg-[#075985] disabled:opacity-50 text-[#e0f2fe] px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <i className={`ph-bold ${printingPoster ? 'ph-spinner animate-spin' : 'ph-printer'}`}></i>
                <span>{printingPoster ? 'Preparando…' : `Imprimir / PDF (${printLayout.totalPages} ${printLayout.paperLabel})`}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetAll}
              className="text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 px-3 py-1.5 rounded-lg transition-colors"
            >
              Restaurar todo
            </button>
            {exportErr && (
              <span className="text-[11px] text-[#7a1c1c] font-semibold">{exportErr}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/35 px-3.5 py-1.5 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => onSave?.(cfg)}
              className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-4 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <i className="ph-bold ph-check"></i>
              <span>Guardar encuadre y grid</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

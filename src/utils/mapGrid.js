// ─────────────────────────────────────────────────────────────────────────────
// mapGrid.js — Pure geometry, coordinate formatting, distance measurement and
// high-res PNG export for Square & Hex (pointy-top / flat-top) battle/world maps.
//
// All coordinates and crop bounds are normalized (0..100%) relative to the
// cropped map viewport so the grid looks 100% identical across:
//   - DM preview card
//   - DM Map Editor modal
//   - DM interactive lightbox (with ruler)
//   - Player shared view (mobile & desktop)
//   - Exported PNG
// ─────────────────────────────────────────────────────────────────────────────

export const GRID_TYPES = [
  { id: 'none',       label: 'Sin grid',      short: 'Ninguno',   icon: 'ph-prohibit'      },
  { id: 'square',     label: 'Cuadrados',     short: 'Cuadrados', icon: 'ph-grid-four'     },
  { id: 'hex-pointy', label: 'Hex (punta)',   short: 'Hex Punta', icon: 'ph-hexagon'       },
  { id: 'hex-flat',   label: 'Hex (plano)',   short: 'Hex Plano', icon: 'ph-polygon'       },
];

export const COORD_STYLES = [
  { id: 'none',   label: 'Ocultas' },
  { id: 'alnum',  label: 'A1, B2' },
  { id: 'hexnum', label: '0101 (Hexcrawl)' },
];

export const SCALE_UNITS = [
  { id: 'ft',       label: 'pies (ft)',  short: 'ft' },
  { id: 'm',        label: 'metros (m)', short: 'm' },
  { id: 'mi',       label: 'millas',     short: 'mi' },
  { id: 'km',       label: 'kilómetros', short: 'km' },
  { id: 'casillas', label: 'casillas',   short: 'cas.' },
];

export const GRID_COLOR_PRESETS = [
  { hex: '#ffffff', label: 'Blanco' },
  { hex: '#1a120b', label: 'Negro' },
  { hex: '#d4a84b', label: 'Dorado' },
  { hex: '#38bdf8', label: 'Cian' },
  { hex: '#ef4444', label: 'Rojo' },
  { hex: '#4ade80', label: 'Verde' },
];

export const GRID_LINE_STYLES = [
  { id: 'solid',  label: 'Sólida'   },
  { id: 'dashed', label: 'Guiones'  },
  { id: 'dotted', label: 'Punteada' },
];

export function getGridStrokeDasharray(grid) {
  const style = grid?.lineStyle || 'solid';
  if (style === 'dashed') return '6 5';
  if (style === 'dotted') return '1.5 5';
  return undefined;
}

export const DEFAULT_CROP = { x: 0, y: 0, w: 100, h: 100 };

export const DEFAULT_GRID = {
  type: 'none',        // 'none' | 'square' | 'hex-pointy' | 'hex-flat'
  columns: 20,         // number of cells across the cropped viewport width (4..80)
  offsetX: 0,          // -100..100 (% of one cell width)
  offsetY: 0,          // -100..100 (% of one cell height)
  color: '#ffffff',
  opacity: 0.45,       // 0.05..1
  lineWidth: 1.2,      // 0.5..4 (in reference px for 1000px wide viewport)
  lineStyle: 'solid',  // 'solid' | 'dashed' | 'dotted'
  coords: 'none',      // 'none' | 'alnum' | 'hexnum'
  scaleValue: 5,       // e.g. 5 ft, 1.5 m, 6 mi
  scaleUnit: 'ft',     // 'ft' | 'm' | 'mi' | 'km' | 'casillas'
};

export const DEFAULT_MAP_CONFIG = {
  crop: { ...DEFAULT_CROP },
  rotation: 0,         // degrees (-180..180)
  grid: { ...DEFAULT_GRID },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Computes the largest (width, height) box with exact ratio `aspect` (w / h)
 * that fits inside (maxW, maxH) without stretching or squashing.
 */
export function fitRectToBounds(maxW, maxH, aspect) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.05 ? aspect : 16 / 9;
  const w = Math.max(1, maxW || 0);
  const h = Math.max(1, maxH || 0);
  if (w / h > safeAspect) {
    const outH = h;
    const outW = outH * safeAspect;
    return { width: Math.round(outW), height: Math.round(outH) };
  }
  const outW = w;
  const outH = outW / safeAspect;
  return { width: Math.round(outW), height: Math.round(outH) };
}

export function normalizeMapConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      crop: { ...DEFAULT_CROP },
      rotation: 0,
      grid: { ...DEFAULT_GRID },
    };
  }
  const c = raw.crop || {};
  const w = clamp(Number(c.w) || 100, 5, 100);
  const h = clamp(Number(c.h) || 100, 5, 100);
  const x = clamp(Number(c.x) || 0, 0, 100 - w);
  const y = clamp(Number(c.y) || 0, 0, 100 - h);

  const g = raw.grid || {};
  const validType = GRID_TYPES.some(t => t.id === g.type) ? g.type : 'none';
  const validCoord = COORD_STYLES.some(s => s.id === g.coords) ? g.coords : 'none';
  const validUnit = SCALE_UNITS.some(u => u.id === g.scaleUnit) ? g.scaleUnit : 'ft';
  const validLineStyle = GRID_LINE_STYLES.some(s => s.id === g.lineStyle) ? g.lineStyle : 'solid';

  return {
    crop: { x, y, w, h },
    rotation: clamp(Number(raw.rotation) || 0, -180, 180),
    grid: {
      type: validType,
      columns: clamp(Number(g.columns) || 20, 4, 80),
      offsetX: clamp(Number(g.offsetX) || 0, -100, 100),
      offsetY: clamp(Number(g.offsetY) || 0, -100, 100),
      color: typeof g.color === 'string' && g.color ? g.color : '#ffffff',
      opacity: clamp(g.opacity !== undefined ? Number(g.opacity) : 0.45, 0.05, 1),
      lineWidth: clamp(Number(g.lineWidth) || 1.2, 0.5, 4),
      lineStyle: validLineStyle,
      coords: validCoord,
      scaleValue: Number(g.scaleValue) > 0 ? Number(g.scaleValue) : 5,
      scaleUnit: validUnit,
    },
  };
}

export function hasCustomMapConfig(raw) {
  if (!raw) return false;
  const cfg = normalizeMapConfig(raw);
  const hasCrop = cfg.crop.x > 0.1 || cfg.crop.y > 0.1 || cfg.crop.w < 99.9 || cfg.crop.h < 99.9;
  const hasRot = Math.abs(cfg.rotation) > 0.1;
  const hasGrid = cfg.grid.type !== 'none';
  return hasCrop || hasRot || hasGrid;
}

/**
 * Converts a 0-based column index into Excel-like letters: 0 -> A, 25 -> Z, 26 -> AA
 */
export function colToLetters(col) {
  let n = Math.max(0, Math.floor(col));
  let out = '';
  while (true) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return out;
}

export function formatCellCoord(col, row, style = 'alnum') {
  if (style === 'hexnum') {
    const c = String(col + 1).padStart(2, '0');
    const r = String(row + 1).padStart(2, '0');
    return `${c}${r}`;
  }
  return `${colToLetters(col)}${row + 1}`;
}

export function formatScaleLabel(grid) {
  if (!grid || grid.type === 'none') return '';
  const unitMeta = SCALE_UNITS.find(u => u.id === grid.scaleUnit);
  const unitText = unitMeta ? unitMeta.short : grid.scaleUnit;
  const val = Number(grid.scaleValue) || 5;
  const valStr = Number.isInteger(val) ? String(val) : String(val).replace('.', ',');
  const cellWord = grid.type === 'square' ? 'casilla' : 'hex';
  return `1 ${cellWord} = ${valStr} ${unitText}`;
}

const SQRT3 = Math.sqrt(3);

/**
 * Computes SVG path strings & optional coordinate labels for a viewport of
 * dimensions (vw, vh). Using a fixed reference width (e.g. 1000) keeps stroke
 * widths & font sizes crisp and consistent across every screen.
 */
export function buildGridGeometry(grid, vw, vh) {
  if (!grid || grid.type === 'none' || vw <= 0 || vh <= 0) {
    return { pathD: '', labels: [], cellStepPx: 50, fontSize: 10 };
  }

  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const offXPct = (Number(grid.offsetX) || 0) / 100;
  const offYPct = (Number(grid.offsetY) || 0) / 100;
  const showCoords = grid.coords && grid.coords !== 'none';

  const parts = [];
  const labels = [];

  if (grid.type === 'square') {
    const cell = vw / cols;
    const ox = offXPct * cell;
    const oy = offYPct * cell;

    // Vertical lines
    const startCol = Math.floor(-ox / cell) - 1;
    const endCol = Math.ceil((vw - ox) / cell) + 1;
    for (let c = startCol; c <= endCol; c++) {
      const x = ox + c * cell;
      if (x >= -1 && x <= vw + 1) {
        parts.push(`M${x.toFixed(2)} 0V${vh.toFixed(2)}`);
      }
    }

    // Horizontal lines
    const startRow = Math.floor(-oy / cell) - 1;
    const endRow = Math.ceil((vh - oy) / cell) + 1;
    for (let r = startRow; r <= endRow; r++) {
      const y = oy + r * cell;
      if (y >= -1 && y <= vh + 1) {
        parts.push(`M0 ${y.toFixed(2)}H${vw.toFixed(2)}`);
      }
    }

    const fontSize = clamp(cell * 0.22, 7, 16);
    if (showCoords && cell >= 16) {
      for (let r = startRow; r < endRow; r++) {
        for (let c = startCol; c < endCol; c++) {
          if (c < 0 || r < 0) continue;
          const x = ox + c * cell;
          const y = oy + r * cell;
          if (x + cell * 0.5 < 0 || x + cell * 0.5 > vw || y + cell * 0.5 < 0 || y + cell * 0.5 > vh) continue;
          labels.push({
            x: x + cell * 0.12,
            y: y + fontSize + cell * 0.08,
            text: formatCellCoord(c, r, grid.coords),
            anchor: 'start',
          });
        }
      }
    }

    return { pathD: parts.join(''), labels, cellStepPx: cell, fontSize };
  }

  if (grid.type === 'hex-pointy') {
    // Pointy-top hexes: width = vw / cols, radius r = hexW / sqrt(3)
    const hexW = vw / cols;
    const r = hexW / SQRT3;
    const hexH = 2 * r;
    const stepX = hexW;
    const stepY = 1.5 * r;
    const ox = offXPct * hexW;
    const oy = offYPct * stepY;

    const startRow = Math.floor((-oy - r) / stepY) - 1;
    const endRow = Math.ceil((vh - oy + r) / stepY) + 1;
    const startCol = Math.floor((-ox - hexW) / stepX) - 1;
    const endCol = Math.ceil((vw - ox + hexW) / stepX) + 1;

    const fontSize = clamp(hexW * 0.2, 7, 15);

    for (let row = startRow; row <= endRow; row++) {
      const rowShift = ((row % 2) + 2) % 2 === 1 ? hexW / 2 : 0;
      const cy = oy + r + row * stepY;
      for (let col = startCol; col <= endCol; col++) {
        const cx = ox + hexW / 2 + col * stepX + rowShift;
        if (cx + hexW < 0 || cx - hexW > vw || cy + r < 0 || cy - r > vh) continue;

        // 6 vertices (angles -90, -30, 30, 90, 150, 210 deg)
        const p0x = cx;                 const p0y = cy - r;
        const p1x = cx + hexW / 2;      const p1y = cy - r / 2;
        const p2x = cx + hexW / 2;      const p2y = cy + r / 2;
        const p3x = cx;                 const p3y = cy + r;
        const p4x = cx - hexW / 2;      const p4y = cy + r / 2;
        const p5x = cx - hexW / 2;      const p5y = cy - r / 2;

        parts.push(
          `M${p0x.toFixed(1)} ${p0y.toFixed(1)}` +
          `L${p1x.toFixed(1)} ${p1y.toFixed(1)}` +
          `L${p2x.toFixed(1)} ${p2y.toFixed(1)}` +
          `L${p3x.toFixed(1)} ${p3y.toFixed(1)}` +
          `L${p4x.toFixed(1)} ${p4y.toFixed(1)}` +
          `L${p5x.toFixed(1)} ${p5y.toFixed(1)}Z`
        );

        if (showCoords && hexW >= 22 && col >= 0 && row >= 0 && cx >= 0 && cx <= vw && cy >= 0 && cy <= vh) {
          labels.push({
            x: cx,
            y: cy - r * 0.42 + fontSize * 0.35,
            text: formatCellCoord(col, row, grid.coords),
            anchor: 'middle',
          });
        }
      }
    }

    return { pathD: parts.join(''), labels, cellStepPx: hexW, fontSize };
  }

  // hex-flat: Flat-top hexes
  // Column center-to-center step = 1.5 * r, so cols columns span roughly (1.5 * cols + 0.5) * r ≈ 1.5 * cols * r
  const stepX = vw / cols;
  const r = stepX / 1.5;
  const hexH = SQRT3 * r;
  const stepY = hexH;
  const ox = offXPct * stepX;
  const oy = offYPct * hexH;

  const startCol = Math.floor((-ox - r) / stepX) - 1;
  const endCol = Math.ceil((vw - ox + r) / stepX) + 1;
  const startRow = Math.floor((-oy - hexH) / stepY) - 1;
  const endRow = Math.ceil((vh - oy + hexH) / stepY) + 1;

  const fontSize = clamp(hexH * 0.2, 7, 15);

  for (let col = startCol; col <= endCol; col++) {
    const colShift = ((col % 2) + 2) % 2 === 1 ? hexH / 2 : 0;
    const cx = ox + r + col * stepX;
    for (let row = startRow; row <= endRow; row++) {
      const cy = oy + hexH / 2 + row * stepY + colShift;
      if (cx + r < 0 || cx - r > vw || cy + hexH < 0 || cy - hexH > vh) continue;

      // 6 vertices (angles 0, 60, 120, 180, 240, 300 deg)
      const p0x = cx + r;         const p0y = cy;
      const p1x = cx + r / 2;     const p1y = cy + hexH / 2;
      const p2x = cx - r / 2;     const p2y = cy + hexH / 2;
      const p3x = cx - r;         const p3y = cy;
      const p4x = cx - r / 2;     const p4y = cy - hexH / 2;
      const p5x = cx + r / 2;     const p5y = cy - hexH / 2;

      parts.push(
        `M${p0x.toFixed(1)} ${p0y.toFixed(1)}` +
        `L${p1x.toFixed(1)} ${p1y.toFixed(1)}` +
        `L${p2x.toFixed(1)} ${p2y.toFixed(1)}` +
        `L${p3x.toFixed(1)} ${p3y.toFixed(1)}` +
        `L${p4x.toFixed(1)} ${p4y.toFixed(1)}` +
        `L${p5x.toFixed(1)} ${p5y.toFixed(1)}Z`
      );

      if (showCoords && hexH >= 22 && col >= 0 && row >= 0 && cx >= 0 && cx <= vw && cy >= 0 && cy <= vh) {
        labels.push({
          x: cx,
          y: cy - hexH * 0.3 + fontSize * 0.35,
          text: formatCellCoord(col, row, grid.coords),
          anchor: 'middle',
        });
      }
    }
  }

  return { pathD: parts.join(''), labels, cellStepPx: hexH, fontSize };
}

/**
 * Measures distance between two normalized points (0..1 in cropped viewport)
 * given viewport aspect (vw, vh) and grid config.
 *
 * Uses discrete D&D 5e/2024 cell-step distance on active grids (avoiding
 * fractional diagonals like "8,7 ft"):
 *  - square:     Chebyshev steps  max(|Δcol|, |Δrow|)
 *  - hex-pointy: Exact odd-r cube hex distance
 *  - hex-flat:   Exact odd-q cube hex distance
 *  - none:       Euclidean fallback
 */
export function measureMapDistance(p1, p2, grid, vw, vh, sizeSquares = 1) {
  const scaleVal = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid?.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid?.scaleUnit || 'ft');

  let cellsValue = 0;

  if (grid && grid.type && grid.type !== 'none') {
    const mult = clamp(Number(sizeSquares) || 1, 1, 4);
    const c1 = snapPointToGrid(p1.x, p1.y, grid, vw, vh, mult);
    const c2 = snapPointToGrid(p2.x, p2.y, grid, vw, vh, mult);

    if (grid.type === 'square') {
      cellsValue = Math.max(Math.abs(c2.col - c1.col), Math.abs(c2.row - c1.row));
    } else if (grid.type === 'hex-pointy') {
      // odd-r offset → cube coordinates
      const q1 = c1.col - Math.floor((c1.row - (((c1.row % 2) + 2) % 2)) / 2);
      const r1 = c1.row;
      const s1 = -q1 - r1;
      const q2 = c2.col - Math.floor((c2.row - (((c2.row % 2) + 2) % 2)) / 2);
      const r2 = c2.row;
      const s2 = -q2 - r2;
      cellsValue = Math.max(Math.abs(q2 - q1), Math.abs(r2 - r1), Math.abs(s2 - s1));
    } else {
      // hex-flat: odd-q offset → cube coordinates
      const q1 = c1.col;
      const r1 = c1.row - Math.floor((c1.col - (((c1.col % 2) + 2) % 2)) / 2);
      const s1 = -q1 - r1;
      const q2 = c2.col;
      const r2 = c2.row - Math.floor((c2.col - (((c2.col % 2) + 2) % 2)) / 2);
      const s2 = -q2 - r2;
      cellsValue = Math.max(Math.abs(q2 - q1), Math.abs(r2 - r1), Math.abs(s2 - s1));
    }
  } else {
    const dx = (p2.x - p1.x) * vw;
    const dy = (p2.y - p1.y) * vh;
    const distPx = Math.hypot(dx, dy);
    const cols = clamp(Number(grid?.columns) || 20, 4, 80);
    const cellPx = vw / cols;
    cellsValue = cellPx > 0 ? Math.round((distPx / cellPx) * 10) / 10 : 0;
  }

  const scaled = cellsValue * scaleVal;
  const scaledDisplay = Number.isInteger(scaled)
    ? scaled
    : (scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10);

  const cellWord = grid?.type === 'square'
    ? (cellsValue === 1 ? 'casilla' : 'casillas')
    : (grid?.type === 'none' ? 'ud.' : 'hex');

  const scaledStr = String(scaledDisplay).replace('.', ',');
  const cellsStr = String(cellsValue).replace('.', ',');

  return {
    cells: cellsValue,
    scaled: scaledDisplay,
    label: grid?.type === 'none'
      ? `${scaledStr} ${unitShort}`
      : `${cellsStr} ${cellWord} · ${scaledStr} ${unitShort}`,
  };
}

/**
 * Loads an image element cleanly (with crossOrigin anonymous fallback for external URLs).
 */
function loadImageForExport(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen para exportar (posible restricción CORS de la URL externa).'));
    img.src = src;
  });
}

/**
 * Renders the cropped + rotated map + SVG grid + coordinates into a crisp PNG
 * and triggers a browser download.
 */
export async function exportMapToPng(imageSrc, rawConfig, title = 'mapa') {
  if (!imageSrc) throw new Error('No hay imagen para exportar.');
  const cfg = normalizeMapConfig(rawConfig);
  const img = await loadImageForExport(imageSrc);

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;

  // 1. Render rotated full image first if rotation != 0
  const rad = (cfg.rotation * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const rotW = Math.round(natW * absCos + natH * absSin);
  const rotH = Math.round(natW * absSin + natH * absCos);

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = rotW;
  stageCanvas.height = rotH;
  const sctx = stageCanvas.getContext('2d');
  sctx.translate(rotW / 2, rotH / 2);
  sctx.rotate(rad);
  sctx.drawImage(img, -natW / 2, -natH / 2);

  // 2. Crop from the rotated stage
  const sx = Math.round((cfg.crop.x / 100) * rotW);
  const sy = Math.round((cfg.crop.y / 100) * rotH);
  const sw = Math.max(1, Math.round((cfg.crop.w / 100) * rotW));
  const sh = Math.max(1, Math.round((cfg.crop.h / 100) * rotH));

  // Preserve full original resolution for large-format printing (up to safe browser canvas limit)
  const maxOut = 8192;
  const scaleOut = Math.min(1, maxOut / Math.max(sw, sh));
  const outW = Math.max(1, Math.round(sw * scaleOut));
  const outH = Math.max(1, Math.round(sh * scaleOut));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');
  ctx.drawImage(stageCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

  // 3. Draw grid & coordinates if enabled
  if (cfg.grid.type !== 'none') {
    const refW = 1000;
    const refH = (outH / outW) * refW;
    const { pathD, labels, fontSize } = buildGridGeometry(cfg.grid, refW, refH);
    const k = outW / refW;

    ctx.save();
    ctx.scale(k, k);
    ctx.globalAlpha = cfg.grid.opacity;
    ctx.strokeStyle = cfg.grid.color;
    ctx.lineWidth = cfg.grid.lineWidth;
    if (cfg.grid.lineStyle === 'dashed') {
      ctx.setLineDash([6, 5]);
    } else if (cfg.grid.lineStyle === 'dotted') {
      ctx.setLineDash([1.5, 5]);
      ctx.lineCap = 'round';
    }
    if (pathD) {
      const p2d = new Path2D(pathD);
      ctx.stroke(p2d);
    }
    ctx.setLineDash([]);

    if (labels.length > 0) {
      ctx.globalAlpha = Math.min(1, cfg.grid.opacity + 0.35);
      ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = labels[0]?.anchor === 'middle' ? 'center' : 'left';
      ctx.lineWidth = Math.max(2, fontSize * 0.22);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillStyle = cfg.grid.color;
      for (const lbl of labels) {
        ctx.strokeText(lbl.text, lbl.x, lbl.y);
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      }
    }
    ctx.restore();
  }

  const safeName = (title || 'mapa')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'mapa';

  const dataUrl = outCanvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${safeName}_grid.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tactical Token Sizing & Grid Snapping (Square, Hex Pointy, Hex Flat)
// ─────────────────────────────────────────────────────────────────────────────
export const TOKEN_SIZES = [
  { squares: 1, label: 'Mediano',      short: '1×1' },
  { squares: 2, label: 'Grande',       short: '2×2' },
  { squares: 3, label: 'Enorme',       short: '3×3' },
  { squares: 4, label: 'Gargantuesco', short: '4×4' },
];

/**
 * Returns the pixel diameter of a token occupying `sizeSquares` cells in a
 * viewport of width `vw` with the given `grid`.
 */
export function getTokenDiameterPx(grid, vw, sizeSquares = 1) {
  const safeVw = Math.max(1, vw || 1000);
  const cols = clamp(Number(grid?.columns) || 20, 4, 80);
  const mult = clamp(Number(sizeSquares) || 1, 1, 4);

  if (grid?.type === 'hex-pointy') {
    const hexW = safeVw / cols;
    return hexW * mult * 0.86;
  }
  if (grid?.type === 'hex-flat') {
    const stepX = safeVw / cols;
    const r = stepX / 1.5;
    const hexH = SQRT3 * r;
    return hexH * mult * 0.86;
  }
  const cell = safeVw / cols;
  return cell * mult * 0.88;
}

/**
 * Snaps a normalized point (normX, normY in 0..1) to the nearest valid grid
 * slot (square center for odd sizes, grid intersection for even 2×2 / 4×4
 * sizes, or nearest hex center for pointy-top / flat-top hex grids).
 */
export function snapPointToGrid(normX, normY, grid, vw, vh, sizeSquares = 1) {
  const safeVw = Math.max(1, vw || 1000);
  const safeVh = Math.max(1, vh || 562.5);
  const nx = clamp(Number(normX) || 0.5, 0.005, 0.995);
  const ny = clamp(Number(normY) || 0.5, 0.005, 0.995);

  if (!grid || grid.type === 'none') {
    return { x: nx, y: ny, col: 0, row: 0, coord: '' };
  }

  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const offXPct = (Number(grid.offsetX) || 0) / 100;
  const offYPct = (Number(grid.offsetY) || 0) / 100;
  const mult = clamp(Number(sizeSquares) || 1, 1, 4);
  const px = nx * safeVw;
  const py = ny * safeVh;
  const coordStyle = grid.coords === 'hexnum' ? 'hexnum' : 'alnum';

  if (grid.type === 'square') {
    const cell = safeVw / cols;
    const ox = offXPct * cell;
    const oy = offYPct * cell;
    const isEven = mult % 2 === 0;
    const col = isEven ? Math.round((px - ox) / cell) : Math.floor((px - ox) / cell);
    const row = isEven ? Math.round((py - oy) / cell) : Math.floor((py - oy) / cell);
    const cx = ox + (isEven ? col : col + 0.5) * cell;
    const cy = oy + (isEven ? row : row + 0.5) * cell;
    return {
      x: clamp(cx / safeVw, 0.005, 0.995),
      y: clamp(cy / safeVh, 0.005, 0.995),
      col,
      row,
      coord: formatCellCoord(Math.max(0, col), Math.max(0, row), coordStyle),
    };
  }

  if (grid.type === 'hex-pointy') {
    const hexW = safeVw / cols;
    const r = hexW / SQRT3;
    const stepX = hexW;
    const stepY = 1.5 * r;
    const ox = offXPct * hexW;
    const oy = offYPct * stepY;

    const approxRow = Math.round((py - oy - r) / stepY);
    let best = { dist: Infinity, cx: px, cy: py, col: 0, row: 0 };

    for (let row = approxRow - 2; row <= approxRow + 2; row++) {
      const rowShift = ((row % 2) + 2) % 2 === 1 ? hexW / 2 : 0;
      const cy = oy + r + row * stepY;
      const approxCol = Math.round((px - ox - hexW / 2 - rowShift) / stepX);
      for (let col = approxCol - 2; col <= approxCol + 2; col++) {
        const cx = ox + hexW / 2 + col * stepX + rowShift;
        const d = (cx - px) ** 2 + (cy - py) ** 2;
        if (d < best.dist) {
          best = { dist: d, cx, cy, col, row };
        }
      }
    }

    return {
      x: clamp(best.cx / safeVw, 0.005, 0.995),
      y: clamp(best.cy / safeVh, 0.005, 0.995),
      col: best.col,
      row: best.row,
      coord: formatCellCoord(Math.max(0, best.col), Math.max(0, best.row), coordStyle),
    };
  }

  // hex-flat
  const stepX = safeVw / cols;
  const r = stepX / 1.5;
  const hexH = SQRT3 * r;
  const stepY = hexH;
  const ox = offXPct * stepX;
  const oy = offYPct * hexH;

  const approxCol = Math.round((px - ox - r) / stepX);
  let best = { dist: Infinity, cx: px, cy: py, col: 0, row: 0 };

  for (let col = approxCol - 2; col <= approxCol + 2; col++) {
    const colShift = ((col % 2) + 2) % 2 === 1 ? hexH / 2 : 0;
    const cx = ox + r + col * stepX;
    const approxRow = Math.round((py - oy - hexH / 2 - colShift) / stepY);
    for (let row = approxRow - 2; row <= approxRow + 2; row++) {
      const cy = oy + hexH / 2 + row * stepY + colShift;
      const d = (cx - px) ** 2 + (cy - py) ** 2;
      if (d < best.dist) {
        best = { dist: d, cx, cy, col, row };
      }
    }
  }

  return {
    x: clamp(best.cx / safeVw, 0.005, 0.995),
    y: clamp(best.cy / safeVh, 0.005, 0.995),
    col: best.col,
    row: best.row,
    coord: formatCellCoord(Math.max(0, best.col), Math.max(0, best.row), coordStyle),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Cell Polygon Geometry, Visible Cell Enumeration & Difficult Terrain Path Cost
// ─────────────────────────────────────────────────────────────────────────────
export function cellKey(col, row) {
  return `${col},${row}`;
}

export function parseCellKey(key) {
  const parts = String(key || '').split(',');
  if (parts.length !== 2) return null;
  const col = parseInt(parts[0], 10);
  const row = parseInt(parts[1], 10);
  if (Number.isNaN(col) || Number.isNaN(row)) return null;
  return { col, row };
}

/**
 * Returns SVG polygon points string + center (cx, cy) + cell width in (vw, vh) space
 * for a single grid cell (col, row).
 */
export function getCellPolygon(col, row, grid, vw, vh) {
  if (!grid || grid.type === 'none' || vw <= 0 || vh <= 0) return null;
  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const offXPct = (Number(grid.offsetX) || 0) / 100;
  const offYPct = (Number(grid.offsetY) || 0) / 100;

  if (grid.type === 'square') {
    const cell = vw / cols;
    const ox = offXPct * cell;
    const oy = offYPct * cell;
    const x = ox + col * cell;
    const y = oy + row * cell;
    return {
      points: `${x.toFixed(1)},${y.toFixed(1)} ${(x + cell).toFixed(1)},${y.toFixed(1)} ${(x + cell).toFixed(1)},${(y + cell).toFixed(1)} ${x.toFixed(1)},${(y + cell).toFixed(1)}`,
      cx: x + cell / 2,
      cy: y + cell / 2,
      size: cell,
    };
  }

  if (grid.type === 'hex-pointy') {
    const hexW = vw / cols;
    const r = hexW / SQRT3;
    const stepX = hexW;
    const stepY = 1.5 * r;
    const ox = offXPct * hexW;
    const oy = offYPct * stepY;
    const rowShift = ((row % 2) + 2) % 2 === 1 ? hexW / 2 : 0;
    const cx = ox + hexW / 2 + col * stepX + rowShift;
    const cy = oy + r + row * stepY;
    const pts = [
      [cx, cy - r],
      [cx + hexW / 2, cy - r / 2],
      [cx + hexW / 2, cy + r / 2],
      [cx, cy + r],
      [cx - hexW / 2, cy + r / 2],
      [cx - hexW / 2, cy - r / 2],
    ];
    return {
      points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
      cx,
      cy,
      size: hexW,
    };
  }

  // hex-flat
  const stepX = vw / cols;
  const r = stepX / 1.5;
  const hexH = SQRT3 * r;
  const stepY = hexH;
  const ox = offXPct * stepX;
  const oy = offYPct * hexH;
  const colShift = ((col % 2) + 2) % 2 === 1 ? hexH / 2 : 0;
  const cx = ox + r + col * stepX;
  const cy = oy + hexH / 2 + row * stepY + colShift;
  const pts = [
    [cx + r, cy],
    [cx + r / 2, cy + hexH / 2],
    [cx - r / 2, cy + hexH / 2],
    [cx - r, cy],
    [cx - r / 2, cy - hexH / 2],
    [cx + r / 2, cy - hexH / 2],
  ];
  return {
    points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
    cx,
    cy,
    size: hexH,
  };
}

/**
 * Enumerates all visible cell keys covering (vw, vh) — used for "Cubrir todo" Fog of War.
 */
export function getAllVisibleCellKeys(grid, vw, vh) {
  if (!grid || grid.type === 'none' || vw <= 0 || vh <= 0) return [];
  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const offXPct = (Number(grid.offsetX) || 0) / 100;
  const offYPct = (Number(grid.offsetY) || 0) / 100;
  const keys = [];

  if (grid.type === 'square') {
    const cell = vw / cols;
    const ox = offXPct * cell;
    const oy = offYPct * cell;
    const startCol = Math.floor(-ox / cell) - 1;
    const endCol = Math.ceil((vw - ox) / cell) + 1;
    const startRow = Math.floor(-oy / cell) - 1;
    const endRow = Math.ceil((vh - oy) / cell) + 1;
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const x = ox + c * cell;
        const y = oy + r * cell;
        if (x + cell >= 0 && x <= vw && y + cell >= 0 && y <= vh) {
          keys.push(cellKey(c, r));
        }
      }
    }
    return keys;
  }

  if (grid.type === 'hex-pointy') {
    const hexW = vw / cols;
    const r = hexW / SQRT3;
    const stepX = hexW;
    const stepY = 1.5 * r;
    const ox = offXPct * hexW;
    const oy = offYPct * stepY;
    const startRow = Math.floor((-oy - r) / stepY) - 1;
    const endRow = Math.ceil((vh - oy + r) / stepY) + 1;
    const startCol = Math.floor((-ox - hexW) / stepX) - 1;
    const endCol = Math.ceil((vw - ox + hexW) / stepX) + 1;
    for (let row = startRow; row <= endRow; row++) {
      const rowShift = ((row % 2) + 2) % 2 === 1 ? hexW / 2 : 0;
      const cy = oy + r + row * stepY;
      for (let col = startCol; col <= endCol; col++) {
        const cx = ox + hexW / 2 + col * stepX + rowShift;
        if (cx + hexW >= 0 && cx - hexW <= vw && cy + r >= 0 && cy - r <= vh) {
          keys.push(cellKey(col, row));
        }
      }
    }
    return keys;
  }

  // hex-flat
  const stepX = vw / cols;
  const r = stepX / 1.5;
  const hexH = SQRT3 * r;
  const stepY = hexH;
  const ox = offXPct * stepX;
  const oy = offYPct * hexH;
  const startCol = Math.floor((-ox - r) / stepX) - 1;
  const endCol = Math.ceil((vw - ox + r) / stepX) + 1;
  const startRow = Math.floor((-oy - hexH) / stepY) - 1;
  const endRow = Math.ceil((vh - oy + hexH) / stepY) + 1;
  for (let col = startCol; col <= endCol; col++) {
    const colShift = ((col % 2) + 2) % 2 === 1 ? hexH / 2 : 0;
    const cx = ox + r + col * stepX;
    for (let row = startRow; row <= endRow; row++) {
      const cy = oy + hexH / 2 + row * stepY + colShift;
      if (cx + r >= 0 && cx - r <= vw && cy + hexH >= 0 && cy - hexH <= vh) {
        keys.push(cellKey(col, row));
      }
    }
  }
  return keys;
}

/**
 * Returns all grid cell keys occupied by a token of `sizeSquares` (1..4) at (normX, normY).
 * Properly handles even-sized creatures (2×2, 4×4) whose centers lie on grid intersections.
 */
export function getOccupiedCellKeys(normX, normY, sizeSquares = 1, grid, vw, vh) {
  if (!grid || grid.type === 'none') return [];
  const mult = clamp(Number(sizeSquares) || 1, 1, 4);
  const snap = snapPointToGrid(normX, normY, grid, vw, vh, mult);

  if (grid.type === 'square') {
    const keys = [];
    if (mult === 1) {
      keys.push(cellKey(snap.col, snap.row));
    } else if (mult === 2) {
      for (let dc = -1; dc <= 0; dc++) {
        for (let dr = -1; dr <= 0; dr++) {
          keys.push(cellKey(snap.col + dc, snap.row + dr));
        }
      }
    } else if (mult === 3) {
      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          keys.push(cellKey(snap.col + dc, snap.row + dr));
        }
      }
    } else {
      for (let dc = -2; dc <= 1; dc++) {
        for (let dr = -2; dr <= 1; dr++) {
          keys.push(cellKey(snap.col + dc, snap.row + dr));
        }
      }
    }
    return keys;
  }

  // Hex grids: center hex + ring-1 neighbors for size >= 2
  const keys = [cellKey(snap.col, snap.row)];
  if (mult >= 2) {
    const isOddRow = (((snap.row % 2) + 2) % 2) === 1;
    const isOddCol = (((snap.col % 2) + 2) % 2) === 1;
    const offsets = grid.type === 'hex-pointy'
      ? (isOddRow
          ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
          : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]])
      : (isOddCol
          ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
          : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]]);
    offsets.forEach(([dc, dr]) => keys.push(cellKey(snap.col + dc, snap.row + dr)));
  }
  return keys;
}

/**
 * Expands a list of cell keys according to brush size (1 = 1×1, 2 = 2×2 / ring-1, 3 = 3×3 / ring-1..2).
 */
export function expandCellKeysByBrushSize(keys, brushSize = 1, grid = null) {
  const sz = clamp(Number(brushSize) || 1, 1, 3);
  if (sz <= 1 || !keys || keys.length === 0) return keys || [];
  const out = new Set();
  for (const k of keys) {
    const parsed = parseCellKey(k);
    if (!parsed) continue;
    const { col, row } = parsed;
    if (!grid || grid.type === 'square') {
      const minD = sz === 2 ? 0 : -1;
      const maxD = sz === 2 ? 1 : 1;
      for (let dc = minD; dc <= maxD; dc++) {
        for (let dr = minD; dr <= maxD; dr++) {
          out.add(cellKey(col + dc, row + dr));
        }
      }
    } else {
      // Hex: size 2 = center + ring 1; size 3 = center + ring 1 + ring 2
      const addNeighbors = (c, r, targetSet) => {
        targetSet.add(cellKey(c, r));
        const isOddRow = (((r % 2) + 2) % 2) === 1;
        const isOddCol = (((c % 2) + 2) % 2) === 1;
        const offsets = grid.type === 'hex-pointy'
          ? (isOddRow
              ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
              : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]])
          : (isOddCol
              ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]]
              : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]]);
        offsets.forEach(([dc, dr]) => targetSet.add(cellKey(c + dc, r + dr)));
      };
      const ring1 = new Set();
      addNeighbors(col, row, ring1);
      ring1.forEach(rk => out.add(rk));
      if (sz >= 3) {
        ring1.forEach(rk => {
          const p = parseCellKey(rk);
          if (p) addNeighbors(p.col, p.row, out);
        });
      }
    }
  }
  return [...out];
}

/**
 * Returns all grid cell keys whose centers lie inside the normalized rectangle (p1..p2).
 */
export function getRectCellKeys(p1, p2, grid, vw, vh) {
  if (!grid || grid.type === 'none' || !p1 || !p2) return [];
  const safeVw = Math.max(1, vw || 1000);
  const safeVh = Math.max(1, vh || 562.5);
  const xMin = Math.min(p1.x, p2.x) * safeVw;
  const xMax = Math.max(p1.x, p2.x) * safeVw;
  const yMin = Math.min(p1.y, p2.y) * safeVh;
  const yMax = Math.max(p1.y, p2.y) * safeVh;

  const all = getAllVisibleCellKeys(grid, safeVw, safeVh);
  const out = [];
  for (const k of all) {
    const parsed = parseCellKey(k);
    if (!parsed) continue;
    const poly = getCellPolygon(parsed.col, parsed.row, grid, safeVw, safeVh);
    if (!poly) continue;
    if (poly.cx >= xMin && poly.cx <= xMax && poly.cy >= yMin && poly.cy <= yMax) {
      out.push(k);
    }
  }
  // Always include at least the snapped start/end cells even for tiny drags
  if (out.length === 0) {
    const s = snapPointToGrid(p1.x, p1.y, grid, safeVw, safeVh, 1);
    out.push(cellKey(s.col, s.row));
  }
  return out;
}

/**
 * Traces all distinct grid cell keys touched by a brush stroke from p1 to p2 (inclusive).
 */
export function traceBrushCellKeys(p1, p2, grid, vw, vh) {
  if (!grid || grid.type === 'none' || !p1 || !p2) return [];
  const baseDist = measureMapDistance(p1, p2, grid, vw, vh, 1).cells || 1;
  const steps = Math.max(4, Math.ceil(baseDist * 5));
  const seen = new Set();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;
    const c = snapPointToGrid(x, y, grid, vw, vh, 1);
    seen.add(cellKey(c.col, c.row));
  }
  return [...seen];
}

/**
 * Traces the sequence of distinct grid cell keys entered along the straight path
 * from p1 to p2 (excluding the starting cell, including the destination cell).
 */
export function traceEnteredCellKeys(p1, p2, grid, vw, vh) {
  if (!grid || grid.type === 'none') return [];
  const start = snapPointToGrid(p1.x, p1.y, grid, vw, vh, 1);
  const end = snapPointToGrid(p2.x, p2.y, grid, vw, vh, 1);
  const startKey = cellKey(start.col, start.row);
  const endKey = cellKey(end.col, end.row);
  if (startKey === endKey) return [];

  const baseDist = measureMapDistance(p1, p2, grid, vw, vh, 1).cells || 1;
  const steps = Math.max(8, Math.ceil(baseDist * 6));
  const visited = new Set([startKey]);
  const entered = [];
  // Tiny perpendicular nudge on exact square diagonals so samples never land dead-on a 4-way corner vertex
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const epsX = grid.type === 'square' && dx !== 0 && dy !== 0 ? 1e-5 : 0;
  const epsY = grid.type === 'square' && dx !== 0 && dy !== 0 ? -1.3e-5 : 0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = p1.x + dx * t + (i < steps ? epsX : 0);
    const y = p1.y + dy * t + (i < steps ? epsY : 0);
    const c = snapPointToGrid(x, y, grid, vw, vh, 1);
    const k = cellKey(c.col, c.row);
    if (!visited.has(k)) {
      visited.add(k);
      entered.push(k);
    }
  }
  if (!visited.has(endKey)) {
    entered.push(endKey);
  }
  return entered;
}

/**
 * Measures tactical movement distance including D&D 5e/2024 Difficult Terrain
 * (each difficult cell entered costs +1 extra cell, i.e., ×2 movement cost).
 */
export function measureMovementWithTerrain(p1, p2, grid, vw, vh, cellLayers = null, sizeSquares = 1) {
  const base = measureMapDistance(p1, p2, grid, vw, vh, sizeSquares);
  if (!grid || grid.type === 'none' || !cellLayers || Object.keys(cellLayers).length === 0) {
    return { ...base, difficultCells: 0, effectiveCells: base.cells };
  }

  const entered = traceEnteredCellKeys(p1, p2, grid, vw, vh);
  const difficultCells = entered.filter(k => Boolean(cellLayers[k]?.difficult)).length;
  if (difficultCells === 0) {
    return { ...base, difficultCells: 0, effectiveCells: base.cells };
  }

  const effectiveCells = base.cells + difficultCells;
  const scaleVal = Number(grid.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid.scaleUnit || 'ft');
  const scaled = effectiveCells * scaleVal;
  const scaledDisplay = Number.isInteger(scaled)
    ? scaled
    : (scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10);
  const cellWord = grid.type === 'square'
    ? (base.cells === 1 ? 'casilla' : 'casillas')
    : 'hex';

  return {
    cells: effectiveCells,
    rawCells: base.cells,
    difficultCells,
    effectiveCells,
    scaled: scaledDisplay,
    label: `${base.cells} ${cellWord} (+${difficultCells} dif.) · ${String(scaledDisplay).replace('.', ',')} ${unitShort}`,
  };
}

/**
 * Measures a multi-segment waypoint path [p0, p1, ..., pn] including Difficult Terrain ×2.
 */
export function measureWaypointPathWithTerrain(points, grid, vw, vh, cellLayers = null, sizeSquares = 1) {
  if (!Array.isArray(points) || points.length < 2) {
    return { cells: 0, rawCells: 0, difficultCells: 0, effectiveCells: 0, scaled: 0, label: '0 ft' };
  }
  if (points.length === 2) {
    return measureMovementWithTerrain(points[0], points[1], grid, vw, vh, cellLayers, sizeSquares);
  }
  let totalRaw = 0;
  let totalDiff = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const seg = measureMovementWithTerrain(points[i], points[i + 1], grid, vw, vh, cellLayers, sizeSquares);
    totalRaw += Number(seg.rawCells ?? seg.cells) || 0;
    totalDiff += Number(seg.difficultCells) || 0;
  }
  const effectiveCells = totalRaw + totalDiff;
  const scaleVal = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid?.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid?.scaleUnit || 'ft');
  const scaled = effectiveCells * scaleVal;
  const scaledDisplay = Number.isInteger(scaled)
    ? scaled
    : (scaled >= 100 ? Math.round(scaled) : Math.round(scaled * 10) / 10);
  const cellWord = grid?.type === 'square'
    ? (totalRaw === 1 ? 'casilla' : 'casillas')
    : (grid?.type === 'none' ? 'ud.' : 'hex');
  const scaledStr = String(scaledDisplay).replace('.', ',');
  const label = totalDiff > 0
    ? `${totalRaw} ${cellWord} (+${totalDiff} dif.) · ${scaledStr} ${unitShort}`
    : `${totalRaw} ${cellWord} · ${scaledStr} ${unitShort}`;

  return {
    cells: effectiveCells,
    rawCells: totalRaw,
    difficultCells: totalDiff,
    effectiveCells,
    scaled: scaledDisplay,
    label,
  };
}

/**
 * Returns true if normalized point `pt` ({ x, y }) lies inside a Spell AoE template
 * (circle, cone, cube, ray), matching the exact pixel geometry rendered in SpellAreaOverlaySvg.
 */
export function isPointInSpellArea(pt, template, grid, vw, vh) {
  if (!pt || !template || !template.p1 || !template.p2) return false;
  const kind = template.kind || 'ruler';
  if (kind === 'ruler') return false;

  const x1 = template.p1.x * vw;
  const y1 = template.p1.y * vh;
  const x2 = template.p2.x * vw;
  const y2 = template.p2.y * vh;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distPx = Math.hypot(dx, dy);
  if (distPx < 3) return false;

  const measure = measureMapDistance(template.p1, template.p2, grid, vw, vh);
  const cols = clamp(Number(grid?.columns) || 20, 4, 80);
  const rawStepX = vw / cols;
  const cellPx = grid?.type === 'hex-flat'
    ? (rawStepX / 1.5) * SQRT3
    : rawStepX;
  const shapeDistPx = (grid && grid.type && grid.type !== 'none' && measure.cells > 0)
    ? measure.cells * cellPx
    : distPx;

  const px = pt.x * vw;
  const py = pt.y * vh;
  const vx = px - x1;
  const vy = py - y1;

  // Small forgiving tolerance (15% of cell) so tokens snapped right on an edge count cleanly
  const tol = cellPx * 0.15;

  if (kind === 'circle') {
    return Math.hypot(vx, vy) <= shapeDistPx + tol;
  }

  const angle = Math.atan2(dy, dx);
  const cosA = Math.cos(-angle);
  const sinA = Math.sin(-angle);
  // Rotate point into template's local frame (origin at p1, +X pointing toward p2)
  const lx = vx * cosA - vy * sinA;
  const ly = vx * sinA + vy * cosA;

  if (kind === 'cone') {
    const halfAngle = Math.atan(0.5);
    const sideLen = shapeDistPx / Math.cos(halfAngle);
    const d = Math.hypot(lx, ly);
    if (lx < -tol || d > sideLen + tol) return false;
    return Math.abs(ly) <= Math.max(0, lx) * 0.5 + tol;
  }

  if (kind === 'cube') {
    const half = shapeDistPx / 2;
    return lx >= -tol && lx <= shapeDistPx + tol && Math.abs(ly) <= half + tol;
  }

  if (kind === 'ray') {
    const halfBand = Math.max(14, cellPx) / 2;
    return lx >= -tol && lx <= shapeDistPx + tol && Math.abs(ly) <= halfBand + tol;
  }

  return false;
}

/**
 * Snaps a normalized point (0..1) to the nearest grid vertex/corner (for wall drawing).
 * For square grids, snaps to grid line intersections; for hex grids, snaps to the nearest hex vertex.
 */
export function snapPointToGridVertex(normX, normY, grid, vw, vh) {
  const x = clamp(normX, 0, 1);
  const y = clamp(normY, 0, 1);
  if (!grid || grid.type === 'none' || vw <= 0 || vh <= 0) {
    return { x, y };
  }

  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const px = x * vw;
  const py = y * vh;

  if (grid.type === 'square') {
    const step = vw / cols;
    const ox = ((Number(grid.offsetX) || 0) / 100) * step;
    const oy = ((Number(grid.offsetY) || 0) / 100) * step;
    const vx = Math.round((px - ox) / step) * step + ox;
    const vy = Math.round((py - oy) / step) * step + oy;
    return {
      x: clamp(vx / vw, 0, 1),
      y: clamp(vy / vh, 0, 1),
    };
  }

  // Hex grids: snap to nearest vertex of the closest hex cell
  const snappedCell = snapPointToGrid(x, y, grid, vw, vh, 1);
  const cx = snappedCell.x * vw;
  const cy = snappedCell.y * vh;
  const isFlat = grid.type === 'hex-flat';
  const r = isFlat ? (vw / cols) / 1.5 : (vw / cols) / SQRT3;
  let bestX = px;
  let bestY = py;
  let bestD = Infinity;
  for (let i = 0; i < 6; i++) {
    const ang = isFlat ? (Math.PI / 3) * i : (Math.PI / 3) * i - Math.PI / 6;
    const vx = cx + r * Math.cos(ang);
    const vy = cy + r * Math.sin(ang);
    const d = Math.hypot(vx - px, vy - py);
    if (d < bestD) {
      bestD = d;
      bestX = vx;
      bestY = vy;
    }
  }
  return {
    x: clamp(bestX / vw, 0, 1),
    y: clamp(bestY / vh, 0, 1),
  };
}

/**
 * Exact 2D segment intersection test between segment AB and segment CD.
 */
export function segmentsIntersect(a, b, c, d) {
  if (!a || !b || !c || !d) return false;
  const eps = 1e-7;
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSeg = (p, q, r) =>
    Math.min(p.x, r.x) - eps <= q.x && q.x <= Math.max(p.x, r.x) + eps &&
    Math.min(p.y, r.y) - eps <= q.y && q.y <= Math.max(p.y, r.y) + eps;

  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);

  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true;
  }
  if (Math.abs(d1) <= eps && onSeg(c, a, d)) return true;
  if (Math.abs(d2) <= eps && onSeg(c, b, d)) return true;
  if (Math.abs(d3) <= eps && onSeg(a, c, b)) return true;
  if (Math.abs(d4) <= eps && onSeg(a, d, b)) return true;
  return false;
}

/**
 * Evaluates a token movement polyline `points` ([{x,y}, ...]) against tactical walls.
 * - 'wall': always blocks players
 * - 'door': blocks when !open, passes freely when open
 * - 'climbable': blocks when !open (requires DM permission), passes with climbing cost when open
 */
/**
 * Finds the earliest solid wall or closed door intersecting the segment origin -> target.
 * If blocked, pulls the target back onto the near side of that obstacle (D&D 5e PHB p. 204).
 */
export function clampPointToFirstWall(origin, target, walls = []) {
  if (!origin || !target || !Array.isArray(walls) || walls.length === 0) {
    return { point: target, hitWall: false };
  }
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  if (Math.hypot(dx, dy) < 1e-5) return { point: target, hitWall: false };

  let bestT = Infinity;
  for (const w of walls) {
    if (!w) continue;
    const kind = w.kind || 'wall';
    const blocks = kind === 'wall' || (kind === 'door' && !w.open);
    if (!blocks) continue;
    const wx = w.x2 - w.x1;
    const wy = w.y2 - w.y1;
    const denom = dx * wy - dy * wx;
    if (Math.abs(denom) < 1e-9) continue;
    const qpx = w.x1 - origin.x;
    const qpy = w.y1 - origin.y;
    const t = (qpx * wy - qpy * wx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;
    if (t > 1e-4 && t <= 1 && u >= 0 && u <= 1 && t < bestT) {
      bestT = t;
    }
  }

  if (!Number.isFinite(bestT)) {
    return { point: target, hitWall: false };
  }
  const safeT = Math.max(0, bestT - 0.012);
  return {
    point: { x: origin.x + dx * safeT, y: origin.y + dy * safeT },
    hitWall: true,
  };
}

export function checkPathAgainstWalls(points = [], walls = []) {
  if (!Array.isArray(points) || points.length < 2 || !Array.isArray(walls) || walls.length === 0) {
    return { blocked: false, blockedBy: null, climbCrossings: 0, hitWallIds: [], climbWallIds: [] };
  }
  let blocked = false;
  let blockedBy = null;
  let climbCrossings = 0;
  const hitSet = new Set();
  const climbSet = new Set();

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    if (!p1 || !p2 || Math.hypot(p2.x - p1.x, p2.y - p1.y) < 1e-5) continue;
    for (const w of walls) {
      if (!w) continue;
      const wp1 = { x: w.x1, y: w.y1 };
      const wp2 = { x: w.x2, y: w.y2 };
      if (!segmentsIntersect(p1, p2, wp1, wp2)) continue;
      const kind = w.kind || 'wall';
      if (kind === 'wall') {
        blocked = true;
        if (!blockedBy) blockedBy = 'wall';
        hitSet.add(w.id);
      } else if (kind === 'door') {
        if (!w.open) {
          blocked = true;
          if (!blockedBy) blockedBy = 'door';
          hitSet.add(w.id);
        }
      } else if (kind === 'climbable') {
        if (!w.open) {
          blocked = true;
          if (!blockedBy) blockedBy = 'climbable';
          hitSet.add(w.id);
        } else {
          climbCrossings += 1;
          climbSet.add(w.id);
        }
      }
    }
  }

  return {
    blocked,
    blockedBy,
    climbCrossings,
    hitWallIds: [...hitSet],
    climbWallIds: [...climbSet],
  };
}

function getGridNeighbors(col, row, gridType) {
  if (gridType === 'square') {
    return [
      [col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1],
      [col + 1, row + 1], [col + 1, row - 1], [col - 1, row + 1], [col - 1, row - 1],
    ];
  }
  if (gridType === 'hex-pointy') {
    const isOdd = ((row % 2) + 2) % 2 === 1;
    const dirs = isOdd
      ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]]
      : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]];
    return dirs.map(([dc, dr]) => [col + dc, row + dr]);
  }
  // hex-flat (odd-q)
  const isOdd = ((col % 2) + 2) % 2 === 1;
  const dirs = isOdd
    ? [[0, -1], [0, 1], [1, 0], [1, 1], [-1, 0], [-1, 1]]
    : [[0, -1], [0, 1], [1, -1], [1, 0], [-1, -1], [-1, 0]];
  return dirs.map(([dc, dr]) => [col + dc, row + dr]);
}

function cellCenterNorm(col, row, grid, vw, vh) {
  const poly = getCellPolygon(col, row, grid, vw, vh);
  if (!poly) return null;
  return { x: poly.cx / vw, y: poly.cy / vh };
}

/**
 * Finds the shortest legal path on the grid from `p1` to `p2` routing around blocking walls/closed doors,
 * respecting difficult terrain (×2 cost) and open climbable barriers (+1 cell cost).
 * Returns { found, path, cells, rawCells, difficultCells, climbCrossings, effectiveCells, climbWallIds, label }.
 */
export function findPathAroundWalls(p1, p2, grid, vw, vh, cellLayers = {}, walls = [], sizeSquares = 1) {
  if (!p1 || !p2 || !grid || grid.type === 'none' || vw <= 0 || vh <= 0) {
    return { found: false, path: [p1, p2].filter(Boolean) };
  }

  const startSnap = snapPointToGrid(p1.x, p1.y, grid, vw, vh, 1);
  const goalSnap = snapPointToGrid(p2.x, p2.y, grid, vw, vh, 1);
  const startKey = cellKey(startSnap.col, startSnap.row);
  const goalKey = cellKey(goalSnap.col, goalSnap.row);

  if (startKey === goalKey) {
    return {
      found: true,
      path: [p1, p2],
      cells: 0,
      rawCells: 0,
      difficultCells: 0,
      climbCrossings: 0,
      effectiveCells: 0,
      climbWallIds: [],
      label: '0 casillas',
    };
  }

  // Determine reasonable map bounds in cell coordinates
  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const maxCol = cols + 4;
  const maxRow = Math.ceil((vh / (vw / cols)) * 1.4) + 6;
  const inBounds = (c, r) => c >= -2 && c <= maxCol && r >= -2 && r <= maxRow;

  const centerCache = new Map();
  const getCenter = (c, r) => {
    const k = cellKey(c, r);
    if (centerCache.has(k)) return centerCache.get(k);
    const pt = cellCenterNorm(c, r, grid, vw, vh);
    centerCache.set(k, pt);
    return pt;
  };

  const goalCenter = getCenter(goalSnap.col, goalSnap.row) || p2;
  const heuristic = (c, r) => {
    const pt = getCenter(c, r);
    if (!pt || !goalCenter) return 0;
    const dx = (pt.x - goalCenter.x) * vw;
    const dy = (pt.y - goalCenter.y) * vh;
    const stepPx = vw / cols;
    return Math.hypot(dx, dy) / Math.max(1, stepPx);
  };

  // A* search with simple binary-like scan (bounded to 2200 expansions for instant 60fps dragging)
  const gScore = new Map([[startKey, 0]]);
  const metaMap = new Map([[startKey, { col: startSnap.col, row: startSnap.row, raw: 0, diff: 0, climb: 0, climbIds: [] }]]);
  const cameFrom = new Map();
  const closed = new Set();
  const open = [{ key: startKey, col: startSnap.col, row: startSnap.row, f: heuristic(startSnap.col, startSnap.row) }];

  let found = false;
  let expansions = 0;
  const MAX_EXPANSIONS = 2200;

  while (open.length > 0 && expansions < MAX_EXPANSIONS) {
    // Pick node with lowest f
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    expansions += 1;

    if (cur.key === goalKey) {
      found = true;
      break;
    }

    const curCenter = getCenter(cur.col, cur.row);
    if (!curCenter) continue;
    const curG = gScore.get(cur.key);
    const curMeta = metaMap.get(cur.key);

    for (const [nc, nr] of getGridNeighbors(cur.col, cur.row, grid.type)) {
      if (!inBounds(nc, nr)) continue;
      const nk = cellKey(nc, nr);
      if (closed.has(nk)) continue;
      const nextCenter = getCenter(nc, nr);
      if (!nextCenter) continue;
      // Keep inside visible map bounds (0..1)
      if (nextCenter.x < -0.02 || nextCenter.x > 1.02 || nextCenter.y < -0.02 || nextCenter.y > 1.02) continue;

      // Check direct edge against walls
      const edgeCheck = checkPathAgainstWalls([curCenter, nextCenter], walls);
      if (edgeCheck.blocked) continue;

      // For square diagonals, prevent squeezing diagonally through the corner of a blocking wall
      if (grid.type === 'square' && nc !== cur.col && nr !== cur.row) {
        const side1 = getCenter(nc, cur.row);
        const side2 = getCenter(cur.col, nr);
        if (side1 && side2) {
          const b1 = checkPathAgainstWalls([curCenter, side1], walls).blocked || checkPathAgainstWalls([side1, nextCenter], walls).blocked;
          const b2 = checkPathAgainstWalls([curCenter, side2], walls).blocked || checkPathAgainstWalls([side2, nextCenter], walls).blocked;
          if (b1 && b2) continue;
        }
      }

      const isDiff = Boolean(cellLayers?.[nk]?.difficult);
      const climbAdd = edgeCheck.climbCrossings || 0;
      const stepCost = 1 + (isDiff ? 1 : 0) + climbAdd;
      // Tiny tie-breaker favors clean straight lines over zig-zags of equal cell count
      const tie = Math.hypot((nextCenter.x - curCenter.x) * vw, (nextCenter.y - curCenter.y) * vh) * 0.0001;
      const tentativeG = curG + stepCost + tie;

      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, cur.key);
        gScore.set(nk, tentativeG);
        metaMap.set(nk, {
          col: nc,
          row: nr,
          raw: curMeta.raw + 1,
          diff: curMeta.diff + (isDiff ? 1 : 0),
          climb: curMeta.climb + climbAdd,
          climbIds: edgeCheck.climbWallIds.length > 0
            ? [...new Set([...curMeta.climbIds, ...edgeCheck.climbWallIds])]
            : curMeta.climbIds,
        });
        open.push({ key: nk, col: nc, row: nr, f: tentativeG + heuristic(nc, nr) });
      }
    }
  }

  if (!found) {
    return { found: false, path: [p1, p2] };
  }

  // Reconstruct cell center path
  const rawPts = [];
  let k = goalKey;
  while (k) {
    const m = metaMap.get(k);
    if (m) {
      const pt = getCenter(m.col, m.row);
      if (pt) rawPts.push(pt);
    }
    k = cameFrom.get(k);
  }
  rawPts.reverse();
  if (rawPts.length >= 2) {
    rawPts[0] = p1;
    rawPts[rawPts.length - 1] = p2;
  }

  // Simplify collinear intermediate points so the polyline looks crisp
  const path = [rawPts[0]];
  for (let i = 1; i < rawPts.length - 1; i++) {
    const a = path[path.length - 1];
    const b = rawPts[i];
    const c = rawPts[i + 1];
    const cross = Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x));
    if (cross > 1e-5) {
      path.push(b);
    }
  }
  if (rawPts.length > 1) path.push(rawPts[rawPts.length - 1]);

  const finalMeta = metaMap.get(goalKey);
  const rawCells = finalMeta.raw;
  const difficultCells = finalMeta.diff;
  const climbCrossings = finalMeta.climb;
  const effectiveCells = rawCells + difficultCells + climbCrossings;

  const scaleVal = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const unit = grid?.scaleUnit || 'ft';
  const unitShort = { ft: 'ft', m: 'm', mi: 'mi', km: 'km' }[unit] || unit;
  const scaled = Math.round(effectiveCells * scaleVal * 10) / 10;
  const scaledStr = Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(1).replace('.', ',');
  const cellWord = grid.type === 'square'
    ? (rawCells === 1 ? 'casilla' : 'casillas')
    : (rawCells === 1 ? 'hex' : 'hexágonos');

  const extras = [];
  if (difficultCells > 0) extras.push(`${difficultCells} dif.`);
  if (climbCrossings > 0) extras.push(`escalar`);
  const label = extras.length > 0
    ? `${rawCells} ${cellWord} (${extras.join(', ')}) · ${scaledStr} ${unitShort}`
    : `${rawCells} ${cellWord} · ${scaledStr} ${unitShort}`;

  return {
    found: true,
    path,
    cells: effectiveCells,
    rawCells,
    difficultCells,
    climbCrossings,
    effectiveCells,
    climbWallIds: finalMeta.climbIds,
    scaled,
    label,
  };
}

/**
 * Computes all grid cell keys visible from `originNorm` ({x, y} in 0..1)
 * within `radiusCells` cells, respecting opaque tactical walls and closed doors
 * (BG3-style progressive exploration line-of-sight).
 */
export function computeVisibleCellKeys(originNorm, radiusCells = 6, grid = null, vw = 1000, vh = 562.5, walls = []) {
  if (!originNorm || !grid || grid.type === 'none' || vw <= 0 || vh <= 0) return [];
  const snapped = snapPointToGrid(originNorm.x, originNorm.y, grid, vw, vh, 1);
  if (!snapped) return [];

  const cols = clamp(Number(grid.columns) || 20, 4, 80);
  const cellPx = vw / cols;
  const maxDistPx = (Math.max(1, Number(radiusCells) || 6) + 0.5) * cellPx;
  const originPx = { x: originNorm.x * vw, y: originNorm.y * vh };

  // Only solid walls and CLOSED doors block line-of-sight (open doors & climbables allow sight)
  const opaqueWalls = (walls || []).filter(
    w => w && (w.kind === 'wall' || (w.kind === 'door' && !w.open))
  );

  // Bounding cell range to avoid scanning the entire map when radius is small
  const pad = Math.ceil((Number(radiusCells) || 6) + 2);
  const minCol = snapped.col - pad;
  const maxCol = snapped.col + pad;
  const minRow = snapped.row - pad;
  const maxRow = snapped.row + pad;

  const visible = [];
  for (let c = minCol; c <= maxCol; c++) {
    for (let r = minRow; r <= maxRow; r++) {
      const poly = getCellPolygon(c, r, grid, vw, vh);
      if (!poly || typeof poly.cx !== 'number' || typeof poly.cy !== 'number') continue;

      const cx = poly.cx;
      const cy = poly.cy;

      // Skip cells completely outside the visible map bounds
      if (cx < -cellPx * 0.5 || cx > vw + cellPx * 0.5 || cy < -cellPx * 0.5 || cy > vh + cellPx * 0.5) {
        continue;
      }

      const distPx = Math.hypot(cx - originPx.x, cy - originPx.y);
      if (distPx > maxDistPx) continue;

      const targetNorm = { x: cx / vw, y: cy / vh };

      // Always see the origin cell itself
      if (c === snapped.col && r === snapped.row) {
        visible.push(cellKey(c, r));
        continue;
      }

      // Check line-of-sight against opaque walls (pull endpoint 2% toward origin so edge-aligned walls don't block the tile on the viewer's side)
      let blocked = false;
      if (opaqueWalls.length > 0) {
        const rayEnd = {
          x: originNorm.x + (targetNorm.x - originNorm.x) * 0.98,
          y: originNorm.y + (targetNorm.y - originNorm.y) * 0.98,
        };
        for (const w of opaqueWalls) {
          if (segmentsIntersect(originNorm, rayEnd, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) {
        visible.push(cellKey(c, r));
      }
    }
  }

  return visible;
}

function normalizeVisionText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Converts the grid's configured cell scale into feet.
 */
export function getFeetPerCell(grid = null) {
  const scaleVal = Math.max(0.5, Number(grid?.scaleValue) || 5);
  const unit = grid?.scaleUnit || 'ft';
  if (unit === 'm') return scaleVal * 3.28084;
  if (unit === 'mi') return scaleVal * 5280;
  if (unit === 'km') return scaleVal * 3280.84;
  return scaleVal;
}

/**
 * Converts a distance in feet into grid cells (clamped between 1 and maxCells).
 */
export function feetToGridCells(ft, grid = null, maxCells = 30) {
  const feetPerCell = Math.max(1, getFeetPerCell(grid));
  return Math.max(1, Math.min(maxCells, Math.round((Number(ft) || 0) / feetPerCell)));
}

const DARKVISION_120_RACES = [
  'drow', 'elfo oscuro', 'duergar', 'enano gris', 'svirfneblin',
  'gnomo de las profundidades', 'deep gnome', 'shadar-kai',
  'enano', 'dwarf', 'orco', 'orc',
];

const DARKVISION_60_RACES = [
  'elfo', 'elf', 'gnomo', 'gnome', 'draconido', 'dragonborn',
  'tiefling', 'tiflin', 'semielfo', 'half-elf', 'semiorco', 'half-orc',
  'aasimar', 'tabaxi', 'goblin', 'hobgoblin', 'bugbear', 'kobold',
  'genasi', 'owlin', 'dhampir', 'hexblood', 'reborn', 'shifter',
  'triton', 'yuan-ti', 'leonin', 'satyr', 'satiro', 'eladrin',
  'sea elf', 'astral elf', 'githyanki', 'githzerai',
];

function extractVisionRangeFt(normText, labelRegex) {
  if (!normText) return 0;
  const rx = new RegExp(`(?:${labelRegex})[^0-9]{0,18}(\\d{1,3})\\s*(m|metros|pies|ft|')?`, 'i');
  const match = normText.match(rx);
  if (!match) return 0;
  const value = parseInt(match[1], 10);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const unit = match[2] || '';
  if (unit === 'm' || unit === 'metros') {
    return Math.round((value * 3.28084) / 5) * 5;
  }
  return value;
}

/**
 * Returns the full D&D 2024 vision profile for a creature, accounting for
 * Darkvision, Blindsight, Truesight, Devil's Sight, meters/feet text, and Blinded condition.
 */
export function getCreatureVisionProfile(creature) {
  if (!creature) {
    return { darkvisionFt: 0, blindsightFt: 0, truesightFt: 0, isBlinded: false, bestDarkFt: 0 };
  }

  const isBlinded = Array.isArray(creature.conditions) && creature.conditions.some((cond) => {
    const raw = typeof cond === 'string' ? cond : (cond?.name || cond?.id || '');
    const norm = normalizeVisionText(raw);
    return norm === 'cegado' || norm === 'blinded';
  });

  const textParts = [
    creature.senses,
    creature.extraSenses,
    creature.racialTraits,
    creature.traits,
    creature.features,
    creature.classFeatures,
    ...(Array.isArray(creature.notes) ? creature.notes.map(n => n?.text || (typeof n === 'string' ? n : '')) : [creature.notes]),
  ].filter(Boolean).join(' ');
  const normText = normalizeVisionText(textParts);

  const blindsightFt = extractVisionRangeFt(normText, 'vision\\s+ciega|blindsight');
  const truesightFt = extractVisionRangeFt(normText, 'vision\\s+verdadera|truesight');

  let darkvisionFt = 0;
  const explicit = Number(creature.darkvision);
  if (Number.isFinite(explicit) && explicit > 0) {
    darkvisionFt = explicit;
  } else {
    const parsedDv = extractVisionRangeFt(normText, 'vision\\s+en\\s+la\\s+oscuridad|darkvision');
    if (parsedDv > 0) {
      darkvisionFt = parsedDv;
    } else if (/vista\s+del\s+diablo|devil'?s\s+sight/.test(normText)) {
      darkvisionFt = 120;
    } else {
      const raceNorm = normalizeVisionText(creature.race || creature.species);
      if (raceNorm) {
        // Check half-orc before orc so 'semiorco'/'half-orc' gets 60 ft instead of matching 'orco'/'orc' (120 ft)
        if (raceNorm.includes('semiorco') || raceNorm.includes('half-orc')) {
          darkvisionFt = 60;
        } else if (raceNorm.includes('drow') || normText.includes('linaje drow') || normText.includes('elfo oscuro')) {
          darkvisionFt = 120;
        } else if (DARKVISION_120_RACES.some(r => raceNorm.includes(r))) {
          darkvisionFt = 120;
        } else if (DARKVISION_60_RACES.some(r => raceNorm.includes(r))) {
          darkvisionFt = 60;
        }
      }
    }
  }

  const bestDarkFt = isBlinded
    ? blindsightFt
    : Math.max(darkvisionFt, blindsightFt, truesightFt);

  return { darkvisionFt, blindsightFt, truesightFt, isBlinded, bestDarkFt };
}

/**
 * Infers a creature's effective vision range in darkness (feet), including
 * Darkvision, Blindsight, Truesight, Devil's Sight, and D&D 2024 species defaults.
 */
export function getCreatureDarkvisionFt(creature) {
  return getCreatureVisionProfile(creature).bestDarkFt;
}

/**
 * Computes the effective vision radius (in grid cells) for a specific creature
 * given scene lighting ('bright' | 'dark'), default bright radius, torch/light flag, and grid scale.
 */
export function computeCreatureVisionCells(creature, explorationCfg = {}, grid = null) {
  const profile = getCreatureVisionProfile(creature);
  if (profile.isBlinded) {
    return profile.blindsightFt > 0 ? feetToGridCells(profile.blindsightFt, grid, 24) : 1;
  }

  const baseRadius = Math.max(1, Number(explorationCfg?.radiusCells) || 6);
  const lighting = explorationCfg?.lighting || 'bright';
  if (lighting !== 'dark') return baseRadius;

  const hasTorch = Boolean(explorationCfg?.torches?.[creature?.id]);
  // Torch / Light cantrip provides 20 ft bright + 20 ft dim = 40 ft total visibility
  const effectiveFt = Math.max(profile.bestDarkFt, hasTorch ? 40 : 5);

  return feetToGridCells(effectiveFt, grid, 24);
}

/**
 * Collects all active light emitters on the map (PC torches, token lightFt,
 * placed extraLights, and lit props) into a unified normalized list.
 */
export function collectMapLightSources({
  placements = {},
  torches = {},
  extraLights = [],
  mapProps = [],
  propCatalogMap = null,
} = {}) {
  const sources = [];
  const pushSource = (id, x, y, radiusFt, kind) => {
    const r = Number(radiusFt) || 0;
    if (r <= 0 || typeof x !== 'number' || typeof y !== 'number') return;
    sources.push({
      id,
      x,
      y,
      radiusFt: r,
      brightFt: r * 0.5,
      dimFt: r * 0.5,
      kind,
    });
  };

  for (const [id, pl] of Object.entries(placements || {})) {
    if (!pl || typeof pl.x !== 'number' || typeof pl.y !== 'number') continue;
    const tokenLightFt = Number(pl.lightFt) || 0;
    const hasTorch = Boolean(torches?.[id]);
    const radiusFt = Math.max(tokenLightFt, hasTorch ? 40 : 0);
    if (radiusFt > 0) pushSource(`token-${id}`, pl.x, pl.y, radiusFt, 'token');
  }

  for (const lt of extraLights || []) {
    if (!lt || typeof lt.x !== 'number' || typeof lt.y !== 'number') continue;
    pushSource(lt.id || `extra-${sources.length}`, lt.x, lt.y, Math.max(5, Number(lt.radiusFt) || 30), 'extra');
  }

  for (const prop of mapProps || []) {
    if (!prop || typeof prop.x !== 'number' || typeof prop.y !== 'number') continue;
    if (prop.extinguished || prop.lit === false) continue;
    const meta = propCatalogMap?.get ? propCatalogMap.get(prop.kind) : null;
    const radiusFt = Number(prop.lightFt) || Number(meta?.lightFt) || 0;
    if (radiusFt > 0) pushSource(`prop-${prop.id}`, prop.x, prop.y, radiusFt, 'prop');
  }

  return sources;
}

/**
 * Returns a Map<cellKey, { x, y }> of all grid cells illuminated by any active light source,
 * respecting solid walls and closed doors.
 */
export function computeIlluminatedCellMap(lightSources = [], grid = null, vw = 1000, vh = 562.5, walls = []) {
  const litMap = new Map();
  if (!Array.isArray(lightSources) || lightSources.length === 0 || !grid || grid.type === 'none' || vw <= 0 || vh <= 0) {
    return litMap;
  }

  for (const src of lightSources) {
    if (!src || (Number(src.radiusFt) || 0) <= 0) continue;
    const radCells = feetToGridCells(src.radiusFt, grid, 24);
    const keys = computeVisibleCellKeys({ x: src.x, y: src.y }, radCells, grid, vw, vh, walls);
    for (const k of keys) {
      if (litMap.has(k)) continue;
      const parsed = parseCellKey(k);
      if (!parsed) continue;
      const poly = getCellPolygon(parsed.col, parsed.row, grid, vw, vh);
      if (poly && typeof poly.cx === 'number' && typeof poly.cy === 'number') {
        litMap.set(k, { x: poly.cx / vw, y: poly.cy / vh });
      }
    }
  }

  return litMap;
}

/**
 * Computes all cell keys visible to a creature, combining its personal vision radius
 * (including D&D 2024 racial darkvision / torches) with any externally illuminated cells
 * (campfires, sconces, DM lights, allied torches) that have unobstructed line-of-sight.
 */
export function computeCreatureEffectiveVisibleCells(
  originNorm,
  creature,
  explorationCfg = {},
  grid = null,
  vw = 1000,
  vh = 562.5,
  walls = [],
  illuminatedCellMap = null
) {
  const rad = computeCreatureVisionCells(creature, explorationCfg, grid);
  const baseCells = computeVisibleCellKeys(originNorm, rad, grid, vw, vh, walls);

  if (
    (explorationCfg?.lighting || 'bright') !== 'dark'
    || !illuminatedCellMap
    || illuminatedCellMap.size === 0
    || getCreatureVisionProfile(creature).isBlinded
  ) {
    return baseCells;
  }

  const result = new Set(baseCells);
  const opaqueWalls = (walls || []).filter(
    w => w && (w.kind === 'wall' || (w.kind === 'door' && !w.open))
  );
  const cols = clamp(Number(grid?.columns) || 20, 4, 80);
  const cellPx = vw / cols;
  const maxSightPx = Math.max(30, (Number(explorationCfg?.radiusCells) || 12) * 3) * cellPx;
  const originPx = { x: originNorm.x * vw, y: originNorm.y * vh };

  for (const [k, targetNorm] of illuminatedCellMap.entries()) {
    if (result.has(k)) continue;
    if (Math.hypot(targetNorm.x * vw - originPx.x, targetNorm.y * vh - originPx.y) > maxSightPx) continue;

    let blocked = false;
    if (opaqueWalls.length > 0) {
      const rayEnd = {
        x: originNorm.x + (targetNorm.x - originNorm.x) * 0.98,
        y: originNorm.y + (targetNorm.y - originNorm.y) * 0.98,
      };
      for (const w of opaqueWalls) {
        if (segmentsIntersect(originNorm, rayEnd, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })) {
          blocked = true;
          break;
        }
      }
    }
    if (!blocked) {
      result.add(k);
    }
  }

  return [...result];
}

/**
 * Computes a 2D raycasted visibility polygon (SVG `points` string) clipped by opaque walls
 * and closed doors so dynamic light and darkvision halos do not bleed through solid walls.
 * Returns null if no opaque walls lie within `radiusPx` (caller can skip clipPath).
 */
export function computeVisibilityPolygonPoints(originNorm, radiusPx, walls = [], vw = 1000, vh = 562.5) {
  if (!originNorm || radiusPx <= 0 || !Array.isArray(walls) || walls.length === 0 || vw <= 0 || vh <= 0) {
    return null;
  }

  const ox = originNorm.x * vw;
  const oy = originNorm.y * vh;
  const pad = radiusPx + 4;
  const nearbyWalls = [];

  for (const w of walls) {
    if (!w || !(w.kind === 'wall' || (w.kind === 'door' && !w.open))) continue;
    const x1 = w.x1 * vw;
    const y1 = w.y1 * vh;
    const x2 = w.x2 * vw;
    const y2 = w.y2 * vh;
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    if (maxX < ox - pad || minX > ox + pad || maxY < oy - pad || minY > oy + pad) continue;
    nearbyWalls.push({ x1, y1, x2, y2, sx: x2 - x1, sy: y2 - y1 });
  }

  if (nearbyWalls.length === 0) return null;

  const angles = [];
  for (let i = 0; i < 64; i++) {
    angles.push((i / 64) * Math.PI * 2 - Math.PI);
  }
  const eps = 0.0006;
  for (const w of nearbyWalls) {
    const a1 = Math.atan2(w.y1 - oy, w.x1 - ox);
    const a2 = Math.atan2(w.y2 - oy, w.x2 - ox);
    angles.push(a1 - eps, a1, a1 + eps, a2 - eps, a2, a2 + eps);
  }
  angles.sort((a, b) => a - b);

  const pts = [];
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let bestT = radiusPx;

    for (let j = 0; j < nearbyWalls.length; j++) {
      const w = nearbyWalls[j];
      const denom = dx * w.sy - dy * w.sx;
      if (Math.abs(denom) < 1e-8) continue;
      const rx = w.x1 - ox;
      const ry = w.y1 - oy;
      const t = (rx * w.sy - ry * w.sx) / denom;
      if (t <= 0 || t >= bestT) continue;
      const u = (rx * dy - ry * dx) / denom;
      if (u >= 0 && u <= 1) {
        bestT = t;
      }
    }

    pts.push(`${(ox + dx * bestT).toFixed(1)},${(oy + dy * bestT).toFixed(1)}`);
  }

  return pts.join(' ');
}

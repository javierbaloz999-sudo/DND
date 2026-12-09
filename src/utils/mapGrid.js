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

export const DEFAULT_CROP = { x: 0, y: 0, w: 100, h: 100 };

export const DEFAULT_GRID = {
  type: 'none',        // 'none' | 'square' | 'hex-pointy' | 'hex-flat'
  columns: 20,         // number of cells across the cropped viewport width (4..80)
  offsetX: 0,          // -100..100 (% of one cell width)
  offsetY: 0,          // -100..100 (% of one cell height)
  color: '#ffffff',
  opacity: 0.45,       // 0.05..1
  lineWidth: 1.2,      // 0.5..4 (in reference px for 1000px wide viewport)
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
export function measureMapDistance(p1, p2, grid, vw, vh) {
  const scaleVal = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid?.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid?.scaleUnit || 'ft');

  let cellsValue = 0;

  if (grid && grid.type && grid.type !== 'none') {
    const c1 = snapPointToGrid(p1.x, p1.y, grid, vw, vh, 1);
    const c2 = snapPointToGrid(p2.x, p2.y, grid, vw, vh, 1);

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
    if (pathD) {
      const p2d = new Path2D(pathD);
      ctx.stroke(p2d);
    }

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

  const baseDist = measureMapDistance(p1, p2, grid, vw, vh).cells || 1;
  const steps = Math.max(8, Math.ceil(baseDist * 6));
  const visited = new Set([startKey]);
  const entered = [];

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;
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
export function measureMovementWithTerrain(p1, p2, grid, vw, vh, cellLayers = null) {
  const base = measureMapDistance(p1, p2, grid, vw, vh);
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

// ─────────────────────────────────────────────────────────────────────────────
// tokenPrintSheet.js — Exact 1:1 physical-scale printable tabletop token sheets
// Supports Circle, Octagon, Hexagon & Square cut shapes (scissor-friendly),
// D&D 5e sizes (1", 2", 3", 4"), multi-copy numbering, and Letter/A4/Legal packing.
// ─────────────────────────────────────────────────────────────────────────────

export const TOKEN_PRINT_PAPERS = [
  { id: 'letter', label: 'Carta',  wMm: 215.9, hMm: 279.4 },
  { id: 'a4',     label: 'A4',     wMm: 210.0, hMm: 297.0 },
  { id: 'legal',  label: 'Oficio', wMm: 215.9, hMm: 355.6 },
];

export const TOKEN_PRINT_SHAPES = [
  {
    id: 'octagon',
    label: 'Octágono',
    desc: '8 cortes rectos (muy fácil con tijera)',
    clipPath: 'polygon(29.3% 0%, 70.7% 0%, 100% 29.3%, 100% 70.7%, 70.7% 100%, 29.3% 100%, 0% 70.7%, 0% 29.3%)',
    svgPoints: '29.3,1 70.7,1 99,29.3 99,70.7 70.7,99 29.3,99 1,70.7 1,29.3',
  },
  {
    id: 'circle',
    label: 'Círculo',
    desc: 'Clásico redondo',
    clipPath: 'circle(50% at 50% 50%)',
    svgPoints: null,
  },
  {
    id: 'hexagon',
    label: 'Hexágono',
    desc: '6 cortes rectos (encaja en mapas hex)',
    clipPath: 'polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)',
    svgPoints: '50,1 93.3,25.5 93.3,74.5 50,99 6.7,74.5 6.7,25.5',
  },
  {
    id: 'square',
    label: 'Cuadrado',
    desc: '4 cortes rectos ultrarrápidos',
    clipPath: 'inset(0%)',
    svgPoints: '1,1 99,1 99,99 1,99',
  },
];

export const TOKEN_SHAPE_MAP = Object.fromEntries(TOKEN_PRINT_SHAPES.map(s => [s.id, s]));

export const TOKEN_SIZE_OPTIONS = [
  { squares: 1, label: '1"',  name: 'Mediano / Peq.' },
  { squares: 2, label: '2"',  name: 'Grande / Boss'  },
  { squares: 3, label: '3"',  name: 'Enorme'         },
  { squares: 4, label: '4"',  name: 'Gargantuesco'   },
];

export const TOKEN_FRAME_COLORS = [
  { id: 'enemy',   label: 'Enemigo',  hex: '#991b1b' },
  { id: 'boss',    label: 'Boss',     hex: '#6b21a8' },
  { id: 'player',  label: 'PJ',       hex: '#1d4ed8' },
  { id: 'neutral', label: 'PNJ',      hex: '#b45309' },
  { id: 'gold',    label: 'Dorado',   hex: '#ca8a04' },
  { id: 'dark',    label: 'Negro',    hex: '#1c1917' },
  { id: 'none',    label: 'Sin marco', hex: 'transparent' },
];

export function defaultFrameColorForType(type) {
  if (type === 'boss') return '#6b21a8';
  if (type === 'player') return '#1d4ed8';
  if (type === 'neutral') return '#b45309';
  return '#991b1b';
}

/**
 * Expands queue items by quantity and shelf-packs them onto Letter/A4/Legal sheets
 * at exact physical millimeter dimensions.
 */
export function packTokensIntoPages(items = [], opts = {}) {
  const paper = TOKEN_PRINT_PAPERS.find(p => p.id === opts.paperId) || TOKEN_PRINT_PAPERS[0];
  const baseUnitMm = Number(opts.baseUnitMm) || 25.4; // 25.4mm (1") or 25mm
  const gapMm = Math.max(0, Math.min(12, Number(opts.gapMm ?? 3)));
  const marginMm = Math.max(5, Math.min(20, Number(opts.marginMm ?? 10)));
  const numberCopies = opts.numberCopies !== false;

  const usableW = paper.wMm - marginMm * 2;
  const usableH = paper.hMm - marginMm * 2;

  // Expand copies
  const expanded = [];
  for (const item of items) {
    const qty = Math.max(1, Math.min(60, parseInt(item.quantity, 10) || 1));
    const squares = Math.max(1, Math.min(4, Number(item.sizeSquares) || 1));
    const diameterMm = squares * baseUnitMm;
    for (let i = 0; i < qty; i += 1) {
      expanded.push({
        ...item,
        diameterMm,
        copyNum: numberCopies && qty > 1 ? i + 1 : null,
      });
    }
  }

  // Largest-first shelf packing maximizes space usage when mixing 2"/3" bosses with 1" soldiers
  expanded.sort((a, b) => b.diameterMm - a.diameterMm);

  const pages = [];
  let curPage = [];
  let curX = 0;
  let curY = 0;
  let rowH = 0;

  for (const tok of expanded) {
    const d = Math.min(tok.diameterMm, usableW, usableH);
    // Wrap to next row if it doesn't fit horizontally
    if (curX > 0 && curX + d > usableW + 0.01) {
      curX = 0;
      curY += rowH + gapMm;
      rowH = 0;
    }
    // Start new page if it doesn't fit vertically
    if (curY > 0 && curY + d > usableH + 0.01) {
      pages.push(curPage);
      curPage = [];
      curX = 0;
      curY = 0;
      rowH = 0;
    }
    curPage.push({
      ...tok,
      xMm: marginMm + curX,
      yMm: marginMm + curY,
      sizeMm: d,
    });
    curX += d + gapMm;
    rowH = Math.max(rowH, d);
  }
  if (curPage.length > 0) pages.push(curPage);

  return {
    pages,
    totalTokens: expanded.length,
    totalPages: pages.length,
    paperWidthMm: paper.wMm,
    paperHeightMm: paper.hMm,
    paperLabel: paper.label,
    marginMm,
    gapMm,
    baseUnitMm,
  };
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Opens a dedicated 1:1 exact-scale print window with all packed token sheets,
 * scissor cut guides (Circle / Octagon / Hexagon / Square), copy numbers and optional labels.
 */
export function openTokenPrintWindow(items = [], opts = {}) {
  const packed = packTokensIntoPages(items, opts);
  if (packed.totalTokens === 0) {
    throw new Error('Añade al menos una peana a la plancha antes de imprimir.');
  }

  const shape = TOKEN_SHAPE_MAP[opts.shape] || TOKEN_SHAPE_MAP.octagon;
  const showName = Boolean(opts.showName);
  const showCutGuide = opts.showCutGuide !== false;

  const popup = window.open('', '_blank');
  if (!popup) {
    throw new Error('Tu navegador bloqueó la ventana emergente de impresión. Permite popups para este sitio e inténtalo de nuevo.');
  }

  const pW = packed.paperWidthMm;
  const pH = packed.paperHeightMm;

  const renderShapeSvg = (frameColor, sizeMm) => {
    const hasFrame = frameColor && frameColor !== 'transparent';
    const strokeW = sizeMm >= 48 ? 4.2 : 5.5;
    if (shape.id === 'circle') {
      return `
        <svg class="tok-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          ${hasFrame ? `<circle cx="50" cy="50" r="${50 - strokeW / 2}" fill="none" stroke="${frameColor}" stroke-width="${strokeW}" />` : ''}
          ${showCutGuide ? `<circle cx="50" cy="50" r="49.3" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="0.9" stroke-dasharray="3 2.5" />` : ''}
        </svg>
      `;
    }
    return `
      <svg class="tok-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        ${hasFrame ? `<polygon points="${shape.svgPoints}" fill="none" stroke="${frameColor}" stroke-width="${strokeW}" stroke-linejoin="miter" />` : ''}
        ${showCutGuide ? `<polygon points="${shape.svgPoints}" fill="none" stroke="rgba(0,0,0,0.5)" stroke-width="0.9" stroke-dasharray="3 2.5" />` : ''}
      </svg>
    `;
  };

  const pagesHtml = packed.pages.map((pageTokens, pageIdx) => `
    <section class="sheet">
      <div class="sheet-header">
        <span>Plancha de Peanas · Hoja ${pageIdx + 1}/${packed.totalPages} · ${shape.label} · 1" = ${packed.baseUnitMm} mm</span>
        <span>${pageTokens.length} peanas</span>
      </div>
      ${pageTokens.map(t => {
        const safeName = escapeHtml(t.name || '');
        const initials = escapeHtml(getInitials(t.name));
        const bgFallback = t.frameColor && t.frameColor !== 'transparent' ? t.frameColor : '#3d2512';
        const numSizePt = t.sizeMm >= 48 ? 11 : 7.5;
        const nameSizePt = t.sizeMm >= 48 ? 8 : 5.5;

        return `
          <div class="tok-slot" style="left:${t.xMm.toFixed(2)}mm;top:${t.yMm.toFixed(2)}mm;width:${t.sizeMm.toFixed(2)}mm;height:${t.sizeMm.toFixed(2)}mm;">
            <div class="tok-clip" style="clip-path:${shape.clipPath};background:${bgFallback};">
              ${t.imageUrl
                ? `<img src="${t.imageUrl}" alt="${safeName}" />`
                : `<div class="tok-initials" style="font-size:${(t.sizeMm * 0.34).toFixed(1)}mm;">${initials}</div>`}
              ${showName && safeName ? `<div class="tok-name" style="font-size:${nameSizePt}pt;">${safeName}</div>` : ''}
              ${t.copyNum !== null ? `<div class="tok-num" style="font-size:${numSizePt}pt;">${t.copyNum}</div>` : ''}
            </div>
            ${renderShapeSvg(t.frameColor, t.sizeMm)}
          </div>
        `;
      }).join('')}
    </section>
  `).join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Plancha de Peanas 1:1 (${packed.totalTokens} peanas)</title>
  <style>
    @page {
      size: ${pW}mm ${pH}mm;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #2b2118;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      color: #1c120a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 18px;
      background: #1a1109;
      color: #f2e0b6;
      border-bottom: 2px solid #8b6914;
      font-size: 13px;
    }
    .toolbar button {
      background: #16a34a;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 700;
      cursor: pointer;
      font-size: 13px;
    }
    .toolbar button:hover { background: #15803d; }
    .sheets-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
      padding: 18px 0 36px;
    }
    .sheet {
      width: ${pW}mm;
      height: ${pH}mm;
      background: #fff;
      position: relative;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(0,0,0,0.45);
      page-break-after: always;
      break-after: page;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .sheet-header {
      position: absolute;
      left: ${packed.marginMm}mm;
      right: ${packed.marginMm}mm;
      top: ${Math.max(2, packed.marginMm - 5.5)}mm;
      display: flex;
      justify-content: space-between;
      font-size: 7pt;
      color: #666;
      font-weight: 600;
    }
    .tok-slot {
      position: absolute;
    }
    .tok-clip {
      position: absolute;
      inset: 0;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .tok-clip img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .tok-initials {
      color: #f2e0b6;
      font-weight: 900;
      letter-spacing: 0.03em;
      text-shadow: 0 1px 3px rgba(0,0,0,0.65);
    }
    .tok-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .tok-num {
      position: absolute;
      bottom: 6%;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(15, 10, 5, 0.88);
      color: #fef3c7;
      border: 0.35mm solid #d4a84b;
      border-radius: 999px;
      padding: 0 1.4mm;
      line-height: 1.25;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, monospace;
      min-width: 4.2mm;
      text-align: center;
    }
    .tok-name {
      position: absolute;
      top: 7%;
      left: 50%;
      transform: translateX(-50%);
      max-width: 82%;
      background: rgba(15, 10, 5, 0.82);
      color: #fff;
      border-radius: 1mm;
      padding: 0.2mm 1.2mm;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @media print {
      html, body { background: #fff; }
      .toolbar { display: none !important; }
      .sheets-wrap { padding: 0; gap: 0; }
      .sheet { box-shadow: none; margin: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong>${packed.totalTokens} peanas</strong> en <strong>${packed.totalPages} hoja${packed.totalPages > 1 ? 's' : ''} ${packed.paperLabel}</strong> (${shape.label}) · Recuerda elegir <strong>Escala: 100% / Sin márgenes</strong>
    </div>
    <button onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
  </div>
  <div class="sheets-wrap">
    ${pagesHtml}
  </div>
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => { window.print(); }, 350);
    });
  </script>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return packed;
}

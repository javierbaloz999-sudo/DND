// ─────────────────────────────────────────────────────────────────────────────
// mapPrintPoster.js — Exact 1:1 physical-scale multi-page poster printer
// (Letter / Legal / A4) with margins, crop marks, neighbor assembly labels
// and an optional assembly guide page + calibration ruler.
// ─────────────────────────────────────────────────────────────────────────────

import { buildGridGeometry, normalizeMapConfig } from './mapGrid.js';

export const PRINT_PAPER_SIZES = [
  { id: 'letter', label: 'Carta',  wMm: 215.9, hMm: 279.4 },
  { id: 'a4',     label: 'A4',     wMm: 210.0, hMm: 297.0 },
  { id: 'legal',  label: 'Oficio', wMm: 215.9, hMm: 355.6 },
];

export const PHYSICAL_CELL_PRESETS = [
  { label: '1" (2.54 cm)', mm: 25.4 },
  { label: '2.8 cm',       mm: 28.0 },
  { label: '3.0 cm',       mm: 30.0 },
  { label: '2.0 cm',       mm: 20.0 },
];

export const PRINT_MARGIN_PRESETS = [
  { label: '6 mm',  mm: 6 },
  { label: '10 mm', mm: 10 },
  { label: '12 mm', mm: 12 },
];

const SQRT3 = Math.sqrt(3);

export function sheetCode(row, col) {
  let r = row;
  let letters = '';
  while (true) {
    letters = String.fromCharCode(65 + (r % 26)) + letters;
    r = Math.floor(r / 26) - 1;
    if (r < 0) break;
  }
  return `${letters}${col + 1}`;
}

/**
 * Computes exact physical dimensions (mm/cm/in) and Letter/A4/Legal page tiling
 * so every square or hex measures `cellSizeMm` flat-to-flat in the real world.
 */
export function computePrintLayout(grid, aspect, opts = {}) {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.05 ? aspect : 16 / 9;
  const cols = Math.max(4, Math.min(80, Number(grid?.columns) || 20));
  const cellSizeMm = Math.max(10, Math.min(60, Number(opts.cellSizeMm) || 25.4));
  const marginMm = Math.max(4, Math.min(25, Number(opts.marginMm ?? 10)));
  const paper = PRINT_PAPER_SIZES.find(p => p.id === opts.paperId) || PRINT_PAPER_SIZES[0];
  const requestedOrient = opts.orientation || 'auto'; // 'auto' | 'portrait' | 'landscape'

  // Exact flat-to-flat physical map width:
  // - square: cell = vw / cols -> width = cols * cellSizeMm
  // - hex-pointy: hexW (flat-to-flat) = vw / cols -> width = cols * cellSizeMm
  // - hex-flat: hexH (flat-to-flat) = sqrt(3) * (vw / cols) / 1.5 -> width = cols * cellSizeMm * (sqrt(3) / 2)
  const widthFactor = grid?.type === 'hex-flat' ? (SQRT3 / 2) : 1;
  const mapWidthMm = cols * cellSizeMm * widthFactor;
  const mapHeightMm = mapWidthMm / safeAspect;

  const evalOrient = (orient) => {
    const paperW = orient === 'landscape' ? Math.max(paper.wMm, paper.hMm) : Math.min(paper.wMm, paper.hMm);
    const paperH = orient === 'landscape' ? Math.min(paper.wMm, paper.hMm) : Math.max(paper.wMm, paper.hMm);
    const printW = Math.max(20, paperW - marginMm * 2);
    const printH = Math.max(20, paperH - marginMm * 2);
    const colsPages = Math.max(1, Math.ceil((mapWidthMm - 0.5) / printW));
    const rowsPages = Math.max(1, Math.ceil((mapHeightMm - 0.5) / printH));
    return {
      orientation: orient,
      paperWidthMm: paperW,
      paperHeightMm: paperH,
      printableWidthMm: printW,
      printableHeightMm: printH,
      colsPages,
      rowsPages,
      totalPages: colsPages * rowsPages,
    };
  };

  let chosen;
  if (requestedOrient === 'portrait' || requestedOrient === 'landscape') {
    chosen = evalOrient(requestedOrient);
  } else {
    const p = evalOrient('portrait');
    const l = evalOrient('landscape');
    chosen = l.totalPages < p.totalPages ? l : p;
  }

  return {
    ...chosen,
    paperId: paper.id,
    paperLabel: paper.label,
    marginMm,
    cellSizeMm,
    mapWidthMm,
    mapHeightMm,
    mapWidthCm: mapWidthMm / 10,
    mapHeightCm: mapHeightMm / 10,
    mapWidthIn: mapWidthMm / 25.4,
    mapHeightIn: mapHeightMm / 25.4,
  };
}

function renderCroppedMapCanvas(img, cfg) {
  const rad = (cfg.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const rotW = img.naturalWidth * cos + img.naturalHeight * sin;
  const rotH = img.naturalWidth * sin + img.naturalHeight * cos;

  const cropX = (cfg.crop.x / 100) * rotW;
  const cropY = (cfg.crop.y / 100) * rotH;
  const cropW = Math.max(1, (cfg.crop.w / 100) * rotW);
  const cropH = Math.max(1, (cfg.crop.h / 100) * rotH);

  // Keep master canvas sharp while staying safe under browser canvas limits
  const maxDim = 4096;
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const outW = Math.max(1, Math.round(cropW * scale));
  const outH = Math.max(1, Math.round(cropH * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');

  // 1. Draw rotated + cropped image
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(-cropX, -cropY);
  ctx.translate(rotW / 2, rotH / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  // 2. Draw grid & coordinates if enabled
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

  return outCanvas;
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates an exact 1:1 multi-page printable document (with margins, crop marks,
 * neighbor edge labels, and an optional assembly guide + calibration ruler)
 * and opens it ready to print or Save as PDF.
 */
export async function openPrintPosterWindow(imageSrc, rawConfig, title = 'Mapa', printOpts = {}) {
  if (!imageSrc) throw new Error('No hay imagen para imprimir.');
  const cfg = normalizeMapConfig(rawConfig);

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    if (!imageSrc.startsWith('data:')) el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo cargar la imagen del mapa (verifica CORS si es URL externa).'));
    el.src = imageSrc;
  });

  const master = renderCroppedMapCanvas(img, cfg);
  const aspect = master.width / master.height;
  const layout = computePrintLayout(cfg.grid, aspect, printOpts);
  const includeGuide = Boolean(printOpts.includeGuide);

  const pxPerMmX = master.width / layout.mapWidthMm;
  const pxPerMmY = master.height / layout.mapHeightMm;

  // Slice each tile into its own crisp JPEG/PNG dataUrl
  const tiles = [];
  for (let r = 0; r < layout.rowsPages; r += 1) {
    for (let c = 0; c < layout.colsPages; c += 1) {
      const xMm = c * layout.printableWidthMm;
      const yMm = r * layout.printableHeightMm;
      const wMm = Math.min(layout.printableWidthMm, layout.mapWidthMm - xMm);
      const hMm = Math.min(layout.printableHeightMm, layout.mapHeightMm - yMm);

      const sx = Math.max(0, Math.round(xMm * pxPerMmX));
      const sy = Math.max(0, Math.round(yMm * pxPerMmY));
      const sw = Math.max(1, Math.min(master.width - sx, Math.round(wMm * pxPerMmX)));
      const sh = Math.max(1, Math.min(master.height - sy, Math.round(hMm * pxPerMmY)));

      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = sw;
      tileCanvas.height = sh;
      const tctx = tileCanvas.getContext('2d');
      tctx.drawImage(master, sx, sy, sw, sh, 0, 0, sw, sh);

      tiles.push({
        row: r,
        col: c,
        code: sheetCode(r, c),
        wMm,
        hMm,
        topCode: r > 0 ? sheetCode(r - 1, c) : null,
        bottomCode: r < layout.rowsPages - 1 ? sheetCode(r + 1, c) : null,
        leftCode: c > 0 ? sheetCode(r, c - 1) : null,
        rightCode: c < layout.colsPages - 1 ? sheetCode(r, c + 1) : null,
        dataUrl: tileCanvas.toDataURL('image/jpeg', 0.92),
      });
    }
  }

  // Thumbnail for Assembly Guide page
  let thumbUrl = '';
  if (includeGuide) {
    const thumbMax = 720;
    const ts = Math.min(1, thumbMax / Math.max(master.width, master.height));
    const tc = document.createElement('canvas');
    tc.width = Math.max(1, Math.round(master.width * ts));
    tc.height = Math.max(1, Math.round(master.height * ts));
    tc.getContext('2d').drawImage(master, 0, 0, tc.width, tc.height);
    thumbUrl = tc.toDataURL('image/jpeg', 0.85);
  }

  const popup = window.open('', '_blank');
  if (!popup) {
    throw new Error('Tu navegador bloqueó la ventana emergente de impresión. Permite popups para este sitio e inténtalo de nuevo.');
  }

  const m = layout.marginMm;
  const pW = layout.paperWidthMm;
  const pH = layout.paperHeightMm;
  const safeTitle = escapeHtml(title || 'Mapa Táctico');

  const guideHtml = includeGuide ? `
    <section class="sheet guide-sheet">
      <div class="guide-inner">
        <div class="guide-header">
          <div>
            <div class="guide-kicker">GUÍA DE ARMADO · ESCALA REAL 1:1</div>
            <h1>${safeTitle}</h1>
          </div>
          <div class="guide-stats">
            <div><strong>${layout.totalPages} hojas ${layout.paperLabel}</strong> (${layout.colsPages} col × ${layout.rowsPages} filas · ${layout.orientation === 'landscape' ? 'Horizontal' : 'Vertical'})</div>
            <div>Tamaño final: <strong>${layout.mapWidthCm.toFixed(1)} × ${layout.mapHeightCm.toFixed(1)} cm</strong> (${layout.mapWidthIn.toFixed(1)}" × ${layout.mapHeightIn.toFixed(1)}")</div>
            <div>1 ${cfg.grid.type === 'square' ? 'casilla' : 'hexágono'} = <strong>${layout.cellSizeMm.toFixed(1)} mm</strong> (${(layout.cellSizeMm / 25.4).toFixed(2)}") · Margen: <strong>${m} mm</strong></div>
          </div>
        </div>

        <div class="guide-tip">
          <strong>Importante al imprimir:</strong> Selecciona <strong>Escala: 100% (Tamaño real)</strong> y <strong>Márgenes: Ninguno</strong> para que cada casilla mida exactamente ${layout.cellSizeMm.toFixed(1)} mm.
        </div>

        <div class="guide-map-wrap">
          <div class="guide-map-box" style="aspect-ratio: ${(layout.mapWidthMm / layout.mapHeightMm).toFixed(4)};">
            <img src="${thumbUrl}" alt="Vista general" />
            ${tiles.map(t => {
              const leftPct = ((t.col * layout.printableWidthMm) / layout.mapWidthMm) * 100;
              const topPct = ((t.row * layout.printableHeightMm) / layout.mapHeightMm) * 100;
              const wPct = (t.wMm / layout.mapWidthMm) * 100;
              const hPct = (t.hMm / layout.mapHeightMm) * 100;
              return `
                <div class="guide-cell" style="left:${leftPct}%;top:${topPct}%;width:${wPct}%;height:${hPct}%;">
                  <span>${t.code}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="ruler-block">
          <div class="ruler-label">Regla de verificación (mide con una regla real después de imprimir):</div>
          <div class="rulers-row">
            <div class="ruler-bar" style="width: 25.4mm;">1 pulgada (25.4 mm)</div>
            <div class="ruler-bar" style="width: 50mm;">5.0 cm (50 mm)</div>
          </div>
        </div>
      </div>
    </section>
  ` : '';

  const pagesHtml = tiles.map(t => `
    <section class="sheet map-sheet">
      <!-- Corner sheet identifier -->
      <div class="badge-corner" style="left:${m}mm;top:${Math.max(1.2, m - 5.2)}mm;">
        <strong>Hoja ${t.code}</strong> · F${t.row + 1}·C${t.col + 1} · ${safeTitle}
      </div>

      <!-- Neighbor assembly guides in margins -->
      ${t.topCode ? `<div class="edge-guide edge-top" style="top:${Math.max(1.2, m - 4.8)}mm;left:${m}mm;width:${t.wMm}mm;">↑ Pegar con ${t.topCode}</div>` : ''}
      ${t.bottomCode ? `<div class="edge-guide edge-bottom" style="top:${m + t.hMm + 1.2}mm;left:${m}mm;width:${t.wMm}mm;">↓ Pegar con ${t.bottomCode}</div>` : ''}
      ${t.leftCode ? `<div class="edge-guide edge-left" style="left:${Math.max(0.8, m - 5.5)}mm;top:${m}mm;height:${t.hMm}mm;"><span>← ${t.leftCode}</span></div>` : ''}
      ${t.rightCode ? `<div class="edge-guide edge-right" style="left:${m + t.wMm + 1.2}mm;top:${m}mm;height:${t.hMm}mm;"><span>${t.rightCode} →</span></div>` : ''}

      <!-- Exact 1:1 map tile -->
      <div class="tile-frame" style="left:${m}mm;top:${m}mm;width:${t.wMm.toFixed(2)}mm;height:${t.hMm.toFixed(2)}mm;">
        <img src="${t.dataUrl}" alt="Hoja ${t.code}" />
        <!-- Crisp corner crop marks -->
        <span class="crop tl"></span>
        <span class="crop tr"></span>
        <span class="crop bl"></span>
        <span class="crop br"></span>
      </div>
    </section>
  `).join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Imprimir 1:1 — ${safeTitle}</title>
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
    .tile-frame {
      position: absolute;
      outline: 0.25mm dashed rgba(0,0,0,0.35);
    }
    .tile-frame img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: fill;
    }
    .crop {
      position: absolute;
      width: 4mm;
      height: 4mm;
      pointer-events: none;
    }
    .crop.tl { top: -4mm; left: -4mm; border-right: 0.35mm solid #000; border-bottom: 0.35mm solid #000; }
    .crop.tr { top: -4mm; right: -4mm; border-left: 0.35mm solid #000; border-bottom: 0.35mm solid #000; }
    .crop.bl { bottom: -4mm; left: -4mm; border-right: 0.35mm solid #000; border-top: 0.35mm solid #000; }
    .crop.br { bottom: -4mm; right: -4mm; border-left: 0.35mm solid #000; border-top: 0.35mm solid #000; }
    .badge-corner {
      position: absolute;
      font-size: 7.5pt;
      color: #333;
      white-space: nowrap;
      max-width: ${Math.max(40, pW - m * 2)}mm;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .edge-guide {
      position: absolute;
      font-size: 7pt;
      font-weight: 700;
      color: #555;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .edge-left span, .edge-right span {
      writing-mode: vertical-rl;
      transform: rotate(180deg);
      white-space: nowrap;
    }
    .guide-inner {
      padding: 12mm;
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 6mm;
    }
    .guide-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8mm;
      border-bottom: 0.5mm solid #8b6914;
      padding-bottom: 4mm;
    }
    .guide-kicker { font-size: 8pt; font-weight: 800; color: #8b6914; letter-spacing: 0.08em; }
    .guide-header h1 { margin: 1mm 0 0; font-size: 16pt; }
    .guide-stats { font-size: 8.5pt; text-align: right; line-height: 1.45; }
    .guide-tip {
      background: #fef3c7;
      border: 0.35mm solid #d97706;
      border-radius: 2mm;
      padding: 2.5mm 3.5mm;
      font-size: 8.5pt;
    }
    .guide-map-wrap {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 0;
    }
    .guide-map-box {
      position: relative;
      max-width: 100%;
      max-height: 100%;
      border: 0.4mm solid #333;
      overflow: hidden;
    }
    .guide-map-box img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .guide-cell {
      position: absolute;
      border: 0.45mm dashed #0284c7;
      background: rgba(2, 132, 199, 0.10);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .guide-cell span {
      background: rgba(12, 74, 110, 0.88);
      color: #fff;
      font-size: 10pt;
      font-weight: 800;
      padding: 1mm 2.5mm;
      border-radius: 1.5mm;
    }
    .ruler-block {
      border-top: 0.3mm solid #ccc;
      padding-top: 3mm;
    }
    .ruler-label { font-size: 8pt; font-weight: 700; margin-bottom: 2mm; color: #444; }
    .rulers-row { display: flex; gap: 6mm; align-items: center; flex-wrap: wrap; }
    .ruler-bar {
      height: 6mm;
      border: 0.4mm solid #000;
      background: repeating-linear-gradient(90deg, #f3f4f6 0, #f3f4f6 5mm, #e5e7eb 5mm, #e5e7eb 10mm);
      font-size: 7pt;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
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
      <strong>${safeTitle}</strong> · ${layout.totalPages} hojas ${layout.paperLabel} (${layout.colsPages}×${layout.rowsPages}) · 1 casilla = ${layout.cellSizeMm.toFixed(1)} mm · Recuerda elegir <strong>Escala 100% / Sin márgenes</strong>
    </div>
    <button onclick="window.print()">🖨️ Imprimir / Guardar PDF</button>
  </div>
  <div class="sheets-wrap">
    ${guideHtml}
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
  return layout;
}

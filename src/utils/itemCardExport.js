import { buildCardSubtitle } from './customCards.js';
import { getVisibleCardBullets } from '../components/ItemCardPreview.jsx';
import { formatDistances, getDistanceUnit } from './distanceUnits.js';

const safeSlug = (str) =>
  String(str || 'carta')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase() || 'carta';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la ilustración de la carta.'));
    img.src = src;
  });
}

function wrapParagraphs(ctx, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text || '').split(/\r?\n/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Break overly long single word if needed
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/**
 * Renders a classic D&D 5e parchment card to an HD PNG (1000px wide, dynamic height)
 * and triggers an immediate file download.
 */
export async function exportCardAsPng(card) {
  if (!card) return;
  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch {}
  }

  const W = 1000;
  const PAD_X = 56;
  const PAD_TOP = 52;
  const PAD_BOTTOM = 48;
  const CONTENT_W = W - PAD_X * 2;

  const unit = getDistanceUnit();
  const title = (card.name || 'Sin nombre').trim().toUpperCase();
  const subtitle = buildCardSubtitle(card);
  const loreText = formatDistances((card.lore || card.description || '').trim(), unit);
  const traits = getVisibleCardBullets(card).map(tr => ({
    ...tr,
    text: formatDistances(tr.text, unit),
  }));
  const chargesMax = Math.min(20, Number(card.charges?.max) || 0);
  const chargesRecharge = (card.charges?.recharge || '').trim();
  const quoteText = (card.quote || '').trim().replace(/^["«]|["»]$/g, '');

  const weaponStats = [];
  if (card.showCombatStats !== false && (card.itemKind === 'weapon' || card.dmg)) {
    const mb = parseInt(card.magicBonus, 10) || 0;
    if (mb !== 0) weaponStats.push(`Bono: ${mb > 0 ? `+${mb}` : mb} Atq/Daño`);
    if (card.dmg) weaponStats.push(`Daño: ${card.dmg}`);
    if (card.hit && mb === 0) weaponStats.push(`Ataque: ${card.hit}`);
    if (card.range) weaponStats.push(`Alcance: ${formatDistances(card.range, unit)}`);
    if (card.mastery) weaponStats.push(`Maestría: ${card.mastery}`);
  }

  let loadedImg = null;
  if (card.cardImage) {
    try { loadedImg = await loadImage(card.cardImage); } catch {}
  }

  // Measurement pass
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext('2d');

  const TITLE_FONT = "800 44px 'Cinzel', Georgia, serif";
  const SUB_FONT   = "italic 700 24px 'Palatino Linotype', Palatino, Georgia, serif";
  const BODY_FONT  = "400 24px 'Palatino Linotype', Palatino, Georgia, serif";
  const TRAIT_TITLE_FONT = "700 24px 'Palatino Linotype', Palatino, Georgia, serif";
  const STATS_FONT = "700 21px 'Palatino Linotype', Palatino, Georgia, serif";

  mctx.font = TITLE_FONT;
  const titleLines = wrapParagraphs(mctx, title, CONTENT_W);

  mctx.font = SUB_FONT;
  const subLines = subtitle ? wrapParagraphs(mctx, subtitle, CONTENT_W) : [];

  const aspectRatioNum = card.imageAspect === '4/3' ? (3 / 4) : card.imageAspect === '1/1' ? 1 : (7 / 16);
  const IMG_H = loadedImg ? Math.round(CONTENT_W * aspectRatioNum) : 0;

  mctx.font = BODY_FONT;
  const loreLines = loreText ? wrapParagraphs(mctx, loreText, CONTENT_W) : [];

  const BULLET_INDENT = 34;
  const traitBlocks = traits.map(tr => {
    mctx.font = TRAIT_TITLE_FONT;
    const tLines = tr.title?.trim() ? wrapParagraphs(mctx, tr.title.trim(), CONTENT_W - BULLET_INDENT) : [];
    mctx.font = BODY_FONT;
    const bLines = tr.text?.trim() ? wrapParagraphs(mctx, tr.text.trim(), CONTENT_W - BULLET_INDENT) : [];
    return { tLines, bLines };
  });

  mctx.font = STATS_FONT;
  const statsLines = weaponStats.length > 0 ? wrapParagraphs(mctx, weaponStats.join('  •  '), CONTENT_W) : [];
  mctx.font = SUB_FONT;
  const quoteLines = quoteText ? wrapParagraphs(mctx, `«${quoteText}»`, CONTENT_W - 40) : [];

  // Calculate exact height
  let totalH = PAD_TOP;
  totalH += titleLines.length * 52;
  if (subLines.length > 0) totalH += 4 + subLines.length * 32;
  if (loadedImg) totalH += 22 + IMG_H;
  if (loreLines.length > 0) totalH += 26 + loreLines.length * 34;
  if (traitBlocks.length > 0) {
    totalH += 24;
    for (const blk of traitBlocks) {
      totalH += blk.tLines.length * 32 + blk.bLines.length * 33 + 18;
    }
  }
  if (chargesMax > 0) {
    totalH += 56;
  }
  if (statsLines.length > 0) {
    totalH += 24 + statsLines.length * 30;
  }
  if (quoteLines.length > 0) {
    totalH += 18 + quoteLines.length * 30;
  }
  totalH += PAD_BOTTOM;

  const H = Math.max(420, totalH);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. Parchment background gradient
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.22, 60, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
  bg.addColorStop(0, '#fbf5e4');
  bg.addColorStop(0.62, '#f1e3c4');
  bg.addColorStop(1, '#e4cf9f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle parchment warm noise flecks
  ctx.save();
  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * W;
    const py = Math.abs(y) * H;
    const rad = (i % 3) + 0.8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(139, 98, 42, 0.035)' : 'rgba(255, 250, 235, 0.06)';
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Warm edge vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
  vig.addColorStop(0, 'rgba(120,82,28,0)');
  vig.addColorStop(1, 'rgba(110,72,22,0.18)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Outer & inner decorative parchment borders
  ctx.save();
  drawRoundedRectPath(ctx, 10, 10, W - 20, H - 20, 20);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#9a742e';
  ctx.stroke();

  drawRoundedRectPath(ctx, 20, 20, W - 40, H - 40, 14);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(139,105,20,0.48)';
  ctx.stroke();
  ctx.restore();

  // 2. Title
  let y = PAD_TOP;
  ctx.textBaseline = 'top';
  ctx.font = TITLE_FONT;
  ctx.fillStyle = '#6e1410';
  for (const line of titleLines) {
    ctx.fillText(line, PAD_X, y);
    y += 52;
  }

  // 3. Italic subtitle
  if (subLines.length > 0) {
    y += 4;
    ctx.font = SUB_FONT;
    ctx.fillStyle = '#24160b';
    for (const line of subLines) {
      ctx.fillText(line, PAD_X, y);
      y += 32;
    }
  }

  // 4. Panoramic artwork (object-cover with vertical anchor imagePosY)
  if (loadedImg) {
    y += 22;
    const imgX = PAD_X;
    const imgY = y;
    const imgW = CONTENT_W;
    const imgH = IMG_H;
    const posY = (typeof card.imagePosY === 'number' ? card.imagePosY : 50) / 100;

    const frameMode = ['solid', 'none'].includes(card.imageFrame) ? card.imageFrame : 'soft';

    if (frameMode === 'solid') {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 5;
      drawRoundedRectPath(ctx, imgX, imgY, imgW, imgH, 16);
      ctx.fillStyle = '#1b120b';
      ctx.fill();
      ctx.restore();
    }

    // Draw artwork on an isolated layer so soft mode can feather its edges
    const layer = document.createElement('canvas');
    layer.width = imgW;
    layer.height = imgH;
    const lctx = layer.getContext('2d');

    lctx.save();
    drawRoundedRectPath(lctx, 0, 0, imgW, imgH, frameMode === 'solid' ? 16 : frameMode === 'none' ? 6 : 0);
    lctx.clip();

    const targetRatio = imgW / imgH;
    const srcRatio = loadedImg.width / loadedImg.height;
    let sx = 0, sy = 0, sw = loadedImg.width, sh = loadedImg.height;
    if (srcRatio > targetRatio) {
      sw = loadedImg.height * targetRatio;
      sx = (loadedImg.width - sw) / 2;
    } else {
      sh = loadedImg.width / targetRatio;
      sy = (loadedImg.height - sh) * posY;
    }
    lctx.imageSmoothingEnabled = true;
    lctx.imageSmoothingQuality = 'high';
    lctx.drawImage(loadedImg, sx, sy, sw, sh, 0, 0, imgW, imgH);
    lctx.restore();

    if (frameMode === 'soft') {
      const fadeX = Math.round(imgW * 0.09);
      const fadeY = Math.round(imgH * 0.12);
      const gx = lctx.createLinearGradient(0, 0, imgW, 0);
      gx.addColorStop(0, 'rgba(0,0,0,0)');
      gx.addColorStop(fadeX / imgW, 'rgba(0,0,0,1)');
      gx.addColorStop(1 - fadeX / imgW, 'rgba(0,0,0,1)');
      gx.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.globalCompositeOperation = 'destination-in';
      lctx.fillStyle = gx;
      lctx.fillRect(0, 0, imgW, imgH);
      const gy = lctx.createLinearGradient(0, 0, 0, imgH);
      gy.addColorStop(0, 'rgba(0,0,0,0)');
      gy.addColorStop(fadeY / imgH, 'rgba(0,0,0,1)');
      gy.addColorStop(1 - fadeY / imgH, 'rgba(0,0,0,1)');
      gy.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = gy;
      lctx.fillRect(0, 0, imgW, imgH);
      lctx.globalCompositeOperation = 'source-over';
    }

    ctx.drawImage(layer, imgX, imgY);

    if (frameMode === 'solid') {
      ctx.save();
      drawRoundedRectPath(ctx, imgX, imgY, imgW, imgH, 16);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2c1a0e';
      ctx.stroke();
      ctx.restore();
    }

    y += imgH;
  }

  // 5. Narrative lore
  if (loreLines.length > 0) {
    y += 26;
    ctx.font = BODY_FONT;
    ctx.fillStyle = '#1f140b';
    for (const line of loreLines) {
      if (line) ctx.fillText(line, PAD_X, y);
      y += 34;
    }
  }

  // 6. Bullet traits / levels
  if (traitBlocks.length > 0) {
    y += 24;
    for (const blk of traitBlocks) {
      // Bullet circle
      ctx.fillStyle = '#1f140b';
      ctx.beginPath();
      ctx.arc(PAD_X + 10, y + 14, 5, 0, Math.PI * 2);
      ctx.fill();

      if (blk.tLines.length > 0) {
        ctx.font = TRAIT_TITLE_FONT;
        ctx.fillStyle = '#180e07';
        for (const line of blk.tLines) {
          ctx.fillText(line, PAD_X + BULLET_INDENT, y);
          y += 32;
        }
      }
      if (blk.bLines.length > 0) {
        ctx.font = BODY_FONT;
        ctx.fillStyle = '#24160b';
        for (const line of blk.bLines) {
          if (line) ctx.fillText(line, PAD_X + BULLET_INDENT, y);
          y += 33;
        }
      }
      y += 18;
    }
  }

  // 6b. Printable Charges row
  if (chargesMax > 0) {
    y += 10;
    ctx.strokeStyle = 'rgba(110, 20, 16, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, y);
    ctx.lineTo(PAD_X + CONTENT_W, y);
    ctx.stroke();
    y += 16;
    const chLabel = `Cargas${chargesRecharge ? ` (${chargesRecharge})` : ''}:`;
    ctx.font = STATS_FONT;
    ctx.fillStyle = '#6e1410';
    ctx.fillText(chLabel, PAD_X, y);
    const labelW = ctx.measureText(chLabel).width;
    let cx = PAD_X + labelW + 18;
    const cy = y + 11;
    for (let i = 0; i < chargesMax; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,250,240,0.8)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#6e1410';
      ctx.stroke();
      cx += 28;
      if (cx > PAD_X + CONTENT_W - 12) break;
    }
    y += 30;
  }

  // 7. Weapon stats footer strip
  if (statsLines.length > 0) {
    y += 10;
    ctx.strokeStyle = 'rgba(110, 20, 16, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PAD_X, y);
    ctx.lineTo(PAD_X + CONTENT_W, y);
    ctx.stroke();
    y += 14;
    ctx.font = STATS_FONT;
    ctx.fillStyle = '#6e1410';
    for (const line of statsLines) {
      ctx.fillText(line, PAD_X, y);
      y += 30;
    }
  }

  // 8. Optional flavor quote
  if (quoteLines.length > 0) {
    y += 14;
    ctx.save();
    ctx.font = "italic 400 22px 'Palatino Linotype', Palatino, Georgia, serif";
    ctx.fillStyle = '#5c3317';
    ctx.textAlign = 'center';
    for (const line of quoteLines) {
      ctx.fillText(line, W / 2, y);
      y += 30;
    }
    ctx.restore();
  }

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `carta_${safeSlug(card.name)}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

const escapeHtml = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Opens a dedicated print-ready sheet (A4 / Letter) with 1 or more cards arranged
 * in a clean grid with optional cut marks, ready for physical printing or Save as PDF.
 */
export function printCardsSheet(cards, { columns = 2, showCutMarks = true, sheetTitle = 'Cartas D&D 5e' } = {}) {
  const list = (Array.isArray(cards) ? cards : [cards]).filter(Boolean);
  if (list.length === 0) return false;

  const win = window.open('', '_blank', 'width=1024,height=840');
  if (!win) return false;

  const unit = getDistanceUnit();
  const cardsHtml = list.map(card => {
    const title = escapeHtml((card.name || 'Sin nombre').trim());
    const subtitle = escapeHtml(buildCardSubtitle(card));
    const lore = escapeHtml(formatDistances((card.lore || card.description || '').trim(), unit)).replace(/\r?\n/g, '<br/>');
    const posY = typeof card.imagePosY === 'number' ? card.imagePosY : 50;
    const artAspectCss = card.imageAspect === '4/3' ? '4 / 3' : card.imageAspect === '1/1' ? '1 / 1' : '16 / 7';
    const artFrame = ['solid', 'none'].includes(card.imageFrame) ? card.imageFrame : 'soft';
    const SOFT_MASK = 'linear-gradient(to right,transparent,#000 9%,#000 91%,transparent),linear-gradient(to bottom,transparent,#000 12%,#000 88%,transparent)';
    const artFrameStyle = artFrame === 'solid'
      ? ''
      : artFrame === 'none'
        ? 'border:none;background:transparent;border-radius:4px;'
        : `border:none;background:transparent;border-radius:0;-webkit-mask-image:${SOFT_MASK};-webkit-mask-composite:source-in;mask-image:${SOFT_MASK};mask-composite:intersect;`;
    const traits = getVisibleCardBullets(card).map(tr => ({
      ...tr,
      text: formatDistances(tr.text, unit),
    }));
    const chargesMax = Math.min(20, Number(card.charges?.max) || 0);
    const chargesRecharge = escapeHtml((card.charges?.recharge || '').trim());
    const quote = escapeHtml((card.quote || '').trim().replace(/^["«]|["»]$/g, ''));

    const weaponStats = [];
    if (card.showCombatStats !== false && (card.itemKind === 'weapon' || card.dmg)) {
      const mb = parseInt(card.magicBonus, 10) || 0;
      if (mb !== 0) weaponStats.push(`<strong>Bono:</strong> ${mb > 0 ? `+${mb}` : mb} Atq/Daño`);
      if (card.dmg) weaponStats.push(`<strong>Daño:</strong> ${escapeHtml(card.dmg)}`);
      if (card.hit && mb === 0) weaponStats.push(`<strong>Ataque:</strong> ${escapeHtml(card.hit)}`);
      if (card.range) weaponStats.push(`<strong>Alcance:</strong> ${escapeHtml(formatDistances(card.range, unit))}`);
      if (card.mastery) weaponStats.push(`<strong>Maestría:</strong> ${escapeHtml(card.mastery)}`);
    }

    return `
      <div class="card-slot ${showCutMarks ? 'with-cut' : ''}">
        <article class="dnd-card">
          <div class="card-inner">
            <h2 class="card-title">${title}</h2>
            ${subtitle ? `<p class="card-subtitle">${subtitle}</p>` : ''}
            ${card.cardImage ? `
              <div class="card-art" style="aspect-ratio: ${artAspectCss};${artFrameStyle}">
                <img src="${card.cardImage}" alt="${title}" style="object-position: 50% ${posY}%;" />
              </div>
            ` : ''}
            ${lore ? `<p class="card-lore">${lore}</p>` : ''}
            ${traits.length > 0 ? `
              <ul class="card-traits">
                ${traits.map(tr => `
                  <li style="${tr.locked ? 'opacity:0.55;' : ''}">
                    ${tr.title ? `<div class="trait-title">${escapeHtml(tr.title)}</div>` : ''}
                    ${tr.text ? `<div class="trait-text">${escapeHtml(tr.text).replace(/\r?\n/g, '<br/>')}</div>` : ''}
                  </li>
                `).join('')}
              </ul>
            ` : ''}
            ${chargesMax > 0 ? `
              <div class="card-charges">
                <strong>Cargas${chargesRecharge ? ` (${chargesRecharge})` : ''}:</strong>
                ${Array.from({ length: chargesMax }, () => '<span class="charge-dot"></span>').join('')}
              </div>
            ` : ''}
            ${weaponStats.length > 0 ? `
              <div class="card-stats">${weaponStats.join(' &nbsp;·&nbsp; ')}</div>
            ` : ''}
            ${quote ? `<p class="card-quote">«${quote}»</p>` : ''}
          </div>
        </article>
      </div>
    `;
  }).join('');

  win.document.open();
  win.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(sheetTitle)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;800;900&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body {
      margin: 0;
      padding: 0;
      background: #231912;
      font-family: 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif;
      color: #1f140b;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 10px 18px;
      background: #1a110b;
      border-bottom: 2px solid #9a742e;
      color: #f3e7cf;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 13px;
    }
    .toolbar-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .toolbar button {
      border: 1px solid rgba(212,168,75,0.45);
      background: #3d2512;
      color: #f3e7cf;
      font-weight: 700;
      font-size: 12px;
      padding: 6px 12px;
      border-radius: 7px;
      cursor: pointer;
    }
    .toolbar button.active { background: #d4a84b; color: #1a0e05; border-color: #d4a84b; }
    .toolbar button.primary { background: #1a5c2a; border-color: #3a9c50; color: #fff; }
    .toolbar button:hover { filter: brightness(1.1); }
    .sheet {
      max-width: 210mm;
      min-height: 297mm;
      margin: 18px auto;
      padding: 10mm;
      background: #ffffff;
      box-shadow: 0 12px 40px rgba(0,0,0,0.5);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(${columns}, minmax(0, 1fr));
      gap: 6mm;
      align-items: start;
    }
    .card-slot {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .card-slot.with-cut {
      padding: 2mm;
      border: 0.8px dashed #b9a47a;
      border-radius: 4px;
    }
    .dnd-card {
      border-radius: 10px;
      background: radial-gradient(ellipse at 50% 20%, #faf3e0 0%, #f1e3c4 62%, #e6d2a8 100%);
      border: 2px solid #9a742e;
      box-shadow: inset 0 0 0 2.5px #f6ecd6, inset 0 0 0 3.5px rgba(139,105,20,0.45), inset 0 0 22px rgba(120,82,28,0.18);
      overflow: hidden;
    }
    .card-inner { padding: 14px 16px; }
    .grid.cols-3 .card-inner { padding: 10px 11px; }
    .card-title {
      margin: 0;
      font-family: 'Cinzel', Georgia, serif;
      font-weight: 800;
      font-size: 18px;
      line-height: 1.15;
      color: #6e1410;
      font-variant: small-caps;
      letter-spacing: 0.02em;
    }
    .grid.cols-3 .card-title { font-size: 13.5px; }
    .card-subtitle {
      margin: 2px 0 0;
      font-size: 11.5px;
      font-style: italic;
      font-weight: 700;
      color: #24160b;
    }
    .grid.cols-3 .card-subtitle { font-size: 9.5px; }
    .card-art {
      margin-top: 8px;
      width: 100%;
      aspect-ratio: 16 / 7;
      border-radius: 7px;
      overflow: hidden;
      border: 1.5px solid #2c1a0e;
      background: #1b120b;
    }
    .card-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .card-lore {
      margin: 9px 0 0;
      font-size: 11.5px;
      line-height: 1.42;
      color: #1f140b;
    }
    .grid.cols-3 .card-lore { font-size: 9.2px; line-height: 1.35; margin-top: 6px; }
    .card-traits {
      margin: 9px 0 0;
      padding-left: 16px;
      list-style: disc;
      font-size: 11px;
      line-height: 1.38;
      color: #1f140b;
    }
    .grid.cols-3 .card-traits { font-size: 8.8px; line-height: 1.3; padding-left: 13px; margin-top: 6px; }
    .card-traits li { margin-bottom: 6px; }
    .card-traits li:last-child { margin-bottom: 0; }
    .trait-title { font-weight: 800; color: #180e07; }
    .trait-text { color: #24160b; }
    .card-charges {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px solid rgba(110,20,16,0.22);
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      font-size: 10.5px;
    }
    .card-charges strong { color: #6e1410; }
    .charge-dot {
      display: inline-block;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      border: 1.5px solid #6e1410;
      background: rgba(255,250,240,0.8);
    }
    .card-quote {
      margin: 7px 0 0;
      text-align: center;
      font-style: italic;
      font-size: 10px;
      color: #5c3317;
    }
    .card-stats {
      margin-top: 9px;
      padding-top: 6px;
      border-top: 1px solid rgba(110,20,16,0.3);
      font-size: 10.5px;
      color: #3d2512;
    }
    .card-stats strong { color: #6e1410; }
    .grid.cols-3 .card-stats { font-size: 8.5px; margin-top: 6px; padding-top: 4px; }

    @page { size: auto; margin: 8mm; }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .sheet { max-width: none; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-group">
      <strong>${escapeHtml(sheetTitle)}</strong>
      <span style="opacity:.75">(${list.length} carta${list.length !== 1 ? 's' : ''})</span>
    </div>
    <div class="toolbar-group">
      <button type="button" id="btn-c1" onclick="setCols(1)">1 col (Tarjetón)</button>
      <button type="button" id="btn-c2" class="${columns === 2 ? 'active' : ''}" onclick="setCols(2)">2 cols (Grande)</button>
      <button type="button" id="btn-c3" class="${columns === 3 ? 'active' : ''}" onclick="setCols(3)">3 cols (Estándar)</button>
      <button type="button" id="btn-cut" class="${showCutMarks ? 'active' : ''}" onclick="toggleCut()">Guías de corte</button>
      <button type="button" class="primary" onclick="window.print()">Imprimir / Guardar PDF</button>
    </div>
  </div>
  <main class="sheet">
    <div id="grid" class="grid cols-${columns}">
      ${cardsHtml}
    </div>
  </main>
  <script>
    function setCols(n) {
      var g = document.getElementById('grid');
      g.style.gridTemplateColumns = 'repeat(' + n + ', minmax(0, 1fr))';
      g.className = 'grid cols-' + n;
      [1,2,3].forEach(function(k) {
        var b = document.getElementById('btn-c' + k);
        if (b) b.className = k === n ? 'active' : '';
      });
    }
    function toggleCut() {
      var btn = document.getElementById('btn-cut');
      var on = !btn.classList.contains('active');
      btn.classList.toggle('active', on);
      document.querySelectorAll('.card-slot').forEach(function(el) {
        el.classList.toggle('with-cut', on);
      });
    }
  </script>
</body>
</html>`);
  win.document.close();
  return true;
}

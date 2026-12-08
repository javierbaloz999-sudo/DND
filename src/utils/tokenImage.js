/**
 * Token / Peana image processing & ring frame styles (100% client-side via Canvas -> WebP).
 */

export const TOKEN_FRAMES = {
  gold:     { id: 'gold',     label: 'Oro antiguo', border: '#c49a3a', outer: '#5c3f0e', inner: '#f3d98b', glow: 'rgba(196, 154, 58, 0.45)', swatch: '#c49a3a' },
  blue:     { id: 'blue',     label: 'Azul real',   border: '#2b5ca8', outer: '#102447', inner: '#7fb0f5', glow: 'rgba(43, 92, 168, 0.45)',  swatch: '#2b5ca8' },
  crimson:  { id: 'crimson',  label: 'Carmesí',     border: '#a62626', outer: '#4a0d0d', inner: '#e87a7a', glow: 'rgba(166, 38, 38, 0.45)',  swatch: '#a62626' },
  purple:   { id: 'purple',   label: 'Arcano',      border: '#7533a8', outer: '#2f0e4a', inner: '#c796f0', glow: 'rgba(117, 51, 168, 0.45)', swatch: '#7533a8' },
  emerald:  { id: 'emerald',  label: 'Esmeralda',   border: '#227a3d', outer: '#0c3619', inner: '#7ad696', glow: 'rgba(34, 122, 61, 0.45)',  swatch: '#227a3d' },
  silver:   { id: 'silver',   label: 'Acero',       border: '#9ca3af', outer: '#374151', inner: '#e5e7eb', glow: 'rgba(156, 163, 175, 0.45)', swatch: '#9ca3af' },
  bronze:   { id: 'bronze',   label: 'Bronce',      border: '#a86432', outer: '#4a260c', inner: '#e2a878', glow: 'rgba(168, 100, 50, 0.45)', swatch: '#a86432' },
  obsidian: { id: 'obsidian', label: 'Obsidiana',   border: '#3b332d', outer: '#14110f', inner: '#7d7065', glow: 'rgba(40, 34, 30, 0.5)',    swatch: '#3b332d' },
  none:     { id: 'none',     label: 'Sin marco',   border: 'transparent', outer: 'transparent', inner: 'transparent', glow: 'none', swatch: 'transparent' },
};

const CUSTOM_COLORS_KEY = 'dndTracker_CustomTokenColors';

function normalizeHex(raw) {
  const s = String(raw || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return null;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

/**
 * Generates a metallic 3-stop token ring frame (border + dark outer + bright inner + glow)
 * from any custom #RRGGBB hex color. Because the hex itself is stored in `tokenFrame`,
 * custom ring colors work across JSON exports and Player Views without needing localStorage.
 */
export function makeMetallicFrameFromHex(hex, label = '') {
  const clean = normalizeHex(hex);
  if (!clean) return TOKEN_FRAMES.gold;
  const { r, g, b } = hexToRgb(clean);
  const outer = rgbToHex(r * 0.42, g * 0.42, b * 0.42);
  const inner = rgbToHex(r + (255 - r) * 0.48, g + (255 - g) * 0.48, b + (255 - b) * 0.48);
  return {
    id: clean,
    label: label.trim() || clean.toUpperCase(),
    border: clean,
    outer,
    inner,
    glow: `rgba(${r}, ${g}, ${b}, 0.46)`,
    swatch: clean,
  };
}

export function loadCustomTokenColors() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_COLORS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .map(item => {
        const hex = normalizeHex(item?.hex);
        if (!hex) return null;
        return { hex, label: String(item?.label || '').trim() || hex.toUpperCase() };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomTokenColor(hex, label = '') {
  const clean = normalizeHex(hex);
  if (!clean) return loadCustomTokenColors();
  const existing = loadCustomTokenColors();
  const cleanLabel = String(label || '').trim() || clean.toUpperCase();
  const idx = existing.findIndex(c => c.hex === clean);
  const next = idx >= 0
    ? existing.map((c, i) => (i === idx ? { hex: clean, label: cleanLabel } : c))
    : [...existing, { hex: clean, label: cleanLabel }];
  try {
    localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Error guardando paleta de colores de peana:', err);
  }
  return next;
}

export function deleteCustomTokenColor(hex) {
  const clean = normalizeHex(hex);
  const next = loadCustomTokenColors().filter(c => c.hex !== clean);
  try {
    localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(next));
  } catch (err) {
    console.error('Error eliminando color personalizado:', err);
  }
  return next;
}

export function resolveTokenFrame(frameId = 'gold') {
  if (!frameId || frameId === 'auto') return TOKEN_FRAMES.gold;
  if (TOKEN_FRAMES[frameId]) return TOKEN_FRAMES[frameId];
  const hex = normalizeHex(frameId);
  if (hex) return makeMetallicFrameFromHex(hex);
  return TOKEN_FRAMES.gold;
}

export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve({ img, src: reader.result });
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen.'));
    img.src = src;
  });
}

/**
 * Flood-fills from the 4 corners of an ImageData buffer to remove uniform/parchment
 * outer corners while keeping protruding details (like spear tips or wizard hats).
 */
function stripCornerBackground(imageData, tolerance = 34) {
  const { width, height, data } = imageData;
  // Sample average RGB across small 4x4 patches in the 4 corners
  const samples = [];
  const corners = [
    [0, 0],
    [width - 4, 0],
    [0, height - 4],
    [width - 4, height - 4],
  ];
  for (const [cx, cy] of corners) {
    for (let dy = 0; dy < 4; dy++) {
      for (let dx = 0; dx < 4; dx++) {
        const x = Math.max(0, Math.min(width - 1, cx + dx));
        const y = Math.max(0, Math.min(height - 1, cy + dy));
        const idx = (y * width + x) * 4;
        if (data[idx + 3] > 20) {
          samples.push([data[idx], data[idx + 1], data[idx + 2]]);
        }
      }
    }
  }
  if (samples.length === 0) return imageData;

  let sr = 0, sg = 0, sb = 0;
  for (const [r, g, b] of samples) { sr += r; sg += g; sb += b; }
  const bgR = sr / samples.length;
  const bgG = sg / samples.length;
  const bgB = sb / samples.length;

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const colorDist = (idx) => {
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const hardTol = tolerance * 1.45;
  const softTol = hardTol + 18;

  const trySeed = (x, y) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    if (data[idx + 3] < 15 || colorDist(idx) <= hardTol) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  // Seed along all 4 outer edges
  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % width;
    const y = (pos - x) / width;
    const idx = pos * 4;
    data[idx + 3] = 0;

    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < width - 1 ? pos + 1 : -1,
      y > 0 ? pos - width : -1,
      y < height - 1 ? pos + width : -1,
    ];
    for (const nPos of neighbors) {
      if (nPos < 0 || visited[nPos]) continue;
      const nIdx = nPos * 4;
      const dist = colorDist(nIdx);
      if (data[nIdx + 3] < 15 || dist <= hardTol) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      } else if (dist <= softTol) {
        // Soft anti-aliased edge feathering
        const alphaRatio = (dist - hardTol) / (softTol - hardTol);
        data[nIdx + 3] = Math.round(data[nIdx + 3] * alphaRatio);
      }
    }
  }

  return imageData;
}

/**
 * Renders the cropped/processed token onto a square canvas and exports a compact WebP dataURL.
 *
 * @param {HTMLImageElement} img
 * @param {Object} opts
 * @param {'circle'|'cutout'} opts.mode  'circle' clips cleanly to a circle; 'cutout' strips outer corner background so hats/weapons can pop out
 * @param {number} opts.zoom             Scale multiplier (>= 1)
 * @param {number} opts.offsetX          Normalized pan X (-1..1)
 * @param {number} opts.offsetY          Normalized pan Y (-1..1)
 * @param {number} opts.tolerance        Background strip tolerance (10..70) when mode === 'cutout'
 * @param {number} opts.size             Output square pixel size (default 256)
 */
export function getTokenCanvasDimensions(mode = 'circle', size = 256) {
  if (mode === 'rect') return { width: Math.round(size * 0.74), height: size };
  if (mode === 'wide') return { width: size, height: Math.round(size * 0.74) };
  return { width: size, height: size };
}

export function renderTokenCanvas(canvas, img, {
  mode = 'circle',
  zoom = 1.08,
  offsetX = 0,
  offsetY = 0,
  tolerance = 34,
  size = 256,
} = {}) {
  const { width, height } = getTokenCanvasDimensions(mode, size);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const iw = img.naturalWidth || img.width || width;
  const ih = img.naturalHeight || img.height || height;
  // Cover-fit scale so the image fills the target frame at zoom = 1
  const baseScale = Math.max(width / iw, height / ih);
  const scale = baseScale * Math.max(0.5, zoom);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const dx = (width - drawW) / 2 + offsetX * width * 0.5;
  const dy = (height - drawH) / 2 + offsetY * height * 0.5;

  ctx.save();
  if (mode === 'circle') {
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.min(width, height) / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  if (mode === 'cutout') {
    const imgData = ctx.getImageData(0, 0, width, height);
    stripCornerBackground(imgData, tolerance);
    ctx.putImageData(imgData, 0, 0);
  }
}

export function exportTokenDataUrl(img, opts = {}) {
  const canvas = document.createElement('canvas');
  renderTokenCanvas(canvas, img, { size: 256, ...opts });

  // Try compact WebP first (supports alpha transparency & ~15-25 KB)
  let url = canvas.toDataURL('image/webp', 0.84);
  if (!url.startsWith('data:image/webp')) {
    url = canvas.toDataURL('image/png');
  } else if (url.length > 48000) {
    // Re-encode slightly lighter to stay friendly with localStorage quotas
    url = canvas.toDataURL('image/webp', 0.72);
  }
  return url;
}

/**
 * Resizes an uploaded faction crest / special symbol image into a crisp,
 * compact 96x96 WebP (preserving transparency and aspect ratio via contain-fit).
 */
export async function exportEmblemDataUrl(file) {
  const { img } = await loadImageFromFile(file);
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const iw = img.naturalWidth || img.width || size;
  const ih = img.naturalHeight || img.height || size;
  const pad = 4;
  const scale = Math.min((size - pad * 2) / iw, (size - pad * 2) / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, dw, dh);

  let url = canvas.toDataURL('image/webp', 0.88);
  if (!url.startsWith('data:image/webp')) {
    url = canvas.toDataURL('image/png');
  } else if (url.length > 18000) {
    url = canvas.toDataURL('image/webp', 0.72);
  }
  return url;
}

export const CARD_ART_ASPECTS = {
  '16/7': { id: '16/7', label: 'Panorámico', css: '16 / 7', width: 800, height: 350, previewW: 480, previewH: 210 },
  '4/3':  { id: '4/3',  label: 'Clásico',    css: '4 / 3',  width: 720, height: 540, previewW: 400, previewH: 300 },
  '1/1':  { id: '1/1',  label: 'Cuadrado',   css: '1 / 1',  width: 600, height: 600, previewW: 320, previewH: 320 },
};

export function getCardArtAspectSpec(aspect = '16/7') {
  return CARD_ART_ASPECTS[aspect] || CARD_ART_ASPECTS['16/7'];
}

function getRotatedBounds(iw, ih, rotation = 0) {
  const rad = (rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    effW: iw * c + ih * s,
    effH: iw * s + ih * c,
  };
}

/**
 * Computes the exact zoom value (relative to cover-fit) so the full rotated
 * image fits completely inside the chosen aspect frame with zero clipping.
 */
export function getCardArtFitZoom(img, { aspect = '16/7', rotation = 0 } = {}) {
  if (!img) return 1.0;
  const spec = getCardArtAspectSpec(aspect);
  const iw = img.naturalWidth || img.width || spec.width;
  const ih = img.naturalHeight || img.height || spec.height;
  const { effW, effH } = getRotatedBounds(iw, ih, rotation);
  const coverScale = Math.max(spec.width / effW, spec.height / effH);
  const containScale = Math.min(spec.width / effW, spec.height / effH);
  return Math.max(0.35, Math.min(1.0, Number((containScale / coverScale).toFixed(2))));
}

/**
 * Renders an item/weapon card illustration onto a canvas with pan, zoom,
 * rotation, horizontal flip, aspect ratio, ambient blur backdrop, and
 * optional magic background removal.
 */
export function renderCardArtCanvas(canvas, img, {
  aspect = '16/7',
  zoom = 1.0,
  offsetX = 0,
  offsetY = 0,
  rotation = 0,
  flipX = false,
  removeBg = false,
  tolerance = 34,
  bgStyle = 'dark',
  width,
  height,
} = {}) {
  const spec = getCardArtAspectSpec(aspect);
  const outW = width || spec.width;
  const outH = height || spec.height;
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, outW, outH);

  // 1. Backdrop fill
  if (bgStyle === 'blur' && img) {
    ctx.fillStyle = '#16100b';
    ctx.fillRect(0, 0, outW, outH);
    const iw = img.naturalWidth || img.width || outW;
    const ih = img.naturalHeight || img.height || outH;
    const { effW, effH } = getRotatedBounds(iw, ih, rotation);
    const blurScale = Math.max(outW / effW, outH / effH) * 1.16;
    const bw = iw * blurScale;
    const bh = ih * blurScale;
    ctx.save();
    ctx.filter = `blur(${Math.max(10, Math.round(outW * 0.024))}px) brightness(0.56) saturate(1.15)`;
    ctx.translate(outW / 2, outH / 2);
    if (rotation) ctx.rotate((rotation * Math.PI) / 180);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, -bw / 2, -bh / 2, bw, bh);
    ctx.restore();
    // Subtle dark vignette so the foreground artwork pops cleanly
    const vig = ctx.createRadialGradient(outW * 0.5, outH * 0.5, outW * 0.18, outW * 0.5, outH * 0.5, outW * 0.7);
    vig.addColorStop(0, 'rgba(0,0,0,0.04)');
    vig.addColorStop(1, 'rgba(12,7,3,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, outW, outH);
  } else if (bgStyle === 'parchment') {
    const bg = ctx.createRadialGradient(outW * 0.5, outH * 0.35, outW * 0.08, outW * 0.5, outH * 0.5, outW * 0.65);
    bg.addColorStop(0, '#faf3e0');
    bg.addColorStop(0.65, '#f0e0bc');
    bg.addColorStop(1, '#e2cb9c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, outW, outH);
  } else {
    ctx.fillStyle = '#1b120b';
    ctx.fillRect(0, 0, outW, outH);
  }

  if (!img) return;

  const iw = img.naturalWidth || img.width || outW;
  const ih = img.naturalHeight || img.height || outH;
  const { effW, effH } = getRotatedBounds(iw, ih, rotation);
  const baseScale = Math.max(outW / effW, outH / effH);
  const scale = baseScale * Math.max(0.25, zoom);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const cx = outW / 2 + offsetX * outW * 0.5;
  const cy = outH / 2 + offsetY * outH * 0.5;

  // 2. Prepare optional cutout layer
  let drawSource = img;
  if (removeBg) {
    const layer = document.createElement('canvas');
    const maxSrc = 720;
    const srcScale = Math.min(1, maxSrc / Math.max(iw, ih));
    layer.width = Math.max(1, Math.round(iw * srcScale));
    layer.height = Math.max(1, Math.round(ih * srcScale));
    const lctx = layer.getContext('2d');
    lctx.imageSmoothingEnabled = true;
    lctx.imageSmoothingQuality = 'high';
    lctx.drawImage(img, 0, 0, layer.width, layer.height);
    const imgData = lctx.getImageData(0, 0, layer.width, layer.height);
    stripCornerBackground(imgData, tolerance);
    lctx.putImageData(imgData, 0, 0);
    drawSource = layer;
  }

  // 3. Draw main image with rotation + flip + pan + zoom
  ctx.save();
  ctx.translate(cx, cy);
  if (rotation) ctx.rotate((rotation * Math.PI) / 180);
  if (flipX) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawSource, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function exportCardArtDataUrl(img, opts = {}) {
  const spec = getCardArtAspectSpec(opts.aspect);
  const canvas = document.createElement('canvas');
  renderCardArtCanvas(canvas, img, { width: spec.width, height: spec.height, ...opts });

  let url = canvas.toDataURL('image/webp', 0.84);
  if (!url.startsWith('data:image/webp')) {
    url = canvas.toDataURL('image/jpeg', 0.84);
  } else if (url.length > 82000) {
    url = canvas.toDataURL('image/webp', 0.72);
  }
  return url;
}

/**
 * Token / Peana image processing & ring frame styles (100% client-side via Canvas -> WebP).
 */

export const TOKEN_FRAMES = {
  auto:     { id: 'auto',     label: 'Automático', swatch: 'linear-gradient(135deg, #1a3a6b, #8b6914, #7a1c1c)' },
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

const AUTO_FRAME_BY_TYPE = {
  player:  'blue',
  enemy:   'crimson',
  boss:    'purple',
  neutral: 'emerald',
};

export function resolveTokenFrame(frameId = 'auto', creatureType = 'enemy') {
  const key = !frameId || frameId === 'auto'
    ? (AUTO_FRAME_BY_TYPE[creatureType] || 'gold')
    : frameId;
  return TOKEN_FRAMES[key] || TOKEN_FRAMES.gold;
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
export function renderTokenCanvas(canvas, img, {
  mode = 'circle',
  zoom = 1.08,
  offsetX = 0,
  offsetY = 0,
  tolerance = 34,
  size = 256,
} = {}) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const iw = img.naturalWidth || img.width || size;
  const ih = img.naturalHeight || img.height || size;
  // Cover-fit scale so the shorter side fills the square at zoom = 1
  const baseScale = Math.max(size / iw, size / ih);
  const scale = baseScale * Math.max(0.5, zoom);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const dx = (size - drawW) / 2 + offsetX * size * 0.5;
  const dy = (size - drawH) / 2 + offsetY * size * 0.5;

  ctx.save();
  if (mode === 'circle') {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();

  if (mode === 'cutout') {
    const imgData = ctx.getImageData(0, 0, size, size);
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

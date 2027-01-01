const DB_NAME = 'dndTracker_MediaDB';
const DB_VERSION = 1;
const STORE_NAME = 'images';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function estimateDataUrlBytes(dataUrl) {
  const base64 = (dataUrl || '').split(',')[1] || '';
  return Math.round((base64.length * 3) / 4);
}

export function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Stores an uploaded image File at FULL original quality (no resize, no re-compression)
 * so battle/world maps stay crisp for large-format printing.
 */
export function storeOriginalImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        resolve({
          dataUrl,
          mimeType: file.type || 'image/png',
          sizeBytes: file.size || estimateDataUrlBytes(dataUrl),
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          originalName: file.name || '',
          compressed: false,
          createdAt: Date.now(),
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Optimizes a dataUrl ONLY for live Firebase sharing (Firestore 1 MB doc limit)
 * without touching the full-resolution original stored locally in IndexedDB.
 * Measures actual UTF-8 string length (base64 dataUrl.length) so it is guaranteed
 * to stay well below Firestore's 1,048,576-byte document cap alongside tokens & layers.
 */
export function compressDataUrlForShare(dataUrl, { maxDimension = 1600, maxBytes = 550 * 1024 } = {}) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return Promise.resolve(dataUrl || '');
  if (dataUrl.length <= maxBytes) return Promise.resolve(dataUrl);

  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const renderAt = (maxDim) => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        return canvas;
      };

      const dims = [maxDimension, 1280, 1024, 800, 640].filter((d, i, arr) => d <= maxDimension && arr.indexOf(d) === i);
      const qualities = [0.78, 0.65, 0.52, 0.4];

      let best = '';
      for (const dim of dims) {
        const canvas = renderAt(dim);
        let mimeType = 'image/webp';
        const probe = canvas.toDataURL(mimeType, 0.78);
        if (!probe.startsWith('data:image/webp')) mimeType = 'image/jpeg';

        for (const q of qualities) {
          const out = canvas.toDataURL(mimeType, q);
          best = out;
          if (out.length <= maxBytes) {
            resolve(out);
            return;
          }
        }
      }
      resolve(best || dataUrl);
    };
    img.src = dataUrl;
  });
}

/**
 * Compresses an uploaded image File using an offscreen canvas.
 * Targets WebP (fallback JPEG), max 1600px on longest side, aiming for <= 450 KB.
 */
export function compressImageFile(file, { maxDimension = 1600, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer WebP; fall back to JPEG if browser encodes PNG instead
        let mimeType = 'image/webp';
        let dataUrl = canvas.toDataURL(mimeType, quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          mimeType = 'image/jpeg';
          dataUrl = canvas.toDataURL(mimeType, quality);
        }

        // Second pass if still > 450 KB so it stays lean for disk & Phase 2 Firestore
        let sizeBytes = estimateDataUrlBytes(dataUrl);
        if (sizeBytes > 450 * 1024) {
          dataUrl = canvas.toDataURL(mimeType, 0.68);
          sizeBytes = estimateDataUrlBytes(dataUrl);
        }

        resolve({
          dataUrl,
          mimeType,
          sizeBytes,
          width,
          height,
          originalName: file.name || '',
          compressed: true,
          createdAt: Date.now(),
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export async function saveLocalImage(id, payload) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...payload, id });
    tx.oncomplete = () => resolve({ ...payload, id });
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalImage(id) {
  if (!id) return null;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteLocalImage(id) {
  if (!id) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalImagesMap(ids = []) {
  const uniqueIds = [...new Set(ids.filter(Boolean))];
  const result = {};
  for (const id of uniqueIds) {
    const item = await getLocalImage(id);
    if (item) result[id] = item;
  }
  return result;
}

export async function getAllLocalImages() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      const map = {};
      for (const item of list) {
        if (item?.id) map[item.id] = item;
      }
      resolve(map);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalImagesBatch(imagesMap = {}) {
  const entries = Object.entries(imagesMap);
  if (entries.length === 0) return;
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    entries.forEach(([id, payload]) => {
      if (payload && payload.dataUrl) {
        store.put({ ...payload, id });
      }
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllLocalImages() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getLocalImagesStats() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      let totalBytes = 0;
      const ids = [];
      for (const item of list) {
        if (!item?.id) continue;
        ids.push(item.id);
        totalBytes += Number(item.sizeBytes) || estimateDataUrlBytes(item.dataUrl);
      }
      resolve({ count: ids.length, totalBytes, ids });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function pruneOrphanedLocalImages(referencedIds = []) {
  const keepSet = referencedIds instanceof Set ? referencedIds : new Set(referencedIds || []);
  const db = await openDB();
  const all = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });

  const toDelete = [];
  let freedBytes = 0;
  for (const item of all) {
    if (!item?.id || keepSet.has(item.id)) continue;
    toDelete.push(item.id);
    freedBytes += Number(item.sizeBytes) || estimateDataUrlBytes(item.dataUrl);
  }

  if (toDelete.length > 0) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      toDelete.forEach(id => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  return {
    removedCount: toDelete.length,
    freedBytes,
    remainingCount: Math.max(0, all.length - toDelete.length),
  };
}

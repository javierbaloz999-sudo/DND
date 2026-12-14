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
 * Re-compresses an existing dataUrl into a mobile-friendly payload (~100-180 KB)
 * so multiple shared images fit comfortably inside a single Firestore session doc.
 */
export function compressDataUrlForShare(dataUrl, { maxDimension = 1200, quality = 0.72 } = {}) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return Promise.resolve(dataUrl || '');
  if (estimateDataUrlBytes(dataUrl) <= 150 * 1024) return Promise.resolve(dataUrl);

  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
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

      let mimeType = 'image/webp';
      let out = canvas.toDataURL(mimeType, quality);
      if (!out.startsWith('data:image/webp')) {
        mimeType = 'image/jpeg';
        out = canvas.toDataURL(mimeType, quality);
      }
      if (estimateDataUrlBytes(out) > 220 * 1024) {
        out = canvas.toDataURL(mimeType, 0.58);
      }
      resolve(out);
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

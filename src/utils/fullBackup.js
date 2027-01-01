import {
  getAllLocalImages,
  saveLocalImagesBatch,
  clearAllLocalImages,
  getLocalImagesStats,
  pruneOrphanedLocalImages,
  formatBytes,
} from './moduleImageStore.js';

const BACKUP_FORMAT = 'dnd-full-backup-v1';
const LOCAL_STORAGE_SOFT_LIMIT_BYTES = 5 * 1024 * 1024;

// Claves efímeras o de sesión que nunca deben copiarse de un origen a otro
const NEVER_EXPORT_KEYS = new Set([
  'dndTracker_SpotifyAuth',
  'dndTracker_SpotifyPkceVerifier',
  'dndTracker_ActiveSession',
]);

// Claves de Spotify que se respetan si el destino ya las tiene configuradas
const PRESERVE_IF_PRESENT_KEYS = new Set([
  'dndTracker_SpotifyAuth',
  'dndTracker_SpotifyClientId',
  'dndTracker_MusicMoods',
  'dndTracker_MusicAutoCombat',
]);

/**
 * Recolecta todos los IDs de imágenes locales referenciados por módulos
 * y por la colección general de recursos.
 */
export function collectReferencedImageIds() {
  const refs = new Set();
  const addFromList = (items) => {
    if (!Array.isArray(items)) return;
    items.forEach(item => {
      if (!item || typeof item !== 'object') return;
      if (item.localImageId) refs.add(item.localImageId);
      if (item.imageId) refs.add(item.imageId);
    });
  };

  try {
    const rawMods = localStorage.getItem('dndTracker_Modules');
    const parsed = rawMods ? JSON.parse(rawMods) : [];
    const mods = Array.isArray(parsed) ? parsed : (parsed?.modules || []);
    mods.forEach(m => addFromList(m?.resources));
  } catch {
    // ignore corrupted modules json
  }

  try {
    const rawGen = localStorage.getItem('dndTracker_GeneralResources');
    const gen = rawGen ? JSON.parse(rawGen) : [];
    addFromList(gen);
  } catch {
    // ignore corrupted general resources json
  }

  return refs;
}

/**
 * Calcula estadísticas de uso de localStorage (UTF-16) e IndexedDB.
 */
export async function getStorageDiagnostics() {
  let keyCount = 0;
  let localStorageBytes = 0;
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith('dndTracker_')) continue;
    const val = localStorage.getItem(key) || '';
    keyCount += 1;
    localStorageBytes += (key.length + val.length) * 2;
  }

  const localStoragePercent = Math.min(
    100,
    Math.round((localStorageBytes / LOCAL_STORAGE_SOFT_LIMIT_BYTES) * 100)
  );

  let imageCount = 0;
  let imagesBytes = 0;
  let orphanImageCount = 0;
  try {
    const stats = await getLocalImagesStats();
    const refs = collectReferencedImageIds();
    imageCount = stats.count;
    imagesBytes = stats.totalBytes;
    orphanImageCount = stats.ids.filter(id => !refs.has(id)).length;
  } catch {
    imageCount = 0;
    imagesBytes = 0;
    orphanImageCount = 0;
  }

  return {
    keyCount,
    localStorageBytes,
    localStorageLimitBytes: LOCAL_STORAGE_SOFT_LIMIT_BYTES,
    localStoragePercent,
    imageCount,
    imagesBytes,
    orphanImageCount,
  };
}

/**
 * Elimina imágenes en IndexedDB que ya no están referenciadas por ningún módulo ni recurso general.
 */
export async function cleanupOrphanedStorageImages() {
  const refs = collectReferencedImageIds();
  const res = await pruneOrphanedLocalImages(refs);
  return {
    removedCount: res.removedCount,
    freedBytes: res.freedBytes,
    remainingCount: res.remainingCount,
    freedLabel: formatBytes(res.freedBytes),
  };
}

/**
 * Exporta el estado local de la app (claves dndTracker_*) y todas las imágenes de IndexedDB.
 */
export async function exportFullBackup() {
  const lsData = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith('dndTracker_') || NEVER_EXPORT_KEYS.has(key)) continue;
    const val = localStorage.getItem(key);
    if (val !== null) lsData[key] = val;
  }

  let images = {};
  try {
    images = await getAllLocalImages();
  } catch {
    images = {};
  }

  const bundle = {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: Date.now(),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    localStorage: lsData,
    images,
  };

  const json = JSON.stringify(bundle);
  const blob = new Blob([json], { type: 'application/json' });
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `respaldo_completo_dnd_${dateStr}.json`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return {
    filename,
    keyCount: Object.keys(lsData).length,
    imageCount: Object.keys(images).length,
    sizeLabel: formatBytes(blob.size),
  };
}

/**
 * Importa un archivo de respaldo completo (dnd-full-backup-v1) de forma atómica:
 * crea un snapshot en memoria de localStorage antes de escribir y revierte todo si ocurre
 * un error (por ejemplo, QuotaExceededError). Tras confirmar localStorage, reemplaza
 * las imágenes de IndexedDB para evitar huérfanas.
 */
export async function importFullBackup(file, { preserveExistingSpotify = true } = {}) {
  const text = await file.text();
  let bundle;
  try {
    bundle = JSON.parse(text);
  } catch {
    throw new Error('El archivo seleccionado no es un JSON válido.');
  }

  if (!bundle || bundle.format !== BACKUP_FORMAT || !bundle.localStorage || typeof bundle.localStorage !== 'object') {
    throw new Error('Este archivo no es un Respaldo Completo de la app (esperado formato dnd-full-backup-v1).');
  }

  if (bundle.images !== undefined && (bundle.images === null || typeof bundle.images !== 'object' || Array.isArray(bundle.images))) {
    throw new Error('La sección de imágenes del respaldo no tiene un formato válido.');
  }

  // Snapshot previo para rollback atómico
  const rollbackSnapshot = new Map();
  for (let i = 0; i < localStorage.length; i += 1) {
    const existingKey = localStorage.key(i);
    if (!existingKey || !existingKey.startsWith('dndTracker_')) continue;
    const val = localStorage.getItem(existingKey);
    if (val !== null) rollbackSnapshot.set(existingKey, val);
  }

  const incomingKeys = new Set(Object.keys(bundle.localStorage));
  const keysToRemove = [];
  for (const existingKey of rollbackSnapshot.keys()) {
    if (NEVER_EXPORT_KEYS.has(existingKey)) continue;
    if (preserveExistingSpotify && PRESERVE_IF_PRESENT_KEYS.has(existingKey)) continue;
    if (!incomingKeys.has(existingKey)) {
      keysToRemove.push(existingKey);
    }
  }

  let restoredKeys = 0;
  try {
    for (const oldKey of keysToRemove) {
      localStorage.removeItem(oldKey);
    }

    for (const [key, val] of Object.entries(bundle.localStorage)) {
      if (!key || !key.startsWith('dndTracker_') || NEVER_EXPORT_KEYS.has(key)) continue;
      if (preserveExistingSpotify && PRESERVE_IF_PRESENT_KEYS.has(key) && localStorage.getItem(key)) {
        continue;
      }
      if (typeof val === 'string') {
        localStorage.setItem(key, val);
        restoredKeys += 1;
      }
    }
  } catch (err) {
    // Revertir completamente localStorage al estado anterior
    const currentAppKeys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('dndTracker_')) currentAppKeys.push(k);
    }
    for (const k of currentAppKeys) {
      if (!rollbackSnapshot.has(k)) localStorage.removeItem(k);
    }
    for (const [k, v] of rollbackSnapshot.entries()) {
      try {
        localStorage.setItem(k, v);
      } catch {
        // best effort rollback
      }
    }

    const isQuota = err?.name === 'QuotaExceededError' || /quota/i.test(String(err?.message || ''));
    if (isQuota) {
      throw new Error('No hay suficiente espacio en el almacenamiento local del navegador (QuotaExceededError). Se restauraron tus datos anteriores sin cambios.');
    }
    throw new Error(`No se pudo restaurar el respaldo: ${err?.message || 'error inesperado'}. Se restauraron tus datos anteriores sin cambios.`);
  }

  const images = bundle.images && typeof bundle.images === 'object' ? bundle.images : null;
  let imageCount = 0;
  if (images) {
    imageCount = Object.keys(images).length;
    await clearAllLocalImages();
    if (imageCount > 0) {
      await saveLocalImagesBatch(images);
    }
  }

  return {
    keyCount: restoredKeys,
    imageCount,
  };
}

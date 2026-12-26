import { getAllLocalImages, saveLocalImagesBatch, formatBytes } from './moduleImageStore';

const BACKUP_FORMAT = 'dnd-full-backup-v1';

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
 * Exporta absolutamente todo el estado local de la app:
 * - Todas las claves de localStorage (combate, módulos, mapas tácticos, muros, niebla,
 *   NPCs, sesiones, tesorería, homebrew, monstruos/hechizos/armas/tarjetas custom, tienda, preferencias).
 * - Todas las imágenes de mapas y recursos guardadas en IndexedDB.
 */
export async function exportFullBackup() {
  const lsData = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || NEVER_EXPORT_KEYS.has(key)) continue;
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
 * Importa un archivo de respaldo completo (dnd-full-backup-v1).
 * Restaura todas las claves de localStorage y todas las imágenes de IndexedDB
 * conservando sus IDs exactos. Si el destino ya tiene Spotify configurado,
 * lo conserva intacto.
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

  // Limpiar claves antiguas de la app que no vengan en el respaldo para que el PC destino
  // quede idéntico al origen (respetando claves efímeras y Spotify si ya está configurado).
  const incomingKeys = new Set(Object.keys(bundle.localStorage));
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const existingKey = localStorage.key(i);
    if (!existingKey || !existingKey.startsWith('dndTracker_')) continue;
    if (NEVER_EXPORT_KEYS.has(existingKey)) continue;
    if (preserveExistingSpotify && PRESERVE_IF_PRESENT_KEYS.has(existingKey)) continue;
    if (!incomingKeys.has(existingKey)) {
      keysToRemove.push(existingKey);
    }
  }
  for (const oldKey of keysToRemove) {
    localStorage.removeItem(oldKey);
  }

  let restoredKeys = 0;
  for (const [key, val] of Object.entries(bundle.localStorage)) {
    if (!key || NEVER_EXPORT_KEYS.has(key)) continue;
    if (preserveExistingSpotify && PRESERVE_IF_PRESENT_KEYS.has(key) && localStorage.getItem(key)) {
      continue;
    }
    if (typeof val === 'string') {
      localStorage.setItem(key, val);
      restoredKeys += 1;
    }
  }

  const images = bundle.images && typeof bundle.images === 'object' ? bundle.images : {};
  const imageCount = Object.keys(images).length;
  if (imageCount > 0) {
    await saveLocalImagesBatch(images);
  }

  return {
    keyCount: restoredKeys,
    imageCount,
  };
}

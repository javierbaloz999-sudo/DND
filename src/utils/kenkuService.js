// ─────────────────────────────────────────────────────────────────────────────
// kenkuService.js — Lightweight client for Kenku FM Remote HTTP API v1
// Default endpoint: http://127.0.0.1:3333 (enable "Start Remote" in Kenku FM).
// ─────────────────────────────────────────────────────────────────────────────

const KENKU_URL_KEY = 'dndTracker_KenkuRemoteUrl_v1';
export const DEFAULT_KENKU_URL = 'http://127.0.0.1:3333';

export function loadKenkuUrl() {
  try {
    const saved = localStorage.getItem(KENKU_URL_KEY);
    return (saved && saved.trim()) ? saved.trim().replace(/\/+$/, '') : DEFAULT_KENKU_URL;
  } catch {
    return DEFAULT_KENKU_URL;
  }
}

export function saveKenkuUrl(url) {
  const clean = String(url || DEFAULT_KENKU_URL).trim().replace(/\/+$/, '');
  try {
    localStorage.setItem(KENKU_URL_KEY, clean || DEFAULT_KENKU_URL);
  } catch {
    // ignore storage errors
  }
  return clean || DEFAULT_KENKU_URL;
}

async function kenkuFetch(baseUrl, path, options = {}) {
  const url = `${String(baseUrl || DEFAULT_KENKU_URL).replace(/\/+$/, '')}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Kenku respondió ${res.status}`);
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      return await res.json();
    }
    return null;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Tiempo de espera agotado. ¿Está activo "Start Remote" en Kenku FM?');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function getKenkuPlaylists(baseUrl) {
  const data = await kenkuFetch(baseUrl, '/v1/playlist');
  return Array.isArray(data?.playlists) ? data.playlists : (Array.isArray(data) ? data : []);
}

export async function getKenkuSoundboards(baseUrl) {
  const data = await kenkuFetch(baseUrl, '/v1/soundboard');
  return Array.isArray(data?.soundboards) ? data.soundboards : (Array.isArray(data) ? data : []);
}

export async function getKenkuPlayback(baseUrl) {
  return await kenkuFetch(baseUrl, '/v1/playlist/playback');
}

export async function playKenkuPlaylist(baseUrl, id) {
  return await kenkuFetch(baseUrl, '/v1/playlist/play', {
    method: 'PUT',
    body: JSON.stringify({ id }),
  });
}

export async function kenkuResume(baseUrl) {
  return await kenkuFetch(baseUrl, '/v1/playlist/playback/play', { method: 'PUT' });
}

export async function kenkuPause(baseUrl) {
  return await kenkuFetch(baseUrl, '/v1/playlist/playback/pause', { method: 'PUT' });
}

export async function kenkuNext(baseUrl) {
  return await kenkuFetch(baseUrl, '/v1/playlist/playback/next', { method: 'POST' });
}

export async function kenkuPrevious(baseUrl) {
  return await kenkuFetch(baseUrl, '/v1/playlist/playback/previous', { method: 'POST' });
}

export async function setKenkuVolume(baseUrl, volume01) {
  const v = Math.max(0, Math.min(1, Number(volume01) || 0));
  return await kenkuFetch(baseUrl, '/v1/playlist/playback/volume', {
    method: 'PUT',
    body: JSON.stringify({ volume: v }),
  });
}

export async function playKenkuSound(baseUrl, id) {
  return await kenkuFetch(baseUrl, '/v1/soundboard/play', {
    method: 'PUT',
    body: JSON.stringify({ id }),
  });
}

export async function stopKenkuSound(baseUrl, id) {
  return await kenkuFetch(baseUrl, '/v1/soundboard/stop', {
    method: 'PUT',
    body: JSON.stringify({ id }),
  });
}

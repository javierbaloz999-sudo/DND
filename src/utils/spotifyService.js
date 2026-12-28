// Frontend-only Spotify OAuth 2.0 PKCE + Spotify Connect API helper (no backend required).

const AUTH_STORAGE_KEY = 'dndTracker_SpotifyAuth';
const CLIENT_ID_KEY = 'dndTracker_SpotifyClientId';
const VERIFIER_KEY = 'dndTracker_SpotifyPkceVerifier';
const MOODS_STORAGE_KEY = 'dndTracker_MusicMoods';
const MOODS_SEED_KEY = 'dndTracker_MusicMoods_UserSeed_v3';

const SPOTIFY_SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-public',
  'playlist-modify-private',
  'user-library-modify',
].join(' ');

export const DEFAULT_MUSIC_MOODS = [
  {
    id: 'tavern',
    label: 'Taverna',
    icon: 'ph-beer-stein',
    color: '#d97706',
    searchQuery: 'Taverna D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/5n1XPTvi9RSzTdOfnScSYK?si=c7f3d22521c64047',
    playlistName: 'Taverna',
    autoTrigger: null,
  },
  {
    id: 'explore-fantasy',
    label: 'Fantasía',
    icon: 'ph-sparkle',
    color: '#7c3aed',
    searchQuery: 'Fantasía D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/30oPtJyrY1VYO4jHTeyc7s?si=fd8884ac53514fc2',
    playlistName: 'Fantasía',
    autoTrigger: null,
  },
  {
    id: 'chase',
    label: 'Persecución',
    icon: 'ph-person-simple-run',
    color: '#ef4444',
    searchQuery: 'Persecución D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/5bw8sRaBXXt4rSZAwSHO3s?si=ef0dae4d9fad4497',
    playlistName: 'Persecución',
    autoTrigger: null,
  },
  {
    id: 'explore-calm',
    label: 'Fantasía exploración',
    icon: 'ph-compass',
    color: '#16a34a',
    searchQuery: 'Fantasía exploración D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/3Tx0CncKftPNPPqOZYFhcI?si=146b0208b96c4a0a',
    playlistName: 'Fantasía exploración',
    autoTrigger: 'explore',
  },
  {
    id: 'tavern-combat',
    label: 'Taberna combate',
    icon: 'ph-fist',
    color: '#ea580c',
    searchQuery: 'Taberna combate D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/5UnFHYEiXRID5UarGnymjp?si=05ed70eed2204b37',
    playlistName: 'Taberna combate',
    autoTrigger: null,
  },
  {
    id: 'bardcore-techno',
    label: 'Bardcore Techno 🏰 Medieval Tavern',
    icon: 'ph-music-notes-simple',
    color: '#f97316',
    searchQuery: 'Bardcore Techno Medieval Tavern',
    spotifyUrl: 'https://open.spotify.com/playlist/5SfbYay3Gz4dwm80NmFbiC?si=08bc80cb7fd3410a',
    playlistName: 'Bardcore Techno Medieval Tavern',
    autoTrigger: null,
  },
  {
    id: 'mystery',
    label: 'Misterio',
    icon: 'ph-moon-stars',
    color: '#6366f1',
    searchQuery: 'Misterio D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/0EMvzAlCJzUl7DZz35Ki2A?si=7f2edd73855843ed',
    playlistName: 'Misterio',
    autoTrigger: null,
  },
  {
    id: 'temple',
    label: 'Catedral',
    icon: 'ph-sun',
    color: '#eab308',
    searchQuery: 'Catedral D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/25v24L0lB7nsPAerZY9PMw?si=e37254a3ce48478a',
    playlistName: 'Catedral',
    autoTrigger: null,
  },
  {
    id: 'combat-normal',
    label: 'Combate',
    icon: 'ph-swords',
    color: '#dc2626',
    searchQuery: 'Combate D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/0KhgzHPwQ5sZLwlzjNp1Pu?si=cbebcc60dc67460e',
    playlistName: 'Combate',
    autoTrigger: 'combat',
  },
  {
    id: 'strategy',
    label: 'Estrategia',
    icon: 'ph-chess-knight',
    color: '#0ea5e9',
    searchQuery: 'Estrategia D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/3nH2yLaGRlIMLMrbAzT8QP?si=cbfe796f0de746a3',
    playlistName: 'Estrategia',
    autoTrigger: null,
  },
  {
    id: 'combat-boss',
    label: 'Boss',
    icon: 'ph-skull',
    color: '#9333ea',
    searchQuery: 'Boss D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/1PQUjv1ywWAVnEJcjZZDA5?si=8ab63d7b46344fd6',
    playlistName: 'Boss',
    autoTrigger: 'boss',
  },
  {
    id: 'swamp',
    label: 'Swamp',
    icon: 'ph-drop',
    color: '#0d9488',
    searchQuery: 'Swamp D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/2GByHsR9Pu9oAX5PaZTpUH?si=993fc4daf2344b45',
    playlistName: 'Swamp',
    autoTrigger: null,
  },
  {
    id: 'dungeon',
    label: 'Dungeon',
    icon: 'ph-fire',
    color: '#ea580c',
    searchQuery: 'Dungeon D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/77ecbm3Y64qKG19uWCNMYy?si=cabab7004cbb4033',
    playlistName: 'Dungeon',
    autoTrigger: null,
  },
  {
    id: 'village',
    label: 'Pueblo',
    icon: 'ph-house-line',
    color: '#84cc16',
    searchQuery: 'Pueblo D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/30bjgH2NDGFoLaZrqzgSSO?si=a12053d4ac5f4461',
    playlistName: 'Pueblo',
    autoTrigger: null,
  },
  {
    id: 'desert',
    label: 'Desierto',
    icon: 'ph-sun-horizon',
    color: '#f59e0b',
    searchQuery: 'Desierto D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/6euvgnlilWYrdbGov4blpM?si=647bd73e4c214c8e',
    playlistName: 'Desierto',
    autoTrigger: null,
  },
  {
    id: 'forest',
    label: 'Bosque',
    icon: 'ph-tree',
    color: '#15803d',
    searchQuery: 'Bosque D&D',
    spotifyUrl: 'https://open.spotify.com/playlist/72bdjELVZQSvlG8dGbEwUc?si=1c7bcee67cf34cf1',
    playlistName: 'Bosque',
    autoTrigger: null,
  },
];

export const RECOMMENDED_MOOD_PRESETS = [
  { id: 'city',        label: 'Ciudad / Mercado',   icon: 'ph-castle-turret', color: '#ca8a04', searchQuery: 'Brian Davis Atmosphere The Town D&D' },
  { id: 'dungeon',     label: 'Mazmorra',           icon: 'ph-fire',          color: '#ea580c', searchQuery: 'Brian Davis Atmosphere The Dungeon D&D' },
  { id: 'sea',         label: 'Mar / Barco',        icon: 'ph-anchor',        color: '#0891b2', searchQuery: 'Brian Davis Atmosphere The Salty Sea D&D' },
  { id: 'temple',      label: 'Templo / Ruinas',    icon: 'ph-sun',           color: '#eab308', searchQuery: 'Brian Davis Atmosphere The Cathedral D&D' },
  { id: 'mystery',     label: 'Misterio / Sigilo',  icon: 'ph-moon-stars',    color: '#6366f1', searchQuery: 'Brian Davis Mood Mysterious D&D' },
  { id: 'horror',      label: 'Terror / Emboscada', icon: 'ph-ghost',         color: '#a855f7', searchQuery: 'Brian Davis Mood Creepy Horror D&D' },
  { id: 'court',       label: 'Corte / Intriga',    icon: 'ph-crown',         color: '#d97706', searchQuery: 'D&D Royal Court Noble Instrumental Soundtrack' },
  { id: 'campfire',    label: 'Emotivo / Fogata',   icon: 'ph-cloud-rain',    color: '#3b82f6', searchQuery: 'Brian Davis Mood Somber Campfire D&D' },
  { id: 'victory',     label: 'Victoria',           icon: 'ph-confetti',          color: '#22c55e', searchQuery: 'D&D Victory Celebration Orchestral Instrumental OST' },
  { id: 'chase',       label: 'Persecución',        icon: 'ph-person-simple-run', color: '#ef4444', searchQuery: 'D&D Chase Escape Instrumental Soundtrack' },
  { id: 'forest',      label: 'Bosque / Selva',     icon: 'ph-leaf',              color: '#15803d', searchQuery: 'Brian Davis Atmosphere The Forest D&D' },
  { id: 'desert',      label: 'Desierto / Dunas',   icon: 'ph-sun-horizon',       color: '#f59e0b', searchQuery: 'D&D Desert Fantasy Instrumental Ambient OST' },
  { id: 'winter',      label: 'Nieve / Montaña',    icon: 'ph-snowflake',         color: '#38bdf8', searchQuery: 'D&D Winter Snow Mountain Instrumental Soundtrack' },
  { id: 'astral',      label: 'Plano Astral / Feérico', icon: 'ph-planet',        color: '#c084fc', searchQuery: 'D&D Feywild Astral Sea Instrumental Ambient OST' },
  { id: 'village',     label: 'Pueblo / Aldea',     icon: 'ph-house-line',        color: '#84cc16', searchQuery: 'D&D Peaceful Village Instrumental Fantasy OST' },
  { id: 'underdark',   label: 'Underdark / Caverna', icon: 'ph-mountains',        color: '#4f46e5', searchQuery: 'Brian Davis Atmosphere The Cavern D&D' },
  { id: 'swamp',       label: 'Pantano / Ciénaga',  icon: 'ph-drop',              color: '#0d9488', searchQuery: 'Brian Davis Atmosphere The Swamp D&D' },
  { id: 'storm',       label: 'Tormenta / Noche',   icon: 'ph-cloud-lightning',   color: '#64748b', searchQuery: 'D&D Storm Rain Night Instrumental Ambience' },
  { id: 'ritual',      label: 'Ritual / Culto',     icon: 'ph-pentagram',         color: '#be123c', searchQuery: 'D&D Dark Ritual Cult Instrumental Soundtrack' },
  { id: 'festival',    label: 'Festival / Feria',   icon: 'ph-music-notes-simple', color: '#f97316', searchQuery: 'D&D Medieval Festival Bard Instrumental Tavern' },
];

export function loadMusicMoods() {
  try {
    const seeded = localStorage.getItem(MOODS_SEED_KEY);
    if (!seeded) {
      localStorage.setItem(MOODS_SEED_KEY, '1');
      localStorage.setItem(MOODS_STORAGE_KEY, JSON.stringify(DEFAULT_MUSIC_MOODS));
      return DEFAULT_MUSIC_MOODS;
    }
    const raw = localStorage.getItem(MOODS_STORAGE_KEY);
    if (!raw) return DEFAULT_MUSIC_MOODS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MUSIC_MOODS;
    return parsed;
  } catch {
    return DEFAULT_MUSIC_MOODS;
  }
}

export function saveMusicMoods(moods) {
  try {
    localStorage.setItem(MOODS_STORAGE_KEY, JSON.stringify(moods));
  } catch {
    // ignore quota errors
  }
}

export function getSavedSpotifyClientId() {
  try {
    return localStorage.getItem(CLIENT_ID_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSpotifyClientId(clientId) {
  try {
    localStorage.setItem(CLIENT_ID_KEY, String(clientId || '').trim());
  } catch {
    // ignore
  }
}

export function getSpotifyRedirectUri() {
  return `${window.location.origin}${window.location.pathname}`;
}

export function parseSpotifyInput(input) {
  const s = String(input || '').trim();
  if (!s) return null;

  // spotify:playlist:ID or spotify:album:ID or spotify:track:ID
  const uriMatch = s.match(/^spotify:(playlist|album|track):([a-zA-Z0-9]+)$/);
  if (uriMatch) {
    const [, type, id] = uriMatch;
    return {
      type,
      id,
      uri: `spotify:${type}:${id}`,
      url: `https://open.spotify.com/${type}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
    };
  }

  // https://open.spotify.com/playlist/ID?... (with optional /intl-es/)
  const urlMatch = s.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(playlist|album|track)\/([a-zA-Z0-9]+)/);
  if (urlMatch) {
    const [, type, id] = urlMatch;
    return {
      type,
      id,
      uri: `spotify:${type}:${id}`,
      url: `https://open.spotify.com/${type}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
    };
  }

  return null;
}

// ── PKCE Helpers ─────────────────────────────────────────────────────────────

function randomString(len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => chars[b % chars.length]).join('');
}

async function sha256Base64Url(plain) {
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function startSpotifyLogin(clientId) {
  const cleanId = String(clientId || '').trim();
  if (!cleanId) throw new Error('Ingresa tu Spotify Client ID primero.');
  saveSpotifyClientId(cleanId);

  const verifier = randomString(64);
  const challenge = await sha256Base64Url(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);

  const params = new URLSearchParams({
    client_id: cleanId,
    response_type: 'code',
    redirect_uri: getSpotifyRedirectUri(),
    scope: SPOTIFY_SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    show_dialog: 'true',
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export function loadSpotifyAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSpotifyAuth(auth) {
  try {
    if (!auth) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
    }
  } catch {
    // ignore
  }
}

export function disconnectSpotify() {
  saveSpotifyAuth(null);
}

export async function handleSpotifyOAuthCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const error = params.get('error');

  if (!code && !error) return null;

  // Clean OAuth params from URL without reloading
  params.delete('code');
  params.delete('state');
  params.delete('error');
  const cleanQuery = params.toString();
  const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
  window.history.replaceState({}, document.title, cleanUrl);

  if (error) {
    throw new Error(`Spotify canceló la conexión: ${error}`);
  }

  const clientId = getSavedSpotifyClientId();
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  sessionStorage.removeItem(VERIFIER_KEY);
  if (!clientId || !verifier) {
    throw new Error('Sesión de verificación PKCE expirada. Intenta conectar de nuevo.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'No se pudo obtener el token de Spotify.');
  }

  const auth = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60_000,
    clientId,
  };
  saveSpotifyAuth(auth);
  return auth;
}

export async function getValidSpotifyToken() {
  const auth = loadSpotifyAuth();
  if (!auth?.accessToken) return null;
  if (Date.now() < (auth.expiresAt || 0)) return auth.accessToken;

  if (!auth.refreshToken || !auth.clientId) {
    saveSpotifyAuth(null);
    return null;
  }

  const body = new URLSearchParams({
    client_id: auth.clientId,
    grant_type: 'refresh_token',
    refresh_token: auth.refreshToken,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    saveSpotifyAuth(null);
    return null;
  }

  const refreshed = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || auth.refreshToken,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60_000,
    clientId: auth.clientId,
  };
  saveSpotifyAuth(refreshed);
  return refreshed.accessToken;
}

async function spotifyFetch(path, options = {}) {
  const token = await getValidSpotifyToken();
  if (!token) throw new Error('Spotify no está conectado.');
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) return null;
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* ignore */ }
  if (!res.ok) {
    const msg = json?.error?.message || `Error Spotify (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return json;
}

export async function getSpotifyDevices() {
  const data = await spotifyFetch('/me/player/devices');
  return data?.devices || [];
}

export async function getSpotifyPlaybackState() {
  return spotifyFetch('/me/player');
}

export async function playSpotifyUri(uri, deviceId = '', shuffle = true, offsetTrackUri = null) {
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  const isTrack = uri.startsWith('spotify:track:');
  if (!isTrack) {
    try {
      await spotifyFetch(`/me/player/shuffle?state=${shuffle ? 'true' : 'false'}${deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : ''}`, {
        method: 'PUT',
      });
    } catch {
      // Some devices reject shuffle before play; ignore and continue
    }
  }
  const body = isTrack
    ? { uris: [uri] }
    : (offsetTrackUri
        ? { context_uri: uri, offset: { uri: offsetTrackUri } }
        : { context_uri: uri });
  await spotifyFetch(`/me/player/play${q}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function setSpotifyShuffle(enabled, deviceId = '') {
  const q = `?state=${enabled ? 'true' : 'false'}${deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : ''}`;
  await spotifyFetch(`/me/player/shuffle${q}`, { method: 'PUT' });
}

export async function getPlaylistTracks(playlistId) {
  if (!playlistId) return [];
  let data = null;
  try {
    // Spotify Web API 2026 endpoint
    data = await spotifyFetch(`/playlists/${encodeURIComponent(playlistId)}/items?limit=50`);
  } catch {
    data = await spotifyFetch(`/playlists/${encodeURIComponent(playlistId)}/tracks?limit=50&fields=items(track(id,name,uri,duration_ms,artists(name)))`);
  }
  return (data?.items || [])
    .map(it => it?.item || it?.track)
    .filter(t => t && t.uri && !t.uri.startsWith('spotify:local:'))
    .map(t => ({
      id: t.id || t.uri,
      name: t.name || 'Sin título',
      uri: t.uri,
      durationMs: t.duration_ms || 0,
      artist: (t.artists || []).map(a => a.name).join(', '),
    }));
}

export async function toggleSpotifyPlayPause(currentlyPlaying, deviceId = '') {
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await spotifyFetch(`/me/player/${currentlyPlaying ? 'pause' : 'play'}${q}`, {
    method: 'PUT',
  });
}

export async function skipSpotifyTrack(direction = 'next', deviceId = '') {
  const q = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  await spotifyFetch(`/me/player/${direction === 'prev' ? 'previous' : 'next'}${q}`, {
    method: 'POST',
  });
}

export async function setSpotifyVolume(percent, deviceId = '') {
  const vol = Math.max(0, Math.min(100, Math.round(percent)));
  const q = `?volume_percent=${vol}${deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : ''}`;
  await spotifyFetch(`/me/player/volume${q}`, { method: 'PUT' });
}

export async function getMySpotifyPlaylists() {
  const data = await spotifyFetch('/me/playlists?limit=50');
  return (data?.items || []).filter(Boolean).map(p => ({
    id: p.id,
    name: p.name,
    owner: p.owner?.display_name || 'Yo',
    tracks: p.tracks?.total ?? 0,
    image: p.images?.[0]?.url || '',
    url: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`,
    uri: p.uri,
  }));
}

export async function followSpotifyPlaylist(playlistId) {
  if (!playlistId) return;
  const uri = playlistId.startsWith('spotify:') ? playlistId : `spotify:playlist:${playlistId}`;
  await spotifyFetch(`/me/library?uris=${encodeURIComponent(uri)}`, {
    method: 'PUT',
  });
}

export async function savePlaylistsToSpotifyLibrary(uris = []) {
  const unique = [...new Set(uris.filter(Boolean))];
  if (unique.length === 0) return { saved: 0, skipped: 0, lastError: null };

  let saved = 0;
  let skipped = 0;
  let lastError = null;

  for (const uri of unique) {
    try {
      await spotifyFetch(`/me/library?uris=${encodeURIComponent(uri)}`, {
        method: 'PUT',
      });
      saved += 1;
    } catch (err) {
      // If auth/scope error, stop immediately so user can re-authorize
      if (err?.status === 401 || err?.status === 403) {
        throw err;
      }
      // Fallback: try JSON body format once if query-param returned 400/500
      try {
        await spotifyFetch('/me/library', {
          method: 'PUT',
          body: JSON.stringify({ uris: [uri] }),
        });
        saved += 1;
      } catch (err2) {
        if (err2?.status === 401 || err2?.status === 403) {
          throw err2;
        }
        skipped += 1;
        lastError = err2 || err;
      }
    }
    // Brief pause to avoid Spotify burst 500s
    await new Promise(r => setTimeout(r, 120));
  }

  return { saved, skipped, lastError };
}

export async function searchSpotifyPlaylists(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const data = await spotifyFetch(`/search?type=playlist&limit=10&q=${encodeURIComponent(q)}`);
  return (data?.playlists?.items || []).filter(Boolean).map(p => ({
    id: p.id,
    name: p.name,
    owner: p.owner?.display_name || 'Spotify',
    tracks: p.tracks?.total ?? 0,
    image: p.images?.[0]?.url || '',
    url: p.external_urls?.spotify || `https://open.spotify.com/playlist/${p.id}`,
    uri: p.uri,
  }));
}

export async function searchSpotifyTracks(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const data = await spotifyFetch(`/search?type=track&limit=8&q=${encodeURIComponent(q)}`);
  return (data?.tracks?.items || []).filter(Boolean).map(t => ({
    id: t.id,
    name: t.name,
    artist: (t.artists || []).map(a => a.name).join(', '),
    album: t.album?.name || '',
    image: t.album?.images?.[t.album.images.length - 1]?.url || t.album?.images?.[0]?.url || '',
    durationMs: t.duration_ms || 0,
    url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
    uri: t.uri,
  }));
}

export async function setSpotifyRepeat(state = 'track', deviceId = '') {
  const q = `?state=${encodeURIComponent(state)}${deviceId ? `&device_id=${encodeURIComponent(deviceId)}` : ''}`;
  try {
    await spotifyFetch(`/me/player/repeat${q}`, { method: 'PUT' });
  } catch {
    // Some devices reject repeat; ignore
  }
}

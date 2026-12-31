// ─────────────────────────────────────────────────────────────────────────────
// customPlaylists.js — Editable multi-source playlists (YouTube / Spotify / MP3)
// persisted in localStorage, plus Discord bot `/play` command helpers.
// ─────────────────────────────────────────────────────────────────────────────

const PLAYLISTS_STORAGE_KEY = 'dndTracker_CustomPlaylists_v1';
const DISCORD_CMD_STORAGE_KEY = 'dndTracker_DiscordMusicCmd_v1';

export const DISCORD_CMD_PRESETS = [
  { value: '/play',  label: '/play' },
  { value: '!play',  label: '!play' },
  { value: 'm!play', label: 'm!play' },
  { value: '',       label: 'Solo URL' },
];

export function loadCustomPlaylists() {
  try {
    const raw = localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomPlaylists(map) {
  try {
    localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(map || {}));
  } catch {
    // ignore storage quota errors
  }
}

export function loadDiscordCmdPrefix() {
  try {
    const saved = localStorage.getItem(DISCORD_CMD_STORAGE_KEY);
    return saved !== null ? saved : '/play';
  } catch {
    return '/play';
  }
}

export function saveDiscordCmdPrefix(prefix) {
  try {
    localStorage.setItem(DISCORD_CMD_STORAGE_KEY, String(prefix ?? ''));
  } catch {
    // ignore
  }
}

export function formatDiscordCommand(prefix, url) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return '';
  const cleanPrefix = String(prefix ?? '').trim();
  return cleanPrefix ? `${cleanPrefix} ${cleanUrl}` : cleanUrl;
}

/**
 * Classifies an audio URL into 'youtube' | 'spotify' | 'mp3' | 'unknown'
 * and extracts embed info where supported.
 */
export function classifyAudioUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return { kind: 'unknown', label: 'Enlace', embedUrl: '', normalizedUrl: '' };

  // Spotify URL or URI
  if (/open\.spotify\.com\//i.test(url) || /^spotify:(track|playlist|album|episode):/i.test(url)) {
    let embedUrl = '';
    const mUrl = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album|episode)\/([a-zA-Z0-9]+)/i);
    const mUri = url.match(/^spotify:(track|playlist|album|episode):([a-zA-Z0-9]+)/i);
    const match = mUrl || mUri;
    if (match) {
      embedUrl = `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
    }
    return {
      kind: 'spotify',
      label: 'Spotify',
      embedUrl,
      normalizedUrl: url,
    };
  }

  // YouTube (video or playlist)
  if (/youtube\.com|youtu\.be/i.test(url)) {
    const listMatch = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    const vidMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|[?&]v=)([a-zA-Z0-9_-]{6,15})/);
    const videoId = vidMatch ? vidMatch[1] : '';
    const listId = listMatch ? listMatch[1] : '';
    let embedUrl = '';
    if (videoId) {
      embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0${listId ? `&list=${listId}` : ''}`;
    } else if (listId) {
      embedUrl = `https://www.youtube.com/embed/videoseries?list=${listId}&autoplay=1`;
    }
    return {
      kind: 'youtube',
      label: 'YouTube',
      embedUrl,
      normalizedUrl: url,
      videoId,
      listId,
    };
  }

  // Direct MP3 / audio URL
  if (/\.(mp3|ogg|wav|m4a|flac|aac|webm)(\?|#|$)/i.test(url) || /^https?:\/\//i.test(url)) {
    return {
      kind: 'mp3',
      label: /\.(mp3|ogg|wav|m4a|flac|aac|webm)(\?|#|$)/i.test(url) ? 'MP3' : 'Audio',
      embedUrl: url,
      normalizedUrl: url,
    };
  }

  return { kind: 'unknown', label: 'Enlace', embedUrl: '', normalizedUrl: url };
}

export function suggestTrackTitle(rawUrl, fallback = 'Pista sin título') {
  const url = String(rawUrl || '').trim();
  if (!url) return fallback;
  try {
    const u = new URL(url);
    const segs = u.pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1];
    if (last && !/^(watch|playlist|track|album|embed)$/i.test(last)) {
      const decoded = decodeURIComponent(last).replace(/\.(mp3|ogg|wav|m4a|flac|aac|webm)$/i, '');
      const clean = decoded.replace(/[-_]+/g, ' ').trim();
      if (clean && clean.length >= 2 && clean.length <= 60) return clean;
    }
  } catch {
    // ignore malformed url
  }
  const info = classifyAudioUrl(url);
  if (info.kind === 'youtube') return 'Pista de YouTube';
  if (info.kind === 'spotify') return 'Pista de Spotify';
  return fallback;
}

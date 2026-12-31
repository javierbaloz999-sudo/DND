import { useState, useEffect, useCallback, useRef } from 'react';
import EditablePlaylistSection from './EditablePlaylistSection.jsx';
import KenkuRemoteSection from './KenkuRemoteSection.jsx';
import {
  DEFAULT_MUSIC_MOODS,
  RECOMMENDED_MOOD_PRESETS,
  loadMusicMoods,
  saveMusicMoods,
  getSavedSpotifyClientId,
  getSpotifyRedirectUri,
  parseSpotifyInput,
  startSpotifyLogin,
  loadSpotifyAuth,
  disconnectSpotify,
  handleSpotifyOAuthCallback,
  getSpotifyDevices,
  getSpotifyPlaybackState,
  playSpotifyUri,
  toggleSpotifyPlayPause,
  skipSpotifyTrack,
  setSpotifyVolume,
  setSpotifyShuffle,
  setSpotifyRepeat,
  getMySpotifyPlaylists,
  searchSpotifyPlaylists,
  savePlaylistsToSpotifyLibrary,
  getPlaylistTracks,
} from '../utils/spotifyService.js';

function formatMs(ms) {
  const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const AUTO_COMBAT_KEY = 'dndTracker_MusicAutoCombat';

const MOOD_ICON_OPTIONS = [
  { icon: 'ph-music-notes', label: 'Música',    color: '#0ea5e9' },
  { icon: 'ph-beer-stein',  label: 'Taberna',   color: '#d97706' },
  { icon: 'ph-swords',      label: 'Combate',   color: '#dc2626' },
  { icon: 'ph-skull',       label: 'Boss',      color: '#9333ea' },
  { icon: 'ph-tree',        label: 'Bosque',    color: '#16a34a' },
  { icon: 'ph-sparkle',     label: 'Magia',     color: '#7c3aed' },
  { icon: 'ph-castle-turret', label: 'Ciudad',  color: '#ca8a04' },
  { icon: 'ph-fire',        label: 'Mazmorra',  color: '#ea580c' },
  { icon: 'ph-moon-stars',  label: 'Misterio',  color: '#6366f1' },
  { icon: 'ph-cloud-rain',  label: 'Drama',     color: '#3b82f6' },
  { icon: 'ph-anchor',      label: 'Mar',       color: '#0891b2' },
];

export default function MusicPlayerPanel({
  isOpen,
  onOpen,
  onClose,
  viewMode = 'module',
  hasBossInCombat = false,
  combatCreatures = [],
}) {
  const [moods, setMoods] = useState(() => loadMusicMoods());
  const [panelTab, setPanelTab] = useState('spotify'); // 'spotify' | 'kenku' | 'playlists'
  const [spotifySubTab, setSpotifySubTab] = useState('moods'); // 'moods' | 'songs'
  const [activeMoodId, setActiveMoodId] = useState(null);
  const [activeThemeLabel, setActiveThemeLabel] = useState(null);
  const [editingMoodId, setEditingMoodId] = useState(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [showAddMood, setShowAddMood] = useState(false);
  const [newMoodName, setNewMoodName] = useState('');
  const [newMoodQuery, setNewMoodQuery] = useState('');
  const [newMoodIconIdx, setNewMoodIconIdx] = useState(0);
  const [editMoodLabelDraft, setEditMoodLabelDraft] = useState('');
  const [editMoodTriggerDraft, setEditMoodTriggerDraft] = useState('');
  const [shuffleEnabled, setShuffleEnabled] = useState(true);
  const [showTracksList, setShowTracksList] = useState(false);
  const [activeTracks, setActiveTracks] = useState([]);
  const [loadingTracks, setLoadingTracks] = useState(false);

  // Spotify Premium Connect state
  const [isConnected, setIsConnected] = useState(() => Boolean(loadSpotifyAuth()?.accessToken));
  const [showConnectSetup, setShowConnectSetup] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState(() => getSavedSpotifyClientId());
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [playback, setPlayback] = useState(null); // { isPlaying, trackName, artistName, image, volume }
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Playlist browser (My Playlists / Search Spotify)
  const [browserTab, setBrowserTab] = useState(null); // null | 'mine' | 'search'
  const [searchQuery, setSearchQuery] = useState('');
  const [playlistResults, setPlaylistResults] = useState([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [autoFilling, setAutoFilling] = useState(false);
  const [savingToLibrary, setSavingToLibrary] = useState(false);

  // Auto-switch music on combat start/end (when connected)
  const [autoCombat, setAutoCombat] = useState(() => {
    try { return localStorage.getItem(AUTO_COMBAT_KEY) === '1'; } catch { return false; }
  });
  const prevViewModeRef = useRef(viewMode);

  const persistMoods = (next) => {
    setMoods(next);
    saveMusicMoods(next);
  };

  // Handle OAuth callback on mount
  useEffect(() => {
    handleSpotifyOAuthCallback()
      .then(auth => {
        if (auth) {
          setIsConnected(true);
          setShowConnectSetup(false);
          setStatusMsg('Spotify Premium conectado');
          setTimeout(() => setStatusMsg(''), 3000);
        }
      })
      .catch(err => {
        setErrorMsg(err?.message || 'Error al conectar con Spotify.');
      });
  }, []);

  const refreshPlaybackAndDevices = useCallback(async () => {
    if (!isConnected) return;
    try {
      const [devs, state] = await Promise.all([
        getSpotifyDevices().catch(() => []),
        getSpotifyPlaybackState().catch(() => null),
      ]);
      setDevices(devs);
      if (devs.length > 0) {
        setSelectedDeviceId(prev => {
          if (prev && devs.some(d => d.id === prev)) return prev;
          const active = devs.find(d => d.is_active);
          return active?.id || devs[0].id;
        });
      }
      if (state?.item) {
        setPlayback({
          isPlaying: Boolean(state.is_playing),
          trackUri: state.item.uri || '',
          trackName: state.item.name || '',
          artistName: (state.item.artists || []).map(a => a.name).join(', '),
          image: state.item.album?.images?.[2]?.url || state.item.album?.images?.[0]?.url || '',
          volume: state.device?.volume_percent ?? 60,
          progressMs: state.progress_ms ?? 0,
          durationMs: state.item.duration_ms ?? 0,
          shuffleState: Boolean(state.shuffle_state),
        });
        if (typeof state.shuffle_state === 'boolean') {
          setShuffleEnabled(state.shuffle_state);
        }
      } else if (state) {
        setPlayback(prev => prev ? { ...prev, isPlaying: Boolean(state.is_playing) } : null);
      }
    } catch {
      // ignore transient polling errors
    }
  }, [isConnected]);

  // Poll Spotify playback while panel is open & connected
  useEffect(() => {
    if (!isConnected) return;
    refreshPlaybackAndDevices();
    if (!isOpen) return;
    const timer = setInterval(refreshPlaybackAndDevices, 5000);
    return () => clearInterval(timer);
  }, [isConnected, isOpen, refreshPlaybackAndDevices]);

  const activeMood = moods.find(m => m.id === activeMoodId) || null;
  const activeParsed = activeMood ? parseSpotifyInput(activeMood.spotifyUrl) : null;

  const activateMood = useCallback(async (mood) => {
    setErrorMsg('');
    const parsed = parseSpotifyInput(mood.spotifyUrl);
    if (!parsed) {
      // No playlist assigned yet → open quick editor / search for this mood
      setEditingMoodId(mood.id);
      setUrlDraft(mood.spotifyUrl || '');
      if (isConnected) {
        setBrowserTab('search');
        setSearchQuery(mood.searchQuery || `D&D ${mood.label}`);
        setLoadingPlaylists(true);
        try {
          const items = await searchSpotifyPlaylists(mood.searchQuery || `D&D ${mood.label}`);
          setPlaylistResults(items);
        } catch (err) {
          setErrorMsg(err?.message || 'Error buscando playlists en Spotify.');
        } finally {
          setLoadingPlaylists(false);
        }
      }
      return;
    }

    setActiveMoodId(mood.id);
    setActiveThemeLabel(null);
    setActiveTracks([]);
    if (isConnected) {
      try {
        await playSpotifyUri(parsed.uri, selectedDeviceId, shuffleEnabled);
        setStatusMsg(`Sonando: ${mood.label}`);
        setTimeout(() => setStatusMsg(''), 2500);
        setTimeout(refreshPlaybackAndDevices, 700);
        if (showTracksList && parsed.type === 'playlist') {
          setLoadingTracks(true);
          getPlaylistTracks(parsed.id)
            .then(setActiveTracks)
            .catch(() => {})
            .finally(() => setLoadingTracks(false));
        }
      } catch (err) {
        if (err?.status === 404 || String(err?.message || '').toLowerCase().includes('device')) {
          setErrorMsg('Abre Spotify en tu PC o móvil (y reproduce 1 segundo) para activar el dispositivo.');
        } else {
          setErrorMsg(err?.message || 'No se pudo reproducir en Spotify.');
        }
      }
    }
  }, [isConnected, selectedDeviceId, shuffleEnabled, showTracksList, refreshPlaybackAndDevices]);

  // Allow Scene Blocks (from Sesiones or VTT) to trigger a music mood directly
  useEffect(() => {
    const onExternalMood = (e) => {
      const moodId = e?.detail?.moodId;
      if (!moodId) return;
      const target = moods.find(m => m.id === moodId);
      if (target) {
        activateMood(target);
      }
    };
    window.addEventListener('dnd-activate-music-mood', onExternalMood);
    return () => window.removeEventListener('dnd-activate-music-mood', onExternalMood);
  }, [moods, activateMood]);

  const handleToggleTracksList = async () => {
    const next = !showTracksList;
    setShowTracksList(next);
    if (next && isConnected && activeParsed?.type === 'playlist') {
      setLoadingTracks(true);
      try {
        const list = await getPlaylistTracks(activeParsed.id);
        setActiveTracks(list);
      } catch (err) {
        setErrorMsg(err?.message || 'No se pudieron cargar las canciones de esta playlist.');
      } finally {
        setLoadingTracks(false);
      }
    }
  };

  const handlePlaySpecificTrack = async (trackUri) => {
    if (!isConnected || !activeParsed) return;
    setErrorMsg('');
    try {
      await playSpotifyUri(activeParsed.uri, selectedDeviceId, shuffleEnabled, trackUri);
      setTimeout(refreshPlaybackAndDevices, 500);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo reproducir esa canción.');
    }
  };

  const playCreatureTheme = useCallback(async ({ themeSong, creatureName = 'Enemigo', isBoss = false } = {}) => {
    const parsed = parseSpotifyInput(themeSong?.url || themeSong?.uri || '');
    if (!parsed) return;
    setErrorMsg('');
    if (!isConnected) {
      if (onOpen) onOpen();
      setErrorMsg(`Conecta Spotify para reproducir el tema de ${creatureName} automáticamente.`);
      return;
    }
    try {
      const isTrack = parsed.type === 'track';
      await playSpotifyUri(parsed.uri, selectedDeviceId, !isTrack);
      if (isTrack) {
        await setSpotifyRepeat('track', selectedDeviceId);
      }
      setActiveMoodId(null);
      setActiveThemeLabel({ creatureName, trackName: themeSong?.name || '', isBoss });
      setStatusMsg(`${isBoss ? '👑' : '🎵'} Tema de ${creatureName}`);
      setTimeout(() => setStatusMsg(''), 3500);
      setTimeout(refreshPlaybackAndDevices, 600);
    } catch (err) {
      const msg = err?.message || '';
      if (msg.includes('NO_ACTIVE_DEVICE') || err?.status === 404) {
        setErrorMsg('Abre Spotify en tu PC o celular y dale Play 1 segundo para activar el dispositivo.');
      } else {
        setErrorMsg(msg || `No se pudo reproducir el tema de ${creatureName}.`);
      }
      if (onOpen) onOpen();
    }
  }, [isConnected, selectedDeviceId, refreshPlaybackAndDevices, onOpen]);

  // Listen for global 1-click Boss/Creature theme play events from CreatureCard / ExpandableDetails
  useEffect(() => {
    const onPlayTheme = (e) => {
      if (e?.detail?.themeSong) {
        playCreatureTheme(e.detail);
      }
    };
    window.addEventListener('dnd-play-spotify-theme', onPlayTheme);
    return () => window.removeEventListener('dnd-play-spotify-theme', onPlayTheme);
  }, [playCreatureTheme]);

  // Auto-switch mood when combat starts or exits (only if toggle is ON and Spotify is connected)
  useEffect(() => {
    const prev = prevViewModeRef.current;
    prevViewModeRef.current = viewMode;
    if (!autoCombat || !isConnected || prev === viewMode) return;
    if (viewMode === 'combat') {
      // Priority 1: Boss (or enemy) with a custom Spotify Theme Song
      const themeCreature =
        combatCreatures.find(c => c.type === 'boss' && (c.currentHp ?? 1) > 0 && parseSpotifyInput(c.themeSong?.url))
        || combatCreatures.find(c => (c.currentHp ?? 1) > 0 && parseSpotifyInput(c.themeSong?.url));
      if (themeCreature) {
        playCreatureTheme({
          themeSong: themeCreature.themeSong,
          creatureName: themeCreature.name,
          isBoss: themeCreature.type === 'boss',
        });
        return;
      }
      const targetTrigger = hasBossInCombat ? 'boss' : 'combat';
      const target = moods.find(m => m.autoTrigger === targetTrigger && parseSpotifyInput(m.spotifyUrl))
        || moods.find(m => m.autoTrigger === 'combat' && parseSpotifyInput(m.spotifyUrl));
      if (target) activateMood(target);
    } else if (viewMode === 'module') {
      const target = moods.find(m => m.autoTrigger === 'explore' && parseSpotifyInput(m.spotifyUrl));
      if (target) activateMood(target);
    }
  }, [viewMode, hasBossInCombat, combatCreatures, autoCombat, isConnected, moods, activateMood, playCreatureTheme]);

  const handleSaveMoodUrl = (moodId, url, playlistName = '') => {
    const parsed = parseSpotifyInput(url);
    if (url.trim() && !parsed) {
      setErrorMsg('Pega una URL válida de Spotify (ej. https://open.spotify.com/playlist/...)');
      return;
    }
    setErrorMsg('');
    const next = moods.map(m =>
      m.id === moodId
        ? {
            ...m,
            label: editMoodLabelDraft.trim() || m.label,
            autoTrigger: editMoodTriggerDraft || null,
            spotifyUrl: parsed ? parsed.url : '',
            playlistName: playlistName || (parsed ? m.playlistName : ''),
          }
        : (editMoodTriggerDraft && m.autoTrigger === editMoodTriggerDraft
            ? { ...m, autoTrigger: null }
            : m)
    );
    persistMoods(next);
    setEditingMoodId(null);
    setBrowserTab(null);
    const updatedMood = next.find(m => m.id === moodId);
    if (updatedMood && parsed) {
      activateMood(updatedMood);
    }
  };

  const handleOpenMyPlaylists = async () => {
    setBrowserTab('mine');
    setLoadingPlaylists(true);
    setErrorMsg('');
    try {
      const items = await getMySpotifyPlaylists();
      setPlaylistResults(items);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron cargar tus playlists.');
    } finally {
      setLoadingPlaylists(false);
    }
  };

  const handleSearchPlaylists = async (qOverride = null) => {
    const q = (qOverride ?? searchQuery).trim();
    if (!q) return;
    setBrowserTab('search');
    setLoadingPlaylists(true);
    setErrorMsg('');
    try {
      const items = await searchSpotifyPlaylists(q);
      setPlaylistResults(items);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo buscar en Spotify.');
    } finally {
      setLoadingPlaylists(false);
    }
  };

  const handleAutoFillRecommended = async () => {
    if (!isConnected) {
      setShowConnectSetup(true);
      setErrorMsg('Conecta tu Spotify Premium para auto-rellenar los 6 moods con playlists recomendadas de r/DnD.');
      return;
    }
    setAutoFilling(true);
    setErrorMsg('');
    try {
      const updated = await Promise.all(
        moods.map(async (m) => {
          if (parseSpotifyInput(m.spotifyUrl)) return m;
          const results = await searchSpotifyPlaylists(m.searchQuery || `D&D ${m.label}`);
          const best = results[0];
          if (!best) return m;
          return { ...m, spotifyUrl: best.url, playlistName: best.name };
        })
      );
      persistMoods(updated);
      const filled = updated.filter(m => parseSpotifyInput(m.spotifyUrl)).length;
      setStatusMsg(`✨ ${filled} moods listos con playlists de D&D`);
      setTimeout(() => setStatusMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron buscar playlists recomendadas.');
    } finally {
      setAutoFilling(false);
    }
  };

  const handleSaveAllToSpotifyLibrary = async () => {
    if (!isConnected) return;
    const targets = moods
      .map(m => ({ mood: m, parsed: parseSpotifyInput(m.spotifyUrl) }))
      .filter(x => x.parsed && x.parsed.type === 'playlist');
    if (targets.length === 0) return;

    setSavingToLibrary(true);
    setErrorMsg('');
    try {
      const uris = targets.map(({ parsed }) => parsed.uri);
      const { saved, skipped, lastError } = await savePlaylistsToSpotifyLibrary(uris);
      if (saved > 0) {
        setStatusMsg(
          skipped > 0
            ? `💚 ${saved} playlists guardadas en tu Spotify (${skipped} omitidas)`
            : `💚 ${saved} playlists guardadas en tu biblioteca de Spotify`
        );
        setTimeout(() => setStatusMsg(''), 4500);
      } else {
        setErrorMsg(
          `Spotify rechazó guardar las playlists (${lastError?.status || '500'}: ${lastError?.message || 'error interno'}).`
        );
      }
    } catch (err) {
      if (err?.status === 403 || err?.status === 401) {
        setShowConnectSetup(true);
        setErrorMsg(`Falta permiso para guardar en tu biblioteca (${err?.message || '403'}): pulsa «Autorizar» una vez más para activar el permiso de biblioteca.`);
      } else {
        setErrorMsg(err?.message || 'No se pudieron guardar las playlists en Spotify.');
      }
    } finally {
      setSavingToLibrary(false);
    }
  };

  const handleAddPresetMood = async (preset) => {
    if (moods.some(m => m.id === preset.id || m.label.toLowerCase() === preset.label.toLowerCase())) return;
    let spotifyUrl = '';
    let playlistName = '';
    if (isConnected) {
      try {
        const results = await searchSpotifyPlaylists(preset.searchQuery);
        if (results[0]) {
          spotifyUrl = results[0].url;
          playlistName = results[0].name;
        }
      } catch {
        // fallback to empty if search fails
      }
    }
    const entry = {
      ...preset,
      spotifyUrl,
      playlistName,
      autoTrigger: null,
      isCustom: true,
    };
    persistMoods([...moods, entry]);
    if (spotifyUrl) {
      setStatusMsg(`✓ ${preset.label} añadido (${playlistName})`);
      setTimeout(() => setStatusMsg(''), 2500);
    }
  };

  const handleAddAllPresets = async () => {
    const missing = RECOMMENDED_MOOD_PRESETS.filter(
      p => !moods.some(m => m.id === p.id || m.label.toLowerCase() === p.label.toLowerCase())
    );
    if (missing.length === 0) return;
    setAutoFilling(true);
    setErrorMsg('');
    try {
      const created = await Promise.all(
        missing.map(async (preset) => {
          let spotifyUrl = '';
          let playlistName = '';
          if (isConnected) {
            try {
              const results = await searchSpotifyPlaylists(preset.searchQuery);
              if (results[0]) {
                spotifyUrl = results[0].url;
                playlistName = results[0].name;
              }
            } catch { /* ignore */ }
          }
          return { ...preset, spotifyUrl, playlistName, autoTrigger: null, isCustom: true };
        })
      );
      persistMoods([...moods, ...created]);
      setShowAddMood(false);
      setStatusMsg(`✨ ${created.length} moods añadidos y listos`);
      setTimeout(() => setStatusMsg(''), 3000);
    } finally {
      setAutoFilling(false);
    }
  };

  const handleAddCustomMood = async () => {
    const label = newMoodName.trim();
    if (!label) return;
    const preset = MOOD_ICON_OPTIONS[newMoodIconIdx] || MOOD_ICON_OPTIONS[0];
    const query = newMoodQuery.trim() || `D&D ${label} Fantasy Music`;
    let spotifyUrl = '';
    let playlistName = '';
    if (isConnected) {
      try {
        const results = await searchSpotifyPlaylists(query);
        if (results[0]) {
          spotifyUrl = results[0].url;
          playlistName = results[0].name;
        }
      } catch { /* ignore */ }
    }
    const newMood = {
      id: `mood-${Date.now()}`,
      label,
      icon: preset.icon,
      color: preset.color,
      searchQuery: query,
      spotifyUrl,
      playlistName,
      autoTrigger: null,
      isCustom: true,
    };
    persistMoods([...moods, newMood]);
    setNewMoodName('');
    setNewMoodQuery('');
    setNewMoodIconIdx(0);
    setShowAddMood(false);
    if (!spotifyUrl) {
      setEditingMoodId(newMood.id);
      setEditMoodLabelDraft(newMood.label);
      setUrlDraft('');
    }
  };

  const handleDeleteMood = (id, e) => {
    e.stopPropagation();
    const next = moods.filter(m => m.id !== id);
    persistMoods(next);
    if (activeMoodId === id) setActiveMoodId(null);
    if (editingMoodId === id) setEditingMoodId(null);
  };

  const editingMood = moods.find(m => m.id === editingMoodId) || null;
  const redirectUri = getSpotifyRedirectUri();

  // Keep mounted even when minimized so Spotify Embed continues playing smoothly
  return (
    <>
      {/* Discreet minimized Now-Playing pill */}
      {!isOpen && isConnected && playback?.trackName && (
        <div className="fixed bottom-4 left-4 z-[55] flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-[#1a120b]/95 border border-[#1db954]/60 text-[#f2e0b6] shadow-xl backdrop-blur-md max-w-[300px]">
          <button
            type="button"
            onClick={() => onOpen?.()}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
            title="Abrir DJ del DM"
          >
            <i className="ph-bold ph-music-notes text-xs text-[#1db954] flex-shrink-0"></i>
            <span className="text-[11px] font-bold truncate">
              {activeThemeLabel
                ? `${activeThemeLabel.isBoss ? '👑 ' : ''}${activeThemeLabel.creatureName} · `
                : (activeMood ? `${activeMood.label} · ` : '')}
              {playback.trackName}
            </span>
          </button>
          <button
            type="button"
            onClick={() => toggleSpotifyPlayPause(Boolean(playback?.isPlaying), selectedDeviceId).then(() => setTimeout(refreshPlaybackAndDevices, 400)).catch(() => {})}
            className="w-6 h-6 rounded-full bg-[#1db954] text-[#0b1f12] flex items-center justify-center flex-shrink-0"
            title={playback?.isPlaying ? 'Pausar' : 'Reproducir'}
          >
            <i className={`ph-bold ${playback?.isPlaying ? 'ph-pause' : 'ph-play'} text-[11px]`}></i>
          </button>
          <button
            type="button"
            onClick={() => skipSpotifyTrack('next', selectedDeviceId).then(() => setTimeout(refreshPlaybackAndDevices, 500)).catch(() => {})}
            className="p-1 text-[#ead8b8] hover:text-white flex-shrink-0"
            title="Siguiente canción"
          >
            <i className="ph-bold ph-skip-forward text-xs"></i>
          </button>
        </div>
      )}

      <div
        className={`fixed bottom-4 left-4 z-[55] w-[355px] max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-[#8b6914]/70 bg-[#1a120b]/96 text-[#f2e0b6] shadow-2xl backdrop-blur-md transition-all duration-200 ${
          isOpen ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none scale-95'
        }`}
        style={{ maxHeight: '82vh', display: 'flex', flexDirection: 'column' }}
        aria-hidden={!isOpen}
      >
      {/* ── Header ── */}
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#1f140a] via-[#2c1c0f] to-[#1f140a] border-b border-[#8b6914]/45 rounded-t-2xl flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <i className="ph-bold ph-music-notes text-base text-[#1db954] flex-shrink-0"></i>
          <div className="min-w-0">
            <div className="font-cinzel font-black text-xs text-[#f2d08b] truncate">
              DJ del DM · {panelTab === 'playlists' ? 'Playlists' : panelTab === 'kenku' ? 'Kenku FM' : 'Spotify'}
            </div>
            <div className="text-[10px] text-[#cbb187] truncate">
              {panelTab === 'playlists'
                ? 'YouTube · Spotify · MP3 + Discord'
                : panelTab === 'kenku'
                  ? 'Control directo del bot de Discord'
                  : (isConnected ? 'Premium conectado (1 clic)' : 'Modo Embed · Conecta Premium para autoplay')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {panelTab === 'spotify' && (
            <button
              type="button"
              onClick={() => setShowConnectSetup(v => !v)}
              title={isConnected ? 'Ajustes de conexión Spotify' : 'Conectar cuenta Spotify Premium'}
              className={`rounded-lg text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                isConnected
                  ? 'p-1.5 bg-[#1db954]/15 hover:bg-[#1db954]/25 border-[#1db954]/45 text-[#86efac]'
                  : 'px-2 py-1 bg-[#1db954] hover:bg-[#1ed760] border-[#1db954] text-[#0b1f12]'
              }`}
            >
              <i className={`ph-bold ${isConnected ? 'ph-gear-six' : 'ph-spotify-logo'} text-xs`}></i>
              {!isConnected && <span>Conectar</span>}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#cbb187] hover:text-white hover:bg-white/10 rounded-lg transition-colors"
            title="Minimizar (la música sigue sonando)"
          >
            <i className="ph-bold ph-minus text-sm"></i>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Spotify Connect | Kenku Remote | Enlaces (YouTube / MP3 / Discord) */}
      <div className="px-3 py-1.5 bg-[#160e08] border-b border-[#8b6914]/30 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setPanelTab('spotify')}
          className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
            panelTab === 'spotify'
              ? 'bg-[#1db954] text-[#0b1f12]'
              : 'text-[#cbb187] hover:bg-white/5 hover:text-[#f2e0b6]'
          }`}
        >
          <i className="ph-bold ph-spotify-logo text-xs"></i>
          <span>Spotify</span>
        </button>
        <button
          type="button"
          onClick={() => setPanelTab('kenku')}
          className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
            panelTab === 'kenku'
              ? 'bg-[#7c3aed] text-white'
              : 'text-[#cbb187] hover:bg-white/5 hover:text-[#f2e0b6]'
          }`}
        >
          <i className="ph-bold ph-plugs-connected text-xs"></i>
          <span>Kenku FM</span>
        </button>
        <button
          type="button"
          onClick={() => setPanelTab('playlists')}
          className={`flex-1 py-1 px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
            panelTab === 'playlists'
              ? 'bg-[#d4a84b] text-[#1a0e05]'
              : 'text-[#cbb187] hover:bg-white/5 hover:text-[#f2e0b6]'
          }`}
        >
          <i className="ph-bold ph-playlist text-xs"></i>
          <span>Enlaces</span>
        </button>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-3">

        {panelTab === 'kenku' && (
          <KenkuRemoteSection />
        )}

        {panelTab === 'playlists' && (
          <EditablePlaylistSection
            moods={moods}
            activeMoodId={activeMoodId}
            onSelectMood={(id) => setActiveMoodId(id)}
            onAddMoodClick={() => setShowAddMood(v => !v)}
            onDeleteMood={handleDeleteMood}
          />
        )}

        {panelTab === 'playlists' && showAddMood && (
          <div className="p-2.5 rounded-xl bg-[#241910] border border-[#8b6914]/50 space-y-2">
            <div className="text-[10.5px] font-bold text-[#f2d08b]">Nuevo mood / escena</div>
            <input
              type="text"
              value={newMoodName}
              onChange={e => setNewMoodName(e.target.value)}
              placeholder="Ej. Taberna del Cuervo, Combate en el río…"
              className="w-full px-2 py-1 rounded-lg bg-[#120b06] border border-[#8b6914]/45 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
            />
            <div className="flex flex-wrap gap-1">
              {MOOD_ICON_OPTIONS.map((opt, idx) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setNewMoodIconIdx(idx)}
                  title={opt.label}
                  className={`w-6 h-6 rounded border flex items-center justify-center ${
                    newMoodIconIdx === idx ? 'bg-[#3d2512] border-[#f2d08b]' : 'bg-[#120b06] border-[#8b6914]/30'
                  }`}
                >
                  <i className={`ph-bold ${opt.icon} text-xs`} style={{ color: opt.color }}></i>
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddMood(false)}
                className="px-2 py-1 rounded text-[10px] font-bold text-[#cbb187]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!newMoodName.trim()}
                onClick={handleAddCustomMood}
                className="px-2.5 py-1 rounded bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] text-[10px] font-bold"
              >
                Crear mood
              </button>
            </div>
          </div>
        )}

        {panelTab === 'spotify' && (<>

        {/* Status / Error banners */}
        {statusMsg && (
          <div className="text-[11px] font-bold text-[#86efac] bg-[#1a5c2a]/30 border border-[#4ade80]/40 rounded-lg px-2.5 py-1.5">
            {statusMsg}
          </div>
        )}
        {errorMsg && !/restriction violated/i.test(errorMsg) && (
          <div className="text-[11px] font-semibold text-[#fca5a5] bg-[#7a1c1c]/35 border border-[#f87171]/45 rounded-lg px-2.5 py-2 flex items-start justify-between gap-2">
            <div className="space-y-1.5">
              <div>{errorMsg}</div>
              {errorMsg.includes('Autorizar') && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    startSpotifyLogin(clientIdDraft || getSavedSpotifyClientId()).catch(err => setErrorMsg(err.message));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1db954] hover:bg-[#1ed760] text-[#0b1f10] font-bold text-[10.5px] transition-colors"
                >
                  <i className="ph-bold ph-key text-xs"></i>
                  Re-autorizar Spotify ahora
                </button>
              )}
            </div>
            <button type="button" onClick={() => setErrorMsg('')} className="opacity-75 hover:opacity-100">×</button>
          </div>
        )}

        {/* Spotify Premium OAuth Setup panel */}
        {showConnectSetup && (
          <div className="rounded-xl bg-[#241910] border border-[#1db954]/45 p-3 space-y-2 text-[11px]">
            <div className="font-bold text-[#86efac] flex items-center justify-between">
              <span>Conectar Spotify Premium (OAuth PKCE)</span>
              {isConnected && (
                <button
                  type="button"
                  onClick={() => {
                    disconnectSpotify();
                    setIsConnected(false);
                    setPlayback(null);
                    setDevices([]);
                  }}
                  className="text-[10px] text-[#fca5a5] hover:underline"
                >
                  Desconectar
                </button>
              )}
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-[10.5px] text-[#d6c29f]">
              <li>
                Entra a{' '}
                <a
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#86efac] underline font-bold"
                >
                  developer.spotify.com/dashboard
                </a>{' '}
                y pulsa <strong>Create app</strong> (elige <em>Web API</em>).
              </li>
              <li>
                En <strong>Redirect URIs</strong> añade exactamente:
                <div className="mt-1 flex items-center gap-1">
                  <code className="flex-1 px-1.5 py-0.5 rounded bg-black/50 text-[#f2d08b] text-[10px] truncate">
                    {redirectUri}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(redirectUri);
                      setStatusMsg('Redirect URI copiada');
                      setTimeout(() => setStatusMsg(''), 2000);
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#3a2a1c] hover:bg-[#4d3826] text-[10px] font-bold"
                  >
                    Copiar
                  </button>
                </div>
              </li>
              <li>Copia tu <strong>Client ID</strong> y pégalo abajo:</li>
            </ol>
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={clientIdDraft}
                onChange={e => setClientIdDraft(e.target.value)}
                placeholder="Pega tu Spotify Client ID..."
                className="flex-1 px-2 py-1.5 rounded-lg bg-[#120c07] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#1db954]"
              />
              <button
                type="button"
                disabled={!clientIdDraft.trim()}
                onClick={() => startSpotifyLogin(clientIdDraft).catch(err => setErrorMsg(err.message))}
                className="px-3 py-1.5 rounded-lg bg-[#1db954] hover:bg-[#1ed760] disabled:opacity-40 text-[#0b1f12] text-xs font-black"
              >
                Autorizar
              </button>
            </div>
            {window.location.hostname === 'localhost' && (
              <div className="mt-1.5 p-2 rounded-lg bg-[#7a1c1c]/30 border border-[#f87171]/45 text-[10px] text-[#fecaca] flex items-center justify-between gap-2">
                <span>Spotify rechaza <code>localhost</code>. Abre la app en <strong>127.0.0.1</strong> para autorizar:</span>
                <a
                  href={`http://127.0.0.1:${window.location.port || '5173'}${window.location.pathname}`}
                  className="px-2 py-1 rounded bg-[#d4a84b] text-[#1a0e05] font-black whitespace-nowrap"
                >
                  Ir a 127.0.0.1 ↗
                </a>
              </div>
            )}
          </div>
        )}

        {/* Auto-combat toggle (when Premium connected) */}
        {isConnected && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#241910] border border-[#8b6914]/30 text-[11px]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCombat}
                onChange={e => {
                  const v = e.target.checked;
                  setAutoCombat(v);
                  try { localStorage.setItem(AUTO_COMBAT_KEY, v ? '1' : '0'); } catch { /* ignore */ }
                }}
                className="accent-[#1db954]"
              />
              <span className="font-semibold text-[#ead8b8]">Auto-cambiar al iniciar/salir de Combate</span>
            </label>
            <button
              type="button"
              onClick={refreshPlaybackAndDevices}
              className="text-[#cbb187] hover:text-white p-0.5"
              title="Actualizar dispositivos y reproducción"
            >
              <i className="ph-bold ph-arrows-clockwise text-xs"></i>
            </button>
          </div>
        )}

        {/* ── Sub-tab switcher: Moods | Canciones ── */}
        {isConnected && (
          <div className="flex items-center gap-1 p-0.5 rounded-xl bg-[#120c07] border border-[#8b6914]/35">
            <button
              type="button"
              onClick={() => setSpotifySubTab('moods')}
              className={`flex-1 py-1 px-2 rounded-lg text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                spotifySubTab === 'moods'
                  ? 'bg-[#2c1c0f] border border-[#d4a84b]/50 text-[#f2d08b]'
                  : 'text-[#a08060] hover:text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-squares-four text-xs"></i>
              <span>Moods ({moods.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSpotifySubTab('songs');
                if (activeParsed?.type === 'playlist' && !loadingTracks) {
                  setLoadingTracks(true);
                  getPlaylistTracks(activeParsed.id)
                    .then(list => setActiveTracks(list))
                    .catch(err => setErrorMsg(err?.message || 'No se pudieron cargar las canciones de esta playlist.'))
                    .finally(() => setLoadingTracks(false));
                }
              }}
              className={`flex-1 py-1 px-2 rounded-lg text-[10.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                spotifySubTab === 'songs'
                  ? 'bg-[#2c1c0f] border border-[#1db954]/55 text-[#86efac]'
                  : 'text-[#a08060] hover:text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-list-bullets text-xs"></i>
              <span>Canciones{activeMood ? ` · ${activeMood.label}` : ''}</span>
            </button>
          </div>
        )}

        {/* ── Songs view (quick track picker for active mood) ── */}
        {isConnected && spotifySubTab === 'songs' && (
          <div className="rounded-xl border border-[#8b6914]/40 bg-[#1a120b] p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b] truncate">
                {activeMood ? `Canciones · ${activeMood.label}` : 'Elige un Mood primero'}
              </span>
              {activeTracks.length > 0 && (
                <span className="text-[10px] font-mono text-[#a08060] flex-shrink-0">
                  {activeTracks.length} pistas
                </span>
              )}
            </div>
            {!activeParsed || activeParsed.type !== 'playlist' ? (
              <p className="text-[11px] text-[#cbb187] text-center py-4 italic">
                Ve a la pestaña <strong>Moods</strong> y activa una playlist para elegir canciones aquí.
              </p>
            ) : loadingTracks ? (
              <div className="text-[11px] text-[#cbb187] text-center py-5">
                <i className="ph-bold ph-circle-notch animate-spin mr-1.5"></i>
                Cargando canciones…
              </div>
            ) : activeTracks.length === 0 ? (
              <p className="text-[11px] text-[#a08060] text-center py-4 italic">
                Sin canciones disponibles en esta playlist.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto custom-scrollbar space-y-0.5 pr-0.5">
                {activeTracks.map((tr, ti) => {
                  const isCurrent = playback?.trackUri === tr.uri;
                  return (
                    <button
                      key={`${tr.id}-${ti}`}
                      type="button"
                      onClick={() => handlePlaySpecificTrack(tr.uri)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[11px] transition-colors ${
                        isCurrent
                          ? 'bg-[#1db954]/20 border border-[#1db954]/50 text-[#86efac] font-bold'
                          : 'hover:bg-[#2a1d12] border border-transparent text-[#ead8b8]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 truncate">
                        <span className="text-[#8a6d50] mr-1.5 font-mono text-[10px]">{ti + 1}.</span>
                        <span>{tr.name}</span>
                        {tr.artist && <span className="text-[10px] text-[#a08060]"> · {tr.artist}</span>}
                      </div>
                      <span className="text-[9.5px] font-mono text-[#8a6d50] flex-shrink-0">
                        {formatMs(tr.durationMs)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Moods Grid ── */}
        {spotifySubTab === 'moods' && (
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b]">
              Moods de Escena
            </span>
            <div className="flex items-center gap-2">
              {isConnected && moods.some(m => parseSpotifyInput(m.spotifyUrl)?.type === 'playlist') && (
                <button
                  type="button"
                  disabled={savingToLibrary}
                  onClick={handleSaveAllToSpotifyLibrary}
                  title="Guardar todas estas playlists en tu biblioteca de Spotify"
                  className="text-[10px] font-bold text-[#1db954] hover:text-[#86efac] disabled:opacity-50 flex items-center gap-1"
                >
                  <i className={`ph-bold ${savingToLibrary ? 'ph-circle-notch animate-spin' : 'ph-heart'} text-[10px]`}></i>
                  {savingToLibrary ? 'Guardando…' : 'Guardar en Spotify'}
                </button>
              )}
              {moods.some(m => !parseSpotifyInput(m.spotifyUrl)) && (
                <button
                  type="button"
                  disabled={autoFilling}
                  onClick={handleAutoFillRecommended}
                  title="Buscar y asignar automáticamente playlists recomendadas de D&D (Brian Davis / r/DnD) a los moods vacíos"
                  className="text-[10px] font-bold text-[#86efac] hover:text-white disabled:opacity-50 flex items-center gap-1"
                >
                  <i className={`ph-bold ${autoFilling ? 'ph-circle-notch animate-spin' : 'ph-sparkle'} text-[10px]`}></i>
                  {autoFilling ? 'Buscando…' : 'Auto-llenar'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddMood(v => !v)}
                className="text-[10px] font-bold text-[#cbb187] hover:text-[#f2d08b] flex items-center gap-1"
              >
                <i className={`ph-bold ${showAddMood ? 'ph-x' : 'ph-plus'} text-[10px]`}></i>
                {showAddMood ? 'Cancelar' : 'Nuevo'}
              </button>
            </div>
          </div>

          {showAddMood && (
            <div className="mb-2 p-2.5 rounded-lg bg-[#241910] border border-[#8b6914]/40 space-y-2">
              {/* Quick 1-click curated mood presets */}
              {(() => {
                const availablePresets = RECOMMENDED_MOOD_PRESETS.filter(
                  p => !moods.some(m => m.id === p.id || m.label.toLowerCase() === p.label.toLowerCase())
                );
                if (availablePresets.length === 0) return null;
                return (
                  <div className="space-y-1.5 pb-2 border-b border-[#8b6914]/25">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-bold uppercase text-[#d4a84b]">
                        Moods recomendados (1 clic · se auto-llenan)
                      </span>
                      <button
                        type="button"
                        disabled={autoFilling}
                        onClick={handleAddAllPresets}
                        className="text-[9.5px] font-bold text-[#86efac] hover:underline disabled:opacity-50"
                      >
                        {autoFilling ? 'Añadiendo…' : `+ Añadir todos (${availablePresets.length})`}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {availablePresets.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleAddPresetMood(p)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#181009] hover:bg-[#312216] border border-[#8b6914]/40 text-[10px] font-bold text-[#f2e0b6] transition-colors"
                        >
                          <i className={`ph-bold ${p.icon} text-[11px]`} style={{ color: p.color }}></i>
                          <span>{p.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="text-[9.5px] font-bold uppercase text-[#cbb187]">O crear mood propio</div>
              <input
                type="text"
                value={newMoodName}
                onChange={e => setNewMoodName(e.target.value)}
                placeholder="Nombre del mood (ej. Bosque Maldito, Jefe Final...)"
                className="w-full px-2 py-1 rounded bg-[#120c07] border border-[#8b6914]/40 text-xs text-[#f2e0b6]"
              />
              <div className="flex flex-wrap gap-1">
                {MOOD_ICON_OPTIONS.map((opt, idx) => (
                  <button
                    key={opt.icon}
                    type="button"
                    onClick={() => setNewMoodIconIdx(idx)}
                    title={opt.label}
                    className={`w-6 h-6 rounded-md flex items-center justify-center border transition-colors ${
                      newMoodIconIdx === idx
                        ? 'bg-[#3a2a1c] border-[#d4a84b]'
                        : 'bg-[#120c07] border-[#8b6914]/30 hover:border-[#8b6914]/70'
                    }`}
                  >
                    <i className={`ph-bold ${opt.icon} text-xs`} style={{ color: opt.color }}></i>
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newMoodQuery}
                  onChange={e => setNewMoodQuery(e.target.value)}
                  placeholder="Búsqueda Spotify (opcional)..."
                  className="flex-1 px-2 py-1 rounded bg-[#120c07] border border-[#8b6914]/40 text-[11px] text-[#f2e0b6]"
                />
                <button
                  type="button"
                  disabled={!newMoodName.trim()}
                  onClick={handleAddCustomMood}
                  className="px-2.5 py-1 rounded bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] text-[11px] font-bold"
                >
                  Crear
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1">
            {moods.map(mood => {
              const isActive = activeMoodId === mood.id;
              const hasPlaylist = Boolean(parseSpotifyInput(mood.spotifyUrl));
              return (
                <div
                  key={mood.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => activateMood(mood)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateMood(mood); } }}
                  title={hasPlaylist ? (mood.playlistName || 'Playlist asignada') : 'Sin playlist · clic para asignar'}
                  className={`relative group rounded-lg px-2 py-1.5 border text-left transition-all cursor-pointer flex items-center justify-between gap-1 ${
                    isActive
                      ? 'bg-[#1db954]/20 border-[#1db954] shadow-sm'
                      : 'bg-[#251a11] border-[#8b6914]/35 hover:border-[#d4a84b]/70 hover:bg-[#312216]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <i
                      className={`ph-bold ${mood.icon} text-xs flex-shrink-0`}
                      style={{ color: isActive ? '#86efac' : mood.color }}
                    ></i>
                    <span className="font-bold text-[10.5px] text-[#f2e0b6] truncate">{mood.label}</span>
                    {hasPlaylist && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#1db954] flex-shrink-0"
                        title={mood.playlistName || 'Playlist lista'}
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 flex-shrink-0 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        if (editingMoodId === mood.id) {
                          setEditingMoodId(null);
                        } else {
                          setEditingMoodId(mood.id);
                          setEditMoodLabelDraft(mood.label);
                          setEditMoodTriggerDraft(mood.autoTrigger || '');
                          setUrlDraft(mood.spotifyUrl || '');
                          setBrowserTab(null);
                        }
                      }}
                      title="Editar nombre o playlist"
                      className="p-0.5 text-[#a08060] hover:text-[#f2d08b] rounded"
                    >
                      <i className="ph-bold ph-gear text-[10px]"></i>
                    </button>
                    <button
                      type="button"
                      onClick={e => handleDeleteMood(mood.id, e)}
                      title="Eliminar mood"
                      className="p-0.5 text-[#a08060] hover:text-[#fca5a5] rounded"
                    >
                      <i className="ph-bold ph-trash text-[10px]"></i>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {moods.length === 0 && (
            <button
              type="button"
              onClick={() => persistMoods(DEFAULT_MUSIC_MOODS)}
              className="w-full mt-1 py-2 rounded-lg border border-dashed border-[#8b6914]/45 text-[11px] font-bold text-[#d4a84b] hover:bg-[#251a11]"
            >
              Restaurar moods de ejemplo
            </button>
          )}
        </div>
        )}

        {/* ── Edit / Assign Playlist Drawer for selected mood ── */}
        {editingMood && (
          <div className="rounded-xl bg-[#241910] border border-[#d4a84b]/50 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={editMoodLabelDraft}
                onChange={e => setEditMoodLabelDraft(e.target.value)}
                placeholder="Nombre del mood..."
                className="flex-1 bg-transparent border-b border-[#8b6914]/40 focus:border-[#d4a84b] focus:outline-none text-[11px] font-bold text-[#f2d08b]"
              />
              <button
                type="button"
                onClick={() => { setEditingMoodId(null); setBrowserTab(null); }}
                className="text-[#a08060] hover:text-white text-xs"
              >
                ×
              </button>
            </div>

            <div className="flex gap-1">
              <input
                type="text"
                value={urlDraft}
                onChange={e => setUrlDraft(e.target.value)}
                placeholder="Pega URL de playlist Spotify..."
                className="flex-1 px-2 py-1 rounded bg-[#120c07] border border-[#8b6914]/45 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#1db954]"
              />
              <button
                type="button"
                onClick={() => handleSaveMoodUrl(editingMood.id, urlDraft)}
                className="px-2.5 py-1 rounded bg-[#1db954] hover:bg-[#1ed760] text-[#0b1f12] text-[11px] font-black"
              >
                Guardar
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="text-[#cbb187] font-semibold">Auto-combate:</span>
              <select
                value={editMoodTriggerDraft}
                onChange={e => setEditMoodTriggerDraft(e.target.value)}
                className="px-2 py-0.5 rounded bg-[#120c07] border border-[#8b6914]/40 text-[10px] text-[#f2e0b6]"
              >
                <option value="">Manual</option>
                <option value="combat">Al iniciar Combate (Normal)</option>
                <option value="boss">Al iniciar Combate (Jefe)</option>
                <option value="explore">Al salir de Combate</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {isConnected ? (
                <>
                  <button
                    type="button"
                    onClick={handleOpenMyPlaylists}
                    className={`px-2 py-1 rounded text-[10px] font-bold border ${
                      browserTab === 'mine'
                        ? 'bg-[#1db954]/25 border-[#1db954] text-[#86efac]'
                        : 'bg-[#181009] border-[#8b6914]/40 text-[#ead8b8] hover:border-[#d4a84b]'
                    }`}
                  >
                    📂 Mis Playlists
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const q = editingMood.searchQuery || `D&D ${editingMood.label}`;
                      setSearchQuery(q);
                      handleSearchPlaylists(q);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-bold border ${
                      browserTab === 'search'
                        ? 'bg-[#1db954]/25 border-[#1db954] text-[#86efac]'
                        : 'bg-[#181009] border-[#8b6914]/40 text-[#ead8b8] hover:border-[#d4a84b]'
                    }`}
                  >
                    🔍 Sugeridas r/DnD
                  </button>
                </>
              ) : (
                <>
                  <a
                    href={`https://open.spotify.com/search/${encodeURIComponent(editingMood.searchQuery || `D&D ${editingMood.label}`)}/playlists`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-[#181009] border border-[#1db954]/45 text-[#86efac] hover:bg-[#1db954]/15"
                  >
                    <i className="ph-bold ph-magnifying-glass text-[10px]"></i>
                    Buscar «{editingMood.label}» ↗
                  </a>
                  <a
                    href="https://open.spotify.com/user/bezoing"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-[#181009] border border-[#8b6914]/45 text-[#f2d08b] hover:bg-[#312216]"
                  >
                    <i className="ph-bold ph-playlist text-[10px]"></i>
                    Brian Davis (r/DnD) ↗
                  </a>
                </>
              )}
            </div>

            {isConnected && browserTab && (
              <div className="space-y-1.5 pt-1 border-t border-[#8b6914]/25">
                {browserTab === 'search' && (
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleSearchPlaylists(); }}
                      placeholder="Buscar playlist (ej. Brian Davis, Bardify...)"
                      className="flex-1 px-2 py-1 rounded bg-[#120c07] border border-[#8b6914]/40 text-[11px] text-[#f2e0b6]"
                    />
                    <button
                      type="button"
                      onClick={() => handleSearchPlaylists()}
                      className="px-2 py-1 rounded bg-[#3a2a1c] hover:bg-[#4d3826] text-[10px] font-bold"
                    >
                      Buscar
                    </button>
                  </div>
                )}

                {loadingPlaylists ? (
                  <div className="text-[10px] text-[#cbb187] py-2 text-center">Cargando playlists…</div>
                ) : playlistResults.length === 0 ? (
                  <div className="text-[10px] text-[#a08060] py-2 text-center">Sin resultados.</div>
                ) : (
                  <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-1">
                    {playlistResults.map(pl => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => handleSaveMoodUrl(editingMood.id, pl.url, pl.name)}
                        className="w-full flex items-center gap-2 p-1.5 rounded-lg bg-[#181009] hover:bg-[#2c1e13] border border-[#8b6914]/25 text-left transition-colors"
                      >
                        {pl.image ? (
                          <img src={pl.image} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" />
                        ) : (
                          <div className="w-8 h-8 rounded bg-[#2c1e13] flex items-center justify-center flex-shrink-0">
                            <i className="ph-bold ph-playlist text-xs text-[#8b6914]"></i>
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-bold text-[#f2e0b6] truncate">{pl.name}</div>
                          <div className="text-[9.5px] text-[#a08060] truncate">
                            {pl.owner} · {pl.tracks} temas
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Live Spotify Connect Controls (Premium) ── */}
        {isConnected && (
          <div className="rounded-xl bg-[#120c07] border border-[#1db954]/35 p-2.5 space-y-2">
            {playback?.trackName ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  {playback.image && (
                    <img src={playback.image} alt="" className="w-10 h-10 rounded-lg object-cover flex-shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#f2e0b6] truncate">{playback.trackName}</div>
                    <div className="text-[10px] text-[#a08060] truncate">{playback.artistName}</div>
                  </div>
                </div>
                {playback.durationMs > 0 && (
                  <div className="flex items-center gap-1.5 text-[9px] text-[#a08060] font-mono">
                    <span>{formatMs(playback.progressMs)}</span>
                    <div className="flex-1 h-1 rounded-full bg-[#2b1f15] overflow-hidden">
                      <div
                        className="h-full bg-[#1db954] transition-all"
                        style={{ width: `${Math.min(100, (playback.progressMs / playback.durationMs) * 100)}%` }}
                      />
                    </div>
                    <span>{formatMs(playback.durationMs)}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[10.5px] text-[#a08060] text-center py-0.5">
                Elige un Mood arriba para empezar a reproducir en Spotify
              </div>
            )}

            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const next = !shuffleEnabled;
                  setShuffleEnabled(next);
                  setSpotifyShuffle(next, selectedDeviceId).catch(() => {});
                }}
                className={`p-1.5 rounded-full hover:bg-white/10 transition-colors ${shuffleEnabled ? 'text-[#1db954]' : 'text-[#8a6d50]'}`}
                title={shuffleEnabled ? 'Aleatorio activado' : 'Orden secuencial (empieza por la pista 1)'}
              >
                <i className="ph-bold ph-shuffle text-xs"></i>
              </button>
              <button
                type="button"
                onClick={() => skipSpotifyTrack('prev', selectedDeviceId).then(() => setTimeout(refreshPlaybackAndDevices, 500)).catch(e => setErrorMsg(e.message))}
                className="p-1.5 rounded-full hover:bg-white/10 text-[#ead8b8]"
                title="Anterior"
              >
                <i className="ph-bold ph-skip-back text-sm"></i>
              </button>
              <button
                type="button"
                onClick={() => toggleSpotifyPlayPause(Boolean(playback?.isPlaying), selectedDeviceId).then(() => setTimeout(refreshPlaybackAndDevices, 400)).catch(e => setErrorMsg(e.message))}
                className="w-8 h-8 rounded-full bg-[#1db954] hover:bg-[#1ed760] text-[#0b1f12] flex items-center justify-center shadow"
                title={playback?.isPlaying ? 'Pausar' : 'Reproducir'}
              >
                <i className={`ph-bold ${playback?.isPlaying ? 'ph-pause' : 'ph-play'} text-sm`}></i>
              </button>
              <button
                type="button"
                onClick={() => skipSpotifyTrack('next', selectedDeviceId).then(() => setTimeout(refreshPlaybackAndDevices, 500)).catch(e => setErrorMsg(e.message))}
                className="p-1.5 rounded-full hover:bg-white/10 text-[#ead8b8]"
                title="Siguiente"
              >
                <i className="ph-bold ph-skip-forward text-sm"></i>
              </button>
              {activeParsed?.type === 'playlist' && (
                <button
                  type="button"
                  onClick={handleToggleTracksList}
                  className={`p-1.5 rounded-full hover:bg-white/10 transition-colors ${showTracksList ? 'text-[#f2d08b] bg-white/10' : 'text-[#cbb187]'}`}
                  title="Ver y elegir canción de esta playlist"
                >
                  <i className="ph-bold ph-list-bullets text-xs"></i>
                </button>
              )}
            </div>

            {/* Tracklist selector for current mood's playlist */}
            {showTracksList && activeParsed?.type === 'playlist' && (
              <div className="pt-1.5 border-t border-[#8b6914]/25 space-y-1">
                <div className="text-[9.5px] font-bold uppercase text-[#d4a84b] flex items-center justify-between">
                  <span>Canciones de «{activeMood?.label}»</span>
                  <span className="text-[#a08060]">{activeTracks.length}</span>
                </div>
                {loadingTracks ? (
                  <div className="text-[10px] text-[#cbb187] text-center py-2">Cargando canciones…</div>
                ) : activeTracks.length === 0 ? (
                  <div className="text-[10px] text-[#a08060] text-center py-2">Sin canciones disponibles.</div>
                ) : (
                  <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-0.5">
                    {activeTracks.map((tr, ti) => {
                      const isCurrent = playback?.trackUri === tr.uri;
                      return (
                        <button
                          key={`${tr.id}-${ti}`}
                          type="button"
                          onClick={() => handlePlaySpecificTrack(tr.uri)}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-left text-[10.5px] transition-colors ${
                            isCurrent
                              ? 'bg-[#1db954]/20 text-[#86efac] font-bold'
                              : 'hover:bg-[#241910] text-[#ead8b8]'
                          }`}
                        >
                          <div className="min-w-0 flex-1 truncate">
                            <span className="text-[#8a6d50] mr-1.5 font-mono text-[9.5px]">{ti + 1}.</span>
                            <span>{tr.name}</span>
                            {tr.artist && <span className="text-[9.5px] text-[#a08060]"> · {tr.artist}</span>}
                          </div>
                          <span className="text-[9px] font-mono text-[#8a6d50] flex-shrink-0">
                            {formatMs(tr.durationMs)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 text-[10px]">
              <i className="ph-bold ph-speaker-high text-[#1db954]"></i>
              <input
                type="range"
                min={0}
                max={100}
                value={playback?.volume ?? 60}
                onChange={e => {
                  const v = parseInt(e.target.value, 10);
                  setPlayback(p => ({ ...(p || {}), volume: v }));
                }}
                onMouseUp={e => setSpotifyVolume(parseInt(e.target.value, 10), selectedDeviceId).catch(() => {})}
                onTouchEnd={e => setSpotifyVolume(parseInt(e.target.value, 10), selectedDeviceId).catch(() => {})}
                className="flex-1 accent-[#1db954] h-1"
              />
              {devices.length > 0 && (() => {
                const activeDev = devices.find(d => d.id === selectedDeviceId);
                const isWebPlayer = /web player/i.test(activeDev?.name || '');
                return (
                  <select
                    value={selectedDeviceId}
                    onChange={e => setSelectedDeviceId(e.target.value)}
                    className={`max-w-[130px] px-1.5 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                      isWebPlayer
                        ? 'bg-[#0f2e1a] border-[#22c55e]/60 text-[#86efac]'
                        : 'bg-[#2e1f0e] border-[#f59e0b]/60 text-[#fde68a]'
                    }`}
                    title={isWebPlayer
                      ? 'Salida en Web Player (ideal para Kenku FM / Discord)'
                      : 'Salida local (cambia a Web Player para enviar por Kenku FM / Discord)'}
                  >
                    {devices.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                );
              })()}
            </div>
          </div>
        )}

        {/* ── Fallback Spotify Embed Player (works without Premium OAuth) ── */}
        {!isConnected && activeParsed && (
          <div className="rounded-xl overflow-hidden border border-[#8b6914]/40 bg-black">
            <iframe
              key={activeParsed.embedUrl}
              title={`Spotify ${activeMood?.label || ''}`}
              src={activeParsed.embedUrl}
              width="100%"
              height="152"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          </div>
        )}
        </>)}
      </div>
      </div>
    </>
  );
}

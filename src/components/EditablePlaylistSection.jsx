import { useState, useRef, useEffect, useMemo } from 'react';
import {
  DISCORD_CMD_PRESETS,
  loadCustomPlaylists,
  saveCustomPlaylists,
  loadDiscordCmdPrefix,
  saveDiscordCmdPrefix,
  formatDiscordCommand,
  classifyAudioUrl,
  suggestTrackTitle,
} from '../utils/customPlaylists.js';

const KIND_BADGE = {
  youtube: { label: 'YouTube', icon: 'ph-youtube-logo', cls: 'bg-[#7f1d1d]/55 text-[#fecaca] border-[#ef4444]/45' },
  spotify: { label: 'Spotify', icon: 'ph-spotify-logo', cls: 'bg-[#14532d]/55 text-[#bbf7d0] border-[#22c55e]/45' },
  mp3:     { label: 'MP3',     icon: 'ph-file-audio',   cls: 'bg-[#0c4a6e]/55 text-[#bae6fd] border-[#38bdf8]/45' },
  unknown: { label: 'Enlace',  icon: 'ph-link',         cls: 'bg-[#2c1a0e] text-[#c9a96e] border-[#8b6914]/45' },
};

/**
 * Editable multi-source playlists per mood (YouTube / Spotify / MP3)
 * with 1-click Discord `/play` command copy and local preview player.
 */
export default function EditablePlaylistSection({
  moods = [],
  activeMoodId = null,
  onSelectMood = null,
  onAddMoodClick = null,
  onDeleteMood = null,
}) {
  const [playlists, setPlaylists] = useState(() => loadCustomPlaylists());
  const [selectedMoodId, setSelectedMoodId] = useState(() => activeMoodId || moods[0]?.id || null);
  const [discordPrefix, setDiscordPrefix] = useState(() => loadDiscordCmdPrefix());
  const [copiedKey, setCopiedKey] = useState('');

  // Add / edit track state
  const [newUrl, setNewUrl] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [editingTrackId, setEditingTrackId] = useState(null);
  const [editTitleDraft, setEditTitleDraft] = useState('');
  const [editUrlDraft, setEditUrlDraft] = useState('');
  const [dragIdx, setDragIdx] = useState(null);
  const [showKenkuGuide, setShowKenkuGuide] = useState(false);
  const localFileInputRef = useRef(null);
  const localUrlsRef = useRef(new Map()); // trackId -> blob URL (session only)

  // Local preview playback state (MP3 / YouTube / Spotify embed)
  const [playingTrack, setPlayingTrack] = useState(null); // { moodId, track }
  const [mp3Volume, setMp3Volume] = useState(0.65);
  const [loopTrack, setLoopTrack] = useState(true);
  const audioRef = useRef(null);

  // Sync selected mood when external mood changes or moods list changes
  useEffect(() => {
    if (activeMoodId && moods.some(m => m.id === activeMoodId)) {
      setSelectedMoodId(activeMoodId);
    } else if (!selectedMoodId || !moods.some(m => m.id === selectedMoodId)) {
      setSelectedMoodId(moods[0]?.id || null);
    }
  }, [activeMoodId, moods, selectedMoodId]);

  // Apply volume to HTML5 audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = mp3Volume;
    }
  }, [mp3Volume, playingTrack]);

  // Cleanup local blob URLs on unmount
  useEffect(() => {
    const map = localUrlsRef.current;
    return () => {
      map.forEach(url => {
        try { URL.revokeObjectURL(url); } catch { /* ignore */ }
      });
      map.clear();
    };
  }, []);

  const selectedMood = useMemo(
    () => moods.find(m => m.id === selectedMoodId) || null,
    [moods, selectedMoodId]
  );

  const tracks = useMemo(
    () => (selectedMoodId && Array.isArray(playlists[selectedMoodId]) ? playlists[selectedMoodId] : []),
    [playlists, selectedMoodId]
  );

  const persist = (nextMap) => {
    setPlaylists(nextMap);
    saveCustomPlaylists(nextMap);
  };

  const updateMoodTracks = (moodId, nextTracks) => {
    persist({ ...playlists, [moodId]: nextTracks });
  };

  const flashCopied = (key) => {
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? '' : prev)), 1800);
  };

  const handleCopyDiscord = async (url, key) => {
    const cmd = formatDiscordCommand(discordPrefix, url);
    if (!cmd) return;
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = cmd;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    flashCopied(key);
  };

  const handleChangePrefix = (next) => {
    setDiscordPrefix(next);
    saveDiscordCmdPrefix(next);
  };

  const handleAddTrack = (e) => {
    e?.preventDefault();
    if (!selectedMoodId) return;
    const url = newUrl.trim();
    if (!url) return;
    const info = classifyAudioUrl(url);
    const title = newTitle.trim() || suggestTrackTitle(url, `${selectedMood?.label || 'Escena'} · Pista ${tracks.length + 1}`);
    const entry = {
      id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      url: info.normalizedUrl || url,
      kind: info.kind,
    };
    updateMoodTracks(selectedMoodId, [...tracks, entry]);
    setNewUrl('');
    setNewTitle('');
  };

  const handleImportLegacySpotify = () => {
    if (!selectedMood?.spotifyUrl || !selectedMoodId) return;
    const already = tracks.some(t => t.url === selectedMood.spotifyUrl);
    if (already) return;
    const entry = {
      id: `trk_${Date.now()}_sp`,
      title: selectedMood.playlistName || `${selectedMood.label} (Spotify)`,
      url: selectedMood.spotifyUrl,
      kind: 'spotify',
    };
    updateMoodTracks(selectedMoodId, [...tracks, entry]);
  };

  const handleAddLocalMp3Files = (e) => {
    if (!selectedMoodId) return;
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const added = files.map(file => {
      const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const blobUrl = URL.createObjectURL(file);
      localUrlsRef.current.set(id, blobUrl);
      const cleanName = file.name.replace(/\.(mp3|ogg|wav|m4a|flac|aac|webm)$/i, '').replace(/[-_]+/g, ' ').trim();
      return {
        id,
        title: cleanName || file.name,
        url: blobUrl,
        kind: 'mp3',
        isLocalFile: true,
      };
    });
    updateMoodTracks(selectedMoodId, [...tracks, ...added]);
    if (!playingTrack && added[0]) {
      setPlayingTrack({ moodId: selectedMoodId, track: added[0] });
    }
    e.target.value = '';
  };

  const handleDeleteTrack = (trackId) => {
    if (!selectedMoodId) return;
    const blob = localUrlsRef.current.get(trackId);
    if (blob) {
      try { URL.revokeObjectURL(blob); } catch { /* ignore */ }
      localUrlsRef.current.delete(trackId);
    }
    updateMoodTracks(selectedMoodId, tracks.filter(t => t.id !== trackId));
    if (playingTrack?.track?.id === trackId) setPlayingTrack(null);
  };

  const handleSaveEditTrack = (trackId) => {
    if (!selectedMoodId) return;
    const url = editUrlDraft.trim();
    if (!url) return;
    const info = classifyAudioUrl(url);
    updateMoodTracks(
      selectedMoodId,
      tracks.map(t => (t.id === trackId
        ? { ...t, title: editTitleDraft.trim() || t.title, url: info.normalizedUrl || url, kind: info.kind }
        : t))
    );
    setEditingTrackId(null);
  };

  const handleMoveTrack = (fromIdx, toIdx) => {
    if (!selectedMoodId || fromIdx === toIdx || toIdx < 0 || toIdx >= tracks.length) return;
    const next = [...tracks];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateMoodTracks(selectedMoodId, next);
  };

  const handlePlayNext = () => {
    if (!playingTrack) return;
    const list = playlists[playingTrack.moodId] || [];
    if (list.length === 0) return;
    const idx = list.findIndex(t => t.id === playingTrack.track.id);
    const nextTrack = list[(idx + 1) % list.length];
    if (nextTrack) setPlayingTrack({ moodId: playingTrack.moodId, track: nextTrack });
  };

  const resolveTrackPlaybackUrl = (trk) => {
    if (!trk) return '';
    if (trk.isLocalFile) return localUrlsRef.current.get(trk.id) || '';
    return trk.url || '';
  };

  const resolvedPlayingUrl = playingTrack ? resolveTrackPlaybackUrl(playingTrack.track) : '';
  const playingInfo = playingTrack
    ? (playingTrack.track.isLocalFile
        ? { kind: 'mp3', label: 'MP3 local', embedUrl: resolvedPlayingUrl }
        : classifyAudioUrl(playingTrack.track.url))
    : null;
  const detectedNewKind = newUrl.trim() ? classifyAudioUrl(newUrl.trim()).kind : null;

  return (
    <div className="space-y-2.5">
      {/* Hidden multi-file picker for local MP3/audio tracks */}
      <input
        ref={localFileInputRef}
        type="file"
        accept="audio/*,.mp3,.ogg,.wav,.m4a,.flac,.aac,.webm"
        multiple
        onChange={handleAddLocalMp3Files}
        className="hidden"
      />

      {/* Kenku FM quick guide bar (replaces Discord-only focus) */}
      <div className="rounded-lg bg-[#140d07] border border-[#5865f2]/45 overflow-hidden text-[10px]">
        <button
          type="button"
          onClick={() => setShowKenkuGuide(v => !v)}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
        >
          <span className="inline-flex items-center gap-1.5 font-bold text-[#c7d2fe]">
            <i className="ph-bold ph-broadcast text-xs text-[#818cf8]"></i>
            <span>Emitir a Discord con Kenku FM</span>
          </span>
          <i className={`ph-bold ${showKenkuGuide ? 'ph-caret-up' : 'ph-caret-down'} text-[10px] text-[#cbb187]`}></i>
        </button>
        {showKenkuGuide && (
          <div className="px-2.5 pb-2 pt-0.5 space-y-1.5 text-[#cbb187] leading-snug border-t border-[#5865f2]/25">
            <ol className="list-decimal list-inside space-y-1 text-[9.5px]">
              <li>Instala <a href="https://www.kenku.fm/" target="_blank" rel="noopener noreferrer" className="text-[#93c5fd] font-bold underline">Kenku FM</a> en tu PC (gratis; tus PJs no instalan nada).</li>
              <li>Conecta tu bot propio dentro de Kenku FM y entra al canal de voz.</li>
              <li>Abre este VTT dentro de Kenku FM (o usa sus playlists) y todo lo que pulses <strong className="text-[#fde68a]">Play</strong> aquí sonará en Discord.</li>
            </ol>
            <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#8b6914]/25 flex-wrap">
              <span className="text-[9px] text-[#a08060]">¿Prefieres bot de comandos?</span>
              <div className="inline-flex items-center gap-1">
                {DISCORD_CMD_PRESETS.map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handleChangePrefix(p.value)}
                    className={`px-1.5 py-0.5 rounded font-mono font-bold border transition-colors text-[9px] ${
                      discordPrefix === p.value
                        ? 'bg-[#5865f2] border-[#818cf8] text-white'
                        : 'bg-[#1c130b] border-[#8b6914]/35 text-[#cbb187] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mood pills */}
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] uppercase tracking-wider font-bold text-[#cbb187]">
          Escenas / Moods ({moods.length})
        </span>
        {onAddMoodClick && (
          <button
            type="button"
            onClick={onAddMoodClick}
            className="text-[10px] font-bold text-[#f2d08b] hover:underline inline-flex items-center gap-0.5"
          >
            <i className="ph-bold ph-plus text-[10px]"></i>
            Nuevo mood
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {moods.map(mood => {
          const isSel = mood.id === selectedMoodId;
          const count = (playlists[mood.id] || []).length;
          return (
            <button
              key={mood.id}
              type="button"
              onClick={() => {
                setSelectedMoodId(mood.id);
                onSelectMood?.(mood.id);
              }}
              className={`group relative inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-bold transition-all ${
                isSel
                  ? 'bg-[#2c1a0e] border-[#d4a84b] text-[#fde68a] shadow'
                  : 'bg-[#140d07] border-[#8b6914]/30 text-[#cbb187] hover:border-[#d4a84b]/60 hover:text-[#f2e0b6]'
              }`}
            >
              <i className={`ph-bold ${mood.icon || 'ph-music-notes'} text-xs`} style={{ color: mood.color || '#d4a84b' }}></i>
              <span className="truncate max-w-[92px]">{mood.label}</span>
              {count > 0 && (
                <span className="px-1 rounded-full bg-black/40 font-mono text-[8.5px] text-[#f2d08b]">
                  {count}
                </span>
              )}
              {mood.isCustom && onDeleteMood && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={e => onDeleteMood(mood.id, e)}
                  title="Eliminar mood"
                  className="ml-0.5 text-[#f87171] hover:text-white opacity-60 hover:opacity-100"
                >
                  ×
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legacy Spotify quick-import if this mood has an old spotifyUrl */}
      {selectedMood?.spotifyUrl && !tracks.some(t => t.url === selectedMood.spotifyUrl) && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#14532d]/25 border border-[#22c55e]/40 text-[10px]">
          <span className="truncate text-[#bbf7d0] font-semibold">
            <i className="ph-bold ph-spotify-logo mr-1"></i>
            Enlace Spotify previo guardado
          </span>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => handleCopyDiscord(selectedMood.spotifyUrl, `legacy_${selectedMood.id}`)}
              className="px-1.5 py-0.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white font-bold"
              title="Copiar comando para Discord"
            >
              {copiedKey === `legacy_${selectedMood.id}` ? '✓ Copiado' : (discordPrefix || 'URL')}
            </button>
            <button
              type="button"
              onClick={handleImportLegacySpotify}
              className="px-1.5 py-0.5 rounded bg-[#15803d] hover:bg-[#16a34a] text-white font-bold"
            >
              Importar
            </button>
          </div>
        </div>
      )}

      {/* Selected Mood Track List */}
      {selectedMood && (
        <div className="rounded-xl bg-[#120b06] border border-[#8b6914]/40 overflow-hidden">
          <div className="px-2.5 py-1.5 bg-[#1e140c] border-b border-[#8b6914]/30 flex items-center justify-between gap-2">
            <span className="font-cinzel font-bold text-[11px] text-[#f5d07a] truncate">
              {selectedMood.label} · {tracks.length} pista{tracks.length !== 1 ? 's' : ''}
            </span>
            <label className="inline-flex items-center gap-1 text-[9.5px] text-[#cbb187] cursor-pointer">
              <input
                type="checkbox"
                checked={loopTrack}
                onChange={e => setLoopTrack(e.target.checked)}
                className="accent-[#d4a84b]"
              />
              Repetir MP3
            </label>
          </div>

          <div className="p-2 space-y-1.5 max-h-[210px] overflow-y-auto custom-scrollbar">
            {tracks.length === 0 ? (
              <div className="text-center py-3 text-[10.5px] text-[#a08060] italic">
                Sin pistas todavía. Pega un enlace de YouTube, Spotify o MP3 abajo.
              </div>
            ) : (
              tracks.map((trk, idx) => {
                const badge = KIND_BADGE[trk.kind] || KIND_BADGE.unknown;
                const isPlaying = playingTrack?.track?.id === trk.id;
                const isEditing = editingTrackId === trk.id;
                const copyKey = `trk_${trk.id}`;
                const isLocalExpired = Boolean(trk.isLocalFile && !localUrlsRef.current.get(trk.id));

                if (isEditing) {
                  return (
                    <div key={trk.id} className="p-2 rounded-lg bg-[#1d130b] border border-[#d4a84b]/60 space-y-1.5">
                      <input
                        type="text"
                        value={editTitleDraft}
                        onChange={e => setEditTitleDraft(e.target.value)}
                        placeholder="Título de la pista"
                        className="w-full px-2 py-1 rounded bg-[#120b06] border border-[#8b6914]/45 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                      />
                      <input
                        type="text"
                        value={editUrlDraft}
                        onChange={e => setEditUrlDraft(e.target.value)}
                        placeholder="URL (YouTube, Spotify o MP3)"
                        className="w-full px-2 py-1 rounded bg-[#120b06] border border-[#8b6914]/45 text-[10.5px] font-mono text-[#c9a96e] focus:outline-none focus:border-[#d4a84b]"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingTrackId(null)}
                          className="px-2 py-0.5 rounded bg-[#2c1a0e] text-[#cbb187] text-[10px] font-bold"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditTrack(trk.id)}
                          className="px-2 py-0.5 rounded bg-[#d97706] text-white text-[10px] font-bold"
                        >
                          Guardar
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={trk.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={e => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) handleMoveTrack(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    onDragEnd={() => setDragIdx(null)}
                    className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg border transition-all ${
                      isPlaying
                        ? 'bg-[#2c1b0e] border-[#f5d07a] shadow-[0_0_10px_rgba(245,208,122,0.2)]'
                        : 'bg-[#1a1109] border-[#8b6914]/25 hover:border-[#8b6914]/65'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isLocalExpired}
                      onClick={() => setPlayingTrack(isPlaying ? null : { moodId: selectedMoodId, track: trk })}
                      className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${
                        isPlaying
                          ? 'bg-[#d4a84b] text-[#1a0e05]'
                          : 'bg-[#2c1a0e] hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05]'
                      }`}
                      title={isLocalExpired ? 'Vuelve a cargar este MP3 local en esta sesión' : (isPlaying ? 'Detener vista previa' : 'Reproducir aquí')}
                    >
                      <i className={`ph-bold ${isPlaying ? 'ph-stop' : 'ph-play'} text-[10px]`}></i>
                    </button>

                    <div className="min-w-0 flex-1 cursor-grab active:cursor-grabbing" title={trk.isLocalFile ? 'Archivo MP3 local (sesión actual)' : trk.url}>
                      <div className="text-[11px] font-bold text-[#f2e0b6] truncate leading-tight">
                        {trk.title}
                      </div>
                      <span className={`inline-flex items-center gap-0.5 mt-0.5 px-1 py-px rounded border text-[8.5px] font-bold ${badge.cls}`}>
                        <i className={`ph-bold ${badge.icon} text-[8.5px]`}></i>
                        {trk.isLocalFile ? (isLocalExpired ? 'Recargar MP3' : 'MP3 local') : badge.label}
                      </span>
                    </div>

                    {!trk.isLocalFile && (
                      <button
                        type="button"
                        onClick={() => handleCopyDiscord(trk.url, copyKey)}
                        className={`px-1.5 py-1 rounded-md text-[9.5px] font-bold border transition-colors flex-shrink-0 inline-flex items-center gap-1 ${
                          copiedKey === copyKey
                            ? 'bg-[#15803d] border-[#4ade80] text-white'
                            : 'bg-[#5865f2]/85 hover:bg-[#5865f2] border-[#818cf8]/60 text-white'
                        }`}
                        title={`Copiar para Discord: ${formatDiscordCommand(discordPrefix, trk.url)}`}
                      >
                        <i className={`ph-bold ${copiedKey === copyKey ? 'ph-check' : 'ph-discord-logo'} text-[10px]`}></i>
                        <span>{copiedKey === copyKey ? '¡Listo!' : 'Copiar'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingTrackId(trk.id);
                        setEditTitleDraft(trk.title);
                        setEditUrlDraft(trk.url);
                      }}
                      className="p-1 text-[#a08060] hover:text-[#fde68a] opacity-70 hover:opacity-100 flex-shrink-0"
                      title="Editar pista"
                    >
                      <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteTrack(trk.id)}
                      className="p-1 text-[#a08060] hover:text-[#f87171] opacity-70 hover:opacity-100 flex-shrink-0"
                      title="Quitar pista"
                    >
                      <i className="ph-bold ph-trash text-[11px]"></i>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Inline Add Track Form */}
          <form onSubmit={handleAddTrack} className="p-2 bg-[#1a1109] border-t border-[#8b6914]/30 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newUrl}
                onChange={e => setNewUrl(e.target.value)}
                placeholder="Pega URL de YouTube, Spotify o MP3…"
                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#120b06] border border-[#8b6914]/45 text-[10.5px] font-mono text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
              />
              {detectedNewKind && (
                <span className={`px-1.5 py-1 rounded border text-[9px] font-bold flex-shrink-0 ${(KIND_BADGE[detectedNewKind] || KIND_BADGE.unknown).cls}`}>
                  {(KIND_BADGE[detectedNewKind] || KIND_BADGE.unknown).label}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Nombre (opcional)"
                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#120b06] border border-[#8b6914]/35 text-[10.5px] text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
              />
              <button
                type="button"
                onClick={() => localFileInputRef.current?.click()}
                title="Cargar uno o varios archivos MP3/OGG/WAV locales de tu PC (ideales para transmitir con Kenku FM)"
                className="px-2 py-1 rounded-lg bg-[#0c4a6e] hover:bg-[#0284c7] border border-[#38bdf8]/50 text-[#e0f2fe] font-bold text-[10.5px] inline-flex items-center gap-1 flex-shrink-0 transition-colors"
              >
                <i className="ph-bold ph-upload-simple text-xs"></i>
                <span>MP3</span>
              </button>
              <button
                type="submit"
                disabled={!newUrl.trim()}
                className="px-2.5 py-1 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] font-bold text-[10.5px] inline-flex items-center gap-1 flex-shrink-0 transition-colors"
              >
                <i className="ph-bold ph-plus text-xs"></i>
                <span>Añadir</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Active local preview player (MP3 / YouTube / Spotify embed) */}
      {playingTrack && playingInfo && (
        <div className="rounded-xl bg-[#120b06] border border-[#d4a84b]/60 overflow-hidden">
          <div className="px-2.5 py-1.5 bg-[#1e140c] flex items-center justify-between gap-2 text-[10.5px]">
            <span className="font-bold text-[#fde68a] truncate">
              ♫ {playingTrack.track.title}
            </span>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={handlePlayNext}
                className="p-1 text-[#cbb187] hover:text-white"
                title="Siguiente pista"
              >
                <i className="ph-bold ph-skip-forward text-xs"></i>
              </button>
              <button
                type="button"
                onClick={() => setPlayingTrack(null)}
                className="p-1 text-[#cbb187] hover:text-[#fca5a5]"
                title="Cerrar reproductor"
              >
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>
          </div>

          {playingInfo.kind === 'mp3' ? (
            <div className="p-2 space-y-1.5">
              <audio
                ref={audioRef}
                key={playingInfo.embedUrl}
                src={playingInfo.embedUrl}
                controls
                autoPlay
                loop={loopTrack}
                onEnded={() => { if (!loopTrack) handlePlayNext(); }}
                className="w-full h-8"
              />
              <div className="flex items-center gap-2 text-[9.5px] text-[#cbb187]">
                <i className="ph-bold ph-speaker-high text-[#d4a84b]"></i>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mp3Volume}
                  onChange={e => setMp3Volume(parseFloat(e.target.value))}
                  className="flex-1 accent-[#d4a84b] h-1"
                />
              </div>
            </div>
          ) : playingInfo.embedUrl ? (
            <iframe
              key={playingInfo.embedUrl}
              title={playingTrack.track.title}
              src={playingInfo.embedUrl}
              width="100%"
              height={playingInfo.kind === 'spotify' ? '152' : '168'}
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          ) : (
            <div className="p-2.5 text-[10.5px] text-[#cbb187] flex items-center justify-between gap-2">
              <span>Enlace listo para Discord</span>
              <a
                href={playingTrack.track.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#fde68a] font-bold hover:underline"
              >
                Abrir ↗
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

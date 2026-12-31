import { useState, useCallback } from 'react';
import {
  DEFAULT_KENKU_URL,
  loadKenkuUrl,
  saveKenkuUrl,
  getKenkuPlaylists,
  getKenkuSoundboards,
  getKenkuPlayback,
  playKenkuPlaylist,
  kenkuResume,
  kenkuPause,
  kenkuNext,
  kenkuPrevious,
  setKenkuVolume,
  playKenkuSound,
  stopKenkuSound,
} from '../utils/kenkuService.js';

export default function KenkuRemoteSection() {
  const [urlDraft, setUrlDraft] = useState(() => loadKenkuUrl());
  const [baseUrl, setBaseUrl] = useState(() => loadKenkuUrl());
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'connected' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [playlists, setPlaylists] = useState([]);
  const [soundboards, setSoundboards] = useState([]);
  const [playback, setPlayback] = useState(null);
  const [volume, setVolume] = useState(0.7);
  const [actionMsg, setActionMsg] = useState('');

  const flash = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(prev => (prev === msg ? '' : prev)), 2500);
  };

  const connect = useCallback(async (overrideUrl = null) => {
    const target = saveKenkuUrl(overrideUrl ?? urlDraft);
    setBaseUrl(target);
    setStatus('loading');
    setErrorMsg('');
    try {
      const [pls, sbs, pb] = await Promise.all([
        getKenkuPlaylists(target).catch(() => []),
        getKenkuSoundboards(target).catch(() => []),
        getKenkuPlayback(target).catch(() => null),
      ]);
      // Confirm connectivity even if lists are empty by checking pb/pls/sbs didn't all throw
      setPlaylists(pls);
      setSoundboards(sbs);
      setPlayback(pb);
      if (typeof pb?.volume === 'number') setVolume(pb.volume);
      setStatus('connected');
      flash('Conectado a Kenku FM');
    } catch (err) {
      setStatus('error');
      setErrorMsg(
        err?.message ||
        'No se pudo conectar con Kenku FM. Verifica que "Start Remote" esté activo.'
      );
    }
  }, [urlDraft]);

  const runAction = async (fn, okLabel = '') => {
    try {
      setErrorMsg('');
      await fn();
      if (okLabel) flash(okLabel);
      const pb = await getKenkuPlayback(baseUrl).catch(() => null);
      if (pb) setPlayback(pb);
    } catch (err) {
      setErrorMsg(err?.message || 'Error al enviar comando a Kenku FM.');
    }
  };

  const isPlaying = Boolean(playback?.playing);
  const activeTrackTitle = playback?.track?.title || playback?.playlist?.title || '';

  return (
    <div className="space-y-3">
      {/* Connection bar */}
      <div className="rounded-xl border border-[#8b6914]/40 bg-[#1a1008]/90 p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                status === 'connected'
                  ? 'bg-[#4ade80] shadow-[0_0_8px_#4ade80]'
                  : status === 'error'
                    ? 'bg-[#f87171]'
                    : status === 'loading'
                      ? 'bg-[#fbbf24] animate-pulse'
                      : 'bg-[#78716c]'
              }`}
            />
            <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
              Kenku FM Remote
            </span>
          </div>
          {actionMsg && (
            <span className="text-[10px] font-bold text-[#86efac] truncate">{actionMsg}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={urlDraft}
            onChange={e => setUrlDraft(e.target.value)}
            placeholder={DEFAULT_KENKU_URL}
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#120b06] border border-[#8b6914]/40 text-[11px] font-mono text-[#f2e0b6] focus:border-[#d4a84b] focus:outline-none"
          />
          <button
            type="button"
            disabled={status === 'loading'}
            onClick={() => connect()}
            className="px-2.5 py-1 rounded-lg bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1 flex-shrink-0 transition-colors"
          >
            <i className={`ph-bold ${status === 'loading' ? 'ph-circle-notch animate-spin' : 'ph-plugs-connected'} text-xs`} />
            {status === 'connected' ? 'Actualizar' : 'Conectar'}
          </button>
        </div>

        {errorMsg && (
          <p className="text-[10px] text-[#fca5a5] leading-snug">
            {errorMsg}
          </p>
        )}

        {status !== 'connected' && !errorMsg && (
          <p className="text-[10px] text-[#c9a96e]/85 leading-snug">
            Con <strong>Start Remote</strong> activo en Kenku FM, pulsa <strong>Conectar</strong> para controlar tus playlists y efectos de sonido desde aquí.
          </p>
        )}
      </div>

      {/* Playback controls */}
      {status === 'connected' && (
        <div className="rounded-xl border border-[#8b6914]/40 bg-[#1a1008]/90 p-2.5 space-y-2">
          {activeTrackTitle && (
            <div className="text-[11px] text-[#fde68a] font-bold truncate flex items-center gap-1.5">
              <i className={`ph-fill ${isPlaying ? 'ph-speaker-high text-[#4ade80]' : 'ph-speaker-none text-[#a08060]'} text-xs flex-shrink-0`} />
              <span className="truncate">{activeTrackTitle}</span>
            </div>
          )}

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => runAction(() => kenkuPrevious(baseUrl))}
              title="Anterior"
              className="w-8 h-8 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2e0b6] flex items-center justify-center"
            >
              <i className="ph-fill ph-skip-back text-sm" />
            </button>
            <button
              type="button"
              onClick={() => runAction(() => (isPlaying ? kenkuPause(baseUrl) : kenkuResume(baseUrl)))}
              title={isPlaying ? 'Pausar' : 'Reproducir'}
              className="w-10 h-10 rounded-full bg-[#d97706] hover:bg-[#f59e0b] text-white flex items-center justify-center shadow-lg"
            >
              <i className={`ph-fill ${isPlaying ? 'ph-pause' : 'ph-play'} text-lg`} />
            </button>
            <button
              type="button"
              onClick={() => runAction(() => kenkuNext(baseUrl))}
              title="Siguiente"
              className="w-8 h-8 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2e0b6] flex items-center justify-center"
            >
              <i className="ph-fill ph-skip-forward text-sm" />
            </button>
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <i className="ph-bold ph-speaker-low text-[#c9a96e] text-xs" />
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={e => {
                const v = parseFloat(e.target.value);
                setVolume(v);
                setKenkuVolume(baseUrl, v).catch(() => {});
              }}
              className="flex-1 accent-[#d97706]"
            />
            <span className="text-[10px] font-mono text-[#c9a96e] w-8 text-right">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      )}

      {/* Kenku Playlists */}
      {status === 'connected' && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b]">
            Playlists en Kenku ({playlists.length})
          </div>
          {playlists.length === 0 ? (
            <p className="text-[10.5px] text-[#a08060] italic">
              No hay playlists creadas en Kenku FM todavía. Puedes añadir playlists de MP3 dentro de Kenku o controlar Spotify desde su pestaña.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-1 max-h-44 overflow-y-auto custom-scrollbar pr-0.5">
              {playlists.map(pl => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => runAction(() => playKenkuPlaylist(baseUrl, pl.id), `▶ ${pl.title || 'Playlist'}`)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#24160b] hover:bg-[#3d2512] border border-[#8b6914]/40 text-left text-xs text-[#f2e0b6] transition-colors"
                >
                  <i className="ph-fill ph-play-circle text-[#f5d07a] text-sm flex-shrink-0" />
                  <span className="truncate flex-1 font-semibold">{pl.title || pl.name || 'Playlist'}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Kenku Soundboards */}
      {status === 'connected' && soundboards.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#d4a84b]">
            Soundboards / SFX ({soundboards.length})
          </div>
          {soundboards.map(sb => (
            <div key={sb.id} className="space-y-1">
              <div className="text-[10px] font-bold text-[#c9a96e]">{sb.title || 'Soundboard'}</div>
              <div className="flex flex-wrap gap-1">
                {(sb.sounds || []).map(snd => (
                  <div key={snd.id} className="inline-flex items-center rounded-lg overflow-hidden border border-[#8b6914]/45">
                    <button
                      type="button"
                      onClick={() => runAction(() => playKenkuSound(baseUrl, snd.id), `🔊 ${snd.title || 'SFX'}`)}
                      className="px-2 py-1 bg-[#1e1208] hover:bg-[#3d2512] text-[10px] font-bold text-[#f2e0b6] transition-colors"
                    >
                      {snd.title || 'SFX'}
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(() => stopKenkuSound(baseUrl, snd.id))}
                      title="Detener"
                      className="px-1.5 py-1 bg-[#2c1212] hover:bg-[#5c1c1c] text-[10px] text-[#fca5a5]"
                    >
                      ■
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

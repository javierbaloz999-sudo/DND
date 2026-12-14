import { useState } from 'react';
import {
  loadSpotifyAuth,
  parseSpotifyInput,
  searchSpotifyTracks,
} from '../utils/spotifyService.js';

export default function CreatureThemeSongEditor({ creature, onSave }) {
  const theme = creature?.themeSong || null;
  const isBoss = creature?.type === 'boss';

  const [open, setOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(theme?.url || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const isConnected = Boolean(loadSpotifyAuth()?.accessToken);

  const handlePlayNow = (e) => {
    e?.stopPropagation?.();
    if (!theme?.url) return;
    window.dispatchEvent(new CustomEvent('dnd-play-spotify-theme', {
      detail: {
        themeSong: theme,
        creatureName: creature?.name || 'Enemigo',
        isBoss,
      },
    }));
  };

  const handleSaveUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onSave(null);
      setOpen(false);
      setErrMsg('');
      return;
    }
    const parsed = parseSpotifyInput(trimmed);
    if (!parsed) {
      setErrMsg('Pega una URL válida de Spotify (canción o playlist).');
      return;
    }
    setErrMsg('');
    onSave({
      url: parsed.url,
      uri: parsed.uri,
      name: theme?.url === parsed.url ? theme.name : (parsed.type === 'track' ? 'Canción de Spotify' : 'Playlist de Spotify'),
      artist: theme?.url === parsed.url ? (theme.artist || '') : '',
    });
    setOpen(false);
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setErrMsg('');
    try {
      const items = await searchSpotifyTracks(q);
      setResults(items);
      if (!items.length) setErrMsg('No se encontraron canciones para esa búsqueda.');
    } catch (err) {
      setErrMsg(err?.message || 'Error buscando canciones en Spotify.');
    } finally {
      setSearching(false);
    }
  };

  const handlePickTrack = (track) => {
    onSave({
      url: track.url,
      uri: track.uri,
      name: track.name,
      artist: track.artist || '',
    });
    setUrlDraft(track.url);
    setResults([]);
    setOpen(false);
    setErrMsg('');
  };

  return (
    <div
      className={`rounded-lg border p-2.5 ${
        isBoss
          ? 'bg-[#4a1c6b]/8 border-[#4a1c6b]/35'
          : 'bg-[#e8d4a8]/35 border-[#8b6914]/30'
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className={`ph-bold ph-music-notes text-sm flex-shrink-0 ${isBoss ? 'text-[#6d28d9]' : 'text-[#15803d]'}`}></i>
          <span className={`font-cinzel font-bold text-[10px] uppercase tracking-wider ${isBoss ? 'text-[#4a1c6b]' : 'text-[#5c3317]'}`}>
            {isBoss ? 'Tema Musical de Boss (Spotify)' : 'Tema Musical (Spotify)'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {theme?.url && (
            <button
              type="button"
              onClick={handlePlayNow}
              title={`Reproducir tema de ${creature.name}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1db954] hover:bg-[#1aa34a] text-[#0b1f12] text-[10.5px] font-bold transition-colors"
            >
              <i className="ph-bold ph-play text-[10px]"></i>
              Sonar
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setOpen(v => !v);
              setUrlDraft(theme?.url || '');
              setErrMsg('');
              if (!searchQuery && creature?.name) {
                setSearchQuery(`${creature.name} boss theme`);
              }
            }}
            className="text-[10.5px] font-bold px-2 py-0.5 rounded-md border border-[#8b6914]/40 bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] transition-colors"
          >
            {open ? 'Cerrar' : (theme?.url ? 'Cambiar' : '+ Asignar canción')}
          </button>
          {theme?.url && (
            <button
              type="button"
              onClick={() => onSave(null)}
              title="Quitar tema musical"
              className="px-1.5 py-0.5 rounded text-[11px] font-bold text-[#7a1c1c] hover:bg-[#7a1c1c]/10"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {theme?.url && !open && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#2c1a0e] truncate">
          <span className="font-bold truncate">{theme.name || 'Tema asignado'}</span>
          {theme.artist && <span className="text-[#6b4c2a] truncate">— {theme.artist}</span>}
          <span className="ml-auto text-[9.5px] text-[#6b4c2a] flex-shrink-0">
            (suena al iniciar combate)
          </span>
        </div>
      )}

      {open && (
        <div className="mt-2 pt-2 border-t border-[#8b6914]/25 space-y-2">
          {isConnected ? (
            <div className="space-y-1.5">
              <div className="flex gap-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSearch(); } }}
                  placeholder="Buscar canción en Spotify (ej. Dark Souls Boss, Strahd)..."
                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#faf4e8] border border-[#8b6914]/40 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1db954]"
                />
                <button
                  type="button"
                  disabled={searching}
                  onClick={handleSearch}
                  className="px-2.5 py-1 rounded bg-[#1db954] hover:bg-[#1aa34a] text-[#0b1f12] text-[11px] font-bold disabled:opacity-50"
                >
                  {searching ? '…' : 'Buscar'}
                </button>
              </div>

              {results.length > 0 && (
                <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                  {results.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handlePickTrack(t)}
                      className="w-full flex items-center gap-2 p-1.5 rounded bg-[#faf4e8]/90 hover:bg-[#e8d4a8] border border-[#8b6914]/25 text-left transition-colors"
                    >
                      {t.image ? (
                        <img src={t.image} alt="" className="w-7 h-7 rounded object-cover flex-shrink-0" />
                      ) : (
                        <div className="w-7 h-7 rounded bg-[#2c1a0e]/15 flex items-center justify-center flex-shrink-0">
                          <i className="ph-bold ph-music-note text-xs text-[#5c3317]"></i>
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-[#2c1a0e] truncate">{t.name}</div>
                        <div className="text-[10px] text-[#6b4c2a] truncate">{t.artist}</div>
                      </div>
                      <span className="text-[10px] font-bold text-[#15803d] flex-shrink-0">Elegir</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[10.5px] text-[#6b4c2a]">
              Conecta Spotify en el panel <strong>🎵 Música</strong> para buscar canciones directo aquí, o pega abajo cualquier enlace de Spotify:
            </p>
          )}

          <div className="flex gap-1">
            <input
              type="text"
              value={urlDraft}
              onChange={e => setUrlDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSaveUrl(); } }}
              placeholder="O pega URL de canción / playlist de Spotify..."
              className="flex-1 min-w-0 px-2 py-1 rounded bg-[#faf4e8] border border-[#8b6914]/40 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
            />
            <button
              type="button"
              onClick={handleSaveUrl}
              className="px-2.5 py-1 rounded bg-[#5c3317] hover:bg-[#3e210e] text-[#faf4e8] text-[11px] font-bold"
            >
              Guardar
            </button>
          </div>

          {errMsg && <div className="text-[10.5px] font-bold text-[#7a1c1c]">{errMsg}</div>}

          <p className="text-[10px] text-[#6b4c2a] leading-snug">
            Con <strong>Auto-cambiar en Combate</strong> activado, esta canción tiene prioridad sobre el mood general cuando inicia el combate (y las canciones individuales se repiten en bucle).
          </p>
        </div>
      )}
    </div>
  );
}

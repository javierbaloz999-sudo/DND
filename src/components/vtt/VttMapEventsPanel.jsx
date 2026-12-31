import { useRef, useState } from 'react';
import {
  compressImageFile,
  saveLocalImage,
  deleteLocalImage,
} from '../../utils/moduleImageStore.js';
import { createMapEvent, getStateBImageKey } from '../../utils/vttMapStates.js';

/**
 * Floating panel for managing Map State B ("Before / After") & toggleable tile Events.
 */
export default function VttMapEventsPanel({
  mapId,
  mapState,
  stateBDataUrl,
  isDesignMode,
  paintingEventId,
  onSetPaintingEventId,
  onChangeMapState,
  onStateBLoaded,
  onClose,
}) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const events = mapState?.events || [];

  const handleUploadB = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !mapId) return;
    setBusy(true);
    try {
      const payload = await compressImageFile(file, { maxDimension: 2200, quality: 0.85 });
      const key = getStateBImageKey(mapId);
      await saveLocalImage(key, payload);
      onStateBLoaded?.(payload.dataUrl);
      onChangeMapState({ ...mapState, stateBImageId: key });
    } catch {
      // ignore invalid file
    } finally {
      setBusy(false);
    }
  };

  const handleClearB = async () => {
    if (!mapId || !mapState?.stateBImageId) return;
    try { await deleteLocalImage(mapState.stateBImageId); } catch { /* ignore */ }
    onStateBLoaded?.('');
    onChangeMapState({ ...mapState, stateBImageId: '' });
  };

  const handleAddEvent = () => {
    const nextEvt = createMapEvent(events.length);
    onChangeMapState({ ...mapState, events: [...events, nextEvt] });
    if (isDesignMode) onSetPaintingEventId(nextEvt.id);
  };

  const handleToggleEvent = (id) => {
    onChangeMapState({
      ...mapState,
      events: events.map(ev => (ev.id === id ? { ...ev, active: !ev.active } : ev)),
    });
  };

  const handleRenameEvent = (id, name) => {
    onChangeMapState({
      ...mapState,
      events: events.map(ev => (ev.id === id ? { ...ev, name } : ev)),
    });
  };

  const handleDeleteEvent = (id) => {
    if (paintingEventId === id) onSetPaintingEventId(null);
    onChangeMapState({
      ...mapState,
      events: events.filter(ev => ev.id !== id),
    });
  };

  const handleSetAll = (active) => {
    onChangeMapState({
      ...mapState,
      events: events.map(ev => ({ ...ev, active })),
    });
  };

  const activeCount = events.filter(e => e.active).length;

  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="vtt-pop-in w-[290px] max-h-[70vh] flex flex-col rounded-xl bg-[#160e07]/95 backdrop-blur-md border border-[#d4a84b]/60 shadow-2xl overflow-hidden text-[#f2e0b6]"
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[#23160c] border-b border-[#8b6914]/40 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className="ph-bold ph-stack text-[#f5d07a] text-sm"></i>
          <span className="font-cinzel font-bold text-xs truncate">Fases / Eventos</span>
          {events.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#d4a84b]/20 text-[#fde68a] text-[9.5px] font-mono font-bold">
              {activeCount}/{events.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded hover:bg-white/10 text-[#c9a96e] hover:text-white"
          title="Cerrar"
        >
          <i className="ph-bold ph-x text-xs"></i>
        </button>
      </div>

      <div className="p-2.5 space-y-2.5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
        {/* State B Image Loader */}
        <div className="rounded-lg bg-black/35 border border-[#8b6914]/35 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e5be66]">
              Imagen Estado B
            </span>
            {stateBDataUrl && (
              <button
                type="button"
                onClick={handleClearB}
                className="text-[9.5px] text-rose-400 hover:text-rose-300 font-bold"
                title="Quitar imagen de Estado B"
              >
                Quitar
              </button>
            )}
          </div>
          {stateBDataUrl ? (
            <div className="flex items-center gap-2">
              <img
                src={stateBDataUrl}
                alt="Estado B"
                className="w-12 h-8 rounded object-cover border border-[#d4a84b]/45 flex-shrink-0"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="flex-1 py-1 rounded bg-[#2c1a0e] hover:bg-[#4a2e16] border border-[#8b6914]/50 text-[10px] font-bold text-[#f5d07a]"
              >
                {busy ? 'Cargando…' : 'Cambiar imagen B'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="w-full py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] border border-dashed border-[#d4a84b]/55 text-[10.5px] font-bold text-[#f5d07a] inline-flex items-center justify-center gap-1.5"
            >
              <i className="ph-bold ph-upload-simple"></i>
              {busy ? 'Cargando…' : 'Subir mapa Estado B'}
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleUploadB}
          />
          {!stateBDataUrl && (
            <p className="text-[9.5px] text-[#a08060] leading-snug">
              Sube la versión destruida/inundada del mismo mapa para transformar solo las celdas que elijas.
            </p>
          )}
        </div>

        {/* Global controls */}
        {events.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleSetAll(true)}
              className="py-1 rounded-lg bg-[#3b2814] hover:bg-[#52381c] border border-[#d4a84b]/50 text-[#fde68a] text-[10px] font-bold"
            >
              Todo B (Activar)
            </button>
            <button
              type="button"
              onClick={() => handleSetAll(false)}
              className="py-1 rounded-lg bg-[#1a1109] hover:bg-[#2c1c0f] border border-[#8b6914]/45 text-[#c9a96e] text-[10px] font-bold"
            >
              Todo A (Restaurar)
            </button>
          </div>
        )}

        {/* Events list */}
        <div className="space-y-1.5">
          {events.map((evt) => {
            const isPainting = paintingEventId === evt.id;
            return (
              <div
                key={evt.id}
                className={`rounded-lg border p-2 space-y-1.5 transition-colors ${
                  isPainting
                    ? 'bg-[#3b2814]/80 border-[#f5d07a]'
                    : evt.active
                      ? 'bg-[#2a1c10] border-[#d4a84b]/70'
                      : 'bg-black/30 border-[#8b6914]/30'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: evt.color || '#f59e0b' }}
                  />
                  {isDesignMode ? (
                    <input
                      type="text"
                      value={evt.name}
                      onChange={e => handleRenameEvent(evt.id, e.target.value)}
                      className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-[#f2e0b6] focus:outline-none border-b border-transparent focus:border-[#d4a84b]/50"
                    />
                  ) : (
                    <span className="flex-1 min-w-0 text-[11px] font-bold truncate">{evt.name}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleToggleEvent(evt.id)}
                    className={`px-2 py-0.5 rounded text-[9.5px] font-black transition-colors flex-shrink-0 ${
                      evt.active
                        ? 'bg-[#d4a84b] text-[#1a0e05] hover:bg-[#e5be66]'
                        : 'bg-[#1f160e] text-[#c9a96e] border border-[#8b6914]/50 hover:bg-[#332215]'
                    }`}
                    title={evt.active ? 'Volver a Estado A' : 'Activar Estado B en estas celdas'}
                  >
                    {evt.active ? 'ON · B' : 'OFF · A'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[9.5px]">
                  <span className="text-[#a08060] font-mono">
                    {evt.cells?.length || 0} celdas
                  </span>
                  {isDesignMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => onSetPaintingEventId(isPainting ? null : evt.id)}
                        className={`ml-auto px-2 py-0.5 rounded font-bold inline-flex items-center gap-1 ${
                          isPainting
                            ? 'bg-[#f5d07a] text-[#1a0e05]'
                            : 'bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#8b6914]/45'
                        }`}
                        title="Haz clic en celdas del mapa para añadir o quitar"
                      >
                        <i className="ph-bold ph-paint-brush"></i>
                        {isPainting ? 'Pintando…' : 'Pintar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(evt.id)}
                        className="p-0.5 rounded text-rose-400 hover:bg-rose-950/60"
                        title="Eliminar evento"
                      >
                        <i className="ph-bold ph-trash"></i>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add event button */}
        <button
          type="button"
          onClick={handleAddEvent}
          className="w-full py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be66] text-[#1a0e05] text-[11px] font-black inline-flex items-center justify-center gap-1"
        >
          <i className="ph-bold ph-plus"></i> Nuevo evento
        </button>
      </div>
    </div>
  );
}

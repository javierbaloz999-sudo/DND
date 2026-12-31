import { useRef, useState } from 'react';
import {
  compressImageFile,
  saveLocalImage,
  deleteLocalImage,
} from '../../utils/moduleImageStore.js';
import {
  createMapEvent,
  createMapLayer,
  getLayerImageKey,
} from '../../utils/vttMapStates.js';

/**
 * Floating panel for managing multi-layer Map States (Capa B, C, D…) & toggleable tile Events.
 * - Play mode: ultra-compact list (Event name + Activar / Restaurar + hover/click cell highlight).
 * - Design mode: full editor to add/remove layers, upload images, preview blend, paint cells, assign layer per event.
 */
export default function VttMapEventsPanel({
  mapId,
  mapState,
  layerDataUrls = {},
  isDesignMode,
  paintingEventId,
  onSetPaintingEventId,
  highlightedEventId = null,
  onSetHighlightedEventId,
  previewLayerId = null,
  previewOpacity = 0,
  onChangePreviewLayer,
  onChangePreviewOpacity,
  onChangeMapState,
  onUpdateLayerDataUrl,
  onClose,
}) {
  const fileRef = useRef(null);
  const uploadTargetLayerRef = useRef(null);
  const [busyLayerId, setBusyLayerId] = useState(null);

  const layers = mapState?.layers || [];
  const events = mapState?.events || [];
  const activeCount = events.filter(e => e.active).length;

  const triggerUploadForLayer = (layerId) => {
    uploadTargetLayerRef.current = layerId;
    fileRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetLayerId = uploadTargetLayerRef.current;
    if (!file || !mapId) return;

    // If uploading before any layer exists, auto-create Capa B
    let nextLayers = layers;
    let layerId = targetLayerId;
    if (!layerId) {
      const created = createMapLayer(layers.length);
      layerId = created.id;
      nextLayers = [...layers, created];
    }

    setBusyLayerId(layerId);
    try {
      const payload = await compressImageFile(file, { maxDimension: 2200, quality: 0.85 });
      const key = getLayerImageKey(mapId, layerId);
      await saveLocalImage(key, payload);
      onUpdateLayerDataUrl?.(layerId, payload.dataUrl);
      const updatedLayers = nextLayers.map(l => (l.id === layerId ? { ...l, imageId: key } : l));
      // Auto-assign any events that had no layerId to this first layer
      const updatedEvents = events.map(ev => (ev.layerId ? ev : { ...ev, layerId }));
      onChangeMapState({ layers: updatedLayers, events: updatedEvents });
    } catch {
      // ignore invalid file
    } finally {
      setBusyLayerId(null);
      uploadTargetLayerRef.current = null;
    }
  };

  const handleAddLayer = () => {
    const nextLayer = createMapLayer(layers.length);
    onChangeMapState({
      layers: [...layers, nextLayer],
      events,
    });
    triggerUploadForLayer(nextLayer.id);
  };

  const handleRenameLayer = (layerId, name) => {
    onChangeMapState({
      layers: layers.map(l => (l.id === layerId ? { ...l, name } : l)),
      events,
    });
  };

  const handleDeleteLayer = async (layer) => {
    if (layer.imageId) {
      try { await deleteLocalImage(layer.imageId); } catch { /* ignore */ }
    }
    onUpdateLayerDataUrl?.(layer.id, '');
    if (previewLayerId === layer.id) {
      onChangePreviewLayer?.(null);
      onChangePreviewOpacity?.(0);
    }
    const nextLayers = layers.filter(l => l.id !== layer.id);
    const fallbackId = nextLayers[0]?.id || '';
    onChangeMapState({
      layers: nextLayers,
      events: events.map(ev => (ev.layerId === layer.id ? { ...ev, layerId: fallbackId } : ev)),
    });
  };

  const handleAddEvent = () => {
    const defaultLayerId = layers[0]?.id || '';
    const nextEvt = createMapEvent(events.length, defaultLayerId);
    onChangeMapState({ layers, events: [...events, nextEvt] });
    if (isDesignMode) onSetPaintingEventId(nextEvt.id);
  };

  const handleToggleEvent = (id) => {
    onChangeMapState({
      layers,
      events: events.map(ev => (ev.id === id ? { ...ev, active: !ev.active } : ev)),
    });
  };

  const handleRenameEvent = (id, name) => {
    onChangeMapState({
      layers,
      events: events.map(ev => (ev.id === id ? { ...ev, name } : ev)),
    });
  };

  const handleChangeEventLayer = (id, layerId) => {
    onChangeMapState({
      layers,
      events: events.map(ev => (ev.id === id ? { ...ev, layerId } : ev)),
    });
  };

  const handleDeleteEvent = (id) => {
    if (paintingEventId === id) onSetPaintingEventId(null);
    onChangeMapState({
      layers,
      events: events.filter(ev => ev.id !== id),
    });
  };

  const handleSetAll = (active) => {
    onChangeMapState({
      layers,
      events: events.map(ev => ({ ...ev, active })),
    });
  };

  // ── Compact Play / Combat Mode ──────────────────────────────────────────────
  if (!isDesignMode) {
    return (
      <div
        data-vtt-no-zoom="true"
        onPointerDown={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
        className="vtt-pop-in w-[228px] max-h-[60vh] flex flex-col rounded-xl bg-[#160e07]/95 backdrop-blur-md border border-[#d4a84b]/60 shadow-2xl overflow-hidden text-[#f2e0b6]"
      >
        <div className="px-2.5 py-1.5 bg-[#23160c] border-b border-[#8b6914]/40 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <i className="ph-bold ph-stack text-[#f5d07a] text-xs"></i>
            <span className="font-cinzel font-bold text-[11px] truncate">Eventos</span>
            {events.length > 0 && (
              <span className="px-1.5 rounded-full bg-[#d4a84b]/20 text-[#fde68a] text-[9px] font-mono font-bold">
                {activeCount}/{events.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-white/10 text-[#c9a96e] hover:text-white"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        <div className="p-1.5 space-y-1 overflow-y-auto custom-scrollbar flex-1 min-h-0">
          {events.length === 0 ? (
            <div className="px-2 py-2.5 text-[10px] text-[#a08060] text-center italic">
              Configura eventos en modo Diseño.
            </div>
          ) : (
            events.map((evt) => {
              const isHighlighted = highlightedEventId === evt.id;
              return (
                <div
                  key={evt.id}
                  onMouseEnter={() => onSetHighlightedEventId?.(evt.id)}
                  onMouseLeave={() => onSetHighlightedEventId?.(prev => (prev === evt.id ? null : prev))}
                  onClick={() => onSetHighlightedEventId?.(prev => (prev === evt.id ? null : evt.id))}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'bg-[#3b2814]/85 border-[#f5d07a]'
                      : evt.active
                        ? 'bg-[#2a1c10] border-[#d4a84b]/65'
                        : 'bg-black/30 border-[#8b6914]/25 hover:border-[#8b6914]/55'
                  }`}
                  title="Clic o pasa el cursor para ver las casillas afectadas"
                >
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: evt.color || '#f59e0b' }}
                  />
                  <span className="flex-1 min-w-0 text-[10.5px] font-bold truncate">
                    {evt.name}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleEvent(evt.id);
                    }}
                    className={`px-2 py-0.5 rounded text-[9.5px] font-black transition-colors flex-shrink-0 ${
                      evt.active
                        ? 'bg-[#d4a84b] text-[#1a0e05] hover:bg-[#e5be66]'
                        : 'bg-[#1f160e] text-[#f5d07a] border border-[#8b6914]/55 hover:bg-[#332215]'
                    }`}
                  >
                    {evt.active ? 'Restaurar' : 'Activar'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {events.length > 1 && (
          <div className="grid grid-cols-2 gap-1 p-1.5 border-t border-[#8b6914]/30 flex-shrink-0">
            <button
              type="button"
              onClick={() => handleSetAll(true)}
              className="py-1 rounded bg-[#3b2814] hover:bg-[#52381c] border border-[#d4a84b]/45 text-[#fde68a] text-[9.5px] font-bold"
            >
              Activar todo
            </button>
            <button
              type="button"
              onClick={() => handleSetAll(false)}
              className="py-1 rounded bg-[#1a1109] hover:bg-[#2c1c0f] border border-[#8b6914]/40 text-[#c9a96e] text-[9.5px] font-bold"
            >
              Restaurar todo
            </button>
          </div>
        )}
      </div>
    );
  }

  // ── Full Design Mode ────────────────────────────────────────────────────────
  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="vtt-pop-in w-[300px] max-h-[74vh] flex flex-col rounded-xl bg-[#160e07]/95 backdrop-blur-md border border-[#d4a84b]/60 shadow-2xl overflow-hidden text-[#f2e0b6]"
    >
      {/* Hidden shared file input */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Header */}
      <div className="px-3 py-2 bg-[#23160c] border-b border-[#8b6914]/40 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className="ph-bold ph-stack text-[#f5d07a] text-sm"></i>
          <span className="font-cinzel font-bold text-xs truncate">Fases / Capas</span>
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
        {/* Layers section (B, C, D...) */}
        <div className="rounded-lg bg-black/35 border border-[#8b6914]/35 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#e5be66]">
              Capas de imagen ({layers.length})
            </span>
            <button
              type="button"
              onClick={handleAddLayer}
              className="px-1.5 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#4a2e16] border border-[#d4a84b]/50 text-[#fde68a] text-[9.5px] font-bold inline-flex items-center gap-1"
              title="Añadir otra capa (C, D, E…)"
            >
              <i className="ph-bold ph-plus"></i> Capa
            </button>
          </div>

          {layers.length === 0 ? (
            <button
              type="button"
              onClick={() => triggerUploadForLayer(null)}
              className="w-full py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#4a2e16] border border-dashed border-[#d4a84b]/55 text-[10.5px] font-bold text-[#f5d07a] inline-flex items-center justify-center gap-1.5"
            >
              <i className="ph-bold ph-upload-simple"></i>
              Subir primera capa (B)
            </button>
          ) : (
            <div className="space-y-1.5">
              {layers.map((layer) => {
                const url = layerDataUrls[layer.id] || '';
                const isPreviewing = previewLayerId === layer.id && previewOpacity > 0;
                const isBusy = busyLayerId === layer.id;
                return (
                  <div
                    key={layer.id}
                    className={`rounded-md border p-1.5 space-y-1 ${
                      isPreviewing ? 'bg-[#3b2814]/60 border-[#f5d07a]/75' : 'bg-[#1a1109]/80 border-[#8b6914]/30'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {url ? (
                        <img
                          src={url}
                          alt={layer.name}
                          className="w-9 h-6 rounded object-cover border border-[#d4a84b]/40 flex-shrink-0 cursor-pointer"
                          onClick={() => triggerUploadForLayer(layer.id)}
                          title="Clic para cambiar imagen"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => triggerUploadForLayer(layer.id)}
                          className="w-9 h-6 rounded border border-dashed border-[#d4a84b]/50 text-[#f5d07a] flex items-center justify-center flex-shrink-0"
                          title="Subir imagen"
                        >
                          <i className="ph-bold ph-upload-simple text-xs"></i>
                        </button>
                      )}
                      <input
                        type="text"
                        value={layer.name}
                        onChange={e => handleRenameLayer(layer.id, e.target.value)}
                        className="flex-1 min-w-0 bg-transparent text-[10.5px] font-bold text-[#f2e0b6] focus:outline-none border-b border-transparent focus:border-[#d4a84b]/50"
                      />
                      {url && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isPreviewing) {
                              onChangePreviewLayer?.(null);
                              onChangePreviewOpacity?.(0);
                            } else {
                              onChangePreviewLayer?.(layer.id);
                              onChangePreviewOpacity?.(0.65);
                            }
                          }}
                          className={`p-1 rounded text-[11px] ${
                            isPreviewing
                              ? 'bg-[#f5d07a] text-[#1a0e05]'
                              : 'text-[#c9a96e] hover:bg-white/10'
                          }`}
                          title={isPreviewing ? 'Ocultar vista previa' : 'Vista previa de esta capa'}
                        >
                          <i className={`ph-bold ${isPreviewing ? 'ph-eye' : 'ph-eye-slash'}`}></i>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteLayer(layer)}
                        className="p-1 rounded text-rose-400 hover:bg-rose-950/60 text-[10px]"
                        title="Eliminar capa"
                      >
                        <i className="ph-bold ph-trash"></i>
                      </button>
                    </div>
                    {isBusy && (
                      <div className="text-[9px] text-[#fde68a]">Cargando imagen…</div>
                    )}
                    {isPreviewing && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={previewOpacity}
                          onChange={e => onChangePreviewOpacity?.(parseFloat(e.target.value))}
                          className="flex-1 accent-[#d4a84b] h-1.5 cursor-pointer"
                        />
                        <span className="text-[9px] font-mono text-[#c9a96e] w-7 text-right">
                          {Math.round(previewOpacity * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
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
              Activar todo
            </button>
            <button
              type="button"
              onClick={() => handleSetAll(false)}
              className="py-1 rounded-lg bg-[#1a1109] hover:bg-[#2c1c0f] border border-[#8b6914]/45 text-[#c9a96e] text-[10px] font-bold"
            >
              Restaurar todo
            </button>
          </div>
        )}

        {/* Events list */}
        <div className="space-y-1.5">
          {events.map((evt) => {
            const isPainting = paintingEventId === evt.id;
            const isHighlighted = highlightedEventId === evt.id;
            return (
              <div
                key={evt.id}
                onClick={() => onSetHighlightedEventId?.(prev => (prev === evt.id ? null : evt.id))}
                className={`rounded-lg border p-2 space-y-1.5 transition-colors cursor-pointer ${
                  isPainting || isHighlighted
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
                  <input
                    type="text"
                    value={evt.name}
                    onClick={e => e.stopPropagation()}
                    onChange={e => handleRenameEvent(evt.id, e.target.value)}
                    className="flex-1 min-w-0 bg-transparent text-[11px] font-bold text-[#f2e0b6] focus:outline-none border-b border-transparent focus:border-[#d4a84b]/50"
                  />
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleToggleEvent(evt.id); }}
                    className={`px-2 py-0.5 rounded text-[9.5px] font-black transition-colors flex-shrink-0 ${
                      evt.active
                        ? 'bg-[#d4a84b] text-[#1a0e05] hover:bg-[#e5be66]'
                        : 'bg-[#1f160e] text-[#c9a96e] border border-[#8b6914]/50 hover:bg-[#332215]'
                    }`}
                  >
                    {evt.active ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[9.5px]">
                  {layers.length > 0 && (
                    <select
                      value={evt.layerId || layers[0]?.id || ''}
                      onClick={e => e.stopPropagation()}
                      onChange={e => handleChangeEventLayer(evt.id, e.target.value)}
                      className="rounded bg-[#120b06] border border-[#8b6914]/45 px-1.5 py-0.5 text-[9.5px] text-[#f5d07a] focus:outline-none max-w-[96px]"
                      title="Capa de imagen que revela este evento"
                    >
                      {layers.map(l => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  )}
                  <span className="text-[#a08060] font-mono">
                    {evt.cells?.length || 0}c
                  </span>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onSetPaintingEventId(isPainting ? null : evt.id); }}
                    className={`ml-auto px-2 py-0.5 rounded font-bold inline-flex items-center gap-1 ${
                      isPainting
                        ? 'bg-[#f5d07a] text-[#1a0e05]'
                        : 'bg-[#2c1a0e] hover:bg-[#4a2e16] text-[#f5d07a] border border-[#8b6914]/45'
                    }`}
                    title="Haz clic en celdas del mapa para añadir o quitar"
                  >
                    <i className="ph-bold ph-paint-brush"></i>
                    {isPainting ? 'Pintando' : 'Pintar'}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleDeleteEvent(evt.id); }}
                    className="p-0.5 rounded text-rose-400 hover:bg-rose-950/60"
                    title="Eliminar evento"
                  >
                    <i className="ph-bold ph-trash"></i>
                  </button>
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

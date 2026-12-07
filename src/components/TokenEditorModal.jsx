import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  TOKEN_FRAMES,
  resolveTokenFrame,
  loadImageFromFile,
  loadImageFromSrc,
  renderTokenCanvas,
  exportTokenDataUrl,
} from '../utils/tokenImage.js';
import TokenAvatar from './TokenAvatar.jsx';

const FRAME_ORDER = [
  'auto', 'gold', 'blue', 'crimson', 'purple', 'emerald', 'silver', 'bronze', 'obsidian', 'none',
];

export default function TokenEditorModal({
  creatureName = '',
  creatureType = 'enemy',
  initialToken = '',
  initialFrame = 'auto',
  initialMode = 'circle',
  onSave,
  onRemove,
  onClose,
}) {
  const [imgEl, setImgEl] = useState(null);
  const [mode, setMode] = useState(initialMode || 'circle'); // 'circle' | 'cutout'
  const [frame, setFrame] = useState(initialFrame || 'auto');
  const [zoom, setZoom] = useState(1.08);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [tolerance, setTolerance] = useState(34);
  const [previewUrl, setPreviewUrl] = useState(initialToken || '');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [panning, setPanning] = useState(false);
  const [imageDirty, setImageDirty] = useState(false);
  const [error, setError] = useState('');

  const fileInputRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const previewBoxRef = useRef(null);
  const panStartRef = useRef(null);

  // Load existing token so user can still change ring color without re-uploading
  useEffect(() => {
    let active = true;
    if (initialToken) {
      loadImageFromSrc(initialToken)
        .then(img => {
          if (active) {
            setImgEl(img);
            setZoom(1);
            setOffsetX(0);
            setOffsetY(0);
          }
        })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [initialToken]);

  // Escape key closes modal
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleImageFile = useCallback(async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Selecciona una imagen válida (PNG, JPG o WebP).');
      return;
    }
    setError('');
    try {
      const { img } = await loadImageFromFile(file);
      setImgEl(img);
      setImageDirty(true);
      // Default zoom slightly >1 in circle mode to crop parchment corners cleanly
      setZoom(mode === 'circle' ? 1.12 : 1.0);
      setOffsetX(0);
      setOffsetY(0);
    } catch (err) {
      setError(err.message || 'No se pudo cargar la imagen.');
    }
  }, [mode]);

  // Support Ctrl+V image paste anywhere while modal is open
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleImageFile]);

  // Re-render canvas preview whenever image or parameters change
  useEffect(() => {
    if (!imgEl || !previewCanvasRef.current) return;
    renderTokenCanvas(previewCanvasRef.current, imgEl, {
      mode,
      zoom,
      offsetX,
      offsetY,
      tolerance,
      size: 224,
    });
    try {
      setPreviewUrl(previewCanvasRef.current.toDataURL('image/png'));
    } catch {
      // ignore tainted canvas (never happens for local FileReader data URLs)
    }
  }, [imgEl, mode, zoom, offsetX, offsetY, tolerance]);

  const handlePointerDown = (e) => {
    if (!imgEl) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setPanning(true);
    panStartRef.current = { x: e.clientX, y: e.clientY, ox: offsetX, oy: offsetY };
  };

  const handlePointerMove = (e) => {
    if (!panning || !panStartRef.current) return;
    const dx = (e.clientX - panStartRef.current.x) / 112;
    const dy = (e.clientY - panStartRef.current.y) / 112;
    setImageDirty(true);
    setOffsetX(Math.max(-1.2, Math.min(1.2, panStartRef.current.ox + dx)));
    setOffsetY(Math.max(-1.2, Math.min(1.2, panStartRef.current.oy + dy)));
  };

  const handlePointerUp = () => {
    setPanning(false);
    panStartRef.current = null;
  };

  useEffect(() => {
    const el = previewBoxRef.current;
    if (!el || !imgEl) return;
    const onWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.06 : -0.06;
      setImageDirty(true);
      setZoom(z => Math.max(0.8, Math.min(2.6, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [imgEl]);

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setImageDirty(true);
    if (nextMode === 'cutout' && zoom > 1.05 && zoom < 1.18) {
      setZoom(1.0);
    } else if (nextMode === 'circle' && zoom === 1.0 && !initialToken) {
      setZoom(1.12);
    }
  };

  const handleSave = () => {
    if (!imgEl) {
      setError('Sube o pega una imagen primero.');
      return;
    }
    const dataUrl = (!imageDirty && initialToken)
      ? initialToken
      : exportTokenDataUrl(imgEl, {
          mode,
          zoom,
          offsetX,
          offsetY,
          tolerance,
          size: 256,
        });
    onSave({ token: dataUrl, tokenFrame: frame, tokenMode: mode });
    onClose();
  };

  const resolvedFrame = resolveTokenFrame(frame, creatureType);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2c1a0e]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Peana de ${creatureName || 'criatura'}`}
      onClick={onClose}
    >
      <div
        className="bg-[#f0e6cc] border border-[#8b6914] rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '92vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/85 border-b border-[#8b6914]/40">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-user-circle text-[#8b6914] text-lg flex-shrink-0"></i>
            <h3 className="font-cinzel text-[#2c1a0e] text-sm font-black tracking-wide truncate">
              Peana / Retrato {creatureName ? `— ${creatureName}` : ''}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto custom-scrollbar grid grid-cols-1 md:grid-cols-[240px_1fr] gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) handleImageFile(f);
              e.target.value = '';
            }}
          />
          {/* Hidden working canvas */}
          <canvas ref={previewCanvasRef} className="hidden" />

          {/* Left column: Interactive Preview */}
          <div className="flex flex-col items-center gap-3">
            <div
              ref={previewBoxRef}
              onDragOver={e => { e.preventDefault(); setIsDraggingFile(true); }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={e => {
                e.preventDefault();
                setIsDraggingFile(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleImageFile(f);
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative w-[224px] h-[224px] rounded-xl border-2 border-dashed flex items-center justify-center select-none overflow-hidden transition-colors ${
                isDraggingFile
                  ? 'border-[#1a5c2a] bg-[#1a5c2a]/10'
                  : 'border-[#8b6914]/45 bg-[#e8d4a8]/65'
              } ${imgEl ? (panning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-pointer'}`}
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 45%, rgba(250,244,232,0.85), rgba(212,190,148,0.6))',
              }}
              onClick={() => { if (!imgEl) fileInputRef.current?.click(); }}
            >
              {imgEl && previewUrl ? (
                <TokenAvatar
                  token={previewUrl}
                  tokenFrame={frame}
                  tokenMode={mode}
                  creatureType={creatureType}
                  name={creatureName}
                  size="xl"
                />
              ) : (
                <div className="text-center px-4">
                  <i className="ph-bold ph-image-square text-3xl text-[#8b6914] mb-1.5 block"></i>
                  <p className="text-xs font-bold text-[#2c1a0e]">Subir o arrastrar imagen</p>
                  <p className="text-[10px] text-[#6b4c2a] mt-0.5">
                    También puedes pegar con <span className="font-mono font-bold">Ctrl+V</span>
                  </p>
                </div>
              )}
            </div>

            {imgEl && (
              <div className="flex items-center justify-between w-full text-[10px] text-[#6b4c2a]">
                <span>Arrastra para encuadrar · Rueda = zoom</span>
                <button
                  type="button"
                  onClick={() => { setOffsetX(0); setOffsetY(0); setZoom(mode === 'circle' ? 1.12 : 1.0); }}
                  className="font-bold text-[#8b6914] hover:text-[#2c1a0e] hover:underline"
                >
                  Centrar
                </button>
              </div>
            )}

            {/* Mini real-size previews (List & Inspector) */}
            {imgEl && previewUrl && (
              <div className="w-full rounded-lg bg-[#faf4e8]/80 border border-[#8b6914]/30 px-3 py-2 flex items-center justify-around gap-2">
                <div className="flex flex-col items-center gap-1">
                  <TokenAvatar
                    token={previewUrl}
                    tokenFrame={frame}
                    tokenMode={mode}
                    creatureType={creatureType}
                    size="sm"
                  />
                  <span className="text-[9px] font-bold text-[#6b4c2a] uppercase">Lista</span>
                </div>
                <div className="h-8 w-px bg-[#8b6914]/25" />
                <div className="flex flex-col items-center gap-1">
                  <TokenAvatar
                    token={previewUrl}
                    tokenFrame={frame}
                    tokenMode={mode}
                    creatureType={creatureType}
                    size="lg"
                  />
                  <span className="text-[9px] font-bold text-[#6b4c2a] uppercase">Detalle</span>
                </div>
              </div>
            )}
          </div>

          {/* Right column: Controls */}
          <div className="flex flex-col gap-3">
            {error && (
              <div className="rounded-lg bg-[#7a1c1c]/12 border border-[#7a1c1c]/40 px-2.5 py-1.5 text-xs text-[#7a1c1c] font-semibold">
                {error}
              </div>
            )}

            {/* Upload / Paste bar */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#3d2512] hover:bg-[#2c1a0e] text-[#f2e0b6] text-xs font-bold transition-colors"
              >
                <i className="ph-bold ph-upload-simple text-sm"></i>
                {imgEl ? 'Cambiar imagen' : 'Elegir imagen (PNG / JPG / WebP)'}
              </button>
            </div>

            {/* Mode selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                Estilo de recorte
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('circle')}
                  className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                    mode === 'circle'
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <i className="ph-bold ph-circle text-sm"></i>
                    Recorte circular
                  </div>
                  <div className={`text-[10px] mt-0.5 leading-tight ${mode === 'circle' ? 'opacity-80' : 'text-[#6b4c2a]'}`}>
                    Ideal para retratos y peanas con fondo texturizado.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('cutout')}
                  className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                    mode === 'cutout'
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <i className="ph-bold ph-magic-wand text-sm"></i>
                    Quitar esquinas
                  </div>
                  <div className={`text-[10px] mt-0.5 leading-tight ${mode === 'cutout' ? 'opacity-80' : 'text-[#6b4c2a]'}`}>
                    Borra el fondo liso exterior y conserva sombreros o armas sobresaliendo.
                  </div>
                </button>
              </div>
            </div>

            {/* Zoom slider */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px] uppercase font-bold text-[#6b4c2a]">
                <span>Zoom / Encuadre</span>
                <span className="font-mono text-[#2c1a0e]">{Math.round(zoom * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.8"
                max="2.5"
                step="0.02"
                value={zoom}
                disabled={!imgEl}
                onChange={e => { setImageDirty(true); setZoom(parseFloat(e.target.value)); }}
                className="w-full accent-[#8b6914] cursor-pointer disabled:opacity-40"
              />
            </div>

            {/* Corner removal tolerance slider */}
            {mode === 'cutout' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px] uppercase font-bold text-[#6b4c2a]">
                  <span>Sensibilidad al borrar esquinas</span>
                  <span className="font-mono text-[#2c1a0e]">{tolerance}</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="68"
                  step="1"
                  value={tolerance}
                  disabled={!imgEl}
                  onChange={e => { setImageDirty(true); setTolerance(parseInt(e.target.value, 10)); }}
                  className="w-full accent-[#4a1c6b] cursor-pointer disabled:opacity-40"
                />
              </div>
            )}

            {/* Ring color selector */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  Color del contorno
                </label>
                <span className="text-[10px] font-bold text-[#5c3317]">
                  {TOKEN_FRAMES[frame]?.label || 'Automático'}
                  {frame === 'auto' ? ` (${resolvedFrame.label})` : ''}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FRAME_ORDER.map(id => {
                  const opt = TOKEN_FRAMES[id];
                  const active = frame === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFrame(id)}
                      title={opt.label}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                        active
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                          : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:border-[#8b6914]'
                      }`}
                    >
                      {id === 'none' ? (
                        <i className="ph-bold ph-prohibit text-xs text-[#8a6d50]"></i>
                      ) : (
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/25 flex-shrink-0"
                          style={{ background: opt.swatch }}
                        />
                      )}
                      <span className="text-[10px]">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#e8d4a8]/65 border-t border-[#8b6914]/35 flex items-center justify-between gap-2">
          <div>
            {initialToken && onRemove && (
              <button
                type="button"
                onClick={() => { onRemove(); onClose(); }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#7a1c1c] hover:bg-[#7a1c1c]/10 px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <i className="ph-bold ph-trash text-xs"></i>
                Quitar peana
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e0ccaa] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!imgEl}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] disabled:opacity-45 text-[#f2e0b6] text-xs font-bold transition-colors"
            >
              <i className="ph-bold ph-check text-xs"></i>
              Guardar peana
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

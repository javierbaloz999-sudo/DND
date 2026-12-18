import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  TOKEN_FRAMES,
  resolveTokenFrame,
  loadCustomTokenColors,
  saveCustomTokenColor,
  deleteCustomTokenColor,
  loadImageFromFile,
  loadImageFromSrc,
  renderTokenCanvas,
  exportTokenDataUrl,
} from '../utils/tokenImage.js';
import TokenAvatar from './TokenAvatar.jsx';
import tokenGalleryIndex from '../data/tokenGalleryIndex.json';

const GALLERY_PAGE_SIZE = 48;

const FRAME_ORDER = [
  'gold', 'blue', 'crimson', 'purple', 'emerald', 'silver', 'bronze', 'obsidian', 'none',
];

export default function TokenEditorModal({
  creatureName = '',
  creatureType = 'enemy',
  initialToken = '',
  initialFrame = 'gold',
  initialMode = 'circle',
  titleLabel = 'Peana / Retrato',
  saveLabel = 'Guardar peana',
  removeLabel = 'Quitar peana',
  outputSize = 256,
  onSave,
  onRemove,
  onClose,
}) {
  const [imgEl, setImgEl] = useState(null);
  const [mode, setMode] = useState(initialMode || 'circle'); // 'circle' | 'cutout'
  const [frame, setFrame] = useState(!initialFrame || initialFrame === 'auto' ? 'gold' : initialFrame);
  const [customColors, setCustomColors] = useState(() => loadCustomTokenColors());
  const [addingColor, setAddingColor] = useState(false);
  const [newColorHex, setNewColorHex] = useState('#14b8a6');
  const [newColorName, setNewColorName] = useState('');
  const [zoom, setZoom] = useState(1.08);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [tolerance, setTolerance] = useState(34);
  const [previewUrl, setPreviewUrl] = useState(initialToken || '');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [panning, setPanning] = useState(false);
  const [imageDirty, setImageDirty] = useState(false);
  const [error, setError] = useState('');

  // Token Gallery state (1,924 optimized WebP tokens across 54 categories)
  const [modalTab, setModalTab] = useState('editor'); // 'editor' | 'gallery'
  const [galleryCat, setGalleryCat] = useState('all');
  const [gallerySearch, setGallerySearch] = useState('');
  const [galleryPage, setGalleryPage] = useState(1);

  const galleryCategories = tokenGalleryIndex?.categories || [];
  const galleryItems = tokenGalleryIndex?.items || [];

  const filteredGallery = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return galleryItems.filter(it => {
      if (galleryCat !== 'all' && it.c !== galleryCat) return false;
      if (q && !it.n.toLowerCase().includes(q) && !it.c.includes(q)) return false;
      return true;
    });
  }, [galleryItems, galleryCat, gallerySearch]);

  const galleryTotalPages = Math.max(1, Math.ceil(filteredGallery.length / GALLERY_PAGE_SIZE));
  const galleryPageItems = useMemo(
    () => filteredGallery.slice((galleryPage - 1) * GALLERY_PAGE_SIZE, galleryPage * GALLERY_PAGE_SIZE),
    [filteredGallery, galleryPage]
  );

  const handlePickGalleryToken = useCallback(async (item) => {
    try {
      setError('');
      const img = await loadImageFromSrc(item.p);
      setImgEl(img);
      setZoom(1.0);
      setOffsetX(0);
      setOffsetY(0);
      setMode('circle');
      setFrame('none');
      setImageDirty(true);
      setModalTab('editor');
    } catch {
      setError('No se pudo cargar ese token de la galería.');
    }
  }, []);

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
          size: outputSize,
        });
    onSave({ token: dataUrl, tokenFrame: frame, tokenMode: mode });
    onClose();
  };

  const resolvedFrame = resolveTokenFrame(frame);
  const activeCustomEntry = customColors.find(c => c.hex === String(frame || '').toLowerCase());
  const activeFrameLabel = TOKEN_FRAMES[frame]?.label || activeCustomEntry?.label || resolvedFrame.label;

  const handleSaveCustomColor = () => {
    const next = saveCustomTokenColor(newColorHex, newColorName);
    setCustomColors(next);
    setFrame(newColorHex.toLowerCase());
    setNewColorName('');
    setAddingColor(false);
  };

  const handleDeleteCustomColor = (hex) => {
    const next = deleteCustomTokenColor(hex);
    setCustomColors(next);
    if (String(frame || '').toLowerCase() === hex) {
      setFrame('gold');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2c1a0e]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Peana de ${creatureName || 'criatura'}`}
    >
      <div
        className="bg-[#f0e6cc] border border-[#8b6914] rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '92vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/85 border-b border-[#8b6914]/40 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-user-circle text-[#8b6914] text-lg flex-shrink-0"></i>
            <h3 className="font-cinzel text-[#2c1a0e] text-sm font-black tracking-wide truncate">
              {titleLabel} {creatureName ? `— ${creatureName}` : ''}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {galleryItems.length > 0 && (
              <div className="inline-flex rounded-lg border border-[#8b6914]/45 overflow-hidden bg-[#faf4e8]">
                <button
                  type="button"
                  onClick={() => setModalTab('editor')}
                  className={`px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 transition-colors ${
                    modalTab === 'editor'
                      ? 'bg-[#2c1a0e] text-[#f5d07a]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className="ph-bold ph-sliders-horizontal text-xs"></i>
                  <span>Editor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('gallery')}
                  className={`px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 transition-colors ${
                    modalTab === 'gallery'
                      ? 'bg-[#2c1a0e] text-[#f5d07a]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className="ph-bold ph-images text-xs"></i>
                  <span>Galería ({galleryItems.length})</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
              aria-label="Cerrar"
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </div>
        </div>

        {/* Body */}
        {modalTab === 'gallery' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#18110c] text-[#f3ead8]">
            {/* Gallery filters */}
            <div className="p-3 border-b border-[#8b6914]/35 bg-[#140e0a] flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#c9a227] text-xs"></i>
                <input
                  type="text"
                  autoFocus
                  value={gallerySearch}
                  onChange={e => { setGallerySearch(e.target.value); setGalleryPage(1); }}
                  placeholder="Buscar token (ej. dragon, elf, goblin, knight, vampire)..."
                  className="w-full pl-7 pr-7 py-1.5 rounded-lg bg-[#100b07] border border-[#8b6914]/45 text-xs text-[#f3ead8] placeholder-[#8a6d50] focus:outline-none focus:border-[#f5d07a]"
                />
                {gallerySearch && (
                  <button
                    type="button"
                    onClick={() => { setGallerySearch(''); setGalleryPage(1); }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#a08060] hover:text-white text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
              <select
                value={galleryCat}
                onChange={e => { setGalleryCat(e.target.value); setGalleryPage(1); }}
                className="bg-[#100b07] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#f3ead8] focus:outline-none focus:border-[#f5d07a] max-w-[210px]"
              >
                <option value="all">Todas las categorías ({galleryItems.length})</option>
                {galleryCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.count})
                  </option>
                ))}
              </select>
              {creatureName && !gallerySearch && (
                <button
                  type="button"
                  onClick={() => { setGallerySearch(creatureName.split(/\s+/)[0]); setGalleryCat('all'); setGalleryPage(1); }}
                  className="px-2 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/50 text-[#f5d07a] text-[10.5px] font-bold"
                  title={`Buscar "${creatureName.split(/\s+/)[0]}" en la galería`}
                >
                  Buscar “{creatureName.split(/\s+/)[0]}”
                </button>
              )}
              <span className="text-[10.5px] text-[#a08060] ml-auto">
                {filteredGallery.length} tokens
              </span>
            </div>

            {/* Token Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 custom-scrollbar">
              {galleryPageItems.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8a6d50]">
                  No se encontraron tokens con ese filtro.
                </div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {galleryPageItems.map(item => (
                    <button
                      key={item.p}
                      type="button"
                      onClick={() => handlePickGalleryToken(item)}
                      title={`${item.n} — Clic para usar esta peana`}
                      className="group flex flex-col items-center gap-1 p-1.5 rounded-xl bg-[#221710] hover:bg-[#332216] border border-[#8b6914]/30 hover:border-[#f5d07a] transition-all"
                    >
                      <div className="w-16 h-16 flex items-center justify-center">
                        <img
                          src={item.p}
                          alt={item.n}
                          loading="lazy"
                          decoding="async"
                          className="w-16 h-16 object-contain group-hover:scale-110 transition-transform"
                        />
                      </div>
                      <span className="w-full text-[9px] text-[#e8d4a8] font-semibold truncate text-center">
                        {item.n}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Pagination */}
            {galleryTotalPages > 1 && (
              <div className="px-3 py-2 border-t border-[#8b6914]/35 bg-[#140e0a] flex items-center justify-between text-[11px] text-[#c9a96e]">
                <button
                  type="button"
                  disabled={galleryPage <= 1}
                  onClick={() => setGalleryPage(p => Math.max(1, p - 1))}
                  className="px-2.5 py-0.5 rounded bg-[#221710] hover:bg-[#2f2015] disabled:opacity-35 border border-[#8b6914]/35 font-bold"
                >
                  ← Anterior
                </button>
                <span>Página {galleryPage} de {galleryTotalPages}</span>
                <button
                  type="button"
                  disabled={galleryPage >= galleryTotalPages}
                  onClick={() => setGalleryPage(p => Math.min(galleryTotalPages, p + 1))}
                  className="px-2.5 py-0.5 rounded bg-[#221710] hover:bg-[#2f2015] disabled:opacity-35 border border-[#8b6914]/35 font-bold"
                >
                  Siguiente →
                </button>
              </div>
            )}
          </div>
        ) : (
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

            {/* Mode / Shape selector */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                Forma y estilo de marco
              </label>
              <div className="grid grid-cols-5 gap-1">
                {[
                  { id: 'circle', label: 'Circular',   icon: 'ph-circle',       tip: 'Peana redonda clásica' },
                  { id: 'cutout', label: 'Sin fondo',  icon: 'ph-magic-wand',   tip: 'Borra el fondo liso exterior y conserva detalles sobresaliendo' },
                  { id: 'square', label: 'Cuadrado',   icon: 'ph-square',       tip: 'Marco cuadrado 1:1 con esquinas redondeadas' },
                  { id: 'rect',   label: 'Vertical',   icon: 'ph-rectangle',    tip: 'Marco rectangular vertical (3:4), ideal para estandartes o retratos' },
                  { id: 'wide',   label: 'Horizontal', icon: 'ph-browser',      tip: 'Marco rectangular horizontal (4:3), ideal para placas o insignias' },
                ].map(opt => {
                  const active = mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleModeSwitch(opt.id)}
                      title={opt.tip}
                      className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-2 transition-colors ${
                        active
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                          : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:border-[#8b6914]'
                      }`}
                    >
                      <i className={`ph-bold ${opt.icon} text-base ${opt.id === 'rect' ? 'rotate-90' : ''}`}></i>
                      <span className="text-[9.5px] font-bold leading-tight text-center">{opt.label}</span>
                    </button>
                  );
                })}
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

            {/* Ring color selector + custom palette */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  Color del contorno
                </label>
                <span className="text-[10px] font-bold text-[#5c3317] truncate">
                  {activeFrameLabel}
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

                {/* User's saved custom palette colors */}
                {customColors.map(cc => {
                  const active = String(frame || '').toLowerCase() === cc.hex;
                  return (
                    <div
                      key={cc.hex}
                      className={`inline-flex items-center rounded-lg border text-[11px] font-bold transition-all overflow-hidden ${
                        active
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                          : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:border-[#8b6914]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setFrame(cc.hex)}
                        title={`${cc.label} (${cc.hex})`}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/25 flex-shrink-0"
                          style={{ background: cc.hex }}
                        />
                        <span className="text-[10px] max-w-[6rem] truncate">{cc.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomColor(cc.hex)}
                        title={`Quitar "${cc.label}" de tu paleta`}
                        aria-label={`Quitar color ${cc.label}`}
                        className={`pr-1.5 pl-0.5 py-1 transition-colors ${
                          active ? 'text-[#f2e0b6]/70 hover:text-white' : 'text-[#8a6d50] hover:text-[#7a1c1c]'
                        }`}
                      >
                        <i className="ph-bold ph-x text-[9px]"></i>
                      </button>
                    </div>
                  );
                })}

                {/* Add custom color toggle button */}
                <button
                  type="button"
                  onClick={() => setAddingColor(v => !v)}
                  title="Añadir un nuevo color a tu paleta permanente de peanas"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-dashed text-[10px] font-bold transition-colors ${
                    addingColor
                      ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                      : 'bg-[#faf4e8]/70 text-[#1a3a6b] border-[#1a3a6b]/45 hover:bg-[#1a3a6b]/10'
                  }`}
                >
                  <i className={`ph-bold ${addingColor ? 'ph-x' : 'ph-plus'} text-[10px]`}></i>
                  <span>Nuevo color</span>
                </button>
              </div>

              {/* Inline custom color creator (live previews on the token ring) */}
              {addingColor && (
                <div className="mt-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/45 p-2 flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="color"
                      value={newColorHex}
                      onChange={e => {
                        const hex = e.target.value.toLowerCase();
                        setNewColorHex(hex);
                        setFrame(hex);
                      }}
                      title="Elegir color"
                      className="w-7 h-7 rounded cursor-pointer border border-[#8b6914]/40 bg-transparent p-0"
                    />
                    <span className="text-[10px] font-mono font-bold text-[#5c3317] uppercase">
                      {newColorHex}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={newColorName}
                    onChange={e => setNewColorName(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSaveCustomColor(); } }}
                    placeholder="Nombre (ej. Turquesa, Solar…)"
                    maxLength={24}
                    className="flex-1 min-w-[7rem] bg-white border border-[#8b6914]/40 rounded px-2 py-1 text-[11px] text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveCustomColor}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6] text-[10px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-floppy-disk text-xs"></i>
                    Guardar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        )}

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
                {removeLabel}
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
              {saveLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

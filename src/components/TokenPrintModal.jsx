import { useState, useMemo, useRef, useEffect } from 'react';
import TokenAvatar from './TokenAvatar.jsx';
import tokenGalleryIndex from '../data/tokenGalleryIndex.json';
import {
  TOKEN_PRINT_PAPERS,
  TOKEN_PRINT_SHAPES,
  TOKEN_SHAPE_MAP,
  TOKEN_SIZE_OPTIONS,
  TOKEN_FRAME_COLORS,
  defaultFrameColorForType,
  packTokensIntoPages,
  openTokenPrintWindow,
} from '../utils/tokenPrintSheet.js';

const GALLERY_PRINT_PAGE_SIZE = 36;

function resolvePrintImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('/') && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${url}`;
  }
  return url;
}

function guessCreatureSquares(c) {
  if (!c) return 1;
  if (c.type === 'boss') return 2;
  const s = String(c.size || '').toLowerCase();
  if (s.includes('gargant')) return 4;
  if (s.includes('enorme') || s.includes('huge')) return 3;
  if (s.includes('grande') || s.includes('large')) return 2;
  return 1;
}

export default function TokenPrintModal({ creatures = [], onClose }) {
  const [sourceTab, setSourceTab] = useState('encounter'); // 'encounter' | 'gallery' | 'upload'
  const [filterType, setFilterType] = useState('all');
  const [search, setSearch] = useState('');

  // Token gallery browser state (54 creature categories, 1,924 WebP tokens)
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

  const galleryTotalPages = Math.max(1, Math.ceil(filteredGallery.length / GALLERY_PRINT_PAGE_SIZE));
  const galleryPageItems = useMemo(
    () => filteredGallery.slice((galleryPage - 1) * GALLERY_PRINT_PAGE_SIZE, galleryPage * GALLERY_PRINT_PAGE_SIZE),
    [filteredGallery, galleryPage]
  );

  // Print queue items: { id, name, imageUrl, sizeSquares, quantity, frameColor }
  const [queue, setQueue] = useState([]);

  // Global print sheet options
  const [shape, setShape] = useState('octagon'); // 'octagon' | 'circle' | 'hexagon' | 'square'
  const [paperId, setPaperId] = useState('letter');
  const [baseUnitMm, setBaseUnitMm] = useState(25.4);
  const [gapMm, setGapMm] = useState(3);
  const [numberCopies, setNumberCopies] = useState(true);
  const [showName, setShowName] = useState(false);
  const [showCutGuide, setShowCutGuide] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);

  // Deduplicate encounter creatures by base name/token so grouped enemies appear cleanly with their count
  const encounterTemplates = useMemo(() => {
    const seen = new Map();
    for (const c of creatures || []) {
      const baseName = c.groupId
        ? (c.groupName || String(c.name || '').replace(/\s+\d+$/, '').trim())
        : (c.name || 'Criatura');
      const key = `${c.type}:${baseName.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          creature: c,
          name: baseName,
          count: 1,
          type: c.type || 'enemy',
          imageUrl: c.token || '',
          sizeSquares: guessCreatureSquares(c),
          frameColor: defaultFrameColorForType(c.type),
        });
      } else {
        const entry = seen.get(key);
        entry.count += 1;
        if (!entry.imageUrl && c.token) entry.imageUrl = c.token;
      }
    }
    return Array.from(seen.values());
  }, [creatures]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return encounterTemplates.filter(t => {
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q);
    });
  }, [encounterTemplates, filterType, search]);

  const packed = useMemo(
    () => packTokensIntoPages(queue, { paperId, baseUnitMm, gapMm, marginMm: 10, numberCopies }),
    [queue, paperId, baseUnitMm, gapMm, numberCopies]
  );

  const activeShapeMeta = TOKEN_SHAPE_MAP[shape] || TOKEN_SHAPE_MAP.octagon;

  const addTemplateToQueue = (tpl, qtyOverride = null) => {
    setErrorMsg('');
    const qtyToAdd = qtyOverride ?? tpl.count ?? 1;
    setQueue(prev => {
      const idx = prev.findIndex(item => item.sourceKey === tpl.key);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: Math.min(60, copy[idx].quantity + qtyToAdd) };
        return copy;
      }
      return [
        ...prev,
        {
          id: `tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sourceKey: tpl.key,
          name: tpl.name,
          imageUrl: resolvePrintImageUrl(tpl.imageUrl || ''),
          sizeSquares: tpl.sizeSquares || 1,
          quantity: Math.min(60, Math.max(1, qtyToAdd)),
          frameColor: tpl.frameColor || '#991b1b',
        },
      ];
    });
  };

  const addGalleryTokenToQueue = (item) => {
    addTemplateToQueue({
      key: `gal:${item.p}`,
      name: item.n,
      imageUrl: resolvePrintImageUrl(item.p),
      sizeSquares: item.c === 'dragons' || item.c === 'giants' ? 2 : 1,
      count: 1,
      frameColor: '#991b1b',
    }, 1);
  };

  const addBatchByTypes = (types) => {
    const matches = encounterTemplates.filter(t => types.includes(t.type));
    matches.forEach(t => addTemplateToQueue(t, t.count));
  };

  const handleUploadFiles = (files) => {
    const list = Array.from(files || []).filter(f => f.type.startsWith('image/'));
    if (list.length === 0) return;
    setErrorMsg('');
    list.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setQueue(prev => [
          ...prev,
          {
            id: `tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sourceKey: null,
            name: cleanName || 'Peana',
            imageUrl: reader.result,
            sizeSquares: 1,
            quantity: 1,
            frameColor: '#991b1b',
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const updateItem = (id, patch) => {
    setQueue(prev => prev.map(item => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id) => {
    setQueue(prev => prev.filter(item => item.id !== id));
  };

  const handlePrint = () => {
    setErrorMsg('');
    try {
      openTokenPrintWindow(queue, {
        paperId,
        baseUnitMm,
        gapMm,
        marginMm: 10,
        numberCopies,
        shape,
        showName,
        showCutGuide,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo generar la plancha de impresión.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Impresor de Peanas a Escala 1:1"
    >
      <div
        className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#e8d4a8]/80 border-b border-[#8b6914]/40 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-printer text-[#1a5c2a] text-lg flex-shrink-0"></i>
            <div className="min-w-0">
              <h3 className="font-cinzel font-bold text-sm sm:text-base text-[#2c1a0e] truncate">
                Impresor de Peanas (Escala Real 1:1)
              </h3>
              <p className="text-[10.5px] text-[#6b4c2a]">
                Acomoda peanas de 1", 2", 3" o 4" en hojas Carta/A4 listas para recortar con tijera
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#d4a84b]/25 rounded-lg transition-colors"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Main 2-column body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: Add Tokens (From Encounter or Upload PC) */}
          <div className="w-full lg:w-80 xl:w-96 flex-shrink-0 border-b lg:border-b-0 lg:border-r border-[#8b6914]/35 bg-[#f0e6cc]/65 flex flex-col min-h-0 max-h-[38vh] lg:max-h-none">
            {/* Source tabs */}
            <div className="grid grid-cols-3 gap-1 p-2 bg-[#e8d4a8]/60 border-b border-[#8b6914]/30 flex-shrink-0">
              <button
                type="button"
                onClick={() => setSourceTab('encounter')}
                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-cinzel font-bold flex items-center justify-center gap-1 transition-colors ${
                  sourceTab === 'encounter'
                    ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#d4a84b]/20'
                }`}
              >
                <i className="ph-bold ph-users-three text-xs"></i>
                <span>Encuentro</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('gallery')}
                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-cinzel font-bold flex items-center justify-center gap-1 transition-colors ${
                  sourceTab === 'gallery'
                    ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#d4a84b]/20'
                }`}
              >
                <i className="ph-bold ph-images text-xs"></i>
                <span>Galería</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('upload')}
                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-cinzel font-bold flex items-center justify-center gap-1 transition-colors ${
                  sourceTab === 'upload'
                    ? 'bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                    : 'text-[#6b4c2a] hover:bg-[#d4a84b]/20'
                }`}
              >
                <i className="ph-bold ph-upload-simple text-xs"></i>
                <span>Subir</span>
              </button>
            </div>

            {sourceTab === 'encounter' ? (
              <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2">
                {/* Quick batch buttons */}
                {encounterTemplates.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => addBatchByTypes(['enemy', 'boss'])}
                      className="py-1 px-2 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1414] text-white text-[10.5px] font-bold transition-colors"
                    >
                      + Enemigos y Bosses
                    </button>
                    <button
                      type="button"
                      onClick={() => addBatchByTypes(['player'])}
                      className="py-1 px-2 rounded-lg bg-[#1a3a6b] hover:bg-[#12294d] text-white text-[10.5px] font-bold transition-colors"
                    >
                      + Todos los PJs
                    </button>
                  </div>
                )}

                {/* Filter + Search */}
                <div className="flex gap-1.5 flex-shrink-0">
                  <input
                    type="text"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Buscar criatura..."
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                  <select
                    value={filterType}
                    onChange={e => setFilterType(e.target.value)}
                    className="px-2 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 text-[11px] font-bold text-[#2c1a0e]"
                  >
                    <option value="all">Todos</option>
                    <option value="enemy">Enemigos</option>
                    <option value="boss">Bosses</option>
                    <option value="player">PJs</option>
                    <option value="neutral">PNJs</option>
                  </select>
                </div>

                {/* Encounter creature list */}
                <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5 pr-0.5">
                  {filteredTemplates.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#6b4c2a]">
                      {encounterTemplates.length === 0
                        ? 'No hay criaturas en tu lista actual. Puedes subir imágenes directo en la pestaña «Subir Imagen».'
                        : 'Ninguna criatura coincide con el filtro.'}
                    </div>
                  ) : (
                    filteredTemplates.map(tpl => (
                      <div
                        key={tpl.key}
                        className="flex items-center gap-2 p-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/30 hover:border-[#8b6914]/65 transition-colors"
                      >
                        <TokenAvatar
                          name={tpl.name}
                          type={tpl.type}
                          token={tpl.imageUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#2c1a0e] truncate">{tpl.name}</div>
                          <div className="text-[10px] text-[#6b4c2a]">
                            {tpl.sizeSquares}" · {tpl.count > 1 ? `${tpl.count} en encuentro` : tpl.type === 'boss' ? 'Boss' : tpl.type === 'player' ? 'PJ' : 'Criatura'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => addTemplateToQueue(tpl, tpl.count)}
                          className="px-2 py-1 rounded-md bg-[#1a5c2a] hover:bg-[#134520] text-white text-[10.5px] font-bold flex-shrink-0"
                        >
                          + {tpl.count > 1 ? `×${tpl.count}` : 'Añadir'}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : sourceTab === 'gallery' ? (
              /* Token Gallery by creature type/category */
              <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2">
                <select
                  value={galleryCat}
                  onChange={e => { setGalleryCat(e.target.value); setGalleryPage(1); }}
                  className="w-full px-2 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                >
                  <option value="all">Todas las categorías ({galleryItems.length})</option>
                  {galleryCategories.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label} ({cat.count})
                    </option>
                  ))}
                </select>

                <div className="relative">
                  <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8b6914] text-xs"></i>
                  <input
                    type="text"
                    value={gallerySearch}
                    onChange={e => { setGallerySearch(e.target.value); setGalleryPage(1); }}
                    placeholder="Buscar peana (goblin, dragon, elf...)"
                    className="w-full pl-7 pr-7 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/35 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  />
                  {gallerySearch && (
                    <button
                      type="button"
                      onClick={() => { setGallerySearch(''); setGalleryPage(1); }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b6914] hover:text-[#2c1a0e] text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                  {galleryPageItems.length === 0 ? (
                    <div className="text-center text-xs text-[#6b4c2a] py-8">
                      No se encontraron peanas con ese filtro.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 pr-0.5">
                      {galleryPageItems.map(item => {
                        const queued = queue.find(q => q.sourceKey === `gal:${item.p}`);
                        return (
                          <button
                            key={item.p}
                            type="button"
                            onClick={() => addGalleryTokenToQueue(item)}
                            title={`${item.n} — Clic para añadir a la hoja de impresión`}
                            className={`relative flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-all ${
                              queued
                                ? 'bg-[#e8d4a8] border-[#1a5c2a] shadow-sm'
                                : 'bg-[#faf4e8] hover:bg-[#e8d4a8]/80 border-[#8b6914]/30 hover:border-[#8b6914]'
                            }`}
                          >
                            {queued && (
                              <span className="absolute top-1 right-1 px-1 py-px rounded-full bg-[#1a5c2a] text-white text-[8.5px] font-extrabold leading-none">
                                ×{queued.quantity}
                              </span>
                            )}
                            <img
                              src={item.p}
                              alt={item.n}
                              loading="lazy"
                              decoding="async"
                              className="w-14 h-14 object-contain"
                            />
                            <span className="w-full text-[9px] font-bold text-[#2c1a0e] truncate text-center">
                              {item.n}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {galleryTotalPages > 1 && (
                  <div className="flex items-center justify-between pt-1 border-t border-[#8b6914]/25 text-[10.5px] text-[#6b4c2a]">
                    <button
                      type="button"
                      disabled={galleryPage <= 1}
                      onClick={() => setGalleryPage(p => Math.max(1, p - 1))}
                      className="px-2 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 font-bold disabled:opacity-35"
                    >
                      ←
                    </button>
                    <span className="font-bold">Pág. {galleryPage}/{galleryTotalPages}</span>
                    <button
                      type="button"
                      disabled={galleryPage >= galleryTotalPages}
                      onClick={() => setGalleryPage(p => Math.min(galleryTotalPages, p + 1))}
                      className="px-2 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 font-bold disabled:opacity-35"
                    >
                      →
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Upload from PC */
              <div className="flex-1 p-4 flex flex-col items-center justify-center gap-3 text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={e => {
                    handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => {
                    e.preventDefault();
                    handleUploadFiles(e.dataTransfer.files);
                  }}
                  className="w-full rounded-xl border-2 border-dashed border-[#8b6914]/55 bg-[#faf4e8]/80 hover:bg-[#e8d4a8]/60 p-6 cursor-pointer transition-colors space-y-2"
                >
                  <i className="ph-bold ph-images text-3xl text-[#8b6914]"></i>
                  <div className="font-cinzel font-bold text-xs text-[#2c1a0e]">
                    Haz clic o arrastra imágenes aquí
                  </div>
                  <p className="text-[11px] text-[#6b4c2a]">
                    Puedes seleccionar varias imágenes a la vez (PNG, JPG, WebP). Luego eliges tamaño (1", 2", 3"...) y copias en la cola.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Sheet Settings + Print Queue */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#faf4e8]/60">
            {/* Global Print Options Bar */}
            <div className="p-3 bg-[#e8d4a8]/45 border-b border-[#8b6914]/30 space-y-2.5 flex-shrink-0">
              {/* Geometry shape selector */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">
                  Forma de corte (para tijera)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {TOKEN_PRINT_SHAPES.map(sh => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setShape(sh.id)}
                      title={sh.desc}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border flex items-center justify-center gap-1.5 transition-colors ${
                        shape === sh.id
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                          : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 inline-block bg-current opacity-85 flex-shrink-0"
                        style={{ clipPath: sh.clipPath }}
                      />
                      <span>{sh.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Paper, Scale, Gap & Toggles */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <select
                  value={paperId}
                  onChange={e => setPaperId(e.target.value)}
                  title="Tamaño de hoja"
                  className="px-2 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 font-bold text-[#2c1a0e]"
                >
                  {TOKEN_PRINT_PAPERS.map(p => (
                    <option key={p.id} value={p.id}>Hoja {p.label}</option>
                  ))}
                </select>

                <select
                  value={baseUnitMm}
                  onChange={e => setBaseUnitMm(Number(e.target.value))}
                  title="Escala base de 1 pulgada"
                  className="px-2 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 font-bold text-[#2c1a0e]"
                >
                  <option value={25.4}>1" = 25.4 mm (estándar)</option>
                  <option value={25}>1" = 25.0 mm (métrico)</option>
                </select>

                <select
                  value={gapMm}
                  onChange={e => setGapMm(Number(e.target.value))}
                  title="Espacio entre peanas para cortar con tijera"
                  className="px-2 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 font-bold text-[#2c1a0e]"
                >
                  <option value={2}>Espacio 2 mm</option>
                  <option value={3}>Espacio 3 mm</option>
                  <option value={5}>Espacio 5 mm</option>
                </select>

                <label className="inline-flex items-center gap-1.5 font-semibold text-[#2c1a0e] cursor-pointer ml-1">
                  <input
                    type="checkbox"
                    checked={numberCopies}
                    onChange={e => setNumberCopies(e.target.checked)}
                    className="accent-[#1a5c2a]"
                  />
                  <span>Numerar copias (1, 2, 3…)</span>
                </label>

                <label className="inline-flex items-center gap-1.5 font-semibold text-[#2c1a0e] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showName}
                    onChange={e => setShowName(e.target.checked)}
                    className="accent-[#1a5c2a]"
                  />
                  <span>Mostrar nombre</span>
                </label>

                <label className="inline-flex items-center gap-1.5 font-semibold text-[#2c1a0e] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCutGuide}
                    onChange={e => setShowCutGuide(e.target.checked)}
                    className="accent-[#1a5c2a]"
                  />
                  <span>Guía de corte</span>
                </label>
              </div>
            </div>

            {/* Print Queue List */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-2 min-h-0">
              {queue.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 space-y-2">
                  <i className="ph-bold ph-circles-four text-3xl text-[#8b6914]/50"></i>
                  <p className="font-cinzel font-bold text-xs text-[#5c3317]">
                    Tu plancha de peanas está vacía
                  </p>
                  <p className="text-[11px] text-[#6b4c2a] max-w-sm">
                    Añade criaturas desde la izquierda (o sube imágenes de tu PC), elige si son de <strong>1"</strong> o <strong>2"</strong> y cuántas copias necesitas de cada una.
                  </p>
                </div>
              ) : (
                queue.map(item => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2.5 shadow-sm"
                  >
                    {/* Live shaped token preview */}
                    <div
                      className="w-11 h-11 flex-shrink-0 relative flex items-center justify-center"
                      title={`Vista previa ${activeShapeMeta.label}`}
                    >
                      <div
                        className="w-full h-full overflow-hidden flex items-center justify-center"
                        style={{
                          clipPath: activeShapeMeta.clipPath,
                          backgroundColor: item.frameColor !== 'transparent' ? item.frameColor : '#3d2512',
                        }}
                      >
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-black text-[#f2e0b6]">
                            {(item.name || '?').slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {item.frameColor !== 'transparent' && (
                        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
                          {shape === 'circle' ? (
                            <circle cx="50" cy="50" r="46" fill="none" stroke={item.frameColor} strokeWidth="7" />
                          ) : (
                            <polygon points={activeShapeMeta.svgPoints} fill="none" stroke={item.frameColor} strokeWidth="7" />
                          )}
                        </svg>
                      )}
                    </div>

                    {/* Name + Frame color */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={item.name}
                        onChange={e => updateItem(item.id, { name: e.target.value })}
                        className="w-full bg-transparent border-b border-transparent focus:border-[#8b6914] font-cinzel font-bold text-xs text-[#2c1a0e] focus:outline-none truncate"
                      />
                      <div className="flex items-center gap-1">
                        {TOKEN_FRAME_COLORS.map(fc => (
                          <button
                            key={fc.id}
                            type="button"
                            onClick={() => updateItem(item.id, { frameColor: fc.hex })}
                            title={fc.label}
                            className={`w-4 h-4 rounded-full border transition-transform ${
                              item.frameColor === fc.hex ? 'scale-115 ring-2 ring-[#1a3a6b]' : 'border-[#8b6914]/50 hover:scale-105'
                            }`}
                            style={{
                              background: fc.hex === 'transparent'
                                ? 'repeating-linear-gradient(45deg,#ccc 0,#ccc 3px,#fff 3px,#fff 6px)'
                                : fc.hex,
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Size selector (1", 2", 3", 4") */}
                    <div className="inline-flex rounded-lg border border-[#8b6914]/40 bg-[#f0e6cc] p-0.5 flex-shrink-0">
                      {TOKEN_SIZE_OPTIONS.map(sz => (
                        <button
                          key={sz.squares}
                          type="button"
                          onClick={() => updateItem(item.id, { sizeSquares: sz.squares })}
                          title={`${sz.label} — ${sz.name} (${(sz.squares * baseUnitMm).toFixed(1)} mm)`}
                          className={`px-2 py-1 rounded text-[11px] font-mono font-bold transition-colors ${
                            item.sizeSquares === sz.squares
                              ? 'bg-[#3d2512] text-[#f2e0b6]'
                              : 'text-[#5c3317] hover:bg-[#e8d4a8]'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>

                    {/* Quantity stepper */}
                    <div className="inline-flex items-center gap-1 bg-[#f0e6cc] border border-[#8b6914]/40 rounded-lg px-1 py-0.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { quantity: Math.max(1, item.quantity - 1) })}
                        className="w-6 h-6 rounded hover:bg-[#e8d4a8] font-bold text-xs text-[#2c1a0e]"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={item.quantity}
                        onChange={e => {
                          const v = parseInt(e.target.value, 10);
                          if (!Number.isNaN(v)) updateItem(item.id, { quantity: Math.max(1, Math.min(60, v)) });
                        }}
                        className="w-9 text-center bg-transparent font-mono font-bold text-xs text-[#2c1a0e] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { quantity: Math.min(60, item.quantity + 1) })}
                        className="w-6 h-6 rounded hover:bg-[#e8d4a8] font-bold text-xs text-[#2c1a0e]"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      title="Quitar de la plancha"
                      className="p-1 text-[#7a1c1c]/75 hover:text-[#7a1c1c] hover:bg-[#fee2e2] rounded flex-shrink-0"
                    >
                      <i className="ph-bold ph-trash text-sm"></i>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/75 border-t border-[#8b6914]/40 flex-shrink-0">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-[#2c1a0e]">
              {packed.totalTokens} peana{packed.totalTokens === 1 ? '' : 's'} ·{' '}
              <strong className="text-[#1a5c2a]">
                {packed.totalPages} hoja{packed.totalPages === 1 ? '' : 's'} {packed.paperLabel}
              </strong>{' '}
              ({activeShapeMeta.label})
            </span>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={() => setQueue([])}
                className="text-[11px] font-bold text-[#7a1c1c] hover:underline"
              >
                Vaciar lista
              </button>
            )}
            {errorMsg && <span className="text-[11px] font-bold text-[#7a1c1c]">{errorMsg}</span>}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="text-xs font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/35 px-3.5 py-1.5 rounded-lg transition-colors"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={packed.totalTokens === 0}
              onClick={handlePrint}
              className="text-xs font-bold bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-45 text-white px-4 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <i className="ph-bold ph-printer text-sm"></i>
              <span>Generar Imprimible / PDF (1:1)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

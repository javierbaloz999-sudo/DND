import { useState, useMemo, useRef } from 'react';
import {
  extractSheetData,
  buildCharacterSheetPagesHtml,
  openCharacterSheetPrintWindow,
  CHARACTER_SHEET_CSS,
  SHEET_FONTS_LINK,
  loadSheetBranding,
  saveSheetBranding,
  loadAllCharOverrides,
  saveCharOverrides,
  clearCharOverrides,
  resolveEffectiveBranding,
  SHEET_PAPER_STYLES,
  SHEET_BORDER_STYLES,
  SHEET_PAGE_SIZES,
  buildPageSizeCss,
  loadSheetTemplates,
  saveSheetTemplate,
  templateKeyForClass,
  SPELLS_TEMPLATE_KEY,
  escapeHtml,
} from '../utils/characterSheetExport.js';

export default function CharacterSheetExportModal({ creature, creatures = null, onClose }) {
  const playerOptions = useMemo(
    () => (Array.isArray(creatures) ? creatures.filter(c => c && c.type === 'player') : []),
    [creatures]
  );
  const [selectedId, setSelectedId] = useState(
    (creature?.type === 'player' ? creature.id : null) || playerOptions[0]?.id || creature?.id || null
  );
  const activeCreature = useMemo(() => {
    if (playerOptions.length > 0) {
      return playerOptions.find(c => c.id === selectedId) || (creature?.type === 'player' ? creature : null) || playerOptions[0];
    }
    return creature || null;
  }, [creature, playerOptions, selectedId]);

  const data = useMemo(() => extractSheetData(activeCreature), [activeCreature]);
  const classKey = templateKeyForClass(data.characterClass);
  const partyList = playerOptions;

  const [sidebarTab, setSidebarTab] = useState('export'); // 'export' | 'style' | 'module'
  const [globalBranding, setGlobalBranding] = useState(() => loadSheetBranding());
  const [charOverridesMap, setCharOverridesMap] = useState(() => loadAllCharOverrides());
  const [editScope, setEditScope] = useState('char'); // 'char' | 'global'
  const activeCharId = activeCreature?.id || null;
  const hasCharOverride = Boolean(activeCharId && charOverridesMap?.[activeCharId] && Object.keys(charOverridesMap[activeCharId]).length > 0);
  const branding = useMemo(
    () => resolveEffectiveBranding(globalBranding, activeCharId, charOverridesMap),
    [globalBranding, activeCharId, charOverridesMap]
  );
  const paperStyle = globalBranding.paperStyle || 'parchment';
  const borderStyle = globalBranding.borderStyle || 'classic';
  const pageSize = globalBranding.pageSize || 'letter';
  const [theme, setTheme] = useState(() => ((loadSheetBranding().paperStyle || 'parchment') === 'bw' ? 'bw' : 'parchment')); // 'parchment' | 'bw'
  const [templates, setTemplates] = useState(() => loadSheetTemplates());
  const [useCustomBg, setUseCustomBg] = useState(() => Boolean(loadSheetTemplates()[classKey]));
  const [includeSpells, setIncludeSpells] = useState(true);
  const [includeEquipmentPage, setIncludeEquipmentPage] = useState(false);
  const [includeCampaignPage, setIncludeCampaignPage] = useState(false);
  const [includeNotesPage, setIncludeNotesPage] = useState(false);
  const [includePortrait, setIncludePortrait] = useState(true);
  const [includeEquipment, setIncludeEquipment] = useState(true);
  const [includeNotes, setIncludeNotes] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const [zoom, setZoom] = useState(0.72);
  const [errorMsg, setErrorMsg] = useState('');

  const mainFileRef = useRef(null);
  const spellsFileRef = useRef(null);
  const logoFileRef = useRef(null);
  const emblemFileRef = useRef(null);
  const watermarkFileRef = useRef(null);
  const colophonFileRef = useRef(null);
  const campIconFileRef = useRef(null);
  const iframeRef = useRef(null);
  const lastScrollYRef = useRef(0);
  const pendingScrollSelectorRef = useRef(null);

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    const doc = iframeRef.current?.contentDocument;
    if (!win || !doc) return;
    if (pendingScrollSelectorRef.current) {
      const target = doc.querySelector(pendingScrollSelectorRef.current);
      pendingScrollSelectorRef.current = null;
      if (target) {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        lastScrollYRef.current = win.scrollY || 0;
      }
    } else if (lastScrollYRef.current > 0) {
      win.scrollTo(0, lastScrollYRef.current);
    }
    win.addEventListener('scroll', () => {
      lastScrollYRef.current = win.scrollY || doc.documentElement?.scrollTop || 0;
    }, { passive: true });
  };

  const scrollPreviewTo = (selector) => {
    const doc = iframeRef.current?.contentDocument;
    const target = doc?.querySelector(selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      pendingScrollSelectorRef.current = selector;
    }
  };

  const updateBranding = (patch, forceGlobal = false) => {
    const isStyleKey = Object.keys(patch).every(k => ['paperStyle', 'borderStyle', 'pageSize'].includes(k));
    if (forceGlobal || isStyleKey || editScope === 'global' || !activeCharId) {
      setGlobalBranding(prev => {
        const next = { ...prev, ...patch };
        try { saveSheetBranding(next); } catch { /* ignore quota */ }
        return next;
      });
    } else {
      try {
        const nextAll = saveCharOverrides(activeCharId, patch);
        setCharOverridesMap({ ...nextAll });
      } catch {
        setErrorMsg('Sin espacio suficiente en el navegador para guardar esta imagen. Usa una imagen más liviana.');
      }
    }
  };

  const resetCharOverrides = () => {
    if (!activeCharId) return;
    const nextAll = clearCharOverrides(activeCharId);
    setCharOverridesMap({ ...nextAll });
  };

  const updateModuleRow = (idx, field, value) => {
    const rows = Array.isArray(branding.moduleRows) ? [...branding.moduleRows] : [];
    while (rows.length <= idx) rows.push({ label: '', progress: 0 });
    rows[idx] = { ...rows[idx], [field]: value };
    updateBranding({ moduleRows: rows });
  };

  const customMainUrl = useCustomBg && theme === 'parchment' ? (templates[classKey] || '') : '';
  const customSpellsUrl = useCustomBg && theme === 'parchment' ? (templates[SPELLS_TEMPLATE_KEY] || '') : '';

  const previewSrcDoc = useMemo(() => {
    const pagesHtml = buildCharacterSheetPagesHtml(activeCreature, {
      theme,
      paperStyle,
      borderStyle,
      includeSpells: data.isCaster && includeSpells,
      includeEquipmentPage,
      includeCampaignPage,
      includeNotesPage,
      includePortrait,
      includeEquipment,
      includeNotes,
      customBgUrl: customMainUrl,
      customSpellsBgUrl: customSpellsUrl,
      overlayOpacity,
      branding,
    });
    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  ${SHEET_FONTS_LINK}
  <style>
    ${CHARACTER_SHEET_CSS}
    ${buildPageSizeCss(pageSize)}
    body { background: #1a140f; }
    .sheets-wrap { padding: 14px 0 28px; gap: 16px; }
    .sheet-page { zoom: ${zoom}; }
  </style>
</head>
<body>
  <div class="sheets-wrap">${pagesHtml}</div>
</body>
</html>`;
  }, [activeCreature, theme, paperStyle, borderStyle, pageSize, data.isCaster, includeSpells, includeEquipmentPage, includeCampaignPage, includeNotesPage, includePortrait, includeEquipment, includeNotes, customMainUrl, customSpellsUrl, overlayOpacity, branding, zoom]);

  const readImageFile = (file, onDone) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona una imagen válida (PNG, JPG o WebP).');
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      setErrorMsg('La imagen es demasiado grande (máximo 4.5 MB).');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => onDone(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleUploadTemplate = (key, file) => {
    readImageFile(file, (dataUrl) => {
      try {
        const next = saveSheetTemplate(key, dataUrl);
        setTemplates(next);
        setUseCustomBg(true);
        setTheme('parchment');
      } catch {
        setErrorMsg('Sin espacio suficiente en el navegador. Usa una imagen más liviana (WebP/JPG).');
      }
    });
  };

  const handleClearTemplate = (key) => {
    const next = saveSheetTemplate(key, '');
    setTemplates(next);
    if (!next[classKey] && !next[SPELLS_TEMPLATE_KEY]) setUseCustomBg(false);
  };

  const handlePrint = (targets) => {
    setErrorMsg('');
    const res = openCharacterSheetPrintWindow(targets, {
      theme,
      paperStyle,
      borderStyle,
      pageSize,
      includeSpells,
      includeEquipmentPage,
      includeCampaignPage,
      includeNotesPage,
      includePortrait,
      includeEquipment,
      includeNotes,
      customBgUrl: customMainUrl,
      customSpellsBgUrl: customSpellsUrl,
      overlayOpacity,
      branding: globalBranding,
      resolvePerChar: true,
    });
    if (!res.ok) setErrorMsg(res.error || 'No se pudo abrir la ventana de impresión.');
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Exportar hoja de ${data.name}`}
    >
      <div
        className="w-full max-w-6xl h-[92vh] bg-[#1e1610] border border-[#8b6914]/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-gradient-to-r from-[#2c1d11] via-[#3a2616] to-[#2c1d11] border-b border-[#8b6914]/45">
          <div className="flex items-center gap-2.5 min-w-0">
            <i className="ph-bold ph-file-pdf text-[#d4a84b] text-xl flex-shrink-0"></i>
            <div className="min-w-0">
              <h2 className="font-cinzel text-[#f2e0b6] text-base sm:text-lg font-bold truncate">
                Exportar Hoja de Personaje
              </h2>
              <p className="text-[11px] text-[#c9a96e] truncate">
                {data.name} · {data.characterClass || 'Aventurero'} Nv.{data.level}
                {data.isCaster ? ' · Lanzador de conjuros' : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#5c3317]/60 transition-colors"
            title="Cerrar"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-lg"></i>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          {/* Sidebar */}
          <aside className="w-full lg:w-80 flex-shrink-0 bg-[#261c14] border-b lg:border-b-0 lg:border-r border-[#8b6914]/35 p-4 flex flex-col gap-3 overflow-y-auto custom-scrollbar">
            {/* Print button */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => handlePrint(activeCreature)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#d4a84b] hover:bg-[#e2ba63] text-[#1f1710] font-cinzel font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-colors"
              >
                <i className="ph-bold ph-printer text-base"></i>
                Imprimir / Guardar PDF
              </button>
              {partyList.length > 1 && (
                <button
                  type="button"
                  onClick={() => handlePrint(partyList)}
                  className="w-full py-1.5 px-3 rounded-xl bg-[#3b2a1c] hover:bg-[#4f3825] border border-[#8b6914]/55 text-[#f2e0b6] font-cinzel font-bold text-[11px] flex items-center justify-center gap-2 transition-colors"
                >
                  <i className="ph-bold ph-users-three text-sm text-[#d4a84b]"></i>
                  Exportar todo el grupo ({partyList.length} PJs)
                </button>
              )}
            </div>

            {errorMsg && (
              <div className="text-[11px] text-[#fecaca] bg-[#7a1c1c]/40 border border-[#ef4444]/40 rounded-lg px-3 py-2">
                {errorMsg}
              </div>
            )}

            {/* Always-visible Character Selector (PJs only, works across Exportar, Estilo & Módulo) */}
            {playerOptions.length > 0 && (
              <div className="bg-[#1b130d]/90 border border-[#8b6914]/40 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[9.5px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Personaje (PJ)</label>
                  {hasCharOverride && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#d4a84b]/20 text-[#f2e0b6] border border-[#d4a84b]/40">Diseño propio</span>
                  )}
                </div>
                <select
                  value={activeCreature?.id || ''}
                  onChange={e => setSelectedId(e.target.value)}
                  className="w-full bg-[#2c1d11] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                >
                  {playerOptions.map(c => {
                    const hasOwn = Boolean(charOverridesMap?.[c.id] && Object.keys(charOverridesMap[c.id]).length > 0);
                    return (
                      <option key={c.id} value={c.id}>
                        {hasOwn ? '★ ' : ''}{c.name}{c.characterClass ? ` — ${c.characterClass} Nv.${c.characterLevel || 1}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {/* Sidebar Tabs: Exportación | Estilo | Módulo */}
            <div className="grid grid-cols-3 gap-1 bg-[#140d08] p-1 rounded-lg border border-[#8b6914]/30">
              <button
                type="button"
                onClick={() => setSidebarTab('export')}
                className={`py-1.5 rounded-md text-[10.5px] font-bold font-cinzel transition-colors ${sidebarTab === 'export' ? 'bg-[#3d2917] text-[#f2e0b6] border border-[#8b6914]/50' : 'text-[#a08060] hover:text-[#f2e0b6]'}`}
              >
                Exportar
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('style')}
                className={`py-1.5 rounded-md text-[10.5px] font-bold font-cinzel transition-colors ${sidebarTab === 'style' ? 'bg-[#3d2917] text-[#f2e0b6] border border-[#8b6914]/50' : 'text-[#a08060] hover:text-[#f2e0b6]'}`}
              >
                Estilo
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('module')}
                className={`py-1.5 rounded-md text-[10.5px] font-bold font-cinzel transition-colors ${sidebarTab === 'module' ? 'bg-[#3d2917] text-[#f2e0b6] border border-[#8b6914]/50' : 'text-[#a08060] hover:text-[#f2e0b6]'}`}
              >
                Módulo
              </button>
            </div>

            {sidebarTab === 'export' ? (
              <>
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Modo rápido</div>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#120c08] p-1 rounded-lg border border-[#8b6914]/25">
                    <button
                      type="button"
                      onClick={() => {
                        setTheme('parchment');
                        if (paperStyle === 'bw') updateBranding({ paperStyle: 'parchment' });
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${theme !== 'bw' ? 'bg-[#d4a84b] text-[#1f1710]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}
                    >
                      Color / Papel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTheme('bw');
                        updateBranding({ paperStyle: 'bw' });
                      }}
                      className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${theme === 'bw' ? 'bg-[#f5f5f5] text-[#111]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}
                    >
                      Tinta ligera
                    </button>
                  </div>
                </div>

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Páginas y contenido</div>
                  <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                    <span>Retrato en escudo</span>
                    <input type="checkbox" checked={includePortrait} onChange={e => setIncludePortrait(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                  </label>
                  <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                    <span>Imprimir texto de notas</span>
                    <input type="checkbox" checked={includeNotes} onChange={e => setIncludeNotes(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                  </label>
                  <div className="pt-1.5 border-t border-[#8b6914]/20 space-y-1.5">
                    <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#c9a96e]">Hojas adicionales</div>
                    {data.isCaster ? (
                      <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                        <span>Conjuros ({data.spells.length})</span>
                        <input type="checkbox" checked={includeSpells} onChange={e => setIncludeSpells(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                      </label>
                    ) : (
                      <div className="text-[10.5px] text-[#8a7054]">Conjuros omitidos (no es lanzador).</div>
                    )}
                    <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                      <span>Hoja de Equipo e Inventario</span>
                      <input type="checkbox" checked={includeEquipmentPage} onChange={e => setIncludeEquipmentPage(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                    </label>
                    <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                      <span>Hoja de Campaña / Núcleo</span>
                      <input type="checkbox" checked={includeCampaignPage} onChange={e => setIncludeCampaignPage(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                    </label>
                    <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                      <span>Hoja de Notas (rayada)</span>
                      <input type="checkbox" checked={includeNotesPage} onChange={e => setIncludeNotesPage(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                    </label>
                  </div>
                </div>
              </>
            ) : sidebarTab === 'style' ? (
              /* Sheet Paper & Border Style Customization Tab */
              <div className="space-y-3">
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Tamaño de papel</div>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#120c08] p-1 rounded-lg border border-[#8b6914]/25">
                    {SHEET_PAGE_SIZES.map(sz => (
                      <button
                        key={sz.id}
                        type="button"
                        onClick={() => updateBranding({ pageSize: sz.id })}
                        className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${pageSize === sz.id ? 'bg-[#d4a84b] text-[#1f1710]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}
                        title={sz.desc}
                      >
                        {sz.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Tipo de hoja</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SHEET_PAPER_STYLES.map(p => {
                      const active = paperStyle === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            updateBranding({ paperStyle: p.id });
                            setTheme(p.id === 'bw' ? 'bw' : 'parchment');
                          }}
                          className={`text-left rounded-lg p-1.5 border transition-all ${active ? 'border-[#d4a84b] bg-[#3d2917] shadow-md' : 'border-[#8b6914]/30 bg-[#140e09] hover:border-[#8b6914]/65'}`}
                          title={p.desc}
                        >
                          <div
                            className="h-7 w-full rounded border mb-1 flex items-center justify-center text-[9px] font-cinzel font-bold tracking-wider"
                            style={{ background: p.swatch, color: p.ink, borderColor: 'rgba(43,26,12,0.35)' }}
                          >
                            Aa
                          </div>
                          <div className="text-[10px] font-bold text-[#f2e0b6] leading-tight truncate">{p.label}</div>
                          <div className="text-[8.5px] text-[#a08060] leading-tight truncate">{p.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Tipo de borde</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SHEET_BORDER_STYLES.map(b => {
                      const active = borderStyle === b.id;
                      const previewClass =
                        b.id === 'none' ? '' :
                        b.id === 'minimal' ? 'border border-[#c9a96e]' :
                        b.id === 'triple' ? 'border-2 border-[#e2c27f] outline outline-1 outline-[#8b6914] -outline-offset-[3px]' :
                        b.id === 'ornate' ? 'border border-[#e2c27f] outline outline-1 outline-[#8b6914]/70 -outline-offset-[3px]' :
                        b.id === 'filigree' ? 'border border-dashed border-[#e2c27f] outline outline-1 outline-[#8b6914] -outline-offset-[3px]' :
                        'border-[1.5px] border-[#e2c27f] outline outline-1 outline-[#8b6914]/60 -outline-offset-[3px]';
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => updateBranding({ borderStyle: b.id })}
                          className={`text-left rounded-lg p-1.5 border transition-all ${active ? 'border-[#d4a84b] bg-[#3d2917] shadow-md' : 'border-[#8b6914]/30 bg-[#140e09] hover:border-[#8b6914]/65'}`}
                          title={b.desc}
                        >
                          <div className="h-7 w-full rounded bg-[#231910] p-1 flex items-center justify-center mb-1">
                            <div className={`w-full h-full rounded-[2px] flex items-center justify-center ${previewClass}`}>
                              {b.id === 'ornate' && <span className="text-[9px] text-[#e2c27f] leading-none">✦</span>}
                              {b.id === 'filigree' && <span className="text-[8px] text-[#e2c27f] leading-none">◆</span>}
                            </div>
                          </div>
                          <div className="text-[10px] font-bold text-[#f2e0b6] leading-tight truncate">{b.label}</div>
                          <div className="text-[8.5px] text-[#a08060] leading-tight truncate">{b.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Module / Branding Customization Tab */
              <div className="space-y-3">
                {/* Per-character vs Global Campaign scope selector */}
                <div className="bg-[#1b130d]/90 border border-[#8b6914]/40 rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Aplicar cambios a:</span>
                    {hasCharOverride && (
                      <button
                        type="button"
                        onClick={resetCharOverrides}
                        className="text-[9px] text-[#fca5a5] hover:underline"
                        title="Eliminar imágenes y ajustes propios de este personaje y volver a los de campaña"
                      >
                        Usar global
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-[#120c08] p-1 rounded-lg border border-[#8b6914]/25">
                    <button
                      type="button"
                      onClick={() => setEditScope('char')}
                      className={`py-1 px-1.5 rounded text-[10px] font-bold truncate transition-colors ${editScope === 'char' ? 'bg-[#d4a84b] text-[#1f1710]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}
                      title={`Los emblemas, icono central, progreso y notas se guardan solo para ${data.name}`}
                    >
                      Solo {data.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditScope('global')}
                      className={`py-1 px-1.5 rounded text-[10px] font-bold transition-colors ${editScope === 'global' ? 'bg-[#d4a84b] text-[#1f1710]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}
                      title="Los cambios se comparten como base para toda la campaña"
                    >
                      Toda campaña
                    </button>
                  </div>
                </div>

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Encabezado del Módulo</div>
                  <input
                    type="text"
                    value={branding.campaignTitle}
                    onChange={e => updateBranding({ campaignTitle: e.target.value })}
                    placeholder="Ej. Academia de Stonehill"
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                  />
                  <input
                    type="text"
                    value={branding.motto}
                    onChange={e => updateBranding({ motto: e.target.value })}
                    placeholder="Lema: Conocimiento. Disciplina. Honor."
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none focus:border-[#d4a84b]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={branding.bannerLabel}
                      onChange={e => updateBranding({ bannerLabel: e.target.value })}
                      placeholder="Casa / Facción"
                      className="bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={branding.bannerValue}
                      onChange={e => updateBranding({ bannerValue: e.target.value })}
                      placeholder="Valor..."
                      className="bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Emblema especial (opcional)</div>
                    <label className="flex items-center gap-1 text-[10.5px] text-[#f2e0b6] cursor-pointer">
                      <input type="checkbox" checked={Boolean(branding.showEmblem)} onChange={e => updateBranding({ showEmblem: e.target.checked })} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                      <span>Mostrar</span>
                    </label>
                  </div>
                  {branding.showEmblem && (
                    <>
                      <input
                        type="text"
                        value={branding.emblemLabel}
                        onChange={e => updateBranding({ emblemLabel: e.target.value })}
                        placeholder="Etiqueta (ej. Emblema, Sello)"
                        className="w-full bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#8a6d50] focus:outline-none"
                      />
                      <input ref={emblemFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={e => { readImageFile(e.target.files?.[0], url => updateBranding({ emblemUrl: url })); e.target.value = ''; }} />
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => emblemFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                          {branding.emblemUrl ? 'Cambiar emblema' : 'Subir icono especial'}
                        </button>
                        {branding.emblemUrl && (
                          <button type="button" onClick={() => updateBranding({ emblemUrl: '' })} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {/* Crest logo & Watermark */}
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Escudo y Marca de Agua</div>
                  <input ref={logoFileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { readImageFile(e.target.files?.[0], url => updateBranding({ logoUrl: url })); e.target.value = ''; }} />
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => logoFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                      {branding.logoUrl ? 'Cambiar escudo' : 'Subir escudo'}
                    </button>
                    {branding.logoUrl && (
                      <button type="button" onClick={() => updateBranding({ logoUrl: '' })} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                    )}
                  </div>

                  <input ref={watermarkFileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { readImageFile(e.target.files?.[0], url => updateBranding({ watermarkUrl: url })); e.target.value = ''; }} />
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => watermarkFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                      {branding.watermarkUrl ? 'Cambiar marca de agua' : 'Subir marca de agua'}
                    </button>
                    {branding.watermarkUrl && (
                      <button type="button" onClick={() => updateBranding({ watermarkUrl: '' })} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                    )}
                  </div>

                  <input ref={colophonFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={e => { readImageFile(e.target.files?.[0], url => updateBranding({ bottomOrnamentUrl: url })); e.target.value = ''; }} />
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => colophonFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                      {branding.bottomOrnamentUrl ? 'Cambiar adorno inferior' : 'Adorno inferior'}
                    </button>
                    {branding.bottomOrnamentUrl && (
                      <button type="button" onClick={() => updateBranding({ bottomOrnamentUrl: '' })} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                    )}
                  </div>

                  {branding.watermarkUrl && (
                    <div className="space-y-2 pt-1.5 border-t border-[#8b6914]/20">
                      {/* Quick framing presets */}
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { lbl: 'Izq', x: 18, y: 52 },
                          { lbl: 'Arr', x: 50, y: 26 },
                          { lbl: 'Cen', x: 50, y: 54 },
                          { lbl: 'Abj', x: 50, y: 80 },
                          { lbl: 'Der', x: 82, y: 52 },
                        ].map(p => (
                          <button
                            key={p.lbl}
                            type="button"
                            onClick={() => updateBranding({ watermarkX: p.x, watermarkY: p.y })}
                            className="py-1 rounded bg-[#2c1d11] hover:bg-[#422c19] border border-[#8b6914]/35 text-[9.5px] font-bold text-[#e2c27f]"
                            title={`Encuadrar: ${p.lbl}`}
                          >
                            {p.lbl}
                          </button>
                        ))}
                      </div>

                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-[#c9a96e]"><span>Transparencia</span><span>{Math.round((Number(branding.watermarkOpacity) || 0.16) * 100)}%</span></div>
                        <input type="range" min="0.04" max="0.65" step="0.02" value={branding.watermarkOpacity ?? 0.16} onChange={e => updateBranding({ watermarkOpacity: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                      </label>

                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[10px] text-[#c9a96e]"><span>Tamaño / Zoom</span><span>{Math.round((Number(branding.watermarkScale) || 0.78) * 100)}%</span></div>
                        <input type="range" min="0.25" max="1.5" step="0.05" value={branding.watermarkScale ?? 0.78} onChange={e => updateBranding({ watermarkScale: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[9.5px] text-[#c9a96e]"><span>Pos. X</span><span>{branding.watermarkX ?? 50}%</span></div>
                          <input type="range" min="0" max="100" step="1" value={branding.watermarkX ?? 50} onChange={e => updateBranding({ watermarkX: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                        </label>
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[9.5px] text-[#c9a96e]"><span>Pos. Y</span><span>{branding.watermarkY ?? 54}%</span></div>
                          <input type="range" min="0" max="100" step="1" value={branding.watermarkY ?? 54} onChange={e => updateBranding({ watermarkY: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <label className="flex items-center gap-1.5 text-[10.5px] text-[#f2e0b6] cursor-pointer">
                          <input type="checkbox" checked={branding.watermarkRemoveBg !== false} onChange={e => updateBranding({ watermarkRemoveBg: e.target.checked })} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                          <span>Quitar fondo</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[10.5px] text-[#f2e0b6] cursor-pointer">
                          <input type="checkbox" checked={branding.watermarkMonochrome !== false} onChange={e => updateBranding({ watermarkMonochrome: e.target.checked })} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                          <span>Tinta sepia</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Custom Module Progress Block & Campaign Sheet Titles */}
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Hoja de Campaña / Núcleo</div>
                  <input
                    type="text"
                    value={branding.campaignPageSubtitle ?? ''}
                    onChange={e => updateBranding({ campaignPageSubtitle: e.target.value })}
                    placeholder="Subtítulo (ej. Portador del Emblema...)"
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2.5 py-1 text-xs text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none"
                  />
                  <input ref={campIconFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={e => { readImageFile(e.target.files?.[0], url => updateBranding({ campaignCenterIconUrl: url })); e.target.value = ''; }} />
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => campIconFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                      {branding.campaignCenterIconUrl ? 'Cambiar icono central' : 'Subir icono central'}
                    </button>
                    {branding.campaignCenterIconUrl && (
                      <button type="button" onClick={() => updateBranding({ campaignCenterIconUrl: '' })} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                    )}
                  </div>
                  {(branding.campaignCenterIconUrl || branding.emblemUrl) && (
                    <div className="space-y-1.5 p-2 rounded-lg bg-[#120c08]/75 border border-[#8b6914]/25">
                      <div className="flex items-center justify-between text-[9.5px] font-bold text-[#c9a96e]">
                        <span>Encuadre del medallón</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!includeCampaignPage) {
                                pendingScrollSelectorRef.current = '.camp-page';
                                setIncludeCampaignPage(true);
                              } else {
                                scrollPreviewTo('.camp-page');
                              }
                            }}
                            className="text-[9px] text-[#f2e0b6] hover:text-[#e2c27f] hover:underline"
                            title="Ir a la Hoja de Campaña en la vista previa"
                          >
                            Ver hoja
                          </button>
                          <button
                            type="button"
                            onClick={() => updateBranding({ campaignIconScale: 1.15, campaignIconX: 50, campaignIconY: 50 })}
                            className="text-[9px] text-[#e2c27f] hover:underline"
                          >
                            Centrar
                          </button>
                        </div>
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-[9.5px] text-[#c9a96e]"><span>Zoom</span><span>{Math.round((Number(branding.campaignIconScale) || 1.15) * 100)}%</span></div>
                        <input type="range" min="0.5" max="2.5" step="0.05" value={branding.campaignIconScale ?? 1.15} onChange={e => updateBranding({ campaignIconScale: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[9.5px] text-[#c9a96e]"><span>Pos. X</span><span>{branding.campaignIconX ?? 50}%</span></div>
                          <input type="range" min="0" max="100" step="1" value={branding.campaignIconX ?? 50} onChange={e => updateBranding({ campaignIconX: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                        </label>
                        <label className="block space-y-0.5">
                          <div className="flex justify-between text-[9.5px] text-[#c9a96e]"><span>Pos. Y</span><span>{branding.campaignIconY ?? 50}%</span></div>
                          <input type="range" min="0" max="100" step="1" value={branding.campaignIconY ?? 50} onChange={e => updateBranding({ campaignIconY: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                        </label>
                      </div>
                      <label className="flex items-center gap-1.5 text-[10px] text-[#f2e0b6] cursor-pointer pt-0.5">
                        <input type="checkbox" checked={Boolean(branding.campaignIconRemoveBg)} onChange={e => updateBranding({ campaignIconRemoveBg: e.target.checked })} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                        <span>Mezclar con papel (quitar fondo claro)</span>
                      </label>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <input type="text" value={branding.campaignLeftTopTitle ?? ''} onChange={e => updateBranding({ campaignLeftTopTitle: e.target.value })} placeholder="Izq. arriba" title="Título panel izquierdo superior" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignRightTopTitle ?? ''} onChange={e => updateBranding({ campaignRightTopTitle: e.target.value })} placeholder="Der. arriba" title="Título panel derecho superior (ej. Afinidad y Resonancia)" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignLeftBottomTitle ?? ''} onChange={e => updateBranding({ campaignLeftBottomTitle: e.target.value })} placeholder="Izq. abajo" title="Título panel izquierdo inferior" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignRightBottomTitle ?? ''} onChange={e => updateBranding({ campaignRightBottomTitle: e.target.value })} placeholder="Der. abajo" title="Título panel derecho inferior" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignArtsTitle ?? ''} onChange={e => updateBranding({ campaignArtsTitle: e.target.value })} placeholder="5 círculos" title="Título de la franja de 5 círculos" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignBondTitle ?? ''} onChange={e => updateBranding({ campaignBondTitle: e.target.value })} placeholder="Vínculo" title="Título de la franja de vínculo" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignMilestonesTitle ?? ''} onChange={e => updateBranding({ campaignMilestonesTitle: e.target.value })} placeholder="Hitos" title="Título de hitos de desarrollo" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                    <input type="text" value={branding.campaignNotesTitle ?? ''} onChange={e => updateBranding({ campaignNotesTitle: e.target.value })} placeholder="Notas" title="Título de notas de campaña" className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[10px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none" />
                  </div>
                  <div className="pt-1 border-t border-[#8b6914]/20 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#c9a96e]">Hitos / Técnicas (hasta 5)</span>
                      <label className="flex items-center gap-1 text-[9.5px] text-[#c9a96e]">
                        <span>Escala</span>
                        <select
                          value={parseInt(branding.campaignDefaultMax, 10) || 5}
                          onChange={e => updateBranding({ campaignDefaultMax: Number(e.target.value) })}
                          className="bg-[#2c1d11] border border-[#8b6914]/35 rounded px-1 py-0.5 text-[10px] text-[#f2e0b6]"
                          title="Cantidad máxima de estrellas / progreso"
                        >
                          {[3, 4, 5, 6, 8, 10].map(m => <option key={m} value={m}>/{m}</option>)}
                        </select>
                      </label>
                    </div>
                    {[0, 1, 2, 3, 4].map(idx => {
                      const defaultMax = parseInt(branding.campaignDefaultMax, 10) || 5;
                      const row = branding.moduleRows?.[idx] || { label: '', progress: 0 };
                      const rowMax = parseInt(row.maxProgress, 10) || defaultMax;
                      const clampedProg = Math.min(rowMax, parseInt(row.progress, 10) || 0);
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={row.label}
                            onChange={e => updateModuleRow(idx, 'label', e.target.value)}
                            placeholder={`Hito / Técnica ${idx + 1}...`}
                            className="flex-1 min-w-0 bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none"
                          />
                          <select
                            value={clampedProg}
                            onChange={e => updateModuleRow(idx, 'progress', Number(e.target.value))}
                            className="w-13 bg-[#2c1d11] border border-[#8b6914]/35 rounded px-1 py-1 text-[11px] text-[#f2e0b6]"
                            title={`Progreso (0 a ${rowMax})`}
                          >
                            {Array.from({ length: rowMax + 1 }, (_, n) => <option key={n} value={n}>{n}/{rowMax}</option>)}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                  <textarea
                    value={branding.moduleNotes}
                    onChange={e => updateBranding({ moduleNotes: e.target.value })}
                    placeholder="Notas / observaciones de campaña..."
                    rows={2}
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none resize-none"
                  />
                </div>
              </div>
            )}

            <p className="text-[10px] text-[#9b8260] leading-relaxed">
              Imprimir: <strong>Guardar como PDF</strong>, <strong>{pageSize === 'a4' ? 'A4' : 'Carta (Letter)'}</strong>, márgenes <strong>Ninguno</strong> y activa <strong>Gráficos de fondo</strong>.
            </p>
          </aside>

          {/* Preview area */}
          <div className="flex-1 min-h-0 flex flex-col bg-[#1a140f]">
            <div className="flex items-center justify-between px-3 py-1.5 bg-[#221912] border-b border-[#8b6914]/25 text-[11px] text-[#c9a96e]">
              <span className="font-cinzel font-bold">Vista previa {pageSize === 'a4' ? 'A4' : 'Carta'}</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setZoom(z => Math.max(0.4, Number((z - 0.1).toFixed(2))))} className="w-6 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 flex items-center justify-center text-[#f2e0b6]" title="Alejar"><i className="ph-bold ph-minus text-xs"></i></button>
                <span className="font-mono w-11 text-center">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom(z => Math.min(1.3, Number((z + 0.1).toFixed(2))))} className="w-6 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 flex items-center justify-center text-[#f2e0b6]" title="Acercar"><i className="ph-bold ph-plus text-xs"></i></button>
                <button type="button" onClick={() => setZoom(0.72)} className="px-2 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 text-[10px] font-bold text-[#f2e0b6]">Ajustar</button>
              </div>
            </div>
            <iframe ref={iframeRef} onLoad={handleIframeLoad} title={`Vista previa ${escapeHtml(data.name)}`} srcDoc={previewSrcDoc} className="flex-1 w-full border-0" />
          </div>
        </div>
      </div>
    </div>
  );
}

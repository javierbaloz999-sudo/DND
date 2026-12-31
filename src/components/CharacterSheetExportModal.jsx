import { useState, useMemo, useRef } from 'react';
import {
  extractSheetData,
  buildCharacterSheetPagesHtml,
  openCharacterSheetPrintWindow,
  CHARACTER_SHEET_CSS,
  SHEET_FONTS_LINK,
  loadSheetBranding,
  saveSheetBranding,
  loadSheetTemplates,
  saveSheetTemplate,
  templateKeyForClass,
  SPELLS_TEMPLATE_KEY,
  escapeHtml,
} from '../utils/characterSheetExport.js';

export default function CharacterSheetExportModal({ creature, creatures = null, onClose }) {
  const [selectedId, setSelectedId] = useState(creature?.id || creatures?.[0]?.id || null);
  const activeCreature = useMemo(() => {
    if (Array.isArray(creatures) && creatures.length > 0 && selectedId) {
      return creatures.find(c => c.id === selectedId) || creature || creatures[0];
    }
    return creature || (Array.isArray(creatures) ? creatures[0] : null);
  }, [creature, creatures, selectedId]);

  const data = useMemo(() => extractSheetData(activeCreature), [activeCreature]);
  const classKey = templateKeyForClass(data.characterClass);
  const partyList = useMemo(
    () => (Array.isArray(creatures) ? creatures.filter(c => c.type === 'player') : []),
    [creatures]
  );

  const [sidebarTab, setSidebarTab] = useState('export'); // 'export' | 'module'
  const [branding, setBranding] = useState(() => loadSheetBranding());
  const [theme, setTheme] = useState('parchment'); // 'parchment' | 'bw'
  const [templates, setTemplates] = useState(() => loadSheetTemplates());
  const [useCustomBg, setUseCustomBg] = useState(() => Boolean(loadSheetTemplates()[classKey]));
  const [includeSpells, setIncludeSpells] = useState(true);
  const [includeEquipmentPage, setIncludeEquipmentPage] = useState(false);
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

  const updateBranding = (patch) => {
    setBranding(prev => {
      const next = { ...prev, ...patch };
      try { saveSheetBranding(next); } catch { /* ignore quota */ }
      return next;
    });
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
      includeSpells: data.isCaster && includeSpells,
      includeEquipmentPage,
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
    body { background: #1a140f; }
    .sheets-wrap { padding: 14px 0 28px; gap: 16px; }
    .sheet-page { zoom: ${zoom}; }
  </style>
</head>
<body>
  <div class="sheets-wrap">${pagesHtml}</div>
</body>
</html>`;
  }, [activeCreature, theme, data.isCaster, includeSpells, includeEquipmentPage, includeNotesPage, includePortrait, includeEquipment, includeNotes, customMainUrl, customSpellsUrl, overlayOpacity, branding, zoom]);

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
      includeSpells,
      includeEquipmentPage,
      includeNotesPage,
      includePortrait,
      includeEquipment,
      includeNotes,
      customBgUrl: customMainUrl,
      customSpellsBgUrl: customSpellsUrl,
      overlayOpacity,
      branding,
    });
    if (!res.ok) setErrorMsg(res.error || 'No se pudo abrir la ventana de impresión.');
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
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

            {/* Sidebar Tabs: Exportación | Módulo */}
            <div className="grid grid-cols-2 gap-1 bg-[#140d08] p-1 rounded-lg border border-[#8b6914]/30">
              <button
                type="button"
                onClick={() => setSidebarTab('export')}
                className={`py-1.5 rounded-md text-[11px] font-bold font-cinzel transition-colors ${sidebarTab === 'export' ? 'bg-[#3d2917] text-[#f2e0b6] border border-[#8b6914]/50' : 'text-[#a08060] hover:text-[#f2e0b6]'}`}
              >
                Exportación
              </button>
              <button
                type="button"
                onClick={() => setSidebarTab('module')}
                className={`py-1.5 rounded-md text-[11px] font-bold font-cinzel transition-colors ${sidebarTab === 'module' ? 'bg-[#3d2917] text-[#f2e0b6] border border-[#8b6914]/50' : 'text-[#a08060] hover:text-[#f2e0b6]'}`}
              >
                Módulo / Marca
              </button>
            </div>

            {sidebarTab === 'export' ? (
              <>
                {Array.isArray(creatures) && creatures.length > 1 && (
                  <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-1.5">
                    <label className="block text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Personaje</label>
                    <select
                      value={activeCreature?.id || ''}
                      onChange={e => setSelectedId(e.target.value)}
                      className="w-full bg-[#2c1d11] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                    >
                      {creatures.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.characterClass ? ` — ${c.characterClass} Nv.${c.characterLevel || 1}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Modo de impresión</div>
                  <div className="grid grid-cols-2 gap-1.5 bg-[#120c08] p-1 rounded-lg border border-[#8b6914]/25">
                    <button type="button" onClick={() => setTheme('parchment')} className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${theme === 'parchment' ? 'bg-[#d4a84b] text-[#1f1710]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}>Pergamino</button>
                    <button type="button" onClick={() => setTheme('bw')} className={`py-1.5 px-2 rounded-md text-[11px] font-bold transition-colors ${theme === 'bw' ? 'bg-[#f5f5f5] text-[#111]' : 'text-[#c9a96e] hover:text-[#f2e0b6]'}`}>Tinta ligera</button>
                  </div>
                </div>

                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Páginas y contenido</div>
                  <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                    <span>Retrato en escudo</span>
                    <input type="checkbox" checked={includePortrait} onChange={e => setIncludePortrait(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                  </label>
                  <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                    <span>Equipo y monedas (en hoja 1)</span>
                    <input type="checkbox" checked={includeEquipment} onChange={e => setIncludeEquipment(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                  </label>
                  <label className="flex items-center justify-between text-xs text-[#f2e0b6] cursor-pointer">
                    <span>Notas (en hoja 1 / página notas)</span>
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
                      <span>Hoja de Notas (rayada)</span>
                      <input type="checkbox" checked={includeNotesPage} onChange={e => setIncludeNotesPage(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5 cursor-pointer" />
                    </label>
                  </div>
                </div>

                {theme === 'parchment' && (
                  <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Fondo plantilla</span>
                      <label className="flex items-center gap-1 text-[10.5px] text-[#f2e0b6] cursor-pointer">
                        <input type="checkbox" checked={useCustomBg} onChange={e => setUseCustomBg(e.target.checked)} className="accent-[#d4a84b] w-3.5 h-3.5" />
                        <span>Usar</span>
                      </label>
                    </div>
                    <input ref={mainFileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { handleUploadTemplate(classKey, e.target.files?.[0]); e.target.value = ''; }} />
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => mainFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                        {templates[classKey] ? 'Cambiar fondo' : `Subir fondo`}
                      </button>
                      {templates[classKey] && (
                        <button type="button" onClick={() => handleClearTemplate(classKey)} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                      )}
                    </div>
                    {data.isCaster && (
                      <>
                        <input ref={spellsFileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { handleUploadTemplate(SPELLS_TEMPLATE_KEY, e.target.files?.[0]); e.target.value = ''; }} />
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => spellsFileRef.current?.click()} className="flex-1 py-1.5 px-2 rounded-lg bg-[#3b2a1c] hover:bg-[#4e3724] border border-[#8b6914]/45 text-[#f2e0b6] text-[10.5px] font-bold">
                            {templates[SPELLS_TEMPLATE_KEY] ? 'Cambiar conjuros' : 'Fondo conjuros'}
                          </button>
                          {templates[SPELLS_TEMPLATE_KEY] && (
                            <button type="button" onClick={() => handleClearTemplate(SPELLS_TEMPLATE_KEY)} className="py-1.5 px-2 rounded-lg bg-[#7a1c1c]/30 border border-[#ef4444]/40 text-[#fecaca] text-[11px]"><i className="ph-bold ph-trash"></i></button>
                          )}
                        </div>
                      </>
                    )}
                    {useCustomBg && (customMainUrl || customSpellsUrl) && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[10px] text-[#c9a96e]"><span>Opacidad</span><span>{Math.round(overlayOpacity * 100)}%</span></div>
                        <input type="range" min="0.2" max="1" step="0.05" value={overlayOpacity} onChange={e => setOverlayOpacity(Number(e.target.value))} className="w-full accent-[#d4a84b]" />
                      </label>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* Module / Branding Customization Tab */
              <div className="space-y-3">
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
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[#c9a96e]"><span>Opacidad marca de agua</span><span>{Math.round((Number(branding.watermarkOpacity) || 0.14) * 100)}%</span></div>
                      <input type="range" min="0.04" max="0.45" step="0.02" value={branding.watermarkOpacity} onChange={e => updateBranding({ watermarkOpacity: Number(e.target.value) })} className="w-full accent-[#d4a84b]" />
                    </label>
                  )}
                </div>

                {/* Custom Module Progress Block */}
                <div className="bg-[#1b130d]/80 border border-[#8b6914]/30 rounded-xl p-3 space-y-2">
                  <div className="text-[10px] font-cinzel font-bold text-[#e2c27f] uppercase tracking-wider">Bloque del Módulo (abajo der.)</div>
                  <input
                    type="text"
                    value={branding.moduleBlockTitle}
                    onChange={e => updateBranding({ moduleBlockTitle: e.target.value })}
                    placeholder="Ej. Formación en Stonehill"
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/40 rounded-lg px-2.5 py-1 text-xs text-[#f2e0b6] focus:outline-none"
                  />
                  {[0, 1, 2, 3].map(idx => {
                    const row = branding.moduleRows?.[idx] || { label: '', progress: 0 };
                    return (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={row.label}
                          onChange={e => updateModuleRow(idx, 'label', e.target.value)}
                          placeholder={`Área ${idx + 1}...`}
                          className="flex-1 min-w-0 bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none"
                        />
                        <select
                          value={row.progress || 0}
                          onChange={e => updateModuleRow(idx, 'progress', Number(e.target.value))}
                          className="w-12 bg-[#2c1d11] border border-[#8b6914]/35 rounded px-1 py-1 text-[11px] text-[#f2e0b6]"
                          title="Progreso (0 a 5 rombos)"
                        >
                          {[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}/5</option>)}
                        </select>
                      </div>
                    );
                  })}
                  <textarea
                    value={branding.moduleNotes}
                    onChange={e => updateBranding({ moduleNotes: e.target.value })}
                    placeholder="Observaciones del módulo..."
                    rows={2}
                    className="w-full bg-[#2c1d11] border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#f2e0b6] placeholder-[#7a6042] focus:outline-none resize-none"
                  />
                </div>
              </div>
            )}

            <p className="text-[10px] text-[#9b8260] leading-relaxed">
              Imprimir: <strong>Guardar como PDF</strong>, <strong>A4</strong>, márgenes <strong>Ninguno</strong> y activa <strong>Gráficos de fondo</strong>.
            </p>
          </aside>

          {/* Preview area */}
          <div className="flex-1 min-h-0 flex flex-col bg-[#1a140f]">
            <div className="flex items-center justify-between px-3 py-1.5 bg-[#221912] border-b border-[#8b6914]/25 text-[11px] text-[#c9a96e]">
              <span className="font-cinzel font-bold">Vista previa A4</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setZoom(z => Math.max(0.4, Number((z - 0.1).toFixed(2))))} className="w-6 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 flex items-center justify-center text-[#f2e0b6]" title="Alejar"><i className="ph-bold ph-minus text-xs"></i></button>
                <span className="font-mono w-11 text-center">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom(z => Math.min(1.3, Number((z + 0.1).toFixed(2))))} className="w-6 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 flex items-center justify-center text-[#f2e0b6]" title="Acercar"><i className="ph-bold ph-plus text-xs"></i></button>
                <button type="button" onClick={() => setZoom(0.72)} className="px-2 h-6 rounded bg-[#332519] hover:bg-[#493524] border border-[#8b6914]/35 text-[10px] font-bold text-[#f2e0b6]">Ajustar</button>
              </div>
            </div>
            <iframe title={`Vista previa ${escapeHtml(data.name)}`} srcDoc={previewSrcDoc} className="flex-1 w-full border-0" />
          </div>
        </div>
      </div>
    </div>
  );
}

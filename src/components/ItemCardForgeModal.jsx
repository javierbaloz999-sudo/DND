import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import ItemCardPreview from './ItemCardPreview.jsx';
import WeaponIcon from './WeaponIcon.jsx';
import {
  CARD_ITEM_KINDS,
  CARD_RARITIES,
  RARITY_BADGE_CLS,
  loadCardModules,
  saveItemCardToCompendium,
  saveItemCardToModule,
  getLastItemCardDest,
  loadAllSavedPrintableCards,
  deleteCustomItemCard,
  deleteItemCardFromModule,
} from '../utils/customCards.js';
import {
  saveWeaponToCompendium,
  saveWeaponToModule,
  getLastWeaponCompendiumDest,
} from '../utils/customWeapons.js';
import { exportCardAsPng, printCardsSheet } from '../utils/itemCardExport.js';
import {
  CARD_ART_ASPECTS,
  getCardArtAspectSpec,
  getCardArtFitZoom,
  loadImageFromFile,
  loadImageFromSrc,
  renderCardArtCanvas,
  exportCardArtDataUrl,
} from '../utils/tokenImage.js';

const MASTERIES = ['Partir', 'Rozar', 'Mellar', 'Empujar', 'Debilitar', 'Ralentizar', 'Derribar', 'Hostigar'];

function makeInitialCard(initial, defaultKind = 'wondrous') {
  const base = initial || {};
  const kind = base.itemKind || defaultKind;
  return {
    id: base.id || '',
    itemKind: kind,
    name: base.name || '',
    subtitle: base.subtitle || '',
    rarity: base.rarity || '',
    requiresAttunement: Boolean(base.requiresAttunement),
    attunementNote: base.attunementNote || '',
    cardImage: base.cardImage || '',
    imageAspect: ['16/7', '4/3', '1/1'].includes(base.imageAspect) ? base.imageAspect : '16/7',
    imageFrame: ['solid', 'none'].includes(base.imageFrame) ? base.imageFrame : 'soft',
    imagePosY: typeof base.imagePosY === 'number' ? base.imagePosY : 50,
    lore: base.lore || base.description || '',
    quote: base.quote || '',
    showCombatStats: base.showCombatStats !== false,
    currentLevel: Number.isFinite(Number(base.currentLevel)) ? Math.max(0, parseInt(base.currentLevel, 10)) : 0,
    printUnlockedOnly: Boolean(base.printUnlockedOnly),
    levels: Array.isArray(base.levels)
      ? base.levels.map((l, i) => ({
          id: l.id || `lv_${i}_${Date.now()}`,
          levelLabel: l.levelLabel || `Nivel ${i + 1}`,
          title: l.title || '',
          text: l.text || '',
        }))
      : [],
    charges: base.charges && Number(base.charges.max) > 0
      ? {
          max: Math.max(1, parseInt(base.charges.max, 10) || 1),
          current: Math.max(0, Math.min(parseInt(base.charges.max, 10) || 1, parseInt(base.charges.current ?? base.charges.max, 10) || 0)),
          recharge: base.charges.recharge || 'Al amanecer',
        }
      : null,
    description: base.description || '',
    traits: Array.isArray(base.traits)
      ? base.traits.map((t, i) => ({ id: t.id || `tr_${i}_${Date.now()}`, title: t.title || '', text: t.text || '' }))
      : [],
    dmg: base.dmg || '',
    hit: base.hit !== undefined && base.hit !== null ? String(base.hit) : '',
    magicBonus: parseInt(base.magicBonus, 10) || 0,
    hitStat: base.hitStat || '',
    hitProficient: typeof base.hitProficient === 'boolean' ? base.hitProficient : undefined,
    addModToDmg: base.addModToDmg !== false,
    extraAtk: parseInt(base.extraAtk, 10) || 0,
    extraDmg: parseInt(base.extraDmg, 10) || 0,
    range: base.range || '',
    category: base.category === 'ranged' ? 'ranged' : 'melee',
    proficiency: base.proficiency === 'simple' ? 'simple' : 'martial',
    mastery: base.mastery || '',
    hits: parseInt(base.hits, 10) || 0,
    value: base.value ?? 0,
    weight: base.weight ?? 0,
  };
}

function initActiveSections(cardObj) {
  return {
    magicMeta: cardObj.itemKind !== 'weapon' || Boolean(cardObj.rarity || cardObj.requiresAttunement || cardObj.subtitle?.trim()),
    artwork: Boolean(cardObj.cardImage),
    lore: Boolean(cardObj.lore?.trim()),
    levels: Array.isArray(cardObj.levels) && cardObj.levels.length > 0,
    traits: Array.isArray(cardObj.traits) && cardObj.traits.length > 0,
    charges: Boolean(cardObj.charges && Number(cardObj.charges.max) > 0),
    quote: Boolean(cardObj.quote?.trim()),
    weaponStats: cardObj.itemKind === 'weapon',
  };
}

export default function ItemCardForgeModal({
  initialCard = null,
  defaultKind = 'wondrous', // 'weapon' | 'wondrous'
  initialMode = 'edit',     // 'edit' | 'library' | 'printSheet'
  readOnly = false,
  applyLabel = 'Aplicar a la ficha',
  onApply = null,           // (cardData) => void
  onClose,
}) {
  const [mode, setMode] = useState(readOnly ? 'view' : initialMode);
  const [card, setCard] = useState(() => makeInitialCard(initialCard, defaultKind));
  const [sections, setSections] = useState(() => {
    const init = makeInitialCard(initialCard, defaultKind);
    const active = initActiveSections(init);
    // For brand-new non-weapon magic items, open Illustration & Lore by default;
    // for weapons, start clean with core weapon stats and opt-in special sections!
    if (!initialCard && init.itemKind !== 'weapon') {
      return { ...active, artwork: true, lore: true };
    }
    return active;
  });
  const [exportingPng, setExportingPng] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [modules, setModules] = useState(() => loadCardModules());

  // Save-to-folder drawer state
  const [saveDrawerOpen, setSaveDrawerOpen] = useState(false);
  const lastDest = (card.itemKind === 'weapon' ? getLastWeaponCompendiumDest() : getLastItemCardDest());
  const hasLastMod = lastDest?.scope === 'module' && modules.some(m => m.id === lastDest.moduleId);
  const [destScope, setDestScope] = useState(hasLastMod ? 'module' : (modules.length > 0 ? 'module' : 'general'));
  const [destModId, setDestModId] = useState(hasLastMod ? lastDest.moduleId : (modules[0]?.id || ''));
  const [creatingNewMod, setCreatingNewMod] = useState(modules.length === 0);
  const [newModName, setNewModName] = useState('');

  // Multi-card print sheet state
  const [savedGroups, setSavedGroups] = useState(() => loadAllSavedPrintableCards());
  const [selectedPrintKeys, setSelectedPrintKeys] = useState(() => new Set(['__current__']));
  const [printCols, setPrintCols] = useState(2);
  const [printCutMarks, setPrintCutMarks] = useState(true);

  const fileInputRef = useRef(null);
  const artCanvasRef = useRef(null);
  const artBoxRef = useRef(null);
  const artPanStartRef = useRef(null);
  const artSyncTimerRef = useRef(null);
  const artDirtyRef = useRef(false);

  // Interactive artwork framing state (same tools as TokenEditorModal + rotation, aspect & blur)
  const [artImgEl, setArtImgEl] = useState(null);
  const [artZoom, setArtZoom] = useState(1.0);
  const [artOffsetX, setArtOffsetX] = useState(0);
  const [artOffsetY, setArtOffsetY] = useState(0);
  const [artRotation, setArtRotation] = useState(0);
  const [artFlipX, setArtFlipX] = useState(false);
  const [artRemoveBg, setArtRemoveBg] = useState(false);
  const [artTolerance, setArtTolerance] = useState(34);
  const [artBgStyle, setArtBgStyle] = useState('blur'); // 'blur' | 'parchment' | 'dark'
  const [artPanning, setArtPanning] = useState(false);
  const [artDraggingFile, setArtDraggingFile] = useState(false);
  const artAspect = card.imageAspect || '16/7';
  const artSpec = getCardArtAspectSpec(artAspect);

  const initialSnapshotRef = useRef(null);
  if (initialSnapshotRef.current === null) {
    initialSnapshotRef.current = JSON.stringify(card);
  }
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const isDirty = !readOnly && JSON.stringify(card) !== initialSnapshotRef.current;

  const requestClose = () => {
    if (readOnly || !isDirty) {
      onClose();
      return;
    }
    setConfirmDiscardOpen(true);
  };

  const flashMsg = useCallback((ok, text) => {
    setStatusMsg({ ok, text });
    setTimeout(() => setStatusMsg(null), 3500);
  }, []);

  const loadArtFile = useCallback(async (file, successText = null) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      flashMsg(false, 'Selecciona una imagen válida (PNG, JPG o WebP).');
      return;
    }
    try {
      const { img } = await loadImageFromFile(file);
      artDirtyRef.current = true;
      setArtImgEl(img);
      setArtZoom(1.0);
      setArtOffsetX(0);
      setArtOffsetY(0);
      setArtRotation(0);
      setArtFlipX(false);
      setArtRemoveBg(false);
      setArtBgStyle('blur');
      const dataUrl = exportCardArtDataUrl(img, {
        aspect: artAspect,
        zoom: 1.0,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
        flipX: false,
        removeBg: false,
        tolerance: 34,
        bgStyle: 'blur',
      });
      setCard(c => ({ ...c, cardImage: dataUrl, imagePosY: 50 }));
      setSections(s => ({ ...s, artwork: true }));
      if (successText) flashMsg(true, successText);
    } catch (err) {
      flashMsg(false, err.message || 'No se pudo cargar la imagen.');
    }
  }, [flashMsg, artAspect]);

  // Load existing cardImage into the interactive framing canvas without marking dirty
  useEffect(() => {
    if (readOnly || !card.cardImage || artImgEl) return undefined;
    let active = true;
    loadImageFromSrc(card.cardImage)
      .then(img => {
        if (active) {
          artDirtyRef.current = false;
          setArtImgEl(img);
          setArtZoom(1.0);
          setArtOffsetX(0);
          setArtOffsetY(0);
          setArtRotation(0);
          setArtFlipX(false);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [readOnly, card.cardImage, artImgEl]);

  // Render interactive framing canvas + debounced sync into live card preview
  useEffect(() => {
    if (!artImgEl || !sections.artwork || mode !== 'edit') return undefined;
    const spec = getCardArtAspectSpec(artAspect);
    if (artCanvasRef.current) {
      renderCardArtCanvas(artCanvasRef.current, artImgEl, {
        aspect: artAspect,
        zoom: artZoom,
        offsetX: artOffsetX,
        offsetY: artOffsetY,
        rotation: artRotation,
        flipX: artFlipX,
        removeBg: artRemoveBg,
        tolerance: artTolerance,
        bgStyle: artBgStyle,
        width: spec.previewW,
        height: spec.previewH,
      });
    }
    if (!artDirtyRef.current) return undefined;
    clearTimeout(artSyncTimerRef.current);
    artSyncTimerRef.current = setTimeout(() => {
      const url = exportCardArtDataUrl(artImgEl, {
        aspect: artAspect,
        zoom: artZoom,
        offsetX: artOffsetX,
        offsetY: artOffsetY,
        rotation: artRotation,
        flipX: artFlipX,
        removeBg: artRemoveBg,
        tolerance: artTolerance,
        bgStyle: artBgStyle,
      });
      setCard(c => (c.cardImage === url ? c : { ...c, cardImage: url, imagePosY: 50 }));
    }, 100);
    return () => clearTimeout(artSyncTimerRef.current);
  }, [artImgEl, artAspect, artZoom, artOffsetX, artOffsetY, artRotation, artFlipX, artRemoveBg, artTolerance, artBgStyle, sections.artwork, mode]);

  // Mouse wheel zoom on the interactive artwork box
  useEffect(() => {
    const el = artBoxRef.current;
    if (!el || !artImgEl || !sections.artwork || mode !== 'edit') return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      artDirtyRef.current = true;
      setArtZoom(z => Math.max(0.35, Math.min(3.0, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [artImgEl, sections.artwork, mode]);

  const handleArtPointerDown = (e) => {
    if (!artImgEl) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setArtPanning(true);
    artPanStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: artOffsetX,
      oy: artOffsetY,
      w: e.currentTarget.clientWidth || 320,
      h: e.currentTarget.clientHeight || 140,
    };
  };

  const handleArtPointerMove = (e) => {
    if (!artPanning || !artPanStartRef.current) return;
    const { x, y, ox, oy, w, h } = artPanStartRef.current;
    const dx = (e.clientX - x) / (w * 0.5);
    const dy = (e.clientY - y) / (h * 0.5);
    artDirtyRef.current = true;
    setArtOffsetX(Math.max(-1.6, Math.min(1.6, ox + dx)));
    setArtOffsetY(Math.max(-1.6, Math.min(1.6, oy + dy)));
  };

  const handleArtPointerUp = () => {
    if (!artPanning) return;
    setArtPanning(false);
    artPanStartRef.current = null;
  };

  const handleFitFullArt = () => {
    if (!artImgEl) return;
    const fitZoom = getCardArtFitZoom(artImgEl, { aspect: artAspect, rotation: artRotation });
    artDirtyRef.current = true;
    setArtZoom(fitZoom);
    setArtOffsetX(0);
    setArtOffsetY(0);
    if (!artRemoveBg && artBgStyle === 'dark') {
      setArtBgStyle('blur');
    }
  };

  const handleStepRotation = (delta) => {
    artDirtyRef.current = true;
    setArtRotation(prev => {
      let next = prev + delta;
      while (next > 180) next -= 360;
      while (next < -180) next += 360;
      return next;
    });
  };

  const handleChangeAspect = (nextAspect) => {
    if (nextAspect === artAspect) return;
    if (artImgEl) artDirtyRef.current = true;
    setCard(c => ({ ...c, imageAspect: nextAspect }));
  };

  const getCommittedCard = () => {
    if (artImgEl && artDirtyRef.current) {
      clearTimeout(artSyncTimerRef.current);
      const freshUrl = exportCardArtDataUrl(artImgEl, {
        aspect: artAspect,
        zoom: artZoom,
        offsetX: artOffsetX,
        offsetY: artOffsetY,
        rotation: artRotation,
        flipX: artFlipX,
        removeBg: artRemoveBg,
        tolerance: artTolerance,
        bgStyle: artBgStyle,
      });
      return { ...card, cardImage: freshUrl, imagePosY: 50 };
    }
    return card;
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
        } else if (readOnly || !isDirty) {
          onClose();
        } else {
          setConfirmDiscardOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, readOnly, isDirty, confirmDiscardOpen]);

  // Support Ctrl+V pasting an image directly into the Forge
  useEffect(() => {
    if (readOnly || mode !== 'edit') return undefined;
    const onPaste = async (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const blob = it.getAsFile();
          if (blob) {
            e.preventDefault();
            loadArtFile(blob, 'Ilustración pegada del portapapeles.');
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [readOnly, mode, loadArtFile]);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) loadArtFile(file);
    e.target.value = '';
  };

  const toggleSection = (key) => {
    setSections(prev => {
      const nextOn = !prev[key];
      if (key === 'levels' && nextOn && card.levels.length === 0) {
        setCard(c => ({
          ...c,
          levels: [{ id: `lv_${Date.now()}`, levelLabel: 'Nivel 1', title: '', text: '' }],
          currentLevel: c.currentLevel || 1,
        }));
      }
      if (key === 'traits' && nextOn && card.traits.length === 0) {
        setCard(c => ({
          ...c,
          traits: [{ id: `tr_${Date.now()}`, title: '', text: '' }],
        }));
      }
      if (key === 'charges') {
        setCard(c => ({
          ...c,
          charges: nextOn ? (c.charges || { max: 3, current: 3, recharge: 'Al amanecer' }) : null,
        }));
      }
      if (key === 'quote' && !nextOn) {
        setCard(c => ({ ...c, quote: '' }));
      }
      if (key === 'artwork' && !nextOn) {
        setCard(c => ({ ...c, cardImage: '' }));
      }
      if (key === 'magicMeta' && !nextOn) {
        setCard(c => ({ ...c, rarity: '', requiresAttunement: false, attunementNote: '', subtitle: '' }));
      }
      return { ...prev, [key]: nextOn };
    });
  };

  const addLevel = () => {
    setCard(c => ({
      ...c,
      levels: [
        ...c.levels,
        {
          id: `lv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          levelLabel: `Nivel ${c.levels.length + 1}`,
          title: '',
          text: '',
        },
      ],
      currentLevel: c.currentLevel || 1,
    }));
  };

  const updateLevel = (id, field, value) => {
    setCard(c => ({
      ...c,
      levels: c.levels.map(l => (l.id === id ? { ...l, [field]: value } : l)),
    }));
  };

  const moveLevel = (idx, dir) => {
    setCard(c => {
      const target = idx + dir;
      if (target < 0 || target >= c.levels.length) return c;
      const copy = [...c.levels];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...c, levels: copy };
    });
  };

  const removeLevel = (id) => {
    setCard(c => {
      const next = c.levels.filter(l => l.id !== id);
      return {
        ...c,
        levels: next,
        currentLevel: next.length === 0 ? 0 : Math.min(c.currentLevel, next.length),
      };
    });
  };

  const addTrait = () => {
    setCard(c => ({
      ...c,
      traits: [
        ...c.traits,
        {
          id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: '',
          text: '',
        },
      ],
    }));
  };

  const updateTrait = (id, field, value) => {
    setCard(c => ({
      ...c,
      traits: c.traits.map(t => (t.id === id ? { ...t, [field]: value } : t)),
    }));
  };

  const moveTrait = (idx, dir) => {
    setCard(c => {
      const target = idx + dir;
      if (target < 0 || target >= c.traits.length) return c;
      const copy = [...c.traits];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...c, traits: copy };
    });
  };

  const removeTrait = (id) => {
    setCard(c => ({ ...c, traits: c.traits.filter(t => t.id !== id) }));
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    try {
      await exportCardAsPng(card);
      flashMsg(true, 'Carta descargada en PNG HD.');
    } catch (err) {
      flashMsg(false, err.message || 'No se pudo exportar la imagen PNG.');
    } finally {
      setExportingPng(false);
    }
  };

  const handlePrintSingle = () => {
    const ok = printCardsSheet([card], {
      columns: 1,
      showCutMarks: true,
      sheetTitle: card.name || 'Carta D&D 5e',
    });
    if (!ok) flashMsg(false, 'Permite ventanas emergentes para abrir la vista de impresión.');
  };

  const handleSaveToCompendiumOrModule = (e) => {
    e.preventDefault();
    if (!card.name.trim()) {
      flashMsg(false, 'Ponle un nombre a la carta antes de guardarla.');
      return;
    }
    const committed = getCommittedCard();
    const payload = {
      ...committed,
      description: committed.description?.trim() || committed.lore?.trim() || '',
    };
    const isWeapon = card.itemKind === 'weapon';

    if (destScope === 'module') {
      const targetId = creatingNewMod ? '' : destModId;
      const res = isWeapon
        ? saveWeaponToModule(payload, targetId, newModName)
        : saveItemCardToModule(payload, targetId, newModName);
      if (!res) {
        flashMsg(false, 'Elige o escribe el nombre de una carpeta de módulo.');
        return;
      }
      setModules(loadCardModules());
      setSavedGroups(loadAllSavedPrintableCards());
      setDestModId(res.moduleId);
      setCreatingNewMod(false);
      setNewModName('');
      setSaveDrawerOpen(false);
      flashMsg(true, `"${res.entry.name}" ${res.updated ? 'actualizada' : 'guardada'} en carpeta «${res.moduleName}»`);
    } else {
      const res = isWeapon
        ? saveWeaponToCompendium(payload)
        : saveItemCardToCompendium(payload);
      setSavedGroups(loadAllSavedPrintableCards());
      setSaveDrawerOpen(false);
      flashMsg(true, `"${res.entry.name}" ${res.updated ? 'actualizada' : 'guardada'} en Mis Propios`);
    }
  };

  const handleApplyToSheet = () => {
    if (!onApply) return;
    const committed = getCommittedCard();
    onApply({
      ...committed,
      name: committed.name.trim() || 'Sin nombre',
      description: committed.description?.trim() || committed.lore?.trim() || '',
    });
    onClose();
  };

  const openPrintSheetMode = () => {
    setSavedGroups(loadAllSavedPrintableCards());
    setMode('printSheet');
  };

  const openLibraryMode = () => {
    setSavedGroups(loadAllSavedPrintableCards());
    setMode('library');
  };

  const togglePrintKey = (key) => {
    setSelectedPrintKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllGroupForPrint = (group) => {
    setSelectedPrintKeys(prev => {
      const next = new Set(prev);
      const keys = group.cards.map((c, i) => `${group.id}::${c.id || c.name}::${i}`);
      const allSelected = keys.every(k => next.has(k));
      keys.forEach(k => (allSelected ? next.delete(k) : next.add(k)));
      return next;
    });
  };

  const handlePrintSelectedSheet = () => {
    const picked = [];
    if (selectedPrintKeys.has('__current__') && card.name.trim()) {
      picked.push(card);
    }
    for (const grp of savedGroups) {
      grp.cards.forEach((c, i) => {
        const key = `${grp.id}::${c.id || c.name}::${i}`;
        if (selectedPrintKeys.has(key)) picked.push(c);
      });
    }
    if (picked.length === 0) {
      flashMsg(false, 'Selecciona al menos una carta para imprimir.');
      return;
    }
    const ok = printCardsSheet(picked, {
      columns: printCols,
      showCutMarks: printCutMarks,
      sheetTitle: `Hoja de Cartas (${picked.length})`,
    });
    if (!ok) flashMsg(false, 'Permite ventanas emergentes para abrir la hoja de impresión.');
  };

  // ── Read-only card modal (Player view) ─────────────────────────────────────
  if (readOnly) {
    return createPortal(
      <div
        className="fixed inset-0 z-[95] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-label={card.name || 'Carta de objeto'}
        onClick={onClose}
      >
        <div className="absolute inset-0 bg-[#1a0e05]/70 backdrop-blur-sm" />
        <div
          className="relative z-10 w-full max-w-md flex flex-col gap-3 max-h-[92vh]"
          onClick={e => e.stopPropagation()}
        >
          <div className="overflow-y-auto custom-scrollbar rounded-xl">
            <ItemCardPreview card={card} />
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={exportingPng}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#d4a84b] hover:bg-[#e5be6a] text-[#1a0e05] shadow-lg transition-colors"
            >
              <i className="ph-bold ph-download-simple text-sm"></i>
              Descargar PNG
            </button>
            <button
              type="button"
              onClick={handlePrintSingle}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] border border-[#d4a84b]/45 shadow-lg transition-colors"
            >
              <i className="ph-bold ph-printer text-sm"></i>
              Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg text-xs font-bold bg-[#2c1a0e]/90 hover:bg-[#3d2512] text-[#f2e0b6] border border-[#8b6914]/40 transition-colors"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Forja de Cartas Imprimibles D&D 5e"
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/65 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-5xl flex flex-col overflow-hidden"
        style={{ maxHeight: '92vh' }}
        onClick={e => e.stopPropagation()}
      >
        <input
          type="file"
          accept="image/*"
          ref={fileInputRef}
          onChange={handleImageUpload}
          style={{ display: 'none' }}
        />

        {/* Header + Mode switcher */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/70 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <i className={`ph-bold ${card.itemKind === 'weapon' ? 'ph-sword' : 'ph-cards'} text-[#7a1c1c] text-lg flex-shrink-0`}></i>
            <span className="font-cinzel text-sm font-black text-[#2c1a0e] truncate">
              {card.itemKind === 'weapon'
                ? (initialCard ? 'Editar Arma y Carta' : 'Crear Arma y Carta')
                : 'Forja de Cartas Imprimibles'}
            </span>
            {isDirty && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#c2410c]/15 text-[#c2410c] border border-[#c2410c]/35 flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#c2410c]"></span>
                Sin guardar
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: 'edit',       label: 'Editor',        icon: 'ph-pencil-simple' },
              { id: 'library',    label: 'Guardadas',     icon: 'ph-folders'       },
              { id: 'printSheet', label: 'Hoja múltiple', icon: 'ph-printer'       },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => (tab.id === 'library' ? openLibraryMode() : tab.id === 'printSheet' ? openPrintSheetMode() : setMode('edit'))}
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors ${
                  mode === tab.id
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#faf4e8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e0ccaa]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-xs`}></i>
                <span>{tab.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={requestClose}
              className="p-1.5 text-[#6b4c2a] hover:text-[#2c1a0e] rounded-lg transition-colors ml-1"
              aria-label="Cerrar"
              title={isDirty ? 'Cerrar (hay cambios sin guardar)' : 'Cerrar'}
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </div>
        </div>

        {/* Unsaved changes guard banner */}
        {confirmDiscardOpen && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-lg bg-[#7a1c1c]/12 border border-[#7a1c1c]/45 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-[#7a1c1c]">
              <i className="ph-bold ph-warning text-base flex-shrink-0"></i>
              <span>Tienes cambios sin guardar. ¿Qué deseas hacer?</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/40 transition-colors"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] transition-colors"
              >
                Salir sin guardar
              </button>
              {onApply && (
                <button
                  type="button"
                  onClick={handleApplyToSheet}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors"
                >
                  <i className="ph-bold ph-check text-xs"></i>
                  Guardar y salir
                </button>
              )}
            </div>
          </div>
        )}

        {/* Status message */}
        {statusMsg && (
          <div className={`mx-4 mt-2.5 text-xs font-bold px-3 py-1.5 rounded-lg border flex items-center gap-1.5 ${
            statusMsg.ok
              ? 'bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/35'
              : 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
          }`}>
            <i className={`ph-bold ${statusMsg.ok ? 'ph-check-circle' : 'ph-warning-circle'} text-sm`}></i>
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* ── MODE 1: EDITOR + LIVE PREVIEW ── */}
        {mode === 'edit' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Left column: Editor form */}
            <div className="lg:col-span-6 p-4 overflow-y-auto custom-scrollbar space-y-3 border-b lg:border-b-0 lg:border-r border-[#8b6914]/30">
              {/* Core Identity: Name + Item Kind */}
              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-7">
                  <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Nombre</label>
                  <input
                    type="text"
                    value={card.name}
                    onChange={e => setCard(c => ({ ...c, name: e.target.value }))}
                    placeholder={card.itemKind === 'weapon' ? 'ej. Arco largo élfico +1' : 'ej. Capa del Sabio Errante'}
                    autoFocus
                    className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                  />
                </div>
                <div className="col-span-5">
                  <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Tipo</label>
                  <select
                    value={card.itemKind}
                    onChange={e => {
                      const nextKind = e.target.value;
                      setCard(c => ({ ...c, itemKind: nextKind }));
                      setSections(s => ({
                        ...s,
                        weaponStats: nextKind === 'weapon',
                        magicMeta: nextKind !== 'weapon' ? true : s.magicMeta,
                      }));
                    }}
                    className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
                  >
                    {CARD_ITEM_KINDS.map(k => (
                      <option key={k.id} value={k.id}>{k.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Core Weapon Basics (always visible at top when editing/creating a weapon) */}
              {card.itemKind === 'weapon' && (
                <div className="p-2.5 rounded-lg bg-[#faf4e8]/85 border border-[#8b6914]/35 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7a3c10]">
                      <WeaponIcon name={card.name} category={card.category} className="w-3.5 h-3.5" />
                      <span>Datos básicos del arma</span>
                    </div>
                    <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6b4c2a] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={card.showCombatStats !== false}
                        onChange={e => setCard(c => ({ ...c, showCombatStats: e.target.checked }))}
                        className="accent-[#7a3c10]"
                      />
                      Mostrar en carta
                    </label>
                  </div>

                  <div className="grid grid-cols-12 gap-1.5">
                    <div className="col-span-6">
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Daño base</label>
                      <input
                        type="text"
                        value={card.dmg}
                        onChange={e => setCard(c => ({ ...c, dmg: e.target.value }))}
                        placeholder="ej. 1d8 Perforante"
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-xs font-mono text-[#7a1c1c] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5" title="Suma automáticamente al ataque y al daño">Bono arma</label>
                      <input
                        type="number"
                        min="-5"
                        max="10"
                        value={card.magicBonus}
                        onChange={e => setCard(c => ({ ...c, magicBonus: parseInt(e.target.value, 10) || 0 }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-xs font-mono font-bold text-center text-[#1a3a6b] focus:outline-none focus:border-[#1a3a6b]"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Atributo</label>
                      <select
                        value={card.hitStat || ''}
                        onChange={e => setCard(c => ({ ...c, hitStat: e.target.value }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-[11px] font-semibold text-[#2c1a0e]"
                      >
                        <option value="">Auto</option>
                        <option value="str">FUE</option>
                        <option value="dex">DES</option>
                        <option value="con">CON</option>
                        <option value="int">INT</option>
                        <option value="wis">SAB</option>
                        <option value="cha">CAR</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Categoría</label>
                      <select
                        value={card.category}
                        onChange={e => setCard(c => ({ ...c, category: e.target.value }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e]"
                      >
                        <option value="melee">CaC</option>
                        <option value="ranged">Distancia</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Prof.</label>
                      <select
                        value={card.proficiency}
                        onChange={e => setCard(c => ({ ...c, proficiency: e.target.value, hitProficient: undefined }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e]"
                      >
                        <option value="simple">Simple</option>
                        <option value="martial">Marcial</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Alcance</label>
                      <input
                        type="text"
                        value={card.range}
                        onChange={e => setCard(c => ({ ...c, range: e.target.value }))}
                        placeholder="150/600"
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060]"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Maestría</label>
                      <select
                        value={card.mastery}
                        onChange={e => setCard(c => ({ ...c, mastery: e.target.value }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1 py-1 text-[11px] text-[#2c1a0e]"
                      >
                        <option value="">Ninguna</option>
                        {MASTERIES.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5" title="Golpes por Acción de Ataque (Auto = por clase/nivel o Multiataque)">Golpes</label>
                      <select
                        value={Number(card.hits) || 0}
                        onChange={e => setCard(c => ({ ...c, hits: parseInt(e.target.value, 10) || 0 }))}
                        className="w-full bg-white border border-[#8b6914]/35 rounded px-1 py-1 text-[11px] font-bold text-[#2c1a0e]"
                      >
                        <option value={0}>Auto</option>
                        <option value={1}>1 golpe</option>
                        <option value={2}>2 golpes</option>
                        <option value={3}>3 golpes</option>
                        <option value={4}>4 golpes</option>
                      </select>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={card.description}
                    onChange={e => setCard(c => ({ ...c, description: e.target.value }))}
                    placeholder="Nota rápida (ej. Versátil 1d10, plateada, pesada)..."
                    className="w-full bg-white border border-[#8b6914]/30 rounded px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] italic focus:outline-none focus:border-[#8b6914]"
                  />
                </div>
              )}

              {/* Optional special sections toggle bar */}
              <div className="p-2 rounded-lg bg-[#e8d4a8]/45 border border-[#8b6914]/30 space-y-1.5">
                <span className="block text-[9px] uppercase font-bold tracking-wider text-[#6b4c2a]">
                  Secciones opcionales (cosas especiales)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ...(card.itemKind === 'weapon' ? [{ key: 'magicMeta', label: 'Rareza / Vinc.', icon: 'ph-crown-simple' }] : []),
                    { key: 'traits',  label: 'Propiedades', icon: 'ph-sparkle'   },
                    { key: 'levels',  label: 'Niveles',     icon: 'ph-stairs'    },
                    { key: 'charges', label: 'Cargas',      icon: 'ph-lightning' },
                    { key: 'artwork', label: 'Ilustración', icon: 'ph-image'     },
                    { key: 'lore',    label: 'Lore',        icon: 'ph-scroll'    },
                    { key: 'quote',   label: 'Cita',        icon: 'ph-quotes'    },
                  ].map(opt => {
                    const active = Boolean(sections[opt.key]);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleSection(opt.key)}
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                          active
                            ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                            : 'bg-[#faf4e8]/80 text-[#6b4c2a] border-[#8b6914]/35 hover:bg-[#e0ccaa]'
                        }`}
                      >
                        <i className={`ph-bold ${opt.icon} text-[10px]`}></i>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Rarity, Subtitle & Attunement (always visible for non-weapons; opt-in special section for weapons) */}
              {(card.itemKind !== 'weapon' || sections.magicMeta) && (
                <div className="p-2.5 rounded-lg bg-[#faf4e8]/75 border border-[#8b6914]/30 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Rareza</label>
                      <select
                        value={card.rarity}
                        onChange={e => setCard(c => ({ ...c, rarity: e.target.value }))}
                        className="w-full bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-xs font-semibold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
                      >
                        <option value="">— Sin rareza —</option>
                        {CARD_RARITIES.filter(Boolean).map(r => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Subtítulo (opc.)</label>
                      <input
                        type="text"
                        value={card.subtitle}
                        onChange={e => setCard(c => ({ ...c, subtitle: e.target.value }))}
                        placeholder={card.itemKind === 'weapon' ? 'ej. Arma (arco largo)' : 'ej. Objeto maravilloso'}
                        className="w-full bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2c1a0e] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={card.requiresAttunement}
                        onChange={e => setCard(c => ({ ...c, requiresAttunement: e.target.checked }))}
                        className="accent-[#7a1c1c]"
                      />
                      Requiere vinculación
                    </label>
                    {card.requiresAttunement && (
                      <input
                        type="text"
                        value={card.attunementNote}
                        onChange={e => setCard(c => ({ ...c, attunementNote: e.target.value }))}
                        placeholder="opcional (ej. por un explorador)"
                        className="flex-1 min-w-[140px] bg-white border border-[#8b6914]/35 rounded px-2 py-0.5 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Artwork picker + interactive framing tools (pan, zoom, cutout, backdrop) */}
              {sections.artwork && (
                <div className="p-2.5 rounded-lg bg-[#faf4e8]/75 border border-[#8b6914]/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1">
                      <i className="ph-bold ph-image text-xs text-[#8b6914]"></i>
                      Ilustración y Encuadre
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] transition-colors"
                      >
                        <i className="ph-bold ph-upload-simple text-xs"></i>
                        {artImgEl || card.cardImage ? 'Cambiar' : 'Subir imagen'}
                      </button>
                      {(artImgEl || card.cardImage) && (
                        <button
                          type="button"
                          onClick={() => {
                            clearTimeout(artSyncTimerRef.current);
                            artDirtyRef.current = false;
                            setArtImgEl(null);
                            setArtZoom(1.0);
                            setArtOffsetX(0);
                            setArtOffsetY(0);
                            setArtRotation(0);
                            setArtFlipX(false);
                            setArtRemoveBg(false);
                            setCard(c => ({ ...c, cardImage: '' }));
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/20 text-[#7a1c1c] border border-[#7a1c1c]/30 transition-colors"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Aspect ratio selector (Panorámico 16:7 · Clásico 4:3 · Cuadrado 1:1) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-[#6b4c2a]">Formato del cuadro</span>
                    <div className="inline-flex items-center gap-1">
                      {Object.values(CARD_ART_ASPECTS).map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeAspect(opt.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                            artAspect === opt.id
                              ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                              : 'bg-white text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          {opt.label} <span className="opacity-70 font-mono text-[9px]">{opt.id}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Frame style selector */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold text-[#6b4c2a]">Borde de la imagen</span>
                    <div className="inline-flex items-center gap-1">
                      {[
                        { id: 'soft',  label: 'Difuminado' },
                        { id: 'none',  label: 'Sin marco'  },
                        { id: 'solid', label: 'Marco'      },
                      ].map(opt => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCard(c => ({ ...c, imageFrame: opt.id }))}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                            (card.imageFrame || 'soft') === opt.id
                              ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                              : 'bg-white text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interactive framing box (drag-to-pan, wheel-to-zoom, drag&drop file) */}
                  <div
                    ref={artBoxRef}
                    onDragOver={e => { e.preventDefault(); setArtDraggingFile(true); }}
                    onDragLeave={() => setArtDraggingFile(false)}
                    onDrop={e => {
                      e.preventDefault();
                      setArtDraggingFile(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) loadArtFile(f);
                    }}
                    onPointerDown={handleArtPointerDown}
                    onPointerMove={handleArtPointerMove}
                    onPointerUp={handleArtPointerUp}
                    onPointerCancel={handleArtPointerUp}
                    onClick={() => { if (!artImgEl && !card.cardImage) fileInputRef.current?.click(); }}
                    style={{
                      aspectRatio: artSpec.css,
                      maxWidth: artAspect === '1/1' ? '230px' : artAspect === '4/3' ? '300px' : '100%',
                    }}
                    className={`relative w-full mx-auto rounded-lg border-2 overflow-hidden select-none flex items-center justify-center transition-colors ${
                      artDraggingFile
                        ? 'border-dashed border-[#1a5c2a] bg-[#1a5c2a]/10'
                        : artImgEl
                          ? 'border-[#8b6914]/65 bg-[#1b120b]'
                          : 'border-dashed border-[#8b6914]/45 bg-[#e8d4a8]/55 hover:bg-[#e8d4a8]/80'
                    } ${artImgEl ? (artPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-pointer'}`}
                  >
                    {artImgEl ? (
                      <canvas ref={artCanvasRef} className="w-full h-full block pointer-events-none" />
                    ) : (
                      <div className="text-center px-3 py-2">
                        <i className="ph-bold ph-image-square text-2xl text-[#8b6914] mb-1 block"></i>
                        <p className="text-[11px] font-bold text-[#2c1a0e]">Subir o arrastrar imagen</p>
                        <p className="text-[10px] text-[#6b4c2a] mt-0.5">
                          También puedes pegar con <kbd className="px-1 py-0.5 rounded bg-[#faf4e8] border border-[#8b6914]/35 text-[#2c1a0e] font-mono text-[9px]">Ctrl+V</kbd>
                        </p>
                      </div>
                    )}
                  </div>

                  {artImgEl && (
                    <div className="space-y-2 pt-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#6b4c2a] flex-wrap">
                        <span>Arrastra para encuadrar · Rueda = zoom</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleFitFullArt}
                            className="font-bold text-[#1a3a6b] hover:underline"
                            title="Alejar para mostrar la imagen entera dentro del marco"
                          >
                            Ajustar entera
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              artDirtyRef.current = true;
                              setArtZoom(1.0);
                              setArtOffsetX(0);
                              setArtOffsetY(0);
                              setArtRotation(0);
                              setArtFlipX(false);
                            }}
                            className="font-bold text-[#8b6914] hover:underline"
                            title="Restaurar zoom 100%, centrado y 0°"
                          >
                            Reiniciar
                          </button>
                        </div>
                      </div>

                      {/* Zoom slider */}
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-[#6b4c2a] w-14 flex-shrink-0">Zoom</span>
                        <input
                          type="range"
                          min="0.35"
                          max="3"
                          step="0.02"
                          value={artZoom}
                          onChange={e => {
                            artDirtyRef.current = true;
                            setArtZoom(parseFloat(e.target.value));
                          }}
                          className="flex-1 accent-[#8b6914]"
                        />
                        <span className="text-[10px] font-mono font-bold text-[#2c1a0e] w-9 text-right">
                          {Math.round(artZoom * 100)}%
                        </span>
                      </div>

                      {/* Rotation + Flip controls */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#6b4c2a] w-14 flex-shrink-0">Rotación</span>
                          <input
                            type="range"
                            min="-180"
                            max="180"
                            step="1"
                            value={artRotation}
                            onChange={e => {
                              artDirtyRef.current = true;
                              setArtRotation(parseInt(e.target.value, 10));
                            }}
                            className="flex-1 accent-[#8b6914]"
                          />
                          <span className="text-[10px] font-mono font-bold text-[#2c1a0e] w-9 text-right">
                            {artRotation}°
                          </span>
                        </div>
                        <div className="flex items-center gap-1 flex-wrap pl-16">
                          <button
                            type="button"
                            onClick={() => handleStepRotation(-90)}
                            title="Girar 90° a la izquierda"
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/35 text-[10px] font-bold transition-colors"
                          >
                            <i className="ph-bold ph-arrow-counter-clockwise text-[10px]"></i>
                            -90°
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStepRotation(90)}
                            title="Girar 90° a la derecha"
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-white hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/35 text-[10px] font-bold transition-colors"
                          >
                            <i className="ph-bold ph-arrow-clockwise text-[10px]"></i>
                            +90°
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              artDirtyRef.current = true;
                              setArtFlipX(v => !v);
                            }}
                            title="Voltear horizontalmente (espejo)"
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                              artFlipX
                                ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                : 'bg-white hover:bg-[#e8d4a8] text-[#5c3317] border-[#8b6914]/35'
                            }`}
                          >
                            <i className="ph-bold ph-flip-horizontal text-[10px]"></i>
                            Voltear
                          </button>
                          {artRotation !== 0 && (
                            <button
                              type="button"
                              onClick={() => { artDirtyRef.current = true; setArtRotation(0); }}
                              className="px-1.5 py-0.5 rounded text-[10px] font-bold text-[#8b6914] hover:underline"
                            >
                              0°
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Magic cutout + Backdrop selector (Difuminado / Pergamino / Oscuro) */}
                      <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            artDirtyRef.current = true;
                            setArtRemoveBg(prev => {
                              const next = !prev;
                              if (next) setArtBgStyle('parchment');
                              return next;
                            });
                          }}
                          title="Quita el fondo liso exterior (blanco, pergamino o color uniforme)"
                          className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2.5 py-1 rounded-lg border transition-colors ${
                            artRemoveBg
                              ? 'bg-[#4a1c6b] text-[#f2e0b6] border-[#4a1c6b]'
                              : 'bg-white text-[#5c3317] border-[#8b6914]/35 hover:border-[#8b6914]'
                          }`}
                        >
                          <i className="ph-bold ph-magic-wand text-xs"></i>
                          Sin fondo
                        </button>

                        {(artRemoveBg || artZoom < 1 || artRotation % 90 !== 0) && (
                          <div className="inline-flex items-center gap-1 text-[10px] flex-wrap">
                            <span className="font-bold text-[#6b4c2a]">Fondo:</span>
                            {[
                              { id: 'blur',      label: 'Difuminado' },
                              { id: 'parchment', label: 'Pergamino'  },
                              { id: 'dark',      label: 'Oscuro'     },
                            ].map(opt => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  artDirtyRef.current = true;
                                  setArtBgStyle(opt.id);
                                }}
                                className={`px-2 py-0.5 rounded font-bold border transition-colors ${
                                  artBgStyle === opt.id
                                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                    : 'bg-white text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {artRemoveBg && (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#4a1c6b] whitespace-nowrap">Tolerancia</span>
                          <input
                            type="range"
                            min="10"
                            max="75"
                            step="1"
                            value={artTolerance}
                            onChange={e => {
                              artDirtyRef.current = true;
                              setArtTolerance(parseInt(e.target.value, 10));
                            }}
                            className="flex-1 accent-[#4a1c6b]"
                          />
                          <span className="text-[10px] font-mono font-bold text-[#4a1c6b] w-7 text-right">
                            {artTolerance}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Narrative Lore (optional section) */}
              {sections.lore && (
                <div>
                  <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">
                    Descripción narrativa / Lore
                  </label>
                  <textarea
                    rows={3}
                    value={card.lore}
                    onChange={e => setCard(c => ({ ...c, lore: e.target.value }))}
                    placeholder="Una capa antigua, de tejido ligero y siempre en movimiento..."
                    className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg p-2 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c] resize-y custom-scrollbar"
                  />
                </div>
              )}

              {/* Evolving Levels (optional section) */}
              {sections.levels && (
                <div className="p-2.5 rounded-lg bg-[#faf4e8]/75 border border-[#4a1c6b]/30 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#4a1c6b] flex items-center gap-1">
                      <i className="ph-bold ph-stairs text-xs"></i>
                      Niveles evolutivos ({card.levels.length})
                    </span>
                    <button
                      type="button"
                      onClick={addLevel}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/20 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[10px]"></i>
                      Añadir nivel
                    </button>
                  </div>

                  {card.levels.length > 0 && (
                    <div className="flex items-center justify-between gap-2 flex-wrap bg-[#e8d4a8]/45 rounded-lg px-2 py-1.5 text-[10px]">
                      <label className="inline-flex items-center gap-1.5 font-bold text-[#5c3317]">
                        <span>Desbloqueado hasta:</span>
                        <select
                          value={card.currentLevel}
                          onChange={e => setCard(c => ({ ...c, currentLevel: parseInt(e.target.value, 10) || 0 }))}
                          className="bg-white border border-[#8b6914]/40 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#2c1a0e]"
                        >
                          <option value={0}>Todos ({card.levels.length})</option>
                          {card.levels.map((lv, i) => (
                            <option key={lv.id} value={i + 1}>
                              {lv.levelLabel || `Nivel ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                      {card.currentLevel > 0 && (
                        <label className="inline-flex items-center gap-1 font-semibold text-[#4a1c6b] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={card.printUnlockedOnly}
                            onChange={e => setCard(c => ({ ...c, printUnlockedOnly: e.target.checked }))}
                            className="accent-[#4a1c6b]"
                          />
                          Ocultar bloqueados al imprimir
                        </label>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    {card.levels.map((lv, idx) => (
                      <div key={lv.id} className="p-2 rounded-lg bg-white/80 border border-[#8b6914]/30 space-y-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={lv.levelLabel}
                            onChange={e => updateLevel(lv.id, 'levelLabel', e.target.value)}
                            placeholder={`Nivel ${idx + 1}`}
                            className="w-24 bg-[#faf4e8] border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] font-bold text-[#4a1c6b] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={lv.title}
                            onChange={e => updateLevel(lv.id, 'title', e.target.value)}
                            placeholder="Nombre del poder (ej. Resonancia del Entorno)"
                            className="flex-1 bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-xs font-bold text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#4a1c6b]"
                          />
                          <button
                            type="button"
                            onClick={() => moveLevel(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Subir"
                          >
                            <i className="ph-bold ph-arrow-up text-xs"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLevel(idx, 1)}
                            disabled={idx === card.levels.length - 1}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Bajar"
                          >
                            <i className="ph-bold ph-arrow-down text-xs"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLevel(lv.id)}
                            className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c]"
                            title="Eliminar nivel"
                          >
                            <i className="ph-bold ph-trash text-xs"></i>
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={lv.text}
                          onChange={e => updateLevel(lv.id, 'text', e.target.value)}
                          placeholder="Efecto que desbloquea en este nivel..."
                          className="w-full bg-white border border-[#8b6914]/30 rounded px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#4a1c6b] resize-y"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Additional Bullet Properties / Traits (optional section) */}
              {sections.traits && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317]">
                      Habilidades / Propiedades ({card.traits.length})
                    </span>
                    <button
                      type="button"
                      onClick={addTrait}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/20 text-[#1a5c2a] border border-[#1a5c2a]/30 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[10px]"></i>
                      Añadir habilidad
                    </button>
                  </div>

                  <div className="space-y-2">
                    {card.traits.map((tr, idx) => (
                      <div key={tr.id} className="p-2 rounded-lg bg-[#faf4e8]/85 border border-[#8b6914]/30 space-y-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={tr.title}
                            onChange={e => updateTrait(tr.id, 'title', e.target.value)}
                            placeholder="Título de la propiedad o habilidad"
                            className="flex-1 bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-xs font-bold text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                          />
                          <button
                            type="button"
                            onClick={() => moveTrait(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Subir"
                          >
                            <i className="ph-bold ph-arrow-up text-xs"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveTrait(idx, 1)}
                            disabled={idx === card.traits.length - 1}
                            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] disabled:opacity-30"
                            title="Bajar"
                          >
                            <i className="ph-bold ph-arrow-down text-xs"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeTrait(tr.id)}
                            className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c]"
                            title="Eliminar habilidad"
                          >
                            <i className="ph-bold ph-trash text-xs"></i>
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={tr.text}
                          onChange={e => updateTrait(tr.id, 'text', e.target.value)}
                          placeholder="Efecto mecánico y descripción..."
                          className="w-full bg-white border border-[#8b6914]/30 rounded px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c] resize-y"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Charges / Daily Uses (optional section) */}
              {sections.charges && (
                <div className="p-2.5 rounded-lg bg-[#faf4e8]/75 border border-[#8b6914]/30 space-y-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#8b6914]">
                    Cargas / Usos
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Máximo</label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={card.charges?.max || 3}
                        onChange={e => {
                          const max = Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1));
                          setCard(c => ({
                            ...c,
                            charges: {
                              max,
                              current: Math.min(max, c.charges?.current ?? max),
                              recharge: c.charges?.recharge || 'Al amanecer',
                            },
                          }));
                        }}
                        className="w-full bg-white border border-[#8b6914]/40 rounded px-2 py-1 text-xs font-mono font-bold text-center text-[#2c1a0e]"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[9px] font-bold text-[#6b4c2a] mb-0.5">Recuperación</label>
                      <input
                        type="text"
                        value={card.charges?.recharge || ''}
                        onChange={e => setCard(c => ({
                          ...c,
                          charges: {
                            max: c.charges?.max || 3,
                            current: c.charges?.current ?? (c.charges?.max || 3),
                            recharge: e.target.value,
                          },
                        }))}
                        placeholder="ej. Al amanecer, Descanso corto, 1d4+1 al alba"
                        className="w-full bg-white border border-[#8b6914]/40 rounded px-2 py-1 text-xs text-[#2c1a0e] placeholder-[#a08060]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Flavor Quote / Inscription (optional section) */}
              {sections.quote && (
                <div>
                  <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">
                    Cita o inscripción grabada
                  </label>
                  <input
                    type="text"
                    value={card.quote}
                    onChange={e => setCard(c => ({ ...c, quote: e.target.value }))}
                    placeholder="ej. Quien escucha el viento nunca camina solo."
                    className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs italic text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                  />
                </div>
              )}
            </div>

            {/* Right column: Live Parchment Card Preview + Export & Save */}
            <div className="lg:col-span-6 p-4 overflow-y-auto custom-scrollbar flex flex-col gap-3 bg-[#e8d4a8]/35">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a]">
                  Vista previa de impresión
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    disabled={exportingPng}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#d4a84b] hover:bg-[#e5be6a] text-[#1a0e05] shadow-sm transition-colors"
                    title="Descargar esta carta como imagen PNG en alta resolución (1000px)"
                  >
                    <i className="ph-bold ph-download-simple text-xs"></i>
                    {exportingPng ? 'Generando…' : 'PNG HD'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintSingle}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] transition-colors"
                    title="Abrir esta carta lista para imprimir o guardar como PDF"
                  >
                    <i className="ph-bold ph-printer text-xs"></i>
                    Imprimir / PDF
                  </button>
                </div>
              </div>

              <div className="max-w-md w-full mx-auto">
                <ItemCardPreview card={card} />
              </div>

              {/* Save to Folder Drawer */}
              {saveDrawerOpen && (
                <form
                  onSubmit={handleSaveToCompendiumOrModule}
                  className="p-3 rounded-xl bg-[#faf4e8] border border-[#8b6914]/50 shadow-md space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#5c3317]">
                      Guardar en Compendio o Carpeta de Módulo
                    </span>
                    <button type="button" onClick={() => setSaveDrawerOpen(false)} className="text-[#6b4c2a] hover:text-[#2c1a0e]">
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#2c1a0e] cursor-pointer">
                      <input type="radio" checked={destScope === 'general'} onChange={() => setDestScope('general')} className="accent-[#1a5c2a]" />
                      Mis Propios
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-semibold text-[#2c1a0e] cursor-pointer">
                      <input type="radio" checked={destScope === 'module'} onChange={() => setDestScope('module')} className="accent-[#7a1c1c]" />
                      Carpeta de Módulo
                    </label>
                  </div>

                  {destScope === 'module' && (
                    <div className="flex flex-col gap-1.5">
                      {modules.length > 0 && !creatingNewMod && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={destModId}
                            onChange={e => setDestModId(e.target.value)}
                            className="flex-1 bg-white border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs font-semibold text-[#2c1a0e]"
                          >
                            {modules.map(m => (
                              <option key={m.id} value={m.id}>{m.name}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => { setCreatingNewMod(true); setNewModName(''); }}
                            className="text-[11px] font-bold text-[#1a5c2a] hover:underline whitespace-nowrap"
                          >
                            + Nueva
                          </button>
                        </div>
                      )}
                      {(creatingNewMod || modules.length === 0) && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newModName}
                            onChange={e => setNewModName(e.target.value)}
                            placeholder="Nombre de la nueva carpeta..."
                            className="flex-1 bg-white border border-[#8b6914]/45 rounded-lg px-2 py-1 text-xs text-[#2c1a0e]"
                          />
                          {modules.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCreatingNewMod(false)}
                              className="text-[11px] font-bold text-[#6b4c2a]"
                            >
                              Existente
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-1.5">
                    <button
                      type="submit"
                      disabled={destScope === 'module' && (creatingNewMod || modules.length === 0) && !newModName.trim()}
                      className="px-3 py-1 text-xs font-bold bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] rounded-lg transition-colors"
                    >
                      Confirmar guardado
                    </button>
                  </div>
                </form>
              )}

              {/* Bottom action buttons */}
              <div className="mt-auto pt-2 border-t border-[#8b6914]/30 flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setSaveDrawerOpen(v => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#1a5c2a] border border-[#1a5c2a]/40 transition-colors"
                >
                  <i className="ph-bold ph-folder-simple-plus text-sm"></i>
                  Guardar en Módulo / Propios
                </button>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={requestClose}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#faf4e8] hover:bg-[#7a1c1c]/12 text-[#7a1c1c] border border-[#7a1c1c]/35 transition-colors"
                  >
                    <i className="ph-bold ph-x text-xs"></i>
                    {isDirty ? 'Salir sin guardar' : 'Cerrar'}
                  </button>
                  {onApply && (
                    <button
                      type="button"
                      onClick={handleApplyToSheet}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] shadow-sm transition-colors"
                    >
                      <i className="ph-bold ph-check text-sm"></i>
                      {applyLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── MODE 2: SAVED CARDS LIBRARY ── */}
        {mode === 'library' && (
          <div className="flex-1 min-h-0 p-4 overflow-y-auto custom-scrollbar space-y-4">
            {savedGroups.length === 0 ? (
              <div className="text-center py-12 space-y-2">
                <i className="ph-bold ph-cards text-3xl text-[#8b6914]/60"></i>
                <p className="text-xs text-[#6b4c2a]">
                  Todavía no has guardado cartas en Mis Propios ni en carpetas de módulo.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1a5c2a] text-[#f2e0b6]"
                >
                  <i className="ph-bold ph-plus text-xs"></i>
                  Crear primera carta
                </button>
              </div>
            ) : (
              savedGroups.map(grp => (
                <div key={grp.id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 border-b border-[#8b6914]/30 pb-1">
                    <span className="font-cinzel text-xs font-black text-[#5c3317] flex items-center gap-1.5">
                      <i className={`ph-bold ${grp.id === 'general' ? 'ph-star' : 'ph-folder'} text-sm text-[#8b6914]`}></i>
                      {grp.label} ({grp.cards.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => printCardsSheet(grp.cards, { columns: 2, showCutMarks: true, sheetTitle: grp.label })}
                      className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] transition-colors"
                    >
                      <i className="ph-bold ph-printer text-xs"></i>
                      Imprimir todas
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {grp.cards.map((c, idx) => (
                      <div
                        key={`${grp.id}-${c.id || c.name}-${idx}`}
                        className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-2.5 flex flex-col gap-2"
                      >
                        <div className="flex items-start gap-2">
                          {c.cardImage ? (
                            <img
                              src={c.cardImage}
                              alt={c.name}
                              className="w-12 h-10 rounded object-cover border border-[#8b6914]/40 flex-shrink-0"
                            />
                          ) : (
                            <span className="w-10 h-10 rounded bg-[#e8d4a8] flex items-center justify-center text-[#7a3c10] flex-shrink-0">
                              {c.itemKind === 'weapon' ? (
                                <WeaponIcon name={c.name} category={c.category} className="w-5 h-5" />
                              ) : (
                                <i className="ph-bold ph-sparkle text-base text-[#4a1c6b]"></i>
                              )}
                            </span>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold text-[#2c1a0e] truncate">{c.name}</div>
                            <div className="flex items-center gap-1 flex-wrap mt-0.5">
                              {c.rarity && (
                                <span className={`text-[9px] font-bold px-1.5 py-0 rounded-full border ${RARITY_BADGE_CLS[c.rarity] || ''}`}>
                                  {c.rarity}
                                </span>
                              )}
                              {c.dmg && <span className="text-[10px] text-[#6b4c2a]">{c.dmg}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1 border-t border-[#8b6914]/15 mt-auto">
                          <button
                            type="button"
                            onClick={() => {
                              const loaded = makeInitialCard(c, c.itemKind || defaultKind);
                              clearTimeout(artSyncTimerRef.current);
                              artDirtyRef.current = false;
                              setArtImgEl(null);
                              setArtZoom(1.0);
                              setArtOffsetX(0);
                              setArtOffsetY(0);
                              setArtRotation(0);
                              setArtFlipX(false);
                              setArtRemoveBg(false);
                              setCard(loaded);
                              setSections(initActiveSections(loaded));
                              setMode('edit');
                            }}
                            className="flex-1 text-[10px] font-bold py-1 rounded bg-[#e8d4a8] hover:bg-[#d8c290] text-[#2c1a0e] transition-colors"
                          >
                            Editar / Ver
                          </button>
                          {onApply && (
                            <button
                              type="button"
                              onClick={() => {
                                onApply(makeInitialCard(c, c.itemKind || defaultKind));
                                onClose();
                              }}
                              className="flex-1 text-[10px] font-bold py-1 rounded bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] transition-colors"
                            >
                              Equipar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => exportCardAsPng(c)}
                            title="Descargar PNG HD"
                            className="p-1 rounded bg-[#d4a84b]/25 hover:bg-[#d4a84b]/45 text-[#5c3317] transition-colors"
                          >
                            <i className="ph-bold ph-download-simple text-xs"></i>
                          </button>
                          {c.itemKind !== 'weapon' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (grp.id === 'general') deleteCustomItemCard(c.id || c.name);
                                else deleteItemCardFromModule(grp.id, c.id || c.name);
                                setSavedGroups(loadAllSavedPrintableCards());
                              }}
                              title="Eliminar carta guardada"
                              className="p-1 rounded text-[#6b4c2a] hover:text-[#7a1c1c] transition-colors"
                            >
                              <i className="ph-bold ph-trash text-xs"></i>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ── MODE 3: MULTI-CARD PRINT SHEET BUILDER ── */}
        {mode === 'printSheet' && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#faf4e8]/80 border-b border-[#8b6914]/30 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-[#5c3317]">Tamaño de cuadrícula:</span>
                {[
                  { cols: 1, label: '1 col (Tarjetón)' },
                  { cols: 2, label: '2 cols (Grande)' },
                  { cols: 3, label: '3 cols (Estándar)' },
                ].map(opt => (
                  <button
                    key={opt.cols}
                    type="button"
                    onClick={() => setPrintCols(opt.cols)}
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors ${
                      printCols === opt.cols
                        ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                        : 'bg-[#e8d4a8]/70 text-[#5c3317] border-[#8b6914]/35'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5c3317] ml-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={printCutMarks}
                    onChange={e => setPrintCutMarks(e.target.checked)}
                    className="accent-[#7a1c1c]"
                  />
                  Guías de corte
                </label>
              </div>

              <button
                type="button"
                onClick={handlePrintSelectedSheet}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] shadow-sm transition-colors"
              >
                <i className="ph-bold ph-printer text-sm"></i>
                Generar hoja imprimible ({selectedPrintKeys.size})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
              {card.name.trim() && (
                <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedPrintKeys.has('__current__')}
                    onChange={() => togglePrintKey('__current__')}
                    className="w-4 h-4 accent-[#7a1c1c]"
                  />
                  <span className="text-xs font-bold text-[#2c1a0e]">
                    Carta en edición: {card.name}
                  </span>
                  {card.rarity && (
                    <span className={`text-[9px] font-bold px-1.5 py-0 rounded-full border ${RARITY_BADGE_CLS[card.rarity] || ''}`}>
                      {card.rarity}
                    </span>
                  )}
                </label>
              )}

              {savedGroups.length === 0 ? (
                <p className="text-xs text-[#6b4c2a] text-center py-6">
                  Guarda cartas en Mis Propios o en Carpetas de Módulo para combinarlas aquí en una misma hoja imprimible.
                </p>
              ) : (
                savedGroups.map(grp => (
                  <div key={grp.id} className="space-y-1.5">
                    <div className="flex items-center justify-between border-b border-[#8b6914]/25 pb-1">
                      <span className="font-cinzel text-xs font-black text-[#5c3317]">{grp.label}</span>
                      <button
                        type="button"
                        onClick={() => selectAllGroupForPrint(grp)}
                        className="text-[10px] font-bold text-[#1a3a6b] hover:underline"
                      >
                        Marcar / desmarcar grupo
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                      {grp.cards.map((c, idx) => {
                        const key = `${grp.id}::${c.id || c.name}::${idx}`;
                        const checked = selectedPrintKeys.has(key);
                        return (
                          <label
                            key={key}
                            className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                              checked
                                ? 'bg-[#faf4e8] border-[#7a1c1c]/60'
                                : 'bg-[#faf4e8]/45 border-[#8b6914]/25 opacity-75'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePrintKey(key)}
                              className="w-4 h-4 accent-[#7a1c1c] flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-[#2c1a0e] truncate">{c.name}</div>
                              <div className="text-[10px] text-[#6b4c2a] truncate">
                                {[c.rarity, c.dmg].filter(Boolean).join(' · ') || (c.itemKind === 'weapon' ? 'Arma' : 'Objeto')}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

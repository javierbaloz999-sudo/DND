import { useState, useEffect, useMemo, useRef } from 'react';
import { generateId } from '../../utils/index.jsx';
import { getLocalImage, getLocalImagesMap, formatBytes } from '../../utils/moduleImageStore.js';
import { GRID_TYPES, hasCustomMapConfig, formatScaleLabel } from '../../utils/mapGrid.js';
import ResourceShareBar from './ResourceShareBar.jsx';
import MapCanvasView from './MapCanvasView.jsx';
import MapEditorModal from './MapEditorModal.jsx';
import {
  RESOURCE_TYPES,
  DESCRIPTION_SUBTYPES,
  CHARACTER_ATTITUDES,
  ENCOUNTER_DIFFICULTIES,
} from '../../hooks/useModules.js';

const TYPE_META = Object.fromEntries(RESOURCE_TYPES.map(t => [t.id, t]));
const TYPE_ORDER = Object.fromEntries(RESOURCE_TYPES.map((t, idx) => [t.id, idx]));
const SUBTYPE_META = Object.fromEntries(DESCRIPTION_SUBTYPES.map(s => [s.id, s]));
const ATTITUDE_META = Object.fromEntries(CHARACTER_ATTITUDES.map(a => [a.id, a]));
const DIFFICULTY_META = Object.fromEntries(ENCOUNTER_DIFFICULTIES.map(d => [d.id, d]));

const LIST_SIDE_KEY = 'dndTracker_ResourcesListSide';

export default function ModuleResourcesPanel({
  module,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onAddResource,
  onImportNpc,
  onUpdateResource,
  onRemoveResource,
  onSetLocalImage,
  onClearLocalImage,
  onToggleLinkedResource = null,
  onOpenTacticalMap = null,
  allModules = [],
  onLaunchEncounterToCombat = null,
  entityRosterView = null,
  onOpenAddEntity = null,
  onOpenCharCreator = null,
}) {
  const [filterType, setFilterType] = useState('all');
  const [filterSessionId, setFilterSessionId] = useState('all'); // 'all' | 'unassigned' | sessionId
  const [sortBy, setSortBy] = useState('type'); // 'type' | 'recent' | 'alpha'
  const [listSide, setListSide] = useState(() => {
    try {
      return localStorage.getItem(LIST_SIDE_KEY) === 'right' ? 'right' : 'left';
    } catch {
      return 'left';
    }
  });
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [zoomImageUrl, setZoomImageUrl] = useState(null);
  const [mapEditorOpen, setMapEditorOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [npcPickerOpen, setNpcPickerOpen] = useState(false);
  const [savedNpcs, setSavedNpcs] = useState([]);
  const [localImgData, setLocalImgData] = useState(null);
  const [localThumbs, setLocalThumbs] = useState({});
  const [openSharePanel, setOpenSharePanel] = useState(false);
  const [openSessionsPanel, setOpenSessionsPanel] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [compressOnUpload, setCompressOnUpload] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [clearEnemiesOnLaunch, setClearEnemiesOnLaunch] = useState(false);
  const fileInputRef = useRef(null);

  const availableMaps = useMemo(() => {
    const srcModules = (allModules && allModules.length > 0) ? allModules : [module].filter(Boolean);
    const list = [];
    for (const mod of srcModules) {
      for (const res of (mod?.resources || [])) {
        if (res?.type === 'map' && (res.localImageId || res.imageId || res.imageUrl)) {
          list.push({
            id: res.id,
            title: res.title || 'Mapa sin título',
            moduleName: mod.name || 'Módulo',
            sameModule: mod.id === module?.id,
            resource: { ...res, moduleId: mod.id, moduleName: mod.name || 'Módulo' },
          });
        }
      }
    }
    return list.sort((a, b) => (b.sameModule ? 1 : 0) - (a.sameModule ? 1 : 0));
  }, [allModules, module]);

  const openNpcPicker = () => {
    if (!npcPickerOpen) {
      try {
        setSavedNpcs(JSON.parse(localStorage.getItem('dndTracker_NPCs') || '[]'));
      } catch {
        setSavedNpcs([]);
      }
    }
    setNpcPickerOpen(o => !o);
  };

  const handleImportNpc = (npc) => {
    if (!onImportNpc) return;
    const newId = onImportNpc(module.id, npc);
    setSelectedId(newId);
    setImgError(false);
    setNpcPickerOpen(false);
    if (filterType !== 'all' && filterType !== 'character') {
      setFilterType('all');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(LIST_SIDE_KEY, listSide);
    } catch {
      // ignore storage errors
    }
  }, [listSide]);

  const resources = module.resources || [];
  const sessions = module.sessions || [];

  const resourceSessionsMap = useMemo(() => {
    const map = new Map();
    sessions.forEach(s => {
      (s.linkedResourceIds || []).forEach(rid => {
        if (!map.has(rid)) map.set(rid, []);
        map.get(rid).push(s);
      });
    });
    return map;
  }, [sessions]);

  const sortedAndFiltered = useMemo(() => {
    const filtered = resources.filter(r => {
      if (r.type === 'character') return false; // Characters are managed in the unified Preparación roster
      if (filterType !== 'all' && r.type !== filterType) return false;
      if (filterSessionId === 'unassigned') {
        if ((resourceSessionsMap.get(r.id) || []).length > 0) return false;
      } else if (filterSessionId !== 'all') {
        const assignedSessions = resourceSessionsMap.get(r.id) || [];
        if (!assignedSessions.some(s => s.id === filterSessionId)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (r.title || '').toLowerCase().includes(q) ||
        (r.content || '').toLowerCase().includes(q) ||
        (r.role || '').toLowerCase().includes(q) ||
        (r.dialogue || '').toLowerCase().includes(q) ||
        (r.tags || '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'type') {
        const typeDiff = (TYPE_ORDER[a.type] ?? 99) - (TYPE_ORDER[b.type] ?? 99);
        if (typeDiff !== 0) return typeDiff;
        return (a.title || '').localeCompare(b.title || '', 'es');
      }
      if (sortBy === 'alpha') {
        return (a.title || '').localeCompare(b.title || '', 'es');
      }
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });
  }, [resources, filterType, filterSessionId, resourceSessionsMap, search, sortBy]);

  const selected = resources.find(r => r.id === selectedId) || null;

  // Load thumbnail previews for resources with local images
  const localImageIdsKey = useMemo(
    () => resources.map(r => r.localImageId).filter(Boolean).sort().join(','),
    [resources]
  );

  useEffect(() => {
    let cancelled = false;
    const ids = localImageIdsKey ? localImageIdsKey.split(',') : [];
    if (ids.length === 0) {
      setLocalThumbs({});
      return;
    }
    getLocalImagesMap(ids)
      .then(map => {
        if (cancelled) return;
        const next = {};
        for (const [id, entry] of Object.entries(map || {})) {
          if (entry?.dataUrl) next[id] = entry.dataUrl;
        }
        setLocalThumbs(next);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [localImageIdsKey]);

  useEffect(() => {
    setOpenSharePanel(false);
    setOpenSessionsPanel(false);
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;
    setUploadError('');
    if (!selected?.localImageId) {
      setLocalImgData(null);
      return;
    }
    getLocalImage(selected.localImageId)
      .then(data => {
        if (!cancelled) setLocalImgData(data);
      })
      .catch(() => {
        if (!cancelled) setLocalImgData(null);
      });
    return () => { cancelled = true; };
  }, [selected?.id, selected?.localImageId]);

  const handleLocalFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selected || !onSetLocalImage) return;
    setUploadingImg(true);
    setUploadError('');
    setImgError(false);
    try {
      const saved = await onSetLocalImage(module.id, selected.id, file, { compress: compressOnUpload });
      setLocalImgData(saved);
      if (saved?.id && saved?.dataUrl) {
        setLocalThumbs(prev => ({ ...prev, [saved.id]: saved.dataUrl }));
      }
    } catch (err) {
      setUploadError(err?.message || 'No se pudo procesar la imagen.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleClearLocalImage = () => {
    if (!selected || !onClearLocalImage) return;
    onClearLocalImage(module.id, selected.id);
    setLocalImgData(null);
  };

  const activeImageSrc = localImgData?.dataUrl || selected?.imageUrl || '';

  const handleCreate = (type) => {
    const newId = onAddResource(module.id, type);
    setSelectedId(newId);
    setImgError(false);
    if (filterType !== 'all' && filterType !== type) {
      setFilterType('all');
    }
  };

  const handleDelete = (id) => {
    onRemoveResource(module.id, id);
    if (selectedId === id) setSelectedId(null);
  };

  const toggleListSide = () => {
    setListSide(prev => (prev === 'left' ? 'right' : 'left'));
  };

  // Encounter enemies helpers
  const addEnemyRow = () => {
    if (!selected) return;
    const next = [
      ...(selected.enemies || []),
      { id: generateId(), name: '', count: 1, hp: '', ac: '' },
    ];
    onUpdateResource(module.id, selected.id, { enemies: next });
  };

  const updateEnemyRow = (enemyId, fields) => {
    if (!selected) return;
    const next = (selected.enemies || []).map(e =>
      e.id !== enemyId ? e : { ...e, ...fields }
    );
    onUpdateResource(module.id, selected.id, { enemies: next });
  };

  const removeEnemyRow = (enemyId) => {
    if (!selected) return;
    const next = (selected.enemies || []).filter(e => e.id !== enemyId);
    onUpdateResource(module.id, selected.id, { enemies: next });
  };

  const nonCharCount = resources.filter(r => r.type !== 'character').length;

  return (
    <div className="flex flex-col gap-3.5">
      {/* Compact contextual toolbar */}
      <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-2.5 flex flex-col gap-2.5 shadow-sm">
        {/* Row 1: Category tabs + Contextual creation actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors border ${
                filterType === 'all'
                  ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                  : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
              }`}
            >
              Todos ({nonCharCount})
            </button>
            {RESOURCE_TYPES.map(t => {
              const isChar = t.id === 'character';
              const count = resources.filter(r => r.type === t.id).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterType(t.id)}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5 border ${
                    filterType === t.id
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className={`ph-bold ${t.icon} text-xs`}></i>
                  <span>{isChar ? 'Personajes' : `${t.label} (${count})`}</span>
                </button>
              );
            })}
          </div>

          {/* Contextual primary actions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {filterType === 'character' ? (
              <>
                {onOpenAddEntity && (
                  <button
                    type="button"
                    onClick={onOpenAddEntity}
                    className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] shadow-sm transition-colors"
                    title="Añadir una nueva criatura, enemigo, PNJ o PJ"
                  >
                    <i className="ph-bold ph-plus-circle text-xs"></i>
                    <span>Nueva Entidad</span>
                  </button>
                )}
                {onOpenCharCreator && (
                  <button
                    type="button"
                    onClick={onOpenCharCreator}
                    className="flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] shadow-sm transition-colors"
                    title="Crear un Personaje Jugador paso a paso con el asistente"
                  >
                    <i className="ph-bold ph-sparkle text-xs text-[#f2c96d]"></i>
                    <span>Crear PJ (Asistente)</span>
                  </button>
                )}
              </>
            ) : filterType === 'all' ? (
              RESOURCE_TYPES.filter(t => t.id !== 'character').map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleCreate(t.id)}
                  className="text-[11px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                >
                  <i className={`ph-bold ${t.icon} text-xs`}></i>
                  <span>+ {t.id === 'map' ? 'Mapa' : t.label}</span>
                </button>
              ))
            ) : (
              (() => {
                const activeMeta = TYPE_META[filterType];
                if (!activeMeta) return null;
                const label =
                  filterType === 'map'
                    ? 'Nuevo Mapa'
                    : filterType === 'description'
                    ? 'Nueva Descripción'
                    : 'Nuevo Encuentro';
                return (
                  <button
                    type="button"
                    onClick={() => handleCreate(filterType)}
                    className="text-[11px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-3 py-1 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                  >
                    <i className={`ph-bold ${activeMeta.icon} text-xs`}></i>
                    <span>+ {label}</span>
                  </button>
                );
              })()
            )}
          </div>
        </div>

        {/* Row 2: Search, Session filter, Sort, Side toggle (hidden when in Personajes roster) */}
        {filterType !== 'character' && (
          <div className="flex flex-wrap gap-2 items-center justify-between pt-2 border-t border-[#8b6914]/20">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-44 sm:w-52">
                <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar recurso..."
                  className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-7 pr-2.5 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
                />
              </div>

              {sessions.length > 0 && (
                <label className="flex items-center gap-1.5 text-[10px] font-bold text-[#6b4c2a]">
                  <span>Sesión:</span>
                  <select
                    value={filterSessionId}
                    onChange={e => setFilterSessionId(e.target.value)}
                    className="text-[11px] font-semibold bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer max-w-[160px]"
                  >
                    <option value="all">Todas</option>
                    {sessions.map(s => (
                      <option key={s.id} value={s.id}>
                        #{s.sessionNumber} {s.title || `Sesión ${s.sessionNumber}`}
                      </option>
                    ))}
                    <option value="unassigned">Sin asignar</option>
                  </select>
                </label>
              )}

              <label className="flex items-center gap-1.5 text-[10px] font-bold text-[#6b4c2a]">
                <span>Ordenar:</span>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value)}
                  className="text-[11px] font-semibold bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer"
                >
                  <option value="type">Por tipo</option>
                  <option value="recent">Más recientes</option>
                  <option value="alpha">Alfabético (A-Z)</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={toggleListSide}
              className="text-[10px] font-bold bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/35 px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1.5"
              title="Cambiar lado de la columna de recursos"
            >
              <i className={`ph-bold ${listSide === 'left' ? 'ph-sidebar-simple' : 'ph-sidebar-simple-fill'} text-xs text-[#8b6914]`}></i>
              <span>Lista: {listSide === 'left' ? 'Izquierda' : 'Derecha'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Full interactive Entity Preparation Roster (PJ, PNJ, Enemigos & Bosses) inside Personajes */}
      {filterType === 'character' ? (
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#f0e6cc]/70 p-3 shadow-sm">
          {entityRosterView}
        </div>
      ) : (
      /* Side-by-side workspace: scrollable resource column (left or right) + central editor */
      <div
        className={`flex flex-col sm:flex-row gap-4 items-start ${
          listSide === 'right' ? 'sm:flex-row-reverse' : ''
        }`}
      >
        {/* Resource column */}
        <div className="w-full sm:w-56 md:w-64 lg:w-72 flex-shrink-0 bg-[#f0e6cc]/70 border border-[#8b6914]/25 rounded-xl p-2 flex flex-col gap-1.5 max-h-[65vh] overflow-y-auto custom-scrollbar">
          {sortedAndFiltered.length === 0 ? (
            <div className="p-5 text-center">
              <i className="ph-bold ph-books text-2xl text-[#8b6914]/50 mb-1 block"></i>
              <p className="text-xs text-[#6b4c2a]">
                {resources.length === 0
                  ? 'Tu biblioteca está vacía.'
                  : 'Sin resultados para este filtro.'}
              </p>
              <p className="text-[10px] text-[#8b6914] mt-1">
                Crea mapas, descripciones, personajes o encuentros arriba.
              </p>
            </div>
          ) : (
            sortedAndFiltered.map((r, idx) => {
              const meta = TYPE_META[r.type] || TYPE_META.description;
              const isSelected = r.id === selectedId;
              const prevType = idx > 0 ? sortedAndFiltered[idx - 1].type : null;
              const showGroupHeader = sortBy === 'type' && filterType === 'all' && r.type !== prevType;
              const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
              const linkedSessions = resourceSessionsMap.get(r.id) || [];
              const liveSharedCount = sessionActive
                ? (sessionSharedResources?.[r.id]?.targetCreatureIds?.length || 0)
                : 0;

              return (
                <div key={r.id} className="flex flex-col gap-1">
                  {showGroupHeader && (
                    <div className="flex items-center gap-1.5 px-1.5 pt-1.5 pb-0.5 text-[9px] uppercase font-bold tracking-wider text-[#6b4c2a] border-b border-[#8b6914]/20">
                      <i className={`ph-bold ${meta.icon} text-[#8b6914] text-[10px]`}></i>
                      <span>{meta.label}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => { setSelectedId(r.id); setImgError(false); }}
                    className={`w-full text-left p-2 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-[#e8d4a8] border-[#8b6914] shadow-sm'
                        : 'bg-[#faf4e8] border-[#8b6914]/20 hover:bg-[#f0e6cc]'
                    }`}
                  >
                    {thumbSrc && r.type === 'map' && (
                      <div className="w-full h-20 rounded-md overflow-hidden mb-1.5 border border-[#8b6914]/25 bg-black/20">
                        <img
                          src={thumbSrc}
                          alt={r.title || 'Mapa'}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    )}
                    <div className="flex items-start gap-2">
                      {thumbSrc && r.type !== 'map' && (
                        <div className="w-11 h-11 rounded-md overflow-hidden flex-shrink-0 border border-[#8b6914]/25 bg-black/20">
                          <img
                            src={thumbSrc}
                            alt={r.title || 'Recurso'}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${meta.badgeCls}`}>
                              <i className={`ph-bold ${meta.icon} text-[9px]`}></i>
                              {meta.id === 'map' ? 'Mapa' : meta.label}
                            </span>
                            {r.type === 'description' && SUBTYPE_META[r.subtype] && (
                              <span className="text-[8px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                                {SUBTYPE_META[r.subtype].label}
                              </span>
                            )}
                            {r.type === 'encounter' && DIFFICULTY_META[r.difficulty] && (
                              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border ${DIFFICULTY_META[r.difficulty].cls}`}>
                                {DIFFICULTY_META[r.difficulty].label}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            {liveSharedCount > 0 ? (
                              <span
                                className="inline-flex items-center gap-1 text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35"
                                title={`Visible ahora en ${liveSharedCount} ${liveSharedCount === 1 ? 'celular' : 'celulares'}`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]"></span>
                                {liveSharedCount}
                              </span>
                            ) : (r.sharedWith || []).length > 0 ? (
                              <i
                                className="ph-bold ph-device-mobile text-[#1a3a6b] text-xs"
                                title={`Preparado para ${(r.sharedWith || []).length} ${(r.sharedWith || []).length === 1 ? 'jugador' : 'jugadores'}`}
                              ></i>
                            ) : null}
                          </div>
                        </div>
                        <div className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1 truncate">
                          {r.title || 'Sin título'}
                        </div>
                        {r.type === 'encounter' && (r.enemies || []).length > 0 && (
                          <div className="text-[10px] text-[#7a1c1c] mt-0.5 truncate">
                            {(r.enemies || []).map(e => `${e.count || 1}x ${e.name || 'Enemigo'}`).join(', ')}
                          </div>
                        )}
                        {r.content && (
                          <p className="text-[10px] text-[#6b4c2a] mt-0.5 line-clamp-1">
                            {r.content}
                          </p>
                        )}
                        {linkedSessions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {linkedSessions.map(s => (
                              <span
                                key={s.id}
                                className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-[#8b6914]/15 text-[#6b4c2a]"
                                title={s.title || `Sesión ${s.sessionNumber}`}
                              >
                                #{s.sessionNumber}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Central editor */}
        <div className="flex-1 min-w-0 w-full">
          {selected ? (
            <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 shadow-sm flex flex-col gap-3.5">
              {/* Header row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <select
                      value={selected.type}
                      onChange={e => onUpdateResource(module.id, selected.id, { type: e.target.value })}
                      className="text-[10px] font-bold bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
                    >
                      {RESOURCE_TYPES.map(t => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>

                    {/* Subtype selector for Descriptions */}
                    {selected.type === 'description' && (
                      <select
                        value={selected.subtype || 'place'}
                        onChange={e => onUpdateResource(module.id, selected.id, { subtype: e.target.value })}
                        className="text-[10px] font-bold bg-white/80 border border-[#1a3a6b]/35 rounded px-2 py-1 text-[#1a3a6b] focus:outline-none cursor-pointer"
                      >
                        {DESCRIPTION_SUBTYPES.map(s => (
                          <option key={s.id} value={s.id}>{s.label}</option>
                        ))}
                      </select>
                    )}

                    {/* Attitude selector for Characters */}
                    {selected.type === 'character' && (
                      <select
                        value={selected.attitude || 'neutral'}
                        onChange={e => onUpdateResource(module.id, selected.id, { attitude: e.target.value })}
                        className="text-[10px] font-bold bg-white/80 border border-[#4a1c6b]/35 rounded px-2 py-1 text-[#4a1c6b] focus:outline-none cursor-pointer"
                      >
                        {CHARACTER_ATTITUDES.map(a => (
                          <option key={a.id} value={a.id}>Actitud: {a.label}</option>
                        ))}
                      </select>
                    )}

                    {/* Difficulty selector for Encounters */}
                    {selected.type === 'encounter' && (
                      <select
                        value={selected.difficulty || 'medium'}
                        onChange={e => onUpdateResource(module.id, selected.id, { difficulty: e.target.value })}
                        className="text-[10px] font-bold bg-white/80 border border-[#7a1c1c]/35 rounded px-2 py-1 text-[#7a1c1c] focus:outline-none cursor-pointer"
                      >
                        {ENCOUNTER_DIFFICULTIES.map(d => (
                          <option key={d.id} value={d.id}>Dificultad: {d.label}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  <input
                    type="text"
                    value={selected.title}
                    onChange={e => onUpdateResource(module.id, selected.id, { title: e.target.value })}
                    placeholder={
                      selected.type === 'map'
                        ? 'Nombre del mapa o plano (ej. Cueva de Cragmaw)...'
                        : selected.type === 'character'
                        ? 'Nombre del PNJ (ej. Gundren Rockseeker)...'
                        : selected.type === 'encounter'
                        ? 'Nombre del encuentro (ej. Emboscada Goblin)...'
                        : 'Título de la descripción (ej. Cofre con trampa, Espada rúnica)...'
                    }
                    className="font-cinzel font-bold text-base bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] w-full pb-1"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(selected.id)}
                  className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1"
                  title="Eliminar recurso"
                >
                  <i className="ph-bold ph-trash text-base"></i>
                </button>
              </div>

              {/* Compact collapsible pills for Share to Phones & Assign to Sessions */}
              {(() => {
                const liveCount = sessionActive
                  ? (sessionSharedResources?.[selected.id]?.targetCreatureIds?.length || 0)
                  : 0;
                const plannedShareCount = (selected.sharedWith || []).length;
                const assignedSessions = resourceSessionsMap.get(selected.id) || [];

                return (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {selected.type !== 'character' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenSharePanel(v => !v);
                            setOpenSessionsPanel(false);
                          }}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                            openSharePanel
                              ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                              : liveCount > 0
                              ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35 hover:bg-[#1a5c2a]/25'
                              : plannedShareCount > 0
                              ? 'bg-[#b45309]/15 text-[#92400e] border-[#b45309]/40'
                              : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          <i className="ph-bold ph-device-mobile text-xs"></i>
                          <span>
                            {liveCount > 0
                              ? `En celular (${liveCount})`
                              : plannedShareCount > 0
                              ? `Celulares (${plannedShareCount})`
                              : 'Compartir a celulares'}
                          </span>
                          <i className={`ph-bold ${openSharePanel ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                        </button>
                      )}

                      {onToggleLinkedResource && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenSessionsPanel(v => !v);
                            setOpenSharePanel(false);
                          }}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-colors inline-flex items-center gap-1.5 ${
                            openSessionsPanel
                              ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                              : assignedSessions.length > 0
                              ? 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/40 hover:bg-[#e8d4a8]'
                              : 'bg-[#f0e6cc] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                          }`}
                        >
                          <i className="ph-bold ph-calendar-check text-xs"></i>
                          <span>
                            {assignedSessions.length > 0
                              ? `Sesiones (${assignedSessions.map(s => `#${s.sessionNumber}`).join(', ')})`
                              : 'Asignar a sesiones'}
                          </span>
                          <i className={`ph-bold ${openSessionsPanel ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                        </button>
                      )}
                    </div>

                    {openSharePanel && selected.type !== 'character' && (
                      <ResourceShareBar
                        module={module}
                        resource={selected}
                        sessionActive={sessionActive}
                        sessionId={sessionId}
                        sessionPlayerUrls={sessionPlayerUrls}
                        sessionSharedResources={sessionSharedResources}
                        onUpdateResource={onUpdateResource}
                      />
                    )}

                    {openSessionsPanel && onToggleLinkedResource && (
                      <div className="bg-[#f0e6cc]/65 border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1.5">
                            <i className="ph-bold ph-calendar-check text-[#8b6914] text-xs"></i>
                            Asignar a sesiones (precarga en el VTT)
                          </span>
                          <span className="text-[9.5px] text-[#8b6914]">
                            {assignedSessions.length} asignadas
                          </span>
                        </div>
                        {sessions.length === 0 ? (
                          <p className="text-[11px] text-[#8b6914] italic">
                            Crea una sesión en la subpestaña <strong>Sesiones</strong> para agrupar este recurso en un día de juego.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {sessions.map(s => {
                              const isLinked = (s.linkedResourceIds || []).includes(selected.id);
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => onToggleLinkedResource(module.id, s.id, selected.id)}
                                  className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1.5 ${
                                    isLinked
                                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914] font-bold'
                                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                                  }`}
                                >
                                  <i className={`ph-bold ${isLinked ? 'ph-check-square' : 'ph-square'} text-xs`}></i>
                                  <span>#{s.sessionNumber} {s.title || `Sesión ${s.sessionNumber}`}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Character role / faction */}
              {selected.type === 'character' && (
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#4a1c6b] block mb-1 tracking-wider">
                    Rol, ocupación o facción
                  </label>
                  <input
                    type="text"
                    value={selected.role || ''}
                    onChange={e => onUpdateResource(module.id, selected.id, { role: e.target.value })}
                    placeholder="Ej. Posadero de Phandalin, Líder de los Capas Rojas..."
                    className="w-full text-xs bg-white/70 border border-[#8b6914]/30 rounded px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#4a1c6b]"
                  />
                </div>
              )}

              {/* Encounter enemies list */}
              {selected.type === 'encounter' && (
                <div className="bg-[#f0e6cc]/70 border border-[#7a1c1c]/25 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[9px] uppercase font-bold text-[#7a1c1c] tracking-wider flex items-center gap-1">
                      <i className="ph-bold ph-skull"></i>
                      Enemigos / Criaturas del encuentro
                    </label>
                    <button
                      type="button"
                      onClick={addEnemyRow}
                      className="text-[10px] font-bold bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8] px-2 py-0.5 rounded flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[9px]"></i> Añadir enemigo
                    </button>
                  </div>

                  {(selected.enemies || []).length === 0 ? (
                    <p className="text-[11px] text-[#8b6914] italic">
                      Añade las criaturas que aparecerán en este encuentro (cantidad, nombre, PV y CA de referencia).
                    </p>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {(selected.enemies || []).map(enemy => (
                        <div key={enemy.id} className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 bg-[#faf4e8] border border-[#8b6914]/25 rounded-lg p-1.5">
                          <input
                            type="number"
                            min="1"
                            max="99"
                            value={enemy.count ?? 1}
                            onChange={e => updateEnemyRow(enemy.id, { count: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                            title="Cantidad"
                            className="w-12 text-center text-xs font-bold bg-white/80 border border-[#8b6914]/30 rounded py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <span className="text-[10px] text-[#8b6914] font-bold">x</span>
                          <input
                            type="text"
                            value={enemy.name || ''}
                            onChange={e => updateEnemyRow(enemy.id, { name: e.target.value })}
                            placeholder="Ej. Goblin arquero"
                            className="flex-1 min-w-[120px] text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
                          />
                          <input
                            type="text"
                            value={enemy.hp || ''}
                            onChange={e => updateEnemyRow(enemy.id, { hp: e.target.value })}
                            placeholder="PV"
                            className="w-14 text-center text-xs bg-white/80 border border-[#8b6914]/30 rounded px-1.5 py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={enemy.ac || ''}
                            onChange={e => updateEnemyRow(enemy.id, { ac: e.target.value })}
                            placeholder="CA"
                            className="w-14 text-center text-xs bg-white/80 border border-[#8b6914]/30 rounded px-1.5 py-1 text-[#2c1a0e] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => removeEnemyRow(enemy.id)}
                            className="text-[#a08060] hover:text-[#7a1c1c] p-1"
                            title="Quitar enemigo"
                          >
                            <i className="ph-bold ph-x text-xs"></i>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Sync Encounter <-> Combat & Tactical Map */}
              {selected.type === 'encounter' && (
                <div className="bg-[#e8f0f8]/75 border border-[#1a3a6b]/30 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-[9.5px] uppercase font-bold text-[#1a3a6b] tracking-wider flex items-center gap-1.5">
                      <i className="ph-bold ph-map-trifold text-xs"></i>
                      Mapa táctico y lanzamiento a Combate
                    </label>
                    {selected.linkedMapId && onOpenTacticalMap && (() => {
                      const linked = availableMaps.find(m => m.id === selected.linkedMapId);
                      return linked ? (
                        <button
                          type="button"
                          onClick={() => onOpenTacticalMap(linked.resource)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                        >
                          <i className="ph-bold ph-arrow-square-out text-[10px]"></i>
                          Solo abrir mapa
                        </button>
                      ) : null;
                    })()}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <select
                      value={selected.linkedMapId || ''}
                      onChange={e => onUpdateResource(module.id, selected.id, { linkedMapId: e.target.value || '' })}
                      className="flex-1 bg-white/90 border border-[#1a3a6b]/35 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                    >
                      <option value="">— Sin mapa táctico vinculado —</option>
                      {availableMaps.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.sameModule ? m.title : `${m.moduleName} · ${m.title}`}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5c3317] cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={clearEnemiesOnLaunch}
                        onChange={e => setClearEnemiesOnLaunch(e.target.checked)}
                        className="accent-[#7a1c1c]"
                      />
                      Reemplazar enemigos previos
                    </label>
                  </div>

                  {onLaunchEncounterToCombat && (
                    <div className="flex items-center gap-2 flex-wrap pt-0.5">
                      <button
                        type="button"
                        onClick={() => onLaunchEncounterToCombat(selected, { openMap: false, clearPrevEnemies: clearEnemiesOnLaunch })}
                        disabled={(selected.enemies || []).filter(e => (e?.name || '').trim()).length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8] text-xs font-bold transition-colors disabled:opacity-40 shadow-sm"
                      >
                        <i className="ph-bold ph-swords text-sm"></i>
                        <span>Enviar a Combate</span>
                      </button>
                      {selected.linkedMapId && (
                        <button
                          type="button"
                          onClick={() => onLaunchEncounterToCombat(selected, { openMap: true, clearPrevEnemies: clearEnemiesOnLaunch })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-white text-xs font-bold transition-colors shadow-sm"
                          title="Carga los enemigos en Combate, abre el mapa vinculado y coloca las peanas faltantes en el tablero"
                        >
                          <i className="ph-bold ph-map-trifold text-sm"></i>
                          <span>Lanzar Combate + Mapa</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Image: local upload (IndexedDB + auto-compress) or external URL */}
              <div className="bg-[#f0e6cc]/55 border border-[#8b6914]/25 rounded-xl p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                    {selected.type === 'map'
                      ? 'Imagen del mapa / plano / dibujo'
                      : selected.type === 'character'
                      ? 'Retrato del personaje (opcional)'
                      : selected.type === 'encounter'
                      ? 'Mapa táctico o referencia visual (opcional)'
                      : 'Imagen del recurso (opcional)'}
                  </label>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLocalFileChange}
                      className="hidden"
                    />
                    <label
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#6b4c2a] bg-[#faf4e8] border border-[#8b6914]/30 px-2 py-1 rounded-lg cursor-pointer select-none hover:bg-[#e8d4a8]/60 transition-colors"
                      title="Si está desactivado, guarda el archivo en calidad original sin comprimir (ideal para imprimir en grande)"
                    >
                      <input
                        type="checkbox"
                        checked={compressOnUpload}
                        onChange={e => setCompressOnUpload(e.target.checked)}
                        className="accent-[#1a3a6b] w-3 h-3 cursor-pointer"
                      />
                      <span>Comprimir al subir</span>
                    </label>
                    <button
                      type="button"
                      disabled={uploadingImg}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] disabled:opacity-50 text-[#f2e0b6] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                    >
                      <i className={`ph-bold ${uploadingImg ? 'ph-spinner animate-spin' : 'ph-upload-simple'}`}></i>
                      <span>{uploadingImg ? (compressOnUpload ? 'Compactando...' : 'Guardando...') : 'Subir desde PC'}</span>
                    </button>

                    {selected.localImageId && (
                      <button
                        type="button"
                        onClick={handleClearLocalImage}
                        className="text-[10px] font-bold bg-[#faf4e8] hover:bg-[#7a1c1c]/10 text-[#7a1c1c] border border-[#7a1c1c]/30 px-2 py-1 rounded-lg flex items-center gap-1 transition-colors"
                        title="Quitar imagen local"
                      >
                        <i className="ph-bold ph-trash text-[10px]"></i>
                        Quitar local
                      </button>
                    )}

                    {activeImageSrc && (
                      <>
                        <button
                          type="button"
                          onClick={() => setMapEditorOpen(true)}
                          className={`text-[10px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors border ${
                            hasCustomMapConfig(selected.mapConfig)
                              ? 'bg-[#8b6914] hover:bg-[#6b4c2a] text-[#faf4e8] border-[#8b6914]'
                              : 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/45'
                          }`}
                          title="Ajustar encuadre, recorte, rotación y cuadrícula (cuadrados o hexágonos)"
                        >
                          <i className="ph-bold ph-hexagon"></i>
                          <span>Encuadre y Grid</span>
                        </button>
                        {onOpenTacticalMap && (
                          <button
                            type="button"
                            onClick={() => onOpenTacticalMap({ ...selected, moduleId: module?.id, moduleName: module?.name })}
                            className="text-[10px] font-bold bg-[#7a3c10] hover:bg-[#5c2c0a] text-[#faf4e8] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                            title="Abrir este mapa en el Tablero Táctico con las peanas del encuentro"
                          >
                            <i className="ph-bold ph-users-three"></i>
                            <span>Peanas</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setZoomImageUrl(activeImageSrc)}
                          className="text-[10px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
                          title="Abrir visor interactivo (zoom, arrastre y regla)"
                        >
                          <i className="ph-bold ph-magnifying-glass-plus"></i>
                          Ampliar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {localImgData && (
                  <div className="text-[10px] text-[#1a5c2a] flex flex-wrap items-center gap-1.5">
                    <i className="ph-bold ph-hard-drive"></i>
                    <span>
                      Guardada en tu PC ({formatBytes(localImgData.sizeBytes)}
                      {localImgData.width && localImgData.height ? `, ${localImgData.width}×${localImgData.height} px` : ''})
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[9px] border ${
                        localImgData.compressed
                          ? 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/30'
                          : 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35'
                      }`}
                    >
                      {localImgData.compressed ? 'Comprimida' : 'Calidad original (impresión)'}
                    </span>
                  </div>
                )}

                {uploadError && (
                  <div className="text-[11px] text-[#7a1c1c] flex items-center gap-1">
                    <i className="ph-bold ph-warning-circle"></i>
                    <span>{uploadError}</span>
                  </div>
                )}

                <input
                  type="url"
                  value={selected.imageUrl || ''}
                  onChange={e => {
                    setImgError(false);
                    onUpdateResource(module.id, selected.id, { imageUrl: e.target.value });
                  }}
                  placeholder="O pega un enlace URL de imagen (https://ejemplo.com/imagen.jpg)"
                  className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                />

                {activeImageSrc && (
                  <div className="mt-1 rounded-lg overflow-hidden border border-[#8b6914]/30 bg-[#2c1a0e]/5">
                    {imgError ? (
                      <div className="p-4 text-center text-xs text-[#7a1c1c]">
                        <i className="ph-bold ph-warning-circle text-base block mb-1"></i>
                        No se pudo cargar la vista previa de ese enlace. Verifica que sea una URL directa a una imagen.
                      </div>
                    ) : (
                      <>
                        <MapCanvasView
                          src={activeImageSrc}
                          mapConfig={selected.mapConfig || null}
                          alt={selected.title || 'Vista previa del recurso'}
                          title={selected.title || 'mapa'}
                          maxHeightClass="max-h-72"
                          onError={() => setImgError(true)}
                          onClick={() => setZoomImageUrl(activeImageSrc)}
                        />
                        {hasCustomMapConfig(selected.mapConfig) && (
                          <div className="px-2.5 py-1 bg-[#e8d4a8]/70 border-t border-[#8b6914]/25 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#6b4c2a]">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <i className="ph-bold ph-sliders text-[#8b6914]"></i>
                              {selected.mapConfig?.grid?.type && selected.mapConfig.grid.type !== 'none'
                                ? `${GRID_TYPES.find(g => g.id === selected.mapConfig.grid.type)?.label || 'Grid'} · ${selected.mapConfig.grid.columns} cols · ${formatScaleLabel(selected.mapConfig.grid)}`
                                : 'Encuadre personalizado activo'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setMapEditorOpen(true)}
                              className="font-bold text-[#1a3a6b] hover:underline"
                            >
                              Editar
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Main content */}
              <div>
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                  {selected.type === 'description'
                    ? 'Descripción visible / Texto para los jugadores'
                    : selected.type === 'character'
                    ? 'Apariencia, personalidad y voz'
                    : selected.type === 'encounter'
                    ? 'Terreno, tácticas y desarrollo del encuentro'
                    : 'Descripción o leyenda del mapa'}
                </label>
                <textarea
                  value={selected.content || ''}
                  onChange={e => onUpdateResource(module.id, selected.id, { content: e.target.value })}
                  placeholder={
                    selected.type === 'description'
                      ? 'Escribe lo que ven, escuchan o descubren los jugadores...'
                      : selected.type === 'character'
                      ? 'Rasgos físicos, forma de hablar, gestos característicos...'
                      : selected.type === 'encounter'
                      ? 'Cómo empieza el encuentro, cobertura, terreno difícil, estrategia de los enemigos...'
                      : 'Detalles o leyenda de este mapa...'
                  }
                  rows={selected.type === 'map' ? 3 : 5}
                  className={`w-full rounded p-2.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] custom-scrollbar ${
                    selected.type === 'description'
                      ? 'bg-[#f5ead4] border-l-4 border border-[#8b6914]/40 border-l-[#8b6914] italic'
                      : 'bg-white/70 border border-[#8b6914]/30'
                  }`}
                />
              </div>

              {/* Character key dialogue */}
              {selected.type === 'character' && (
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#4a1c6b] block mb-1 tracking-wider">
                    Diálogos o frases clave (opcional)
                  </label>
                  <textarea
                    value={selected.dialogue || ''}
                    onChange={e => onUpdateResource(module.id, selected.id, { dialogue: e.target.value })}
                    placeholder='"Si cruzan el puente al anochecer, no miren hacia el barranco..."'
                    rows={3}
                    className="w-full bg-[#f5ead4]/70 border border-[#4a1c6b]/25 rounded p-2 text-xs text-[#2c1a0e] italic focus:outline-none focus:border-[#4a1c6b] custom-scrollbar"
                  />
                </div>
              )}

              {/* Private DM notes */}
              <div>
                <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-1 tracking-wider">
                  <i className="ph-bold ph-lock-simple mr-1"></i>
                  {selected.type === 'encounter'
                    ? 'Notas privadas del DM (botín, consecuencias, refuerzos)'
                    : selected.type === 'character'
                    ? 'Secretos y motivaciones (solo DM)'
                    : 'Notas secretas del DM (CDs, trampas, propiedades ocultas)'}
                </label>
                <textarea
                  value={selected.dmNotes || ''}
                  onChange={e => onUpdateResource(module.id, selected.id, { dmNotes: e.target.value })}
                  placeholder="Información que solo tú ves..."
                  rows={3}
                  className="w-full bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c] custom-scrollbar"
                />
              </div>

              {/* Tags */}
              <div>
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                  Etiquetas (opcional)
                </label>
                <input
                  type="text"
                  value={selected.tags || ''}
                  onChange={e => onUpdateResource(module.id, selected.id, { tags: e.target.value })}
                  placeholder="Ej. bosque, mazmorra, pista, jefe"
                  className="w-full text-xs bg-white/70 border border-[#8b6914]/30 rounded px-2.5 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />
              </div>
            </div>
          ) : (
            <div className="bg-[#faf4e8]/60 border border-dashed border-[#8b6914]/30 rounded-xl p-10 text-center">
              <i className="ph-bold ph-cursor-click text-2xl text-[#8b6914]/50 mb-2 block"></i>
              <p className="text-xs text-[#6b4c2a]">
                Selecciona un recurso de la columna lateral para editarlo aquí, o crea uno nuevo arriba.
              </p>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Interactive Map / Image Lightbox (Zoom, Pan, Ruler, Live Grid, PNG Export) */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative w-full max-w-6xl h-[88vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <MapCanvasView
              src={zoomImageUrl}
              mapConfig={selected?.mapConfig || null}
              alt={selected?.title || 'Vista ampliada'}
              title={selected?.title || 'mapa'}
              interactive={true}
              showDownload={true}
              onClose={() => setZoomImageUrl(null)}
            />
          </div>
        </div>
      )}

      {/* Map Studio Modal: Non-destructive Crop, Rotation & Square/Hex Grid */}
      {mapEditorOpen && selected && activeImageSrc && (
        <MapEditorModal
          imageSrc={activeImageSrc}
          initialConfig={selected.mapConfig || null}
          title={selected.title || 'Mapa'}
          onSave={nextConfig => {
            onUpdateResource(module.id, selected.id, { mapConfig: nextConfig });
            setMapEditorOpen(false);
          }}
          onClose={() => setMapEditorOpen(false)}
        />
      )}
    </div>
  );
}

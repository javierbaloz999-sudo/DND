import { useState, useMemo, useEffect, useRef } from 'react';
import monstersData from '../data/monsters.json';
import { monsterIcons } from '../icons/index.js';
import TokenAvatar from './TokenAvatar.jsx';
import { resolveTokenForCreature } from '../utils/tokenGalleryMatcher.js';
import {
  loadCustomMonsters,
  deleteCustomMonster,
  loadModuleCompendiums,
  createModuleCompendium,
  deleteModuleCompendium,
  deleteMonsterFromModule,
  exportModuleCompendium,
  importModuleCompendiumFromJson,
} from '../utils/customMonsters.js';

const CR_BUCKETS = [
  { label: 'Todos',            test: () => true },
  { label: 'Bajo (0–2)',       test: (cr) => ['0','1/8','1/4','1/2','1','2'].includes(String(cr)) },
  { label: 'Medio (3–8)',      test: (cr) => ['3','4','5','6','7','8'].includes(String(cr)) },
  { label: 'Alto (9–16)',      test: (cr) => ['9','10','11','12','13','14','15','16'].includes(String(cr)) },
  { label: 'Legendario (17+)', test: (cr) => parseInt(cr, 10) >= 17 },
];

const TYPE_LABELS = { '': 'Todos', enemy: 'Enemigo', boss: 'Jefe', neutral: 'PNJ' };

const MONSTER_TYPES = [
  { key: '',            label: 'Todos' },
  { key: 'aberration',  label: 'Aberración' },
  { key: 'beast',       label: 'Bestia' },
  { key: 'celestial',   label: 'Celestial' },
  { key: 'construct',   label: 'Constructo' },
  { key: 'dragon',      label: 'Dragón' },
  { key: 'elemental',   label: 'Elemental' },
  { key: 'fae',         label: 'Hada' },
  { key: 'fiend',       label: 'Demonio' },
  { key: 'giant',       label: 'Gigante' },
  { key: 'humanoid',    label: 'Humanoide' },
  { key: 'monstrosity', label: 'Monstruo' },
  { key: 'ooze',        label: 'Cieno' },
  { key: 'plant',       label: 'Planta' },
  { key: 'undead',      label: 'No-muerto' },
];

const PAGE_SIZE = 60;

const normalizeText = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function MonsterPickerModal({ onSelect, onClose }) {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'custom' | 'modules'
  const [search, setSearch] = useState('');
  const [crBucket, setCrBucket] = useState(0);
  const [typeFilter, setTypeFilter] = useState('');
  const [monsterTypeFilter, setMonsterTypeFilter] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const [customMonsters, setCustomMonsters] = useState(() => loadCustomMonsters());
  const [modules, setModules] = useState(() => loadModuleCompendiums());
  const [activeModuleId, setActiveModuleId] = useState(() => loadModuleCompendiums()[0]?.id || null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [confirmDeleteModId, setConfirmDeleteModId] = useState(null);
  const [importMsg, setImportMsg] = useState(null);
  const fileInputRef = useRef(null);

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

  const activeModule = useMemo(
    () => modules.find(m => m.id === activeModuleId) || modules[0] || null,
    [modules, activeModuleId]
  );

  const sourceList = useMemo(() => {
    if (activeTab === 'custom') return customMonsters;
    if (activeTab === 'modules') return activeModule ? activeModule.monsters : [];
    // General tab: general custom monsters + official bestiary (module monsters stay separate!)
    return [...customMonsters, ...monstersData];
  }, [activeTab, customMonsters, activeModule]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return sourceList.filter(m => {
      if (typeFilter && m.type !== typeFilter) return false;
      if (monsterTypeFilter && m.monsterType !== monsterTypeFilter) return false;
      if (!CR_BUCKETS[crBucket].test(m.cr)) return false;
      if (q && !normalizeText(m.name).includes(q)) return false;
      return true;
    });
  }, [sourceList, search, crBucket, typeFilter, monsterTypeFilter]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [activeTab, activeModuleId, search, crBucket, typeFilter, monsterTypeFilter]);

  const handleDeleteCustom = (e, monster) => {
    e.stopPropagation();
    const next = deleteCustomMonster(monster.id || monster.name);
    setCustomMonsters(next);
  };

  const handleDeleteFromModule = (e, monster) => {
    e.stopPropagation();
    if (!activeModule) return;
    const next = deleteMonsterFromModule(activeModule.id, monster.id || monster.name);
    setModules(next);
  };

  const handleCreateFolder = (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const created = createModuleCompendium(newFolderName);
    if (created) {
      const updated = loadModuleCompendiums();
      setModules(updated);
      setActiveModuleId(created.id);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleDeleteFolder = (modId) => {
    const next = deleteModuleCompendium(modId);
    setModules(next);
    if (activeModuleId === modId) {
      setActiveModuleId(next[0]?.id || null);
    }
    setConfirmDeleteModId(null);
  };

  const handleImportModuleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const baseName = file.name.replace(/\.json$/i, '').replace(/^compendio_/i, '').replace(/_/g, ' ');
        const { modules: nextMods, importedModule, count } = importModuleCompendiumFromJson(ev.target.result, baseName);
        setModules(nextMods);
        setActiveModuleId(importedModule.id);
        setActiveTab('modules');
        setImportMsg({ ok: true, text: `Importado "${importedModule.name}" (${count} criaturas)` });
      } catch (err) {
        setImportMsg({ ok: false, text: err.message });
      }
      setTimeout(() => setImportMsg(null), 3500);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const TYPE_BADGE = {
    enemy:   'bg-[#7a1c1c]/10 text-[#7a1c1c] border-[#7a1c1c]/25',
    boss:    'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/25',
    neutral: 'bg-[#8b6914]/10 text-[#8b6914] border-[#8b6914]/25',
  };

  const totalModuleMonsters = modules.reduce((acc, m) => acc + m.monsters.length, 0);
  const displayed = filtered.slice(0, visibleLimit);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manual de Monstruos y Compendios"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden"
        style={{ maxHeight: '88vh' }}
        onClick={e => e.stopPropagation()}
      >
        <input
          type="file"
          accept=".json"
          ref={fileInputRef}
          onChange={handleImportModuleFile}
          style={{ display: 'none' }}
        />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/65">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-book-open-text text-[#7a1c1c]"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Manual y Compendios</span>
          </div>
          <button type="button" onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
            <i className="ph-bold ph-x"></i>
          </button>
        </div>

        {/* Top Scope Tabs */}
        <div className="px-4 pt-2.5 pb-2 bg-[#e8d4a8]/35 border-b border-[#8b6914]/30 grid grid-cols-3 gap-1.5">
          {[
            { id: 'general', label: 'Bestiario',       icon: 'ph-book-open', count: null },
            { id: 'custom',  label: 'Mis Propios',     icon: 'ph-star',      count: customMonsters.length },
            { id: 'modules', label: 'Módulos',         icon: 'ph-folders',   count: totalModuleMonsters },
          ].map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 text-xs font-bold py-1.5 px-2 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                    : 'bg-[#faf4e8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-xs`}></i>
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className={`text-[10px] px-1.5 py-0 rounded-full ${active ? 'bg-[#f2e0b6]/20 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#5c3317]'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Module Folders Strip (only on Módulos tab) */}
        {activeTab === 'modules' && (
          <div className="px-4 py-2.5 bg-[#faf4e8]/75 border-b border-[#8b6914]/30 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {modules.map(mod => {
                const selected = activeModule?.id === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => { setActiveModuleId(mod.id); setConfirmDeleteModId(null); }}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border transition-colors ${
                      selected
                        ? 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c]'
                        : 'bg-[#e8d4a8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#d8c290]'
                    }`}
                  >
                    <i className="ph-bold ph-folder text-xs"></i>
                    <span>{mod.name}</span>
                    <span className="opacity-80 text-[10px]">({mod.monsters.length})</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setCreatingFolder(v => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border border-dashed border-[#1a5c2a]/50 text-[#1a5c2a] bg-[#1a5c2a]/8 hover:bg-[#1a5c2a]/15 transition-colors"
              >
                <i className="ph-bold ph-folder-plus text-xs"></i>
                Nueva carpeta
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border border-[#1a3a6b]/40 text-[#1a3a6b] bg-[#1a3a6b]/8 hover:bg-[#1a3a6b]/15 transition-colors ml-auto"
                title="Importar una carpeta de módulo desde archivo .json"
              >
                <i className="ph-bold ph-upload-simple text-xs"></i>
                Importar .json
              </button>
            </div>

            {creatingFolder && (
              <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  placeholder="Nombre del módulo (ej. Acto 1 - Bosque Negro)"
                  autoFocus
                  className="flex-1 bg-white border border-[#8b6914]/50 rounded-lg px-2.5 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-bold bg-[#1a5c2a] text-[#f2e0b6] rounded-lg"
                >
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => { setCreatingFolder(false); setNewFolderName(''); }}
                  className="px-2 py-1 text-xs font-bold text-[#6b4c2a]"
                >
                  Cancelar
                </button>
              </form>
            )}

            {importMsg && (
              <div className={`text-[11px] font-bold px-2.5 py-1 rounded border ${
                importMsg.ok
                  ? 'bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/35'
                  : 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
              }`}>
                {importMsg.text}
              </div>
            )}

            {activeModule && (
              <div className="flex items-center justify-between pt-1 border-t border-[#8b6914]/20 text-[11px]">
                <span className="font-bold text-[#5c3317] truncate">
                  Carpeta: <span className="text-[#2c1a0e]">{activeModule.name}</span>
                </span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => exportModuleCompendium(activeModule)}
                    disabled={activeModule.monsters.length === 0}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/20 disabled:opacity-40 text-[#1a3a6b] border border-[#1a3a6b]/35"
                    title="Descargar esta carpeta como .json para respaldo o compartir"
                  >
                    <i className="ph-bold ph-download-simple text-xs"></i>
                    Exportar .json
                  </button>

                  {confirmDeleteModId === activeModule.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteModId(null)}
                        className="text-[10px] font-bold text-[#6b4c2a] px-1"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeModule.id)}
                        className="text-[10px] font-bold bg-[#7a1c1c] text-[#f2e0b6] px-2 py-0.5 rounded"
                      >
                        ¿Borrar carpeta?
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteModId(activeModule.id)}
                      className="text-[#7a1c1c]/65 hover:text-[#7a1c1c] p-1 rounded"
                      title="Eliminar carpeta del módulo"
                    >
                      <i className="ph-bold ph-trash text-xs"></i>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Filters */}
        <div className="px-4 pt-2.5 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/40">
          <div className="relative">
            <input
              type="text"
              placeholder="Buscar monstruo (sin tildes necesario)..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
              className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs pl-3 pr-7 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#7a1c1c] focus:outline-none transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8a6d50] hover:text-[#2c1a0e]"
                title="Limpiar búsqueda"
              >
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            )}
          </div>

          {/* CR filter */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-0.5">CR</span>
            {CR_BUCKETS.map((b, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setCrBucket(i)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                  crBucket === i
                    ? 'bg-[#7a1c1c] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          {/* Combat type + Monster type */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Rol</span>
            {Object.entries(TYPE_LABELS).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                  typeFilter === val
                    ? 'bg-[#1a3a6b] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Criatura</span>
            {MONSTER_TYPES.map(({ key, label }) => {
              const active = monsterTypeFilter === key;
              const iconUrl = key ? monsterIcons[key] : null;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMonsterTypeFilter(key)}
                  title={label}
                  className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold transition-colors border ${
                    active
                      ? 'bg-[#5c3317] text-[#f2e0b6] border-[#5c3317]'
                      : 'bg-[#e8d4a8] text-[#6b4c2a] border-transparent hover:text-[#2c1a0e] hover:border-[#8b6914]/40'
                  }`}
                >
                  {iconUrl ? (
                    <img
                      src={iconUrl}
                      alt={label}
                      className={`w-3.5 h-3.5 ${active ? '' : 'svg-ink'}`}
                      style={active ? { filter: 'brightness(0) invert(0.95) sepia(0.2)' } : undefined}
                    />
                  ) : null}
                  {!iconUrl && <span>{label}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div className="overflow-y-auto custom-scrollbar flex-1 p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#6b4c2a] text-center py-8 px-4">
              {activeTab === 'modules' && modules.length === 0
                ? 'Aún no tienes carpetas de módulo. Crea una arriba o guarda un enemigo desde el Inspector en Modo Preparación.'
                : activeTab === 'modules' && activeModule && activeModule.monsters.length === 0
                  ? `La carpeta "${activeModule.name}" está vacía. Edita un enemigo en Modo Preparación y guárdalo aquí.`
                  : activeTab === 'custom' && customMonsters.length === 0
                    ? 'Aún no has guardado monstruos en el Compendio General.'
                    : 'No se encontraron monstruos con esos filtros.'}
            </p>
          ) : (
            <>
              {displayed.map((m, i) => {
                const autoMatch = !m.token ? resolveTokenForCreature(m, 0) : null;
                const displayToken = m.token || autoMatch?.token || '';
                const displayFrame = m.token ? (m.tokenFrame || 'auto') : (autoMatch?.tokenFrame || 'none');
                const displayMode = m.token ? (m.tokenMode || 'circle') : (autoMatch?.tokenMode || 'circle');
                const handlePick = () => {
                  onSelect(
                    m.token || !autoMatch
                      ? m
                      : { ...m, token: autoMatch.token, tokenFrame: autoMatch.tokenFrame, tokenMode: autoMatch.tokenMode }
                  );
                };
                return (
                <div
                  key={m.id || `${m.name}-${i}`}
                  onClick={handlePick}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlePick(); } }}
                  className="w-full text-left px-3 py-1.5 rounded bg-[#faf4e8]/70 hover:bg-[#e8d4a8] border border-[#8b6914]/20 hover:border-[#8b6914]/60 transition-colors flex items-center justify-between gap-2 group cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {displayToken ? (
                      displayToken.startsWith('/token-gallery/') && displayFrame === 'none' ? (
                        <img
                          src={displayToken}
                          alt={m.name}
                          loading="lazy"
                          decoding="async"
                          className="w-8 h-8 object-contain flex-shrink-0 group-hover:scale-110 transition-transform"
                        />
                      ) : (
                        <TokenAvatar
                          token={displayToken}
                          tokenFrame={displayFrame}
                          tokenMode={displayMode}
                          creatureType={m.type || 'enemy'}
                          name={m.name}
                          size="sm"
                        />
                      )
                    ) : m.monsterType && monsterIcons[m.monsterType] ? (
                      <img
                        src={monsterIcons[m.monsterType]}
                        alt={m.monsterType}
                        className="w-4 h-4 flex-shrink-0 svg-ink"
                      />
                    ) : null}
                    <span className="text-xs font-bold text-[#2c1a0e] group-hover:text-[#7a1c1c] truncate">
                      {m.name}
                    </span>
                    {m.isCustom && activeTab !== 'modules' && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35 flex-shrink-0">
                        Propio
                      </span>
                    )}
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 ${TYPE_BADGE[m.type] || TYPE_BADGE.enemy}`}>
                      {TYPE_LABELS[m.type] || m.type}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 text-[10px] font-mono text-[#6b4c2a]">
                    {Array.isArray(m.spells) && m.spells.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-sans font-bold text-[9px] px-1.5 py-0.5 rounded bg-[#4a1c6b]/12 text-[#4a1c6b] border border-[#4a1c6b]/30" title={`${m.spells.length} conjuro(s)`}>
                        <i className="ph-bold ph-magic-wand text-[9px]"></i>
                        {m.spells.length}
                      </span>
                    )}
                    <span className="font-bold text-[#8b6914]">CR {m.cr || '—'}</span>
                    <span>PV {m.hp}</span>
                    <span>CA {m.ac}</span>
                    {m.isCustom && (
                      <button
                        type="button"
                        onClick={e => activeTab === 'modules' ? handleDeleteFromModule(e, m) : handleDeleteCustom(e, m)}
                        title={activeTab === 'modules' ? 'Quitar de esta carpeta' : 'Eliminar de Mis Propios'}
                        className="text-[#7a1c1c]/60 hover:text-[#7a1c1c] p-0.5 rounded"
                      >
                        <i className="ph-bold ph-trash text-xs"></i>
                      </button>
                    )}
                  </div>
                </div>
                );
              })}

              {filtered.length > visibleLimit && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit(l => l + PAGE_SIZE)}
                  className="w-full py-2 text-xs font-bold text-[#5c3317] bg-[#e8d4a8]/70 hover:bg-[#e0ccaa] rounded border border-[#8b6914]/35 transition-colors"
                >
                  Mostrar más ({filtered.length - visibleLimit} restantes)
                </button>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/40 text-[10px] text-[#6b4c2a] flex justify-between">
          <span>Mostrando {displayed.length} de {filtered.length} monstruos</span>
          <span>Clic para cargar en el formulario</span>
        </div>
      </div>
    </div>
  );
}

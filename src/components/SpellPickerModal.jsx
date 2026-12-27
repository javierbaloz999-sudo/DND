import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  getAllSpellsMap,
  CUSTOM_SPELLS_EVENT,
  normalizeSpellSearch,
} from '../utils/customSpells.js';
import CustomSpellModal from './CustomSpellModal.jsx';
import Bg3HotbarIcon, { resolveSpellIconSpec } from './vtt/Bg3HotbarIcon.jsx';

const CLASSES = ['Artificiero', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador', 'Hechicero', 'Mago', 'Paladín'];
const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

function toggleSet(set, value, multi) {
  const next = new Set(set);
  if (next.has(value)) {
    next.delete(value);
  } else {
    if (!multi) next.clear();
    next.add(value);
  }
  return next;
}

export default function SpellPickerModal({
  addedSpells = [],
  defaultClass = '',
  onAddMany,
  onClose,
}) {
  const [spellsMap, setSpellsMap] = useState(() => getAllSpellsMap());
  const [search, setSearch] = useState('');
  const [levelFilters, setLevelFilters] = useState(new Set());
  const [classFilters, setClassFilters] = useState(
    () => (defaultClass && CLASSES.includes(defaultClass) ? new Set([defaultClass]) : new Set())
  );
  const [onlyConc, setOnlyConc] = useState(false);
  const [onlyRitual, setOnlyRitual] = useState(false);
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [pending, setPending] = useState([]);
  const [customModalState, setCustomModalState] = useState(null); // null | { name, data }

  useEffect(() => {
    const refresh = () => setSpellsMap(getAllSpellsMap());
    window.addEventListener(CUSTOM_SPELLS_EVENT, refresh);
    return () => window.removeEventListener(CUSTOM_SPELLS_EVENT, refresh);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape' && !customModalState) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose, customModalState]);

  const allEntries = useMemo(
    () => Object.entries(spellsMap).sort((a, b) => {
      // Custom spells appear first when viewing matching results, then alphabetical
      if (Boolean(a[1].isCustom) !== Boolean(b[1].isCustom)) return a[1].isCustom ? -1 : 1;
      return a[0].localeCompare(b[0], 'es');
    }),
    [spellsMap]
  );

  const filtered = useMemo(() => {
    const q = normalizeSpellSearch(search.trim());
    return allEntries.filter(([name, data]) => {
      if (addedSpells.includes(name)) return false;
      if (pending.includes(name)) return false;
      if (levelFilters.size > 0 && !levelFilters.has(data.level)) return false;
      if (classFilters.size > 0 && !(data.classes || []).some(c => classFilters.has(c))) return false;
      if (onlyConc && !data.concentration) return false;
      if (onlyRitual && !data.ritual) return false;
      if (onlyCustom && !data.isCustom) return false;
      if (q && !normalizeSpellSearch(name).includes(q) && !normalizeSpellSearch(data.nameAlt || '').includes(q)) {
        return false;
      }
      return true;
    });
  }, [allEntries, search, levelFilters, classFilters, onlyConc, onlyRitual, onlyCustom, addedSpells, pending]);

  const handleLevelClick = (e, lv) => {
    setLevelFilters(prev => toggleSet(prev, lv, e.ctrlKey || e.metaKey));
  };

  const handleClassClick = (e, cls) => {
    setClassFilters(prev => toggleSet(prev, cls, e.ctrlKey || e.metaKey));
  };

  const stageSpell = (name) => setPending(prev => (prev.includes(name) ? prev : [...prev, name]));
  const unstageSpell = (name) => setPending(prev => prev.filter(n => n !== name));

  const handleConfirm = () => {
    onAddMany([...pending]);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Añadir Hechizos"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden"
        style={{ maxHeight: '86vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/70">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-magic-wand text-[#4a1c6b]"></i>
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Añadir Conjuros</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomModalState({ name: search.trim(), data: null })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6] text-[11px] font-bold transition-colors"
            >
              <i className="ph-bold ph-plus text-[10px]"></i>
              Crear conjuro propio
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1 rounded hover:bg-[#e0ccaa] transition-colors"
              aria-label="Cerrar"
            >
              <i className="ph-bold ph-x"></i>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-4 pt-3 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/45">
          {/* Search + Quick flags */}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Buscar por nombre (ES o EN, sin tildes)..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoFocus
              className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg text-xs px-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#4a1c6b] focus:bg-white focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={() => setOnlyConc(v => !v)}
              title="Solo conjuros de Concentración"
              className={`px-2 py-1.5 rounded-lg text-[10px] font-black border transition-colors ${
                onlyConc
                  ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                  : 'bg-[#faf4e8] text-[#7a4a00] border-[#8b6914]/40 hover:border-[#8b6914]'
              }`}
            >
              C
            </button>
            <button
              type="button"
              onClick={() => setOnlyRitual(v => !v)}
              title="Solo conjuros de Ritual"
              className={`px-2 py-1.5 rounded-lg text-[10px] font-black border transition-colors ${
                onlyRitual
                  ? 'bg-[#1a3a6b] text-[#faf4e8] border-[#1a3a6b]'
                  : 'bg-[#faf4e8] text-[#1a3a6b] border-[#1a3a6b]/40 hover:border-[#1a3a6b]'
              }`}
            >
              R
            </button>
            <button
              type="button"
              onClick={() => setOnlyCustom(v => !v)}
              title="Solo conjuros propios creados por ti"
              className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border transition-colors ${
                onlyCustom
                  ? 'bg-[#1a5c2a] text-[#faf4e8] border-[#1a5c2a]'
                  : 'bg-[#faf4e8] text-[#1a5c2a] border-[#1a5c2a]/40 hover:border-[#1a5c2a]'
              }`}
            >
              Propios
            </button>
          </div>

          {/* Level pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Nv.</span>
            <button
              type="button"
              onClick={() => setLevelFilters(new Set())}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${levelFilters.size === 0 ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >
              Todos
            </button>
            {LEVELS.map(lv => (
              <button
                key={lv}
                type="button"
                onClick={e => handleLevelClick(e, lv)}
                title="Ctrl+clic para selección múltiple"
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${levelFilters.has(lv) ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >
                {lv === 0 ? 'Truco' : `${lv}`}
              </button>
            ))}
          </div>

          {/* Class pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-1">Clase</span>
            <button
              type="button"
              onClick={() => setClassFilters(new Set())}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${classFilters.size === 0 ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >
              Todas
            </button>
            {CLASSES.map(cls => (
              <button
                key={cls}
                type="button"
                onClick={e => handleClassClick(e, cls)}
                title="Ctrl+clic para selección múltiple"
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${classFilters.has(cls) ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        {/* Pending (staged) spells */}
        {pending.length > 0 && (
          <div className="px-4 py-2 border-b border-[#8b6914]/30 flex flex-wrap gap-1 bg-[#faf4e8]/65">
            {pending.map(name => {
              const d = spellsMap[name];
              const spec = resolveSpellIconSpec(name, d?.damageType || '', d?.school || '', d?.description || '');
              const PendingIcon = spec.Icon;
              return (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 text-[10px] font-bold bg-[#4a1c6b]/15 text-[#4a1c6b] border border-[#4a1c6b]/35 px-2 py-0.5 rounded-full"
                >
                  <PendingIcon aria-hidden="true" className="w-3 h-3 flex-shrink-0" style={{ color: spec.accent.pillColor }} />
                  {name}
                  <button
                    type="button"
                    onClick={() => unstageSpell(name)}
                    className="text-[#4a1c6b] hover:text-[#2c1a0e] transition-colors leading-none"
                  >
                    <i className="ph-bold ph-x text-[8px]"></i>
                  </button>
                </span>
              );
            })}
          </div>
        )}

        {/* Spell list */}
        <div className="overflow-y-auto custom-scrollbar flex-1 bg-[#faf4e8]/85">
          {filtered.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-8 px-4 flex flex-col items-center gap-2.5">
              <span>No se encontraron conjuros con esos filtros.</span>
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => setCustomModalState({ name: search.trim(), data: null })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4a1c6b] hover:bg-[#381354] text-[#f2e0b6] text-xs font-bold transition-colors"
                >
                  <i className="ph-bold ph-sparkle text-xs"></i>
                  Crear &ldquo;{search.trim()}&rdquo; como conjuro propio
                </button>
              )}
            </div>
          ) : (
            filtered.map(([name, data]) => (
              <div
                key={name}
                onClick={() => stageSpell(name)}
                role="button"
                tabIndex={0}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); stageSpell(name); } }}
                className="w-full text-left px-4 py-2 hover:bg-[#e8d4a8]/65 transition-colors border-b border-[#8b6914]/15 last:border-0 flex items-center gap-2.5 cursor-pointer"
              >
                <Bg3HotbarIcon
                  kind="spell"
                  spellName={name}
                  damageType={data.damageType || ''}
                  school={data.school || ''}
                  description={data.description || ''}
                  size="picker"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#2c1a0e] truncate flex items-center gap-1.5">
                    <span className="truncate">{name}</span>
                    {data.isCustom && (
                      <span className="text-[9px] font-bold px-1.5 py-0 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35 flex-shrink-0">
                        Propio
                      </span>
                    )}
                  </div>
                  {data.nameAlt && (
                    <div className="text-[10px] text-[#6b4c2a] truncate">{data.nameAlt}</div>
                  )}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {data.concentration && (
                    <span className="text-[9px] font-black px-1 py-0.5 rounded bg-[#8b6914]/18 text-[#7a4a00] border border-[#8b6914]/40 leading-none" title="Concentración">
                      C
                    </span>
                  )}
                  {data.ritual && (
                    <span className="text-[9px] font-black px-1 py-0.5 rounded bg-[#1a3a6b]/15 text-[#1a3a6b] border border-[#1a3a6b]/35 leading-none" title="Ritual">
                      R
                    </span>
                  )}
                  <span className="text-[9px] text-[#6b4c2a] hidden sm:inline ml-0.5">{data.school}</span>
                  <span className="text-[9px] bg-[#4a1c6b]/12 text-[#4a1c6b] px-1.5 py-0.5 rounded-full font-bold border border-[#4a1c6b]/25">
                    {data.level === 0 ? 'Truco' : `Nv.${data.level}`}
                  </span>
                  {data.source && !data.isCustom && (
                    <span className="text-[9px] bg-[#e8d4a8] text-[#6b4c2a] px-1.5 py-0.5 rounded-full font-mono border border-[#8b6914]/25">
                      {data.source}
                    </span>
                  )}
                  {data.isCustom && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setCustomModalState({ name, data });
                      }}
                      title="Editar conjuro propio"
                      className="p-1 text-[#6b4c2a] hover:text-[#4a1c6b] rounded"
                    >
                      <i className="ph-bold ph-pencil-simple text-xs"></i>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 flex items-center justify-between bg-[#e8d4a8]/55">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} conjuro{filtered.length !== 1 ? 's' : ''} · Ctrl+clic para filtros múltiples
          </span>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={pending.length === 0}
            className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-colors ${pending.length > 0 ? 'bg-[#4a1c6b] hover:bg-[#381354] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#a08060] cursor-not-allowed'}`}
          >
            Añadir {pending.length > 0 ? `(${pending.length})` : ''}
          </button>
        </div>
      </div>

      {customModalState && (
        <CustomSpellModal
          initialName={customModalState.name}
          initialData={customModalState.data}
          defaultClass={defaultClass}
          onSaved={(savedName) => {
            setSpellsMap(getAllSpellsMap());
            if (!addedSpells.includes(savedName)) stageSpell(savedName);
          }}
          onDeleted={(deletedName) => {
            setSpellsMap(getAllSpellsMap());
            unstageSpell(deletedName);
          }}
          onClose={() => setCustomModalState(null)}
        />
      )}
    </div>,
    document.body
  );
}

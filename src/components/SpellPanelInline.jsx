import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import SpellPickerModal from './SpellPickerModal.jsx';
import SpellCard from './SpellCard.jsx';
import CustomSpellModal from './CustomSpellModal.jsx';
import { SCHOOL_COLORS, WARLOCK_SLOTS } from '../constants/index.js';
import {
  getAllSpellsMap,
  CUSTOM_SPELLS_EVENT,
  isPreparedCasterClass,
  getMaxCastableSpellLevel,
  getPreparedSpellLimit,
  getClassAvailableSpells,
  normalizeSpellSearch,
} from '../utils/customSpells.js';
import { getClassSpellLimits } from '../utils/spellSlotMath.js';

const LEVEL_LABELS = ['Trucos', 'Nivel 1', 'Nivel 2', 'Nivel 3', 'Nivel 4', 'Nivel 5', 'Nivel 6', 'Nivel 7', 'Nivel 8', 'Nivel 9'];

const DAMAGE_TYPE_ES = {
  'Acid': 'Ácido', 'Bludgeoning': 'Contundente', 'Cold': 'Frío',
  'Fire': 'Fuego', 'Force': 'Fuerza', 'Lightning': 'Relámpago',
  'Necrotic': 'Necrótico', 'Piercing': 'Perforante', 'Poison': 'Veneno',
  'Psychic': 'Psíquico', 'Radiant': 'Radiante', 'Slashing': 'Cortante',
  'Thunder': 'Trueno',
};

function spellDmgFormula(spData) {
  const rawType = (spData?.damage || '').replace(/\s*\(.*?\)/g, '').trim();
  const spanishType = DAMAGE_TYPE_ES[rawType] || rawType;
  const dice = (spData?.description || '').match(/\d+d\d+/)?.[0]
    || (spData?.damage || '').match(/\d+d\d+/)?.[0]
    || '';
  if (dice && spanishType.includes(dice)) return spanishType;
  return dice ? `${dice} ${spanishType}`.trim() : spanishType;
}

function SpellPill({
  name,
  fromSubclass,
  isSelected,
  sp,
  isPreparedClass,
  isPrepared = true,
  onToggle,
  onPrepare = null,
  onRemove,
}) {
  const school = sp?.school;
  const sc = SCHOOL_COLORS[school] || { color: '#6b4c2a', icon: 'ph-magic-wand' };
  const pillStyle = isSelected
    ? { backgroundColor: sc.color, borderColor: sc.color, color: '#f2e0b6' }
    : isPrepared
      ? { backgroundColor: `${sc.color}22`, borderColor: `${sc.color}65`, color: sc.color }
      : { backgroundColor: 'transparent', borderColor: `${sc.color}38`, color: sc.color };
  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] border px-2 py-0.5 rounded-full font-semibold cursor-pointer transition-all hover:opacity-100 ${
        isPrepared ? 'shadow-[0_0_0_1px_rgba(74,28,107,0.08)]' : 'border-dashed opacity-55 hover:opacity-95'
      }`}
      style={pillStyle}
      onClick={() => onToggle(name)}
      title={isPrepared ? name : `${name} (sin preparar — clic para ver o "+" para preparar)`}
    >
      {fromSubclass
        ? <i className="ph-fill ph-star text-[8px]" style={{ color: isSelected ? '#f2e0b6' : '#b87de8' }} title="Conjuro de subclase (siempre preparado)"></i>
        : <i className={`ph-bold ${sc.icon} text-[8px]`}></i>
      }
      <span>{name}</span>
      {sp?.concentration && (
        <span className="text-[8px] font-black opacity-75 leading-none" title="Concentración">
          [C]
        </span>
      )}
      {sp?.ritual && (
        <span className="text-[8px] font-black opacity-75 leading-none" title="Ritual">
          [R]
        </span>
      )}
      {sp?.isCustom && (
        <span className="w-1.5 h-1.5 rounded-full bg-[#1a5c2a] inline-block flex-shrink-0" title="Conjuro propio" />
      )}
      {!isPrepared && onPrepare && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onPrepare(name, e);
          }}
          className="leading-none ml-0.5 opacity-75 hover:opacity-100 hover:scale-125 transition-all"
          title="Preparar este conjuro"
        >
          <i className="ph-bold ph-plus text-[9px]"></i>
        </button>
      )}
      {isPrepared && !fromSubclass && onRemove && (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onRemove(name);
          }}
          className="leading-none ml-0.5 opacity-60 hover:opacity-100 transition-opacity"
          title={isPreparedClass && (sp?.level ?? 0) >= 1 ? 'Despreparar conjuro' : 'Quitar conjuro'}
        >
          <i className="ph-bold ph-x text-[8px]"></i>
        </button>
      )}
    </span>
  );
}

export default function SpellPanelInline({
  creature,
  subclassSpells = [],
  isPlayerView = false,
  readOnly = false,
  onUpdate = null,
  onAddSpells,
  onRemoveSpell,
  onUpdateClassResource,
  onAddWeapon = null,
  pickerOpen,
  onPickerClose,
}) {
  const [spellsMap, setSpellsMap] = useState(() => getAllSpellsMap());
  const [selected, setSelected] = useState(null);
  const [customModalState, setCustomModalState] = useState(null); // null | { name, data }

  // Prepared class spellbook browser state
  const [classBookOpen, setClassBookOpen] = useState(false);
  const [showAllClassSpells, setShowAllClassSpells] = useState(false);
  const [swapPrompt, setSwapPrompt] = useState(null); // { spellName, x, y } | null
  const [bookSearch, setBookSearch] = useState('');
  const [bookLevel, setBookLevel] = useState(0); // 0 = all levels
  const [bookOnlyConc, setBookOnlyConc] = useState(false);
  const [bookOnlyRitual, setBookOnlyRitual] = useState(false);

  const [addedToast, setAddedToast] = useState(null); // null | { kind: 'ok'|'warn', text }
  const toastTimer = useRef(null);

  useEffect(() => {
    const refresh = () => setSpellsMap(getAllSpellsMap());
    window.addEventListener(CUSTOM_SPELLS_EVENT, refresh);
    return () => {
      window.removeEventListener(CUSTOM_SPELLS_EVENT, refresh);
      clearTimeout(toastTimer.current);
    };
  }, []);

  const spells = creature.spells || [];
  const cls = creature.characterClass || '';
  const charLevel = creature.characterLevel || 1;

  const isPreparedClass = isPreparedCasterClass(cls);
  const maxCastableLevel = isPreparedClass ? getMaxCastableSpellLevel(cls, charLevel) : 0;
  const preparedLimit = isPreparedClass ? getPreparedSpellLimit(creature) : null;

  const classAvailableSpells = useMemo(
    () => (isPreparedClass && maxCastableLevel > 0
      ? getClassAvailableSpells(cls, maxCastableLevel, spellsMap)
      : []),
    [isPreparedClass, cls, maxCastableLevel, spellsMap]
  );

  const filteredClassSpells = useMemo(() => {
    const q = normalizeSpellSearch(bookSearch.trim());
    return classAvailableSpells.filter(([name, data]) => {
      if (bookLevel > 0 && data.level !== bookLevel) return false;
      if (bookOnlyConc && !data.concentration) return false;
      if (bookOnlyRitual && !data.ritual) return false;
      if (q && !normalizeSpellSearch(name).includes(q) && !normalizeSpellSearch(data.nameAlt || '').includes(q)) {
        return false;
      }
      return true;
    });
  }, [classAvailableSpells, bookSearch, bookLevel, bookOnlyConc, bookOnlyRitual]);

  // Count cantrips and leveled spells (excluding always-prepared subclass spells)
  const cantripCount = useMemo(
    () => spells.filter(name => (spellsMap[name]?.level ?? 0) === 0).length,
    [spells, spellsMap]
  );

  const leveledSpellCount = useMemo(
    () => spells.filter(name => {
      if (subclassSpells.includes(name)) return false;
      return (spellsMap[name]?.level ?? 0) >= 1;
    }).length,
    [spells, subclassSpells, spellsMap]
  );

  const preparedCount = isPreparedClass ? leveledSpellCount : 0;
  const classLimits = useMemo(() => getClassSpellLimits(creature), [creature]);

  const toggle = (name) => setSelected(prev => (prev === name ? null : name));

  const showToast = (text, kind = 'ok') => {
    setAddedToast({ kind, text });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setAddedToast(null), 3000);
  };

  // Group active/prepared spells (and optionally all accessible class spells) by level
  const byLevel = spells.reduce((acc, name) => {
    const level = spellsMap[name]?.level ?? 0;
    (acc[level] ??= []).push({ name, fromSubclass: false, isPrepared: true });
    return acc;
  }, {});

  // Merge subclass spells into the same structure (skip duplicates already in spells[])
  subclassSpells.forEach(name => {
    const level = spellsMap[name]?.level ?? 0;
    if (spells.includes(name)) {
      if (byLevel[level]) {
        const existing = byLevel[level].find(e => e.name === name);
        if (existing) existing.fromSubclass = true;
      }
    } else {
      (byLevel[level] ??= []).push({ name, fromSubclass: true, isPrepared: true });
    }
  });

  // When "Todos" mode is active for prepared classes, append unprepared accessible spells dimly
  if (showAllClassSpells && isPreparedClass && maxCastableLevel > 0) {
    classAvailableSpells.forEach(([name, data]) => {
      if (spells.includes(name) || subclassSpells.includes(name)) return;
      const level = data?.level ?? 1;
      (byLevel[level] ??= []).push({ name, fromSubclass: false, isPrepared: false });
    });
  }

  const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  const allSpellNames = [...new Set([...spells, ...subclassSpells])];
  const classAvailableNames = new Set(classAvailableSpells.map(([n]) => n));

  // Prepared leveled spells that can be swapped out (excluding cantrips and subclass spells)
  const swappablePreparedSpells = spells.filter(name => {
    if (subclassSpells.includes(name)) return false;
    return (spellsMap[name]?.level ?? 0) >= 1;
  });

  const handleRequestPrepare = (name, evt = null) => {
    if (spells.includes(name) || subclassSpells.includes(name)) return;
    const spLevel = spellsMap[name]?.level ?? 1;
    if (
      isPreparedClass &&
      spLevel >= 1 &&
      preparedLimit !== null &&
      preparedCount >= preparedLimit &&
      swappablePreparedSpells.length > 0
    ) {
      const popW = 310;
      const popH = 220;
      const rect = evt?.currentTarget?.getBoundingClientRect?.();
      let x = Math.round((window.innerWidth - popW) / 2);
      let y = Math.round((window.innerHeight - popH) / 2);
      if (rect) {
        // Place right beside the clicked "Preparar" button (prefer left of button if near right edge)
        const preferRight = rect.right + 10 + popW <= window.innerWidth - 12;
        x = preferRight
          ? rect.right + 10
          : Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left - popW - 10));
        if (x < 12 || (x + popW > rect.left && x < rect.right)) {
          x = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left - popW / 2 + rect.width / 2));
        }
        y = Math.max(12, Math.min(window.innerHeight - popH - 12, rect.top - 12));
      }
      setSwapPrompt({ spellName: name, x, y });
      return;
    }
    onAddSpells(creature.id, [name]);
    showToast(`${name} preparado`);
  };

  const handleSwapPreparedSpell = (removeName, addName) => {
    const nextSpells = [...spells.filter(s => s !== removeName), addName];
    if (onUpdate) {
      onUpdate(creature.id, { spells: nextSpells });
    } else {
      onRemoveSpell(creature.id, removeName);
      onAddSpells(creature.id, [addName]);
    }
    setSwapPrompt(null);
    showToast(`Reemplazado «${removeName}» por «${addName}»`);
  };

  const handlePrepareAllFiltered = () => {
    const toAdd = filteredClassSpells
      .map(([name]) => name)
      .filter(name => !spells.includes(name) && !subclassSpells.includes(name));
    if (toAdd.length === 0) {
      showToast('Todos los conjuros mostrados ya están preparados');
      return;
    }
    onAddSpells(creature.id, toAdd);
    setSwapPrompt(null);
    showToast(`${toAdd.length} conjuro${toAdd.length !== 1 ? 's' : ''} preparado${toAdd.length !== 1 ? 's' : ''}`);
  };

  const handleClearPreparedLeveled = () => {
    const keep = spells.filter(name => {
      if (subclassSpells.includes(name)) return true;
      return (spellsMap[name]?.level ?? 0) === 0;
    });
    if (keep.length === spells.length) return;
    if (onUpdate) {
      onUpdate(creature.id, { spells: keep });
    } else {
      swappablePreparedSpells.forEach(name => onRemoveSpell(creature.id, name));
    }
    setSwapPrompt(null);
    showToast('Conjuros preparados limpiados (trucos y subclase conservados)');
  };

  const handleRemovePill = (name) => {
    onRemoveSpell(creature.id, name);
    if (selected === name) setSelected(null);
  };

  const hasSubclass = subclassSpells.length > 0;
  const canShowSelectedCard = selected && (allSpellNames.includes(selected) || classAvailableNames.has(selected));

  // Collect all castable spell slots >= selLevel (supports standard upcasting + Warlock pactSlots)
  const resolveCastOptions = (selLevel) => {
    if (selLevel <= 0 || !creature.classResources || !onUpdateClassResource) return [];
    const options = [];
    for (let lv = selLevel; lv <= 9; lv++) {
      const k = `slot${lv}`;
      const r = creature.classResources[k];
      if (r && r.max > 0) {
        options.push({
          key: k,
          label: lv === selLevel ? `Nv.${lv}` : `Nv.${lv} ↑`,
          slotLevel: lv,
          current: r.current,
          restType: r.restType || 'long',
        });
      }
    }
    const pactRes = creature.classResources.pactSlots;
    if (pactRes && pactRes.max > 0) {
      const pactLevelFromTable = WARLOCK_SLOTS[Math.max(0, Math.min(19, charLevel - 1))]?.[1] ?? 1;
      const pactLevelFromLabel = parseInt(pactRes.label?.match(/Nv\.(\d+)/)?.[1], 10);
      const pactLevel = Number.isNaN(pactLevelFromLabel) ? pactLevelFromTable : pactLevelFromLabel;
      if (pactLevel >= selLevel) {
        options.push({
          key: 'pactSlots',
          label: `Pacto Nv.${pactLevel}`,
          slotLevel: pactLevel,
          current: pactRes.current,
          restType: pactRes.restType || 'short',
        });
      }
    }
    return options;
  };

  return (
    <div className="flex flex-col gap-2 px-1 pb-2 relative">
      {addedToast && (
        <div
          className={`flex items-center gap-1.5 text-[10px] font-bold px-3 py-1.5 rounded border self-start animate-in fade-in duration-150 ${
            addedToast.kind === 'warn'
              ? 'bg-[#8b6914]/90 text-[#faf4e8] border-[#c49a3a]'
              : 'bg-[#2a5c1a]/90 text-[#c8f0b0] border-[#4a9c2a]/50'
          }`}
        >
          <i className={`ph-bold ${addedToast.kind === 'warn' ? 'ph-brain' : 'ph-check-circle'} text-xs`}></i>
          {addedToast.text}
        </div>
      )}

      {/* Class spell limits summary strip (Cantrips & Prepared/Known cap + Preparados/Todos toggle) */}
      {(classLimits.cantripsMax !== null || classLimits.spellsLimit !== null) && (
        <div className="flex items-center justify-between gap-1.5 flex-wrap pb-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            {classLimits.cantripsMax !== null && (
              <span
                title={`Trucos conocidos según tabla de ${cls} (Nv.${charLevel})`}
                className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  cantripCount > classLimits.cantripsMax
                    ? 'bg-[#8b6914]/20 text-[#7a4a00] border-[#8b6914]/50'
                    : 'bg-[#faf4e8]/80 text-[#6b4c2a] border-[#8b6914]/30'
                }`}
              >
                <span>Trucos</span>
                <span>{cantripCount}/{classLimits.cantripsMax}</span>
              </span>
            )}
            {classLimits.spellsLimit !== null && (
              <span
                title={`${classLimits.limitLabel}: ${classLimits.limitFormula} (sin contar conjuros de subclase ★)`}
                className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                  leveledSpellCount > classLimits.spellsLimit
                    ? 'bg-[#8b6914]/20 text-[#7a4a00] border-[#8b6914]/50'
                    : 'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/30'
                }`}
              >
                <span>{classLimits.limitLabel}</span>
                <span>{leveledSpellCount}/{classLimits.spellsLimit}</span>
              </span>
            )}
          </div>

          {isPreparedClass && maxCastableLevel > 0 && (
            <div className="inline-flex rounded-full border border-[#4a1c6b]/35 overflow-hidden text-[9.5px] font-bold">
              <button
                type="button"
                onClick={() => setShowAllClassSpells(false)}
                className={`px-2 py-0.5 transition-colors ${
                  !showAllClassSpells
                    ? 'bg-[#4a1c6b] text-[#f2e0b6]'
                    : 'bg-[#faf4e8]/70 text-[#4a1c6b] hover:bg-[#4a1c6b]/10'
                }`}
                title="Mostrar solo los conjuros preparados"
              >
                Preparados
              </button>
              <button
                type="button"
                onClick={() => setShowAllClassSpells(true)}
                className={`px-2 py-0.5 transition-colors ${
                  showAllClassSpells
                    ? 'bg-[#4a1c6b] text-[#f2e0b6]'
                    : 'bg-[#faf4e8]/70 text-[#4a1c6b] hover:bg-[#4a1c6b]/10'
                }`}
                title={`Ver todos los conjuros de ${cls} (preparados destacados, resto atenuados)`}
              >
                Todos
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active / Prepared Spells */}
      {levels.length === 0 ? (
        <span className="text-[10px] text-[#a08060] italic">
          {isPreparedClass && maxCastableLevel > 0
            ? `Sin conjuros preparados aún. Usa "Todos" arriba o abre la lista de ${cls} abajo para preparar.`
            : 'Sin conjuros'}
        </span>
      ) : (
        levels.map(level => (
          <div key={level} className="flex items-start gap-2">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#8b6914] w-12 flex-shrink-0 pt-0.5">
              {LEVEL_LABELS[level] ?? `Nv ${level}`}
            </span>
            <div className="flex flex-wrap gap-1">
              {byLevel[level].map(({ name, fromSubclass, isPrepared }) => (
                <SpellPill
                  key={name}
                  name={name}
                  fromSubclass={fromSubclass}
                  isSelected={selected === name}
                  sp={spellsMap[name]}
                  isPreparedClass={isPreparedClass}
                  isPrepared={isPrepared}
                  onToggle={toggle}
                  onPrepare={readOnly ? null : handleRequestPrepare}
                  onRemove={
                    readOnly
                      ? null
                      : (!isPlayerView || (isPreparedClass && (spellsMap[name]?.level ?? 0) >= 1 && !fromSubclass))
                        ? handleRemovePill
                        : null
                  }
                />
              ))}
            </div>
          </div>
        ))
      )}

      {hasSubclass && (
        <div className="flex items-center gap-1 mt-0.5">
          <i className="ph-fill ph-star text-[8px] text-[#b87de8]"></i>
          <span className="text-[9px] text-[#b87de8] opacity-80">conjuro de subclase (siempre preparado)</span>
        </div>
      )}

      {/* Selected Spell Detail Card */}
      {canShowSelectedCard && (() => {
        const spData = spellsMap[selected] || null;
        const selLevel = spData?.level ?? 0;
        const isKnownOrPrepared = allSpellNames.includes(selected);
        const castOptions = isKnownOrPrepared ? resolveCastOptions(selLevel) : [];
        const primaryOpt = castOptions.find(o => o.current > 0) || castOptions[0] || null;
        const slotsAvailable = primaryOpt ? primaryOpt.current : null;
        const restType = primaryOpt?.restType ?? 'long';
        const castLabel = primaryOpt ? `Conjurar (${primaryOpt.label})` : 'Conjurar';

        const onCast = (isKnownOrPrepared && primaryOpt)
          ? (chosenKey) => {
              const keyToUse = chosenKey || primaryOpt.key;
              const targetOpt = castOptions.find(o => o.key === keyToUse) || primaryOpt;
              if (!targetOpt || targetOpt.current <= 0) return;
              onUpdateClassResource(creature.id, targetOpt.key, targetOpt.current - 1);

              // Auto-manage Concentración condition + active spell name when casting a [C] spell
              if (spData?.concentration && onUpdate) {
                const conds = creature.conditions || [];
                const prevSpell = creature.concentrationSpell || '';
                if (conds.includes('Concentración')) {
                  onUpdate(creature.id, { concentrationSpell: selected });
                  showToast(
                    prevSpell && prevSpell !== selected
                      ? `Concentración: ${prevSpell} termina al lanzar ${selected}`
                      : `Concentración actualizada (${selected})`,
                    'warn'
                  );
                } else {
                  onUpdate(creature.id, {
                    conditions: [...conds, 'Concentración'],
                    concentrationSpell: selected,
                  });
                  showToast(`Concentración activada (${selected})`, 'warn');
                }
              }
            }
          : null;

        const alreadyAdded = (creature.weapons || []).some(w => w.isSpell && w.name === selected);
        const onAddAsAttack = (onAddWeapon && spData?.attack)
          ? () => {
              if (alreadyAdded) return;
              onAddWeapon(creature.id, {
                kind: 'attack',
                name: selected,
                hit: '',
                dmg: spellDmgFormula(spData),
                description: spData.attack,
                hitStat: creature.spellcastingAbility || '',
                hitProficient: true,
                isSpell: true,
                spellLevel: spData?.level ?? 0,
                spellRange: spData?.range || '',
                range: spData?.range || '',
              });
              showToast('Conjuro añadido a Ataques y Acciones');
            }
          : null;

        const isSubclassSelected = subclassSpells.includes(selected);
        const canTogglePrepareSelected = isPreparedClass && selLevel >= 1 && !isSubclassSelected && classAvailableNames.has(selected);

        return (
          <SpellCard
            key={selected}
            spellName={selected}
            spellData={spData}
            creature={creature}
            onRemove={
              !readOnly && spells.includes(selected) && (!isPlayerView || (isPreparedClass && selLevel >= 1 && !isSubclassSelected))
                ? () => { onRemoveSpell(creature.id, selected); setSelected(null); }
                : null
            }
            defaultOpen={true}
            onCast={onCast}
            castLabel={castLabel}
            castOptions={castOptions}
            slotsAvailable={slotsAvailable}
            restType={restType}
            onAddAsAttack={isPlayerView ? null : onAddAsAttack}
            attackAlreadyAdded={alreadyAdded}
            onEditCustom={isPlayerView ? null : ((n, d) => setCustomModalState({ name: n, data: d }))}
            onCreateMissing={isPlayerView ? null : ((missingName) => setCustomModalState({ name: missingName, data: null }))}
            isPrepared={isKnownOrPrepared}
            onTogglePrepare={!readOnly && canTogglePrepareSelected ? (evt) => {
              if (spells.includes(selected)) {
                onRemoveSpell(creature.id, selected);
              } else {
                handleRequestPrepare(selected, evt);
              }
            } : null}
          />
        );
      })()}

      {/* ── Prepared Caster Auto Class Spellbook (Clérigo / Druida / Paladín / Artificiero) ── */}
      {isPreparedClass && maxCastableLevel > 0 && (
        <div className="mt-1 rounded-lg border border-[#4a1c6b]/30 bg-[#4a1c6b]/6 overflow-hidden">
          <button
            type="button"
            onClick={() => setClassBookOpen(o => !o)}
            className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#4a1c6b]/10 transition-colors"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <i className="ph-bold ph-book-open-text text-[#4a1c6b] text-sm flex-shrink-0"></i>
              <span className="text-[11px] font-bold text-[#2c1a0e]">
                Lista de {cls} (Nv. 1–{maxCastableLevel})
              </span>
              <span className="text-[10px] text-[#6b4c2a]">
                · {classAvailableSpells.length} disponibles
              </span>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {preparedLimit !== null && (
                <span
                  title="Conjuros preparados de nivel 1+ (sin contar trucos ni conjuros de subclase)"
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                    preparedCount > preparedLimit
                      ? 'bg-[#8b6914]/20 text-[#7a4a00] border-[#8b6914]/50'
                      : 'bg-[#faf4e8] text-[#4a1c6b] border-[#4a1c6b]/30'
                  }`}
                >
                  Preparados {preparedCount}/{preparedLimit}
                </span>
              )}
              <i className={`ph-bold ${classBookOpen ? 'ph-caret-up' : 'ph-caret-down'} text-[#4a1c6b] text-xs`}></i>
            </div>
          </button>

          {classBookOpen && (
            <div className="border-t border-[#4a1c6b]/20 p-2.5 bg-[#faf4e8]/80 flex flex-col gap-2">
              {/* Search + Level + C/R filters */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  type="text"
                  value={bookSearch}
                  onChange={e => setBookSearch(e.target.value)}
                  placeholder={`Buscar conjuro de ${cls}...`}
                  className="flex-1 min-w-[8rem] bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#2c1a0e] focus:border-[#4a1c6b] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setBookOnlyConc(v => !v)}
                  title="Filtrar Concentración"
                  className={`px-1.5 py-1 rounded text-[10px] font-black border ${
                    bookOnlyConc
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#7a4a00] border-[#8b6914]/35'
                  }`}
                >
                  C
                </button>
                <button
                  type="button"
                  onClick={() => setBookOnlyRitual(v => !v)}
                  title="Filtrar Ritual"
                  className={`px-1.5 py-1 rounded text-[10px] font-black border ${
                    bookOnlyRitual
                      ? 'bg-[#1a3a6b] text-[#faf4e8] border-[#1a3a6b]'
                      : 'bg-[#faf4e8] text-[#1a3a6b] border-[#1a3a6b]/35'
                  }`}
                >
                  R
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setBookLevel(0)}
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                      bookLevel === 0 ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a]'
                    }`}
                  >
                    Todos
                  </button>
                  {Array.from({ length: maxCastableLevel }, (_, i) => i + 1).map(lv => (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setBookLevel(lv)}
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                        bookLevel === lv ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a]'
                      }`}
                    >
                      Nv.{lv}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {!isPlayerView && (
                    <button
                      type="button"
                      onClick={handlePrepareAllFiltered}
                      title={bookLevel > 0 ? `Preparar todos los conjuros de Nv.${bookLevel}` : `Preparar todos los conjuros disponibles de ${cls}`}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#4a1c6b]/15 hover:bg-[#4a1c6b] text-[#4a1c6b] hover:text-[#f2e0b6] border border-[#4a1c6b]/35 transition-colors"
                    >
                      <i className="ph-bold ph-checks text-xs"></i>
                      {bookLevel > 0 ? `Preparar Nv.${bookLevel}` : 'Preparar todos'}
                    </button>
                  )}
                  {!readOnly && swappablePreparedSpells.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearPreparedLeveled}
                      title="Quitar todos los conjuros preparados (conserva trucos y subclase)"
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c] text-[#7a1c1c] hover:text-[#f2e0b6] border border-[#7a1c1c]/30 transition-colors"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable class spell list */}
              <div className="max-h-60 overflow-y-auto custom-scrollbar divide-y divide-[#8b6914]/15 rounded border border-[#8b6914]/25 bg-white/80">
                {filteredClassSpells.length === 0 ? (
                  <div className="text-[11px] text-[#8a6d50] italic text-center py-4">
                    Sin conjuros con ese filtro.
                  </div>
                ) : (
                  filteredClassSpells.map(([name, data]) => {
                    const isSub = subclassSpells.includes(name);
                    const isPrepared = isSub || spells.includes(name);
                    const sc = SCHOOL_COLORS[data.school] || { color: '#6b4c2a', icon: 'ph-magic-wand' };
                    const isViewing = selected === name;
                    return (
                      <div
                        key={name}
                        className={`px-2.5 py-1.5 flex items-center gap-2 transition-colors ${
                          isViewing ? 'bg-[#4a1c6b]/12' : 'hover:bg-[#f0e6cc]/60'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggle(name)}
                          className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
                          title="Clic para ver descripción"
                        >
                          <i className={`ph-bold ${sc.icon} text-xs flex-shrink-0`} style={{ color: sc.color }}></i>
                          <span className="text-[11px] font-semibold text-[#2c1a0e] truncate">{name}</span>
                          <span className="text-[9px] font-bold text-[#6b4c2a] flex-shrink-0">Nv.{data.level}</span>
                          {data.concentration && (
                            <span className="text-[8px] font-black px-1 rounded bg-[#8b6914]/18 text-[#7a4a00] border border-[#8b6914]/35">C</span>
                          )}
                          {data.ritual && (
                            <span className="text-[8px] font-black px-1 rounded bg-[#1a3a6b]/15 text-[#1a3a6b] border border-[#1a3a6b]/35">R</span>
                          )}
                          {data.isCustom && (
                            <span className="text-[8px] font-bold px-1 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/30">Propio</span>
                          )}
                        </button>

                        {isSub ? (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#4a1c6b]/15 text-[#4a1c6b] border border-[#4a1c6b]/30 flex-shrink-0">
                            ★ Subclase
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={e => {
                              if (isPrepared) onRemoveSpell(creature.id, name);
                              else handleRequestPrepare(name, e);
                            }}
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors flex-shrink-0 ${
                              isPrepared
                                ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a] hover:bg-[#7a1c1c] hover:border-[#7a1c1c]'
                                : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/40 hover:bg-[#4a1c6b] hover:text-[#f2e0b6] hover:border-[#4a1c6b]'
                            }`}
                          >
                            {isPrepared ? '✓ Preparado' : '+ Preparar'}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {swapPrompt && createPortal(
        <div
          className="fixed inset-0 z-[95]"
          onClick={() => setSwapPrompt(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ left: swapPrompt.x, top: swapPrompt.y, width: 310 }}
            className="fixed rounded-xl border border-[#8b6914]/70 bg-[#f0e6cc] shadow-2xl p-3 space-y-2.5 text-[#2c1a0e]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-[11px] leading-snug">
                <span className="font-bold text-[#7a4a00]">
                  Límite alcanzado ({preparedCount}/{preparedLimit}).
                </span>{' '}
                Quita uno para preparar{' '}
                <span className="font-bold text-[#4a1c6b]">«{swapPrompt.spellName}»</span>:
              </div>
              <button
                type="button"
                onClick={() => setSwapPrompt(null)}
                className="text-[#6b4c2a] hover:text-[#2c1a0e] p-0.5 flex-shrink-0"
                title="Cancelar"
              >
                <i className="ph-bold ph-x text-xs"></i>
              </button>
            </div>

            <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto custom-scrollbar">
              {swappablePreparedSpells.map(oldName => (
                <button
                  key={oldName}
                  type="button"
                  onClick={() => handleSwapPreparedSpell(oldName, swapPrompt.spellName)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#faf4e8] hover:bg-[#7a1c1c] text-[#5c3317] hover:text-[#f2e0b6] border border-[#8b6914]/45 hover:border-[#7a1c1c] transition-colors"
                  title={`Quitar ${oldName} y preparar ${swapPrompt.spellName}`}
                >
                  <i className="ph-bold ph-arrows-left-right text-[9px]"></i>
                  <span>{oldName}</span>
                  <span className="opacity-65 text-[9px]">Nv.{spellsMap[oldName]?.level ?? 1}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#8b6914]/25">
              {!isPlayerView ? (
                <button
                  type="button"
                  onClick={() => {
                    onAddSpells(creature.id, [swapPrompt.spellName]);
                    showToast(`${swapPrompt.spellName} preparado (${preparedCount + 1}/${preparedLimit})`, 'warn');
                    setSwapPrompt(null);
                  }}
                  className="text-[10px] font-bold text-[#4a1c6b] hover:underline"
                >
                  Preparar igual ({preparedCount + 1}/{preparedLimit})
                </button>
              ) : (
                <span className="text-[9.5px] text-[#6b4c2a] italic">Elige cuál reemplazar</span>
              )}
              <button
                type="button"
                onClick={() => setSwapPrompt(null)}
                className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#faf4e8] text-[#6b4c2a] border border-[#8b6914]/35 hover:bg-[#e0ccaa]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {pickerOpen && !isPlayerView && (
        <SpellPickerModal
          addedSpells={spells}
          defaultClass={cls}
          onAddMany={names => onAddSpells(creature.id, names)}
          onClose={onPickerClose}
        />
      )}

      {customModalState && !isPlayerView && (
        <CustomSpellModal
          initialName={customModalState.name}
          initialData={customModalState.data}
          defaultClass={cls}
          onSaved={(savedName) => {
            const origName = customModalState.data?.isCustom ? customModalState.name : null;
            setSpellsMap(getAllSpellsMap());
            setSelected(savedName);
            if (origName && origName !== savedName && spells.includes(origName)) {
              onRemoveSpell(creature.id, origName);
            }
            if (!spells.includes(savedName)) {
              onAddSpells(creature.id, [savedName]);
            }
          }}
          onDeleted={(deletedName) => {
            setSpellsMap(getAllSpellsMap());
            if (spells.includes(deletedName)) {
              onRemoveSpell(creature.id, deletedName);
            }
            if (selected === deletedName) setSelected(null);
          }}
          onClose={() => setCustomModalState(null)}
        />
      )}
    </div>
  );
}

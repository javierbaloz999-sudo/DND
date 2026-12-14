import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FEATS, FEAT_CATEGORIES, STAT_LABELS_ES, getFeatEligibility } from '../data/feats.js';

/**
 * Reusable D&D 2024/5e Feat & ASI Picker Modal.
 * - Validates prerequisites against `creature` (level, stats, spellcasting, armor profs, fighting style, duplicates).
 * - Supports Origin, General (Lv.4+), Fighting Style, and Epic Boons (Lv.19+).
 * - Allows applying +1 or +2/+1+1 stat bonuses directly to the character sheet on confirm.
 */
export default function FeatPickerModal({
  creature,
  initialCategory = 'all',
  title = 'Elegir Dote (Feat)',
  subtitle = '',
  restrictCategory = null, // e.g. 'origin' when picking from Background in Character Wizard
  onSelect, // ({ feat, asiChanges, applyStats, applyHpBonus }) => void
  onClose,
}) {
  const [category, setCategory] = useState(restrictCategory || initialCategory);
  const [search, setSearch] = useState('');
  const [onlyEligible, setOnlyEligible] = useState(true);
  const [selectedFeatId, setSelectedFeatId] = useState(null);
  const [asiModeChoice, setAsiModeChoice] = useState('plus2'); // 'plus2' | 'plus1x2' (for ASI feat)
  const [statPick1, setStatPick1] = useState('');
  const [statPick2, setStatPick2] = useState('');
  const [applyToSheet, setApplyToSheet] = useState(true);
  const [customNote, setCustomNote] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const evaluatedFeats = useMemo(() => {
    return FEATS.map(feat => ({
      feat,
      check: getFeatEligibility(feat, creature),
    }));
  }, [creature]);

  // Fighting Styles have their own dedicated section (creature.fightingStyles) with automatic weapon bonuses,
  // so we exclude them from the general Feats picker to avoid redundancy.
  const visibleCategories = useMemo(
    () => Object.values(FEAT_CATEGORIES).filter(c => c.id !== 'fighting'),
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluatedFeats.filter(({ feat, check }) => {
      if (restrictCategory && feat.category !== restrictCategory) return false;
      if (!restrictCategory && feat.category === 'fighting') return false;
      if (!restrictCategory && category !== 'all' && feat.category !== category) return false;
      if (onlyEligible && !check.eligible) return false;
      if (!q) return true;
      return (
        feat.name.toLowerCase().includes(q) ||
        feat.summary.toLowerCase().includes(q) ||
        feat.description.toLowerCase().includes(q)
      );
    });
  }, [evaluatedFeats, restrictCategory, category, onlyEligible, search]);

  const selectedEntry = useMemo(
    () => evaluatedFeats.find(x => x.feat.id === selectedFeatId) || null,
    [evaluatedFeats, selectedFeatId]
  );

  // Reset stat picks whenever selected feat changes
  useEffect(() => {
    if (!selectedEntry) {
      setStatPick1('');
      setStatPick2('');
      setCustomNote('');
      return;
    }
    const opts = selectedEntry.feat.asiOptions;
    if (opts && opts.length > 0) {
      setStatPick1(opts[0]);
      setStatPick2(opts[1] || opts[0]);
    } else {
      setStatPick1('');
      setStatPick2('');
    }
    setAsiModeChoice('plus2');
    setCustomNote('');
  }, [selectedEntry?.feat?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConfirm = () => {
    if (!selectedEntry) return;
    const { feat } = selectedEntry;
    const asiChanges = {};
    const cap = feat.maxStatCap || 20;

    if (feat.asiMode === 'asi2') {
      if (asiModeChoice === 'plus2' && statPick1) {
        const cur = parseInt(creature?.stats?.[statPick1], 10) || 10;
        const delta = Math.max(0, Math.min(2, cap - cur));
        if (delta > 0) asiChanges[statPick1] = delta;
      } else if (asiModeChoice === 'plus1x2' && statPick1 && statPick2 && statPick1 !== statPick2) {
        [statPick1, statPick2].forEach(k => {
          const cur = parseInt(creature?.stats?.[k], 10) || 10;
          const delta = Math.max(0, Math.min(1, cap - cur));
          if (delta > 0) asiChanges[k] = delta;
        });
      }
    } else if (feat.asiOptions && feat.asiOptions.length > 0 && statPick1) {
      const cur = parseInt(creature?.stats?.[statPick1], 10) || 10;
      const delta = Math.max(0, Math.min(1, cap - cur));
      if (delta > 0) asiChanges[statPick1] = delta;
    }

    const levelTaken = Math.max(1, parseInt(creature?.characterLevel, 10) || 1);
    const hpBonus = feat.hpPerLevel ? feat.hpPerLevel * levelTaken : 0;

    onSelect?.({
      feat,
      asiChanges,
      applyStats: applyToSheet,
      applyHpBonus: applyToSheet ? hpBonus : 0,
      customNote: customNote.trim(),
      levelTaken,
    });
    onClose?.();
  };

  const canConfirm = useMemo(() => {
    if (!selectedEntry) return false;
    const { feat } = selectedEntry;
    if (feat.asiMode === 'asi2') {
      if (asiModeChoice === 'plus2') return Boolean(statPick1);
      return Boolean(statPick1 && statPick2 && statPick1 !== statPick2);
    }
    if (feat.asiOptions && feat.asiOptions.length > 0) return Boolean(statPick1);
    return true;
  }, [selectedEntry, asiModeChoice, statPick1, statPick2]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] bg-[#f2e8d5] text-[#2c1a0e] rounded-2xl border-2 border-[#8b6914]/65 shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#2c1a0e] text-[#f2e0b6] border-b border-[#8b6914]/50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-cinzel font-bold text-base text-[#f2d08b] flex items-center gap-2">
              <i className="ph-bold ph-medal text-lg text-[#d4a84b]"></i>
              <span>{title}</span>
            </h3>
            <p className="text-[11px] text-[#c9a96e] truncate">
              {subtitle || (creature?.name
                ? `${creature.name} · ${creature.characterClass || 'Sin clase'} Nv. ${creature.characterLevel || 1}`
                : 'Catálogo D&D 2024 / 5e con validación de prerrequisitos')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#5c3317] text-[#c9a96e] hover:text-white transition-colors"
            title="Cerrar (Esc)"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Filters bar */}
        <div className="px-4 py-2.5 bg-[#e8d9be] border-b border-[#8b6914]/35 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8b6914] text-xs"></i>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar dote por nombre o efecto…"
              className="w-full pl-7 pr-3 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/40 text-xs text-[#2c1a0e] placeholder:text-[#a08060] focus:outline-none focus:border-[#1a3a6b]"
            />
          </div>

          {!restrictCategory && (
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { id: 'all', label: 'Todas' },
                ...visibleCategories.map(c => ({ id: c.id, label: c.short })),
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    category === tab.id
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#f0e2c6]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#5c3317] cursor-pointer select-none ml-auto">
            <input
              type="checkbox"
              checked={onlyEligible}
              onChange={e => setOnlyEligible(e.target.checked)}
              className="accent-[#1a5c2a]"
            />
            Solo disponibles
          </label>
        </div>

        {/* Body: 2-column split (list + detail/config) */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left: Feat list */}
          <div className="md:w-[54%] min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-1.5 border-b md:border-b-0 md:border-r border-[#8b6914]/30">
            {filtered.length === 0 ? (
              <div className="text-center py-10 px-4 text-xs text-[#8b6914]">
                <i className="ph-bold ph-funnel-x text-2xl opacity-60 block mb-1.5"></i>
                No hay dotes que coincidan con este filtro.
                {onlyEligible && (
                  <button
                    type="button"
                    onClick={() => setOnlyEligible(false)}
                    className="block mx-auto mt-2 text-[#1a3a6b] font-bold underline"
                  >
                    Mostrar todas (incluyendo bloqueadas)
                  </button>
                )}
              </div>
            ) : (
              filtered.map(({ feat, check }) => {
                const cat = FEAT_CATEGORIES[feat.category] || FEAT_CATEGORIES.general;
                const isSel = selectedFeatId === feat.id;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setSelectedFeatId(feat.id)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                      isSel
                        ? 'bg-[#fffaf0] border-[#1a3a6b] ring-2 ring-[#1a3a6b]/25 shadow-sm'
                        : check.eligible
                          ? 'bg-[#faf4e8] hover:bg-[#fffaf0] border-[#8b6914]/30'
                          : 'bg-[#e8dcc4]/65 border-[#8b6914]/20 opacity-70 hover:opacity-95'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                        {feat.name}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 feat-cat-${feat.category || 'general'}`}
                      >
                        {cat.short}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5c3317] mt-1 leading-snug line-clamp-2">
                      {feat.summary}
                    </p>
                    {!check.eligible && (
                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                        {check.reasons.map((r, i) => (
                          <span key={i} className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-px rounded bg-[#7a1c1c]/12 text-[#7a1c1c] border border-[#7a1c1c]/30">
                            <i className="ph-bold ph-lock-simple text-[9px]"></i>
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Selected feat details & ASI configurator */}
          <div className="md:w-[46%] min-h-0 overflow-y-auto custom-scrollbar p-4 bg-[#faf4e8] flex flex-col justify-between gap-4">
            {!selectedEntry ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#8b6914] py-8">
                <i className="ph-bold ph-medal text-4xl opacity-40 mb-2"></i>
                <p className="font-cinzel font-bold text-sm">Selecciona una dote</p>
                <p className="text-xs opacity-80 mt-1 max-w-xs">
                  Aquí verás su descripción completa, prerrequisitos y podrás elegir el aumento de característica si aplica.
                </p>
              </div>
            ) : (() => {
              const { feat, check } = selectedEntry;
              const cat = FEAT_CATEGORIES[feat.category] || FEAT_CATEGORIES.general;
              const cap = feat.maxStatCap || 20;
              return (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-cinzel font-black text-base text-[#2c1a0e]">{feat.name}</h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full feat-cat-${selectedEntry.feat.category || 'general'}`}
                      >
                        {cat.label}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#6b4c2a] mt-1 font-semibold">
                      Prerrequisito: <span className="text-[#2c1a0e]">{feat.prereq?.label || 'Ninguno'}</span>
                    </div>
                  </div>

                  {!check.eligible && (
                    <div className="p-2.5 rounded-lg bg-[#7a1c1c]/10 border border-[#7a1c1c]/35 text-[11px] text-[#7a1c1c] space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <i className="ph-bold ph-warning-circle"></i>
                        No cumple prerrequisitos (puedes añadirla igualmente como DM):
                      </div>
                      <ul className="list-disc pl-4">
                        {check.reasons.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}

                  <p className="text-xs text-[#2c1a0e] leading-relaxed bg-white/75 p-3 rounded-xl border border-[#8b6914]/25">
                    {feat.description}
                  </p>

                  {/* Stat increase selector if this feat grants +1 or +2 / +1+1 */}
                  {feat.asiOptions && feat.asiOptions.length > 0 && (
                    <div className="p-3 rounded-xl bg-[#f0e6cc]/80 border border-[#8b6914]/35 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317]">
                          {feat.asiMode === 'asi2' ? 'Mejora de Característica (+2 o +1/+1)' : 'Aumento de Característica (+1)'}
                        </span>
                        <label className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1a5c2a] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyToSheet}
                            onChange={e => setApplyToSheet(e.target.checked)}
                            className="accent-[#1a5c2a]"
                          />
                          Aplicar a la ficha
                        </label>
                      </div>

                      {feat.asiMode === 'asi2' && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAsiModeChoice('plus2')}
                            className={`py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                              asiModeChoice === 'plus2'
                                ? 'bg-[#1a3a6b] text-white border-[#1a3a6b]'
                                : 'bg-white/80 text-[#5c3317] border-[#8b6914]/35'
                            }`}
                          >
                            +2 a un atributo
                          </button>
                          <button
                            type="button"
                            onClick={() => setAsiModeChoice('plus1x2')}
                            className={`py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                              asiModeChoice === 'plus1x2'
                                ? 'bg-[#1a3a6b] text-white border-[#1a3a6b]'
                                : 'bg-white/80 text-[#5c3317] border-[#8b6914]/35'
                            }`}
                          >
                            +1 a dos atributos
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-1.5">
                        {feat.asiOptions.map(k => {
                          const cur = parseInt(creature?.stats?.[k], 10);
                          const atCap = !Number.isNaN(cur) && cur >= cap;
                          const isP1 = statPick1 === k;
                          const isP2 = feat.asiMode === 'asi2' && asiModeChoice === 'plus1x2' && statPick2 === k;
                          const picked = isP1 || isP2;
                          return (
                            <button
                              key={k}
                              type="button"
                              onClick={() => {
                                if (feat.asiMode === 'asi2' && asiModeChoice === 'plus1x2') {
                                  if (statPick1 === k) return;
                                  setStatPick2(statPick1);
                                  setStatPick1(k);
                                } else {
                                  setStatPick1(k);
                                }
                              }}
                              className={`py-1.5 px-2 rounded-lg border text-center transition-all ${
                                picked
                                  ? 'bg-[#1a5c2a] text-white border-[#1a5c2a] shadow-sm'
                                  : 'bg-white/85 hover:bg-white text-[#2c1a0e] border-[#8b6914]/35'
                              }`}
                            >
                              <div className="text-[10px] font-bold">{STAT_LABELS_ES[k]}</div>
                              <div className="text-[10.5px] font-mono font-black">
                                {Number.isNaN(cur) ? '—' : cur}
                                {picked && !atCap && (
                                  <span className="ml-1 text-[#bbf7d0]">
                                    → {Math.min(cap, cur + (feat.asiMode === 'asi2' && asiModeChoice === 'plus2' ? 2 : 1))}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {feat.hpPerLevel && (
                    <label className="flex items-center gap-2 p-2.5 rounded-lg bg-[#1a5c2a]/10 border border-[#1a5c2a]/35 text-[11px] font-bold text-[#1a5c2a] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyToSheet}
                        onChange={e => setApplyToSheet(e.target.checked)}
                        className="accent-[#1a5c2a]"
                      />
                      Sumar +{feat.hpPerLevel * Math.max(1, parseInt(creature?.characterLevel, 10) || 1)} a PG máximos y actuales automáticamente
                    </label>
                  )}

                  <div>
                    <label className="text-[9.5px] uppercase font-bold text-[#6b4c2a] block mb-1">
                      Nota / Elección específica (opcional)
                    </label>
                    <input
                      type="text"
                      value={customNote}
                      onChange={e => setCustomNote(e.target.value)}
                      placeholder="Ej. Fuego, Lista Mago (Escudo), Percepción…"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/35 text-xs text-[#2c1a0e] placeholder:text-[#a08060] focus:outline-none focus:border-[#1a3a6b]"
                    />
                  </div>
                </div>
              );
            })()}

            {/* Footer buttons */}
            <div className="pt-3 border-t border-[#8b6914]/30 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-[#e8d9be] hover:bg-[#dcc6a0] text-[#5c3317] text-xs font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!canConfirm}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-white text-xs font-bold transition-colors disabled:opacity-40 shadow-sm"
              >
                <i className="ph-bold ph-check text-sm"></i>
                <span>Añadir Dote</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

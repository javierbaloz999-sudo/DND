import { useState, useMemo, useCallback } from 'react';
import {
  MYSTIC_COMBAT_TYPES,
  THEME_CATEGORIES,
  TACTICAL_THEMES,
  HAZARD_CATEGORIES,
  ENVIRONMENTAL_HAZARDS,
  MAP_TREATS,
  getTierScaling,
  interpolateScale,
  buildInjectedActionPayload,
  evaluateEncounterBudget2024,
} from '../data/tacticalEncountersData.js';

function detectPartyLevel(players) {
  const valid = (players || []).filter(Boolean);
  if (valid.length === 0) return 3;
  const levels = valid
    .map(p => parseInt(p.characterLevel ?? p.level ?? 0, 10))
    .filter(n => Number.isFinite(n) && n >= 1 && n <= 20);
  if (levels.length === 0) return 3;
  return Math.max(1, Math.min(20, Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)));
}

export default function EncounterGeneratorModal({
  players = [],
  creatures = [],
  sceneContext = null, // { sceneTitle?: string, sceneCreatureIds?: string[] }
  onApplyToScene = null,
  onUpdateCreature,
  onSendLogEntry,
  onClose,
}) {
  const defaultLevel = useMemo(() => detectPartyLevel(players), [players]);

  const [partyLevel, setPartyLevel] = useState(defaultLevel);
  const [partySize, setPartySize] = useState(() => Math.max(1, (players || []).length || 4));
  const [activeTab, setActiveTab] = useState('types'); // 'types' | 'themes' | 'hazards' | 'treats'
  const [themeCat, setThemeCat] = useState('all');
  const [hazardCat, setHazardCat] = useState('all');
  const [search, setSearch] = useState('');

  // Selected blueprint items
  const [selectedTypeId, setSelectedTypeId] = useState('ambush');
  const [selectedThemeIds, setSelectedThemeIds] = useState(['grapple_drag']);
  const [selectedActionIds, setSelectedActionIds] = useState(() => {
    const first = TACTICAL_THEMES.find(t => t.id === 'grapple_drag');
    return first ? first.actions.map(a => a.id) : [];
  });
  const [selectedHazardIds, setSelectedHazardIds] = useState(['haz_rising_lava']);
  const [selectedTreatIds, setSelectedTreatIds] = useState(['treat_oil_barrels']);

  // Target enemies for 1-click action injection (prioritizing enemies in the active session block)
  const sceneCreatureIdSet = useMemo(
    () => new Set(Array.isArray(sceneContext?.sceneCreatureIds) ? sceneContext.sceneCreatureIds : []),
    [sceneContext]
  );
  const nonPlayerCreatures = useMemo(() => {
    const list = (creatures || []).filter(c => c && c.type !== 'player');
    if (sceneCreatureIdSet.size === 0) return list;
    return [...list].sort((a, b) => {
      const aIn = sceneCreatureIdSet.has(a.id) ? 0 : 1;
      const bIn = sceneCreatureIdSet.has(b.id) ? 0 : 1;
      return aIn - bIn;
    });
  }, [creatures, sceneCreatureIdSet]);
  const [targetCreatureIds, setTargetCreatureIds] = useState([]);
  const [feedback, setFeedback] = useState(null); // { ok: bool, text: string }
  // Scene apply options (shown when opened from Modulos -> Sesiones)
  const [autoPlaceProps, setAutoPlaceProps] = useState(true);
  const [hideAmbushEnemies, setHideAmbushEnemies] = useState(true);
  const [addPuzzleCheck, setAddPuzzleCheck] = useState(true);
  const [alsoInjectActions, setAlsoInjectActions] = useState(true);

  const scaling = useMemo(() => getTierScaling(partyLevel), [partyLevel]);

  const budgetEnemies = useMemo(() => {
    if (targetCreatureIds.length > 0) {
      return nonPlayerCreatures.filter(c => targetCreatureIds.includes(c.id));
    }
    if (sceneCreatureIdSet.size > 0) {
      return nonPlayerCreatures.filter(c => sceneCreatureIdSet.has(c.id));
    }
    return nonPlayerCreatures;
  }, [targetCreatureIds, sceneCreatureIdSet, nonPlayerCreatures]);

  const xpBudget2024 = useMemo(
    () => evaluateEncounterBudget2024({ players, partyLevel, partySize, enemies: budgetEnemies }),
    [players, partyLevel, partySize, budgetEnemies]
  );

  const budgetBadgeCls = xpBudget2024.tier.tone === 'emerald'
    ? 'bg-[#14532d]/80 border-[#4ade80]/55 text-[#bbf7d0]'
    : xpBudget2024.tier.tone === 'amber'
      ? 'bg-[#78350f]/80 border-[#fbbf24]/55 text-[#fde68a]'
      : xpBudget2024.tier.tone === 'orange'
        ? 'bg-[#7c2d12]/80 border-[#fb923c]/55 text-[#ffedd5]'
        : xpBudget2024.tier.tone === 'red'
          ? 'bg-[#7f1d1d]/85 border-[#f87171]/60 text-[#fecaca]'
          : 'bg-[#1c140c] border-[#8b6914]/35 text-[#c9a96e]';

  const selectedCombatType = useMemo(
    () => MYSTIC_COMBAT_TYPES.find(ct => ct.id === selectedTypeId) || null,
    [selectedTypeId]
  );
  const selectedThemes = useMemo(
    () => TACTICAL_THEMES.filter(t => selectedThemeIds.includes(t.id)),
    [selectedThemeIds]
  );
  const selectedHazards = useMemo(
    () => ENVIRONMENTAL_HAZARDS.filter(h => selectedHazardIds.includes(h.id)),
    [selectedHazardIds]
  );
  const selectedTreats = useMemo(
    () => MAP_TREATS.filter(tr => selectedTreatIds.includes(tr.id)),
    [selectedTreatIds]
  );

  const selectedActions = useMemo(() => {
    const out = [];
    for (const theme of selectedThemes) {
      for (const act of theme.actions || []) {
        if (selectedActionIds.includes(act.id)) {
          out.push({ ...act, themeLabel: theme.label, themeColor: theme.color });
        }
      }
    }
    return out;
  }, [selectedThemes, selectedActionIds]);

  const toggleTheme = useCallback((theme) => {
    setSelectedThemeIds(prev => {
      const exists = prev.includes(theme.id);
      if (exists) {
        const themeActIds = new Set((theme.actions || []).map(a => a.id));
        setSelectedActionIds(aPrev => aPrev.filter(id => !themeActIds.has(id)));
        return prev.filter(id => id !== theme.id);
      }
      const newActIds = (theme.actions || []).map(a => a.id);
      setSelectedActionIds(aPrev => Array.from(new Set([...aPrev, ...newActIds])));
      return [...prev, theme.id];
    });
  }, []);

  const toggleAction = useCallback((actionId, themeId) => {
    setSelectedActionIds(prev => {
      if (prev.includes(actionId)) return prev.filter(id => id !== actionId);
      setSelectedThemeIds(tPrev => (tPrev.includes(themeId) ? tPrev : [...tPrev, themeId]));
      return [...prev, actionId];
    });
  }, []);

  const toggleHazard = useCallback((id) => {
    setSelectedHazardIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);

  const toggleTreat = useCallback((id) => {
    setSelectedTreatIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);

  const handleInspireRandom = useCallback(() => {
    const ct = MYSTIC_COMBAT_TYPES[Math.floor(Math.random() * MYSTIC_COMBAT_TYPES.length)];
    const t = TACTICAL_THEMES[Math.floor(Math.random() * TACTICAL_THEMES.length)];
    const h = ENVIRONMENTAL_HAZARDS[Math.floor(Math.random() * ENVIRONMENTAL_HAZARDS.length)];
    const tr = MAP_TREATS[Math.floor(Math.random() * MAP_TREATS.length)];
    setSelectedTypeId(ct.id);
    setSelectedThemeIds([t.id]);
    setSelectedActionIds((t.actions || []).map(a => a.id));
    setSelectedHazardIds([h.id]);
    setSelectedTreatIds([tr.id]);
    setFeedback({ ok: true, text: `Combinación sugerida: ${ct.label} · ${t.label} + ${h.label} + ${tr.label}` });
  }, []);

  const handleClearAll = useCallback(() => {
    setSelectedTypeId(null);
    setSelectedThemeIds([]);
    setSelectedActionIds([]);
    setSelectedHazardIds([]);
    setSelectedTreatIds([]);
    setFeedback(null);
  }, []);

  const buildSceneBriefText = useCallback(() => {
    const lines = [];
    lines.push(`═══ ESCENA TÁCTICA (Nivel ${partyLevel} · CD ${scaling.dc} · Ataque ${scaling.hit}) ═══`);

    if (selectedCombatType) {
      lines.push('');
      lines.push(`🎯 TIPO / OBJETIVO: ${selectedCombatType.label} (${selectedCombatType.enLabel})`);
      lines.push(`  ↳ Objetivo: ${selectedCombatType.objective}`);
      lines.push(`  ↳ Composición: ${selectedCombatType.composition}`);
      lines.push(`  ↳ Consejo DM: ${selectedCombatType.tacticTip}`);
    }

    if (selectedThemes.length > 0) {
      lines.push('');
      lines.push('⚔️ TEMA MECÁNICO:');
      for (const t of selectedThemes) {
        lines.push(`• ${t.label} (${t.source}): ${t.summary}`);
        lines.push(`  ↳ Cómo dirigirlo: ${t.howToRun}`);
        lines.push(`  ↳ Contrajuego PJ: ${t.counterplay}`);
      }
    }

    if (selectedActions.length > 0) {
      lines.push('');
      lines.push('⚡ ACCIONES / RASGOS DE ENEMIGOS:');
      for (const act of selectedActions) {
        const { textLine } = buildInjectedActionPayload(act, partyLevel);
        lines.push(textLine);
      }
    }

    if (selectedHazards.length > 0) {
      lines.push('');
      lines.push('🌋 PELIGROS AMBIENTALES / RELOJ:');
      for (const h of selectedHazards) {
        lines.push(`• ${h.label}: ${interpolateScale(h.init20Rule, partyLevel)}`);
        lines.push(`  ↳ Mapa: ${h.mapIdea}`);
        if (h.escalation) lines.push(`  ↳ Escalada: ${h.escalation}`);
      }
    }

    if (selectedTreats.length > 0) {
      lines.push('');
      lines.push('🎯 JUGUETES / VENTAJAS DEL MAPA:');
      for (const tr of selectedTreats) {
        lines.push(`• ${tr.label}: ${interpolateScale(tr.rule, partyLevel)}`);
        lines.push(`  ↳ Ubicación: ${tr.mapIdea}`);
      }
    }

    return lines.join('\n');
  }, [partyLevel, scaling, selectedCombatType, selectedThemes, selectedActions, selectedHazards, selectedTreats]);

  const handleCopyBrief = useCallback(async () => {
    const text = buildSceneBriefText();
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ ok: true, text: 'Guion táctico copiado al portapapeles.' });
    } catch {
      setFeedback({ ok: false, text: 'No se pudo copiar automáticamente al portapapeles.' });
    }
  }, [buildSceneBriefText]);

  const handleSendToVttLog = useCallback(() => {
    if (!onSendLogEntry) return;
    const text = buildSceneBriefText();
    onSendLogEntry({
      id: `tactic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'chat',
      secret: true,
      name: 'Taller Táctico (DM)',
      text,
      ts: Date.now(),
    });
    setFeedback({ ok: true, text: 'Guion enviado al Registro del VTT (solo visible para el DM).' });
  }, [buildSceneBriefText, onSendLogEntry]);

  const handleInjectActions = useCallback(() => {
    if (!onUpdateCreature || selectedActions.length === 0 || targetCreatureIds.length === 0) return;

    const payloads = selectedActions.map(a => buildInjectedActionPayload(a, partyLevel));
    let updatedCount = 0;

    for (const cid of targetCreatureIds) {
      const target = nonPlayerCreatures.find(c => c.id === cid);
      if (!target) continue;

      const existingWeapons = Array.isArray(target.weapons) ? [...target.weapons] : [];
      const existingNames = new Set(existingWeapons.map(w => String(w?.name || '').toLowerCase()));

      for (const p of payloads) {
        if (p.weapon && !existingNames.has(p.weapon.name.toLowerCase())) {
          existingWeapons.push(p.weapon);
          existingNames.add(p.weapon.name.toLowerCase());
        }
      }

      const currentDesc = String(target.actionDescription || '').trim();
      const newLines = payloads
        .map(p => p.textLine)
        .filter(line => !currentDesc.includes(line));

      const nextDesc = newLines.length > 0
        ? (currentDesc ? `${currentDesc}\n\nMECÁNICAS TÁCTICAS:\n${newLines.join('\n')}` : `MECÁNICAS TÁCTICAS:\n${newLines.join('\n')}`)
        : currentDesc;

      onUpdateCreature(target.id, {
        weapons: existingWeapons,
        actionDescription: nextDesc,
      });
      updatedCount += 1;
    }

    setFeedback({
      ok: true,
      text: `Inyectadas ${selectedActions.length} acción(es) en ${updatedCount} enemigo${updatedCount !== 1 ? 's' : ''}.`,
    });
  }, [onUpdateCreature, selectedActions, targetCreatureIds, nonPlayerCreatures, partyLevel]);

  const q = search.trim().toLowerCase();

  const filteredCombatTypes = useMemo(() => {
    if (!q) return MYSTIC_COMBAT_TYPES;
    return MYSTIC_COMBAT_TYPES.filter(ct =>
      ct.label.toLowerCase().includes(q) ||
      ct.enLabel.toLowerCase().includes(q) ||
      ct.objective.toLowerCase().includes(q) ||
      ct.composition.toLowerCase().includes(q) ||
      ct.tacticTip.toLowerCase().includes(q)
    );
  }, [q]);

  const filteredThemes = useMemo(() => {
    return TACTICAL_THEMES.filter(t => {
      if (themeCat !== 'all' && t.category !== themeCat) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.summary.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q) ||
        (t.actions || []).some(a => a.name.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q))
      );
    });
  }, [themeCat, q]);

  const filteredHazards = useMemo(() => {
    return ENVIRONMENTAL_HAZARDS.filter(h => {
      if (hazardCat !== 'all' && h.category !== hazardCat) return false;
      if (!q) return true;
      return (
        h.label.toLowerCase().includes(q) ||
        h.mapIdea.toLowerCase().includes(q) ||
        h.init20Rule.toLowerCase().includes(q) ||
        h.source.toLowerCase().includes(q)
      );
    });
  }, [hazardCat, q]);

  const filteredTreats = useMemo(() => {
    return MAP_TREATS.filter(tr => {
      if (!q) return true;
      return (
        tr.label.toLowerCase().includes(q) ||
        tr.mapIdea.toLowerCase().includes(q) ||
        tr.rule.toLowerCase().includes(q)
      );
    });
  }, [q]);

  const hasAnySelection = Boolean(selectedCombatType) || selectedThemes.length > 0 || selectedHazards.length > 0 || selectedTreats.length > 0;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Taller de Encuentros Tácticos"
    >
      <div
        className="w-full max-w-7xl h-[93vh] bg-[#14100c] border border-[#8b6914]/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#f3e5c0]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-gradient-to-r from-[#241a10] via-[#1c140c] to-[#241a10] border-b border-[#8b6914]/45 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#d4a84b]/15 border border-[#d4a84b]/40 flex items-center justify-center flex-shrink-0">
              <i className="ph-bold ph-compass-tool text-[#d4a84b] text-lg" />
            </div>
            <div className="min-w-0">
              <h2 className="font-cinzel text-sm sm:text-base font-black tracking-wide text-[#f3e5c0] truncate">
                Taller de Encuentros Tácticos
              </h2>
              <p className="text-[11px] text-[#c9a96e]/80 truncate">
                Mecánicas estilo BG3 / DOS2 · Peligros Ambientales · Inyección directa en enemigos homebrew
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Level scaler */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#120e0a] border border-[#8b6914]/40">
              <span className="text-[10px] uppercase tracking-wider text-[#a68c64] font-bold">Nivel</span>
              <button
                type="button"
                onClick={() => setPartyLevel(l => Math.max(1, l - 1))}
                className="w-6 h-6 rounded bg-[#2a1f14] hover:bg-[#3d2d1d] border border-[#8b6914]/35 text-xs font-bold"
              >−</button>
              <span className="text-xs font-black text-[#d4a84b] min-w-[2.2rem] text-center">Nv. {partyLevel}</span>
              <button
                type="button"
                onClick={() => setPartyLevel(l => Math.min(20, l + 1))}
                className="w-6 h-6 rounded bg-[#2a1f14] hover:bg-[#3d2d1d] border border-[#8b6914]/35 text-xs font-bold"
              >+</button>
              <span className="hidden sm:inline text-[10px] text-[#a68c64] pl-1 border-l border-[#8b6914]/30">
                CD {scaling.dc} · {scaling.hit} · {scaling.medium}
              </span>
            </div>

            {(!players || players.length === 0) && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#120e0a] border border-[#8b6914]/40" title="Cantidad de PJs para calcular el Presupuesto XP DMG 2024">
                <span className="text-[9.5px] uppercase text-[#a68c64] font-bold">PJs</span>
                <button
                  type="button"
                  onClick={() => setPartySize(n => Math.max(1, n - 1))}
                  className="w-5 h-5 rounded bg-[#2a1f14] hover:bg-[#3d2d1d] border border-[#8b6914]/35 text-[11px] font-bold"
                >−</button>
                <span className="text-xs font-black text-[#f3e5c0] min-w-[1.2rem] text-center">{partySize}</span>
                <button
                  type="button"
                  onClick={() => setPartySize(n => Math.min(12, n + 1))}
                  className="w-5 h-5 rounded bg-[#2a1f14] hover:bg-[#3d2d1d] border border-[#8b6914]/35 text-[11px] font-bold"
                >+</button>
              </div>
            )}

            <div
              className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[10px] font-bold ${budgetBadgeCls}`}
              title={`Presupuesto XP DMG 2024 (${xpBudget2024.partyCount} PJs, sin multiplicadores 2014): Baja ${xpBudget2024.budgets.low} · Moderada ${xpBudget2024.budgets.moderate} · Alta ${xpBudget2024.budgets.high} XP`}
            >
              <span className="uppercase tracking-wide opacity-90">DMG 2024</span>
              <span className="font-mono font-black">
                {xpBudget2024.enemyCount > 0 && xpBudget2024.totalXp > 0
                  ? `${xpBudget2024.tier.label} · ${xpBudget2024.totalXp.toLocaleString('es-ES')} / ${xpBudget2024.budgets.high.toLocaleString('es-ES')} XP`
                  : `B:${xpBudget2024.budgets.low} M:${xpBudget2024.budgets.moderate} A:${xpBudget2024.budgets.high} XP`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleInspireRandom}
              className="px-3 py-1.5 rounded-lg bg-[#d4a84b]/20 hover:bg-[#d4a84b]/30 border border-[#d4a84b]/60 text-[#fde68a] text-xs font-bold flex items-center gap-1.5 transition-colors"
              title="Mezclar al azar 1 tema mecánico + 1 peligro ambiental + 1 juguete del mapa"
            >
              <i className="ph-bold ph-shuffle text-sm" />
              Inspirarme
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-[#2a1f14] hover:bg-[#3d2d1d] border border-[#8b6914]/40 text-[#c9a96e] hover:text-[#f3e5c0] flex items-center justify-center transition-colors"
              title="Cerrar"
            >
              <i className="ph-bold ph-x text-base" />
            </button>
          </div>
        </div>

        {/* Main 2-column content */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* LEFT: Catalog browser */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden border-b lg:border-b-0 lg:border-r border-[#8b6914]/35">
            {/* Tabs + Search */}
            <div className="px-4 py-2.5 bg-[#18120c] border-b border-[#8b6914]/30 flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'types',   label: 'Objetivo (8 Tipos)', count: MYSTIC_COMBAT_TYPES.length, sel: selectedCombatType ? 1 : 0, icon: 'ph-flag', color: '#d4a84b' },
                  { id: 'themes',  label: 'Temas Mecánicos', count: TACTICAL_THEMES.length, sel: selectedThemeIds.length, icon: 'ph-swords', color: '#f97316' },
                  { id: 'hazards', label: 'Peligros y Relojes', count: ENVIRONMENTAL_HAZARDS.length, sel: selectedHazardIds.length, icon: 'ph-fire', color: '#ef4444' },
                  { id: 'treats',  label: 'Juguetes del Mapa', count: MAP_TREATS.length, sel: selectedTreatIds.length, icon: 'ph-target', color: '#34d399' },
                ].map(tab => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-all ${
                        active
                          ? 'bg-[#2a1f14] border-[#d4a84b] text-[#fde68a]'
                          : 'bg-[#120e0a] border-[#8b6914]/25 text-[#a68c64] hover:text-[#f3e5c0]'
                      }`}
                    >
                      <i className={`ph-bold ${tab.icon} text-sm`} style={{ color: active ? tab.color : undefined }} />
                      <span>{tab.label}</span>
                      {tab.sel > 0 && (
                        <span className="px-1.5 py-px rounded-full bg-[#d4a84b]/25 text-[#fde68a] text-[10px]">
                          {tab.sel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="relative flex-1 min-w-[160px] max-w-xs">
                <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#a68c64] text-xs" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar grasa, lava, agarre, BG3..."
                  className="w-full pl-7 pr-7 py-1.5 rounded-lg bg-[#120e0a] border border-[#8b6914]/35 text-xs text-[#f3e5c0] placeholder:text-[#7c6648] focus:outline-none focus:border-[#d4a84b]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#a68c64] hover:text-[#f3e5c0]"
                  >
                    <i className="ph-bold ph-x text-xs" />
                  </button>
                )}
              </div>
            </div>

            {/* Sub-category filter bar */}
            {activeTab === 'themes' && (
              <div className="px-4 py-2 bg-[#14100c] border-b border-[#8b6914]/20 flex items-center gap-1.5 flex-wrap flex-shrink-0">
                {THEME_CATEGORIES.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setThemeCat(c.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      themeCat === c.id
                        ? 'bg-[#d4a84b]/20 border-[#d4a84b] text-[#fde68a]'
                        : 'bg-[#1c1610] border-[#8b6914]/25 text-[#a68c64] hover:text-[#f3e5c0]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
            {activeTab === 'hazards' && (
              <div className="px-4 py-2 bg-[#14100c] border-b border-[#8b6914]/20 flex items-center gap-1.5 flex-wrap flex-shrink-0">
                {HAZARD_CATEGORIES.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setHazardCat(c.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      hazardCat === c.id
                        ? 'bg-[#d4a84b]/20 border-[#d4a84b] text-[#fde68a]'
                        : 'bg-[#1c1610] border-[#8b6914]/25 text-[#a68c64] hover:text-[#f3e5c0]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}

            {/* Scrollable catalog grid */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
              {activeTab === 'types' && (
                <div className="flex flex-col gap-3">
                  <div className="text-[11px] text-[#c9a96e] bg-[#1a140e] border border-[#8b6914]/30 rounded-lg px-3 py-2 flex items-center gap-2">
                    <i className="ph-bold ph-info text-[#d4a84b] text-sm flex-shrink-0" />
                    <span>
                      Basado en los <strong>8 Tipos de Combate de Mystic Arts</strong>: elige el <strong>objetivo y estructura</strong> del encuentro antes de combinarlo con mecánicas, peligros y juguetes del mapa.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredCombatTypes.map(ct => {
                      const isSelected = selectedTypeId === ct.id;
                      return (
                        <div
                          key={ct.id}
                          onClick={() => setSelectedTypeId(prev => prev === ct.id ? null : ct.id)}
                          className={`rounded-xl border p-3.5 flex flex-col gap-2 cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-[#231a11] border-[#d4a84b] shadow-lg'
                              : 'bg-[#1a140e] border-[#8b6914]/30 hover:border-[#8b6914]/65'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                                style={{ backgroundColor: `${ct.color}18`, borderColor: `${ct.color}55` }}
                              >
                                <i className={`ph-bold ${ct.icon} text-base`} style={{ color: ct.color }} />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-black text-[#f3e5c0] truncate">{ct.label}</div>
                                <div className="text-[10px] text-[#a68c64]">{ct.enLabel}</div>
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex-shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-[#d4a84b] border-[#f3d27a] text-[#1a1209]'
                                  : 'bg-[#2a1f14] border-[#8b6914]/45 text-[#e2cba0]'
                              }`}
                            >
                              {isSelected ? '✓ Elegido' : 'Elegir'}
                            </span>
                          </div>

                          <p className="text-[11.5px] leading-snug text-[#e2d0ad]">{ct.objective}</p>

                          <div className="text-[10.5px] leading-snug text-[#b59c74] space-y-1 bg-[#120e0a]/80 rounded-lg p-2.5 border border-[#8b6914]/20">
                            <div><strong className="text-[#d4a84b]">Composición:</strong> {ct.composition}</div>
                            <div><strong className="text-[#38bdf8]">Consejo DM:</strong> {ct.tacticTip}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'themes' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredThemes.map(theme => {
                    const isSelected = selectedThemeIds.includes(theme.id);
                    return (
                      <div
                        key={theme.id}
                        className={`rounded-xl border p-3.5 flex flex-col gap-2.5 transition-all ${
                          isSelected
                            ? 'bg-[#231a11] border-[#d4a84b] shadow-lg'
                            : 'bg-[#1a140e] border-[#8b6914]/30 hover:border-[#8b6914]/65'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                              style={{ backgroundColor: `${theme.color}18`, borderColor: `${theme.color}55` }}
                            >
                              <i className={`ph-bold ${theme.icon} text-base`} style={{ color: theme.color }} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-[#f3e5c0] truncate">{theme.label}</div>
                              <div className="text-[10px] text-[#a68c64]">{theme.source}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleTheme(theme)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex-shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#d4a84b] border-[#f3d27a] text-[#1a1209]'
                                : 'bg-[#2a1f14] border-[#8b6914]/45 text-[#e2cba0] hover:bg-[#3d2d1d]'
                            }`}
                          >
                            {isSelected ? '✓ Elegido' : '+ Añadir'}
                          </button>
                        </div>

                        <p className="text-[11.5px] leading-snug text-[#e2d0ad]">{theme.summary}</p>

                        <div className="text-[10.5px] leading-snug text-[#b59c74] space-y-1 bg-[#120e0a]/80 rounded-lg p-2 border border-[#8b6914]/20">
                          <div><strong className="text-[#d4a84b]">Cómo dirigirlo:</strong> {theme.howToRun}</div>
                          <div><strong className="text-[#4ade80]">Contrajuego PJ:</strong> {theme.counterplay}</div>
                        </div>

                        {/* Injectable actions */}
                        <div className="flex flex-col gap-1.5 pt-0.5">
                          <div className="text-[10px] uppercase tracking-wider font-bold text-[#c9a96e]">
                            Acciones / Rasgos inyectables (Nv. {partyLevel}):
                          </div>
                          {(theme.actions || []).map(act => {
                            const checked = selectedActionIds.includes(act.id);
                            return (
                              <label
                                key={act.id}
                                className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-[#2c2115] border-[#d4a84b]/60'
                                    : 'bg-[#120e0a] border-[#8b6914]/20 hover:border-[#8b6914]/45'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleAction(act.id, theme.id)}
                                  className="mt-0.5 accent-[#d4a84b]"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[11px] font-bold text-[#f3e5c0]">{act.name}</span>
                                    <span className={`px-1.5 py-px rounded text-[9px] font-bold uppercase ${
                                      act.kind === 'attack'
                                        ? 'bg-[#7a1c1c]/40 text-[#fca5a5]'
                                        : 'bg-[#1e3a5f]/45 text-[#93c5fd]'
                                    }`}>
                                      {act.kind === 'attack' ? 'Ataque' : 'Rasgo'}
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] leading-snug text-[#b59c74] mt-0.5">
                                    {interpolateScale(act.desc, partyLevel)}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'hazards' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredHazards.map(h => {
                    const isSelected = selectedHazardIds.includes(h.id);
                    return (
                      <div
                        key={h.id}
                        className={`rounded-xl border p-3.5 flex flex-col gap-2 transition-all ${
                          isSelected
                            ? 'bg-[#231a11] border-[#d4a84b] shadow-lg'
                            : 'bg-[#1a140e] border-[#8b6914]/30 hover:border-[#8b6914]/65'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                              style={{ backgroundColor: `${h.color}18`, borderColor: `${h.color}55` }}
                            >
                              <i className={`ph-bold ${h.icon} text-base`} style={{ color: h.color }} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-[#f3e5c0] truncate">{h.label}</div>
                              <div className="text-[10px] text-[#a68c64]">{h.source}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleHazard(h.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex-shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#d4a84b] border-[#f3d27a] text-[#1a1209]'
                                : 'bg-[#2a1f14] border-[#8b6914]/45 text-[#e2cba0] hover:bg-[#3d2d1d]'
                            }`}
                          >
                            {isSelected ? '✓ Elegido' : '+ Añadir'}
                          </button>
                        </div>

                        <div className="text-[11px] leading-snug text-[#e2d0ad] bg-[#120e0a]/80 rounded-lg p-2.5 border border-[#8b6914]/20 space-y-1.5">
                          <div>
                            <strong className="text-[#fb923c]">Iniciativa 20 / Regla:</strong>{' '}
                            {interpolateScale(h.init20Rule, partyLevel)}
                          </div>
                          <div>
                            <strong className="text-[#38bdf8]">Diseño del mapa:</strong>{' '}
                            {h.mapIdea}
                          </div>
                          {h.escalation && (
                            <div>
                              <strong className="text-[#fbbf24]">Escalada:</strong>{' '}
                              {h.escalation}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activeTab === 'treats' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredTreats.map(tr => {
                    const isSelected = selectedTreatIds.includes(tr.id);
                    return (
                      <div
                        key={tr.id}
                        className={`rounded-xl border p-3.5 flex flex-col gap-2 transition-all ${
                          isSelected
                            ? 'bg-[#231a11] border-[#d4a84b] shadow-lg'
                            : 'bg-[#1a140e] border-[#8b6914]/30 hover:border-[#8b6914]/65'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                              style={{ backgroundColor: `${tr.color}18`, borderColor: `${tr.color}55` }}
                            >
                              <i className={`ph-bold ${tr.icon} text-base`} style={{ color: tr.color }} />
                            </div>
                            <div className="text-xs font-black text-[#f3e5c0] leading-tight">{tr.label}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleTreat(tr.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex-shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#d4a84b] border-[#f3d27a] text-[#1a1209]'
                                : 'bg-[#2a1f14] border-[#8b6914]/45 text-[#e2cba0] hover:bg-[#3d2d1d]'
                            }`}
                          >
                            {isSelected ? '✓ Elegido' : '+ Añadir'}
                          </button>
                        </div>

                        <div className="text-[11px] leading-snug text-[#e2d0ad] bg-[#120e0a]/80 rounded-lg p-2.5 border border-[#8b6914]/20 space-y-1">
                          <div>
                            <strong className="text-[#4ade80]">Regla interactiva:</strong>{' '}
                            {interpolateScale(tr.rule, partyLevel)}
                          </div>
                          <div>
                            <strong className="text-[#c9a96e]">Dónde ponerlo:</strong>{' '}
                            {tr.mapIdea}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Scene Blueprint + Action Injector */}
          <div className="w-full lg:w-[370px] xl:w-[400px] flex-shrink-0 bg-[#18120c] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#8b6914]/30 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-1.5">
                <i className="ph-bold ph-scroll text-[#d4a84b] text-sm" />
                <span className="font-cinzel text-xs font-black uppercase tracking-wider text-[#f3e5c0]">
                  Tu Guion de Escena
                </span>
              </div>
              {hasAnySelection && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[10.5px] text-[#a68c64] hover:text-[#fca5a5] font-semibold"
                >
                  Limpiar
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-3.5">
              {feedback && (
                <div className={`p-2.5 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
                  feedback.ok
                    ? 'bg-[#14532d]/35 border-[#4ade80]/50 text-[#86efac]'
                    : 'bg-[#7f1d1d]/35 border-[#f87171]/50 text-[#fca5a5]'
                }`}>
                  <i className={`ph-bold ${feedback.ok ? 'ph-check-circle' : 'ph-warning-circle'} text-sm flex-shrink-0`} />
                  <span>{feedback.text}</span>
                </div>
              )}

              {!hasAnySelection ? (
                <div className="text-center py-8 px-4 rounded-xl bg-[#120e0a] border border-dashed border-[#8b6914]/35 text-xs text-[#a68c64]">
                  Elige al menos un <strong className="text-[#f3e5c0]">Tema Mecánico</strong>, un{' '}
                  <strong className="text-[#f3e5c0]">Peligro Ambiental</strong> o un{' '}
                  <strong className="text-[#f3e5c0]">Juguete del Mapa</strong> en el panel izquierdo (o pulsa{' '}
                  <strong className="text-[#fde68a]">Inspirarme</strong>).
                </div>
              ) : (
                <>
                  {/* Selected Combat Type / Objective summary */}
                  {selectedCombatType && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-[#d4a84b]">
                        Objetivo / Tipo de Combate
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#120e0a] border border-[#d4a84b]/45 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#f3e5c0] flex items-center gap-1.5">
                            <i className={`ph-bold ${selectedCombatType.icon}`} style={{ color: selectedCombatType.color }} />
                            <span className="truncate">{selectedCombatType.label}</span>
                            <span className="text-[10px] text-[#a68c64] font-normal">({selectedCombatType.enLabel})</span>
                          </div>
                          <div className="text-[10.5px] text-[#d6c29d] mt-0.5">{selectedCombatType.objective}</div>
                          <div className="text-[10px] text-[#a68c64] mt-0.5">{selectedCombatType.composition}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedTypeId(null)}
                          className="text-[#a68c64] hover:text-[#fca5a5] p-0.5"
                          title="Quitar"
                        >
                          <i className="ph-bold ph-x text-xs" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Selected Themes summary */}
                  {selectedThemes.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-[#f97316]">
                        Temas Mecánicos ({selectedThemes.length})
                      </div>
                      {selectedThemes.map(t => (
                        <div key={t.id} className="p-2 rounded-lg bg-[#120e0a] border border-[#8b6914]/30 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f3e5c0] flex items-center gap-1.5">
                              <i className={`ph-bold ${t.icon}`} style={{ color: t.color }} />
                              <span className="truncate">{t.label}</span>
                            </div>
                            <div className="text-[10.5px] text-[#a68c64] mt-0.5 line-clamp-2">{t.howToRun}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleTheme(t)}
                            className="text-[#a68c64] hover:text-[#fca5a5] p-0.5"
                            title="Quitar"
                          >
                            <i className="ph-bold ph-x text-xs" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Selected Hazards summary */}
                  {selectedHazards.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-[#ef4444]">
                        Peligros y Relojes ({selectedHazards.length})
                      </div>
                      {selectedHazards.map(h => (
                        <div key={h.id} className="p-2 rounded-lg bg-[#120e0a] border border-[#8b6914]/30 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f3e5c0] flex items-center gap-1.5">
                              <i className={`ph-bold ${h.icon}`} style={{ color: h.color }} />
                              <span className="truncate">{h.label}</span>
                            </div>
                            <div className="text-[10.5px] text-[#a68c64] mt-0.5">
                              {interpolateScale(h.init20Rule, partyLevel)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleHazard(h.id)}
                            className="text-[#a68c64] hover:text-[#fca5a5] p-0.5"
                            title="Quitar"
                          >
                            <i className="ph-bold ph-x text-xs" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Selected Treats summary */}
                  {selectedTreats.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[10px] uppercase tracking-wider font-bold text-[#34d399]">
                        Juguetes del Mapa ({selectedTreats.length})
                      </div>
                      {selectedTreats.map(tr => (
                        <div key={tr.id} className="p-2 rounded-lg bg-[#120e0a] border border-[#8b6914]/30 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#f3e5c0] flex items-center gap-1.5">
                              <i className={`ph-bold ${tr.icon}`} style={{ color: tr.color }} />
                              <span className="truncate">{tr.label}</span>
                            </div>
                            <div className="text-[10.5px] text-[#a68c64] mt-0.5">
                              {interpolateScale(tr.rule, partyLevel)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleTreat(tr.id)}
                            className="text-[#a68c64] hover:text-[#fca5a5] p-0.5"
                            title="Quitar"
                          >
                            <i className="ph-bold ph-x text-xs" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* 1-Click Action Injector into current enemies/NPCs */}
              <div className="mt-1 p-3 rounded-xl bg-[#120e0a] border border-[#d4a84b]/40 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-black text-[#fde68a] flex items-center gap-1.5">
                    <i className="ph-bold ph-lightning text-[#d4a84b]" />
                    Inyectar en tus enemigos ({selectedActions.length})
                  </div>
                  {nonPlayerCreatures.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (targetCreatureIds.length === nonPlayerCreatures.length) {
                          setTargetCreatureIds([]);
                        } else {
                          setTargetCreatureIds(nonPlayerCreatures.map(c => c.id));
                        }
                      }}
                      className="text-[10px] text-[#c9a96e] hover:text-[#fde68a] font-bold"
                    >
                      {targetCreatureIds.length === nonPlayerCreatures.length ? 'Ninguno' : 'Todos'}
                    </button>
                  )}
                </div>

                {nonPlayerCreatures.length === 0 ? (
                  <p className="text-[11px] text-[#a68c64] leading-snug">
                    Añade enemigos o PNJs al combate/VTT y aparecerán aquí para inyectarles estas acciones y ataques en 1 clic.
                  </p>
                ) : (
                  <>
                    <div className="max-h-40 overflow-y-auto custom-scrollbar flex flex-col gap-1 pr-0.5">
                      {nonPlayerCreatures.map(c => {
                        const checked = targetCreatureIds.includes(c.id);
                        const inScene = sceneCreatureIdSet.has(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border cursor-pointer text-xs transition-colors ${
                              checked
                                ? 'bg-[#2a1f14] border-[#d4a84b]/65 text-[#f3e5c0]'
                                : 'bg-[#18120c] border-[#8b6914]/20 text-[#c9a96e] hover:border-[#8b6914]/45'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setTargetCreatureIds(prev =>
                                  prev.includes(c.id) ? prev.filter(id => id !== c.id) : [...prev, c.id]
                                )
                              }
                              className="accent-[#d4a84b]"
                            />
                            {c.token ? (
                              <img src={c.token} alt="" className="w-5 h-5 rounded-full object-cover flex-shrink-0" />
                            ) : (
                              <i className="ph-bold ph-skull text-xs text-[#a68c64]" />
                            )}
                            <span className="truncate font-semibold flex-1">{c.name}</span>
                            {inScene && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#1a5c2a] text-[#dcfce7] font-bold flex-shrink-0">
                                En esta escena
                              </span>
                            )}
                            <span className="text-[10px] text-[#a68c64] flex-shrink-0">PG {c.currentHp ?? c.maxHp ?? 0}</span>
                          </label>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={selectedActions.length === 0 || targetCreatureIds.length === 0 || !onUpdateCreature}
                      onClick={handleInjectActions}
                      className="w-full py-2 px-3 rounded-lg text-xs font-black bg-[#d4a84b] hover:bg-[#e2ba60] disabled:opacity-40 disabled:cursor-not-allowed text-[#1a1209] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <i className="ph-bold ph-lightning text-sm" />
                      Inyectar {selectedActions.length} acción{selectedActions.length !== 1 ? 'es' : ''} en {targetCreatureIds.length} enemigo{targetCreatureIds.length !== 1 ? 's' : ''}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Right Footer: Export / Apply to Scene / Send to VTT Log */}
            <div className="p-3 bg-[#14100c] border-t border-[#8b6914]/35 flex flex-col gap-2 flex-shrink-0">
              {onApplyToScene && (
                <>
                  <div className="rounded-lg bg-[#1a130c] border border-[#8b6914]/35 p-2 space-y-1.5 text-[10.5px] text-[#e8d9be]">
                    <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#d4a84b]">
                      Opciones al aplicar a la escena
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoPlaceProps}
                        onChange={e => setAutoPlaceProps(e.target.checked)}
                        className="accent-[#1a5c2a]"
                      />
                      <span>Ubicar objetos tácticos en el mapa (con imagen)</span>
                    </label>
                    {selectedTypeId === 'ambush' && (
                      <label className="flex items-center gap-2 cursor-pointer text-[#bae6fd]">
                        <input
                          type="checkbox"
                          checked={hideAmbushEnemies}
                          onChange={e => setHideAmbushEnemies(e.target.checked)}
                          className="accent-[#38bdf8]"
                        />
                        <span>Ocultar enemigos y crear prueba de Percepción (Emboscada)</span>
                      </label>
                    )}
                    {selectedTypeId === 'puzzle' && (
                      <label className="flex items-center gap-2 cursor-pointer text-[#e9d5ff]">
                        <input
                          type="checkbox"
                          checked={addPuzzleCheck}
                          onChange={e => setAddPuzzleCheck(e.target.checked)}
                          className="accent-[#a855f7]"
                        />
                        <span>Crear prueba de Investigación (Puzle)</span>
                      </label>
                    )}
                    {targetCreatureIds.length > 0 && selectedActions.length > 0 && onUpdateCreature && (
                      <label className="flex items-center gap-2 cursor-pointer text-[#fde68a]">
                        <input
                          type="checkbox"
                          checked={alsoInjectActions}
                          onChange={e => setAlsoInjectActions(e.target.checked)}
                          className="accent-[#d4a84b]"
                        />
                        <span>
                          Inyectar {selectedActions.length} acción{selectedActions.length !== 1 ? 'es' : ''} en {targetCreatureIds.length} enemigo{targetCreatureIds.length !== 1 ? 's' : ''}
                        </span>
                      </label>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!hasAnySelection}
                    onClick={() => {
                      const summaryText = buildSceneBriefText();
                      if (alsoInjectActions && targetCreatureIds.length > 0 && selectedActions.length > 0 && onUpdateCreature) {
                        handleInjectActions();
                      }
                      onApplyToScene({
                        combatType: selectedCombatType,
                        themes: selectedThemes,
                        selectedActions,
                        hazards: selectedHazards,
                        treats: selectedTreats,
                        partyLevel,
                        scaling,
                        summaryText,
                        options: {
                          autoPlaceProps,
                          hideAmbushEnemies,
                          addPuzzleCheck,
                        },
                      });
                      setFeedback({
                        ok: true,
                        text: `Aplicado a ${sceneContext?.sceneTitle ? `"${sceneContext.sceneTitle}"` : 'la escena actual'}.`,
                      });
                    }}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-40 border border-[#4ade80]/55 text-[#dcfce7] text-xs font-black flex items-center justify-center gap-1.5 shadow-md transition-colors"
                    title="Crea objetos gráficos tácticos, peligros, relojes, pruebas y plan estructurado en este bloque"
                  >
                    <i className="ph-bold ph-sparkle text-sm text-[#fde68a]" />
                    Aplicar a {sceneContext?.sceneTitle ? `"${sceneContext.sceneTitle}"` : 'esta escena'}
                  </button>
                </>
              )}
              <div className="flex items-center gap-2">
                {onSendLogEntry && (
                  <button
                    type="button"
                    disabled={!hasAnySelection}
                    onClick={handleSendToVttLog}
                    className="flex-1 py-2 px-2.5 rounded-lg bg-[#2a1f14] hover:bg-[#3d2d1d] disabled:opacity-40 border border-[#8b6914]/50 text-[#fde68a] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                    title="Envía este guion como nota privada (solo DM) al Registro del VTT"
                  >
                    <i className="ph-bold ph-scroll text-sm" />
                    Enviar al VTT (DM)
                  </button>
                )}
                <button
                  type="button"
                  disabled={!hasAnySelection}
                  onClick={handleCopyBrief}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-[#2a1f14] hover:bg-[#3d2d1d] disabled:opacity-40 border border-[#8b6914]/50 text-[#f3e5c0] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <i className="ph-bold ph-copy text-sm" />
                  Copiar guion
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

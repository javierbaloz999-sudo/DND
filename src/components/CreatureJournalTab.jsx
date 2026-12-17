import { useState, useMemo } from 'react';
import OrnamentalEmblem from './OrnamentalEmblem.jsx';
import { generateId } from '../utils/index.jsx';
import {
  CLUE_CATEGORIES,
  CLUE_CATEGORY_MAP,
  formatJournalDate,
  collectKnownQuests,
  extractRevealedJournalEntries,
  filterJournalEntriesForPlayer,
} from '../utils/journalUtils.js';

/**
 * CreatureJournalTab — Pestaña "Diario / Pistas" estilo Baldur's Gate 3.
 *
 * - Para PNJs / Enemigos / Bosses (vista DM):
 *     Permite preparar pistas/secretos ("Lo que sabe"), con categoría, Trama/Misión y CD opcional.
 *     Con 1 clic se marcan como Reveladas (registrando fecha + sesión + si fue a todo el grupo o a PJs específicos).
 * - Para PJs (vista DM y vista Jugador):
 *     1) Diario de Historia (Automático): agrupa por Trama/Misión o Cronológico todas las pistas reveladas a este PJ.
 *     2) Notas Libres: espacio libre del jugador (creature.notes) para que anote lo que quiera sin mezclarse.
 */
export default function CreatureJournalTab({
  creature,
  allCreatures = [],
  journalEntries = null, // En PlayerView viene directo desde Firestore
  isPlayerView = false,
  canEdit = true,
  defaultSessionLabel = '',
  onUpdate,
}) {
  const isPlayerCreature = creature?.type === 'player';

  // ── DM NPC Clues state ────────────────────────────────────────────────────
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingClueId, setEditingClueId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDetail, setDraftDetail] = useState('');
  const [draftCategory, setDraftCategory] = useState('clue');
  const [draftQuest, setDraftQuest] = useState('');
  const [draftDc, setDraftDc] = useState('');
  const [draftSession, setDraftSession] = useState(defaultSessionLabel || '');
  const [expandedTargetsId, setExpandedTargetsId] = useState(null);

  // ── PJ BG3 Journal state ──────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState('quest'); // 'quest' | 'timeline'
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [collapsedQuests, setCollapsedQuests] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  const playerCreatures = useMemo(
    () => (allCreatures || []).filter(c => c?.type === 'player'),
    [allCreatures]
  );

  const knownQuests = useMemo(
    () => collectKnownQuests(allCreatures),
    [allCreatures]
  );

  const clues = Array.isArray(creature?.clues) ? creature.clues : [];

  // Entries visible to this PJ (from Firestore in PlayerView, or computed live from allCreatures in DM view)
  const visibleEntries = useMemo(() => {
    if (!isPlayerCreature) return [];
    const base = Array.isArray(journalEntries)
      ? journalEntries
      : extractRevealedJournalEntries(allCreatures);
    return filterJournalEntriesForPlayer(base, creature?.id);
  }, [isPlayerCreature, journalEntries, allCreatures, creature?.id]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleEntries.filter(e => {
      if (filterCat !== 'all' && e.category !== filterCat) return false;
      if (!q) return true;
      return (
        (e.title || '').toLowerCase().includes(q)
        || (e.detail || '').toLowerCase().includes(q)
        || (e.quest || '').toLowerCase().includes(q)
        || (e.sourceName || '').toLowerCase().includes(q)
        || (e.sessionLabel || '').toLowerCase().includes(q)
      );
    });
  }, [visibleEntries, filterCat, search]);

  const groupedByQuest = useMemo(() => {
    const map = new Map();
    for (const e of filteredEntries) {
      const key = e.quest || 'Sin trama asignada';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(e);
    }
    // Named quests first (most recently updated), "Sin trama asignada" last
    return Array.from(map.entries()).sort(([ka, la], [kb, lb]) => {
      if (ka === 'Sin trama asignada') return 1;
      if (kb === 'Sin trama asignada') return -1;
      return (lb[0]?.revealedAt || 0) - (la[0]?.revealedAt || 0);
    });
  }, [filteredEntries]);

  // ── NPC Clue handlers (DM) ────────────────────────────────────────────────
  const resetForm = () => {
    setDraftTitle('');
    setDraftDetail('');
    setDraftCategory('clue');
    setDraftQuest('');
    setDraftDc('');
    setDraftSession(defaultSessionLabel || '');
    setEditingClueId(null);
    setShowAddForm(false);
  };

  const startEditClue = (clue) => {
    setEditingClueId(clue.id);
    setDraftTitle(clue.title || '');
    setDraftDetail(clue.detail || '');
    setDraftCategory(clue.category || 'clue');
    setDraftQuest(clue.quest || '');
    setDraftDc(clue.dcCheck || '');
    setDraftSession(clue.sessionLabel || defaultSessionLabel || '');
    setShowAddForm(true);
  };

  const handleSaveClue = () => {
    const title = draftTitle.trim();
    const detail = draftDetail.trim();
    if (!title && !detail) return;
    if (editingClueId) {
      const next = clues.map(c =>
        c.id === editingClueId
          ? {
              ...c,
              title: title || detail.slice(0, 48),
              detail,
              category: draftCategory,
              quest: draftQuest.trim(),
              dcCheck: draftDc.trim(),
              sessionLabel: draftSession.trim() || c.sessionLabel || '',
            }
          : c
      );
      onUpdate(creature.id, { clues: next });
    } else {
      const item = {
        id: `clue_${generateId()}`,
        title: title || detail.slice(0, 48),
        detail,
        category: draftCategory,
        quest: draftQuest.trim(),
        dcCheck: draftDc.trim(),
        revealed: false,
        revealedAt: null,
        sessionLabel: draftSession.trim() || defaultSessionLabel || '',
        targetPlayerIds: [],
      };
      onUpdate(creature.id, { clues: [item, ...clues] });
    }
    resetForm();
  };

  const handleToggleReveal = (clueId) => {
    const next = clues.map(c => {
      if (c.id !== clueId) return c;
      const nowRevealed = !c.revealed;
      return {
        ...c,
        revealed: nowRevealed,
        revealedAt: nowRevealed ? (c.revealedAt || Date.now()) : null,
        sessionLabel: nowRevealed ? (c.sessionLabel || defaultSessionLabel || '') : c.sessionLabel,
      };
    });
    onUpdate(creature.id, { clues: next });
  };

  const handleToggleTargetPlayer = (clueId, playerId) => {
    const next = clues.map(c => {
      if (c.id !== clueId) return c;
      const cur = Array.isArray(c.targetPlayerIds) ? c.targetPlayerIds : [];
      if (playerId === 'ALL') {
        return { ...c, targetPlayerIds: [] };
      }
      const exists = cur.includes(playerId);
      const updated = exists ? cur.filter(id => id !== playerId) : [...cur, playerId];
      return { ...c, targetPlayerIds: updated };
    });
    onUpdate(creature.id, { clues: next });
  };

  const handleUpdateClueSession = (clueId, sessionLabel) => {
    const next = clues.map(c => (c.id === clueId ? { ...c, sessionLabel } : c));
    onUpdate(creature.id, { clues: next });
  };

  const handleDeleteClue = (clueId) => {
    const next = clues.filter(c => c.id !== clueId);
    onUpdate(creature.id, { clues: next });
  };

  const handleCopyEntryToNotes = (entry) => {
    if (!canEdit || !onUpdate) return;
    const prefix = [entry.sessionLabel, entry.sourceName].filter(Boolean).join(' · ');
    const line = `[${prefix || 'Diario'}] ${entry.title}${entry.detail ? `: ${entry.detail}` : ''}`;
    const existing = String(creature.personalJournal || '').trim();
    const nextText = existing ? `${existing}\n• ${line}` : `• ${line}`;
    onUpdate(creature.id, { personalJournal: nextText });
    setCopiedId(entry.id);
    setTimeout(() => setCopiedId(prev => (prev === entry.id ? null : prev)), 1800);
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA 1: PNJ / ENEMIGO / BOSS (DM) — "Lo que sabe" (Pistas & Secretos)
  // ═══════════════════════════════════════════════════════════════════════════
  if (!isPlayerCreature) {
    const revealedCount = clues.filter(c => c.revealed).length;

    return (
      <div className="flex flex-col gap-3">
        {/* Header bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap bg-[#e8d4a8]/45 border border-[#8b6914]/35 rounded-xl px-3 py-2">
          <div>
            <div className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
              <i className="ph-bold ph-book-open-text text-[#8b6914] text-sm"></i>
              Información y Pistas que sabe {creature.name}
            </div>
            <p className="text-[10.5px] text-[#6b4c2a]">
              {clues.length === 0
                ? 'Prepara secretos, rumores o pistas; al marcarlos como revelados se añaden al Diario de los PJs.'
                : `${revealedCount} de ${clues.length} reveladas a los jugadores`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (showAddForm) resetForm();
              else {
                setDraftSession(defaultSessionLabel || '');
                setShowAddForm(true);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#5c3317] hover:bg-[#3e210e] text-[#faf4e8] text-[11px] font-bold transition-colors"
          >
            <i className={`ph-bold ${showAddForm ? 'ph-x' : 'ph-plus'} text-xs`}></i>
            {showAddForm ? 'Cancelar' : 'Nueva pista'}
          </button>
        </div>

        {/* Add / Edit Clue form */}
        {showAddForm && (
          <div className="rounded-xl bg-[#faf4e8] border-2 border-[#8b6914]/50 p-3 space-y-2.5 shadow-sm">
            <div className="text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317]">
              {editingClueId ? 'Editar pista / secreto' : 'Nueva pista o información'}
            </div>

            <div className="flex flex-wrap gap-1">
              {CLUE_CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setDraftCategory(cat.id)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-all ${
                    draftCategory === cat.id
                      ? `${cat.badgeCls} ring-1 ring-current`
                      : 'bg-[#f0e6cc]/60 text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className={`ph-bold ${cat.icon} text-[11px]`}></i>
                  {cat.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={draftTitle}
              onChange={e => setDraftTitle(e.target.value)}
              placeholder="Título corto (ej. Entrada secreta bajo la taberna)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-xs font-semibold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
            />

            <textarea
              rows={3}
              value={draftDetail}
              onChange={e => setDraftDetail(e.target.value)}
              placeholder="Qué sabe o qué revela este PNJ a los jugadores..."
              className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#8b6914]/40 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] resize-y"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-0.5">
                  Trama / Misión (opcional)
                </label>
                <input
                  type="text"
                  list="dnd-known-quests-list"
                  value={draftQuest}
                  onChange={e => setDraftQuest(e.target.value)}
                  placeholder="Ej. El Culto del Dragón"
                  className="w-full px-2 py-1 rounded-lg bg-white border border-[#8b6914]/35 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />
                <datalist id="dnd-known-quests-list">
                  {knownQuests.map(q => <option key={q} value={q} />)}
                </datalist>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-0.5">
                  CD / Condición (solo DM)
                </label>
                <input
                  type="text"
                  value={draftDc}
                  onChange={e => setDraftDc(e.target.value)}
                  placeholder="Ej. Persuasión CD 14 o soborno 10 po"
                  className="w-full px-2 py-1 rounded-lg bg-white border border-[#8b6914]/35 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e8d4a8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveClue}
                disabled={!draftTitle.trim() && !draftDetail.trim()}
                className="px-3.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-white text-xs font-bold disabled:opacity-40"
              >
                {editingClueId ? 'Guardar cambios' : 'Añadir pista'}
              </button>
            </div>
          </div>
        )}

        {/* Clues list */}
        {clues.length === 0 && !showAddForm ? (
          <div className="rounded-xl border border-dashed border-[#8b6914]/40 bg-[#faf4e8]/50 p-6 text-center space-y-2">
            <i className="ph-bold ph-scroll text-2xl text-[#8b6914]/60"></i>
            <p className="text-xs font-semibold text-[#5c3317]">
              Este personaje aún no tiene pistas o secretos cargados.
            </p>
            <p className="text-[11px] text-[#6b4c2a] max-w-sm mx-auto">
              Añade lo que sabe y márcalo con 1 clic durante la partida para actualizar automáticamente el Diario de los jugadores.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {clues.map(clue => {
              const cat = CLUE_CATEGORY_MAP[clue.category] || CLUE_CATEGORY_MAP.clue;
              const isRevealed = Boolean(clue.revealed);
              const targets = Array.isArray(clue.targetPlayerIds) ? clue.targetPlayerIds : [];
              const targetNames = targets.length === 0
                ? 'Todo el grupo'
                : targets
                    .map(id => playerCreatures.find(p => p.id === id)?.name)
                    .filter(Boolean)
                    .join(', ') || 'PJs seleccionados';

              return (
                <div
                  key={clue.id}
                  className={`rounded-xl border p-2.5 transition-all ${
                    isRevealed
                      ? 'bg-[#f0fdf4]/85 border-[#16a34a]/45 shadow-sm'
                      : 'bg-[#faf4e8]/85 border-[#8b6914]/35'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {/* 1-click Reveal toggle button */}
                    <button
                      type="button"
                      onClick={() => handleToggleReveal(clue.id)}
                      title={isRevealed ? 'Marcar como oculto (quitar del Diario de PJs)' : 'Marcar como revelado (enviar al Diario de PJs)'}
                      className={`mt-0.5 flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors ${
                        isRevealed
                          ? 'bg-[#16a34a] text-white border-[#15803d] hover:bg-[#15803d]'
                          : 'bg-[#e8d4a8]/70 text-[#5c3317] border-[#8b6914]/45 hover:bg-[#d9be89]'
                      }`}
                    >
                      <i className={`ph-bold ${isRevealed ? 'ph-check-circle' : 'ph-lock-simple'} text-xs`}></i>
                      {isRevealed ? 'Revelado' : 'Oculto'}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold border ${cat.badgeCls}`}>
                          <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
                          {cat.label}
                        </span>
                        {clue.quest && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold bg-[#5c3317]/10 text-[#5c3317] border border-[#8b6914]/30">
                            <i className="ph-bold ph-bookmark-simple text-[9px]"></i>
                            {clue.quest}
                          </span>
                        )}
                        {clue.dcCheck && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold bg-[#4a1c6b]/10 text-[#4a1c6b] border border-[#4a1c6b]/30" title="Solo visible para el DM">
                            <i className="ph-bold ph-dice-twenty text-[10px]"></i>
                            {clue.dcCheck}
                          </span>
                        )}
                      </div>

                      <div className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1">
                        {clue.title}
                      </div>

                      {clue.detail && (
                        <p className="text-[11.5px] text-[#3e2b1a] mt-0.5 whitespace-pre-wrap leading-relaxed">
                          {clue.detail}
                        </p>
                      )}

                      {/* Metadata row when revealed */}
                      {isRevealed && (
                        <div className="mt-2 pt-1.5 border-t border-[#16a34a]/25 flex items-center gap-2 flex-wrap text-[10px] text-[#166534]">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <i className="ph-bold ph-clock text-[11px]"></i>
                            {formatJournalDate(clue.revealedAt)}
                          </span>
                          <input
                            type="text"
                            value={clue.sessionLabel || ''}
                            onChange={e => handleUpdateClueSession(clue.id, e.target.value)}
                            placeholder="Sesión #"
                            title="Etiqueta de sesión en que se reveló"
                            className="w-24 px-1.5 py-0.5 rounded bg-white/80 border border-[#16a34a]/35 text-[10px] font-bold text-[#14532d] focus:outline-none focus:border-[#16a34a]"
                          />
                          <button
                            type="button"
                            onClick={() => setExpandedTargetsId(expandedTargetsId === clue.id ? null : clue.id)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 hover:bg-white border border-[#16a34a]/35 text-[10px] font-bold text-[#14532d]"
                            title="Elegir qué jugadores conocen esta pista"
                          >
                            <i className="ph-bold ph-users text-[11px]"></i>
                            {targetNames}
                            <i className={`ph-bold ${expandedTargetsId === clue.id ? 'ph-caret-up' : 'ph-caret-down'} text-[9px]`}></i>
                          </button>
                        </div>
                      )}

                      {/* Target PJ selector */}
                      {isRevealed && expandedTargetsId === clue.id && (
                        <div className="mt-1.5 p-2 rounded-lg bg-white/90 border border-[#16a34a]/30 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleTargetPlayer(clue.id, 'ALL')}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              targets.length === 0
                                ? 'bg-[#16a34a] text-white border-[#15803d]'
                                : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35'
                            }`}
                          >
                            Todo el grupo
                          </button>
                          {playerCreatures.map(pj => {
                            const selected = targets.includes(pj.id);
                            return (
                              <button
                                key={pj.id}
                                type="button"
                                onClick={() => handleToggleTargetPlayer(clue.id, pj.id)}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  selected
                                    ? 'bg-[#1d4ed8] text-white border-[#1e40af]'
                                    : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                }`}
                              >
                                {pj.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Edit / Delete */}
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditClue(clue)}
                        title="Editar pista"
                        className="p-1 rounded text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e8d4a8]"
                      >
                        <i className="ph-bold ph-pencil-simple text-xs"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClue(clue.id)}
                        title="Eliminar pista"
                        className="p-1 rounded text-[#7a1c1c]/70 hover:text-[#7a1c1c] hover:bg-[#fee2e2]"
                      >
                        <i className="ph-bold ph-trash text-xs"></i>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA 2: PJ (DM & JUGADOR) — Diario estilo Baldur's Gate 3 + Notas Libres
  // ═══════════════════════════════════════════════════════════════════════════
  const renderEntryCard = (entry) => {
    const cat = CLUE_CATEGORY_MAP[entry.category] || CLUE_CATEGORY_MAP.clue;
    const isExclusive = Array.isArray(entry.targetPlayerIds) && entry.targetPlayerIds.length > 0;

    return (
      <div
        key={entry.id}
        className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-2.5 shadow-sm space-y-1"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold border ${cat.badgeCls}`}>
              <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
              {cat.label}
            </span>
            {viewMode === 'timeline' && entry.quest && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold bg-[#5c3317]/10 text-[#5c3317] border border-[#8b6914]/30">
                <i className="ph-bold ph-bookmark-simple text-[9px]"></i>
                {entry.quest}
              </span>
            )}
            {isExclusive && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0 rounded-full text-[9.5px] font-bold bg-[#4a1c6b]/15 text-[#4a1c6b] border border-[#4a1c6b]/35" title="Información revelada en privado">
                <i className="ph-bold ph-eye text-[10px]"></i>
                Privado
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-[#6b4c2a]">
            {entry.sessionLabel && (
              <span className="font-bold px-1.5 py-0 rounded bg-[#e8d4a8]/80 text-[#5c3317]">
                {entry.sessionLabel}
              </span>
            )}
            <span>{formatJournalDate(entry.revealedAt)}</span>
          </div>
        </div>

        <div className="font-cinzel font-bold text-xs text-[#2c1a0e]">
          {entry.title}
        </div>

        {entry.detail && (
          <p className="text-[11.5px] text-[#3e2b1a] whitespace-pre-wrap leading-relaxed">
            {entry.detail}
          </p>
        )}

        <div className="pt-1 flex items-center justify-between gap-2 text-[10px] text-[#6b4c2a]">
          <span className="inline-flex items-center gap-1 font-semibold">
            <i className="ph-bold ph-user-circle text-xs text-[#8b6914]"></i>
            Fuente: <strong className="text-[#2c1a0e]">{entry.sourceName}</strong>
          </span>

          {canEdit && onUpdate && (
            <button
              type="button"
              onClick={() => handleCopyEntryToNotes(entry)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e8d4a8]/70 hover:bg-[#e8d4a8] text-[#5c3317] font-bold transition-colors"
              title="Copiar esta entrada a tus notas libres"
            >
              <i className={`ph-bold ${copiedId === entry.id ? 'ph-check text-[#16a34a]' : 'ph-note-pencil'} text-[11px]`}></i>
              {copiedId === entry.id ? 'Copiado' : 'A mis notas'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {/* ── SECCIÓN 1: DIARIO DE HISTORIA (AUTOMÁTICO — ESTILO BG3) ── */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap bg-[#e8d4a8]/45 border border-[#8b6914]/35 rounded-xl px-3 py-2">
          <div>
            <div className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
              <i className="ph-bold ph-book-open-text text-[#8b6914] text-sm"></i>
              Diario de Historia y Misiones
              <span className="px-1.5 py-0 rounded-full text-[10px] font-bold bg-[#8b6914]/20 text-[#5c3317]">
                {visibleEntries.length}
              </span>
            </div>
            <p className="text-[10.5px] text-[#6b4c2a]">
              Se actualiza automáticamente cuando descubres pistas o secretos de los personajes.
            </p>
          </div>

          {/* View toggle: Por Trama vs Cronológico */}
          <div className="inline-flex rounded-lg border border-[#8b6914]/40 bg-[#faf4e8] p-0.5 text-[10.5px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode('quest')}
              className={`px-2 py-1 rounded-md transition-colors ${
                viewMode === 'quest' ? 'bg-[#5c3317] text-[#faf4e8]' : 'text-[#5c3317] hover:bg-[#e8d4a8]'
              }`}
            >
              Por Trama
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-2 py-1 rounded-md transition-colors ${
                viewMode === 'timeline' ? 'bg-[#5c3317] text-[#faf4e8]' : 'text-[#5c3317] hover:bg-[#e8d4a8]'
              }`}
            >
              Cronológico
            </button>
          </div>
        </div>

        {/* Filters + Search */}
        {visibleEntries.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex items-center gap-1 flex-wrap flex-1">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  filterCat === 'all'
                    ? 'bg-[#5c3317] text-[#faf4e8] border-[#5c3317]'
                    : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                }`}
              >
                Todas
              </button>
              {CLUE_CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCat(cat.id)}
                  className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    filterCat === cat.id
                      ? `${cat.badgeCls} ring-1 ring-current`
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className={`ph-bold ${cat.icon} text-[10px]`}></i>
                  {cat.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar en el diario..."
              className="sm:w-44 px-2.5 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/35 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
            />
          </div>
        )}

        {/* Entries body */}
        {filteredEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#8b6914]/40 bg-[#faf4e8]/50 p-6 text-center space-y-2">
            <OrnamentalEmblem kind="scroll" size={56} className="opacity-80" />
            <p className="text-xs font-semibold text-[#5c3317]">
              {visibleEntries.length === 0
                ? 'Aún no hay pistas registradas en el diario.'
                : 'Ninguna entrada coincide con ese filtro.'}
            </p>
            {!isPlayerView && visibleEntries.length === 0 && (
              <p className="text-[11px] text-[#6b4c2a]">
                Abre la pestaña <strong>Diario</strong> de cualquier PNJ y marca una pista como <strong>Revelada</strong> para que aparezca aquí.
              </p>
            )}
          </div>
        ) : viewMode === 'quest' ? (
          <div className="space-y-2.5">
            {groupedByQuest.map(([questName, items]) => {
              const isCollapsed = Boolean(collapsedQuests[questName]);
              return (
                <div
                  key={questName}
                  className="rounded-xl border border-[#8b6914]/40 bg-[#f0e6cc]/45 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setCollapsedQuests(p => ({ ...p, [questName]: !p[questName] }))}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-[#e8d4a8]/65 hover:bg-[#e8d4a8] text-left transition-colors"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <i className="ph-bold ph-bookmark-simple text-xs text-[#8b6914] flex-shrink-0"></i>
                      <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                        {questName}
                      </span>
                      <span className="px-1.5 py-0 rounded-full text-[9.5px] font-bold bg-[#5c3317]/15 text-[#5c3317]">
                        {items.length}
                      </span>
                    </div>
                    <i className={`ph-bold ${isCollapsed ? 'ph-caret-right' : 'ph-caret-down'} text-xs text-[#6b4c2a]`}></i>
                  </button>
                  {!isCollapsed && (
                    <div className="p-2 space-y-2">
                      {items.map(renderEntryCard)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredEntries.map(renderEntryCard)}
          </div>
        )}
      </div>

      {/* ── SECCIÓN 2: NOTAS LIBRES DEL JUGADOR ── */}
      <div className="rounded-xl border border-[#8b6914]/40 bg-[#faf4e8]/80 p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
            <i className="ph-bold ph-notebook text-[#8b6914] text-sm"></i>
            Notas Libres de {creature.name}
          </div>
          <span className="text-[10px] text-[#6b4c2a]">
            {canEdit ? 'Espacio libre · se guarda automáticamente' : 'Solo lectura'}
          </span>
        </div>
        <textarea
          rows={5}
          value={creature.personalJournal || ''}
          readOnly={!canEdit}
          onChange={e => canEdit && onUpdate && onUpdate(creature.id, { personalJournal: e.target.value })}
          placeholder="Escribe aquí tus teorías, nombres de PNJs, deudas, objetivos personales o lo que quieras recordar..."
          className="w-full px-2.5 py-2 rounded-lg bg-white/90 border border-[#8b6914]/35 text-xs text-[#2c1a0e] leading-relaxed focus:outline-none focus:border-[#8b6914] resize-y custom-scrollbar"
        />
      </div>
    </div>
  );
}

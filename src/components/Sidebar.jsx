import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import SessionSharePanel from './SessionSharePanel.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { getTypeIcon } from '../utils/index.jsx';
import { TYPE_STYLES } from '../constants/index.js';
import { rollQuickInitiative } from '../hooks/useCombatLogic.js';
import { exportFullBackup, importFullBackup } from '../utils/fullBackup.js';
import { useFactions } from '../utils/factions.js';

const AddCreatureModal = lazy(() => import('./AddCreatureModal.jsx'));
const CharacterCreatorModal = lazy(() => import('./CharacterCreatorModal.jsx'));
const EncounterIOModal = lazy(() => import('./EncounterIOModal.jsx'));

function buildCombatEntries(list) {
  const entries = [];
  const seenGroups = new Map();
  for (const c of list || []) {
    if (c.groupId) {
      const base = c.name.replace(/\s+\d+$/, '').trim().toLowerCase();
      if (!seenGroups.has(c.groupId)) {
        const entry = {
          key: `group:${c.groupId}`,
          name: c.groupName || c.name.replace(/\s+\d+$/, ''),
          count: 1,
          type: c.type,
          hasPlayer: c.type === 'player',
          _baseNames: new Set([base]),
          isMixed: c.type === 'player',
          characterClass: c.characterClass,
          monsterType: c.monsterType,
          token: c.token || '',
          tokenFrame: c.tokenFrame || 'auto',
          tokenMode: c.tokenMode || 'circle',
          stats: c.stats,
          initiative: c.initiative ?? 0,
          inCombat: Boolean(c.inCombat),
          factionId: c.factionId || null,
        };
        seenGroups.set(c.groupId, entry);
        entries.push(entry);
      } else {
        const g = seenGroups.get(c.groupId);
        g.count += 1;
        g.inCombat = g.inCombat || Boolean(c.inCombat);
        g._baseNames.add(base);
        if (c.type === 'player') {
          g.hasPlayer = true;
          g.type = 'player';
          if (c.token) {
            g.token = c.token;
            g.tokenFrame = c.tokenFrame || 'auto';
            g.tokenMode = c.tokenMode || 'circle';
          }
        } else if (!g.token && c.token) {
          g.token = c.token;
          g.tokenFrame = c.tokenFrame || 'auto';
          g.tokenMode = c.tokenMode || 'circle';
        }
        if (!g.factionId && c.factionId) g.factionId = c.factionId;
        g.isMixed = g.hasPlayer || g._baseNames.size > 1;
      }
    } else {
      entries.push({
        key: c.id,
        name: c.name,
        count: 1,
        type: c.type,
        hasPlayer: c.type === 'player',
        isMixed: false,
        characterClass: c.characterClass,
        monsterType: c.monsterType,
        token: c.token || '',
        tokenFrame: c.tokenFrame || 'auto',
        tokenMode: c.tokenMode || 'circle',
        stats: c.stats,
        initiative: c.initiative ?? 0,
        inCombat: Boolean(c.inCombat),
        factionId: c.factionId || null,
      });
    }
  }
  return entries;
}

export default function Sidebar({
  fullPage = false,
  isOpen,
  onToggleSidebar = null,
  creatures,
  round,
  turnIndex,
  onAddCreature,
  onImportCreatures,
  onConfigureCombat,
  onClear,
  onExport,
  onImport,
  fileInputRef,
  viewMode,
  onExitCombat,
  // Session props
  sessionActive,
  sessionPlayerUrls,
  sessionPermissions,
  sessionSyncing,
  onStartSession,
  onStopSession,
  onSetPlayerPermission,
  onAddPlayerToSession = null,
  onOpenShop,
  onOpenMusic,
  onOpenTokenPrint,
  onOpenSheetExport,
  onOpenNpcs,
  onOpenEncounterGenerator,
  onOpenTabletopCombat = null,
}) {
  const [showAddModal,      setShowAddModal]      = useState(false);
  const [showCharCreator,   setShowCharCreator]   = useState(false);
  const [showEncounterIO,   setShowEncounterIO]   = useState(false);
  const [utilitiesOpen,     setUtilitiesOpen]     = useState(true);
  const [showReorderDialog, setShowReorderDialog] = useState(false);
  const [draftConfig,       setDraftConfig]       = useState({});
  const [backupBusy,        setBackupBusy]        = useState(false);
  const [factionFilter,     setFactionFilter]     = useState('all');
  const { factions } = useFactions();
  const fullBackupInputRef = useRef(null);

  const handleExportFullBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const info = await exportFullBackup();
      alert(`Respaldo completo descargado (${info.filename}).\n• ${info.keyCount} bloques de datos\n• ${info.imageCount} imágenes de mapas/recursos\n• Tamaño: ${info.sizeLabel}`);
    } catch (err) {
      alert(err?.message || 'No se pudo exportar el respaldo completo.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportFullBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = window.confirm(
      '¿Restaurar respaldo completo?\n\nEsto cargará tus criaturas, módulos, mapas tácticos, muros, niebla, NPCs, sesiones, tesorería, homebrew e imágenes.\n\n(Tu conexión de Spotify en este navegador se mantendrá intacta.)'
    );
    if (!ok) return;
    setBackupBusy(true);
    try {
      const info = await importFullBackup(file, { preserveExistingSpotify: true });
      alert(`Respaldo restaurado correctamente (${info.keyCount} bloques de datos y ${info.imageCount} imágenes). Se recargará la página para aplicar todo.`);
      window.location.reload();
    } catch (err) {
      alert(err?.message || 'No se pudo importar el respaldo completo.');
    } finally {
      setBackupBusy(false);
    }
  };

  const combatEntries = buildCombatEntries(creatures);
  const facIdSet = new Set(factions.map(f => f.id));
  const filteredCombatEntries = factionFilter === 'all'
    ? combatEntries
    : combatEntries.filter(e => (
        factionFilter === 'unassigned'
          ? (e.type !== 'player' && (!e.factionId || !facIdSet.has(e.factionId)))
          : e.factionId === factionFilter
      ));

  const includeFactionMembers = (facId) => {
    setDraftConfig(prev => {
      const next = { ...prev };
      for (const entry of combatEntries) {
        if (entry.factionId !== facId) continue;
        const cur = next[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
        let nextInit = cur.initiative;
        const numInit = parseInt(nextInit, 10);
        if (!entry.hasPlayer && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
          nextInit = String(rollQuickInitiative(entry.stats));
        }
        next[entry.key] = { ...cur, included: true, initiative: nextInit };
      }
      return next;
    });
  };

  const openReorderDialog = () => {
    const entries = buildCombatEntries(creatures);
    const nextDraft = {};
    for (const entry of entries) {
      const hasInit = Number(entry.initiative) !== 0 && entry.initiative !== '';
      const defaultIncluded = viewMode === 'combat'
        ? entry.inCombat
        : (entry.type === 'player' || entry.hasPlayer);

      let initStr = hasInit ? String(entry.initiative) : '';
      // Auto-roll silently for included non-players without an initiative yet
      if (defaultIncluded && !entry.hasPlayer && entry.type !== 'player' && !hasInit) {
        initStr = String(rollQuickInitiative(entry.stats));
      }

      nextDraft[entry.key] = {
        included: defaultIncluded,
        initiative: initStr,
        quantity: String(entry.count),
      };
    }
    setDraftConfig(nextDraft);
    setShowReorderDialog(true);
  };

  const toggleEntryIncluded = (entry) => {
    setDraftConfig(prev => {
      const cur = prev[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
      const nextIncluded = !cur.included;
      let nextInit = cur.initiative;
      const numInit = parseInt(nextInit, 10);
      // When checking a non-player with no initiative, silently auto-roll 1d20 + DEX
      if (nextIncluded && !entry.hasPlayer && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
        nextInit = String(rollQuickInitiative(entry.stats));
      }
      return {
        ...prev,
        [entry.key]: { ...cur, included: nextIncluded, initiative: nextInit },
      };
    });
  };

  const updateEntryInit = (entry, value) => {
    setDraftConfig(prev => {
      const cur = prev[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
      return {
        ...prev,
        [entry.key]: {
          ...cur,
          initiative: value,
          included: value !== '' ? true : cur.included,
        },
      };
    });
  };

  const updateEntryQty = (entry, value) => {
    setDraftConfig(prev => {
      const cur = prev[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
      const parsedQty = parseInt(value, 10);
      const shouldInclude = cur.included || (!Number.isNaN(parsedQty) && parsedQty > 1);
      let nextInit = cur.initiative;
      const numInit = parseInt(nextInit, 10);
      if (shouldInclude && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
        nextInit = String(rollQuickInitiative(entry.stats));
      }
      return {
        ...prev,
        [entry.key]: {
          ...cur,
          quantity: value,
          included: shouldInclude,
          initiative: nextInit,
        },
      };
    });
  };

  const rollSingleEntry = (entry) => {
    const rolled = rollQuickInitiative(entry.stats);
    setDraftConfig(prev => {
      const cur = prev[entry.key] || { included: true, initiative: '', quantity: String(entry.count) };
      return {
        ...prev,
        [entry.key]: { ...cur, included: true, initiative: String(rolled) },
      };
    });
  };

  const rerollAllNonPlayers = () => {
    setDraftConfig(prev => {
      const next = { ...prev };
      for (const entry of combatEntries) {
        if (entry.type === 'player' || entry.hasPlayer) continue;
        const cur = next[entry.key];
        if (!cur?.included) continue;
        next[entry.key] = { ...cur, initiative: String(rollQuickInitiative(entry.stats)) };
      }
      return next;
    });
  };

  const setAllIncluded = (included) => {
    setDraftConfig(prev => {
      const next = { ...prev };
      for (const entry of combatEntries) {
        const cur = next[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
        let nextInit = cur.initiative;
        const numInit = parseInt(nextInit, 10);
        if (included && !entry.hasPlayer && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
          nextInit = String(rollQuickInitiative(entry.stats));
        }
        next[entry.key] = { ...cur, included, initiative: nextInit };
      }
      return next;
    });
  };

  const allIncluded = combatEntries.length > 0 && combatEntries.every(e => Boolean(draftConfig[e.key]?.included));
  const someIncluded = combatEntries.some(e => Boolean(draftConfig[e.key]?.included));

  const handleConfirmReorder = () => {
    onConfigureCombat(draftConfig, true);
    setShowReorderDialog(false);
  };

  useEffect(() => {
    if (!showReorderDialog) return;
    const onKey = (e) => { if (e.key === 'Escape') setShowReorderDialog(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showReorderDialog]);

  const includedCount = combatEntries.reduce((acc, entry) => {
    const cfg = draftConfig[entry.key];
    if (!cfg?.included) return acc;
    const qty = (entry.type === 'player' || entry.isMixed)
      ? entry.count
      : Math.max(1, parseInt(cfg.quantity, 10) || 1);
    return acc + qty;
  }, 0);

  return (
    <>
      {/* Hidden file input always mounted so Import works even when Sidebar is collapsed */}
      <input type="file" accept=".json" style={{ display: 'none' }} ref={fileInputRef} onChange={onImport} />
      <input type="file" accept=".json" style={{ display: 'none' }} ref={fullBackupInputRef} onChange={handleImportFullBackup} />

      {/* ── Start Combat / Configure Initiatives & Groups Dialog ── */}
      {showReorderDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2c1a0e]/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Preparar Combate e Iniciativas"
          onClick={() => setShowReorderDialog(false)}
        >
          <div
            className="bg-[#f0e6cc] border border-[#8b6914] rounded-xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col"
            style={{ maxHeight: '88vh' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/75 border-b border-[#8b6914]/40">
              <div className="flex items-center gap-2 min-w-0">
                <i className="ph-bold ph-swords text-[#7a1c1c] text-base flex-shrink-0"></i>
                <h3 className="font-cinzel text-[#2c1a0e] text-sm font-black tracking-wide truncate">
                  {viewMode === 'module' ? 'Preparar e Iniciar Combate' : 'Iniciativas y Grupos'}
                </h3>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                {combatEntries.some(e => e.type !== 'player') && (
                  <button
                    type="button"
                    onClick={rerollAllNonPlayers}
                    title="Lanzar 1d20 + DES instantáneo a todos los enemigos marcados"
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#5c3317] border border-[#8b6914]/40 transition-colors"
                  >
                    <i className="ph-bold ph-dice-five text-xs text-[#8b6914]"></i>
                    Re-tirar enemigos
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowReorderDialog(false)}
                  className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
                  aria-label="Cerrar"
                >
                  <i className="ph-bold ph-x text-base"></i>
                </button>
              </div>
            </div>

            {/* Faction filter chips */}
            {factions.length > 0 && combatEntries.length > 0 && (
              <div className="px-4 py-2 bg-[#f5ead4] border-b border-[#8b6914]/25 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] mr-0.5 flex items-center gap-1">
                    <i className="ph-bold ph-flag-banner text-[#8b6914]"></i>
                    Facción:
                  </span>
                  <button
                    type="button"
                    onClick={() => setFactionFilter('all')}
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-colors ${
                      factionFilter === 'all'
                        ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                        : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                    }`}
                  >
                    Todas
                  </button>
                  {factions.map(f => {
                    const active = factionFilter === f.id;
                    const count = combatEntries.filter(e => e.factionId === f.id).length;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFactionFilter(active ? 'all' : f.id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-colors ${active ? '' : 'faction-chip-idle'}`}
                        style={active
                          ? { backgroundColor: f.color, borderColor: f.color, color: '#fff' }
                          : { backgroundColor: `${f.color}22`, borderColor: `${f.color}88` }
                        }
                      >
                        {f.iconImage ? (
                          <img src={f.iconImage} alt="" className="w-3.5 h-3.5 rounded-full object-cover" />
                        ) : (
                          <i className={`ph-bold ${f.icon || 'ph-flag-banner'} text-[10px]`}></i>
                        )}
                        {f.name}
                        <span className="opacity-75">({count})</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setFactionFilter(factionFilter === 'unassigned' ? 'all' : 'unassigned')}
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border transition-colors ${
                      factionFilter === 'unassigned'
                        ? 'bg-[#64748b] text-white border-[#64748b]'
                        : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                    }`}
                  >
                    Sin facción
                  </button>
                </div>
                {factionFilter !== 'all' && factionFilter !== 'unassigned' && (
                  <button
                    type="button"
                    onClick={() => includeFactionMembers(factionFilter)}
                    className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] text-[10.5px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-plus-circle text-xs"></i>
                    Meter toda la facción al combate
                  </button>
                )}
              </div>
            )}

            {/* Column labels + Select/Deselect all */}
            {combatEntries.length > 0 && (
              <div className="px-4 py-1.5 bg-[#e8d4a8]/35 border-b border-[#8b6914]/20 flex items-center gap-2 text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#6b4c2a]">
                <input
                  type="checkbox"
                  checked={allIncluded}
                  onChange={() => setAllIncluded(!allIncluded)}
                  title={allIncluded ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  aria-label={allIncluded ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  className="w-4 h-4 accent-[#7a1c1c] rounded cursor-pointer flex-shrink-0"
                />
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <span>Criatura</span>
                  <button
                    type="button"
                    onClick={() => setAllIncluded(!allIncluded)}
                    className="font-sans normal-case tracking-normal text-[10px] font-bold px-2 py-0.5 rounded bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#5c3317] border border-[#8b6914]/35 transition-colors"
                  >
                    {allIncluded ? 'Deseleccionar todos' : 'Seleccionar todos'}
                  </button>
                  {someIncluded && !allIncluded && (
                    <button
                      type="button"
                      onClick={() => setAllIncluded(false)}
                      className="font-sans normal-case tracking-normal text-[10px] font-bold px-2 py-0.5 rounded bg-[#faf4e8]/70 hover:bg-[#e0ccaa] text-[#7a1c1c] border border-[#7a1c1c]/30 transition-colors"
                    >
                      Ninguno
                    </button>
                  )}
                </div>
                <span className="w-24 text-center" title="Cantidad en grupo con iniciativa compartida">Cant.</span>
                <span className="w-24 text-center">Iniciativa</span>
              </div>
            )}

            {/* Entries list */}
            <div className="p-3 overflow-y-auto custom-scrollbar flex-1">
              {combatEntries.length === 0 ? (
                <p className="text-[#6b4c2a] text-sm text-center py-8">
                  No hay entidades creadas todavía. Añade personajes o enemigos primero.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {filteredCombatEntries.length === 0 && (
                    <p className="text-[#6b4c2a] text-xs text-center py-6 italic">
                      No hay criaturas en esta facción.
                    </p>
                  )}
                  {filteredCombatEntries.map(entry => {
                    const ts = TYPE_STYLES[entry.type] || TYPE_STYLES.enemy;
                    const cfg = draftConfig[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
                    const isPlayer = entry.type === 'player';
                    const qtyNum = parseInt(cfg.quantity, 10) || 1;
                    const dexMod = entry.stats?.dex
                      ? Math.floor((parseInt(entry.stats.dex, 10) - 10) / 2)
                      : 0;
                    const dexStr = dexMod >= 0 ? `+${dexMod}` : `${dexMod}`;

                    return (
                      <div
                        key={entry.key}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border-l-4 border border-[#8b6914]/30 ${ts.borderL} transition-all ${
                          cfg.included
                            ? 'bg-[#faf4e8]'
                            : 'bg-[#e8d4a8]/35 opacity-60'
                        }`}
                      >
                        {/* Include checkbox */}
                        <input
                          type="checkbox"
                          checked={Boolean(cfg.included)}
                          onChange={() => toggleEntryIncluded(entry)}
                          title={
                            isPlayer
                              ? 'Incluir en combate (si no pones número entra con iniciativa 1)'
                              : 'Incluir en combate (autolanza 1d20 + DES si no tiene iniciativa)'
                          }
                          className="w-4 h-4 accent-[#7a1c1c] rounded cursor-pointer flex-shrink-0"
                        />

                        {/* Token (or type icon fallback) + Name */}
                        {entry.token ? (
                          <TokenAvatar
                            token={entry.token}
                            tokenFrame={entry.tokenFrame || 'auto'}
                            tokenMode={entry.tokenMode || 'circle'}
                            creatureType={entry.type}
                            name={entry.name}
                            size="sm"
                          />
                        ) : (
                          <span className="flex-shrink-0 scale-90">
                            {getTypeIcon(entry.type, entry.characterClass, entry.monsterType)}
                          </span>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-[#2c1a0e] truncate leading-tight">
                            {entry.name}
                          </div>
                          {!isPlayer && qtyNum > 1 && (
                            <div className="text-[10px] text-[#6b4c2a] leading-tight">
                              Grupo ×{qtyNum} · iniciativa compartida
                            </div>
                          )}
                        </div>

                        {/* Quantity stepper (only for homogeneous non-player squads; linked/PJ groups show fixed badge) */}
                        <div className="w-24 flex items-center justify-center flex-shrink-0">
                          {isPlayer && entry.count === 1 ? (
                            <span className="text-[10px] font-bold text-[#8a6d50]">PJ</span>
                          ) : entry.hasPlayer ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b]/12 text-[#1a3a6b] border border-[#1a3a6b]/30">
                              <i className="ph-bold ph-link text-[9px]"></i>
                              PJ ×{entry.count}
                            </span>
                          ) : entry.isMixed ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/15 text-[#5c3317] border border-[#8b6914]/35">
                              <i className="ph-bold ph-link text-[9px]"></i>
                              ×{entry.count} vinc.
                            </span>
                          ) : (
                            <div
                              className="inline-flex items-center bg-[#f0e6cc] border border-[#8b6914]/40 rounded overflow-hidden"
                              title="Cantidad (si es mayor a 1 se agrupan con iniciativa compartida)"
                            >
                              <button
                                type="button"
                                onClick={() => updateEntryQty(entry, String(Math.max(1, qtyNum - 1)))}
                                disabled={qtyNum <= 1}
                                aria-label={`Reducir cantidad de ${entry.name}`}
                                className="w-6 h-7 flex items-center justify-center bg-[#e8d4a8]/70 hover:bg-[#d8c290] disabled:opacity-35 text-[#5c3317] font-bold text-xs transition-colors"
                              >
                                −
                              </button>
                              <div className="flex items-center px-0.5">
                                <span className="text-[10px] font-bold text-[#6b4c2a] select-none">×</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="20"
                                  value={cfg.quantity}
                                  onChange={e => updateEntryQty(entry, e.target.value)}
                                  className="w-7 text-center bg-transparent text-xs font-bold text-[#2c1a0e] py-1 focus:outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => updateEntryQty(entry, String(Math.min(20, qtyNum + 1)))}
                                disabled={qtyNum >= 20}
                                aria-label={`Aumentar cantidad de ${entry.name}`}
                                className="w-6 h-7 flex items-center justify-center bg-[#e8d4a8]/70 hover:bg-[#d8c290] disabled:opacity-35 text-[#1a5c2a] font-bold text-xs transition-colors"
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Instant roll + Initiative input */}
                        <div className="w-24 flex items-center justify-end gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => rollSingleEntry(entry)}
                            title={`Tirar 1d20${dexStr} al instante`}
                            className="w-7 h-7 flex items-center justify-center rounded border border-[#8b6914]/40 bg-[#e8d4a8]/70 hover:bg-[#d8c290] text-[#5c3317] transition-colors flex-shrink-0"
                          >
                            <i className="ph-bold ph-dice-five text-sm"></i>
                          </button>
                          <input
                            type="number"
                            placeholder={cfg.included ? '1' : '—'}
                            value={cfg.initiative}
                            onChange={e => updateEntryInit(entry, e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') handleConfirmReorder();
                              if (e.key === 'Escape') setShowReorderDialog(false);
                            }}
                            title={cfg.included ? 'Iniciativa (vacío = 1 al confirmar)' : 'Escribe iniciativa para incluir'}
                            className="w-14 text-center bg-[#f0e6cc] border border-[#8b6914]/45 text-[#2c1a0e] font-mono font-bold rounded px-1.5 py-1 text-sm focus:outline-none focus:bg-white focus:border-[#8b6914] focus:ring-1 focus:ring-[#8b6914]/30"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-[#e8d4a8]/65 border-t border-[#8b6914]/35 flex items-center justify-between gap-3">
              <div className="text-[11px] text-[#5c3317] leading-tight">
                <span className="font-bold">{includedCount}</span> {includedCount === 1 ? 'participante' : 'participantes'}
                <span className="block text-[10px] text-[#6b4c2a]">
                  Marcados sin número entran con iniciativa 1 · enemigos autolanzan 1d20
                </span>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setShowReorderDialog(false)}
                  className="px-3 py-1.5 text-xs font-bold text-[#6b4c2a] hover:text-[#2c1a0e] rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReorder}
                  disabled={combatEntries.length === 0 || (viewMode === 'module' && includedCount === 0)}
                  className="px-4 py-1.5 text-xs bg-[#7a1c1c] hover:bg-[#5c1010] disabled:opacity-40 text-[#f2e0b6] font-bold rounded-lg shadow transition-colors flex items-center gap-1.5"
                >
                  <i className="ph-bold ph-sword text-sm"></i>
                  {viewMode === 'module' ? 'Iniciar Combate' : 'Aplicar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {fullPage ? (
        <div className="flex-1 w-full max-w-6xl mx-auto overflow-y-auto custom-scrollbar pb-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-cinzel font-black text-xl text-[#f2e0b6] flex items-center gap-2">
                <i className="ph-bold ph-sliders-horizontal text-[#d4a84b]"></i>
                Herramientas y Control de Sesión
              </h2>
              <p className="text-xs text-[#a08060] mt-0.5">
                Administra la sesión online con tus jugadores, respaldos completos, importación y utilidades de mesa.
              </p>
            </div>
            {viewMode !== 'module' && (
              <button
                type="button"
                onClick={onExitCombat}
                className="util-btn util-btn-sort !w-auto px-4"
              >
                <i className="ph-bold ph-arrow-u-up-left text-base"></i>
                Finalizar Combate
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left/Main column: Session Online */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <SessionSharePanel
                creatures={creatures}
                active={sessionActive}
                playerUrls={sessionPlayerUrls}
                permissions={sessionPermissions}
                syncing={sessionSyncing}
                onStartSession={onStartSession}
                onStopSession={onStopSession}
                onSetPermission={onSetPlayerPermission}
                onAddPlayerToSession={onAddPlayerToSession}
              />
            </div>

            {/* Right column: Data & Backups + Utilities */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="sidebar-panel rounded-xl overflow-hidden">
                <div className="sidebar-panel-header px-4 py-3">
                  <div className="sidebar-chapter-heading">
                    <i className="ph-bold ph-database text-[#1a3a6b] text-base flex-shrink-0"></i>
                    Gestión de Datos y Respaldos
                  </div>
                </div>
                <div className="p-4 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => setShowEncounterIO(true)}
                    className="util-btn util-btn-export w-full"
                  >
                    <i className="ph-bold ph-file-xls text-base"></i>
                    Importar / Exportar (Módulo, Obsidian, Excel, JSON e IA)
                  </button>
                </div>
              </div>

              <div className="sidebar-panel rounded-xl overflow-hidden">
                <div className="sidebar-panel-header px-4 py-3">
                  <div className="sidebar-chapter-heading">
                    <i className="ph-bold ph-gear text-[#6b4c2a] text-base flex-shrink-0"></i>
                    Utilidades de Mesa
                  </div>
                </div>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button onClick={openReorderDialog} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-sort-ascending text-base"></i>
                    Iniciativas y Grupos
                  </button>
                  <button onClick={onClear} className="util-btn util-btn-clear">
                    <i className="ph-bold ph-broom text-base"></i>
                    Limpiar Enemigos / PNJs
                  </button>
                  <button onClick={() => onOpenShop && onOpenShop()} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-storefront text-base"></i>
                    Tienda
                  </button>
                  {onOpenMusic && (
                    <button onClick={() => onOpenMusic()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-music-notes text-base text-[#1a5c2a]"></i>
                      Música / Spotify
                    </button>
                  )}
                </div>
              </div>

              {/* Dedicated Tools section */}
              {(onOpenTabletopCombat || onOpenTokenPrint || onOpenNpcs || onOpenEncounterGenerator) && (
                <div className="sidebar-panel rounded-xl overflow-hidden">
                  <div className="sidebar-panel-header px-4 py-3">
                    <div className="sidebar-chapter-heading">
                      <i className="ph-bold ph-wrench text-[#8b6914] text-base flex-shrink-0"></i>
                      Herramientas
                    </div>
                  </div>
                  <div className="p-4 flex flex-col gap-2.5">
                    {onOpenTabletopCombat && (
                      <button
                        type="button"
                        onClick={() => onOpenTabletopCombat()}
                        className="util-btn util-btn-sort w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <i className="ph-bold ph-sword text-base text-[#7a1c1c]"></i>
                          <span>Pantalla de Combate (Mesa Física)</span>
                        </span>
                        <span className="text-[10px] opacity-75">Iniciativa · Guion</span>
                      </button>
                    )}
                    {onOpenEncounterGenerator && (
                      <button
                        type="button"
                        onClick={() => onOpenEncounterGenerator()}
                        className="util-btn util-btn-sort w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <i className="ph-bold ph-compass-tool text-base text-[#f97316]"></i>
                          <span>Taller de Encuentros Tácticos</span>
                        </span>
                        <span className="text-[10px] opacity-75">Mecánicas · Peligros</span>
                      </button>
                    )}
                    {onOpenNpcs && (
                      <button
                        type="button"
                        onClick={() => onOpenNpcs()}
                        className="util-btn util-btn-sort w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <i className="ph-bold ph-users text-base text-[#8b6914]"></i>
                          <span>Generador y Roster de PNJs</span>
                        </span>
                        <span className="text-[10px] opacity-75">Nombres · Actitudes</span>
                      </button>
                    )}
                    {onOpenTokenPrint && (
                      <button
                        type="button"
                        onClick={() => onOpenTokenPrint()}
                        className="util-btn util-btn-export w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <i className="ph-bold ph-printer text-base text-[#4ade80]"></i>
                          <span>Impresor de Peanas (escala 1:1)</span>
                        </span>
                        <span className="text-[10px] opacity-75">Carta / A4</span>
                      </button>
                    )}
                    {onOpenSheetExport && (
                      <button
                        type="button"
                        onClick={() => onOpenSheetExport()}
                        className="util-btn util-btn-export w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <i className="ph-bold ph-file-pdf text-base text-[#d4a84b]"></i>
                          <span>Exportar Hojas de Personaje (PDF)</span>
                        </span>
                        <span className="text-[10px] opacity-75">A4 · Conjuros</span>
                      </button>
                    )}
                    <p className="text-[11px] text-[#6b4c2a]">
                      Crea y gestiona PNJs con generador de nombres o genera planillas listas para imprimir y recortar tus peanas a tamaño real.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
      <aside className={`flex-shrink-0 flex flex-col gap-3 transition-all duration-300 lg:overflow-y-auto custom-scrollbar lg:pr-0.5 ${isOpen ? 'sidebar-open' : 'sidebar-closed overflow-hidden'}`}>

        {/* Collapsed — icon buttons only */}
        {!isOpen && (
          <div className="hidden lg:flex flex-col items-center gap-2 pt-2">
            {onToggleSidebar && (
              <button onClick={onToggleSidebar} title="Expandir panel de Herramientas" className="p-2 text-[#5c3317] hover:text-[#2c1a0e] bg-[#e0ccaa]/70 hover:bg-[#d4b886] rounded-lg transition-colors mb-1">
                <i className="ph-bold ph-caret-double-right text-lg"></i>
              </button>
            )}
            <button onClick={() => setShowAddModal(true)} title="Añadir Criatura / Monstruo" className="p-2 text-[#1a5c2a] hover:text-[#0f3d1c] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-plus-circle text-lg"></i></button>
            {viewMode !== 'module' && (
              <button onClick={onExitCombat} title="Finalizar Combate" className="p-2 text-[#8b6914] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-arrow-u-up-left text-lg"></i></button>
            )}
            <button onClick={openReorderDialog} title={viewMode === 'module' ? 'Iniciar Combate / Iniciativas' : 'Iniciativas y Grupos'} className="p-2 text-[#7a1c1c] hover:text-[#5c1010] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-sword text-lg"></i></button>
            <button onClick={() => onOpenShop && onOpenShop()} title="Tienda" className="p-2 text-[#8b6914] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-storefront text-lg"></i></button>
            {onOpenMusic && (
              <button onClick={() => onOpenMusic()} title="Música / Spotify" className="p-2 text-[#1a5c2a] hover:text-[#0f3d1c] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-music-notes text-lg"></i></button>
            )}
            {onOpenEncounterGenerator && (
              <button onClick={() => onOpenEncounterGenerator()} title="Taller de Encuentros Tácticos" className="p-2 text-[#c2410c] hover:text-[#9a3412] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-compass-tool text-lg"></i></button>
            )}
            {onOpenNpcs && (
              <button onClick={() => onOpenNpcs()} title="Generador y Roster de PNJs" className="p-2 text-[#8b6914] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-users text-lg"></i></button>
            )}
            {onOpenTokenPrint && (
              <button onClick={() => onOpenTokenPrint()} title="Imprimir Peanas (1:1)" className="p-2 text-[#1a5c2a] hover:text-[#0f3d1c] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-printer text-lg"></i></button>
            )}
            <button onClick={() => setShowEncounterIO(true)} title="Importar / Exportar (Excel / IA)" className="p-2 text-[#1a3a6b] hover:text-[#0f2548] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-file-xls text-lg"></i></button>
            <button onClick={onClear}           title="Limpiar Enemigos/PNJs"  className="p-2 text-[#7a1c1c] hover:text-[#5c1010] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-broom text-lg"></i></button>
          </div>
        )}

        {/* Expanded */}
        {isOpen && (
          <>
            {/* ── Combat & Quick Actions panel ── */}
            <div className="sidebar-panel rounded-xl overflow-hidden">
              <div className="sidebar-panel-header px-4 py-3 flex items-center justify-between gap-2">
                <div className="sidebar-chapter-heading">
                  <i className="ph-bold ph-swords text-[#7a1c1c] text-base flex-shrink-0"></i>
                  Control de Mesa
                </div>
                {onToggleSidebar && (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    className="hidden lg:inline-flex p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
                    title="Contraer panel lateral para ampliar Combate"
                  >
                    <i className="ph-bold ph-caret-double-left text-sm"></i>
                  </button>
                )}
              </div>
              <div className="p-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] text-xs font-bold shadow-sm transition-colors"
                >
                  <i className="ph-bold ph-plus-circle text-base"></i>
                  Añadir Criatura / PJ
                </button>
                <button
                  type="button"
                  onClick={openReorderDialog}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] text-xs font-bold shadow-sm transition-colors"
                >
                  <i className="ph-bold ph-sword text-base"></i>
                  {viewMode === 'module' ? 'Iniciar Combate' : 'Iniciativas y Grupos'}
                </button>
                {viewMode !== 'module' && (
                  <button
                    type="button"
                    onClick={onExitCombat}
                    className="util-btn util-btn-sort w-full"
                  >
                    <i className="ph-bold ph-arrow-u-up-left text-base"></i>
                    Finalizar Combate
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowEncounterIO(true)}
                  className="util-btn util-btn-export w-full"
                >
                  <i className="ph-bold ph-file-xls text-base"></i>
                  Importar / Exportar
                </button>
              </div>
            </div>

            {/* ── Utilities (collapsible) ── */}
            <div className="sidebar-panel rounded-xl overflow-hidden">
              <div className="sidebar-panel-header px-4 py-3 flex items-center justify-between">
                <div className="sidebar-chapter-heading">
                  <i className="ph-bold ph-gear text-[#6b4c2a] text-base flex-shrink-0"></i>
                  Utilidades
                </div>
                <button
                  type="button"
                  onClick={() => setUtilitiesOpen(o => !o)}
                  className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
                  title={utilitiesOpen ? 'Ocultar utilidades' : 'Mostrar utilidades'}
                >
                  <i className={`ph-bold ${utilitiesOpen ? 'ph-caret-up' : 'ph-caret-down'} text-sm`}></i>
                </button>
              </div>

              {utilitiesOpen && (
                <div className="p-3 flex flex-col gap-2">
                  <button onClick={openReorderDialog} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-sort-ascending text-base"></i>
                    Iniciativas y Grupos
                  </button>
                  <button onClick={onClear} className="util-btn util-btn-clear">
                    <i className="ph-bold ph-broom text-base"></i>
                    Limpiar Enemigos / PNJs
                  </button>
                  <button onClick={() => onOpenShop && onOpenShop()} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-storefront text-base"></i>
                    Tienda
                  </button>
                  {onOpenMusic && (
                    <button onClick={() => onOpenMusic()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-music-notes text-base text-[#1a5c2a]"></i>
                      Música / Spotify
                    </button>
                  )}
                  {onOpenEncounterGenerator && (
                    <button onClick={() => onOpenEncounterGenerator()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-compass-tool text-base text-[#c2410c]"></i>
                      Taller de Encuentros
                    </button>
                  )}
                  {onOpenNpcs && (
                    <button onClick={() => onOpenNpcs()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-users text-base text-[#8b6914]"></i>
                      Generador de PNJs
                    </button>
                  )}
                  {onOpenTokenPrint && (
                    <button onClick={() => onOpenTokenPrint()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-printer text-base text-[#1a5c2a]"></i>
                      Imprimir Peanas (1:1)
                    </button>
                  )}
                  {onOpenSheetExport && (
                    <button onClick={() => onOpenSheetExport()} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-file-pdf text-base text-[#8b6914]"></i>
                      Exportar Hoja (PDF)
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* ── Session sharing panel ── */}
            <SessionSharePanel
              creatures={creatures}
              active={sessionActive}
              playerUrls={sessionPlayerUrls}
              permissions={sessionPermissions}
              syncing={sessionSyncing}
              onStartSession={onStartSession}
              onStopSession={onStopSession}
              onSetPermission={onSetPlayerPermission}
              onAddPlayerToSession={onAddPlayerToSession}
            />
          </>
        )}
      </aside>
      )}

      {showAddModal && (
        <Suspense fallback={null}>
          <AddCreatureModal
            onAddCreature={onAddCreature}
            onClose={() => setShowAddModal(false)}
          />
        </Suspense>
      )}
      {showCharCreator && (
        <Suspense fallback={null}>
          <CharacterCreatorModal
            onCreateCreature={onAddCreature}
            onClose={() => setShowCharCreator(false)}
            onSwitchToQuickForm={() => {
              setShowCharCreator(false);
              setShowAddModal(true);
            }}
          />
        </Suspense>
      )}
      {showEncounterIO && (
        <Suspense fallback={null}>
          <EncounterIOModal
            creatures={creatures}
            round={round}
            turnIndex={turnIndex}
            onImportCreatures={onImportCreatures}
            onClose={() => setShowEncounterIO(false)}
          />
        </Suspense>
      )}
    </>
  );
}

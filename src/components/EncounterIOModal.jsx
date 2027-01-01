import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AI_ENCOUNTER_PROMPT,
  parseEncounterFile,
  parseAIPasteOrJson,
  downloadExcelTemplate,
  exportEncounterXlsx,
  exportEncounterJson,
  summarizeImportedCreature,
} from '../utils/encounterIO.js';
import {
  loadModuleCompendiums,
  createModuleCompendium,
  saveCreatureToModule,
  getLastCompendiumDest,
} from '../utils/customMonsters.js';
import { getEntryKind } from '../utils/combatActions.js';
import { useModules, getActiveModuleExportBundle, restoreModuleFromBundle } from '../hooks/useModules.js';
import { findOrCreateFactionByName } from '../utils/factions.js';
import { parseObsidianVaultFiles, OBSIDIAN_AI_PROMPT } from '../utils/obsidianImport.js';
import TokenAvatar from './TokenAvatar.jsx';

const TYPE_BADGE = {
  player:  { label: 'PJ',   cls: 'bg-[#1a3a6b]/12 text-[#1a3a6b] border-[#1a3a6b]/35' },
  enemy:   { label: 'ENE',  cls: 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35' },
  boss:    { label: 'BOSS', cls: 'bg-[#4a1c6b]/12 text-[#4a1c6b] border-[#4a1c6b]/35' },
  neutral: { label: 'PNJ',  cls: 'bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/35' },
};

export default function EncounterIOModal({
  creatures,
  round,
  turnIndex,
  onImportCreatures,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('file'); // 'file' | 'ai' | 'export'

  // AI paste state
  const [aiText, setAiText] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  // Parsed preview state (shared by 'file' and 'ai' tabs)
  const [parsed, setParsed] = useState(null); // { encounterName, creatures, warnings, round, turnIndex }
  const [selectedIdx, setSelectedIdx] = useState(new Set());
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [destination, setDestination] = useState('roster'); // 'roster' | 'session' | 'append' | 'module' | 'replace'

  // Campaign Module & Session destination state
  const { modules: campaignModules, addScene, toggleSceneCreature } = useModules();
  const [targetCampModId, setTargetCampModId] = useState(() => {
    try { return localStorage.getItem('dndTracker_ActiveModuleId') || ''; } catch { return ''; }
  });
  const [targetSessionId, setTargetSessionId] = useState('');
  const [targetBlockId, setTargetBlockId] = useState('');

  const activeCampMod = campaignModules.find(m => m.id === targetCampModId) || campaignModules[0] || null;
  const activeCampSessions = activeCampMod?.sessions || [];
  const activeCampSession = activeCampSessions.find(s => s.id === targetSessionId) || activeCampSessions[activeCampSessions.length - 1] || null;
  const activeCampBlocks = activeCampSession?.scenes || [];
  const activeCampBlock = activeCampBlocks.find(b => b.id === targetBlockId) || activeCampBlocks[0] || null;

  // Module folder picker state
  const [modules, setModules] = useState(() => loadModuleCompendiums());
  const [selectedModuleId, setSelectedModuleId] = useState(() => {
    const last = getLastCompendiumDest();
    const list = loadModuleCompendiums();
    if (last?.moduleId && list.some(m => m.id === last.moduleId)) return last.moduleId;
    return list[0]?.id || '';
  });
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  // Export state (includePlayers & includeModule checked by default so full board + module are backed up)
  const [includePlayers, setIncludePlayers] = useState(true);
  const [includeModule, setIncludeModule] = useState(true);
  const [importModuleResources, setImportModuleResources] = useState(true);
  const [exportFilename, setExportFilename] = useState('encuentro_dnd5e');

  // Feedback / drag state
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const fileRef = useRef(null);

  // Obsidian vault import state
  const [obsidianParsed, setObsidianParsed] = useState(null);
  const [obsidianLoading, setObsidianLoading] = useState(false);
  const [obsidianPromptCopied, setObsidianPromptCopied] = useState(false);
  const obsidianFolderRef = useRef(null);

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

  const loadParsedResult = (res) => {
    setParsed(res);
    setSelectedIdx(new Set(res.creatures.map((_, i) => i)));
    setExpandedIdx(null);
    setImportModuleResources(Boolean(res.moduleData));
    setError('');
    setSuccessMsg('');
    if (res.encounterName && !newFolderName) {
      setNewFolderName(res.encounterName);
    }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      if (files.length === 1) {
        const res = await parseEncounterFile(files[0]);
        loadParsedResult(res);
        return;
      }

      const allCreatures = [];
      const allWarnings = [];
      const loadedNames = [];
      let firstModuleData = null;
      let firstRound = 1;
      let firstTurnIndex = -1;

      for (const f of files) {
        try {
          const res = await parseEncounterFile(f);
          if (res.creatures?.length) {
            allCreatures.push(...res.creatures);
          }
          if (res.warnings?.length) {
            res.warnings.forEach(w => allWarnings.push(`[${f.name}] ${w}`));
          }
          if (res.moduleData && !firstModuleData) {
            firstModuleData = res.moduleData;
          }
          if (typeof res.round === 'number' && firstRound === 1) firstRound = res.round;
          if (typeof res.turnIndex === 'number' && firstTurnIndex === -1) firstTurnIndex = res.turnIndex;
          loadedNames.push(res.encounterName || f.name.replace(/\.[^.]+$/, ''));
        } catch (fileErr) {
          allWarnings.push(`[${f.name}] Error: ${fileErr?.message || 'No se pudo leer el archivo.'}`);
        }
      }

      if (allCreatures.length === 0 && !firstModuleData) {
        setParsed(null);
        setError(allWarnings[0] || 'No se pudo leer ninguna criatura válida de los archivos seleccionados.');
        return;
      }

      const combinedTitle = loadedNames.length <= 2
        ? loadedNames.join(' + ')
        : `${loadedNames.length} archivos (${loadedNames.slice(0, 2).join(', ')}…)`;

      loadParsedResult({
        encounterName: combinedTitle,
        creatures: allCreatures,
        warnings: allWarnings,
        round: firstRound,
        turnIndex: firstTurnIndex,
        moduleData: firstModuleData,
      });
    } catch (err) {
      setParsed(null);
      setError(err.message || 'No se pudieron leer los archivos.');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeAI = () => {
    setError('');
    setSuccessMsg('');
    try {
      const res = parseAIPasteOrJson(aiText);
      loadParsedResult(res);
    } catch (err) {
      setParsed(null);
      setError(err.message || 'No se pudo interpretar el texto pegado.');
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_ENCOUNTER_PROMPT);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2200);
    } catch {
      setShowPromptPreview(true);
      setError('No se pudo copiar automáticamente; puedes copiar el prompt manualmente abajo.');
    }
  };

  const handleCopyObsidianPrompt = async () => {
    try {
      await navigator.clipboard.writeText(OBSIDIAN_AI_PROMPT);
      setObsidianPromptCopied(true);
      setTimeout(() => setObsidianPromptCopied(false), 2200);
    } catch {
      setError('No se pudo copiar automáticamente el prompt de Obsidian.');
    }
  };

  const handleObsidianFolder = async (fileList) => {
    setError('');
    setSuccessMsg('');
    setObsidianParsed(null);
    setObsidianLoading(true);
    try {
      const res = await parseObsidianVaultFiles(fileList);
      setObsidianParsed(res);
    } catch (err) {
      setError(err.message || 'No se pudo leer la carpeta de Obsidian.');
    } finally {
      setObsidianLoading(false);
    }
  };

  const handleConfirmObsidianImport = async () => {
    if (!obsidianParsed) return;
    setError('');
    setSuccessMsg('');
    setObsidianLoading(true);
    try {
      // 1. Resolve factions and import NPCs/Enemies/Bosses (preserving existing PJs)
      const idMap = new Map();
      const rawCreatures = obsidianParsed.creatures || [];
      if (rawCreatures.length > 0 && onImportCreatures) {
        const prepared = rawCreatures.map(c => {
          if (c.factionName) {
            const fac = findOrCreateFactionByName(c.factionName);
            if (fac) {
              const copy = { ...c, factionId: fac.id };
              delete copy.factionName;
              return copy;
            }
          }
          const copy = { ...c };
          delete copy.factionName;
          return copy;
        });
        let createdIds = [];
        onImportCreatures(prepared, {
          mode: 'append',
          onCreatedIds: (ids) => { createdIds = ids || []; },
        });
        rawCreatures.forEach((orig, idx) => {
          if (createdIds[idx]) idMap.set(orig.id, createdIds[idx]);
        });
      }

      // 2. Remap creatureIds in scene blocks & check consequences
      const remapCid = (id) => idMap.get(id) || id;
      const srcMod = obsidianParsed.moduleBundle.module;
      const remappedBundle = {
        ...obsidianParsed.moduleBundle,
        module: {
          ...srcMod,
          sessions: (srcMod.sessions || []).map(sess => ({
            ...sess,
            scenes: (sess.scenes || []).map(sc => ({
              ...sc,
              creatureIds: (sc.creatureIds || []).map(remapCid),
              checks: (sc.checks || []).map(ch => ({
                ...ch,
                onSuccess: (ch.onSuccess || []).map(ef => (ef.type === 'creature' ? { ...ef, creatureId: remapCid(ef.creatureId) } : ef)),
                onFailure: (ch.onFailure || []).map(ef => (ef.type === 'creature' ? { ...ef, creatureId: remapCid(ef.creatureId) } : ef)),
              })),
            })),
          })),
        },
      };

      // 3. Restore active module + local images into IndexedDB
      const resMod = await restoreModuleFromBundle(remappedBundle);
      const s = obsidianParsed.summary;
      setSuccessMsg(
        `¡Módulo "${resMod?.name || s.moduleName}" importado desde Obsidian! (${s.maps} mapas, ${s.items} objetos, ${s.containers} contenedores, ${s.clues} pistas, ${s.hazards} peligros, ${s.creatures} personajes, ${s.sessions} sesiones y ${s.blocks} bloques).`
      );
      setObsidianParsed(null);
    } catch (err) {
      setError(err.message || 'Ocurrió un error al importar el módulo desde Obsidian.');
    } finally {
      setObsidianLoading(false);
    }
  };

  const toggleSelectCreature = (idx) => {
    setSelectedIdx(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (!parsed) return;
    const chosen = parsed.creatures.filter((_, i) => selectedIdx.has(i));
    const willImportModule = Boolean(parsed.moduleData && importModuleResources);
    if (chosen.length === 0 && !willImportModule) {
      setError('Selecciona al menos una criatura o el módulo para importar.');
      return;
    }

    setError('');

    let moduleSummary = '';
    if (willImportModule) {
      try {
        const resMod = await restoreModuleFromBundle(parsed.moduleData);
        if (resMod) {
          moduleSummary = ` Módulo "${resMod.name}" cargado (${resMod.resourceCount} recursos, ${resMod.imageCount} imágenes).`;
        }
      } catch (err) {
        setError(err.message || 'No se pudo restaurar el módulo y sus recursos.');
        return;
      }
    }

    if (chosen.length === 0) {
      setSuccessMsg(`¡Importación completada!${moduleSummary}`);
      setParsed(null);
      setAiText('');
      return;
    }

    // Auto-resolve or create Factions by name before importing
    const resolvedFactionsSet = new Set();
    const chosenWithFactions = chosen.map(c => {
      if (c.factionId) return c;
      if (c.factionName) {
        const fac = findOrCreateFactionByName(c.factionName);
        if (fac) {
          resolvedFactionsSet.add(fac.name);
          const copy = { ...c, factionId: fac.id };
          delete copy.factionName;
          return copy;
        }
      }
      return c;
    });
    const factionNote = resolvedFactionsSet.size > 0
      ? ` · Facciones vinculadas: ${[...resolvedFactionsSet].join(', ')}.`
      : '';

    if (destination === 'module') {
      let targetModId = selectedModuleId;
      let targetModName = modules.find(m => m.id === targetModId)?.name || '';

      if (creatingFolder || !targetModId) {
        const folderTitle = (newFolderName || parsed.encounterName || 'Encuentro importado').trim();
        const created = createModuleCompendium(folderTitle);
        if (!created) {
          setError('Escribe un nombre para la carpeta del módulo.');
          return;
        }
        targetModId = created.id;
        targetModName = created.name;
      }

      let savedCount = 0;
      for (const c of chosenWithFactions) {
        const res = saveCreatureToModule(c, targetModId);
        if (res) savedCount++;
      }
      setModules(loadModuleCompendiums());
      setSelectedModuleId(targetModId);
      setCreatingFolder(false);
      setSuccessMsg(`¡${savedCount} criatura(s) guardada(s) en la carpeta "${targetModName}" del Compendio!${factionNote}${moduleSummary}`);
      setParsed(null);
      return;
    }

    if (destination === 'replace') {
      if (
        creatures.length > 0 &&
        !window.confirm('Esto reemplazará todas las entidades actuales del tablero (incluidos los PJ). ¿Continuar?')
      ) {
        return;
      }
    }

    if (destination === 'session') {
      if (!activeCampMod || !activeCampSession) {
        setError('Selecciona un Módulo y una Sesión válidos para vincular estas criaturas.');
        return;
      }
      let createdIds = [];
      const payloadForSession = chosenWithFactions.map(c => ({ ...c, inCombat: false }));
      const addedTotal = onImportCreatures(payloadForSession, {
        mode: 'append',
        round: parsed.round,
        turnIndex: parsed.turnIndex,
        onCreatedIds: (ids) => { createdIds = ids; },
      });

      let blockIdToUse = activeCampBlock?.id || null;
      if (!blockIdToUse) {
        const createdBlock = addScene(activeCampMod.id, activeCampSession.id, {
          title: parsed.encounterName || 'Escena importada',
        });
        blockIdToUse = typeof createdBlock === 'string' ? createdBlock : (createdBlock?.id || null);
      }
      if (blockIdToUse && createdIds.length > 0) {
        createdIds.forEach(cid => {
          toggleSceneCreature(activeCampMod.id, activeCampSession.id, blockIdToUse, cid);
        });
      }

      setSuccessMsg(
        `¡${addedTotal} entidad(es) importadas y vinculadas a la sesión "${activeCampSession.title || 'Sesión'}"${activeCampBlock ? ` (${activeCampBlock.title || 'Bloque'})` : ''}!${factionNote}${moduleSummary}`
      );
      setParsed(null);
      setAiText('');
      return;
    }

    if (destination === 'roster') {
      const payloadForModule = chosenWithFactions.map(c => ({ ...c, inCombat: false }));
      const addedTotal = onImportCreatures(payloadForModule, {
        mode: 'append',
        round: parsed.round,
        turnIndex: parsed.turnIndex,
      });
      setSuccessMsg(
        `¡${addedTotal} entidad(es) añadidas al Módulo (sin meterlas todavía en combate ni en una sesión)!${factionNote}${moduleSummary}`
      );
      setParsed(null);
      setAiText('');
      return;
    }

    const addedTotal = onImportCreatures(chosenWithFactions, {
      mode: destination,
      round: parsed.round,
      turnIndex: parsed.turnIndex,
    });

    setSuccessMsg(
      (destination === 'replace'
        ? `Tablero reemplazado con ${addedTotal} entidad(es).`
        : `¡${addedTotal} entidad(es) añadida(s) al combate sin tocar tus PJ!`) + factionNote + moduleSummary
    );
    setParsed(null);
    setAiText('');
  };

  const handleExportXlsx = async () => {
    setError('');
    setSuccessMsg('');
    try {
      const cleanName = (exportFilename || 'encuentro_dnd5e').replace(/\.(xlsx|json)$/i, '');
      await exportEncounterXlsx(creatures, {
        includePlayers,
        filename: `${cleanName}.xlsx`,
      });
      setSuccessMsg(`Archivo "${cleanName}.xlsx" descargado.`);
    } catch (err) {
      setError(err.message || 'No se pudo exportar a Excel.');
    }
  };

  const handleExportJson = async () => {
    setError('');
    setSuccessMsg('');
    try {
      const cleanName = (exportFilename || 'encuentro_dnd5e').replace(/\.(xlsx|json)$/i, '');
      const moduleData = includeModule ? await getActiveModuleExportBundle() : null;
      exportEncounterJson(creatures, {
        includePlayers,
        round,
        turnIndex,
        moduleData,
        filename: `${cleanName}.json`,
      });
      const modInfo = moduleData?.module
        ? ` (incluye módulo "${moduleData.module.name}" y ${Object.keys(moduleData.images || {}).length} imágenes)`
        : '';
      setSuccessMsg(`Archivo "${cleanName}.json" descargado${modInfo}.`);
    } catch (err) {
      setError(err.message || 'No se pudo exportar a JSON.');
    }
  };

  const handleDownloadTemplate = async () => {
    setError('');
    try {
      await downloadExcelTemplate();
      setSuccessMsg('Plantilla "plantilla_encuentro_dnd5e.xlsx" descargada con ejemplos e instrucciones.');
    } catch (err) {
      setError(err.message || 'No se pudo generar la plantilla Excel.');
    }
  };

  const selectedCount = parsed
    ? parsed.creatures.reduce((acc, c, i) => (selectedIdx.has(i) ? acc + (c.type === 'player' ? 1 : (c.quantity || 1)) : acc), 0)
    : 0;

  const nonPlayerCount = creatures.filter(c => c.type !== 'player').length;
  const playerCount = creatures.filter(c => c.type === 'player').length;
  const exportableList = includePlayers ? creatures : creatures.filter(c => c.type !== 'player');
  const exportTokenCount = exportableList.filter(c => Boolean(c.token)).length;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#2c1a0e]/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Importar y Exportar Encuentros"
      onClick={onClose}
    >
      <div
        className="bg-[#f0e6cc] border border-[#8b6914] rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#e8d4a8]/80 border-b border-[#8b6914]/40">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-file-arrow-up text-[#8b6914] text-lg flex-shrink-0"></i>
            <h3 className="font-cinzel text-[#2c1a0e] text-sm font-black tracking-wide truncate">
              Importar y Exportar Encuentros
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#8b6914]/30 bg-[#e8d4a8]/40 px-3 pt-2 gap-1">
          {[
            { id: 'file',     label: 'Excel / CSV / JSON', icon: 'ph-file-xls' },
            { id: 'ai',       label: 'Pegar desde IA',     icon: 'ph-sparkle' },
            { id: 'obsidian', label: 'Obsidian (.md)',     icon: 'ph-books' },
            { id: 'export',   label: 'Exportar y Plantilla', icon: 'ph-download-simple' },
          ].map(t => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => { setActiveTab(t.id); setError(''); setSuccessMsg(''); }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-t-lg border-t border-x transition-colors ${
                  active
                    ? 'bg-[#f0e6cc] text-[#2c1a0e] border-[#8b6914]/45 -mb-px'
                    : 'bg-transparent text-[#6b4c2a] border-transparent hover:text-[#2c1a0e] hover:bg-[#e8d4a8]/60'
                }`}
              >
                <i className={`ph-bold ${t.icon} text-sm`}></i>
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto custom-scrollbar flex flex-col gap-3">

          {/* Alerts */}
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-[#7a1c1c]/12 border border-[#7a1c1c]/40 px-3 py-2 text-xs text-[#7a1c1c] font-semibold">
              <i className="ph-bold ph-warning-circle text-sm mt-0.5 flex-shrink-0"></i>
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2 rounded-lg bg-[#1a5c2a]/12 border border-[#1a5c2a]/40 px-3 py-2 text-xs text-[#1a5c2a] font-semibold">
              <i className="ph-bold ph-check-circle text-sm mt-0.5 flex-shrink-0"></i>
              <span>{successMsg}</span>
            </div>
          )}

          {/* ── TAB 3: OBSIDIAN VAULT IMPORT ── */}
          {activeTab === 'obsidian' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-3 space-y-2">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-xs font-bold text-[#2c1a0e] flex items-center gap-1.5">
                      <i className="ph-bold ph-books text-[#8b6914]"></i>
                      Importar Módulo desde una Bóveda de Obsidian
                    </div>
                    <p className="text-[11px] text-[#6b4c2a] mt-0.5">
                      Selecciona tu carpeta de Obsidian con archivos <code>.md</code> y mapas (<code>.jpg/.png/.webp</code>). Se importan mapas, objetos, contenedores, pistas, peligros, personajes, facciones y bloques de sesión con sus pruebas y consecuencias.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyObsidianPrompt}
                    className="text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2e0b6] border border-[#d4a84b]/45 inline-flex items-center gap-1.5 flex-shrink-0 transition-colors"
                  >
                    <i className={`ph-bold ${obsidianPromptCopied ? 'ph-check' : 'ph-copy'} text-xs`}></i>
                    <span>{obsidianPromptCopied ? 'Prompt copiado' : 'Copiar prompt para IA'}</span>
                  </button>
                </div>
                <p className="text-[10px] text-[#8b6914]">
                  Plantillas listas incluidas en la carpeta <code>obsidian-template/</code> del proyecto.
                </p>
              </div>

              <input
                ref={obsidianFolderRef}
                type="file"
                webkitdirectory=""
                directory=""
                multiple
                className="hidden"
                onChange={e => {
                  if (e.target.files?.length) handleObsidianFolder(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                disabled={obsidianLoading}
                onClick={() => obsidianFolderRef.current?.click()}
                className="cursor-pointer rounded-xl border-2 border-dashed border-[#8b6914]/50 bg-[#faf4e8]/75 hover:bg-[#faf4e8] hover:border-[#8b6914] p-5 text-center transition-colors disabled:opacity-50"
              >
                <i className={`ph-bold ${obsidianLoading ? 'ph-circle-notch animate-spin' : 'ph-folder-open'} text-2xl text-[#8b6914] mb-1 block`}></i>
                <p className="text-xs font-bold text-[#2c1a0e]">
                  {obsidianLoading ? 'Analizando bóveda de Obsidian...' : 'Seleccionar carpeta del Vault de Obsidian'}
                </p>
                <p className="text-[11px] text-[#6b4c2a] mt-0.5">
                  Lee automáticamente todas las subcarpetas e ignora <code>.obsidian/</code> y <code>Plantillas/</code>.
                </p>
              </button>

              {obsidianParsed && (
                <div className="rounded-xl bg-[#faf4e8] border border-[#1a5c2a]/45 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#1a5c2a]">
                        Módulo listo para importar
                      </div>
                      <h4 className="font-cinzel font-bold text-sm text-[#2c1a0e]">
                        {obsidianParsed.summary.moduleName}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setObsidianParsed(null)}
                      className="text-xs text-[#6b4c2a] hover:text-[#7a1c1c]"
                    >
                      Limpiar
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-[11px]">
                    {[
                      { label: 'Mapas', val: obsidianParsed.summary.maps, icon: 'ph-map-trifold' },
                      { label: 'Objetos', val: obsidianParsed.summary.items, icon: 'ph-backpack' },
                      { label: 'Contenedores', val: obsidianParsed.summary.containers, icon: 'ph-package' },
                      { label: 'Pistas', val: obsidianParsed.summary.clues, icon: 'ph-scroll' },
                      { label: 'Peligros', val: obsidianParsed.summary.hazards, icon: 'ph-warning-octagon' },
                      { label: 'Personajes', val: obsidianParsed.summary.creatures, icon: 'ph-users' },
                      { label: 'Sesiones', val: obsidianParsed.summary.sessions, icon: 'ph-calendar-blank' },
                      { label: 'Bloques', val: obsidianParsed.summary.blocks, icon: 'ph-squares-four' },
                    ].map(stat => (
                      <div key={stat.label} className="rounded-lg bg-[#f0e6cc] border border-[#8b6914]/30 px-2 py-1.5">
                        <div className="text-sm font-black text-[#2c1a0e]">{stat.val}</div>
                        <div className="text-[10px] font-semibold text-[#6b4c2a] inline-flex items-center gap-1">
                          <i className={`ph-bold ${stat.icon} text-[10px] text-[#8b6914]`}></i>
                          {stat.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {obsidianParsed.warnings.length > 0 && (
                    <div className="rounded-lg bg-[#7a3c10]/10 border border-[#8b6914]/40 p-2 text-[10.5px] text-[#6b4c2a] space-y-0.5 max-h-24 overflow-y-auto custom-scrollbar">
                      <div className="font-bold text-[#7a3c10]">Avisos ({obsidianParsed.warnings.length}):</div>
                      {obsidianParsed.warnings.map((w, idx) => (
                        <div key={idx}>• {w}</div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#8b6914]/25">
                    <span className="text-[10px] text-[#6b4c2a]">
                      Reemplaza el módulo activo y añade los PNJs/Enemigos sin borrar tus PJs.
                    </span>
                    <button
                      type="button"
                      disabled={obsidianLoading}
                      onClick={handleConfirmObsidianImport}
                      className="px-3.5 py-2 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-50 text-[#faf4e8] text-xs font-bold inline-flex items-center gap-1.5 shadow transition-colors flex-shrink-0"
                    >
                      <i className="ph-bold ph-download-simple text-sm"></i>
                      <span>Importar Módulo</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── TAB 1: FILE UPLOAD ── */}
          {activeTab === 'file' && (
            <div className="flex flex-col gap-3">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.csv,.json"
                className="hidden"
                onChange={e => {
                  if (e.target.files?.length) handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
                }}
                onClick={() => fileRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  isDragging
                    ? 'border-[#1a5c2a] bg-[#1a5c2a]/10'
                    : 'border-[#8b6914]/50 bg-[#faf4e8]/75 hover:bg-[#faf4e8] hover:border-[#8b6914]'
                }`}
              >
                <i className={`ph-bold ${loading ? 'ph-circle-notch animate-spin' : 'ph-cloud-arrow-up'} text-2xl text-[#8b6914] mb-1 block`}></i>
                <p className="text-xs font-bold text-[#2c1a0e]">
                  {loading ? 'Leyendo archivo(s)…' : 'Haz clic o arrastra uno o varios archivos aquí'}
                </p>
                <p className="text-[11px] text-[#6b4c2a] mt-0.5">
                  Formatos soportados: <span className="font-bold">Excel (.xlsx)</span>, <span className="font-bold">CSV (.csv)</span> o <span className="font-bold">JSON (.json)</span>
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 bg-[#e8d4a8]/45 border border-[#8b6914]/25 rounded-lg px-3 py-2">
                <div className="text-[11px] text-[#5c3317]">
                  ¿Primera vez preparando un encuentro en Excel? Descarga la plantilla con columnas, ejemplos e instrucciones.
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex-shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6] text-[11px] font-bold transition-colors"
                >
                  <i className="ph-bold ph-file-xls text-xs"></i>
                  Plantilla Excel
                </button>
              </div>
            </div>
          )}

          {/* ── TAB 2: AI PASTE ── */}
          {activeTab === 'ai' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg bg-[#4a1c6b]/8 border border-[#4a1c6b]/30 p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <i className="ph-bold ph-sparkle text-[#4a1c6b] text-sm"></i>
                    <span className="text-xs font-bold text-[#2c1a0e]">
                      1. Copia este prompt en tu IA (ChatGPT, Gemini, Claude)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPromptPreview(v => !v)}
                      className="text-[10px] font-bold text-[#4a1c6b] hover:underline px-1.5 py-1"
                    >
                      {showPromptPreview ? 'Ocultar prompt' : 'Ver prompt'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        promptCopied
                          ? 'bg-[#1a5c2a] text-[#f2e0b6]'
                          : 'bg-[#4a1c6b] hover:bg-[#381354] text-[#f2e0b6]'
                      }`}
                    >
                      <i className={`ph-bold ${promptCopied ? 'ph-check' : 'ph-copy'} text-xs`}></i>
                      {promptCopied ? '¡Prompt copiado!' : 'Copiar Prompt para IA'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[#5c3317] leading-snug">
                  El prompt pide a la IA que separe <span className="font-bold">Armas</span> y <span className="font-bold">Ataques/Acciones</span>, incluya CD de salvación, recarga, hechizos, características y resistencias en un JSON listo para importar.
                </p>
                {showPromptPreview && (
                  <pre className="text-[10px] font-mono bg-[#2c1a0e] text-[#f2e0b6] rounded p-2.5 overflow-x-auto max-h-44 custom-scrollbar whitespace-pre-wrap">
                    {AI_ENCOUNTER_PROMPT}
                  </pre>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-[#2c1a0e] flex items-center gap-1.5">
                  <i className="ph-bold ph-clipboard-text text-[#8b6914]"></i>
                  2. Pega aquí la respuesta de la IA (JSON)
                </label>
                <textarea
                  rows={6}
                  value={aiText}
                  onChange={e => setAiText(e.target.value)}
                  placeholder='Pega aquí el JSON devuelto por la IA (aunque venga envuelto en ```json ... ```)...'
                  className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg p-2.5 text-xs font-mono text-[#2c1a0e] focus:border-[#4a1c6b] focus:bg-white focus:outline-none resize-y custom-scrollbar"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAnalyzeAI}
                    disabled={!aiText.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#8b6914] hover:bg-[#6b4f0e] disabled:opacity-45 text-[#faf4e8] text-xs font-bold transition-colors"
                  >
                    <i className="ph-bold ph-magnifying-glass text-xs"></i>
                    Analizar encuentro
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── SHARED PREVIEW + DESTINATION (for File & AI tabs) ── */}
          {(activeTab === 'file' || activeTab === 'ai') && parsed && (
            <div className="border-t border-[#8b6914]/35 pt-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <i className="ph-bold ph-list-checks text-[#1a5c2a] text-base"></i>
                  <span className="font-cinzel text-xs font-black text-[#2c1a0e] uppercase tracking-wide">
                    Vista previa {parsed.encounterName ? `— ${parsed.encounterName}` : ''}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#5c3317]">
                  {selectedIdx.size}/{parsed.creatures.length} tipos ({selectedCount} entidad{selectedCount === 1 ? '' : 'es'})
                </span>
              </div>

              {parsed.warnings?.length > 0 && (
                <div className="rounded bg-[#8b6914]/15 border border-[#8b6914]/40 px-2.5 py-1.5 text-[11px] text-[#5c3317]">
                  {parsed.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              {/* Preview list */}
              <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-1">
                {parsed.creatures.map((c, idx) => {
                  const checked = selectedIdx.has(idx);
                  const badge = TYPE_BADGE[c.type] || TYPE_BADGE.enemy;
                  const summary = summarizeImportedCreature(c);
                  const isOpen = expandedIdx === idx;
                  const qty = c.type === 'player' ? 1 : (c.quantity || 1);
                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border transition-colors ${
                        checked
                          ? 'bg-[#faf4e8] border-[#8b6914]/45'
                          : 'bg-[#e8d4a8]/35 border-[#8b6914]/20 opacity-60'
                      }`}
                    >
                      <div className="px-2.5 py-1.5 flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectCreature(idx)}
                          className="accent-[#1a5c2a] cursor-pointer"
                        />
                        {c.token && (
                          <TokenAvatar
                            token={c.token}
                            tokenFrame={c.tokenFrame || 'auto'}
                            tokenMode={c.tokenMode || 'circle'}
                            creatureType={c.type}
                            name={c.name}
                            size="xs"
                          />
                        )}
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate flex-1">
                          {c.name}
                          {qty > 1 && <span className="ml-1 font-mono text-[#7a1c1c]">×{qty}</span>}
                        </span>
                        <span className="text-[10px] font-mono text-[#5c3317] flex-shrink-0">
                          PV {c.maxHp} · CA {c.ac}{c.cr ? ` · CR ${c.cr}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setExpandedIdx(isOpen ? null : idx)}
                          className="text-[10px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] px-1"
                          title="Ver detalles de ataques, armas y hechizos"
                        >
                          <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'}`}></i>
                        </button>
                      </div>

                      {/* Mini summary bar */}
                      <div className="px-8 pb-1.5 flex items-center gap-2 flex-wrap text-[10px] text-[#6b4c2a]">
                        {summary.attacksCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[#7a1c1c] font-semibold">
                            <i className="ph-bold ph-flame text-[10px]"></i>{summary.attacksCount} ataque{summary.attacksCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {summary.weaponsCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[#7a3c10] font-semibold">
                            <i className="ph-bold ph-sword text-[10px]"></i>{summary.weaponsCount} arma{summary.weaponsCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {summary.spellsCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[#4a1c6b] font-semibold">
                            <i className="ph-bold ph-magic-wand text-[10px]"></i>{summary.spellsCount} conjuro{summary.spellsCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {(c.resistances?.length > 0 || c.immunities?.length > 0 || c.vulnerabilities?.length > 0) && (
                          <span className="inline-flex items-center gap-0.5 text-[#1a3a6b] font-semibold">
                            <i className="ph-bold ph-shield-check text-[10px]"></i>Defensas
                          </span>
                        )}
                      </div>

                      {isOpen && (
                        <div className="px-8 pb-2 pt-1 border-t border-[#8b6914]/20 text-[11px] text-[#3d2512] flex flex-col gap-1">
                          {(c.weapons || []).map((w, wi) => {
                            const kind = getEntryKind(w, c.type);
                            return (
                              <div key={wi} className="flex items-baseline gap-1.5 flex-wrap">
                                <span className={`text-[9px] font-bold px-1 rounded ${kind === 'weapon' ? 'bg-[#7a3c10]/15 text-[#7a3c10]' : 'bg-[#7a1c1c]/15 text-[#7a1c1c]'}`}>
                                  {kind === 'weapon' ? 'Arma' : 'Ataque'}
                                </span>
                                <span className="font-bold">{w.name}</span>
                                {w.hit && <span className="font-mono text-[#1a3a6b]">{w.hit}</span>}
                                {w.saveDc && <span className="font-bold text-[#4a1c6b]">{w.saveDc}</span>}
                                {w.dmg && <span className="font-mono text-[#7a1c1c]">{w.dmg}</span>}
                                {w.recharge && <span className="text-[10px] text-[#8b6914]">({w.recharge})</span>}
                                {w.description && <span className="text-[10px] text-[#5c3317] italic">— {w.description}</span>}
                              </div>
                            );
                          })}
                          {c.spells?.length > 0 && (
                            <div className="text-[10px] text-[#4a1c6b]">
                              <span className="font-bold">Conjuros:</span> {c.spells.join(', ')}
                            </div>
                          )}
                          {c.actionDescription && (
                            <div className="text-[10px] text-[#5c3317] italic">
                              <span className="font-bold not-italic">Rasgos:</span> {c.actionDescription}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Destination picker */}
              <div className="rounded-lg bg-[#e8d4a8]/55 border border-[#8b6914]/35 p-3 flex flex-col gap-2">
                <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  ¿Dónde quieres importar estas criaturas?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {[
                    { id: 'roster',  label: 'Al Módulo (Roster)',  desc: 'Quedan listos en el módulo y su facción',  icon: 'ph-books' },
                    { id: 'session', label: 'A una Sesión',        desc: 'Los añade y vincula a un bloque de sesión', icon: 'ph-calendar-check' },
                  ].map(opt => {
                    const active = destination === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDestination(opt.id)}
                        className={`text-left rounded-lg border px-2.5 py-2 transition-colors ${
                          active
                            ? 'bg-[#3d2512] border-[#3d2512] text-[#f2e0b6]'
                            : 'bg-[#faf4e8]/80 border-[#8b6914]/35 text-[#2c1a0e] hover:bg-[#faf4e8]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <i className={`ph-bold ${opt.icon} text-sm`}></i>
                          {opt.label}
                        </div>
                        <div className={`text-[10px] mt-0.5 ${active ? 'opacity-85' : 'text-[#6b4c2a]'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Secondary destinations */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  {[
                    { id: 'append',  label: 'Combate actual',     desc: 'Entran directo al combate', icon: 'ph-sword' },
                    { id: 'module',  label: 'Compendio',          desc: 'Carpeta de monstruos',      icon: 'ph-folder-simple' },
                    { id: 'replace', label: 'Reemplazar todo',    desc: 'Restaurar backup completo', icon: 'ph-arrows-clockwise' },
                  ].map(opt => {
                    const active = destination === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDestination(opt.id)}
                        className={`text-left rounded-lg border px-2.5 py-1.5 transition-colors ${
                          active
                            ? (opt.id === 'replace'
                                ? 'bg-[#7a1c1c]/12 border-[#7a1c1c] text-[#7a1c1c]'
                                : 'bg-[#3d2512] border-[#3d2512] text-[#f2e0b6]')
                            : 'bg-[#faf4e8]/80 border-[#8b6914]/35 text-[#2c1a0e] hover:bg-[#faf4e8]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold">
                          <i className={`ph-bold ${opt.icon} text-xs`}></i>
                          {opt.label}
                        </div>
                        <div className={`text-[9.5px] mt-0.5 ${active ? 'opacity-85' : 'text-[#6b4c2a]'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Session & Block picker when destination === 'session' */}
                {destination === 'session' && (
                  <div className="pt-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {campaignModules.length === 0 ? (
                      <p className="sm:col-span-3 text-[11px] text-[#7a1c1c] font-semibold">
                        No tienes módulos creados todavía. Crea uno en la pestaña Módulos o importa "Al Módulo (Roster)".
                      </p>
                    ) : (
                      <>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[9.5px] font-bold uppercase text-[#6b4c2a]">Módulo</span>
                          <select
                            value={activeCampMod?.id || ''}
                            onChange={e => {
                              setTargetCampModId(e.target.value);
                              setTargetSessionId('');
                              setTargetBlockId('');
                            }}
                            className="text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e]"
                          >
                            {campaignModules.map(m => (
                              <option key={m.id} value={m.id}>{m.title || m.name || 'Módulo'}</option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[9.5px] font-bold uppercase text-[#6b4c2a]">Sesión</span>
                          <select
                            value={activeCampSession?.id || ''}
                            onChange={e => {
                              setTargetSessionId(e.target.value);
                              setTargetBlockId('');
                            }}
                            disabled={activeCampSessions.length === 0}
                            className="text-xs font-semibold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] disabled:opacity-50"
                          >
                            {activeCampSessions.length === 0 ? (
                              <option value="">Sin sesiones en este módulo</option>
                            ) : (
                              activeCampSessions.map((s, idx) => (
                                <option key={s.id} value={s.id}>{s.title || `Sesión ${idx + 1}`}</option>
                              ))
                            )}
                          </select>
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[9.5px] font-bold uppercase text-[#6b4c2a]">Bloque / Escena</span>
                          <select
                            value={activeCampBlock?.id || ''}
                            onChange={e => setTargetBlockId(e.target.value)}
                            disabled={activeCampBlocks.length === 0}
                            className="text-xs font-semibold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] disabled:opacity-50"
                          >
                            {activeCampBlocks.length === 0 ? (
                              <option value="">Se creará un bloque nuevo</option>
                            ) : (
                              activeCampBlocks.map((b, idx) => (
                                <option key={b.id} value={b.id}>#{idx + 1} {b.title || `Bloque ${idx + 1}`}</option>
                              ))
                            )}
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                )}

                {/* Folder selector when destination === 'module' */}
                {destination === 'module' && (
                  <div className="pt-1 flex flex-col gap-1.5">
                    {modules.length > 0 && !creatingFolder && (
                      <div className="flex flex-wrap gap-1.5">
                        {modules.map(m => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setSelectedModuleId(m.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                              selectedModuleId === m.id
                                ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                                : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:border-[#8b6914]'
                            }`}
                          >
                            <i className="ph-bold ph-folder text-xs"></i>
                            {m.name}
                            <span className="opacity-70 text-[10px]">({m.monsters.length})</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCreatingFolder(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-dashed border-[#8b6914]/55 text-[#6b4c2a] hover:bg-[#faf4e8]"
                        >
                          <i className="ph-bold ph-folder-plus text-xs"></i>
                          Nueva carpeta
                        </button>
                      </div>
                    )}

                    {(creatingFolder || modules.length === 0) && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newFolderName}
                          onChange={e => setNewFolderName(e.target.value)}
                          placeholder="Nombre de la nueva carpeta (ej. Cripta de Strahd)"
                          className="flex-1 bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#8b6914] focus:outline-none"
                        />
                        {modules.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCreatingFolder(false)}
                            className="text-[11px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] px-2 py-1"
                          >
                            Usar existente
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Module + Resources bundle detected inside JSON */}
              {parsed.moduleData?.module && (
                <div className="rounded-xl bg-[#1a3a6b]/10 border border-[#1a3a6b]/30 p-3 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="import-module-bundle"
                    checked={importModuleResources}
                    onChange={e => setImportModuleResources(e.target.checked)}
                    className="mt-0.5 accent-[#1a3a6b] cursor-pointer"
                  />
                  <label htmlFor="import-module-bundle" className="text-xs text-[#2c1a0e] cursor-pointer">
                    <div className="font-cinzel font-bold text-[#1a3a6b] flex items-center gap-1.5">
                      <i className="ph-bold ph-books text-sm"></i>
                      Cargar Módulo: {parsed.moduleData.module.name || 'Módulo importado'}
                    </div>
                    <div className="text-[11px] text-[#6b4c2a] mt-0.5">
                      Incluye {(parsed.moduleData.module.sessions || []).length} sesiones, {(parsed.moduleData.module.resources || []).length} recursos y {Object.keys(parsed.moduleData.images || {}).length} imágenes locales (reemplaza el módulo activo actual).
                    </div>
                  </label>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setParsed(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e8d4a8] transition-colors"
                >
                  Limpiar vista previa
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={selectedIdx.size === 0 && !(parsed.moduleData && importModuleResources)}
                  className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-45 ${
                    destination === 'replace'
                      ? 'bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6]'
                      : 'bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6]'
                  }`}
                >
                  <i className="ph-bold ph-check text-xs"></i>
                  {selectedIdx.size === 0 && parsed.moduleData && importModuleResources
                    ? 'Cargar Módulo y Recursos'
                    : destination === 'module'
                      ? `Guardar ${selectedIdx.size} en Compendio`
                      : destination === 'replace'
                        ? `Reemplazar con ${selectedCount}`
                        : `Añadir ${selectedCount} al tablero`}
                </button>
              </div>
            </div>
          )}

          {/* ── TAB 3: EXPORT & TEMPLATE ── */}
          {activeTab === 'export' && (
            <div className="flex flex-col gap-3">
              {/* Template card */}
              <div className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-3.5 flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-cinzel font-black text-[#2c1a0e]">
                    <i className="ph-bold ph-file-xls text-[#1a5c2a] text-base"></i>
                    Plantilla Excel para crear encuentros
                  </div>
                  <p className="text-[11px] text-[#6b4c2a] mt-0.5 leading-snug">
                    Incluye 3 criaturas de ejemplo (grupo de goblins, mago con conjuros y jefe dragón con ataques múltiples y CD) más una hoja de instrucciones.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] text-[#f2e0b6] text-xs font-bold transition-colors"
                >
                  <i className="ph-bold ph-download-simple text-sm"></i>
                  Descargar .xlsx
                </button>
              </div>

              {/* Export current encounter */}
              <div className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/35 p-3.5 flex flex-col gap-3">
                <div className="flex items-center gap-1.5 text-xs font-cinzel font-black text-[#2c1a0e]">
                  <i className="ph-bold ph-export text-[#1a3a6b] text-base"></i>
                  Exportar tablero actual
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
                      Nombre del archivo
                    </label>
                    <input
                      type="text"
                      value={exportFilename}
                      onChange={e => setExportFilename(e.target.value)}
                      placeholder="encuentro_dnd5e"
                      className="w-full bg-[#f0e6cc]/60 border border-[#8b6914]/40 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#8b6914] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 py-1">
                    <label className="flex items-center gap-2 text-xs text-[#2c1a0e] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePlayers}
                        onChange={e => setIncludePlayers(e.target.checked)}
                        className="accent-[#1a3a6b] cursor-pointer"
                      />
                      Incluir PJ ({playerCount}) además de enemigos/PNJ ({nonPlayerCount})
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#2c1a0e] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeModule}
                        onChange={e => setIncludeModule(e.target.checked)}
                        className="accent-[#1a3a6b] cursor-pointer"
                      />
                      Incluir Módulo y Recursos (sesiones, mapas e imágenes en JSON)
                    </label>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={handleExportXlsx}
                    disabled={(includePlayers ? creatures.length : nonPlayerCount) === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a5c2a] hover:bg-[#144820] disabled:opacity-45 text-[#f2e0b6] text-xs font-bold transition-colors"
                  >
                    <i className="ph-bold ph-file-xls text-sm"></i>
                    Exportar Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    disabled={exportableList.length === 0 && !includeModule}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a3a6b] hover:bg-[#122a4f] disabled:opacity-45 text-[#f2e0b6] text-xs font-bold transition-colors"
                  >
                    <i className="ph-bold ph-brackets-curly text-sm"></i>
                    Exportar JSON (.json · {exportTokenCount > 0 ? `${exportTokenCount} ${exportTokenCount === 1 ? 'peana' : 'peanas'}` : 'sin peanas'}{includeModule ? ' + Módulo' : ''})
                  </button>
                </div>
                <p className="text-[10px] text-[#6b4c2a]">
                  <strong>JSON</strong> conserva todo completo (peanas, Módulo activo, sesiones, recursos e imágenes locales) para cambiar de módulo o llevarlo a otra PC. <strong>Excel (.xlsx)</strong> exporta solo los datos editables en tabla.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

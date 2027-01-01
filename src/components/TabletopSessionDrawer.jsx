import { useState, useMemo, useEffect } from 'react';
import { useModules, RESOURCE_TYPES, ENCOUNTER_DIFFICULTY_MAP } from '../hooks/useModules.js';
import { isCreatureBloodied } from '../utils/combatHelpers.js';
import { evaluateEncounterBudget2024 } from '../data/tacticalEncountersData.js';

const ACTIVE_MOD_KEY = 'dndTracker_ActiveModuleId';
const ACTIVE_SES_KEY = 'dndTracker_TabletopSessionId';

/**
 * Collapsible Module/Session script panel designed for running a campaign at a physical table
 * right beside the large Combat tracker.
 */
export default function TabletopSessionDrawer({
  creatures = [],
  onLaunchEncounter,
  onOpenMapInVtt,
  onGoToModules,
  onClose,
}) {
  const { modules, updateScene } = useModules();

  const partyPlayers = useMemo(() => (creatures || []).filter(c => c && c.type === 'player'), [creatures]);
  const liveAlerts = useMemo(() => {
    const list = (creatures || []).filter(Boolean);
    return {
      bloodied: list.filter(c => isCreatureBloodied(c)),
      conc: list.filter(c => Array.isArray(c.conditions) && c.conditions.includes('Concentración')),
      exhausted: list.filter(c => Array.isArray(c.conditions) && c.conditions.includes('Agotado')),
    };
  }, [creatures]);
  const hasLiveAlerts = liveAlerts.bloodied.length > 0 || liveAlerts.conc.length > 0 || liveAlerts.exhausted.length > 0;

  const [selectedModId, setSelectedModId] = useState(() => {
    try {
      return localStorage.getItem(ACTIVE_MOD_KEY) || '';
    } catch {
      return '';
    }
  });
  const [selectedSessionId, setSelectedSessionId] = useState(() => {
    try {
      return localStorage.getItem(ACTIVE_SES_KEY) || '';
    } catch {
      return '';
    }
  });
  const [expandedSceneIds, setExpandedSceneIds] = useState({});
  const [launchedToast, setLaunchedToast] = useState('');

  // Ensure a valid module is selected
  const activeModule = useMemo(() => {
    if (!modules.length) return null;
    return modules.find(m => m.id === selectedModId) || modules[0];
  }, [modules, selectedModId]);

  const sessions = useMemo(() => activeModule?.sessions || [], [activeModule]);

  // Ensure a valid session is selected
  const activeSession = useMemo(() => {
    if (!sessions.length) return null;
    return sessions.find(s => s.id === selectedSessionId) || sessions[sessions.length - 1];
  }, [sessions, selectedSessionId]);

  useEffect(() => {
    if (activeModule?.id) {
      try { localStorage.setItem(ACTIVE_MOD_KEY, activeModule.id); } catch { /* ignore */ }
    }
  }, [activeModule?.id]);

  useEffect(() => {
    if (activeSession?.id) {
      try { localStorage.setItem(ACTIVE_SES_KEY, activeSession.id); } catch { /* ignore */ }
    }
  }, [activeSession?.id]);

  const resourceMap = useMemo(() => {
    const map = {};
    for (const r of activeModule?.resources || []) {
      map[r.id] = r;
    }
    return map;
  }, [activeModule]);

  const scenes = useMemo(() => activeSession?.scenes || [], [activeSession]);

  // Loose linked resources in the session that are not inside any scene
  const looseSessionResources = useMemo(() => {
    const linked = activeSession?.linkedResourceIds || [];
    const inScenes = new Set();
    scenes.forEach(sc => (sc.resourceIds || []).forEach(id => inScenes.add(id)));
    return linked
      .filter(id => !inScenes.has(id) && resourceMap[id])
      .map(id => resourceMap[id]);
  }, [activeSession, scenes, resourceMap]);

  const toggleSceneExpand = (sceneId) => {
    setExpandedSceneIds(prev => ({ ...prev, [sceneId]: prev[sceneId] === false }));
  };

  const handleToggleSceneDone = (scene) => {
    if (!activeModule?.id || !activeSession?.id || !updateScene) return;
    updateScene(activeModule.id, activeSession.id, scene.id, {
      status: scene.status === 'done' ? 'planned' : 'done',
    });
  };

  const handleLaunchEnc = (enc) => {
    if (!onLaunchEncounter || !enc) return;
    onLaunchEncounter(enc, { openMap: false, clearPrevEnemies: false });
    setLaunchedToast(`"${enc.title || 'Encuentro'}" cargado al combate`);
    setTimeout(() => setLaunchedToast(''), 2600);
  };

  const renderResourceCard = (res) => {
    const meta = RESOURCE_TYPES.find(t => t.id === res.type) || RESOURCE_TYPES[3];
    const diffInfo = res.type === 'encounter' ? ENCOUNTER_DIFFICULTY_MAP[res.difficulty] : null;
    const enemyRows = res.type === 'encounter'
      ? (res.enemies || []).filter(e => (e?.name || '').trim())
      : [];
    const dmg2024 = (res.type === 'encounter' && enemyRows.length > 0)
      ? evaluateEncounterBudget2024({ players: partyPlayers, enemies: enemyRows })
      : null;

    return (
      <div
        key={res.id}
        className="rounded-lg border border-[#8b6914]/35 bg-[#fbf6ea] p-2.5 flex flex-col gap-1.5 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border ${meta.badgeCls}`}>
                <i className={`ph-bold ${meta.icon} text-[11px]`}></i>
                {meta.label}
              </span>
              {diffInfo && (
                <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${diffInfo.cls}`}>
                  {diffInfo.label}
                </span>
              )}
              {dmg2024 && dmg2024.totalXp > 0 && (
                <span
                  className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border bg-[#2a1c10] border-[#d4a84b]/50 text-[#fde68a]"
                  title={`DMG 2024 (${dmg2024.partyCount} PJs): Baja ${dmg2024.budgets.low} · Mod. ${dmg2024.budgets.moderate} · Alta ${dmg2024.budgets.high} XP`}
                >
                  2024: {dmg2024.tier.label} ({dmg2024.totalXp} XP)
                </span>
              )}
            </div>
            <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1 leading-snug">
              {res.title || 'Sin título'}
            </h4>
          </div>

          {res.type === 'encounter' && enemyRows.length > 0 && (
            <button
              type="button"
              onClick={() => handleLaunchEnc(res)}
              className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6] text-[10.5px] font-bold shadow-sm transition-colors"
              title="Cargar enemigos de este encuentro al tracker de Combate"
            >
              <i className="ph-bold ph-sword text-xs"></i>
              Cargar
            </button>
          )}
          {res.type === 'map' && onOpenMapInVtt && (
            <button
              type="button"
              onClick={() => onOpenMapInVtt(res, activeSession?.id || null)}
              className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] text-[10.5px] font-bold shadow-sm transition-colors"
              title="Ver mapa en VTT"
            >
              <i className="ph-bold ph-map-trifold text-xs"></i>
              Mapa
            </button>
          )}
        </div>

        {/* Read-aloud box */}
        {res.readAloud && (
          <div className="rounded-md bg-[#f3e6c8] border-l-2 border-[#8b6914] px-2.5 py-1.5 text-[11px] italic text-[#3d2512] whitespace-pre-line leading-relaxed">
            {res.readAloud}
          </div>
        )}

        {/* General description / summary */}
        {(res.content || res.description || res.summary || res.text) && (
          <p className="text-[11px] text-[#4a321e] whitespace-pre-line leading-relaxed">
            {res.content || res.description || res.summary || res.text}
          </p>
        )}

        {/* DM Secrets */}
        {res.dmSecrets && (
          <div className="rounded-md bg-[#7a1c1c]/8 border border-[#7a1c1c]/25 px-2 py-1 text-[10.5px] text-[#5c1010] whitespace-pre-line">
            <span className="font-bold uppercase text-[9.5px] tracking-wider block mb-0.5">
              <i className="ph-bold ph-eye-slash mr-1"></i>Secreto DM
            </span>
            {res.dmSecrets}
          </div>
        )}

        {/* Encounter roster preview */}
        {enemyRows.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {enemyRows.map((row, idx) => (
              <span
                key={idx}
                className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#e8d4a8]/70 text-[#3d2512] border border-[#8b6914]/30"
              >
                {row.count > 1 ? `${row.count}× ` : ''}{row.name}
                {row.hp ? ` · ${row.hp} PG` : ''}
                {row.ac ? ` · CA ${row.ac}` : ''}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="w-full lg:w-[340px] xl:w-[370px] flex-shrink-0 sidebar-panel rounded-xl flex flex-col overflow-hidden h-[420px] lg:h-full">
      {/* Header */}
      <div className="sidebar-panel-header px-3.5 py-2.5 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="sidebar-chapter-heading min-w-0">
          <i className="ph-bold ph-book-open-text text-[#8b6914] text-base flex-shrink-0"></i>
          <span className="truncate">Guion de Mesa Física</span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {onGoToModules && (
            <button
              type="button"
              onClick={onGoToModules}
              className="px-2 py-1 rounded text-[10.5px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] transition-colors"
              title="Editar módulo completo"
            >
              Editar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
            title="Ocultar guion"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>
      </div>

      {/* Module & Session selectors */}
      {modules.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
          <i className="ph-bold ph-books text-3xl text-[#8b6914]/60"></i>
          <p className="text-xs text-[#6b4c2a] leading-relaxed">
            Aún no tienes módulos creados. Crea un módulo con sesiones y encuentros para seguir tu guion aquí mientras diriges en mesa física.
          </p>
          {onGoToModules && (
            <button
              type="button"
              onClick={onGoToModules}
              className="px-3 py-1.5 rounded-lg bg-[#8b6914] hover:bg-[#6e520e] text-[#f2e0b6] text-xs font-bold transition-colors"
            >
              Ir a Módulos
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="px-3 py-2.5 bg-[#ead9b7]/60 border-b border-[#8b6914]/30 flex flex-col gap-2 flex-shrink-0">
            <div className="flex items-center gap-2">
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] w-14 flex-shrink-0">
                Módulo
              </label>
              <select
                value={activeModule?.id || ''}
                onChange={e => {
                  setSelectedModId(e.target.value);
                  setSelectedSessionId('');
                }}
                className="flex-1 min-w-0 text-xs font-bold bg-[#fbf6ea] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
              >
                {modules.map(m => (
                  <option key={m.id} value={m.id}>{m.name || m.title || 'Módulo sin título'}</option>
                ))}
              </select>
            </div>
            {sessions.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] w-14 flex-shrink-0">
                  Sesión
                </label>
                <select
                  value={activeSession?.id || ''}
                  onChange={e => setSelectedSessionId(e.target.value)}
                  className="flex-1 min-w-0 text-xs font-semibold bg-[#fbf6ea] border border-[#8b6914]/45 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                >
                  {sessions.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      {s.title || `Sesión ${idx + 1}`}{s.date ? ` (${s.date})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {launchedToast && (
            <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-lg bg-[#1a5c2a] text-[#f2e0b6] text-[11px] font-bold flex items-center gap-1.5 shadow-sm flex-shrink-0">
              <i className="ph-bold ph-check-circle text-sm text-[#4ade80]"></i>
              <span className="truncate">{launchedToast}</span>
            </div>
          )}

          {hasLiveAlerts && (
            <div className="mx-3 mt-2 px-2.5 py-1.5 rounded-lg bg-[#24180d] border border-[#d4a84b]/45 text-[10px] text-[#f2e0b6] space-y-1 flex-shrink-0">
              <div className="font-bold uppercase tracking-wider text-[9px] text-[#d4a84b]">Alertas 2024 en mesa</div>
              <div className="flex flex-wrap gap-1">
                {liveAlerts.bloodied.map(c => (
                  <span key={`bl-${c.id}`} className="px-1.5 py-0.2 rounded bg-[#7f1d1d]/80 border border-[#f87171]/50 text-[#fecaca] font-bold">
                    🩸 {c.name}
                  </span>
                ))}
                {liveAlerts.conc.map(c => (
                  <span key={`cn-${c.id}`} className="px-1.5 py-0.2 rounded bg-[#4c1d95]/80 border border-[#c084fc]/50 text-[#e9d5ff] font-bold">
                    🧠 {c.name}{c.concentrationSpell ? `: ${c.concentrationSpell}` : ''}
                  </span>
                ))}
                {liveAlerts.exhausted.map(c => (
                  <span key={`ex-${c.id}`} className="px-1.5 py-0.2 rounded bg-[#78350f]/80 border border-[#fbbf24]/50 text-[#fde68a] font-bold">
                    ⚡ {c.name} Nv.{Math.max(1, Math.min(6, Number(c.exhaustionLevel) || 1))}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Scenes & Session Content */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 flex flex-col gap-3">
            {!activeSession ? (
              <p className="text-xs text-[#6b4c2a] text-center py-6">
                Este módulo aún no tiene sesiones registradas.
              </p>
            ) : (
              <>
                {activeSession.summary && (
                  <div className="rounded-lg bg-[#f3e6c8]/75 border border-[#8b6914]/30 px-2.5 py-2 text-[11px] text-[#3d2512] whitespace-pre-line">
                    <span className="font-bold uppercase text-[9.5px] tracking-wider text-[#6b4c2a] block mb-0.5">
                      Objetivo / Resumen
                    </span>
                    {activeSession.summary}
                  </div>
                )}

                {scenes.length === 0 && looseSessionResources.length === 0 && (
                  <p className="text-xs text-[#6b4c2a] text-center py-4">
                    Esta sesión aún no tiene escenas ni recursos vinculados.
                  </p>
                )}

                {scenes.map((scene, idx) => {
                  const isOpen = expandedSceneIds[scene.id] !== false;
                  const isDone = scene.status === 'done';
                  const sceneRes = (scene.resourceIds || [])
                    .map(id => resourceMap[id])
                    .filter(Boolean);

                  return (
                    <div
                      key={scene.id}
                      className={`rounded-xl border transition-colors ${
                        isDone
                          ? 'border-[#1a5c2a]/35 bg-[#e8efe6]/60'
                          : 'border-[#8b6914]/40 bg-[#f4ead5]/80'
                      }`}
                    >
                      <div className="px-2.5 py-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleSceneDone(scene)}
                          className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 transition-colors ${
                            isDone
                              ? 'bg-[#1a5c2a] border-[#1a5c2a] text-white'
                              : 'border-[#8b6914]/60 bg-white/70 text-transparent hover:border-[#1a5c2a]'
                          }`}
                          title={isDone ? 'Marcar escena como pendiente' : 'Marcar escena como completada'}
                        >
                          <i className="ph-bold ph-check text-[10px]"></i>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSceneExpand(scene.id)}
                          className="flex-1 min-w-0 text-left flex items-center justify-between gap-1.5"
                        >
                          <span className={`font-cinzel font-bold text-xs truncate ${isDone ? 'line-through text-[#5a6e5c]' : 'text-[#2c1a0e]'}`}>
                            {idx + 1}. {scene.title || 'Escena'}
                          </span>
                          <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#6b4c2a] flex-shrink-0`}></i>
                        </button>
                      </div>

                      {isOpen && (
                        <div className="px-2.5 pb-2.5 flex flex-col gap-2 border-t border-[#8b6914]/20 pt-2">
                          {scene.readAloud && (
                            <div className="rounded-md bg-[#f3e6c8] border-l-2 border-[#8b6914] px-2.5 py-1.5 text-[11px] italic text-[#3d2512] whitespace-pre-line leading-relaxed">
                              {scene.readAloud}
                            </div>
                          )}
                          {scene.notes && (
                            <p className="text-[11px] text-[#4a321e] whitespace-pre-line leading-relaxed">
                              {scene.notes}
                            </p>
                          )}
                          {sceneRes.map(renderResourceCard)}
                        </div>
                      )}
                    </div>
                  );
                })}

                {looseSessionResources.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#6b4c2a] px-1">
                      Otros recursos de la sesión
                    </span>
                    {looseSessionResources.map(renderResourceCard)}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

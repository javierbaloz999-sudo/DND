import { useState, useEffect } from 'react';
import { getLocalImage } from '../../utils/moduleImageStore.js';
import ResourceShareBar from './ResourceShareBar.jsx';
import {
  RESOURCE_TYPES,
  SESSION_STATUSES,
  DESCRIPTION_SUBTYPES,
  ENCOUNTER_DIFFICULTIES,
} from '../../hooks/useModules.js';

const TYPE_META = Object.fromEntries(RESOURCE_TYPES.map(t => [t.id, t]));
const STATUS_META = Object.fromEntries(SESSION_STATUSES.map(s => [s.id, s]));
const SUBTYPE_META = Object.fromEntries(DESCRIPTION_SUBTYPES.map(s => [s.id, s]));
const DIFFICULTY_META = Object.fromEntries(ENCOUNTER_DIFFICULTIES.map(d => [d.id, d]));

export default function ModuleSessionsPanel({
  module,
  sessionActive = false,
  sessionId = null,
  sessionPlayerUrls = {},
  sessionSharedResources = {},
  onUpdateResource,
  onAddSession,
  onUpdateSession,
  onRemoveSession,
  onAddScene,
  onUpdateScene,
  onRemoveScene,
  onToggleLinkedResource,
  onOpenTacticalSession = null,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewResourceId, setPreviewResourceId] = useState(null);
  const [previewLocalSrc, setPreviewLocalSrc] = useState('');

  const sessions = module.sessions || [];
  const resources = module.resources || [];
  const previewResource = resources.find(r => r.id === previewResourceId) || null;

  useEffect(() => {
    let cancelled = false;
    if (!previewResource?.localImageId) {
      setPreviewLocalSrc('');
      return;
    }
    getLocalImage(previewResource.localImageId)
      .then(data => {
        if (!cancelled) setPreviewLocalSrc(data?.dataUrl || '');
      })
      .catch(() => {
        if (!cancelled) setPreviewLocalSrc('');
      });
    return () => { cancelled = true; };
  }, [previewResource?.id, previewResource?.localImageId]);

  const selected = sessions.find(s => s.id === selectedId) || sessions[sessions.length - 1] || null;

  const handleAddSession = () => {
    const newId = onAddSession(module.id);
    if (newId) setSelectedId(newId);
    setPickerOpen(false);
  };

  const handleRemoveSession = (id) => {
    onRemoveSession(module.id, id);
    if (selected?.id === id) setSelectedId(null);
  };

  const linkedResources = selected
    ? (selected.linkedResourceIds || [])
        .map(id => resources.find(r => r.id === id))
        .filter(Boolean)
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Sessions list */}
      <div className="lg:col-span-4 bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl overflow-hidden shadow-sm">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#8b6914]/20">
          <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e]">
            Sesiones ({sessions.length})
          </h4>
          <button
            type="button"
            onClick={handleAddSession}
            className="text-[10px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-2.5 py-1 rounded hover:bg-[#0f2548] transition-colors flex items-center gap-1"
          >
            <i className="ph-bold ph-plus text-[9px]"></i> Nueva sesión
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto custom-scrollbar">
          {sessions.length === 0 ? (
            <p className="text-[11px] text-[#8b6914] italic text-center py-6 px-3">
              Aún no hay sesiones planificadas en este módulo.
            </p>
          ) : (
            sessions.slice().reverse().map(s => {
              const status = STATUS_META[s.status] || STATUS_META.planned;
              const isSelected = selected?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => { setSelectedId(s.id); setPickerOpen(false); }}
                  className={`w-full text-left px-3 py-2.5 border-b border-[#8b6914]/15 transition-colors ${
                    isSelected
                      ? 'bg-[#e8d4a8] border-l-2 border-l-[#8b6914]'
                      : 'hover:bg-[#e8d4a8]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[9px] font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-1.5 py-0.5 rounded flex-shrink-0">
                        #{s.sessionNumber}
                      </span>
                      <span className="text-xs font-semibold text-[#2c1a0e] truncate">
                        {s.title || `Sesión ${s.sessionNumber}`}
                      </span>
                    </div>
                    <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 ${status.cls}`}>
                      {status.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[9px] text-[#8b6914] mt-1">
                    <span>{s.date}</span>
                    <span>{(s.scenes || []).length} escenas</span>
                    <span>{(s.linkedResourceIds || []).length} recursos</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Session planner */}
      <div className="lg:col-span-8">
        {selected ? (
          <div className="bg-[#faf4e8] border border-[#8b6914]/35 rounded-xl p-4 md:p-5 shadow-sm flex flex-col gap-4">
            {/* Session header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-[10px] font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-2 py-0.5 rounded">
                    Sesión #{selected.sessionNumber}
                  </span>
                  <input
                    type="date"
                    value={selected.date || ''}
                    onChange={e => onUpdateSession(module.id, selected.id, { date: e.target.value })}
                    className="text-[10px] bg-white/70 border border-[#8b6914]/30 rounded px-1.5 py-0.5 text-[#6b4c2a] focus:outline-none focus:border-[#8b6914]"
                  />
                  <select
                    value={selected.status || 'planned'}
                    onChange={e => onUpdateSession(module.id, selected.id, { status: e.target.value })}
                    className="text-[10px] font-bold bg-white/70 border border-[#8b6914]/30 rounded px-2 py-0.5 text-[#2c1a0e] focus:outline-none cursor-pointer"
                  >
                    {SESSION_STATUSES.map(st => (
                      <option key={st.id} value={st.id}>{st.label}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={selected.title || ''}
                  onChange={e => onUpdateSession(module.id, selected.id, { title: e.target.value })}
                  placeholder="Título del día de juego (ej. Emboscada en el camino a Phandalin)..."
                  className="font-cinzel font-bold text-lg bg-transparent border-b border-[#8b6914]/35 text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] w-full pb-1"
                />
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {onOpenTacticalSession && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstMap = linkedResources.find(r => r.type === 'map') || null;
                      onOpenTacticalSession(selected, firstMap);
                    }}
                    className="text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
                    title="Abrir el Tablero Táctico precargado con las escenas, personajes, encuentros y descripciones de esta sesión"
                  >
                    <i className="ph-bold ph-map-trifold text-xs"></i>
                    <span>Abrir en VTT</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveSession(selected.id)}
                  className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1"
                  title="Eliminar sesión"
                >
                  <i className="ph-bold ph-trash text-base"></i>
                </button>
              </div>
            </div>

            {/* Objective / hook */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Objetivo o gancho de la sesión
              </label>
              <textarea
                value={selected.objective || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { objective: e.target.value })}
                placeholder="¿Qué debería ocurrir hoy o cuál es el punto de partida?"
                rows={2}
                className="w-full bg-white/70 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] custom-scrollbar"
              />
            </div>

            {/* Linked resources */}
            <div className="bg-[#f0e6cc]/70 border border-[#8b6914]/25 rounded-xl p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider flex items-center gap-1">
                  <i className="ph-bold ph-link text-[#8b6914]"></i>
                  Recursos preparados para esta sesión ({linkedResources.length})
                </label>
                <button
                  type="button"
                  onClick={() => setPickerOpen(o => !o)}
                  className="text-[10px] font-bold text-[#1a3a6b] hover:text-[#0f2548] flex items-center gap-1"
                >
                  <i className={`ph-bold ${pickerOpen ? 'ph-x' : 'ph-plus-circle'}`}></i>
                  {pickerOpen ? 'Cerrar selector' : 'Vincular recurso'}
                </button>
              </div>

              {pickerOpen && (
                <div className="mb-3 p-2.5 bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg">
                  {resources.length === 0 ? (
                    <p className="text-[11px] text-[#8b6914] italic">
                      Primero crea mapas, descripciones, diálogos o notas en la subpestaña Recursos.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {resources.map(r => {
                        const meta = TYPE_META[r.type] || TYPE_META.description;
                        const isLinked = (selected.linkedResourceIds || []).includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onToggleLinkedResource(module.id, selected.id, r.id)}
                            className={`text-[11px] px-2 py-1 rounded-lg border transition-colors flex items-center gap-1 ${
                              isLinked
                                ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                                : 'bg-white/80 text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                            }`}
                          >
                            <i className={`ph-bold ${isLinked ? 'ph-check' : meta.icon} text-[10px]`}></i>
                            <span>{r.title || 'Sin título'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {linkedResources.length === 0 ? (
                <p className="text-[11px] text-[#8b6914] italic">
                  Sin recursos vinculados. Vincula escenas (mapas), encuentros, personajes o descripciones para precargarlos en el VTT.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {RESOURCE_TYPES.map(rt => {
                    const group = linkedResources.filter(r => r.type === rt.id);
                    if (group.length === 0) return null;
                    const groupLabel = rt.id === 'map' ? 'Escenas (Mapas / Planos)' : rt.label;
                    return (
                      <div key={rt.id} className="space-y-1">
                        <div className="text-[9px] uppercase font-bold text-[#6b4c2a] flex items-center gap-1">
                          <i className={`ph-bold ${rt.icon} text-[#8b6914]`}></i>
                          <span>{groupLabel} ({group.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {group.map(r => (
                            <div
                              key={r.id}
                              className="flex items-center gap-1 bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg pl-2.5 pr-1 py-1 shadow-sm"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewResourceId(r.id)}
                                className="flex items-center gap-1.5 text-xs font-semibold text-[#2c1a0e] hover:text-[#1a3a6b] transition-colors"
                              >
                                <i className={`ph-bold ${rt.icon} text-[#8b6914]`}></i>
                                <span>{r.title || 'Sin título'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleLinkedResource(module.id, selected.id, r.id)}
                                className="text-[#a08060] hover:text-[#7a1c1c] p-0.5 ml-1"
                                title="Desvincular de esta sesión"
                              >
                                <i className="ph-bold ph-x text-[10px]"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scenes / beats checklist */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  Escenas y momentos planificados
                </label>
                <button
                  type="button"
                  onClick={() => onAddScene(module.id, selected.id, '')}
                  className="text-[10px] font-bold text-[#1a3a6b] hover:text-[#4a1c6b] flex items-center gap-1"
                >
                  <i className="ph-bold ph-plus text-[9px]"></i> Añadir escena
                </button>
              </div>

              {(selected.scenes || []).length === 0 ? (
                <p className="text-[11px] text-[#8b6914] italic">
                  Añade escenas para llevar el ritmo del día (ej. "Llegada a la taberna", "Encuentro con el mensajero").
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {(selected.scenes || []).map((sc, idx) => (
                    <div
                      key={sc.id}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        sc.done
                          ? 'bg-[#1a5c2a]/5 border-[#1a5c2a]/25'
                          : 'bg-white/70 border-[#8b6914]/25'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(sc.done)}
                          onChange={e => onUpdateScene(module.id, selected.id, sc.id, { done: e.target.checked })}
                          className="accent-[#1a5c2a] cursor-pointer"
                        />
                        <span className="text-[10px] font-bold text-[#8b6914]">{idx + 1}.</span>
                        <input
                          type="text"
                          value={sc.title}
                          onChange={e => onUpdateScene(module.id, selected.id, sc.id, { title: e.target.value })}
                          placeholder="Nombre de la escena..."
                          className={`flex-1 text-xs font-semibold bg-transparent focus:outline-none ${
                            sc.done ? 'line-through text-[#6b4c2a]' : 'text-[#2c1a0e]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => onRemoveScene(module.id, selected.id, sc.id)}
                          className="text-[#a08060] hover:text-[#7a1c1c]"
                          title="Eliminar escena"
                        >
                          <i className="ph-bold ph-x text-xs"></i>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={sc.notes || ''}
                        onChange={e => onUpdateScene(module.id, selected.id, sc.id, { notes: e.target.value })}
                        placeholder="Detalles rápidos, pistas o consecuencias..."
                        className="w-full mt-1.5 pl-6 text-[11px] bg-transparent text-[#6b4c2a] focus:outline-none border-b border-transparent focus:border-[#8b6914]/30"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* DM Notes */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Notas de mesa (durante o después de jugar)
              </label>
              <textarea
                value={selected.dmNotes || ''}
                onChange={e => onUpdateSession(module.id, selected.id, { dmNotes: e.target.value })}
                placeholder="Decisiones inesperadas de los jugadores, botín pendiente, recordatorios para la próxima sesión..."
                rows={4}
                className="w-full bg-white/70 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b] custom-scrollbar"
              />
            </div>
          </div>
        ) : (
          <div className="bg-[#faf4e8]/60 border border-dashed border-[#8b6914]/30 rounded-xl p-10 text-center">
            <i className="ph-bold ph-calendar-blank text-2xl text-[#8b6914]/50 mb-2 block"></i>
            <p className="text-xs text-[#6b4c2a]">
              Crea tu primera sesión para planificar el próximo día de juego de este módulo.
            </p>
          </div>
        )}
      </div>

      {/* Quick resource preview modal */}
      {previewResource && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewResourceId(null)}
        >
          <div
            className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[88vh] overflow-y-auto custom-scrollbar p-5 shadow-2xl flex flex-col gap-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2">
              <div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${(TYPE_META[previewResource.type] || TYPE_META.description).badgeCls}`}>
                    <i className={`ph-bold ${(TYPE_META[previewResource.type] || TYPE_META.description).icon}`}></i>
                    {(TYPE_META[previewResource.type] || TYPE_META.description).label}
                  </span>
                  {previewResource.type === 'description' && SUBTYPE_META[previewResource.subtype] && (
                    <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                      {SUBTYPE_META[previewResource.subtype].label}
                    </span>
                  )}
                  {previewResource.type === 'encounter' && DIFFICULTY_META[previewResource.difficulty] && (
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${DIFFICULTY_META[previewResource.difficulty].cls}`}>
                      {DIFFICULTY_META[previewResource.difficulty].label}
                    </span>
                  )}
                </div>
                <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e] mt-1">
                  {previewResource.title || 'Sin título'}
                </h3>
                {previewResource.role && (
                  <p className="text-xs font-semibold text-[#4a1c6b]">{previewResource.role}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewResourceId(null)}
                className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
              >
                <i className="ph-bold ph-x text-lg"></i>
              </button>
            </div>

            {onUpdateResource && (
              <ResourceShareBar
                module={module}
                resource={previewResource}
                sessionActive={sessionActive}
                sessionId={sessionId}
                sessionPlayerUrls={sessionPlayerUrls}
                sessionSharedResources={sessionSharedResources}
                onUpdateResource={onUpdateResource}
              />
            )}

            {previewResource.type === 'encounter' && (previewResource.enemies || []).length > 0 && (
              <div className="p-3 rounded-lg bg-[#f0e6cc]/70 border border-[#7a1c1c]/25">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1.5">
                  Enemigos del encuentro
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {previewResource.enemies.map(e => (
                    <span
                      key={e.id}
                      className="text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded px-2 py-0.5 text-[#2c1a0e]"
                    >
                      <strong>{e.count || 1}x</strong> {e.name || 'Enemigo'}
                      {(e.hp || e.ac) && (
                        <span className="text-[10px] text-[#6b4c2a] ml-1">
                          ({[e.hp ? `PV ${e.hp}` : '', e.ac ? `CA ${e.ac}` : ''].filter(Boolean).join(', ')})
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(previewLocalSrc || previewResource.imageUrl) && (
              <img
                src={previewLocalSrc || previewResource.imageUrl}
                alt={previewResource.title || 'Recurso'}
                className="w-full max-h-96 object-contain rounded-lg border border-[#8b6914]/30 bg-[#1a120b]/10"
              />
            )}

            {previewResource.content && (
              <div
                className={`p-3 rounded-lg text-xs text-[#2c1a0e] whitespace-pre-wrap ${
                  previewResource.type === 'description'
                    ? 'bg-[#f5ead4] border-l-4 border-[#8b6914] italic'
                    : 'bg-white/70 border border-[#8b6914]/20'
                }`}
              >
                {previewResource.content}
              </div>
            )}

            {previewResource.dialogue && (
              <div className="p-3 rounded-lg bg-[#f5ead4]/70 border border-[#4a1c6b]/25 text-xs text-[#2c1a0e] italic whitespace-pre-wrap">
                <div className="text-[9px] uppercase font-bold text-[#4a1c6b] not-italic mb-1">
                  Diálogos / Frases clave
                </div>
                {previewResource.dialogue}
              </div>
            )}

            {previewResource.dmNotes && (
              <div className="p-3 rounded-lg bg-[#7a1c1c]/5 border border-[#7a1c1c]/25 text-xs text-[#2c1a0e] whitespace-pre-wrap">
                <div className="text-[9px] uppercase font-bold text-[#7a1c1c] mb-1">
                  <i className="ph-bold ph-lock-simple mr-1"></i> Notas privadas del DM
                </div>
                {previewResource.dmNotes}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

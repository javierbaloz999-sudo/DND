import { useState } from 'react';
import { getLocalImage, compressDataUrlForShare } from '../../utils/moduleImageStore.js';
import {
  shareResourceToSession,
  unshareResourceFromSession,
} from '../../firebase/sessionService.js';

/**
 * Builds the player-safe payload to write to Firestore.
 * Intentionally omits private DM notes (`dmNotes`) and encounter enemy stats.
 */
export async function buildSharedResourcePayload(module, resource, sharedPlayerIds, activeCreatureIdsSet) {
  const players = module.players || [];
  const selectedIds = new Set(sharedPlayerIds || []);

  const targetCreatureIds = players
    .filter(p => selectedIds.has(p.id) && p.combatCreatureId)
    .map(p => p.combatCreatureId)
    .filter(cid => !activeCreatureIdsSet || activeCreatureIdsSet.has(cid));

  let imageSrc = resource.imageUrl || '';
  if (resource.localImageId) {
    const localImg = await getLocalImage(resource.localImageId);
    if (localImg?.dataUrl) {
      // Optimize ONLY the copy sent to Firestore so full-res originals stay intact locally
      imageSrc = await compressDataUrlForShare(localImg.dataUrl);
    }
  }

  return {
    id: resource.id,
    moduleId: module.id,
    moduleName: module.name || 'Módulo',
    type: resource.type || 'description',
    subtype: resource.subtype || '',
    title: resource.title || 'Sin título',
    content: resource.content || '',
    role: resource.role || '',
    dialogue: resource.dialogue || '',
    imageSrc,
    mapConfig: resource.mapConfig || null,
    targetCreatureIds,
    sharedAt: Date.now(),
  };
}

export default function ResourceShareBar({
  module,
  resource,
  sessionActive,
  sessionId,
  sessionPlayerUrls = {},
  onUpdateResource,
}) {
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'err', text: string }

  const players = module.players || [];
  const sharedWith = resource.sharedWith || [];
  const activeSessionCreatureIds = new Set(Object.keys(sessionPlayerUrls || {}));

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback(prev => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const syncNow = async (nextSharedIds) => {
    if (!sessionActive || !sessionId) return;
    setSending(true);
    try {
      const payload = await buildSharedResourcePayload(
        module,
        resource,
        nextSharedIds,
        activeSessionCreatureIds
      );

      if (payload.targetCreatureIds.length === 0) {
        await unshareResourceFromSession(sessionId, resource.id);
        showFeedback('ok', 'Quitado de los celulares de esta sesión.');
      } else {
        await shareResourceToSession(sessionId, payload);
        const n = payload.targetCreatureIds.length;
        showFeedback('ok', `Enviado a ${n} ${n === 1 ? 'celular' : 'celulares'}.`);
      }
    } catch (err) {
      console.error('[share] error syncing resource:', err);
      showFeedback('err', 'Error al sincronizar con Firebase. Revisa tu conexión.');
    } finally {
      setSending(false);
    }
  };

  const togglePlayer = (playerId) => {
    const exists = sharedWith.includes(playerId);
    const next = exists
      ? sharedWith.filter(id => id !== playerId)
      : [...sharedWith, playerId];
    onUpdateResource(module.id, resource.id, { sharedWith: next });
  };

  const selectAll = () => {
    const allIds = players.map(p => p.id);
    onUpdateResource(module.id, resource.id, { sharedWith: allIds });
  };

  const clearAll = async () => {
    onUpdateResource(module.id, resource.id, { sharedWith: [] });
    if (sessionActive && sessionId) {
      await syncNow([]);
    }
  };

  const linkedSelectedCount = players.filter(
    p => sharedWith.includes(p.id) && p.combatCreatureId && activeSessionCreatureIds.has(p.combatCreatureId)
  ).length;

  return (
    <div className="bg-[#1a3a6b]/8 border border-[#1a3a6b]/25 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-device-mobile text-[#1a3a6b] text-sm"></i>
          <span className="text-[10px] uppercase font-bold text-[#1a3a6b] tracking-wider">
            Compartir a celulares
          </span>
          {sessionActive ? (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/30">
              Sesión en vivo
            </span>
          ) : (
            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
              Sin sesión online activa
            </span>
          )}
        </div>

        {players.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={selectAll}
              className="text-[10px] font-bold text-[#1a3a6b] hover:underline"
            >
              Todos
            </button>
            <span className="text-[#8b6914]/40">|</span>
            <button
              type="button"
              onClick={clearAll}
              className="text-[10px] font-bold text-[#7a1c1c] hover:underline"
            >
              Ninguno
            </button>
          </div>
        )}
      </div>

      {players.length === 0 ? (
        <p className="text-[11px] text-[#6b4c2a] italic">
          Asigna personajes en la subpestaña <strong>Jugadores</strong> para elegir quién puede ver este recurso en su celular.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {players.map(p => {
              const isSelected = sharedWith.includes(p.id);
              const isInLiveSession = Boolean(
                sessionActive && p.combatCreatureId && activeSessionCreatureIds.has(p.combatCreatureId)
              );
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlayer(p.id)}
                  className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                  }`}
                  title={
                    isInLiveSession
                      ? 'Conectado en la sesión online actual'
                      : sessionActive
                      ? 'Este personaje no fue incluido al iniciar la sesión online actual'
                      : 'Se enviará al iniciar una sesión online'
                  }
                >
                  <i className={`ph-bold ${isSelected ? 'ph-check-square' : 'ph-square'} text-xs`}></i>
                  <span className="font-semibold">
                    {p.playerName ? `${p.name} (${p.playerName})` : p.name}
                  </span>
                  {isInLiveSession && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5aaa5a]" title="En sesión online" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-[#6b4c2a]">
              {!sessionActive
                ? 'Inicia la Sesión Online en Combate para enviarlo a sus celulares.'
                : linkedSelectedCount > 0
                ? `Listo para enviar a ${linkedSelectedCount} ${linkedSelectedCount === 1 ? 'jugador conectado' : 'jugadores conectados'} (las notas secretas nunca se envían).`
                : 'Selecciona al menos un jugador incluido en la sesión online actual.'}
            </span>

            {sessionActive && (
              <button
                type="button"
                disabled={sending}
                onClick={() => syncNow(sharedWith)}
                className="text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#134520] disabled:opacity-50 text-[#faf4e8] px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              >
                <i className={`ph-bold ${sending ? 'ph-spinner animate-spin' : 'ph-paper-plane-tilt'} text-xs`}></i>
                <span>
                  {sending
                    ? 'Enviando...'
                    : sharedWith.length === 0
                    ? 'Quitar de celulares'
                    : 'Enviar / Actualizar'}
                </span>
              </button>
            )}
          </div>
        </>
      )}

      {feedback && (
        <div
          className={`text-[11px] font-semibold flex items-center gap-1 ${
            feedback.type === 'ok' ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'
          }`}
        >
          <i className={`ph-bold ${feedback.type === 'ok' ? 'ph-check-circle' : 'ph-warning-circle'}`}></i>
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}

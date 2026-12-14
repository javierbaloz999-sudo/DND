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
      imageSrc = await compressDataUrlForShare(localImg.dataUrl, { maxDimension: 1200, maxBytes: 180 * 1024 });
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
  sessionSharedResources = {},
  onUpdateResource,
}) {
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'ok' | 'err', text: string }

  const players = module.players || [];
  const sharedWith = resource.sharedWith || [];
  const activeSessionCreatureIds = new Set(Object.keys(sessionPlayerUrls || {}));

  // Real-time live state from Firestore for this resource
  const liveDoc = sessionActive ? (sessionSharedResources?.[resource.id] || null) : null;
  const liveTargetSet = new Set(liveDoc?.targetCreatureIds || []);

  const selectedLiveCreatureIds = players
    .filter(p => sharedWith.includes(p.id) && p.combatCreatureId && activeSessionCreatureIds.has(p.combatCreatureId))
    .map(p => p.combatCreatureId);

  const recipientsChanged = Boolean(sessionActive) && (
    liveTargetSet.size !== selectedLiveCreatureIds.length ||
    selectedLiveCreatureIds.some(cid => !liveTargetSet.has(cid))
  );

  const contentChanged = Boolean(liveDoc) && (
    (liveDoc.title || '') !== (resource.title || 'Sin título') ||
    (liveDoc.content || '') !== (resource.content || '') ||
    (liveDoc.role || '') !== (resource.role || '') ||
    (liveDoc.dialogue || '') !== (resource.dialogue || '') ||
    (liveDoc.type || 'description') !== (resource.type || 'description') ||
    (resource.updatedAt || 0) > (liveDoc.sharedAt || 0)
  );

  const isLive = Boolean(liveDoc && liveTargetSet.size > 0);
  const hasPendingChanges = isLive
    ? (recipientsChanged || contentChanged)
    : selectedLiveCreatureIds.length > 0;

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
      const msg = err?.code === 'invalid-argument'
        ? 'La sesión alcanzó el límite de tamaño de imágenes compartidas. Quita algún mapa anterior e intenta de nuevo.'
        : 'Error al sincronizar con Firebase. Revisa tu conexión.';
      showFeedback('err', msg);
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

  const clearAll = () => {
    onUpdateResource(module.id, resource.id, { sharedWith: [] });
  };

  // Status badge computation
  let statusBadge;
  if (!sessionActive) {
    statusBadge = (
      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
        Sin sesión online activa
      </span>
    );
  } else if (isLive && !hasPendingChanges) {
    statusBadge = (
      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35 flex items-center gap-1">
        <i className="ph-bold ph-check-circle text-[10px]"></i>
        Ya enviado ({liveTargetSet.size} {liveTargetSet.size === 1 ? 'en celular' : 'en celulares'})
      </span>
    );
  } else if (isLive && hasPendingChanges) {
    statusBadge = (
      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#b45309]/15 text-[#92400e] border border-[#b45309]/40 flex items-center gap-1">
        <i className="ph-bold ph-clock-countdown text-[10px]"></i>
        Cambios pendientes de enviar
      </span>
    );
  } else if (selectedLiveCreatureIds.length > 0) {
    statusBadge = (
      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#b45309]/15 text-[#92400e] border border-[#b45309]/40 flex items-center gap-1">
        <i className="ph-bold ph-paper-plane-right text-[10px]"></i>
        Pendiente de enviar
      </span>
    );
  } else {
    statusBadge = (
      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
        No enviado
      </span>
    );
  }

  // Action button label and style
  let actionLabel = 'Enviar a celulares';
  let actionCls = 'bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8]';
  if (sending) {
    actionLabel = 'Enviando...';
  } else if (isLive && selectedLiveCreatureIds.length === 0) {
    actionLabel = 'Quitar de celulares';
    actionCls = 'bg-[#7a1c1c] hover:bg-[#5e1414] text-[#faf4e8]';
  } else if (isLive && hasPendingChanges) {
    actionLabel = 'Actualizar en celulares';
    actionCls = 'bg-[#b45309] hover:bg-[#92400e] text-[#faf4e8]';
  } else if (isLive) {
    actionLabel = 'Reenviar / Actualizar';
    actionCls = 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#1a5c2a] border border-[#1a5c2a]/40';
  }

  return (
    <div className="bg-[#1a3a6b]/8 border border-[#1a3a6b]/25 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <i className="ph-bold ph-device-mobile text-[#1a3a6b] text-sm"></i>
          <span className="text-[10px] uppercase font-bold text-[#1a3a6b] tracking-wider">
            Compartir a celulares
          </span>
          {statusBadge}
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
              const hasItLive = Boolean(
                isInLiveSession && p.combatCreatureId && liveTargetSet.has(p.combatCreatureId)
              );

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => togglePlayer(p.id)}
                  className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                      : hasItLive
                      ? 'bg-[#7a1c1c]/10 text-[#7a1c1c] border-[#7a1c1c]/35 hover:bg-[#7a1c1c]/15'
                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                  }`}
                  title={
                    hasItLive && isSelected
                      ? 'Este jugador ya ve este recurso en su celular'
                      : hasItLive && !isSelected
                      ? 'Desmarcado: se quitará de su celular al pulsar Actualizar'
                      : isInLiveSession
                      ? 'Conectado en la sesión online (pulsa Enviar para compartirlo)'
                      : sessionActive
                      ? 'Este personaje no fue incluido al iniciar la sesión online actual'
                      : 'Se enviará al iniciar una sesión online'
                  }
                >
                  <i className={`ph-bold ${isSelected ? 'ph-check-square' : 'ph-square'} text-xs`}></i>
                  <span className="font-semibold">
                    {p.playerName ? `${p.name} (${p.playerName})` : p.name}
                  </span>
                  {hasItLive && isSelected && (
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#5aaa5a]/25 text-[#b7f5b7]">
                      En celular
                    </span>
                  )}
                  {hasItLive && !isSelected && (
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#7a1c1c]/20 text-[#7a1c1c]">
                      Se quitará
                    </span>
                  )}
                  {!hasItLive && isInLiveSession && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5aaa5a]" title="Conectado en sesión online" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-[#6b4c2a]">
              {!sessionActive
                ? 'Inicia la Sesión Online en Ajustes para enviarlo a sus celulares.'
                : isLive && !hasPendingChanges
                ? 'Sincronizado con los celulares marcados (las notas secretas nunca se envían).'
                : selectedLiveCreatureIds.length > 0
                ? `Pulsa "${actionLabel}" para aplicarlo a ${selectedLiveCreatureIds.length} ${selectedLiveCreatureIds.length === 1 ? 'jugador conectado' : 'jugadores conectados'}.`
                : isLive
                ? 'Pulsa "Quitar de celulares" para retirar este recurso de la pantalla de los jugadores.'
                : 'Marca a uno o más jugadores y pulsa enviar (las notas secretas nunca se envían).'}
            </span>

            {sessionActive && (selectedLiveCreatureIds.length > 0 || isLive) && (
              <button
                type="button"
                disabled={sending}
                onClick={() => syncNow(sharedWith)}
                className={`text-[11px] font-bold disabled:opacity-50 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm ${actionCls}`}
              >
                <i className={`ph-bold ${sending ? 'ph-spinner animate-spin' : 'ph-paper-plane-tilt'} text-xs`}></i>
                <span>{actionLabel}</span>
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

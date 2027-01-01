import { useState, useEffect } from 'react';
import { getTypeIcon } from '../utils/index.jsx';
import StartSessionModal from './StartSessionModal.jsx';

export default function SessionSharePanel({
  creatures,
  active,
  playerUrls,    // { creatureId: fullUrl }
  permissions,   // { creatureId: canEdit bool }
  syncing,
  onStartSession,
  onStopSession,
  onSetPermission,
  onAddPlayerToSession = null,
}) {
  const [open,        setOpen]        = useState(Boolean(active));
  const [showModal,   setShowModal]   = useState(false);
  const [copiedId,    setCopiedId]    = useState(null);
  const [confirmStop, setConfirmStop] = useState(false);

  // Auto-open panel when a session starts or resumes so links & "Terminar Sesión" are visible
  useEffect(() => {
    if (active) setOpen(true);
    else setConfirmStop(false);
  }, [active]);

  const playerCreatures = (creatures || []).filter(c => c.type === 'player' && playerUrls?.[c.id]);
  const unjoinedPlayers = (creatures || []).filter(c => c.type === 'player' && !playerUrls?.[c.id]);

  const copyLink = async (creatureId) => {
    const url = playerUrls[creatureId];
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(creatureId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      const el = document.createElement('input');
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedId(creatureId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <>
      {showModal && (
        <StartSessionModal
          creatures={creatures}
          onStart={onStartSession}
          onClose={() => setShowModal(false)}
        />
      )}

      <div className="sidebar-panel rounded-xl overflow-hidden">
        <div className="sidebar-panel-header px-4 py-3 flex items-center justify-between">
          <div className="sidebar-chapter-heading">
            <i className={`ph-bold ph-wifi-high text-base flex-shrink-0 ${active ? 'text-[#3d7a3d]' : 'text-[#6b4c2a]'}`}></i>
            Sesión Online
            {active && (
              <span className="ml-2 inline-flex items-center gap-1 text-[10px] bg-[#1a3a1a] text-[#5aaa5a] border border-[#3d7a3d]/50 px-1.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#5aaa5a] animate-pulse"></span>
                EN VIVO
              </span>
            )}
            {syncing && (
              <i className="ph-bold ph-circle-notch text-[#8b6914] text-xs animate-spin ml-1"></i>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
            title={open ? 'Ocultar sesión' : 'Mostrar sesión'}
          >
            <i className={`ph-bold ${open ? 'ph-caret-up' : 'ph-caret-down'} text-sm`}></i>
          </button>
        </div>

        {open && (
          <div className="p-3 flex flex-col gap-3">
            {!active ? (
              /* ── Not active ── */
              <div className="flex flex-col gap-2">
                <p className="text-[#8b6914] text-xs leading-relaxed">
                  Comparte tu sesión con los jugadores. Cada uno recibirá un enlace único a su hoja de personaje.
                </p>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="util-btn"
                  style={{ background: 'linear-gradient(135deg, #1a3a1a, #0f2410)', borderColor: '#3d7a3d55', color: '#7acc7a' }}
                >
                  <i className="ph-bold ph-wifi-high text-base"></i>
                  Iniciar Sesión
                </button>
              </div>
            ) : (
              /* ── Active ── */
              <div className="flex flex-col gap-3">
                {playerCreatures.length === 0 ? (
                  <p className="text-[#8b6914] text-xs italic">No hay jugadores compartidos.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {playerCreatures.map(c => {
                      const canEdit = Boolean(permissions[c.id]);
                      const copied  = copiedId === c.id;
                      return (
                        <div key={c.id} className="flex flex-col gap-1.5 bg-[#0f0802] border border-[#3d3010]/50 rounded-lg p-2">
                          {/* Name + edit permission toggle */}
                          <div className="flex items-center gap-2">
                            <span className="flex-shrink-0 text-base leading-none">
                              {getTypeIcon(c.type, c.characterClass)}
                            </span>
                            <span className="text-[#c8a96e] text-sm font-medium flex-1 truncate">{c.name}</span>
                            {onSetPermission && (
                              <button
                                type="button"
                                onClick={() => onSetPermission(c.id, !canEdit)}
                                title={canEdit ? 'El jugador puede editar su hoja (clic para cambiar a solo lectura)' : 'Solo lectura (clic para permitir editar su hoja)'}
                                className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border transition-colors flex-shrink-0 ${
                                  canEdit
                                    ? 'bg-[#1a3a1a] text-[#7acc7a] border-[#3d7a3d]/60 hover:bg-[#244e24]'
                                    : 'bg-[#2a1d10] text-[#a08060] border-[#6b4c2a]/40 hover:text-[#c8a96e]'
                                }`}
                              >
                                <i className={`ph-bold ${canEdit ? 'ph-pencil-simple' : 'ph-eye'} text-[10px]`}></i>
                                {canEdit ? 'Edita' : 'Lectura'}
                              </button>
                            )}
                          </div>

                          {/* Controls row */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => copyLink(c.id)}
                              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                                copied
                                  ? 'bg-[#1a3a1a] text-[#5aaa5a] border border-[#3d7a3d]/50'
                                  : 'bg-[#1a1a3a] text-[#5a7acc] border border-[#3d5a7a]/50 hover:bg-[#1a1a4a]'
                              }`}
                            >
                              <i className={`ph-bold ${copied ? 'ph-check' : 'ph-copy'} text-xs`}></i>
                              {copied ? 'Copiado' : 'Copiar enlace'}
                            </button>
                            <button
                              type="button"
                              onClick={() => window.open(
                                playerUrls[c.id],
                                `popup-${c.id}`,
                                'width=400,height=700,resizable=yes,scrollbars=yes'
                              )}
                              className="flex-shrink-0 flex items-center justify-center w-7 h-7 rounded text-[#6b4c2a] bg-[#0f0802] border border-[#3d3010]/50 hover:border-[#8b6914]/60 hover:text-[#c8a96e] transition-colors"
                              title="Abrir en ventana flotante"
                            >
                              <i className="ph-bold ph-arrow-square-out text-xs"></i>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Late-joining players not yet in the active session */}
                {onAddPlayerToSession && unjoinedPlayers.length > 0 && (
                  <div className="rounded-lg bg-[#1a120a]/80 border border-[#8b6914]/35 p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#a08060]">
                      Añadir a la sesión en vivo
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {unjoinedPlayers.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onAddPlayerToSession(p.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-[#1a3a1a] hover:bg-[#244e24] text-[#86efac] border border-[#3d7a3d]/60 transition-colors"
                          title={`Generar enlace en vivo para ${p.name}`}
                        >
                          <i className="ph-bold ph-plus text-[10px]"></i>
                          <span>{p.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Terminar Sesión with inline confirmation */}
                {confirmStop ? (
                  <div className="rounded-lg bg-[#7a1c1c]/15 border border-[#7a1c1c]/45 p-2 flex flex-col gap-2">
                    <p className="text-[11px] font-bold text-[#7a1c1c] leading-snug">
                      ¿Terminar la sesión? Los jugadores verán el aviso de sesión cerrada.
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmStop(false)}
                        className="flex-1 py-1 text-[11px] font-bold rounded bg-[#e8d4a8] hover:bg-[#d8c290] text-[#3d2512]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => { setConfirmStop(false); onStopSession(); }}
                        className="flex-1 py-1 text-[11px] font-bold rounded bg-[#7a1c1c] hover:bg-[#5c1010] text-[#f2e0b6]"
                      >
                        Sí, terminar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmStop(true)}
                    className="util-btn util-btn-clear"
                  >
                    <i className="ph-bold ph-wifi-slash text-base"></i>
                    Terminar Sesión
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

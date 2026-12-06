import { useState } from 'react';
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
}) {
  const [open,        setOpen]        = useState(false);
  const [showModal,   setShowModal]   = useState(false);
  const [copiedId,    setCopiedId]    = useState(null);

  const playerCreatures = (creatures || []).filter(c => c.type === 'player' && playerUrls?.[c.id]);

  const copyLink = async (creatureId) => {
    const url = playerUrls[creatureId];
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(creatureId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback: create a temp input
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

  const handleStop = () => {
    if (!window.confirm('¿Detener la sesión? Los jugadores verán un mensaje de sesión terminada.')) return;
    onStopSession();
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
                {/* Per-player rows */}
                {playerCreatures.length === 0 ? (
                  <p className="text-[#8b6914] text-xs italic">No hay jugadores compartidos.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {playerCreatures.map(c => {
                      const canEdit = permissions[c.id] ?? false;
                      const copied  = copiedId === c.id;
                      return (
                        <div key={c.id} className="flex flex-col gap-1.5 bg-[#0f0802] border border-[#3d3010]/50 rounded-lg p-2">
                          {/* Name row */}
                          <div className="flex items-center gap-2">
                            <span className="flex-shrink-0 text-base leading-none">
                              {getTypeIcon(c.type, c.characterClass)}
                            </span>
                            <span className="text-[#c8a96e] text-sm font-medium flex-1 truncate">{c.name}</span>
                          </div>

                          {/* Controls row */}
                          <div className="flex items-center gap-2">
                            {/* Copy link button */}
                            <button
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
                            {/* Pop-out button */}
                            <button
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

                {/* Stop session */}
                <button
                  onClick={handleStop}
                  className="util-btn util-btn-clear"
                >
                  <i className="ph-bold ph-wifi-slash text-base"></i>
                  Detener Sesión
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

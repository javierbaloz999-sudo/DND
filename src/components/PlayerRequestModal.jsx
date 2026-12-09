import { useState, useMemo } from 'react';
import spellsData from '../data/spells.json';

const KIND_META = {
  item:   { label: 'Objeto',   icon: 'ph-backpack',   color: 'text-[#7a3c10]', bg: 'bg-[#8b6914]/12 border-[#8b6914]/35' },
  spell:  { label: 'Hechizo',  icon: 'ph-magic-wand', color: 'text-[#4a1c6b]', bg: 'bg-[#4a1c6b]/12 border-[#4a1c6b]/35' },
  rest:   { label: 'Descanso', icon: 'ph-moon',       color: 'text-[#1a3a6b]', bg: 'bg-[#1a3a6b]/12 border-[#1a3a6b]/35' },
  custom: { label: 'Otro',     icon: 'ph-chat-text',  color: 'text-[#5c3317]', bg: 'bg-[#5c3317]/10 border-[#8b6914]/35' },
};

const ALL_SPELL_NAMES = Array.isArray(spellsData)
  ? spellsData.map(s => s.name).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))
  : Object.keys(spellsData || {}).sort((a, b) => a.localeCompare(b, 'es'));

// ─────────────────────────────────────────────────────────────────────────────
// PlayerRequestModal (Player Side)
// Allows a player to request an item, spell, rest, or custom sheet change
// from the DM without directly editing restricted fields.
// ─────────────────────────────────────────────────────────────────────────────
export function PlayerRequestModal({
  initialKind = 'item',
  initialData = {},
  myRequests = [],
  onSubmit,
  onCancelRequest,
  onClose,
}) {
  const [kind, setKind] = useState(initialKind || 'item');
  const [itemName, setItemName] = useState(initialData.name || '');
  const [itemQty, setItemQty] = useState(initialData.quantity || 1);
  const [itemDesc, setItemDesc] = useState(initialData.description || '');
  const [spellName, setSpellName] = useState(initialData.spellName || '');
  const [restType, setRestType] = useState(initialData.restType || 'short');
  const [customTitle, setCustomTitle] = useState(initialData.title || '');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const spellSuggestions = useMemo(() => {
    const q = spellName.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return ALL_SPELL_NAMES.filter(n => n.toLowerCase().includes(q)).slice(0, 6);
  }, [spellName]);

  const canSend = useMemo(() => {
    if (kind === 'item') return Boolean(itemName.trim());
    if (kind === 'spell') return Boolean(spellName.trim());
    if (kind === 'rest') return true;
    return Boolean(customTitle.trim());
  }, [kind, itemName, spellName, customTitle]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSend || sending) return;
    setSending(true);
    try {
      let title = '';
      let payload = {};
      if (kind === 'item') {
        const qty = Math.max(1, parseInt(itemQty, 10) || 1);
        title = qty > 1 ? `${itemName.trim()} (×${qty})` : itemName.trim();
        payload = { name: itemName.trim(), quantity: qty, description: itemDesc.trim() };
      } else if (kind === 'spell') {
        title = spellName.trim();
        payload = { spellName: spellName.trim() };
      } else if (kind === 'rest') {
        title = restType === 'long' ? 'Descanso Largo' : 'Descanso Corto';
        payload = { restType };
      } else {
        title = customTitle.trim();
        payload = { text: customTitle.trim() };
      }
      await onSubmit({ kind, title, payload, note: note.trim() });
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#f2e8d5] border-2 border-[#8b6914]/65 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#3d2512] text-[#f2e0b6] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-hand-waving text-[#d4a84b] text-base"></i>
            <h3 className="font-cinzel font-bold text-sm">Solicitar permiso al DM</h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#d4aa70] hover:text-white p-1">
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3 overflow-y-auto custom-scrollbar">
          {/* Kind selector */}
          <div className="grid grid-cols-4 gap-1.5">
            {Object.entries(KIND_META).map(([k, meta]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[10.5px] font-bold transition-all ${
                  kind === k
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                    : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                }`}
              >
                <i className={`ph-bold ${meta.icon} text-sm`}></i>
                <span>{meta.label}</span>
              </button>
            ))}
          </div>

          {kind === 'item' && (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] font-bold uppercase text-[#6b4c2a] mb-1">Objeto / Munición</label>
                  <input
                    type="text"
                    value={itemName}
                    onChange={e => setItemName(e.target.value)}
                    placeholder="ej. Flecha de fuego, Poción de curación..."
                    autoFocus
                    className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                  />
                </div>
                <div className="w-20">
                  <label className="block text-[10px] font-bold uppercase text-[#6b4c2a] mb-1">Cant.</label>
                  <input
                    type="number"
                    min="1"
                    max="999"
                    value={itemQty}
                    onChange={e => setItemQty(e.target.value)}
                    className="w-full text-center bg-white border border-[#8b6914]/45 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#6b4c2a] mb-1">Efecto / descripción (opcional)</label>
                <input
                  type="text"
                  value={itemDesc}
                  onChange={e => setItemDesc(e.target.value)}
                  placeholder="ej. +1d4 daño de fuego, cura 2d4+2..."
                  className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
                />
              </div>
            </div>
          )}

          {kind === 'spell' && (
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase text-[#6b4c2a]">Nombre del hechizo</label>
              <input
                type="text"
                value={spellName}
                onChange={e => setSpellName(e.target.value)}
                placeholder="Escribe para buscar (ej. Marca del cazador)..."
                autoFocus
                className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#4a1c6b]"
              />
              {spellSuggestions.length > 0 && !spellSuggestions.includes(spellName.trim()) && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {spellSuggestions.map(name => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setSpellName(name)}
                      className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#4a1c6b]/10 hover:bg-[#4a1c6b] text-[#4a1c6b] hover:text-[#f2e0b6] border border-[#4a1c6b]/30 transition-colors"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {kind === 'rest' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRestType('short')}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  restType === 'short'
                    ? 'bg-[#1a3a6b] text-[#f2e0b6] border-[#1a3a6b]'
                    : 'bg-[#faf4e8] text-[#1a3a6b] border-[#1a3a6b]/35 hover:bg-[#1a3a6b]/10'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <i className="ph-bold ph-moon"></i>
                  Descanso Corto
                </div>
                <p className="text-[10px] opacity-80 mt-0.5">Recarga recursos de descanso corto.</p>
              </button>
              <button
                type="button"
                onClick={() => setRestType('long')}
                className={`p-2.5 rounded-lg border text-left transition-all ${
                  restType === 'long'
                    ? 'bg-[#4a1c6b] text-[#f2e0b6] border-[#4a1c6b]'
                    : 'bg-[#faf4e8] text-[#4a1c6b] border-[#4a1c6b]/35 hover:bg-[#4a1c6b]/10'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <i className="ph-bold ph-sun"></i>
                  Descanso Largo
                </div>
                <p className="text-[10px] opacity-80 mt-0.5">Recarga todos los espacios y recursos.</p>
              </button>
            </div>
          )}

          {kind === 'custom' && (
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#6b4c2a] mb-1">¿Qué necesitas del DM?</label>
              <input
                type="text"
                value={customTitle}
                onChange={e => setCustomTitle(e.target.value)}
                placeholder="ej. Recibí 15 po de botín, subir a nivel 5, añadir arma..."
                autoFocus
                className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
              />
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase text-[#6b4c2a] mb-1">Nota para el DM (opcional)</label>
            <input
              type="text"
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Contexto breve..."
              className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#6b4c2a] bg-[#e8d4a8] hover:bg-[#d8c290] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSend || sending}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] disabled:opacity-40 transition-colors"
            >
              <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
              {sending ? 'Enviando…' : 'Enviar solicitud'}
            </button>
          </div>

          {/* Recent player requests */}
          {myRequests.length > 0 && (
            <div className="pt-3 border-t border-[#8b6914]/25 space-y-1.5">
              <div className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                Mis solicitudes recientes
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto custom-scrollbar">
                {myRequests.slice(0, 6).map(req => {
                  const meta = KIND_META[req.kind] || KIND_META.custom;
                  return (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/25 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <i className={`ph-bold ${meta.icon} ${meta.color} text-xs flex-shrink-0`}></i>
                        <span className="font-bold text-[#2c1a0e] truncate">{req.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {req.status === 'pending' && (
                          <>
                            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#8b6914]/15 text-[#7a3c10]">
                              Pendiente
                            </span>
                            {onCancelRequest && (
                              <button
                                type="button"
                                onClick={() => onCancelRequest(req.id)}
                                title="Cancelar solicitud"
                                className="text-[#8a6d50] hover:text-[#7a1c1c]"
                              >
                                <i className="ph-bold ph-x text-xs"></i>
                              </button>
                            )}
                          </>
                        )}
                        {req.status === 'approved' && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a]">
                            ✓ Aprobada
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#7a1c1c]/15 text-[#7a1c1c]">
                            ✕ Rechazada
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DMRequestsInboxModal (DM Side)
// Lists incoming player requests with 1-click Approve (auto-applies item,
// spell, or rest to the player's sheet + syncs to Firebase) or Reject.
// ─────────────────────────────────────────────────────────────────────────────
export function DMRequestsInboxModal({
  requests = [],
  onApprove,
  onReject,
  onDismiss,
  onClose,
}) {
  const pending = requests.filter(r => r.status === 'pending');
  const resolved = requests.filter(r => r.status !== 'pending');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl bg-[#f2e8d5] border-2 border-[#8b6914]/65 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#3d2512] text-[#f2e0b6] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-bell-ringing text-[#d4a84b] text-base"></i>
            <h3 className="font-cinzel font-bold text-sm">
              Solicitudes de Jugadores {pending.length > 0 ? `(${pending.length} pendientes)` : ''}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-[#d4aa70] hover:text-white p-1">
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto custom-scrollbar">
          {requests.length === 0 ? (
            <div className="text-center py-8 text-[#6b4c2a] space-y-1.5">
              <i className="ph-bold ph-check-circle text-3xl opacity-50"></i>
              <p className="text-xs font-bold">No hay solicitudes de jugadores todavía.</p>
              <p className="text-[11px] opacity-75">
                Cuando un jugador pida un objeto, hechizo o descanso desde su ficha, aparecerá aquí.
              </p>
            </div>
          ) : (
            <>
              {pending.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] uppercase font-bold text-[#7a3c10] tracking-wider">
                    Pendientes ({pending.length})
                  </div>
                  {pending.map(req => {
                    const meta = KIND_META[req.kind] || KIND_META.custom;
                    return (
                      <div
                        key={req.id}
                        className="rounded-xl bg-[#faf4e8] border border-[#8b6914]/45 p-3 shadow-sm space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`inline-flex items-center gap-1 text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border ${meta.bg} ${meta.color}`}>
                                <i className={`ph-bold ${meta.icon} text-[10px]`}></i>
                                {meta.label}
                              </span>
                              <span className="text-xs font-bold text-[#1a3a6b]">{req.creatureName}</span>
                            </div>
                            <div className="text-sm font-bold text-[#2c1a0e] mt-1">{req.title}</div>
                            {req.payload?.description && (
                              <div className="text-[11px] text-[#5c3317] mt-0.5">{req.payload.description}</div>
                            )}
                            {req.note && (
                              <div className="text-[11px] text-[#6b4c2a] italic mt-0.5">“{req.note}”</div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#8b6914]/20">
                          <button
                            type="button"
                            onClick={() => onReject(req)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#7a1c1c]/12 hover:bg-[#7a1c1c] text-[#7a1c1c] hover:text-[#f2e0b6] border border-[#7a1c1c]/35 transition-colors"
                          >
                            <i className="ph-bold ph-x text-xs"></i>
                            Rechazar
                          </button>
                          <button
                            type="button"
                            onClick={() => onApprove(req)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] shadow-sm transition-colors"
                          >
                            <i className="ph-bold ph-check text-xs"></i>
                            {req.kind === 'custom' ? 'Marcar aprobada' : 'Aprobar y aplicar'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {resolved.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                      Resueltas ({resolved.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => resolved.forEach(r => onDismiss(r.id))}
                      className="text-[10px] font-bold text-[#7a1c1c] hover:underline"
                    >
                      Limpiar historial
                    </button>
                  </div>
                  {resolved.map(req => {
                    const meta = KIND_META[req.kind] || KIND_META.custom;
                    return (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#e8dcc8]/60 border border-[#8b6914]/20 text-[11px] opacity-85"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <i className={`ph-bold ${meta.icon} ${meta.color} text-xs flex-shrink-0`}></i>
                          <span className="font-bold text-[#1a3a6b] flex-shrink-0">{req.creatureName}:</span>
                          <span className="text-[#2c1a0e] truncate">{req.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                            req.status === 'approved'
                              ? 'bg-[#1a5c2a]/15 text-[#1a5c2a]'
                              : 'bg-[#7a1c1c]/15 text-[#7a1c1c]'
                          }`}>
                            {req.status === 'approved' ? '✓ Aprobada' : '✕ Rechazada'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDismiss(req.id)}
                            className="text-[#8a6d50] hover:text-[#7a1c1c]"
                            title="Quitar"
                          >
                            <i className="ph-bold ph-x text-xs"></i>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

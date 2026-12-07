import { useState, useEffect, useMemo, useRef } from 'react';
import { generateId } from '../utils/index.jsx';

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

function normText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const EMPTY_SESSION = (sessionNumber) => ({
  id: generateId(),
  sessionNumber,
  date: today(),
  title: '',
  summary: '',
  keyEvents: [],
  dmNotes: '',
  playerCount: 4,
});

export default function SessionTracker() {
  const [sessions, setSessions] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dndTracker_Sessions') || '[]'); } catch { return []; }
  });
  const [selectedId, setSelectedId] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('dndTracker_Sessions') || '[]');
      return Array.isArray(saved) && saved.length > 0 ? saved[saved.length - 1].id : null;
    } catch {
      return null;
    }
  });
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem('dndTracker_Sessions', JSON.stringify(sessions));
    } catch (err) {
      console.error('Error guardando sesiones:', err);
    }
  }, [sessions]);

  useEffect(() => {
    setConfirmDelete(false);
    setCopiedFeedback(false);
  }, [selectedId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const selected = sessions.find(s => s.id === selectedId);

  const filteredSessions = useMemo(() => {
    const q = normText(search.trim());
    const ordered = sessions.slice().reverse();
    if (!q) return ordered;
    return ordered.filter(s => {
      const eventsText = (s.keyEvents || []).map(ev => ev.text || '').join(' ');
      return (
        normText(`#${s.sessionNumber}`).includes(q) ||
        normText(s.title).includes(q) ||
        normText(s.date).includes(q) ||
        normText(s.summary).includes(q) ||
        normText(eventsText).includes(q) ||
        normText(s.dmNotes).includes(q)
      );
    });
  }, [sessions, search]);

  const addSession = () => {
    const nextNum = (sessions.reduce((max, s) => Math.max(max, s.sessionNumber || 0), 0)) + 1;
    const s = EMPTY_SESSION(nextNum);
    setSessions(prev => [...prev, s]);
    setSelectedId(s.id);
    setSearch('');
  };

  const removeSession = (id) => {
    const remaining = sessions.filter(s => s.id !== id);
    setSessions(remaining);
    setConfirmDelete(false);
    if (selectedId === id) {
      setSelectedId(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
    }
  };

  const updateSession = (id, field, value) =>
    setSessions(prev => prev.map(s => s.id !== id ? s : { ...s, [field]: value }));

  const addEvent = (id) =>
    setSessions(prev => prev.map(s =>
      s.id !== id ? s : { ...s, keyEvents: [...(s.keyEvents || []), { id: generateId(), text: '' }] }
    ));

  const removeEvent = (id, evId) =>
    setSessions(prev => prev.map(s =>
      s.id !== id ? s : { ...s, keyEvents: (s.keyEvents || []).filter(e => e.id !== evId) }
    ));

  const updateEvent = (id, evId, text) =>
    setSessions(prev => prev.map(s =>
      s.id !== id ? s : { ...s, keyEvents: (s.keyEvents || []).map(e => e.id !== evId ? e : { ...e, text }) }
    ));

  const handleCopySummary = async () => {
    if (!selected) return;
    const title = selected.title?.trim() || `Sesión ${selected.sessionNumber}`;
    const lines = [
      `# Sesión #${selected.sessionNumber} — ${title}${selected.date ? ` (${selected.date})` : ''}`,
    ];
    if (selected.summary?.trim()) {
      lines.push('', selected.summary.trim());
    }
    const events = (selected.keyEvents || []).map(e => (e.text || '').trim()).filter(Boolean);
    if (events.length > 0) {
      lines.push('', '## Eventos clave', ...events.map(e => `- ${e}`));
    }
    const text = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedFeedback(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedFeedback(false), 2200);
    } catch (err) {
      console.error('No se pudo copiar el resumen:', err);
    }
  };

  return (
    <div className="flex-grow flex flex-col lg:flex-row overflow-hidden bg-[#f0e6cc]/40 rounded-xl border border-[#8b6914]/25">
      {/* Session list (left) */}
      <div className="lg:w-72 flex-shrink-0 border-b lg:border-b-0 lg:border-r border-[#8b6914]/20 flex flex-col bg-[#f0e6cc]/60 max-h-60 lg:max-h-none">
        <div className="flex items-center justify-between px-3 py-3 border-b border-[#8b6914]/20">
          <h3 className="font-cinzel font-bold text-sm text-[#2c1a0e] flex items-center gap-1.5">
            <i className="ph-bold ph-book-open text-[#8b6914]"></i>
            Sesiones
            <span className="text-[10px] font-sans font-bold px-1.5 py-0.2 rounded-full bg-[#e8d4a8] text-[#6b4c2a]">
              {sessions.length}
            </span>
          </h3>
          <button
            type="button"
            onClick={addSession}
            className="text-[10px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-2.5 py-1 rounded-lg hover:bg-[#0f2548] transition-colors flex items-center gap-1"
          >
            <i className="ph-bold ph-plus text-[10px]"></i> Nueva
          </button>
        </div>

        {/* Search sessions */}
        {sessions.length > 0 && (
          <div className="px-2.5 py-2 border-b border-[#8b6914]/15">
            <div className="relative">
              <i className="ph-bold ph-magnifying-glass absolute left-2 top-1/2 -translate-y-1/2 text-[#8b6914] text-[11px]"></i>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar en diario..."
                className="w-full bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-6 pr-6 py-1 text-[11px] text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#8b6914] hover:text-[#2c1a0e]"
                  title="Limpiar búsqueda"
                >
                  <i className="ph-bold ph-x text-[10px]"></i>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {sessions.length === 0 ? (
            <p className="text-[11px] text-[#8b6914] italic text-center py-6 px-3">Sin sesiones. Crea una nueva.</p>
          ) : filteredSessions.length === 0 ? (
            <p className="text-[11px] text-[#8b6914] italic text-center py-6 px-3">Sin resultados para &quot;{search}&quot;.</p>
          ) : (
            filteredSessions.map(s => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left px-3 py-2.5 border-b border-[#8b6914]/10 transition-colors ${
                  selectedId === s.id ? 'bg-[#e8d4a8] border-l-2 border-l-[#8b6914]' : 'hover:bg-[#e8d4a8]/50'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-1.5 py-0.5 rounded flex-shrink-0">
                    #{s.sessionNumber}
                  </span>
                  <span className="text-xs font-semibold text-[#2c1a0e] truncate flex-1">
                    {s.title || `Sesión ${s.sessionNumber}`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[9px] text-[#8b6914] mt-0.5">
                  <span>{s.date}</span>
                  {(s.keyEvents || []).length > 0 && (
                    <span>{(s.keyEvents || []).length} ev.</span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Detail (right) */}
      {selected ? (
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6">
          <div className="max-w-2xl mx-auto flex flex-col gap-4">
            {/* Header row */}
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-[10px] font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-2 py-0.5 rounded">
                    Sesión #{selected.sessionNumber}
                  </span>
                  <input
                    type="date"
                    value={selected.date}
                    onChange={e => updateSession(selected.id, 'date', e.target.value)}
                    className="text-[10px] bg-[#faf4e8] border border-[#8b6914]/30 rounded px-1.5 py-0.5 text-[#6b4c2a] focus:outline-none focus:border-[#8b6914]"
                  />
                  <label className="text-[10px] text-[#8b6914] flex items-center gap-1 ml-1">
                    <i className="ph-bold ph-users text-[10px]"></i>
                    <input
                      type="number" min="1" max="20"
                      value={selected.playerCount === '' ? '' : selected.playerCount}
                      onChange={e => {
                        const v = e.target.value;
                        updateSession(selected.id, 'playerCount', v === '' ? '' : Math.max(1, parseInt(v, 10) || 1));
                      }}
                      className="w-10 text-center bg-[#faf4e8] border border-[#8b6914]/30 rounded py-0.5 text-[10px] focus:outline-none"
                    /> jugadores
                  </label>
                </div>
                <input
                  type="text"
                  value={selected.title}
                  onChange={e => updateSession(selected.id, 'title', e.target.value)}
                  placeholder="Título de la sesión..."
                  className="font-cinzel font-bold text-lg bg-transparent border-b border-[#8b6914]/30 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] w-full pb-0.5"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0 mt-1">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  title="Copia título, resumen y eventos clave en Markdown (sin las notas privadas del DM)"
                  className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1.5 rounded-lg border transition-colors ${
                    copiedFeedback
                      ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a]'
                      : 'bg-[#e8d4a8] hover:bg-[#d8c290] text-[#3d2512] border-[#8b6914]/35'
                  }`}
                >
                  <i className={`ph-bold ${copiedFeedback ? 'ph-check' : 'ph-copy'} text-xs`}></i>
                  <span>{copiedFeedback ? '¡Copiado!' : 'Copiar resumen'}</span>
                </button>

                {confirmDelete ? (
                  <div className="flex items-center gap-1 bg-[#7a1c1c]/10 border border-[#7a1c1c]/35 rounded-lg px-1.5 py-1">
                    <span className="text-[10px] font-bold text-[#7a1c1c]">¿Borrar?</span>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#e8d4a8] text-[#5c3317] hover:bg-[#d8c290]"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSession(selected.id)}
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] text-[#f2e0b6] hover:bg-[#5c1010]"
                    >
                      Sí
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="p-1.5 text-[#a08060] hover:text-[#7a1c1c] hover:bg-[#7a1c1c]/10 rounded-lg transition-colors"
                    title="Eliminar sesión"
                  >
                    <i className="ph-bold ph-trash text-sm"></i>
                  </button>
                )}
              </div>
            </div>

            {/* Summary */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">Resumen</label>
              <textarea
                value={selected.summary}
                onChange={e => updateSession(selected.id, 'summary', e.target.value)}
                placeholder="¿Qué pasó en esta sesión?..."
                className="w-full min-h-[7rem] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded-lg p-2.5 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none resize-y custom-scrollbar"
              />
            </div>

            {/* Key events */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Eventos Clave</label>
                <button
                  type="button"
                  onClick={() => addEvent(selected.id)}
                  className="text-[10px] font-bold text-[#1a3a6b] hover:text-[#4a1c6b] flex items-center gap-1 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[10px]"></i> Añadir
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                {(selected.keyEvents || []).map(ev => (
                  <div key={ev.id} className="flex items-center gap-1.5">
                    <i className="ph-bold ph-caret-right text-[#8b6914] text-xs flex-shrink-0"></i>
                    <input
                      type="text"
                      value={ev.text}
                      onChange={e => updateEvent(selected.id, ev.id, e.target.value)}
                      placeholder="Evento importante..."
                      className="flex-1 bg-[#faf4e8]/80 border-b border-[#8b6914]/30 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none py-0.5 px-1 min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => removeEvent(selected.id, ev.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c] text-[10px] flex-shrink-0 p-0.5"
                      title="Quitar evento"
                    >
                      <i className="ph-bold ph-x text-[10px]"></i>
                    </button>
                  </div>
                ))}
                {(selected.keyEvents || []).length === 0 && (
                  <p className="text-[10px] text-[#a08060] italic">Sin eventos. Añade los momentos más importantes.</p>
                )}
              </div>
            </div>

            {/* DM Notes (private) */}
            <div className="bg-[#2c1a0e]/5 border border-[#2c1a0e]/15 rounded-lg p-3">
              <div className="flex items-center justify-between gap-1.5 mb-2">
                <div className="flex items-center gap-1.5">
                  <i className="ph-bold ph-lock text-[#3d2512] text-xs"></i>
                  <label className="text-[9px] uppercase font-bold text-[#3d2512] tracking-wider">Notas del DM (privadas)</label>
                </div>
                <span className="text-[9px] text-[#6b4c2a] italic">No se incluyen al copiar resumen</span>
              </div>
              <textarea
                value={selected.dmNotes}
                onChange={e => updateSession(selected.id, 'dmNotes', e.target.value)}
                placeholder="Planes, spoilers, mecánicas que solo el DM ve..."
                className="w-full min-h-[6rem] bg-[#2c1a0e]/5 border border-[#2c1a0e]/10 rounded-lg p-2.5 text-xs text-[#2c1a0e] focus:border-[#3d2512]/40 focus:outline-none resize-y custom-scrollbar"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-[#8b6914] p-6">
          <div className="text-center">
            <i className="ph-bold ph-book-open text-5xl mb-3 block opacity-30"></i>
            <p className="text-sm font-cinzel font-bold">Selecciona una sesión</p>
            <p className="text-xs mt-1 opacity-70">o crea una nueva con el botón &quot;Nueva&quot;</p>
          </div>
        </div>
      )}
    </div>
  );
}

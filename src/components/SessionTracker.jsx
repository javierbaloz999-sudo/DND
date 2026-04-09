import { useState, useEffect } from 'react';
import { generateId } from '../utils/index.jsx';

const today = () => new Date().toISOString().split('T')[0];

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
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    localStorage.setItem('dndTracker_Sessions', JSON.stringify(sessions));
  }, [sessions]);

  const selected = sessions.find(s => s.id === selectedId);

  const addSession = () => {
    const nextNum = (sessions.reduce((max, s) => Math.max(max, s.sessionNumber || 0), 0)) + 1;
    const s = EMPTY_SESSION(nextNum);
    setSessions(prev => [...prev, s]);
    setSelectedId(s.id);
  };

  const removeSession = (id) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    if (selectedId === id) setSelectedId(null);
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

  return (
    <div className="flex-grow flex flex-col lg:flex-row overflow-hidden">
      {/* Session list (left) */}
      <div className="lg:w-64 flex-shrink-0 border-r border-[#8b6914]/20 flex flex-col bg-[#f0e6cc]/50">
        <div className="flex items-center justify-between px-3 py-3 border-b border-[#8b6914]/20">
          <h3 className="font-cinzel font-bold text-sm text-[#2c1a0e]">Sesiones</h3>
          <button
            onClick={addSession}
            className="text-[9px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-2 py-1 rounded hover:bg-[#0f2548] transition-colors flex items-center gap-1"
          >
            <i className="ph-bold ph-plus text-[9px]"></i> Nueva
          </button>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {sessions.length === 0 ? (
            <p className="text-[10px] text-[#8b6914] italic text-center py-6 px-3">Sin sesiones. Crea una nueva.</p>
          ) : (
            sessions.slice().reverse().map(s => (
              <button
                key={s.id}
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
                <div className="text-[9px] text-[#8b6914] mt-0.5">{s.date}</div>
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
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-bold bg-[#8b6914]/20 text-[#6b4c2a] px-2 py-0.5 rounded">
                    Sesión #{selected.sessionNumber}
                  </span>
                  <input
                    type="date"
                    value={selected.date}
                    onChange={e => updateSession(selected.id, 'date', e.target.value)}
                    className="text-[10px] bg-[#faf4e8] border border-[#8b6914]/30 rounded px-1.5 py-0.5 text-[#6b4c2a] focus:outline-none focus:border-[#8b6914]"
                  />
                  <label className="text-[9px] text-[#8b6914] flex items-center gap-1 ml-1">
                    <i className="ph-bold ph-users text-[9px]"></i>
                    <input
                      type="number" min="1" max="20"
                      value={selected.playerCount}
                      onChange={e => updateSession(selected.id, 'playerCount', +e.target.value || 4)}
                      className="w-8 text-center bg-[#faf4e8] border border-[#8b6914]/30 rounded py-0.5 text-[10px] focus:outline-none"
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
              <button
                onClick={() => removeSession(selected.id)}
                className="text-[#a08060] hover:text-[#7a1c1c] transition-colors flex-shrink-0 mt-1"
                title="Eliminar sesión"
              >
                <i className="ph-bold ph-trash text-sm"></i>
              </button>
            </div>

            {/* Summary */}
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">Resumen</label>
              <textarea
                value={selected.summary}
                onChange={e => updateSession(selected.id, 'summary', e.target.value)}
                placeholder="¿Qué pasó en esta sesión?..."
                className="w-full h-28 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none resize-none custom-scrollbar"
              />
            </div>

            {/* Key events */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Eventos Clave</label>
                <button
                  onClick={() => addEvent(selected.id)}
                  className="text-[9px] font-bold text-[#1a3a6b] hover:text-[#4a1c6b] flex items-center gap-1 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[9px]"></i> Añadir
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {(selected.keyEvents || []).map(ev => (
                  <div key={ev.id} className="flex items-center gap-1.5">
                    <i className="ph-bold ph-caret-right text-[#8b6914] text-xs flex-shrink-0"></i>
                    <input
                      type="text"
                      value={ev.text}
                      onChange={e => updateEvent(selected.id, ev.id, e.target.value)}
                      placeholder="Evento importante..."
                      className="flex-1 bg-[#faf4e8]/80 border-b border-[#8b6914]/30 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none py-0.5 min-w-0"
                    />
                    <button
                      onClick={() => removeEvent(selected.id, ev.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c] text-[10px] flex-shrink-0"
                    >
                      <i className="ph-bold ph-x text-[9px]"></i>
                    </button>
                  </div>
                ))}
                {(selected.keyEvents || []).length === 0 && (
                  <p className="text-[9px] text-[#a08060] italic">Sin eventos. Añade los momentos más importantes.</p>
                )}
              </div>
            </div>

            {/* DM Notes (private) */}
            <div className="bg-[#2c1a0e]/5 border border-[#2c1a0e]/15 rounded-lg p-3">
              <div className="flex items-center gap-1.5 mb-2">
                <i className="ph-bold ph-lock text-[#3d2512] text-xs"></i>
                <label className="text-[9px] uppercase font-bold text-[#3d2512] tracking-wider">Notas del DM (privadas)</label>
              </div>
              <textarea
                value={selected.dmNotes}
                onChange={e => updateSession(selected.id, 'dmNotes', e.target.value)}
                placeholder="Planes, spoilers, mecánicas que solo el DM ve..."
                className="w-full h-24 bg-[#2c1a0e]/5 border border-[#2c1a0e]/10 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#3d2512]/40 focus:outline-none resize-none custom-scrollbar"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-center justify-center text-[#8b6914]">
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

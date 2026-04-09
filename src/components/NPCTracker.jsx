import { useState, useEffect } from 'react';
import { generateId } from '../utils/index.jsx';

const ATTITUDE_CONFIG = [
  { label: 'Hostil',       cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40',   icon: 'ph-warning' },
  { label: 'Desfavorable', cls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/40',   icon: 'ph-minus-circle' },
  { label: 'Neutral',      cls: 'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/40',   icon: 'ph-minus' },
  { label: 'Favorable',    cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40',   icon: 'ph-thumbs-up' },
  { label: 'Aliado',       cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/40',   icon: 'ph-shield-star' },
];

const EMPTY_NPC = () => ({
  id: generateId(),
  name: '',
  attitude: 2,
  notes: '',
  voiceRef: '',
  tags: '',
});

export default function NPCTracker() {
  const [npcs, setNpcs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dndTracker_NPCs') || '[]'); } catch { return []; }
  });
  const [editing, setEditing] = useState(null); // id of NPC being edited inline

  useEffect(() => {
    localStorage.setItem('dndTracker_NPCs', JSON.stringify(npcs));
  }, [npcs]);

  const addNPC = () => {
    const npc = EMPTY_NPC();
    setNpcs(prev => [...prev, npc]);
    setEditing(npc.id);
  };

  const removeNPC = (id) => setNpcs(prev => prev.filter(n => n.id !== id));

  const updateNPC = (id, field, value) =>
    setNpcs(prev => prev.map(n => n.id !== id ? n : { ...n, [field]: value }));

  return (
    <div className="flex-grow overflow-y-auto custom-scrollbar p-4 md:p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="font-cinzel font-bold text-xl text-[#2c1a0e]">Tracker de PNJs</h2>
            <p className="text-[11px] text-[#8b6914] mt-0.5">Gestiona personajes no jugadores, actitudes y referencias de voz.</p>
          </div>
          <button
            onClick={addNPC}
            className="flex items-center gap-2 text-xs font-bold bg-[#1a3a6b] text-[#f2e0b6] px-3 py-1.5 rounded-lg hover:bg-[#0f2548] transition-colors"
          >
            <i className="ph-bold ph-plus text-sm"></i>
            Nuevo PNJ
          </button>
        </div>

        {/* NPC list */}
        {npcs.length === 0 ? (
          <div className="text-center py-20 text-[#8b6914]">
            <i className="ph-bold ph-users text-5xl mb-4 block opacity-30"></i>
            <p className="text-sm font-cinzel font-bold">Sin PNJs registrados</p>
            <p className="text-xs mt-1 opacity-70">Haz clic en &quot;Nuevo PNJ&quot; para comenzar.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {npcs.map(npc => {
              const att = ATTITUDE_CONFIG[npc.attitude] || ATTITUDE_CONFIG[2];
              const isEditing = editing === npc.id;
              return (
                <div
                  key={npc.id}
                  className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-3 shadow flex flex-col gap-2 relative"
                >
                  {/* Delete */}
                  <button
                    onClick={() => removeNPC(npc.id)}
                    className="absolute top-2 right-2 text-[#a08060] hover:text-[#7a1c1c] transition-colors"
                    title="Eliminar PNJ"
                  >
                    <i className="ph-bold ph-x text-xs"></i>
                  </button>

                  {/* Name */}
                  <input
                    type="text"
                    value={npc.name}
                    onChange={e => updateNPC(npc.id, 'name', e.target.value)}
                    placeholder="Nombre del PNJ..."
                    className="font-cinzel font-bold text-sm bg-transparent border-b border-[#8b6914]/30 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] pb-0.5 w-full pr-6"
                  />

                  {/* Attitude selector */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {ATTITUDE_CONFIG.map((a, i) => (
                      <button
                        key={a.label}
                        onClick={() => updateNPC(npc.id, 'attitude', i)}
                        className={`text-[8px] font-bold px-1.5 py-0.5 rounded-full border transition-colors ${
                          npc.attitude === i
                            ? a.cls + ' ring-1 ring-current'
                            : 'bg-[#e8d4a8] text-[#8b6914] border-[#8b6914]/20 hover:text-[#2c1a0e]'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>

                  {/* Voice reference */}
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Referencia de Voz</label>
                    <input
                      type="text"
                      value={npc.voiceRef}
                      onChange={e => updateNPC(npc.id, 'voiceRef', e.target.value)}
                      placeholder="Tono, acento, mannerisms..."
                      className="w-full text-[10px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Etiquetas</label>
                    <input
                      type="text"
                      value={npc.tags}
                      onChange={e => updateNPC(npc.id, 'tags', e.target.value)}
                      placeholder="mercader, aliado, informante..."
                      className="w-full text-[10px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Notas</label>
                    <textarea
                      value={npc.notes}
                      onChange={e => updateNPC(npc.id, 'notes', e.target.value)}
                      placeholder="Motivaciones, secretos, historia..."
                      className="w-full h-16 text-[10px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] resize-none"
                    />
                  </div>

                  {/* Attitude badge */}
                  <div className={`inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full border self-start ${att.cls}`}>
                    <i className={`ph-bold ${att.icon} text-[9px]`}></i>
                    {att.label}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

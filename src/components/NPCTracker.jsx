import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { generateId } from '../utils/index.jsx';
import { NPC_NAMES, RACE_LIST } from '../data/npcNames.js';
import TokenAvatar from './TokenAvatar.jsx';
import OrnamentalEmblem from './OrnamentalEmblem.jsx';

const TokenEditorModal = lazy(() => import('./TokenEditorModal.jsx'));

const ATTITUDE_CONFIG = [
  { label: 'Hostil',       cls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40',   icon: 'ph-warning' },
  { label: 'Desfavorable', cls: 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/40',   icon: 'ph-minus-circle' },
  { label: 'Neutral',      cls: 'bg-[#5a6472]/15 text-[#5a6472] border-[#5a6472]/40',   icon: 'ph-minus' },
  { label: 'Favorable',    cls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40',   icon: 'ph-thumbs-up' },
  { label: 'Aliado',       cls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/40',   icon: 'ph-shield-star' },
];

const EMPTY_NPC = (initialName = '', initialTags = '') => ({
  id: generateId(),
  name: initialName,
  attitude: 2,
  notes: '',
  voiceRef: '',
  tags: initialTags,
  token: '',
  tokenFrame: 'auto',
  tokenMode: 'circle',
});

function normText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rollName(raceSlug, gender) {
  const data = NPC_NAMES[raceSlug];
  if (!data) return '';
  const firstNames = gender === 'f' ? data.feminine : data.masculine;
  const first = pick(firstNames);
  const surname = data.surname && Math.random() > 0.4 ? ' ' + pick(data.surname) : '';
  return first + surname;
}

export default function NPCTracker({ onSendToCombat = null, onOpenShop = null, onBackToTools = null }) {
  const [npcs, setNpcs] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dndTracker_NPCs') || '[]'); } catch { return []; }
  });

  // Search & filter state
  const [search, setSearch] = useState('');
  const [attitudeFilter, setAttitudeFilter] = useState('all'); // 'all' | 0..4
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [tokenEditorNpcId, setTokenEditorNpcId] = useState(null);
  const [sentIds, setSentIds] = useState({});
  const sentTimersRef = useRef(new Map());

  // Generator state (collapsed by default to prioritize NPC list)
  const [genOpen, setGenOpen] = useState(false);
  const [genRace, setGenRace] = useState('humano');
  const [genGender, setGenGender] = useState('m');
  const [genResult, setGenResult] = useState(() => rollName('humano', 'm'));

  useEffect(() => {
    try {
      localStorage.setItem('dndTracker_NPCs', JSON.stringify(npcs));
    } catch (err) {
      console.error('Error guardando PNJs:', err);
    }
  }, [npcs]);

  useEffect(() => {
    return () => {
      sentTimersRef.current.forEach(clearTimeout);
    };
  }, []);

  const reroll = useCallback(() => {
    setGenResult(rollName(genRace, genGender));
  }, [genRace, genGender]);

  const handleRaceChange = (slug) => {
    setGenRace(slug);
    setGenResult(rollName(slug, genGender));
  };

  const handleGenderChange = (g) => {
    setGenGender(g);
    setGenResult(rollName(genRace, g));
  };

  const addNPC = (initialName = '', initialTags = '') => {
    const npc = EMPTY_NPC(initialName, initialTags);
    setNpcs(prev => [npc, ...prev]);
    // Reset filters if needed so the newly created NPC is immediately visible
    setSearch('');
    setAttitudeFilter('all');
  };

  const handleCreateFromGenerator = () => {
    const raceLabel = RACE_LIST.find(r => r.slug === genRace)?.label || '';
    addNPC(genResult, raceLabel);
  };

  const removeNPC = (id) => {
    setNpcs(prev => prev.filter(n => n.id !== id));
    setConfirmDeleteId(null);
  };

  const updateNPC = (id, field, value) =>
    setNpcs(prev => prev.map(n => n.id !== id ? n : { ...n, [field]: value }));

  const updateNPCFields = (id, fields) =>
    setNpcs(prev => prev.map(n => n.id !== id ? n : { ...n, ...fields }));

  const handleSendToCombatClick = (npc) => {
    if (!onSendToCombat) return;
    onSendToCombat({
      ...npc,
      name: (npc.name || '').trim() || 'PNJ sin nombre',
    });
    setSentIds(prev => ({ ...prev, [npc.id]: true }));
    const prevTimer = sentTimersRef.current.get(npc.id);
    if (prevTimer) clearTimeout(prevTimer);
    const t = setTimeout(() => {
      setSentIds(prev => ({ ...prev, [npc.id]: false }));
    }, 2000);
    sentTimersRef.current.set(npc.id, t);
  };

  const filteredNpcs = useMemo(() => {
    const q = normText(search.trim());
    return npcs.filter(npc => {
      if (attitudeFilter !== 'all' && (npc.attitude ?? 2) !== attitudeFilter) return false;
      if (!q) return true;
      return (
        normText(npc.name).includes(q) ||
        normText(npc.tags).includes(q) ||
        normText(npc.voiceRef).includes(q) ||
        normText(npc.notes).includes(q)
      );
    });
  }, [npcs, search, attitudeFilter]);

  const tokenEditorNpc = tokenEditorNpcId
    ? npcs.find(n => n.id === tokenEditorNpcId) || null
    : null;

  const GENDER_OPTS = [
    { key: 'm', label: 'M' },
    { key: 'f', label: 'F' },
  ];

  return (
    <div className="flex-grow overflow-y-auto custom-scrollbar p-4 md:p-6">
      <div className="max-w-5xl mx-auto">

        {/* ── Name Generator Panel (collapsed by default) ──────────── */}
        <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl mb-5 shadow overflow-hidden">
          <button
            type="button"
            className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[#e8d4a8]/50 transition-colors"
            onClick={() => setGenOpen(o => !o)}
          >
            <span className="flex items-center gap-2 font-cinzel font-bold text-sm text-[#2c1a0e]">
              <i className="ph-bold ph-dice-five text-[#8b6914]"></i>
              Generador de Nombres
              {!genOpen && genResult && (
                <span className="text-[11px] font-sans font-normal text-[#8b6914] ml-1 hidden sm:inline">
                  — {genResult}
                </span>
              )}
            </span>
            <i className={`ph-bold ${genOpen ? 'ph-caret-up' : 'ph-caret-down'} text-[#8b6914] text-xs`}></i>
          </button>

          {genOpen && (
            <div className="px-4 pb-4 border-t border-[#8b6914]/20">
              <div className="flex flex-wrap items-end gap-3 mt-3">
                <div className="flex flex-col gap-1 flex-1 min-w-[140px]">
                  <label className="text-[8px] uppercase font-bold text-[#6b4c2a]">Raza</label>
                  <select
                    value={genRace}
                    onChange={e => handleRaceChange(e.target.value)}
                    className="text-[11px] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] cursor-pointer"
                  >
                    {RACE_LIST.map(r => (
                      <option key={r.slug} value={r.slug}>{r.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[8px] uppercase font-bold text-[#6b4c2a]">Género</label>
                  <div className="flex gap-1">
                    {GENDER_OPTS.map(g => (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => handleGenderChange(g.key)}
                        className={`text-[10px] font-bold px-3 py-1 rounded-full border transition-colors ${
                          genGender === g.key
                            ? 'bg-[#8b6914] text-[#f2e0b6] border-[#8b6914]'
                            : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/20 hover:border-[#8b6914]/50'
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="flex-1 bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg px-4 py-2 flex items-center justify-between">
                  <span className="font-cinzel font-bold text-base text-[#2c1a0e] tracking-wide">
                    {genResult || '—'}
                  </span>
                  <button
                    type="button"
                    onClick={reroll}
                    title="Generar nuevo nombre"
                    className="text-[#8b6914] hover:text-[#5a4010] transition-colors ml-2 text-lg"
                  >
                    <i className="ph-bold ph-dice-five"></i>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCreateFromGenerator}
                  className="flex items-center gap-1.5 text-[11px] font-bold bg-[#1a3a6b] text-[#f2e0b6] px-3 py-2.5 rounded-lg hover:bg-[#0f2548] transition-colors flex-shrink-0"
                >
                  <i className="ph-bold ph-plus text-xs"></i>
                  Crear PNJ
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── NPC Tracker Header ───────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              {onBackToTools && (
                <button
                  type="button"
                  onClick={onBackToTools}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#e8d4a8] hover:bg-[#dcc38f] border border-[#8b6914]/35 text-[11px] font-bold text-[#5c3317] transition-colors"
                >
                  <i className="ph-bold ph-arrow-left text-xs"></i>
                  <span>Herramientas</span>
                </button>
              )}
              <h2 className="font-cinzel font-bold text-xl text-[#2c1a0e] flex items-center gap-2">
                Generador y Tracker de PNJs
                <span className="text-xs font-sans font-bold px-2 py-0.5 rounded-full bg-[#e8d4a8] text-[#6b4c2a] border border-[#8b6914]/25">
                  {npcs.length}
                </span>
              </h2>
            </div>
            <p className="text-[11px] text-[#8b6914] mt-0.5">
              Gestiona personajes no jugadores, peanas, actitudes, comercios y envíalos al combate.
            </p>
          </div>
          <button
            type="button"
            onClick={() => addNPC()}
            className="flex items-center gap-2 text-xs font-bold bg-[#1a3a6b] text-[#f2e0b6] px-3 py-1.5 rounded-lg hover:bg-[#0f2548] transition-colors"
          >
            <i className="ph-bold ph-plus text-sm"></i>
            Nuevo PNJ
          </button>
        </div>

        {/* ── Search & Attitude Filter Bar ─────────────────────────── */}
        {npcs.length > 0 && (
          <div className="bg-[#f0e6cc]/90 border border-[#8b6914]/30 rounded-xl p-2.5 mb-4 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <i className="ph-bold ph-magnifying-glass absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8b6914] text-xs"></i>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar por nombre, etiqueta, voz o notas..."
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg pl-7 pr-7 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b6914] hover:text-[#2c1a0e]"
                  title="Limpiar búsqueda"
                >
                  <i className="ph-bold ph-x text-xs"></i>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setAttitudeFilter('all')}
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-colors ${
                  attitudeFilter === 'all'
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                }`}
              >
                Todas ({npcs.length})
              </button>
              {ATTITUDE_CONFIG.map((a, idx) => {
                const active = attitudeFilter === idx;
                return (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => setAttitudeFilter(active ? 'all' : idx)}
                    className={`text-[10px] font-bold px-2 py-1 rounded-full border transition-colors ${
                      active
                        ? a.cls + ' ring-1 ring-current'
                        : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── NPC list ─────────────────────────────────────────────── */}
        {npcs.length === 0 ? (
          <div className="text-center py-16 text-[#8b6914] space-y-2">
            <OrnamentalEmblem kind="lantern" size={72} className="opacity-80" />
            <p className="text-sm font-cinzel font-bold">Sin PNJs registrados</p>
            <p className="text-xs opacity-70">Haz clic en &quot;Nuevo PNJ&quot; o usa el Generador de Nombres para comenzar.</p>
          </div>
        ) : filteredNpcs.length === 0 ? (
          <div className="text-center py-12 text-[#8b6914] bg-[#f0e6cc]/60 border border-dashed border-[#8b6914]/30 rounded-xl">
            <i className="ph-bold ph-funnel-x text-3xl mb-2 block opacity-40"></i>
            <p className="text-sm font-cinzel font-bold">Ningún PNJ coincide con el filtro</p>
            <button
              type="button"
              onClick={() => { setSearch(''); setAttitudeFilter('all'); }}
              className="mt-2 text-xs font-bold text-[#1a3a6b] underline"
            >
              Mostrar todos los PNJs
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredNpcs.map(npc => {
              const isConfirming = confirmDeleteId === npc.id;
              const wasSent = Boolean(sentIds[npc.id]);
              const npcType = npc.attitude === 0 ? 'enemy' : 'neutral';

              return (
                <div
                  key={npc.id}
                  className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-3 shadow flex flex-col gap-2 relative"
                >
                  {/* Header: Token + Name + Delete confirmation */}
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setTokenEditorNpcId(npc.id)}
                      title={npc.token ? 'Editar peana del PNJ' : 'Añadir peana / retrato'}
                      className="flex-shrink-0 group relative rounded-full focus:outline-none focus:ring-2 focus:ring-[#8b6914]"
                    >
                      {npc.token ? (
                        <TokenAvatar
                          token={npc.token}
                          tokenFrame={npc.tokenFrame || 'auto'}
                          tokenMode={npc.tokenMode || 'circle'}
                          creatureType={npcType}
                          name={npc.name}
                          size="md"
                        />
                      ) : (
                        <span className="w-10 h-10 rounded-full bg-[#e8d4a8] border border-dashed border-[#8b6914]/50 group-hover:border-[#8b6914] group-hover:bg-[#dfc590] flex items-center justify-center text-[#8b6914] transition-colors">
                          <i className="ph-bold ph-user-circle-plus text-lg"></i>
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={npc.name}
                        onChange={e => updateNPC(npc.id, 'name', e.target.value)}
                        placeholder="Nombre del PNJ..."
                        className="font-cinzel font-bold text-sm bg-transparent border-b border-[#8b6914]/30 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] pb-0.5 w-full"
                      />
                    </div>

                    {isConfirming ? (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#e8d4a8] text-[#5c3317] hover:bg-[#d8c290]"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={() => removeNPC(npc.id)}
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c] text-[#f2e0b6] hover:bg-[#5c1010]"
                        >
                          Sí
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(npc.id)}
                        className="text-[#a08060] hover:text-[#7a1c1c] transition-colors flex-shrink-0 p-0.5"
                        title="Eliminar PNJ"
                      >
                        <i className="ph-bold ph-trash text-xs"></i>
                      </button>
                    )}
                  </div>

                  {/* Attitude selector */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {ATTITUDE_CONFIG.map((a, i) => (
                      <button
                        key={a.label}
                        type="button"
                        onClick={() => updateNPC(npc.id, 'attitude', i)}
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border transition-colors ${
                          (npc.attitude ?? 2) === i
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
                      value={npc.voiceRef || ''}
                      onChange={e => updateNPC(npc.id, 'voiceRef', e.target.value)}
                      placeholder="Tono, acento, muletillas..."
                      className="w-full text-[11px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Etiquetas</label>
                    <input
                      type="text"
                      value={npc.tags || ''}
                      onChange={e => updateNPC(npc.id, 'tags', e.target.value)}
                      placeholder="mercader, aliado, tabernero..."
                      className="w-full text-[11px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                    />
                  </div>

                  {/* Notes */}
                  <div className="flex-1">
                    <label className="text-[8px] uppercase font-bold text-[#6b4c2a] block mb-0.5">Notas</label>
                    <textarea
                      value={npc.notes || ''}
                      onChange={e => updateNPC(npc.id, 'notes', e.target.value)}
                      placeholder="Motivaciones, secretos, historia..."
                      className="w-full min-h-[4rem] text-[11px] bg-[#faf4e8]/80 border border-[#8b6914]/20 rounded px-1.5 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914] resize-y"
                    />
                  </div>

                  {/* Quick action footer */}
                  <div className="flex items-center gap-1.5 pt-1.5 border-t border-[#8b6914]/20">
                    {onSendToCombat && (
                      <button
                        type="button"
                        onClick={() => handleSendToCombatClick(npc)}
                        title="Añadir este PNJ al tracker de combate con su peana y notas"
                        className={`flex-1 flex items-center justify-center gap-1 text-[10px] font-bold py-1 px-2 rounded-lg border transition-colors ${
                          wasSent
                            ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a]'
                            : 'bg-[#e8d4a8] hover:bg-[#d8c290] text-[#3d2512] border-[#8b6914]/35'
                        }`}
                      >
                        <i className={`ph-bold ${wasSent ? 'ph-check' : 'ph-swords'} text-xs`}></i>
                        {wasSent ? 'En Combate' : 'A Combate'}
                      </button>
                    )}
                    {onOpenShop && (
                      <button
                        type="button"
                        onClick={() => onOpenShop(npc.attitude ?? 2, (npc.name || '').trim() || 'Comerciante')}
                        title="Abrir la tienda con la actitud y precios de este PNJ"
                        className="flex-1 flex items-center justify-center gap-1 text-[10px] font-bold py-1 px-2 rounded-lg border bg-[#8b6914]/15 hover:bg-[#8b6914]/25 text-[#5c3317] border-[#8b6914]/40 transition-colors"
                      >
                        <i className="ph-bold ph-storefront text-xs text-[#8b6914]"></i>
                        Tienda
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Token Editor Modal for selected NPC */}
      {tokenEditorNpc && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={tokenEditorNpc.name || 'PNJ'}
            creatureType={tokenEditorNpc.attitude === 0 ? 'enemy' : 'neutral'}
            initialToken={tokenEditorNpc.token || ''}
            initialFrame={tokenEditorNpc.tokenFrame || 'auto'}
            initialMode={tokenEditorNpc.tokenMode || 'circle'}
            onSave={({ token, tokenFrame, tokenMode }) => {
              updateNPCFields(tokenEditorNpc.id, { token, tokenFrame, tokenMode });
              setTokenEditorNpcId(null);
            }}
            onRemove={() => {
              updateNPCFields(tokenEditorNpc.id, { token: '', tokenFrame: 'auto', tokenMode: 'circle' });
              setTokenEditorNpcId(null);
            }}
            onClose={() => setTokenEditorNpcId(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

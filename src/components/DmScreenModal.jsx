import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import TokenAvatar from './TokenAvatar.jsx';
import { getCreatureDarkvisionFt } from '../utils/mapGrid.js';

const CLOCK_STORAGE_KEY = 'dndTracker_GameClock';
const LIVE_NOTES_STORAGE_KEY = 'dndTracker_LiveSessionNotes';

function loadClock() {
  try {
    const raw = JSON.parse(localStorage.getItem(CLOCK_STORAGE_KEY) || 'null');
    if (raw && typeof raw.day === 'number' && typeof raw.minutes === 'number') {
      return { day: Math.max(1, raw.day), minutes: ((raw.minutes % 1440) + 1440) % 1440 };
    }
  } catch {}
  return { day: 1, minutes: 9 * 60 }; // Día 1, 09:00
}

function saveClock(clock) {
  try { localStorage.setItem(CLOCK_STORAGE_KEY, JSON.stringify(clock)); } catch {}
}

function loadLiveNotes() {
  try {
    const raw = JSON.parse(localStorage.getItem(LIVE_NOTES_STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        freeText: typeof raw.freeText === 'string' ? raw.freeText : '',
        entries: Array.isArray(raw.entries) ? raw.entries : [],
      };
    }
  } catch {}
  return { freeText: '', entries: [] };
}

function saveLiveNotes(data) {
  try { localStorage.setItem(LIVE_NOTES_STORAGE_KEY, JSON.stringify(data)); } catch {}
}

function formatClockTime(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getTimeOfDayMeta(minutes) {
  const h = Math.floor((((minutes % 1440) + 1440) % 1440) / 60);
  if (h >= 6 && h < 12) return { label: 'Mañana',    icon: 'ph-sun-horizon', color: 'text-[#fbbf24]', bg: 'bg-[#78350f]/40 border-[#fbbf24]/45' };
  if (h >= 12 && h < 18) return { label: 'Tarde',    icon: 'ph-sun',         color: 'text-[#fde047]', bg: 'bg-[#854d0e]/40 border-[#fde047]/45' };
  if (h >= 18 && h < 21) return { label: 'Anochecer',icon: 'ph-sun-horizon', color: 'text-[#fb923c]', bg: 'bg-[#7c2d12]/45 border-[#fb923c]/45' };
  return                        { label: 'Noche',    icon: 'ph-moon-stars',  color: 'text-[#c4b5fd]', bg: 'bg-[#3b0764]/50 border-[#c4b5fd]/45' };
}

function computePassive(creature, statKey, skillKey) {
  const raw = parseInt(creature?.stats?.[statKey], 10);
  if (Number.isNaN(raw)) return null;
  const mod = Math.floor((raw - 10) / 2);
  const pb = Number(creature?.profBonus) || 2;
  const prof = creature?.skillProfs?.[skillKey] ? pb : 0;
  const exp = creature?.skillExpert?.[skillKey] ? pb : 0;
  return 10 + mod + prof + exp;
}

const DC_TABLE = [
  { dc: 5,  label: 'Muy fácil',      example: 'Escalar una cuerda con nudos, oír a alguien gritando cerca' },
  { dc: 10, label: 'Fácil',          example: 'Seguir huellas frescas en barro, abrir cerradura simple' },
  { dc: 15, label: 'Media',          example: 'Detectar una trampa oculta, persuadir a un guardia neutral' },
  { dc: 20, label: 'Difícil',        example: 'Forzar una cerradura compleja, recordar saber arcano raro' },
  { dc: 25, label: 'Muy difícil',    example: 'Saltar una brecha peligrosa bajo lluvia, engañar a un noble suspicaz' },
  { dc: 30, label: 'Casi imposible', example: 'Hazaña legendaria o información prácticamente perdida' },
];

const IMPROVISED_DAMAGE = [
  { tier: 'Nv. 1–4',   setback: '1d10 (5)',   dangerous: '2d10 (11)',  deadly: '4d10 (22)' },
  { tier: 'Nv. 5–10',  setback: '2d10 (11)',  dangerous: '4d10 (22)',  deadly: '10d10 (55)' },
  { tier: 'Nv. 11–16', setback: '4d10 (22)',  dangerous: '10d10 (55)', deadly: '18d10 (99)' },
  { tier: 'Nv. 17–20', setback: '10d10 (55)', dangerous: '18d10 (99)', deadly: '24d10 (132)' },
];

const CONDITIONS_5E = [
  { name: 'Agarrado',     summary: 'Velocidad pasa a 0. Termina si quien agarra queda incapacitado o si un efecto aleja al objetivo de su alcance.' },
  { name: 'Asustado',     summary: 'Desventaja en pruebas de característica y ataques mientras la fuente del miedo esté a la vista. No puede acercarse voluntariamente a la fuente.' },
  { name: 'Aturdido',     summary: 'Incapacitado, no puede moverse y habla balbuceando. Falla automáticamente salvaciones de FUE y DES. Ataques contra él tienen ventaja.' },
  { name: 'Cegado',       summary: 'No ve y falla automáticamente pruebas que requieran vista. Sus ataques tienen desventaja; los ataques contra él tienen ventaja.' },
  { name: 'Derribado',    summary: 'Solo puede arrastrarse (cuesta el doble). Sus ataques tienen desventaja. Ataques cuerpo a cuerpo (≤5 ft) contra él tienen ventaja; a distancia, desventaja.' },
  { name: 'Envenenado',   summary: 'Desventaja en tiradas de ataque y pruebas de característica.' },
  { name: 'Hechizado',    summary: 'No puede atacar ni elegir como objetivo de efectos dañinos a quien lo hechizó. El lanzador tiene ventaja en pruebas sociales contra él.' },
  { name: 'Incapacitado', summary: 'No puede realizar acciones ni reacciones (y pierde concentración automáticamente).' },
  { name: 'Inconsciente', summary: 'Incapacitado, derribado, suelta lo que sostiene. Falla salvaciones FUE/DES. Ataques contra él tienen ventaja y cualquier golpe a ≤5 ft es Crítico automático.' },
  { name: 'Invisible',    summary: 'Imposible de ver sin magia o sentido especial (muy oculto). Sus ataques tienen ventaja; los ataques contra él tienen desventaja.' },
  { name: 'Paralizado',   summary: 'Incapacitado, no puede moverse ni hablar. Falla salvaciones FUE/DES. Ataques contra él tienen ventaja; golpes a ≤5 ft son Crítico automático.' },
  { name: 'Petrificado',  summary: 'Transformado en piedra (peso ×10), incapacitado. Falla FUE/DES. Resistencia a todo daño e inmunidad a veneno/enfermedad. Ataques contra él tienen ventaja.' },
  { name: 'Restringido',  summary: 'Velocidad 0. Sus ataques y salvaciones de DES tienen desventaja; los ataques contra él tienen ventaja.' },
  { name: 'Sordo',        summary: 'No puede oír y falla automáticamente pruebas de característica que requieran el oído.' },
  { name: 'Agotado',      summary: 'Nv.1: Desv. pruebas · Nv.2: Vel. ÷2 · Nv.3: Desv. ataques/salvaciones · Nv.4: PG máx. ÷2 · Nv.5: Vel. 0 · Nv.6: Muerte. (Descanso largo reduce 1 nivel).' },
];

export default function DmScreenModal({
  players = [],
  onPartyRest = null,
  onOpenCreature = null,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('party'); // 'party' | 'notes' | 'rules' | 'conditions'
  const [clock, setClock] = useState(loadClock);
  const [advanceClockOnRest, setAdvanceClockOnRest] = useState(true);
  const [restFeedback, setRestFeedback] = useState('');
  const [notesData, setNotesData] = useState(loadLiveNotes);
  const [quickNoteInput, setQuickNoteInput] = useState('');
  const [condSearch, setCondSearch] = useState('');
  const [copiedNotes, setCopiedNotes] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const advanceClock = (deltaMinutes) => {
    setClock(prev => {
      const total = prev.minutes + deltaMinutes;
      const dayDelta = Math.floor(total / 1440);
      const next = {
        day: Math.max(1, prev.day + dayDelta),
        minutes: ((total % 1440) + 1440) % 1440,
      };
      saveClock(next);
      return next;
    });
  };

  const resetClock = () => {
    const next = { day: 1, minutes: 9 * 60 };
    setClock(next);
    saveClock(next);
  };

  const handleTriggerPartyRest = (restType) => {
    if (!onPartyRest) return;
    onPartyRest(restType);
    if (advanceClockOnRest) {
      advanceClock(restType === 'long' ? 8 * 60 : 60);
    }
    setRestFeedback(
      restType === 'long'
        ? `Descanso Largo aplicado a ${players.length} PJ${players.length !== 1 ? 's' : ''} (PG, espacios y agotamiento actualizados).`
        : `Descanso Corto aplicado a ${players.length} PJ${players.length !== 1 ? 's' : ''} (recursos cortos y pactos restaurados).`
    );
    window.setTimeout(() => setRestFeedback(''), 3400);
  };

  const handleAddQuickNote = (e) => {
    e.preventDefault();
    const text = quickNoteInput.trim();
    if (!text) return;
    const entry = {
      id: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text,
      gameTime: `Día ${clock.day} · ${formatClockTime(clock.minutes)}`,
      ts: Date.now(),
    };
    setNotesData(prev => {
      const next = { ...prev, entries: [entry, ...prev.entries].slice(0, 60) };
      saveLiveNotes(next);
      return next;
    });
    setQuickNoteInput('');
  };

  const handleRemoveNoteEntry = (id) => {
    setNotesData(prev => {
      const next = { ...prev, entries: prev.entries.filter(x => x.id !== id) };
      saveLiveNotes(next);
      return next;
    });
  };

  const handleFreeTextChange = (val) => {
    setNotesData(prev => {
      const next = { ...prev, freeText: val };
      saveLiveNotes(next);
      return next;
    });
  };

  const handleCopyNotes = () => {
    const lines = [];
    if (notesData.entries.length > 0) {
      lines.push('## Apuntes rápidos');
      [...notesData.entries].reverse().forEach(en => {
        lines.push(`- [${en.gameTime}] ${en.text}`);
      });
    }
    if (notesData.freeText.trim()) {
      lines.push('', '## Notas libres', notesData.freeText.trim());
    }
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopiedNotes(true);
      setTimeout(() => setCopiedNotes(false), 1800);
    }).catch(() => {});
  };

  const filteredConditions = useMemo(() => {
    const q = condSearch.trim().toLowerCase();
    if (!q) return CONDITIONS_5E;
    return CONDITIONS_5E.filter(
      c => c.name.toLowerCase().includes(q) || c.summary.toLowerCase().includes(q)
    );
  }, [condSearch]);

  const tod = getTimeOfDayMeta(clock.minutes);

  return createPortal(
    <div
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Pantalla de DM"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-[#181009] border-2 border-[#d4a84b]/70 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-[#28190d] via-[#1f140b] to-[#28190d] border-b border-[#8b6914]/45 flex items-center justify-between gap-3 flex-wrap flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#3d2512] border border-[#d4a84b]/60 flex items-center justify-center text-[#f5d07a] flex-shrink-0">
              <i className="ph-bold ph-book-open-text text-lg"></i>
            </div>
            <div>
              <h2 className="font-cinzel font-bold text-base text-[#f5d07a] leading-tight">
                Pantalla de DM
              </h2>
              <p className="text-[10.5px] text-[#c9a96e]">
                Pasivas del grupo · Descansos · Reloj de campaña · Notas y chuleta 5e
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/45 text-[#e8d4a8] flex items-center justify-center transition-colors"
            title="Cerrar Pantalla de DM (Esc)"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        {/* Campaign Clock Strip */}
        <div className="px-4 py-2 bg-[#130c07] border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-wrap flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${tod.bg} ${tod.color}`}>
              <i className={`ph-bold ${tod.icon} text-sm`}></i>
              <span>Día {clock.day}</span>
              <span className="font-mono text-[#f2e0b6]">{formatClockTime(clock.minutes)}</span>
              <span className="text-[10px] opacity-85">({tod.label})</span>
            </span>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => advanceClock(10)}
              title="Avanzar 10 minutos (turno de exploración / ritual)"
              className="px-2 py-1 rounded-md bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[10.5px] font-bold text-[#f2d08b] transition-colors"
            >
              +10m
            </button>
            <button
              type="button"
              onClick={() => advanceClock(60)}
              title="Avanzar 1 hora (descanso corto / conjuro)"
              className="px-2 py-1 rounded-md bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[10.5px] font-bold text-[#f2d08b] transition-colors"
            >
              +1h
            </button>
            <button
              type="button"
              onClick={() => advanceClock(8 * 60)}
              title="Avanzar 8 horas (descanso largo / jornada)"
              className="px-2 py-1 rounded-md bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[10.5px] font-bold text-[#f2d08b] transition-colors"
            >
              +8h
            </button>
            <button
              type="button"
              onClick={() => advanceClock(-60)}
              title="Retroceder 1 hora"
              className="px-2 py-1 rounded-md bg-[#1e140c] hover:bg-[#2c1a0e] border border-[#8b6914]/30 text-[10.5px] font-bold text-[#a08060] hover:text-[#f2e0b6] transition-colors"
            >
              −1h
            </button>
            <button
              type="button"
              onClick={resetClock}
              title="Reiniciar reloj a Día 1 · 09:00"
              className="p-1 rounded-md bg-[#1e140c] hover:bg-[#2c1a0e] border border-[#8b6914]/30 text-[#a08060] hover:text-[#fca5a5] transition-colors"
            >
              <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 pt-2.5 pb-2 border-b border-[#8b6914]/25 bg-[#1b120b] flex items-center gap-1.5 flex-wrap flex-shrink-0">
          {[
            { id: 'party',      label: 'Grupo y Descansos', icon: 'ph-users-three' },
            { id: 'notes',      label: 'Notas en Vivo',     icon: 'ph-note-pencil', badge: notesData.entries.length || null },
            { id: 'rules',      label: 'CDs y Daño',        icon: 'ph-scales' },
            { id: 'conditions', label: 'Condiciones 5e',    icon: 'ph-warning-octagon' },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                activeTab === t.id
                  ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f5d07a]'
                  : 'bg-[#24180d] hover:bg-[#322012] text-[#d8c39e] border-[#8b6914]/35'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-sm`}></i>
              <span>{t.label}</span>
              {t.badge != null && (
                <span className={`text-[9.5px] px-1.5 rounded-full ${
                  activeTab === t.id ? 'bg-[#1a0e05]/20 text-[#1a0e05]' : 'bg-[#8b6914]/30 text-[#f5d07a]'
                }`}>
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 min-h-0">
          {activeTab === 'party' && (
            <div className="space-y-4">
              {/* Party Rest Controls */}
              {onPartyRest && (
                <div className="rounded-xl bg-[#22160c] border border-[#8b6914]/45 p-3 flex items-center justify-between gap-3 flex-wrap">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#f5d07a] flex items-center gap-1.5">
                      <i className="ph-bold ph-campfire text-sm text-[#fb923c]"></i>
                      <span>Descanso del Grupo</span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[10.5px] text-[#c9a96e] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={advanceClockOnRest}
                        onChange={e => setAdvanceClockOnRest(e.target.checked)}
                        className="accent-[#d4a84b]"
                      />
                      <span>Avanzar reloj automáticamente (+1h / +8h)</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTriggerPartyRest('short')}
                      className="px-3 py-1.5 rounded-lg bg-[#1e3a5f] hover:bg-[#274c7d] border border-[#38bdf8]/50 text-[#e0f2fe] text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                    >
                      <i className="ph-bold ph-coffee text-sm"></i>
                      <span>Descanso Corto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerPartyRest('long')}
                      className="px-3 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#237a38] border border-[#4ade80]/50 text-[#dcfce7] text-xs font-bold transition-colors inline-flex items-center gap-1.5"
                    >
                      <i className="ph-bold ph-moon-stars text-sm"></i>
                      <span>Descanso Largo</span>
                    </button>
                  </div>
                </div>
              )}

              {restFeedback && (
                <div className="rounded-lg bg-[#14331d] border border-[#4ade80]/50 px-3 py-2 text-xs font-bold text-[#bbf7d0] flex items-center gap-2">
                  <i className="ph-bold ph-check-circle text-sm"></i>
                  <span>{restFeedback}</span>
                </div>
              )}

              {/* Party Passives & Vitals Table */}
              {players.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#8b6914]/45 p-8 text-center text-xs text-[#a08060]">
                  No hay personajes jugadores registrados todavía.
                </div>
              ) : (
                <div className="rounded-xl border border-[#8b6914]/40 overflow-hidden bg-[#140d07]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#24180d] border-b border-[#8b6914]/35 text-[10px] uppercase tracking-wider text-[#c9a96e]">
                          <th className="py-2 px-3">Personaje</th>
                          <th className="py-2 px-2 text-center">PG</th>
                          <th className="py-2 px-2 text-center">CA</th>
                          <th className="py-2 px-2 text-center" title="Percepción Pasiva (SAB)">PP</th>
                          <th className="py-2 px-2 text-center" title="Investigación Pasiva (INT)">PI</th>
                          <th className="py-2 px-2 text-center" title="Perspicacia Pasiva (SAB)">PS</th>
                          <th className="py-2 px-2 text-center" title="Visión en la Oscuridad">Osc.</th>
                          <th className="py-2 px-3">Estados</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#8b6914]/20 text-xs">
                        {players.map(pj => {
                          const pp = computePassive(pj, 'wis', 'percepcion');
                          const pi = computePassive(pj, 'int', 'investigacion');
                          const ps = computePassive(pj, 'wis', 'perspicacia');
                          const dv = getCreatureDarkvisionFt(pj);
                          const hpPct = pj.maxHp > 0 ? (pj.currentHp / pj.maxHp) * 100 : 0;
                          const hpCls = pj.currentHp <= 0
                            ? 'text-[#f87171]'
                            : hpPct <= 35
                              ? 'text-[#fb923c]'
                              : hpPct <= 70
                                ? 'text-[#fde047]'
                                : 'text-[#4ade80]';
                          const conds = Array.isArray(pj.conditions) ? pj.conditions : [];

                          return (
                            <tr
                              key={pj.id}
                              onClick={() => {
                                if (onOpenCreature) {
                                  onOpenCreature(pj.id);
                                  onClose?.();
                                }
                              }}
                              className="hover:bg-[#24180d]/80 transition-colors cursor-pointer"
                              title="Clic para abrir la ficha completa"
                            >
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-2 min-w-[140px]">
                                  {pj.token ? (
                                    <TokenAvatar
                                      token={pj.token}
                                      tokenFrame={pj.tokenFrame}
                                      tokenMode={pj.tokenMode}
                                      creatureType="player"
                                      name={pj.name}
                                      size="sm"
                                      isDead={pj.currentHp <= 0}
                                    />
                                  ) : (
                                    <div className="w-7 h-7 rounded-full bg-[#0c4a6e] border border-[#38bdf8] flex items-center justify-center text-[10px] font-bold text-[#e0f2fe] flex-shrink-0">
                                      {(pj.name || '?').slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="font-bold text-[#f2e0b6] truncate">{pj.name}</div>
                                    <div className="text-[10px] text-[#a08060] truncate">
                                      {[pj.characterClass, pj.characterLevel ? `Nv.${pj.characterLevel}` : '', pj.race].filter(Boolean).join(' · ') || 'PJ'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className={`py-2 px-2 text-center font-mono font-bold ${hpCls}`}>
                                {pj.currentHp ?? 0}/{pj.maxHp ?? 0}
                                {pj.tempHp > 0 && <span className="text-[#38bdf8] text-[10px]"> +{pj.tempHp}</span>}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-bold text-[#f5d07a]">
                                {pj.ac ?? '—'}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-extrabold text-[#7dd3fc]">
                                {pp ?? '—'}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-bold text-[#c4b5fd]">
                                {pi ?? '—'}
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-bold text-[#fde68a]">
                                {ps ?? '—'}
                              </td>
                              <td className="py-2 px-2 text-center font-mono text-[11px] text-[#d8c39e]">
                                {dv > 0 ? `${dv} ft` : '—'}
                              </td>
                              <td className="py-2 px-3">
                                {conds.length === 0 ? (
                                  <span className="text-[10px] text-[#6b5335]">—</span>
                                ) : (
                                  <div className="flex flex-wrap gap-1">
                                    {conds.map(c => (
                                      <span
                                        key={c}
                                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-[#7f1d1d]/50 border border-[#ef4444]/40 text-[#fecaca]"
                                      >
                                        {c}{c === 'Concentración' && pj.concentrationSpell ? `: ${pj.concentrationSpell}` : ''}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'notes' && (
            <div className="space-y-4">
              {/* Quick timestamped note bar */}
              <form onSubmit={handleAddQuickNote} className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickNoteInput}
                  onChange={e => setQuickNoteInput(e.target.value)}
                  placeholder="Apunte rápido con hora de campaña (ej. 'Prometieron 50 po al herrero Bardin')..."
                  className="flex-1 bg-[#120b06] border border-[#8b6914]/45 rounded-lg px-3 py-2 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
                />
                <button
                  type="submit"
                  disabled={!quickNoteInput.trim()}
                  className="px-3 py-2 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] text-xs font-bold transition-colors flex-shrink-0 inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-plus"></i>
                  <span>Anotar</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyNotes}
                  className="px-2.5 py-2 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2d08b] text-xs font-bold transition-colors flex-shrink-0 inline-flex items-center gap-1"
                  title="Copiar todas las notas en formato Markdown (para Obsidian / bitácora)"
                >
                  <i className={`ph-bold ${copiedNotes ? 'ph-check text-[#4ade80]' : 'ph-copy'}`}></i>
                  <span className="hidden sm:inline">{copiedNotes ? 'Copiado' : 'Copiar'}</span>
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Timestamped feed */}
                <div className="rounded-xl bg-[#140d07] border border-[#8b6914]/35 p-3 flex flex-col gap-2 max-h-[340px]">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#d4a84b]">
                    Bitácora rápida ({notesData.entries.length})
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1.5">
                    {notesData.entries.length === 0 ? (
                      <p className="text-xs text-[#8b6914] italic py-4 text-center">
                        Aún no hay apuntes rápidos en esta sesión.
                      </p>
                    ) : (
                      notesData.entries.map(en => (
                        <div
                          key={en.id}
                          className="rounded-lg bg-[#22160c] border border-[#8b6914]/25 px-2.5 py-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[9.5px] font-mono text-[#c9a96e]">{en.gameTime}</div>
                            <div className="text-xs text-[#f2e0b6] whitespace-pre-wrap">{en.text}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveNoteEntry(en.id)}
                            className="text-[#8b6914] hover:text-[#fca5a5] p-0.5 flex-shrink-0"
                            title="Eliminar apunte"
                          >
                            <i className="ph-bold ph-x text-xs"></i>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Freeform scratchpad */}
                <div className="rounded-xl bg-[#140d07] border border-[#8b6914]/35 p-3 flex flex-col gap-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#d4a84b]">
                    Borrador libre (guardado automático)
                  </div>
                  <textarea
                    value={notesData.freeText}
                    onChange={e => handleFreeTextChange(e.target.value)}
                    rows={12}
                    placeholder="Nombres improvisados, pistas entregadas, secretos, consecuencias pendientes..."
                    className="flex-1 w-full bg-[#1d130b] border border-[#8b6914]/35 rounded-lg p-2.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b] resize-none leading-relaxed"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'rules' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* DC Table */}
              <div className="rounded-xl bg-[#140d07] border border-[#8b6914]/40 overflow-hidden">
                <div className="px-3 py-2 bg-[#24180d] border-b border-[#8b6914]/35 font-cinzel font-bold text-xs text-[#f5d07a]">
                  Clases de Dificultad (CD)
                </div>
                <div className="divide-y divide-[#8b6914]/20">
                  {DC_TABLE.map(row => (
                    <div key={row.dc} className="px-3 py-2 flex items-start gap-3">
                      <span className="w-9 h-7 rounded-md bg-[#2c1a0e] border border-[#d4a84b]/50 text-[#f5d07a] font-mono font-extrabold text-xs flex items-center justify-center flex-shrink-0">
                        {row.dc}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#f2e0b6]">{row.label}</div>
                        <div className="text-[10.5px] text-[#b89b72]">{row.example}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Improvised Damage + Quick Rules */}
              <div className="space-y-4">
                <div className="rounded-xl bg-[#140d07] border border-[#8b6914]/40 overflow-hidden">
                  <div className="px-3 py-2 bg-[#24180d] border-b border-[#8b6914]/35 font-cinzel font-bold text-xs text-[#f5d07a]">
                    Daño Improvisado / Trampas (DMG)
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#8b6914]/25 text-[10px] text-[#c9a96e]">
                        <th className="py-1.5 px-2.5 text-left">Nivel</th>
                        <th className="py-1.5 px-2 text-center">Leve</th>
                        <th className="py-1.5 px-2 text-center">Peligroso</th>
                        <th className="py-1.5 px-2 text-center">Mortal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#8b6914]/20 font-mono text-[11px]">
                      {IMPROVISED_DAMAGE.map(r => (
                        <tr key={r.tier}>
                          <td className="py-1.5 px-2.5 font-sans font-bold text-[#f2e0b6]">{r.tier}</td>
                          <td className="py-1.5 px-2 text-center text-[#86efac]">{r.setback}</td>
                          <td className="py-1.5 px-2 text-center text-[#fde047]">{r.dangerous}</td>
                          <td className="py-1.5 px-2 text-center text-[#fca5a5]">{r.deadly}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-xl bg-[#140d07] border border-[#8b6914]/40 p-3 space-y-1.5 text-[11px] text-[#d8c39e]">
                  <div className="font-cinzel font-bold text-xs text-[#f5d07a] mb-1">Reglas Rápidas</div>
                  <div><strong className="text-[#f2e0b6]">Cobertura:</strong> Media (+2 CA/DES) · Tres cuartos (+5 CA/DES) · Total (no objetivo directo).</div>
                  <div><strong className="text-[#f2e0b6]">Caída:</strong> 1d6 contundente cada 10 ft (máx. 20d6) y cae Derribado.</div>
                  <div><strong className="text-[#f2e0b6]">Concentración:</strong> Salvación CON CD 10 o mitad del daño recibido (lo mayor).</div>
                  <div><strong className="text-[#f2e0b6]">Viaje:</strong> Lento 2 mi/h (sigilo) · Normal 3 mi/h (24 mi/día) · Rápido 4 mi/h (−5 PP).</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'conditions' && (
            <div className="space-y-3">
              <div className="relative">
                <i className="ph-bold ph-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[#8b6914] text-xs"></i>
                <input
                  type="text"
                  value={condSearch}
                  onChange={e => setCondSearch(e.target.value)}
                  placeholder="Filtrar condición (ej. Aturdido, Paralizado, Agotado)..."
                  className="w-full bg-[#120b06] border border-[#8b6914]/40 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredConditions.map(c => (
                  <div key={c.name} className="rounded-xl bg-[#140d07] border border-[#8b6914]/35 p-3 space-y-1">
                    <div className="font-cinzel font-bold text-xs text-[#f5d07a]">{c.name}</div>
                    <p className="text-[11px] text-[#d8c39e] leading-relaxed">{c.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

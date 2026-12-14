import { useState, useRef, useEffect } from 'react';
import { rollDice } from '../../utils/dice.js';

const QUICK_DICE = [
  { label: 'd4',   formula: '1d4'   },
  { label: 'd6',   formula: '1d6'   },
  { label: 'd8',   formula: '1d8'   },
  { label: 'd10',  formula: '1d10'  },
  { label: 'd12',  formula: '1d12'  },
  { label: 'd20',  formula: '1d20'  },
  { label: 'd100', formula: '1d100' },
];

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function VttGameLogTab({
  entries = [],
  senderName = 'DM',
  isPlayer = false,
  onSendEntry,
  onClear = null,
}) {
  const [text, setText] = useState('');
  const [dmOnly, setDmOnly] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length]);

  const emitRoll = (formula, label = '') => {
    const clean = String(formula || '').trim().replace(/^\/r(?:oll)?\s+/i, '');
    const normalized = /^d\d+/i.test(clean) ? `1${clean}` : clean;
    const res = rollDice(normalized);
    if (!res) return false;
    onSendEntry?.({
      kind: 'roll',
      name: senderName,
      total: res.total,
      rolls: res.rolls || [],
      mod: res.mod || 0,
      label: label || normalized,
      dmOnly: !isPlayer && dmOnly,
      ts: Date.now(),
    });
    return true;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    // Support /r 1d20+4 or /roll 2d6+3
    if (/^\/r(?:oll)?\s+/i.test(trimmed)) {
      const ok = emitRoll(trimmed);
      if (ok) {
        setText('');
        return;
      }
    }

    onSendEntry?.({
      kind: 'chat',
      name: senderName,
      text: trimmed,
      dmOnly: !isPlayer && dmOnly,
      ts: Date.now(),
    });
    setText('');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-chat-circle-text text-[#d4a84b] text-sm"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6]">Game Log</span>
          <span className="text-[10px] text-[#a08060]">({entries.length})</span>
        </div>
        {!isPlayer && onClear && entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#7a1c1c] text-[#c9a96e] hover:text-white border border-[#8b6914]/40 transition-colors"
            title="Limpiar registro"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Recipient selector (DM only) */}
      {!isPlayer && (
        <div className="px-3 py-1.5 border-b border-[#8b6914]/20 bg-[#140d07]/60 flex items-center justify-between text-[10px] flex-shrink-0">
          <span className="text-[#a08060] font-semibold uppercase tracking-wider">Enviar a:</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDmOnly(false)}
              className={`px-2 py-0.5 rounded font-bold transition-colors flex items-center gap-1 ${
                !dmOnly
                  ? 'bg-[#1a3a6b] text-[#e0f2fe]'
                  : 'text-[#a08060] hover:text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-users text-[10px]"></i>
              Todos
            </button>
            <button
              type="button"
              onClick={() => setDmOnly(true)}
              className={`px-2 py-0.5 rounded font-bold transition-colors flex items-center gap-1 ${
                dmOnly
                  ? 'bg-[#7a1c1c] text-[#fecaca]'
                  : 'text-[#a08060] hover:text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-lock-simple text-[10px]"></i>
              Solo DM
            </button>
          </div>
        </div>
      )}

      {/* Feed */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {entries.length === 0 ? (
          <div className="py-10 text-center px-3">
            <i className="ph-bold ph-dice-five text-2xl text-[#8b6914]/50 mb-1.5 block"></i>
            <p className="text-xs text-[#c9a96e]">Sin actividad todavía.</p>
            <p className="text-[10px] text-[#8b6914] mt-1">
              Las tiradas de dados, ataques y mensajes de chat aparecerán aquí en tiempo real.
            </p>
          </div>
        ) : (
          entries.map((entry, idx) => {
            const isChat = entry.kind === 'chat' || (entry.text && entry.total == null);
            const isDmSender = String(entry.name || '').toUpperCase() === 'DM';
            const isPrivate = Boolean(entry.dmOnly);

            return (
              <div
                key={`${entry.ts || idx}_${idx}`}
                className={`rounded-xl border p-2.5 text-xs ${
                  isPrivate
                    ? 'bg-[#2a1212]/90 border-[#7a1c1c]/60'
                    : isPlayer
                    ? 'bg-[#faf4e8] border-[#8b6914]/30 text-[#2c1a0e]'
                    : 'bg-[#22160c]/95 border-[#8b6914]/35 text-[#f2e0b6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0 ${
                        isDmSender
                          ? 'bg-[#8b6914] text-[#1a0e05]'
                          : 'bg-[#1a3a6b] text-[#e0f2fe]'
                      }`}
                    >
                      {isDmSender ? 'DM' : String(entry.name || '?').slice(0, 2).toUpperCase()}
                    </span>
                    <span className={`font-bold truncate text-[11px] ${isPlayer && !isPrivate ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]'}`}>
                      {entry.name || 'Jugador'}
                    </span>
                    {isPrivate && (
                      <span className="text-[8px] font-bold uppercase px-1.5 py-0.2 rounded bg-[#7a1c1c] text-[#fecaca] flex-shrink-0">
                        Solo DM
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] text-[#a08060] flex-shrink-0">
                    {formatTime(entry.ts)}
                  </span>
                </div>

                {isChat ? (
                  <p className={`text-xs leading-relaxed whitespace-pre-wrap pl-6 ${isPlayer && !isPrivate ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]/95'}`}>
                    {entry.text}
                  </p>
                ) : (
                  <div className="flex items-center justify-between gap-2 pl-6">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4a84b] truncate">
                        {String(entry.label || 'Tirada')}
                      </div>
                      <div className="text-[10px] text-[#a08060] flex flex-wrap gap-x-2 gap-y-0.5">
                        {Array.isArray(entry.breakdown) && entry.breakdown.length > 0 ? (
                          entry.breakdown.map((b, bi) => (
                            <span key={`${b?.type || bi}_${bi}`}>
                              {b?.type ? `${b.type}: ` : ''}
                              <strong className="text-[#f2d08b]">{b?.total ?? ''}</strong>
                            </span>
                          ))
                        ) : typeof entry.breakdown === 'string' && entry.breakdown ? (
                          <span>{entry.breakdown}</span>
                        ) : Array.isArray(entry.rolls) && entry.rolls.length > 0 ? (
                          <span>
                            [{entry.rolls.join(', ')}]
                            {entry.mod ? (entry.mod > 0 ? ` + ${entry.mod}` : ` - ${Math.abs(entry.mod)}`) : ''}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div
                      className={`text-lg font-cinzel font-black px-2.5 py-0.5 rounded-lg border flex-shrink-0 ${
                        isPlayer
                          ? 'bg-[#f0e6cc] border-[#8b6914]/40 text-[#2c1a0e]'
                          : 'bg-[#140d07] border-[#d4a84b]/45 text-[#f2d08b]'
                      }`}
                    >
                      {typeof entry.total === 'number' || typeof entry.total === 'string' ? entry.total : ''}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Chat input + quick dice bar */}
      <div className={`p-2 border-t flex-shrink-0 space-y-1.5 ${isPlayer ? 'border-[#8b6914]/25 bg-[#f0e6cc]/70' : 'border-[#8b6914]/35 bg-[#160f09]'}`}>
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder="Chat o /r 1d20+4..."
            className={`flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none ${
              isPlayer
                ? 'bg-white border border-[#8b6914]/35 text-[#2c1a0e] focus:border-[#1a3a6b]'
                : 'bg-[#22160c] border border-[#8b6914]/45 text-[#f2e0b6] placeholder-[#8b6914] focus:border-[#d4a84b]'
            }`}
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="px-2.5 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] text-xs font-bold transition-colors flex-shrink-0"
            title="Enviar mensaje o tirada"
          >
            <i className="ph-bold ph-paper-plane-right"></i>
          </button>
        </form>

        <div className="flex items-center justify-between gap-1">
          {QUICK_DICE.map(d => (
            <button
              key={d.label}
              type="button"
              onClick={() => emitRoll(d.formula, d.label.toUpperCase())}
              className={`flex-1 py-1 rounded text-[10px] font-bold transition-colors border ${
                isPlayer
                  ? 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/30'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] text-[#f2d08b] border-[#8b6914]/35'
              }`}
              title={`Tirar ${d.formula}`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef } from 'react';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { createPortal } from 'react-dom';

function isD20Roll(entry) {
  return entry.dieSides === 20 || Boolean(entry.label?.toLowerCase().includes('d20'));
}

function getEffectiveD20(entry) {
  if (!isD20Roll(entry)) return null;
  if (typeof entry.keptRoll === 'number') return entry.keptRoll;
  if (entry.rolls?.length === 1) return entry.rolls[0];
  return null;
}

function isNat20(entry) {
  return getEffectiveD20(entry) === 20;
}

function isNat1(entry) {
  return getEffectiveD20(entry) === 1;
}

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderInlineBold(raw) {
  const s = String(raw ?? '');
  if (!s.includes('**')) return s;
  const parts = s.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} style={{ color: '#f5d07a', fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function getKindPrefix(entry) {
  if (entry?.kind === 'check_request') return '🎲 ';
  if (entry?.kind === 'save_request') return '🛡️ ';
  if (entry?.kind === 'initiative_request') return '⚔️ ';
  if (entry?.kind === 'portal_use') return '🚪 ';
  if (entry?.kind === 'door_toggle') return '🚪 ';
  if (entry?.kind === 'container_update') return '📦 ';
  return '';
}

export default function RollLog({ entries = [], onClear }) {
  const [open, setOpen] = useState(false);
  const [seenCount, setSeenCount] = useState(0);
  const listRef = useRef(null);
  const prevLenRef = useRef(0);

  // Auto-scroll to top (newest entries are rendered first)
  useEffect(() => {
    if (entries.length !== prevLenRef.current && listRef.current) {
      listRef.current.scrollTop = 0;
    }
    if (open) {
      setSeenCount(entries.length);
    } else if (entries.length < seenCount) {
      setSeenCount(entries.length);
    }
    prevLenRef.current = entries.length;
  }, [entries.length, open, seenCount]);

  const unread = open ? 0 : Math.max(0, entries.length - seenCount);

  return createPortal(
    <div style={{
      position: 'fixed',
      bottom: '1.5rem',
      left: '1.5rem',
      zIndex: 8999,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: '.5rem',
    }}>
      {/* Toggle button */}
      {!open && (
        <button
          onClick={() => { setOpen(true); setSeenCount(entries.length); }}
          title="Registro de tiradas"
          style={{
            display: 'flex', alignItems: 'center', gap: '.4rem',
            padding: '.45rem .75rem',
            background: 'linear-gradient(135deg, #1e1208, #150d06)',
            border: '1px solid rgba(139,105,20,.4)',
            borderRadius: '.65rem',
            color: '#a07830',
            fontSize: '.72rem',
            fontWeight: 700,
            fontFamily: 'Cinzel, serif',
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(0,0,0,.5)',
            position: 'relative',
          }}
        >
          <i className="ph-bold ph-dice-five" style={{ fontSize: '1rem' }} />
          Tiradas
          {entries.length > 0 && (
            <span style={{
              background: unread > 0 ? '#8b1c1c' : 'rgba(139,105,20,.35)',
              color: '#fff',
              borderRadius: '999px',
              fontSize: '.6rem',
              fontWeight: 800,
              padding: '0 .35rem',
              minWidth: '1.1rem',
              textAlign: 'center',
              lineHeight: '1.4rem',
              height: '1.1rem',
              display: 'flex',
              alignItems: 'center',
            }}>
              {unread > 0 ? `+${unread}` : entries.length}
            </span>
          )}
        </button>
      )}

      {/* Panel */}
      {open && (
        <div style={{
          width: '16rem',
          background: 'linear-gradient(160deg, #1e1208, #150d06)',
          border: '1px solid rgba(139,105,20,.4)',
          borderRadius: '.85rem',
          boxShadow: '0 8px 40px rgba(0,0,0,.65)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '.5rem .75rem',
            borderBottom: '1px solid rgba(139,105,20,.2)',
            background: 'rgba(0,0,0,.2)',
          }}>
            <span style={{
              display: 'flex', alignItems: 'center', gap: '.35rem',
              fontFamily: 'Cinzel, serif', fontSize: '.72rem', fontWeight: 700,
              color: '#d4a820',
            }}>
              <i className="ph-bold ph-dice-five" />
              Registro de Tiradas
            </span>
            <div style={{ display: 'flex', gap: '.25rem' }}>
              {onClear && entries.length > 0 && (
                <button
                  onClick={onClear}
                  title="Limpiar registro"
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    color: '#6b4c2a', fontSize: '.85rem', padding: '.1rem',
                  }}
                >
                  <i className="ph-bold ph-trash" />
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                title="Minimizar"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: '#6b4c2a', fontSize: '.85rem', padding: '.1rem',
                }}
              >
                <i className="ph-bold ph-caret-down" />
              </button>
            </div>
          </div>

          {/* Log list */}
          <div
            ref={listRef}
            style={{
              maxHeight: '18rem',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '1px',
              padding: '.35rem .4rem',
            }}
          >
            {entries.length === 0 ? (
              <p style={{
                color: 'rgba(139,105,20,.4)', fontSize: '.65rem',
                fontStyle: 'italic', textAlign: 'center', padding: '.75rem',
              }}>
                Sin tiradas aún…
              </p>
            ) : (
              [...entries].reverse().map((e, i) => {
                const nat20 = isNat20(e);
                const nat1  = isNat1(e);
                return (
                  <div
                    key={i}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '.4rem',
                      padding: '.28rem .45rem',
                      borderRadius: '.4rem',
                      background: nat20
                        ? 'rgba(60,120,60,.18)'
                        : nat1
                        ? 'rgba(120,28,28,.18)'
                        : 'rgba(255,255,255,.03)',
                      borderLeft: nat20
                        ? '2px solid rgba(90,170,90,.6)'
                        : nat1
                        ? '2px solid rgba(170,60,60,.6)'
                        : '2px solid transparent',
                    }}
                  >
                    {/* Total */}
                    <span style={{
                      fontFamily: 'Cinzel, serif',
                      fontWeight: 900,
                      fontSize: nat20 || nat1 ? '.95rem' : '.8rem',
                      minWidth: '1.6rem',
                      textAlign: 'right',
                      color: nat20 ? '#5aaa5a' : nat1 ? '#c05a5a' : '#d4a820',
                      flexShrink: 0,
                    }}>
                      {e.total}
                    </span>

                    {/* Name + label */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: '.65rem', fontWeight: 700,
                        color: nat20 ? '#5aaa5a' : nat1 ? '#c05a5a' : '#c8a050',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap', textOverflow: 'ellipsis',
                        display: 'flex', alignItems: 'center', gap: '.25rem', flexWrap: 'wrap',
                      }}>
                        <span>{getKindPrefix(e)}{e.name}</span>
                        {(e.secret || e.dmOnly) && (
                          <span style={{ fontSize: '.5rem', padding: '0 .25rem', borderRadius: '.25rem', background: '#7a1c1c', color: '#fecaca' }}>
                            Solo DM
                          </span>
                        )}
                        {e.toDmOnly && (
                          <span style={{ fontSize: '.5rem', padding: '0 .25rem', borderRadius: '.25rem', background: '#4a1c6b', color: '#f3e8ff' }}>
                            Privado → DM
                          </span>
                        )}
                        {Array.isArray(e.targetCreatureIds) && e.targetCreatureIds.length > 0 && (
                          <span style={{ fontSize: '.5rem', padding: '0 .25rem', borderRadius: '.25rem', background: '#4a1c6b', color: '#f3e8ff' }}>
                            Para: {Array.isArray(e.targetNames) && e.targetNames.length > 0 ? e.targetNames.join(', ') : (e.toLabel || 'Privado')}
                          </span>
                        )}
                        {nat20 && ' ✦ ¡20 natural!'}
                        {nat1  && ' ✦ ¡Pifia!'}
                      </div>
                      {Array.isArray(e.breakdown) ? (
                        <div>
                          {e.label && (
                            <div style={{
                              fontSize: '.65rem', fontWeight: 700,
                              color: nat20 ? '#5aaa5a' : nat1 ? '#c05a5a' : '#c8a050',
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}>
                              {e.label}
                            </div>
                          )}
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 .35rem', marginTop: '.1rem' }}>
                          {e.breakdown.map(({ type, total: t }, bi) => {
                            const s = type ? DAMAGE_TYPE_STYLES[type] : null;
                            return (
                              <span key={`${type || '_none_'}_${bi}`} style={{
                                display: 'inline-flex', alignItems: 'center', gap: '.18rem',
                                fontSize: '.58rem', fontWeight: 700,
                                color: s?.color || 'rgba(180,140,60,.7)',
                              }}>
                                {s && <i className={`ph-bold ${s.icon}`} style={{ fontSize: '.54rem' }} />}
                                {type && <span style={{ opacity: .75 }}>{type}</span>}
                                <span>{t}</span>
                              </span>
                            );
                          })}
                          </div>
                        </div>
                      ) : e.kind === 'chat' || (e.text && e.total == null) ? (
                        <div style={{
                          fontSize: '.6rem', color: 'rgba(242,224,182,.88)',
                          whiteSpace: 'pre-wrap',
                        }}>
                          {renderInlineBold(e.text)}
                        </div>
                      ) : (
                        <div style={{
                          fontSize: '.58rem', color: 'rgba(180,140,60,.55)',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}>
                          {e.label}
                          {e.rolls?.length > 1 && ` [${e.rolls.join('+')}]`}
                          {e.mod !== 0 && ` ${e.mod > 0 ? '+' : ''}${e.mod}`}
                        </div>
                      )}
                    </div>

                    {/* Time */}
                    <span style={{
                      fontSize: '.55rem', color: 'rgba(139,105,20,.4)',
                      flexShrink: 0,
                    }}>
                      {formatTime(e.ts)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

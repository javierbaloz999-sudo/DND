import { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { usePlayerSession } from '../hooks/usePlayerSession.js';
import { computePlayerVisibleCombatInfo } from '../utils/playerPrivacy.js';
import ExpandableDetails from './ExpandableDetails.jsx';
import DiceTray from './DiceTray.jsx';
import { PlayerRequestModal } from './PlayerRequestModal.jsx';
import VttGameLogTab from './vtt/VttGameLogTab.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { getSpecialFacetBadges, SpecialEmblem } from './CustomMechanicsPanel.jsx';
import { getTypeIcon } from '../utils/index.jsx';
import { getClassIconUrl } from '../icons/index.js';
import { CONDITIONS } from '../constants/index.js';
import { ConditionIcon } from './RpgStatusIcons.jsx';

const CharacterSheetExportModal = lazy(() => import('./CharacterSheetExportModal.jsx'));

const COIN_KEYS   = ['gold', 'electrum', 'silver', 'copper'];
const COIN_LABELS = { gold: 'Oro', electrum: 'Electrum', silver: 'Plata', copper: 'Cobre' };

const POPUP_TABS = [
  { id: 'general',  label: 'General',  icon: 'ph-identification-card' },
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword'               },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand'          },
  { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap'      },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user'                },
  { id: 'chat',     label: 'Chat',     icon: 'ph-chat-circle-text'    },
];

function HpBar({ currentHp, maxHp }) {
  const pct = Math.max(0, Math.min(100, ((currentHp || 0) / Math.max(maxHp || 1, 1)) * 100));
  const barCls = pct > 60 ? 'hp-high' : pct > 30 ? 'hp-mid' : pct > 10 ? 'hp-low' : 'hp-crit';
  return (
    <div className="relative h-2 bg-[#3d2a12]/40 rounded-full overflow-hidden w-full">
      <div className={`hp-bar-fill ${barCls} h-full rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function PlayerViewPopup({ sessionId, shareToken, isDark = false, onToggleTheme = null }) {
  const {
    loading, error, ended,
    myCreature, canEdit,
    combatInfo,
    partyInfo,
    controlledCreatures,
    tacticalBoard,
    rollLog,
    myRequests,
    updateMyCreature,
    appendRoll,
    submitRequest,
    cancelRequest,
  } = usePlayerSession(sessionId, shareToken);

  const [activeTab,      setActiveTab]      = useState(null);
  const [initiativeOpen, setInitiativeOpen] = useState(true);
  const [hpInput,        setHpInput]        = useState('');
  const [flashCls,       setFlashCls]       = useState('');
  const [coinToast,      setCoinToast]      = useState(null);
  const [requestModal,   setRequestModal]   = useState(null);
  const [restMenuOpen,   setRestMenuOpen]   = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const prevCoinsRef  = useRef(null);
  const toastTimerRef = useRef(null);

  const upd = (fields) => updateMyCreature?.(fields);

  // Forward dice rolls to the DM's roll log via Firebase
  useEffect(() => {
    if (!myCreature || !appendRoll) return;
    const handler = (e) => {
      const { total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll, secret, skipLog } = e.detail || {};
      if (skipLog) return;
      appendRoll({
        name: myCreature.name,
        total,
        rolls,
        mod,
        label,
        ts,
        breakdown,
        dieSides,
        advMode,
        keptRoll,
        ...(secret ? { toDmOnly: true, senderCreatureId: myCreature.id, targetNames: ['DM'] } : {}),
      });
    };
    window.addEventListener('dnd-roll-result', handler);
    return () => window.removeEventListener('dnd-roll-result', handler);
  }, [myCreature?.name, appendRoll]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!myCreature) return;
    const prev = prevCoinsRef.current;
    if (prev) {
      const received = COIN_KEYS
        .filter(k => (myCreature[k] || 0) > (prev[k] || 0))
        .map(k => `${(myCreature[k] || 0) - (prev[k] || 0)} de ${COIN_LABELS[k]}`);
      if (received.length > 0) {
        clearTimeout(toastTimerRef.current);
        setCoinToast(`Recibiste ${received.join(', ')}`);
        toastTimerRef.current = setTimeout(() => setCoinToast(null), 4000);
      }
    }
    prevCoinsRef.current = Object.fromEntries(COIN_KEYS.map(k => [k, myCreature[k] || 0]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCreature?.gold, myCreature?.silver, myCreature?.electrum, myCreature?.copper]);

  const applyHp = (isDamage) => {
    if (!canEdit) return;
    const amount = parseInt(hpInput) || 0;
    if (!amount) return;
    const prevHp = Number(myCreature.currentHp) || 0;
    const curTemp = Number(myCreature.tempHp) || 0;
    let nextTemp = curTemp;
    let newHp = prevHp;
    if (isDamage) {
      const absorbed = Math.min(curTemp, amount);
      nextTemp = curTemp - absorbed;
      const remDmg = amount - absorbed;
      newHp = Math.max(0, prevHp - remDmg);
    } else {
      newHp = Math.min(myCreature.maxHp || 0, prevHp + amount);
    }
    const curConds = Array.isArray(myCreature.conditions) ? myCreature.conditions : [];
    const patch = { currentHp: newHp, tempHp: nextTemp };
    if (newHp <= 0) {
      const nextConds = curConds.filter(c => c !== 'Concentración');
      if (!nextConds.includes('Inconsciente')) nextConds.push('Inconsciente');
      patch.conditions = nextConds;
    } else if (prevHp <= 0 && newHp > 0) {
      patch.conditions = curConds.filter(c => c !== 'Inconsciente');
      patch.deathSaves = { successes: 0, failures: 0 };
    }
    setFlashCls(isDamage ? 'flash-damage' : 'flash-heal');
    setTimeout(() => setFlashCls(''), 700);
    setHpInput('');
    upd(patch);
  };

  const toggleCondition = (cond) => {
    if (!canEdit) return;
    const current = myCreature.conditions || [];
    const next = current.includes(cond) ? current.filter(c => c !== cond) : [...current, cond];
    upd({ conditions: next });
  };

  if (loading) return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <i className="ph-bold ph-circle-notch text-[#8b6914] text-3xl animate-spin"></i>
        <p className="font-cinzel text-[#8b6914] text-xs">Conectando…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="text-center">
        <i className="ph-bold ph-wifi-slash text-[#7a1c1c] text-3xl mb-3"></i>
        <p className="text-[#8b6914] text-sm">{error}</p>
      </div>
    </div>
  );

  if (ended) return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="text-center">
        <i className="ph-bold ph-moon text-[#8b6914] text-3xl mb-3"></i>
        <p className="font-cinzel text-[#d4aa70] text-sm font-bold mb-1">Sesión terminada</p>
        <p className="text-[#8b6914] text-xs">¡Hasta la próxima aventura!</p>
      </div>
    </div>
  );

  if (!myCreature) return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <p className="text-[#8b6914] text-sm">No se encontró tu personaje.</p>
    </div>
  );

  const visibleCombatInfo = useMemo(() => computePlayerVisibleCombatInfo({
    combatInfo,
    tacticalBoard,
    myCreature,
    partyInfo,
    controlledCreatures,
  }), [combatInfo, tacticalBoard, myCreature, partyInfo, controlledCreatures]);

  const { round, turnIndex, activeCreatureId, activeGroupId, activeCreatureName, sortedCreatures = [] } = visibleCombatInfo || {};
  const hpPct     = ((myCreature.currentHp || 0) / Math.max(myCreature.maxHp || 1, 1)) * 100;
  const isDead    = (myCreature.currentHp || 0) <= 0;
  const classIcon = getClassIconUrl(myCreature.characterClass);
  const isMyTurnNow = (round || 0) > 0 && (
    activeCreatureId
      ? activeCreatureId === myCreature.id
      : (turnIndex >= 0 && sortedCreatures[turnIndex]?.id === myCreature.id)
  );
  const activeConcentration = myCreature.concentrationSpell || '';

  return (
    <div className="min-h-screen bg-[#1a1008] flex justify-center selection:bg-[#8b6914]/30">
    {isMyTurnNow && <div className="pv-turn-vignette" aria-hidden="true" />}
    <div className="w-full flex flex-col bg-[#f2e8d5]" style={{ maxWidth: '400px' }}>

      {/* ── Compact sticky header ── */}
      <header className="header-gradient sticky top-0 z-30 px-3 py-2.5 border-b border-[#8b6914]/40"
        style={{ boxShadow: '0 2px 0 rgba(139,105,20,0.25), 0 4px 20px rgba(0,0,0,0.55)' }}
      >
        <div className="flex items-stretch gap-3">

          {/* Left: class icon + text stack */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span
              className="flex-shrink-0 self-start mt-0.5 flex items-center justify-center w-7 h-7 rounded-full"
              style={{
                background: 'radial-gradient(circle, rgba(212,170,112,0.18) 0%, rgba(139,105,20,0.10) 100%)',
                border: '1px solid rgba(212,170,112,0.35)',
                boxShadow: '0 0 8px rgba(212,170,112,0.15)',
              }}
            >
              {classIcon ? (
                <img src={classIcon} alt={myCreature.characterClass} className="w-4 h-4"
                  style={{ filter: 'brightness(10) sepia(0.3) saturate(0.8) opacity(0.85)' }} />
              ) : (
                <i className="ph-bold ph-shield-star text-sm"
                  style={{ color: '#d4aa70', filter: 'drop-shadow(0 0 3px rgba(212,170,112,0.5))' }} />
              )}
            </span>

            <div className="flex flex-col justify-center gap-0.5 flex-1 min-w-0">
              <h1
                className="font-cinzel font-bold text-base leading-tight truncate tracking-wide"
                style={{
                  color: '#f2e0b6',
                  textShadow: '0 1px 10px rgba(212,170,112,0.55), 0 0 2px rgba(0,0,0,0.8)',
                }}
              >
                {myCreature.name}
              </h1>

              {(myCreature.characterClass || getSpecialFacetBadges(myCreature, { isPlayerView: true }).length > 0) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {myCreature.characterClass && (
                    <span className="text-[10px] font-medium truncate"
                      style={{ color: '#a07830', letterSpacing: '0.04em' }}>
                      {myCreature.characterClass}
                      {(myCreature.characterSubclass || myCreature.subclass) ? ` · ${myCreature.characterSubclass || myCreature.subclass}` : ''}
                      {myCreature.characterLevel > 0 && ` · Nv. ${myCreature.characterLevel}`}
                    </span>
                  )}
                  {getSpecialFacetBadges(myCreature, { isPlayerView: true }).filter(b => b.title).map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => setActiveTab('especial')}
                      title={`${badge.title} (${badge.category.label}) — clic para abrir`}
                      className="inline-flex items-center text-[9px] font-cinzel font-bold px-1.5 py-0 rounded-full border"
                      style={{ color: '#f2e0b6', backgroundColor: 'rgba(212,168,75,0.2)', borderColor: 'rgba(212,168,75,0.5)' }}
                    >
                      <span>{badge.title}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap">
                {round > 0 && (
                  <span className="round-counter text-[10px] leading-none">{round}</span>
                )}
                {activeCreatureName && (
                  <span className="flex items-center gap-1"
                    style={{ color: '#5aaa5a', fontSize: '10px', fontWeight: 500 }}>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#5aaa5a] animate-pulse flex-shrink-0"></span>
                    <span className="truncate max-w-[110px]">{activeCreatureName}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Theme toggle + Back to full player view */}
          <div className="flex-shrink-0 self-start mt-0.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setExportSheetOpen(true)}
              className="flex items-center justify-center w-7 h-7 rounded transition-colors"
              style={{
                background: 'rgba(139,105,20,0.12)',
                border: '1px solid rgba(212,168,75,0.3)',
                color: '#f2d08b',
              }}
              title="Exportar / imprimir hoja de personaje (PDF A4)"
              aria-label="Exportar hoja de personaje a PDF"
            >
              <i className="ph-bold ph-file-pdf text-sm" />
            </button>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex items-center justify-center w-7 h-7 rounded transition-colors"
                style={{
                  background: 'rgba(139,105,20,0.12)',
                  border: '1px solid rgba(212,168,75,0.3)',
                  color: '#f2d08b',
                }}
                title={isDark ? 'Cambiar a tema Pergamino (claro)' : 'Cambiar a tema Grimorio Oscuro'}
                aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              >
                <i className={`ph-bold ${isDark ? 'ph-sun' : 'ph-moon-stars'} text-sm`} />
              </button>
            )}
            <button
              onClick={() => {
                const url = new URL(window.location.href);
                url.searchParams.delete('mode');
                window.location.href = url.toString();
              }}
              className="flex items-center justify-center w-7 h-7 rounded transition-colors"
              style={{
                background: 'rgba(139,105,20,0.08)',
                border: '1px solid rgba(139,105,20,0.25)',
                color: '#a07830',
              }}
              title="Vista completa"
            >
              <i className="ph-bold ph-arrows-out text-sm" />
            </button>
          </div>

          {/* Right: special emblem (~50% size) beside token avatar or legacy portrait */}
          {(() => {
            const badges = getSpecialFacetBadges(myCreature, { isPlayerView: true });
            if (badges.length === 0 && !myCreature.token && !myCreature.photoUrl) return null;
            return (
              <div className="flex-shrink-0 flex items-center gap-1">
                {badges.map(badge => (
                  <button
                    key={badge.id}
                    type="button"
                    onClick={() => setActiveTab('especial')}
                    title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label} — clic para abrir Especial`}
                    className="flex-shrink-0 self-end hover:scale-110 transition-transform focus:outline-none rounded-full"
                  >
                    <SpecialEmblem badge={badge} size="sm" />
                  </button>
                ))}
                {myCreature.token ? (
                  <TokenAvatar
                    token={myCreature.token}
                    tokenFrame={myCreature.tokenFrame || 'auto'}
                    tokenMode={myCreature.tokenMode || 'circle'}
                    creatureType={myCreature.type}
                    name={myCreature.name}
                    size="md"
                    isDead={isDead}
                  />
                ) : myCreature.photoUrl && (
            <div
              className="flex-shrink-0 relative"
              style={{
                width: '60px',
                height: '64px',
                borderRadius: '4px',
                padding: '2px',
                background: `linear-gradient(145deg, #c8a040, #6b4010, #c8a040)`,
                boxShadow: '0 0 0 1px rgba(0,0,0,0.6), 0 4px 14px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,220,120,0.3)',
              }}
            >
              {/* HP-state glow on the frame */}
              <div className="absolute inset-0 rounded pointer-events-none" style={{
                boxShadow: isDead
                  ? 'inset 0 0 8px rgba(122,28,28,0.6)'
                  : hpPct <= 25
                  ? 'inset 0 0 8px rgba(180,60,20,0.5)'
                  : hpPct <= 50
                  ? 'inset 0 0 6px rgba(160,120,20,0.4)'
                  : 'inset 0 0 6px rgba(60,120,60,0.3)',
              }} />
              <img
                src={myCreature.photoUrl}
                alt={myCreature.name}
                onError={e => { e.currentTarget.parentElement.style.display = 'none'; }}
                className="w-full h-full object-cover"
                style={{
                  borderRadius: '2px',
                  filter: 'sepia(0.12) contrast(1.06) brightness(0.96)',
                  boxShadow: 'inset 0 0 12px rgba(0,0,0,0.35)',
                }}
              />
              {/* Varnish sheen overlay */}
              <div className="absolute inset-0 pointer-events-none" style={{
                borderRadius: '2px',
                background: 'linear-gradient(135deg, rgba(255,230,150,0.10) 0%, transparent 50%, rgba(0,0,0,0.08) 100%)',
              }} />
            </div>
                )}
              </div>
            );
          })()}

        </div>
      </header>

      {/* ── Coin toast ── */}
      {coinToast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-[#2a5c1a] text-white px-4 py-2 rounded-xl shadow-xl text-xs font-bold">
          <i className="ph-bold ph-coins text-[#a8e090]"></i>
          <span>{coinToast}</span>
        </div>
      )}

      <main className="flex-1 flex flex-col gap-2 p-2">

        {/* ── HP + Conditions card ── */}
        <div className={`bg-[#faf4e8] rounded-xl border-2 border-[#1a3a6b]/30 p-3 shadow-sm ${flashCls}`}>

          {/* HP row */}
          <div className="flex items-end gap-2 mb-1.5">
            <span className={`font-cinzel font-black text-3xl leading-none select-none ${
              isDead ? 'hp-val-dead' :
              hpPct <= 25 ? 'hp-val-crit' :
              hpPct <= 50 ? 'hp-val-bloodied' :
              'hp-val-healthy'
            }`}>
              {myCreature.currentHp}
            </span>
            <span className="text-[#a08060] text-xs font-mono font-bold leading-none mb-1">/ {myCreature.maxHp}</span>
            {isDead && <i className="ph-bold ph-skull text-[#6b1c1c] text-sm opacity-60 mb-0.5"></i>}
            {(myCreature.tempHp || 0) > 0 && (
              <span className="ml-auto flex items-center gap-1 font-cinzel text-xs font-bold text-[#1a3a6b]">
                <i className="ph-bold ph-shield-plus text-xs"></i>
                {myCreature.tempHp}
                <span className="text-[8px] font-bold uppercase tracking-wide opacity-70">temp</span>
              </span>
            )}
          </div>

          <HpBar currentHp={myCreature.currentHp} maxHp={myCreature.maxHp} />

          {/* HP input */}
          {canEdit && (
            <div className="flex items-stretch gap-1.5 mt-2">
              <input
                type="number" placeholder="0" min="0"
                value={hpInput}
                onChange={e => setHpInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') applyHp(true); }}
                className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/40 rounded text-center text-sm font-cinzel font-bold focus:border-[#8b6914] focus:outline-none transition-colors text-[#2c1a0e] py-1"
              />
              <button onClick={() => applyHp(false)} className="hp-btn-heal w-9 py-1" title="Curar">
                <i className="ph-bold ph-heart text-sm"></i>
              </button>
              <button onClick={() => applyHp(true)} className="hp-btn-dmg w-9 py-1" title="Dañar">
                <i className="ph-bold ph-sword text-sm"></i>
              </button>
            </div>
          )}

          {/* Death saves — shown when at 0 HP */}
          {isDead && myCreature.type === 'player' && (
            <div className="death-saves-panel mt-2">
              <div className="font-cinzel text-[8px] uppercase tracking-wider font-bold text-[#7a1c1c] mb-2 flex items-center gap-1.5">
                <i className="ph-bold ph-skull text-xs"></i>
                Salvaciones contra Muerte
              </div>
              <div className="flex justify-between items-center gap-2">
                {[
                  { type: 'successes', label: 'Éxitos', cls: 'success-filled', icon: 'ph-check' },
                  { type: 'failures',  label: 'Fallos',  cls: 'failure-filled', icon: 'ph-x'     },
                ].map(({ type, label, cls, icon }) => {
                  const cur = myCreature.deathSaves?.[type] || 0;
                  return (
                  <div key={type} className="flex flex-col items-center gap-1">
                    <span className="font-cinzel text-[7.5px] font-bold uppercase tracking-wider text-[#6b4c2a]">{label}</span>
                    <div className="flex gap-1">
                      {[0, 1, 2].map(i => {
                        const filled = i < cur;
                        return (
                          <button
                            key={i}
                            onClick={() => {
                              if (!canEdit) return;
                              const nv = cur > i ? i : i + 1;
                              upd({ deathSaves: { ...myCreature.deathSaves, [type]: nv } });
                            }}
                            className={`death-save-dot ${filled ? cls : ''} ${!canEdit ? 'cursor-default' : ''}`}
                            title={canEdit ? `${label} ${i + 1}` : undefined}
                          >
                            {filled && <i className={`ph-bold ${icon} text-white`} style={{ fontSize: '8px' }}></i>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Conditions + quick Rest button */}
          {((myCreature.conditions || []).length > 0 || canEdit) && (
            <div className="flex flex-wrap items-center gap-1 mt-2">
              {(myCreature.conditions || []).map(cond => (
                <button
                  key={cond}
                  onClick={() => toggleCondition(cond)}
                  className={`inline-flex items-center gap-1 text-[10px] bg-[#4a1c6b]/10 text-[#4a1c6b] border border-[#4a1c6b]/30 rounded px-1.5 py-0.5 transition-opacity ${canEdit ? 'hover:opacity-60' : 'cursor-default'}`}
                  title={canEdit ? 'Clic para quitar' : undefined}
                >
                  <ConditionIcon condition={cond} size={11} />
                  {cond}
                </button>
              ))}
              {canEdit && (
                <select
                  className="bg-[#faf4e8] text-[#6b4c2a] text-[10px] uppercase font-bold rounded border border-[#8b6914]/30 px-1 py-0.5 appearance-none cursor-pointer hover:bg-[#e0ccaa] focus:outline-none"
                  onChange={e => { if (e.target.value) toggleCondition(e.target.value); e.target.value = ''; }}
                  value=""
                >
                  <option value="">+ Estado</option>
                  {CONDITIONS.filter(c => !(myCreature.conditions || []).includes(c)).map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
              <div className="relative ml-auto">
                <button
                  type="button"
                  onClick={() => setRestMenuOpen(v => !v)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6b4c2a] bg-[#f5e7cb] hover:bg-[#ebd4a6] border border-[#8b6914]/35 rounded px-2 py-0.5 transition-colors"
                  title="Solicitar descanso corto o largo al DM"
                >
                  <i className="ph-bold ph-campfire text-[11px] text-[#8b5a14]" />
                  Descanso
                  <i className="ph-bold ph-caret-down text-[9px] opacity-70" />
                </button>
                {restMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 z-30 w-36 rounded-lg bg-[#faf4e8] border border-[#8b6914]/50 shadow-xl py-1 flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setRestMenuOpen(false);
                        setRequestModal({ kind: 'rest', data: { suggested: 'short' } });
                      }}
                      className="px-2.5 py-1.5 text-left text-[11px] font-bold text-[#2c1a0e] hover:bg-[#e8d4a8] flex items-center gap-1.5"
                    >
                      <i className="ph-bold ph-coffee text-[#8b5a14]"></i>
                      Descanso corto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRestMenuOpen(false);
                        setRequestModal({ kind: 'rest', data: { suggested: 'long' } });
                      }}
                      className="px-2.5 py-1.5 text-left text-[11px] font-bold text-[#2c1a0e] hover:bg-[#e8d4a8] flex items-center gap-1.5"
                    >
                      <i className="ph-bold ph-moon-stars text-[#1a3a6b]"></i>
                      Descanso largo
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Active concentration badge */}
          {activeConcentration && (
            <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#241630] border border-[#c084fc]/50 text-[#f3e8ff] text-[10px] shadow-sm">
              <span className="flex items-center gap-1.5 min-w-0">
                <i className="ph-bold ph-sparkle text-[#d8b4fe] text-xs flex-shrink-0" />
                <span className="truncate font-bold">Concentración: {activeConcentration}</span>
              </span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => upd({
                    concentrationSpell: '',
                    conditions: (myCreature.conditions || []).filter(c => c !== 'Concentración'),
                  })}
                  className="text-[#d8b4fe] hover:text-white px-1 leading-none font-bold"
                  title="Soltar concentración"
                >
                  ×
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── Initiative order (collapsible) ── */}
        <div className="sidebar-panel rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setInitiativeOpen(o => !o)}
            className="sidebar-panel-header w-full px-3 py-2 flex items-center gap-2 text-left"
          >
            <i className="ph-bold ph-list-numbers text-[#6b4c2a] text-sm flex-shrink-0"></i>
            <span className="sidebar-chapter-heading text-xs flex-1">Iniciativa</span>
            {round > 0 && (
              <span className="font-cinzel text-[#5a3410] text-[10px] font-bold mr-1">Ronda {round}</span>
            )}
            <i className={`ph-bold ${initiativeOpen ? 'ph-caret-up' : 'ph-caret-down'} text-[#6b4c2a] text-xs flex-shrink-0`}></i>
          </button>

          {initiativeOpen && (
            <div className="p-1.5 flex flex-col gap-0.5 max-h-48 overflow-y-auto custom-scrollbar">
              {sortedCreatures.length === 0 ? (
                <p className="text-[#5a3410] text-xs text-center py-3 italic">Combate no iniciado.</p>
              ) : (
                sortedCreatures.map((c, idx) => {
                  const isActive = activeCreatureId
                    ? (c.id === activeCreatureId || Boolean(activeGroupId && c.groupId === activeGroupId))
                    : idx === turnIndex;
                  const isMe     = c.id === myCreature.id;
                  const isPlayer = c.type === 'player';
                  const isDefeated = isPlayer ? (c.currentHp ?? 1) <= 0 : Boolean(c.isDefeated);
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors ${
                        isActive
                          ? 'bg-[#1a3a1a]/50 border border-[#3d7a3d]/50'
                          : isMe
                          ? 'bg-[#1a2c4a]/20 border border-[#3d5a7a]/20'
                          : 'border border-transparent'
                      } ${isDefeated ? 'opacity-60' : ''}`}
                    >
                      <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isActive ? 'bg-[#5aaa5a] animate-pulse' : 'bg-transparent'}`} />
                      <span className="text-[#5a3410] font-mono w-4 text-right flex-shrink-0 text-[10px]">{c.initiative}</span>
                      {c.token ? (
                        <TokenAvatar
                          token={c.token}
                          tokenFrame={c.tokenFrame || 'auto'}
                          tokenMode={c.tokenMode || 'circle'}
                          creatureType={c.type}
                          name={c.name}
                          size="xs"
                          isTurn={isActive}
                          isDead={isDefeated}
                        />
                      ) : (
                        <span className="flex-shrink-0 text-sm leading-none">{getTypeIcon(c.type, c.characterClass)}</span>
                      )}
                      <span className={`flex-1 min-w-0 truncate ${isMe ? 'font-bold text-[#1a2c4a]' : 'text-[#2c1a0e]'} ${isDefeated ? 'line-through' : ''}`}>
                        {c.name}{isMe ? ' (tú)' : ''}
                      </span>
                      {isPlayer && (
                        <span className={`font-mono flex-shrink-0 text-[10px] ${
                          (c.currentHp / Math.max(c.maxHp, 1)) > 0.5 ? 'text-[#1a5c2a]' :
                          (c.currentHp / Math.max(c.maxHp, 1)) > 0.25 ? 'text-[#6b4c00]' : 'text-[#8b1c1c]'
                        }`}>
                          {c.currentHp}/{c.maxHp}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* ── Detail tabs ── */}
        <div className="sidebar-panel rounded-xl overflow-hidden">
          <div className="sidebar-panel-header px-2 py-2 flex items-center gap-1">
            {POPUP_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(prev => prev === tab.id ? null : tab.id)}
                className={`flex items-center justify-center w-8 h-8 rounded transition-colors flex-shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-[#3d2512] text-[#f2e0b6]'
                    : 'text-[#6b4c2a] hover:bg-[#e0ccaa]/60 hover:text-[#2c1a0e]'
                }`}
                title={tab.label}
              >
                <i className={`ph-bold ${tab.icon} text-sm`}></i>
              </button>
            ))}
            {!canEdit && (
              <span className="ml-auto text-[9px] text-[#8b6914] flex items-center gap-0.5 pr-1">
                <i className="ph-bold ph-eye text-[10px]"></i>
                Solo lectura
              </span>
            )}
          </div>

          {activeTab && (
            <div className="px-3 pb-3">
              {activeTab === 'chat' ? (
                <div className="h-[360px] rounded-xl overflow-hidden border border-[#8b6914]/30 mt-2">
                  <VttGameLogTab
                    entries={rollLog}
                    senderName={myCreature.name}
                    isPlayer={true}
                    currentCreature={myCreature}
                    recipients={(partyInfo || []).filter(p => p.id !== myCreature.id).map(p => ({ id: p.id, name: p.name }))}
                    onSendEntry={appendRoll}
                  />
                </div>
              ) : (
                <ExpandableDetails
                creature={myCreature}
                activeTab={activeTab}
                readOnly={!canEdit}
                isPlayerView={true}
                lockClassProfile={true}
                narrow={true}
                onUpdate={(id, fields) => upd(fields)}
                onUpdateWeapon={(id, idx, field, value) => {
                  if (field !== 'selectedAmmoId' && field !== 'charges') return;
                  const w = [...(myCreature.weapons || [])];
                  w[idx] = { ...w[idx], [field]: value };
                  upd({ weapons: w });
                }}
                onAddWeapon={() => {}}
                onRemoveWeapon={() => {}}
                onToggleResistance={() => {}}
                onToggleImmunity={() => {}}
                onToggleVulnerability={() => {}}
                onToggleArmorProf={() => {}}
                onToggleWeaponProf={() => {}}
                onAddSpell={() => {}}
                onAddSpells={(id, spells) => {
                  const cur = new Set(myCreature.spells || []);
                  spells.forEach(s => cur.add(s));
                  upd({ spells: [...cur] });
                }}
                onRemoveSpell={(id, name) => upd({ spells: (myCreature.spells || []).filter(s => s !== name) })}
                onSetCharacterClass={() => {}}
                onSetCreatureLevel={() => {}}
                onUpdateClassResource={(id, name, current) =>
                  upd({ classResources: { ...myCreature.classResources, [name]: { ...myCreature.classResources?.[name], current } } })
                }
                onUpdateClassResourceMax={() => {}}
                onApplyRest={() => {}}
                onAddNote={(id) => {
                  const note = { id: crypto.randomUUID?.() ?? Date.now().toString(36), text: '' };
                  upd({ notes: [...(myCreature.notes || []), note] });
                }}
                onRemoveNote={(id, noteId) => upd({ notes: (myCreature.notes || []).filter(n => n.id !== noteId) })}
                onUpdateNote={(id, noteId, text) => upd({ notes: (myCreature.notes || []).map(n => n.id === noteId ? { ...n, text } : n) })}
                onAddItem={() => {}}
                onRemoveItem={(id, itemId) => upd({ items: (myCreature.items || []).filter(i => i.id !== itemId) })}
                onUpdateItem={(id, itemId, field, value) => {
                  if (field !== 'quantity') return;
                  const target = (myCreature.items || []).find(i => i.id === itemId);
                  if (!target) return;
                  const curQty = Number(target.quantity) || 0;
                  const nextQty = Math.max(0, Math.min(curQty, Number(value) || 0));
                  upd({ items: (myCreature.items || []).map(i => i.id === itemId ? { ...i, quantity: nextQty } : i) });
                }}
                  onRequestDM={(kind, data = {}) => setRequestModal({ kind, data })}
                />
              )}
            </div>
          )}
        </div>

      </main>

      {requestModal && (
        <PlayerRequestModal
          initialKind={requestModal.kind}
          initialData={requestModal.data || {}}
          myRequests={myRequests}
          onSubmit={submitRequest}
          onCancelRequest={cancelRequest}
          onClose={() => setRequestModal(null)}
        />
      )}

      {exportSheetOpen && myCreature && (
        <Suspense fallback={null}>
          <CharacterSheetExportModal
            creature={myCreature}
            onClose={() => setExportSheetOpen(false)}
          />
        </Suspense>
      )}

      <DiceTray />
    </div>
    </div>
  );
}

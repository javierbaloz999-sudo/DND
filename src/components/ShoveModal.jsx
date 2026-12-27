import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import TokenAvatar from './TokenAvatar.jsx';
import { rollDice } from '../utils/dice.js';
import { ModalCornerFiligree } from './vtt/VttOrnaments.jsx';

function getAbilityMod(creature, key) {
  const raw = parseInt(creature?.stats?.[key], 10);
  return Number.isNaN(raw) ? 0 : Math.floor((raw - 10) / 2);
}

function getSkillBonus(creature, skillKey, abilityKey) {
  const mod = getAbilityMod(creature, abilityKey);
  const pb = Number(creature?.profBonus) || 2;
  const prof = creature?.skillProfs?.[skillKey] || creature?.skills?.[skillKey];
  if (prof === 'expert' || prof === 2) return mod + pb * 2;
  if (prof) return mod + pb;
  return mod;
}

/**
 * BG3-style Shove (Empujar / Derribar) contested check modal:
 * Attacker rolls Athletics vs Target's higher of Athletics / Acrobatics.
 * On success, pushes the target token 5 ft or 10 ft away on the map (or knocks them Prone).
 */
export default function ShoveModal({
  attacker,
  target,
  onPushTarget,     // (targetId, distanceFt) => void
  onKnockProne,     // (targetId) => void
  onSpendAction,    // () => void
  onSendLogEntry = null,
  onClose,
}) {
  const [shoveMode, setShoveMode] = useState('push5'); // 'push5' | 'push10' | 'prone'
  const [rolling, setRolling] = useState(false);
  const [contest, setContest] = useState(null); // { atkD20, atkTotal, defD20, defTotal, defSkillLabel, success }

  const atkBonus = useMemo(() => getSkillBonus(attacker, 'athletics', 'str'), [attacker]);
  const defInfo = useMemo(() => {
    const ath = getSkillBonus(target, 'athletics', 'str');
    const acr = getSkillBonus(target, 'acrobatics', 'dex');
    return acr > ath
      ? { bonus: acr, label: 'Acrobacias' }
      : { bonus: ath, label: 'Atletismo' };
  }, [target]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!attacker || !target) return null;

  const fmtSign = (n) => (n >= 0 ? `+${n}` : `${n}`);

  const handleRollContest = () => {
    setRolling(true);
    onSpendAction?.();
    rollDice(
      '2d20',
      `Empujar · ${attacker.name} vs ${target.name}`,
      (_total, rolls) => {
        const arr = Array.isArray(rolls) ? rolls : [];
        const atkD20 = typeof arr[0] === 'number' ? arr[0] : (Math.floor(Math.random() * 20) + 1);
        const defD20 = typeof arr[1] === 'number' ? arr[1] : (Math.floor(Math.random() * 20) + 1);
        const atkTotal = atkD20 + atkBonus;
        const defTotal = defD20 + defInfo.bonus;
        const success = atkTotal > defTotal;

        setContest({ atkD20, atkTotal, defD20, defTotal, defSkillLabel: defInfo.label, success });
        setRolling(false);

        if (success) {
          if (shoveMode === 'prone') {
            onKnockProne?.(target.id);
          } else {
            onPushTarget?.(target.id, shoveMode === 'push10' ? 10 : 5);
          }
        }

        if (onSendLogEntry) {
          const outcomeText = success
            ? (shoveMode === 'prone'
                ? `**¡ÉXITO!** ${target.name} queda **Derribado**.`
                : `**¡ÉXITO!** Empuja a ${target.name} **${shoveMode === 'push10' ? 10 : 5} ft**.`)
            : `**FALLO** (${target.name} resiste el empujón).`;
          onSendLogEntry({
            id: `shove_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            kind: 'chat',
            name: attacker.name || 'DM',
            text: `💪 ${attacker.name} intenta **Empujar** a ${target.name} (Atletismo ${atkTotal} vs ${defInfo.label} ${defTotal}) → ${outcomeText}`,
            ts: Date.now(),
          });
        }
      },
      null,
      { force: true, skipLog: true }
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[74] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Empujar objetivo"
    >
      <div
        className={`relative w-full max-w-md rounded-2xl vtt-panel-stone border-2 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6] transition-colors ${
          contest?.success === true
            ? 'border-[#4ade80]/80 vtt-modal-hit-flash'
            : contest?.success === false
              ? 'border-[#f87171]/75 vtt-modal-miss-shake'
              : 'border-[#d4a84b]/75'
        }`}
        onClick={e => e.stopPropagation()}
      >
        <ModalCornerFiligree color="#fb923c" />
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#2c1a0e] via-[#1f130a] to-[#28190d] border-b border-[#8b6914]/45 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-hand-palm text-lg text-[#fb923c]"></i>
            <h2 className="font-cinzel font-bold text-base text-[#f5d07a]">Empujar (Shove)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/45 text-[#e8d4a8] flex items-center justify-center"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {/* Effect choice */}
          {!contest && (
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'push5', label: 'Empujar 5 ft', icon: 'ph-arrow-right' },
                { id: 'push10', label: 'Empujar 10 ft', icon: 'ph-arrows-out-line-horizontal' },
                { id: 'prone', label: 'Derribar', icon: 'ph-arrow-down' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShoveMode(opt.id)}
                  className={`px-2 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 transition-all ${
                    shoveMode === opt.id
                      ? 'bg-[#3b2210] border-[#f5d07a] text-[#fef3c7] shadow'
                      : 'bg-[#140d07] border-[#8b6914]/35 text-[#c9a96e] hover:border-[#d4a84b]/65'
                  }`}
                >
                  <i className={`ph-bold ${opt.icon} text-sm text-[#fb923c]`}></i>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Contested Face-to-Face Matchup */}
          <div className="rounded-xl border border-[#d4a84b]/50 bg-gradient-to-r from-[#2c150c] via-[#191009] to-[#131d2b] p-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Attacker */}
            <div className="flex items-center gap-2 min-w-0">
              {attacker.token ? (
                <TokenAvatar token={attacker.token} tokenFrame={attacker.tokenFrame} tokenMode={attacker.tokenMode} creatureType={attacker.type} name={attacker.name} size="md" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#3a1d10] border border-[#d4a84b]/60 flex items-center justify-center font-cinzel text-xs font-bold text-[#fde68a] flex-shrink-0">
                  {(attacker.name || '?').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-cinzel text-xs font-bold text-[#fde68a] truncate">{attacker.name}</div>
                <div className="text-[10px] font-mono tabular-nums text-[#d8c39e]">Atletismo {fmtSign(atkBonus)}</div>
                {contest && (
                  <div className="text-xs font-mono tabular-nums font-black text-white mt-0.5">
                    {contest.atkD20}{fmtSign(atkBonus)} = <span className="text-[#fde68a]">{contest.atkTotal}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Center Emblem */}
            <div className="flex flex-col items-center justify-center flex-shrink-0">
              <div
                className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-all shadow-md ${
                  contest?.success === true
                    ? 'bg-[#14532d]/95 border-[#4ade80] text-[#bbf7d0] shadow-[0_0_12px_rgba(74,222,128,0.4)]'
                    : contest?.success === false
                      ? 'bg-[#7f1d1d]/90 border-[#f87171] text-[#fecaca]'
                      : 'bg-[#2b170b] border-[#fb923c]/75 text-[#fb923c]'
                }`}
              >
                <i
                  className={`ph-bold text-base ${
                    contest?.success === true
                      ? 'ph-check'
                      : contest?.success === false
                        ? 'ph-shield'
                        : 'ph-hand-palm'
                  }`}
                ></i>
              </div>
              {!contest && (
                <span className="font-cinzel text-[8px] font-black tracking-[0.2em] text-[#b89f7d] mt-0.5">
                  VS
                </span>
              )}
            </div>

            {/* Target */}
            <div className="flex items-center justify-end gap-2 min-w-0 text-right">
              <div className="min-w-0">
                <div className="font-cinzel text-xs font-bold text-[#f2e0b6] truncate">{target.name}</div>
                <div className="text-[10px] font-mono tabular-nums text-[#c9a96e]">{defInfo.label} {fmtSign(defInfo.bonus)}</div>
                {contest && (
                  <div className="text-xs font-mono tabular-nums font-black text-white mt-0.5">
                    {contest.defD20}{fmtSign(defInfo.bonus)} = <span className="text-[#bae6fd]">{contest.defTotal}</span>
                  </div>
                )}
              </div>
              {target.token ? (
                <TokenAvatar token={target.token} tokenFrame={target.tokenFrame} tokenMode={target.tokenMode} creatureType={target.type} name={target.name} size="md" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#1b2838] border border-[#8b6914]/60 flex items-center justify-center font-cinzel text-xs font-bold text-[#f2d08b] flex-shrink-0">
                  {(target.name || '?').slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
          </div>

          {contest && (
            <div
              className={`rounded-xl px-3 py-2 text-center text-xs font-extrabold border ${
                contest.success
                  ? 'bg-[#14532d]/70 border-[#4ade80]/60 text-[#dcfce7]'
                  : 'bg-[#7f1d1d]/70 border-[#f87171]/60 text-[#fecaca]'
              }`}
            >
              {contest.success
                ? (shoveMode === 'prone'
                    ? `¡${target.name} ha sido derribado!`
                    : `¡${target.name} empujado ${shoveMode === 'push10' ? 10 : 5} ft en el mapa!`)
                : `${target.name} resiste el empujón.`}
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d8c39e] text-xs font-bold"
          >
            {contest ? 'Cerrar' : 'Cancelar'}
          </button>
          {!contest && (
            <button
              type="button"
              disabled={rolling}
              onClick={handleRollContest}
              className="min-w-[175px] justify-center px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#b45309] to-[#d97706] hover:brightness-110 disabled:opacity-45 border border-[#fbbf24]/60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg"
            >
              <i className={`ph-bold ${rolling ? 'ph-spinner animate-spin' : 'ph-hand-palm'} text-sm`}></i>
              <span>{rolling ? 'Tirando…' : 'Lanzar Empujón'}</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

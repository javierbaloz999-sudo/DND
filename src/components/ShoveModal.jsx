import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import TokenAvatar from './TokenAvatar.jsx';
import { rollDice } from '../utils/dice.js';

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
        const success = atkTotal >= defTotal;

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
      { force: true }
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
        className="w-full max-w-md rounded-2xl bg-[#181009] border-2 border-[#d4a84b]/75 shadow-2xl flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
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

          {/* Contested Matchup */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-[#22150b] border border-[#d4a84b]/45 p-2.5 flex items-center gap-2">
              {attacker.token ? (
                <TokenAvatar token={attacker.token} tokenFrame={attacker.tokenFrame} tokenMode={attacker.tokenMode} creatureType={attacker.type} name={attacker.name} size="sm" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#2c1a0e] flex items-center justify-center text-[10px] font-bold text-[#f5d07a]">
                  {(attacker.name || '?').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f2e0b6] truncate">{attacker.name}</div>
                <div className="text-[10px] font-mono text-[#c9a96e]">Atletismo {fmtSign(atkBonus)}</div>
                {contest && (
                  <div className="text-xs font-mono font-black text-white mt-0.5">
                    {contest.atkD20}{fmtSign(atkBonus)} = <span className="text-[#f5d07a]">{contest.atkTotal}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#22150b] border border-[#8b6914]/45 p-2.5 flex items-center gap-2">
              {target.token ? (
                <TokenAvatar token={target.token} tokenFrame={target.tokenFrame} tokenMode={target.tokenMode} creatureType={target.type} name={target.name} size="sm" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#2c1a0e] flex items-center justify-center text-[10px] font-bold text-[#f5d07a]">
                  {(target.name || '?').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f2e0b6] truncate">{target.name}</div>
                <div className="text-[10px] font-mono text-[#c9a96e]">{defInfo.label} {fmtSign(defInfo.bonus)}</div>
                {contest && (
                  <div className="text-xs font-mono font-black text-white mt-0.5">
                    {contest.defD20}{fmtSign(defInfo.bonus)} = <span className="text-[#bae6fd]">{contest.defTotal}</span>
                  </div>
                )}
              </div>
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

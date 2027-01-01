import { useState, useEffect } from 'react';
import { rollDice } from '../utils/dice.js';

export default function ConcentrationModal({
  concCheck,
  queueCount = 1,
  rollLog = [],
  onSendLogEntry = null,
  onBreakConcentration,
  onClose,
}) {
  const [advMode, setAdvMode] = useState('normal'); // 'dis' | 'normal' | 'adv'
  const [rollResult, setRollResult] = useState(null); // { total, passed, rolls, mod, fromPlayer, advMode }
  const [pendingRequestId, setPendingRequestId] = useState(null);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    setRollResult(null);
    setPendingRequestId(null);
    setAdvMode('normal');
    setRolling(false);
  }, [concCheck?.id, concCheck?.creatureId, concCheck?.dc]);

  useEffect(() => {
    if (!pendingRequestId || !concCheck || !Array.isArray(rollLog)) return;
    const match = rollLog.find(
      e => e?.kind === 'save_result' && e.requestId === pendingRequestId
    );
    if (!match) return;
    const total = Number(match.total) || 0;
    setRollResult({
      total,
      passed: total >= concCheck.dc,
      d20: match.d20 ?? null,
      fromPlayer: true,
      advMode,
    });
  }, [rollLog, pendingRequestId, concCheck, advMode]);

  useEffect(() => {
    if (!concCheck) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [concCheck, onClose]);

  if (!concCheck) return null;

  const conMod = Number(concCheck.conSaveMod) || 0;
  const modStr = conMod >= 0 ? `+${conMod}` : `${conMod}`;
  const exhPen = Number(concCheck.exhaustionPenalty) || 0;

  const handleRollSave = () => {
    if (rolling) return;
    const diceExpr = advMode === 'normal' ? '1d20' : '2d20';
    const modeTag = advMode === 'adv' ? ' (Ventaja)' : advMode === 'dis' ? ' (Desventaja)' : '';
    const label = `Concentración (CD ${concCheck.dc})${modeTag}: ${concCheck.name}`;
    setRolling(true);
    rollDice(
      diceExpr,
      label,
      (_tot, rawRolls) => {
        const arr = Array.isArray(rawRolls) ? rawRolls.filter(n => typeof n === 'number') : [];
        let picked;
        if (advMode === 'adv') {
          const r1 = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          const r2 = arr[1] ?? (Math.floor(Math.random() * 20) + 1);
          picked = Math.max(r1, r2);
          arr.length = 0;
          arr.push(r1, r2);
        } else if (advMode === 'dis') {
          const r1 = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          const r2 = arr[1] ?? (Math.floor(Math.random() * 20) + 1);
          picked = Math.min(r1, r2);
          arr.length = 0;
          arr.push(r1, r2);
        } else {
          picked = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          arr.length = 0;
          arr.push(picked);
        }
        const total = picked + conMod;
        setRollResult({
          total,
          passed: total >= concCheck.dc,
          rolls: [...arr],
          picked,
          mod: conMod,
          fromPlayer: false,
          advMode,
        });
        setRolling(false);
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const handleRequestPlayerRoll = () => {
    if (!onSendLogEntry || !concCheck.isPlayer) return;
    const requestId = `conc_req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const modeNote = advMode === 'adv' ? ' (con Ventaja)' : advMode === 'dis' ? ' (con Desventaja)' : '';
    const spellPart = concCheck.spellName ? `para mantener **${concCheck.spellName}**` : 'para mantener concentración';
    onSendLogEntry({
      id: requestId,
      requestId,
      kind: 'save_request',
      name: 'DM',
      saveType: 'concentration',
      ability: 'con',
      abilityLabel: 'Concentración (CON)',
      sourceTitle: concCheck.spellName ? `Concentración: ${concCheck.spellName}` : 'Concentración',
      dc: concCheck.dc,
      advMode,
      allowedCreatureIds: [concCheck.creatureId],
      allowedCreatureNames: [concCheck.name],
      text: `🧠 El DM solicita una **Salvación de Concentración (CON)**${modeNote} a ${concCheck.name} ${spellPart}.`,
      ts: Date.now(),
    });
    setPendingRequestId(requestId);
  };

  const emitDmOutcomeLog = (maintained) => {
    if (!onSendLogEntry || rollResult?.fromPlayer) return;
    const spellLabel = concCheck.spellName ? `«${concCheck.spellName}»` : 'su conjuro';
    let rollDetail = '';
    if (rollResult && Array.isArray(rollResult.rolls) && rollResult.rolls.length > 0) {
      const dicePart = rollResult.rolls.length === 2
        ? `2d20 [${rollResult.rolls.join(', ')}] (${rollResult.advMode === 'adv' ? 'Ventaja' : 'Desventaja'})`
        : `1d20 [${rollResult.rolls[0]}]`;
      rollDetail = ` (${dicePart} ${modStr} = **${rollResult.total}** vs CD ${concCheck.dc})`;
    }
    onSendLogEntry({
      id: `conc_res_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'chat',
      name: 'DM · Combate',
      text: maintained
        ? `🧠 **${concCheck.name}** mantiene la concentración en ${spellLabel}${rollDetail}.`
        : `💥 **${concCheck.name}** pierde la concentración en ${spellLabel}${rollDetail}.`,
      ts: Date.now(),
    });
  };

  const handleBreak = () => {
    emitDmOutcomeLog(false);
    if (onBreakConcentration && concCheck.creatureId) {
      onBreakConcentration(concCheck.creatureId, concCheck.spellName);
    }
    onClose();
  };

  const handleKeep = () => {
    emitDmOutcomeLog(true);
    onClose();
  };

  const showQueueBadge = queueCount > 1;

  return (
    <div
      className="fixed inset-0 bg-[#2c1a0e]/60 flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Concentración en peligro"
      onClick={onClose}
    >
      <div className="conc-modal rounded-xl p-5 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-brain text-[#8b6914] text-2xl flex-shrink-0"></i>
            <h3 className="font-cinzel text-base font-black text-[#5c3317] truncate">
              ¡Concentración en Peligro!
            </h3>
          </div>
          {showQueueBadge && (
            <span
              className="px-2 py-0.5 rounded-full bg-[#8b6914] text-[#f2e0b6] text-[10px] font-mono font-extrabold flex-shrink-0"
              title={`${queueCount} salvaciones de concentración en cola`}
            >
              1 / {queueCount}
            </span>
          )}
        </div>

        <p className="text-[#2c1a0e] text-xs mb-3 leading-snug">
          <span className="font-bold">{concCheck.name}</span> recibió daño
          {concCheck.damageAmount ? ` (${concCheck.damageAmount} PG)` : ''} mientras mantenía{' '}
          {concCheck.spellName
            ? <span className="font-bold text-[#4a1c6b]">«{concCheck.spellName}»</span>
            : 'un conjuro de concentración'}
          .
        </p>

        <div className="flex items-center justify-between bg-[#faf4e8]/85 border border-[#8b6914]/40 rounded-lg px-3 py-2 mb-2">
          <div>
            <div className="text-[10px] uppercase font-bold text-[#6b4c2a]">Salvación de CON</div>
            <div className="font-cinzel font-black text-xl text-[#2c1a0e] leading-tight">
              CD {concCheck.dc}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-[#6b4c2a]">Bono CON</div>
            <div className="font-mono font-black text-base text-[#1a3a6b] leading-tight">
              {modStr}
            </div>
          </div>
        </div>

        {exhPen > 0 && (
          <div className="text-[10.5px] font-bold text-[#7a1c1c] bg-[#7a1c1c]/10 border border-[#7a1c1c]/30 rounded-lg px-2.5 py-1 mb-2.5">
            Incluye -{exhPen} por Agotamiento (D&amp;D 2024).
          </div>
        )}

        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[10px] uppercase font-bold text-[#6b4c2a]">Modo:</span>
          <div className="inline-flex rounded-lg bg-[#2c1a0e]/12 border border-[#8b6914]/50 p-0.5 conc-mode-group">
            {[
              { id: 'dis', label: 'Desv.' },
              { id: 'normal', label: 'Normal' },
              { id: 'adv', label: 'Ventaja' },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAdvMode(opt.id)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                  advMode === opt.id
                    ? opt.id === 'adv'
                      ? 'bg-[#1a5c2a] text-white'
                      : opt.id === 'dis'
                        ? 'bg-[#7a1c1c] text-white'
                        : 'bg-[#8b6914] text-[#f2e0b6]'
                    : 'conc-mode-idle'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {pendingRequestId && !rollResult && (
          <div className="rounded-lg px-3 py-2 mb-3 text-[11px] font-bold bg-[#1a3a6b]/15 text-[#1a3a6b] border border-[#1a3a6b]/35 flex items-center gap-2">
            <i className="ph-bold ph-spinner animate-spin text-sm flex-shrink-0"></i>
            <span>Esperando tirada de {concCheck.name}...</span>
          </div>
        )}

        {rollResult && (
          <div
            className={`rounded-lg px-3 py-2 mb-3 text-xs font-bold flex items-center justify-between gap-2 border ${
              rollResult.passed
                ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40'
                : 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <i className={`ph-bold ${rollResult.passed ? 'ph-check-circle' : 'ph-x-circle'} text-base flex-shrink-0`}></i>
                <span>{rollResult.passed ? '¡Concentración mantenida!' : '¡Concentración rota!'}</span>
              </div>
              {Array.isArray(rollResult.rolls) && rollResult.rolls.length > 0 && (
                <div className="text-[10px] font-mono opacity-85 pl-5">
                  [{rollResult.rolls.join(', ')}] {modStr} = {rollResult.total}
                </div>
              )}
              {rollResult.fromPlayer && (
                <div className="text-[10px] opacity-85 pl-5">Tirada recibida del PJ</div>
              )}
            </div>
            <span className="font-mono text-base font-black flex-shrink-0">{rollResult.total}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={rolling}
            onClick={handleRollSave}
            className="w-full inline-flex items-center justify-center gap-1.5 bg-[#1a3a6b] hover:bg-[#122a4f] disabled:opacity-50 text-[#f2e0b6] font-bold text-xs py-2 rounded-lg transition-colors"
          >
            <i className={`ph-bold ${rolling ? 'ph-spinner animate-spin' : 'ph-dice-five'} text-sm`}></i>
            Tirar Salvación CON ({advMode === 'normal' ? '1d20' : '2d20'}{modStr})
          </button>

          {concCheck.isPlayer && onSendLogEntry && (
            <button
              type="button"
              onClick={handleRequestPlayerRoll}
              className="w-full inline-flex items-center justify-center gap-1.5 bg-[#b45309] hover:bg-[#92400e] text-white font-bold text-xs py-2 rounded-lg transition-colors"
            >
              <i className="ph-bold ph-paper-plane-tilt text-sm"></i>
              {pendingRequestId ? 'Reenviar petición al PJ' : 'Pedir Salv. CON al PJ'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleBreak}
              className="inline-flex items-center justify-center gap-1 bg-[#7a1c1c]/15 hover:bg-[#7a1c1c] text-[#7a1c1c] hover:text-[#f2e0b6] border border-[#7a1c1c]/40 font-bold text-xs py-2 rounded-lg transition-colors"
            >
              <i className="ph-bold ph-x-circle text-xs"></i>
              Perdió Conc.
            </button>
            <button
              type="button"
              onClick={handleKeep}
              className="inline-flex items-center justify-center gap-1 bg-[#8b6914] hover:bg-[#a07820] text-[#f2e0b6] font-bold text-xs py-2 rounded-lg transition-colors"
            >
              <i className="ph-bold ph-check text-xs"></i>
              Mantiene
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

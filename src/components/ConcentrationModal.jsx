import { useState, useEffect } from 'react';
import { rollDice } from '../utils/dice.js';

export default function ConcentrationModal({ concCheck, onBreakConcentration, onClose }) {
  const [rollResult, setRollResult] = useState(null); // { total, passed }

  useEffect(() => {
    setRollResult(null);
  }, [concCheck]);

  useEffect(() => {
    if (!concCheck) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [concCheck, onClose]);

  if (!concCheck) return null;

  const conMod = concCheck.conSaveMod ?? 0;
  const modStr = conMod >= 0 ? `+${conMod}` : `${conMod}`;

  const handleRollSave = () => {
    const notation = conMod >= 0 ? `1d20+${conMod}` : `1d20${conMod}`;
    rollDice(notation, `Concentración (CD ${concCheck.dc}) — ${concCheck.name}`, (total) => {
      setRollResult({ total, passed: total >= concCheck.dc });
    });
  };

  const handleBreak = () => {
    if (onBreakConcentration && concCheck.creatureId) {
      onBreakConcentration(concCheck.creatureId);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-[#2c1a0e]/60 flex items-center justify-center z-50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Concentración en peligro"
      onClick={onClose}
    >
      <div className="conc-modal rounded-xl p-5 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 mb-2.5">
          <i className="ph-bold ph-brain text-[#8b6914] text-2xl"></i>
          <h3 className="font-cinzel text-base font-black text-[#5c3317]">¡Concentración en Peligro!</h3>
        </div>

        <p className="text-[#2c1a0e] text-xs mb-3 leading-snug">
          <span className="font-bold">{concCheck.name}</span> recibió daño mientras mantenía{' '}
          {concCheck.spellName
            ? <span className="font-bold text-[#4a1c6b]">«{concCheck.spellName}»</span>
            : 'un conjuro de concentración'}
          .
        </p>

        <div className="flex items-center justify-between bg-[#faf4e8]/85 border border-[#8b6914]/40 rounded-lg px-3 py-2 mb-3">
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

        {rollResult && (
          <div
            className={`rounded-lg px-3 py-2 mb-3 text-xs font-bold flex items-center justify-between border ${
              rollResult.passed
                ? 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/40'
                : 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <i className={`ph-bold ${rollResult.passed ? 'ph-check-circle' : 'ph-x-circle'} text-base`}></i>
              {rollResult.passed ? '¡Concentración mantenida!' : '¡Concentración rota!'}
            </span>
            <span className="font-mono text-sm font-black">{rollResult.total}</span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleRollSave}
            className="w-full inline-flex items-center justify-center gap-1.5 bg-[#1a3a6b] hover:bg-[#122a4f] text-[#f2e0b6] font-bold text-xs py-2 rounded-lg transition-colors"
          >
            <i className="ph-bold ph-dice-five text-sm"></i>
            Tirar Salvación CON (1d20{modStr})
          </button>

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
              onClick={onClose}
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

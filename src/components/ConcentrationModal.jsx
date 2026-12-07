import { useEffect } from 'react';

export default function ConcentrationModal({ concCheck, onClose }) {
  useEffect(() => {
    if (!concCheck) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [concCheck, onClose]);

  if (!concCheck) return null;
  return (
    <div
      className="fixed inset-0 bg-[#2c1a0e]/60 flex items-center justify-center z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Concentración en peligro"
      onClick={onClose}
    >
      <div className="conc-modal rounded p-6 max-w-sm w-full mx-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 mb-3">
          <i className="ph-bold ph-brain text-[#8b6914] text-2xl"></i>
          <h3 className="font-cinzel text-lg font-black text-[#5c3317]">¡Concentración en Peligro!</h3>
        </div>
        <p className="text-[#2c1a0e] text-sm mb-2">
          <span className="font-bold text-[#2c1a0e]">{concCheck.name}</span> recibió daño mientras se concentraba.
        </p>
        <p className="text-[#6b4c2a] text-sm mb-4">
          Salvación de Constitución:{' '}
          <span className="font-black text-[#2c1a0e] text-xl">CD {concCheck.dc}</span>
        </p>
        <button
          onClick={onClose}
          className="w-full bg-[#8b6914] hover:bg-[#a07820] text-[#f2e0b6] font-bold py-2 rounded transition-colors"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

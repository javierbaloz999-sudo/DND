import { useEffect, useState } from 'react';

const KIND_STYLE = {
  dmg:  { icon: 'ph-sword',        color: '#f27c7c', border: 'rgba(224,96,96,0.45)'  },
  heal: { icon: 'ph-heart',        color: '#6ad98a', border: 'rgba(90,192,120,0.45)' },
  warn: { icon: 'ph-trash',        color: '#f0b85c', border: 'rgba(232,168,68,0.45)' },
  ok:   { icon: 'ph-check-circle', color: '#6ad98a', border: 'rgba(90,192,120,0.45)' },
  info: { icon: 'ph-sparkle',      color: '#e5be6a', border: 'rgba(212,168,75,0.45)' },
};

/**
 * Discreet floating toast at bottom-center showing the last combat action
 * with a 1-click "Deshacer" button. Auto-dismisses after 4.5s (pauses on hover).
 */
export default function ActionToast({ toast, onUndo, onDismiss }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!toast || paused) return undefined;
    const timer = setTimeout(() => onDismiss?.(), 4500);
    return () => clearTimeout(timer);
  }, [toast, paused, onDismiss]);

  if (!toast) return null;

  const meta = KIND_STYLE[toast.kind] || KIND_STYLE.info;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="action-toast fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] flex items-center gap-2.5 pl-3.5 pr-2 py-2 rounded-xl text-[#f5ead6] shadow-2xl"
      style={{
        background: 'linear-gradient(135deg, rgba(28,17,10,0.96) 0%, rgba(44,26,14,0.96) 100%)',
        border: `1px solid ${meta.border}`,
        boxShadow: '0 10px 28px rgba(0,0,0,0.5), 0 0 0 1px rgba(212,168,75,0.12)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <i
        className={`ph-bold ${meta.icon} text-sm flex-shrink-0`}
        style={{ color: meta.color }}
        aria-hidden="true"
      />
      <span className="text-xs font-medium text-[#f5ead6] truncate max-w-[300px] sm:max-w-[400px]">
        {toast.text}
      </span>

      {toast.canUndo && onUndo && (
        <button
          type="button"
          onClick={() => onUndo()}
          title="Deshacer esta acción (Ctrl+Z)"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-[#1a0e05] bg-[#d4a84b] hover:bg-[#e5be6a] active:scale-95 transition-all flex-shrink-0 shadow-sm"
        >
          <i className="ph-bold ph-arrow-u-up-left text-xs" />
          Deshacer
        </button>
      )}

      <button
        type="button"
        onClick={() => onDismiss?.()}
        title="Cerrar aviso"
        aria-label="Cerrar aviso"
        className="p-1 rounded-lg text-[#b09470] hover:text-[#f5ead6] hover:bg-white/10 transition-colors flex-shrink-0"
      >
        <i className="ph-bold ph-x text-xs" />
      </button>
    </div>
  );
}

/**
 * Golden grimoire / BG3-inspired ornamental SVG accents for key VTT modals and banners.
 * Pure vector, pointer-events-none, zero layout cost.
 */

function CornerScroll({ className = '', color = '#d4a84b', size = 22 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M2 22V6C2 3.8 3.8 2 6 2H22"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M5.5 16V8.5C5.5 6.8 6.8 5.5 8.5 5.5H16"
        stroke={color}
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.55"
      />
      <polygon points="5.5,5.5 8,4 6.5,6.5 4,8" fill="#fde68a" opacity="0.85" />
    </svg>
  );
}

export function ModalCornerFiligree({ color = '#d4a84b', size = 20 }) {
  return (
    <>
      <CornerScroll color={color} size={size} className="absolute top-1.5 left-1.5 z-20" />
      <CornerScroll color={color} size={size} className="absolute top-1.5 right-1.5 z-20 scale-x-[-1]" />
      <CornerScroll color={color} size={size} className="absolute bottom-1.5 left-1.5 z-20 scale-y-[-1]" />
      <CornerScroll color={color} size={size} className="absolute bottom-1.5 right-1.5 z-20 scale-[-1]" />
    </>
  );
}

export function OrnamentalDivider({ className = '', color = '#d4a84b' }) {
  return (
    <div className={`flex items-center justify-center gap-2 pointer-events-none select-none ${className}`} aria-hidden="true">
      <div
        className="h-px flex-1 max-w-[110px]"
        style={{ background: `linear-gradient(90deg, transparent, ${color}bb)` }}
      />
      <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
        <polygon points="7,1 12,5 7,9 2,5" fill="#fde68a" fillOpacity="0.85" stroke={color} strokeWidth="0.9" />
      </svg>
      <div
        className="h-px flex-1 max-w-[110px]"
        style={{ background: `linear-gradient(270deg, transparent, ${color}bb)` }}
      />
    </div>
  );
}

/**
 * Artisanal golden-ink SVG emblems for empty states across the app
 * (Cartographer Compass, Chronicler Scroll, Heraldic Swords, Tavern Lantern).
 */
export default function OrnamentalEmblem({ kind = 'compass', size = 64, className = '' }) {
  const s = size;
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`mx-auto select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`gold_${kind}`} x1="10" y1="8" x2="70" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#d4a84b" />
          <stop offset="100%" stopColor="#8b6914" />
        </linearGradient>
      </defs>

      {/* Outer ornamental double ring */}
      <circle cx="40" cy="40" r="36" stroke={`url(#gold_${kind})`} strokeWidth="1.4" strokeOpacity="0.55" />
      <circle cx="40" cy="40" r="31.5" stroke={`url(#gold_${kind})`} strokeWidth="0.9" strokeDasharray="3 3" strokeOpacity="0.45" />

      {kind === 'compass' && (
        <g stroke={`url(#gold_${kind})`} strokeLinecap="round" strokeLinejoin="round">
          {/* Cardinal 4-point star */}
          <polygon points="40,12 45,35 68,40 45,45 40,68 35,45 12,40 35,35" fill={`url(#gold_${kind})`} fillOpacity="0.16" strokeWidth="1.5" />
          {/* Intercardinal needles */}
          <polygon points="40,24 43,37 56,40 43,43 40,56 37,43 24,40 37,37" fill={`url(#gold_${kind})`} fillOpacity="0.32" strokeWidth="1" />
          <circle cx="40" cy="40" r="4.5" fill="#1a1109" strokeWidth="1.6" />
          <circle cx="40" cy="40" r="1.8" fill="#fde68a" stroke="none" />
          {/* North accent */}
          <circle cx="40" cy="8" r="1.6" fill="#fde68a" stroke="none" />
        </g>
      )}

      {kind === 'scroll' && (
        <g stroke={`url(#gold_${kind})`} strokeLinecap="round" strokeLinejoin="round">
          {/* Unrolled parchment */}
          <path d="M24 22 C24 19 27 17 30 17 H54 C57 17 59 19 59 22 V55 C59 58 56 61 53 61 H27 C24 61 21 58 21 55 V25" fill={`url(#gold_${kind})`} fillOpacity="0.14" strokeWidth="1.6" />
          {/* Top & bottom scroll curls */}
          <path d="M21 25 C21 22 24 20 27 22 C29 23.5 29 26.5 27 27.5 H21" strokeWidth="1.4" />
          <path d="M53 61 C56 61 59 58 59 55 H52 C50 55 49 58 51 60" strokeWidth="1.4" />
          {/* Lore lines */}
          <line x1="29" y1="30" x2="50" y2="30" strokeWidth="1.3" strokeOpacity="0.75" />
          <line x1="29" y1="37" x2="52" y2="37" strokeWidth="1.3" strokeOpacity="0.75" />
          <line x1="29" y1="44" x2="46" y2="44" strokeWidth="1.3" strokeOpacity="0.75" />
          {/* Quill feather */}
          <path d="M46 53 L62 24 C64 29 61 38 54 45 L46 53 Z" fill={`url(#gold_${kind})`} fillOpacity="0.35" strokeWidth="1.3" />
          <line x1="44" y1="56" x2="59" y2="29" strokeWidth="1.2" />
        </g>
      )}

      {kind === 'lantern' && (
        <g stroke={`url(#gold_${kind})`} strokeLinecap="round" strokeLinejoin="round">
          {/* Top ring & hood */}
          <circle cx="40" cy="17" r="3" strokeWidth="1.5" />
          <path d="M31 24 L40 20 L49 24 H31 Z" fill={`url(#gold_${kind})`} fillOpacity="0.3" strokeWidth="1.5" />
          {/* Lantern glass body */}
          <path d="M32 24 L29 50 H51 L48 24 Z" fill={`url(#gold_${kind})`} fillOpacity="0.14" strokeWidth="1.6" />
          <line x1="40" y1="24" x2="40" y2="50" strokeWidth="1" strokeOpacity="0.55" />
          {/* Inner warm flame */}
          <path d="M40 31 C43 35 44 39 40 44 C36 39 37 35 40 31 Z" fill="#fde68a" fillOpacity="0.75" strokeWidth="1.2" />
          {/* Base */}
          <rect x="27" y="50" width="26" height="4.5" rx="2" fill={`url(#gold_${kind})`} fillOpacity="0.35" strokeWidth="1.4" />
          {/* Soft rays */}
          <line x1="21" y1="37" x2="17" y2="37" strokeWidth="1.3" strokeOpacity="0.65" />
          <line x1="63" y1="37" x2="59" y2="37" strokeWidth="1.3" strokeOpacity="0.65" />
          <line x1="23" y1="29" x2="20" y2="27" strokeWidth="1.2" strokeOpacity="0.55" />
          <line x1="57" y1="29" x2="60" y2="27" strokeWidth="1.2" strokeOpacity="0.55" />
        </g>
      )}

      {kind === 'swords' && (
        <g stroke={`url(#gold_${kind})`} strokeLinecap="round" strokeLinejoin="round">
          {/* Crossed blades */}
          <line x1="22" y1="22" x2="58" y2="58" strokeWidth="2.2" />
          <line x1="58" y1="22" x2="22" y2="58" strokeWidth="2.2" />
          {/* Crossguards */}
          <line x1="48" y1="54" x2="56" y2="46" strokeWidth="2" />
          <line x1="32" y1="54" x2="24" y2="46" strokeWidth="2" />
          {/* Center shield */}
          <path d="M40 25 L52 30 V42 C52 50 40 56 40 56 C40 56 28 50 28 42 V30 L40 25 Z" fill={`url(#gold_${kind})`} fillOpacity="0.22" strokeWidth="1.6" />
        </g>
      )}
    </svg>
  );
}

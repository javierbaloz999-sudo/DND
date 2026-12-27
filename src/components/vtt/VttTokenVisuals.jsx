import { useId } from 'react';

/**
 * Lightweight 3D token embellishments inspired by BG3 / Foundry VTT:
 *  - VttTurnRuneRing: slow counter-rotating arcane ring under the active turn token
 *  - VttTokenFrame: metallic ornamental rim (gold for PCs, crimson spikes/crown for bosses, forged iron for enemies, bronze for neutrals)
 *  - VttTokenHpArc: curved bottom health gauge hugging the token rim
 *  - VttTokenGroundShadow: soft contact shadow grounding the token on the map
 */

export function VttTurnRuneRing({ color = '#facc15' }) {
  return (
    <div className="absolute -inset-[22%] pointer-events-none select-none">
      <div
        className="w-full h-full rounded-full"
        style={{
          background: `radial-gradient(circle, ${color}44 0%, ${color}14 50%, transparent 72%)`,
        }}
      />
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <g className="vtt-rune-spin">
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke={color}
            strokeWidth="2.2"
            strokeDasharray="6 4 2 4"
            strokeLinecap="round"
            opacity="0.92"
          />
          <polygon points="50,1 53,5 50,9 47,5" fill={color} />
          <polygon points="99,50 95,53 91,50 95,47" fill={color} />
          <polygon points="50,99 53,95 50,91 47,95" fill={color} />
          <polygon points="1,50 5,53 9,50 5,47" fill={color} />
        </g>
        <circle
          cx="50"
          cy="50"
          r="39"
          fill="none"
          stroke={color}
          strokeWidth="1.2"
          strokeDasharray="14 8"
          strokeLinecap="round"
          opacity="0.55"
          className="vtt-rune-spin-rev"
        />
      </svg>
    </div>
  );
}

const FRAME_THEMES = {
  player: {
    rimLight: '#fef08a',
    rimMid: '#d4a84b',
    rimDark: '#6b440a',
    innerStroke: '#38bdf8',
    gem: '#60a5fa',
  },
  boss: {
    rimLight: '#fca5a5',
    rimMid: '#b91c1c',
    rimDark: '#3b0707',
    innerStroke: '#f59e0b',
    gem: '#facc15',
  },
  enemy: {
    rimLight: '#cbd5e1',
    rimMid: '#64748b',
    rimDark: '#1e293b',
    innerStroke: '#dc2626',
    gem: '#ef4444',
  },
  neutral: {
    rimLight: '#fde68a',
    rimMid: '#b45309',
    rimDark: '#451a03',
    innerStroke: '#d97706',
    gem: '#fbbf24',
  },
};

/**
 * Metallic ornamental token frame overlaid on the circular token body.
 * Scales cleanly to any token diameter without blurring.
 */
export function VttTokenFrame({
  type = 'neutral',
  factionColor = '',
  isSelected = false,
  isHidden = false,
  isDead = false,
}) {
  const uid = useId().replace(/:/g, '');
  const theme = FRAME_THEMES[type] || FRAME_THEMES.neutral;
  const gemColor = factionColor || theme.gem;
  const isBoss = type === 'boss';
  const isPlayer = type === 'player';

  return (
    <svg
      viewBox="0 0 100 100"
      className="absolute -inset-[9%] w-[118%] h-[118%] pointer-events-none select-none overflow-visible"
      style={{
        filter: isDead ? 'grayscale(0.9) brightness(0.7)' : 'drop-shadow(0 2px 4px rgba(0,0,0,0.72))',
        opacity: isHidden ? 0.78 : 1,
      }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`tf_rim_${uid}`} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={theme.rimLight} />
          <stop offset="46%" stopColor={theme.rimMid} />
          <stop offset="100%" stopColor={theme.rimDark} />
        </linearGradient>
        <linearGradient id={`tf_bevel_${uid}`} x1="88" y1="90" x2="12" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,248,220,0.75)" />
          <stop offset="50%" stopColor="rgba(0,0,0,0.15)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.72)" />
        </linearGradient>
      </defs>

      {/* Boss forged outer spikes & top crown */}
      {isBoss && (
        <g fill={`url(#tf_rim_${uid})`} stroke="#1a0505" strokeWidth="0.9" strokeLinejoin="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
            <polygon
              key={deg}
              points="50,0 53.5,8.5 46.5,8.5"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
          {/* Golden top crest */}
          <path
            d="M 41 7 L 45 1 L 50 5 L 55 1 L 59 7 Z"
            fill="#facc15"
            stroke="#451a03"
            strokeWidth="0.9"
          />
        </g>
      )}

      {/* Optional faction outer accent halo */}
      {factionColor && (
        <circle
          cx="50"
          cy="50"
          r="46.5"
          fill="none"
          stroke={factionColor}
          strokeWidth="1.6"
          opacity="0.82"
        />
      )}

      {/* Main metallic bezel ring */}
      <circle
        cx="50"
        cy="50"
        r="43.5"
        fill="none"
        stroke={`url(#tf_rim_${uid})`}
        strokeWidth={isBoss ? '5.4' : isPlayer ? '4.6' : '4.2'}
        strokeDasharray={isHidden ? '8 4' : undefined}
      />

      {/* Inner beveled highlight/shadow ring */}
      <circle
        cx="50"
        cy="50"
        r="41.4"
        fill="none"
        stroke={`url(#tf_bevel_${uid})`}
        strokeWidth="1.2"
      />

      {/* Fine inner accent trim */}
      <circle
        cx="50"
        cy="50"
        r="45.6"
        fill="none"
        stroke={isSelected ? '#fde047' : theme.innerStroke}
        strokeWidth={isSelected ? '1.6' : '0.9'}
        opacity={isSelected ? '0.95' : '0.62'}
      />

      {/* Cardinal ornamental rivets / gems */}
      {isPlayer ? (
        <g>
          {[0, 90, 180, 270].map(deg => (
            <g key={deg} transform={`rotate(${deg} 50 50)`}>
              <polygon
                points="50,3.5 53.2,6.8 50,10 46.8,6.8"
                fill={gemColor}
                stroke="#fef08a"
                strokeWidth="0.8"
              />
            </g>
          ))}
        </g>
      ) : (
        <g>
          {[0, 90, 180, 270].map(deg => (
            <circle
              key={deg}
              cx="50"
              cy="6.5"
              r={isBoss ? '2.4' : '1.9'}
              fill={gemColor}
              stroke={theme.rimLight}
              strokeWidth="0.7"
              transform={`rotate(${deg} 50 50)`}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

// Arc geometry along the bottom rim of a 100×100 viewBox (from 160° left to 20° right via bottom)
const HP_ARC_RADIUS = 46;
const HP_ARC_START_RAD = (160 * Math.PI) / 180;
const HP_ARC_END_RAD = (20 * Math.PI) / 180;
const HP_ARC_X1 = 50 + HP_ARC_RADIUS * Math.cos(HP_ARC_START_RAD);
const HP_ARC_Y1 = 50 + HP_ARC_RADIUS * Math.sin(HP_ARC_START_RAD);
const HP_ARC_X2 = 50 + HP_ARC_RADIUS * Math.cos(HP_ARC_END_RAD);
const HP_ARC_Y2 = 50 + HP_ARC_RADIUS * Math.sin(HP_ARC_END_RAD);
const HP_ARC_PATH = `M ${HP_ARC_X1.toFixed(2)} ${HP_ARC_Y1.toFixed(2)} A ${HP_ARC_RADIUS} ${HP_ARC_RADIUS} 0 0 0 ${HP_ARC_X2.toFixed(2)} ${HP_ARC_Y2.toFixed(2)}`;
const HP_ARC_LEN = (140 / 180) * Math.PI * HP_ARC_RADIUS; // ~112.4

export function VttTokenHpArc({ hpPct = 100 }) {
  const clamped = Math.max(0, Math.min(100, Number(hpPct) || 0));
  const strokeColor = clamped > 60 ? '#34d399' : clamped > 30 ? '#f59e0b' : '#ef4444';
  const offset = HP_ARC_LEN * (1 - clamped / 100);

  return (
    <svg
      viewBox="0 0 100 100"
      className="absolute -inset-[13%] w-[126%] h-[126%] pointer-events-none select-none overflow-visible"
      aria-hidden="true"
    >
      <path
        d={HP_ARC_PATH}
        fill="none"
        stroke="rgba(8,6,4,0.88)"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      {clamped > 0 && (
        <path
          d={HP_ARC_PATH}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray={HP_ARC_LEN}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 260ms ease, stroke 260ms ease',
            filter: `drop-shadow(0 0 2px ${strokeColor}aa)`,
          }}
        />
      )}
    </svg>
  );
}

export function VttTokenGroundShadow({ lifted = false }) {
  return (
    <div
      className="absolute left-1/2 rounded-full pointer-events-none vtt-token-ground-shadow transition-all duration-150"
      style={{
        bottom: lifted ? '-22%' : '-10%',
        width: lifted ? '106%' : '92%',
        height: lifted ? '32%' : '28%',
        opacity: lifted ? 0.52 : 0.95,
        transform: 'translateX(-50%)',
      }}
      aria-hidden="true"
    />
  );
}

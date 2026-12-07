const ORB_PALETTES = {
  high: {
    front: '#22c55e',
    back:  '#15803d',
    glow:  'rgba(34, 197, 94, 0.42)',
    rim:   '#8b6914',
  },
  mid: {
    front: '#eab308',
    back:  '#a16207',
    glow:  'rgba(234, 179, 8, 0.42)',
    rim:   '#8b6914',
  },
  low: {
    front: '#f97316',
    back:  '#9a3412',
    glow:  'rgba(249, 115, 22, 0.48)',
    rim:   '#9a3412',
  },
  crit: {
    front: '#ef4444',
    back:  '#7f1d1d',
    glow:  'rgba(239, 68, 68, 0.6)',
    rim:   '#b91c1c',
  },
};

export default function HealthOrb({
  currentHp = 0,
  maxHp = 0,
  tempHp = 0,
  size = 'md', // 'sm' (28px) | 'md' (36px)
  isTurn = false,
}) {
  const safeMax = Number(maxHp) || 0;
  const safeCur = Number(currentHp) || 0;
  const pct = safeMax > 0 ? Math.max(0, Math.min(100, (safeCur / safeMax) * 100)) : 0;
  const isDead = safeCur <= 0;
  const isCrit = !isDead && pct <= 25;
  const hasTemp = (Number(tempHp) || 0) > 0;

  const tier = pct > 75 ? 'high' : pct > 50 ? 'mid' : pct > 25 ? 'low' : 'crit';
  const palette = ORB_PALETTES[tier];

  const sizeCls = size === 'sm' ? 'w-[28px] h-[28px]' : 'w-[38px] h-[38px]';
  const textCls =
    size === 'sm'
      ? (safeCur >= 100 ? 'text-[9px]' : 'text-[11px]')
      : (safeCur >= 100 ? 'text-[11px]' : 'text-[13px]');

  // Map 0..100% cleanly so waves sit right at the liquid surface, and 100% fills to the top
  const fillHeight = pct >= 99 ? '114%' : `${Math.min(108, pct + 14)}%`;

  const title = `PV: ${safeCur} / ${safeMax}${hasTemp ? ` (+${tempHp} Temp)` : ''} (${Math.round(pct)}%)`;

  return (
    <div
      className={`hp-orb ${sizeCls} ${hasTemp ? 'hp-orb-temp' : ''} ${isCrit ? 'hp-orb-crit-pulse' : ''} ${isTurn ? 'hp-orb-turn' : ''}`}
      style={{
        '--orb-glow': palette.glow,
        borderColor: hasTemp ? '#3b82f6' : isDead ? '#6b4c2a' : palette.rim,
      }}
      title={title}
      aria-label={title}
    >
      {/* Animated SVG dual liquid wave */}
      {!isDead && pct > 0 && (
        <div
          className="hp-orb-wave-stage"
          style={{ height: fillHeight }}
        >
          {/* Back wave */}
          <svg
            className="hp-orb-wave hp-orb-wave-back"
            viewBox="0 0 200 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              fill={palette.back}
              d="M0,14 Q25,4 50,14 T100,14 Q125,4 150,14 T200,14 L200,100 L0,100 Z"
            />
          </svg>

          {/* Front wave */}
          <svg
            className="hp-orb-wave hp-orb-wave-front"
            viewBox="0 0 200 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              fill={palette.front}
              d="M0,16 Q25,26 50,16 T100,16 Q125,26 150,16 T200,16 L200,100 L0,100 Z"
            />
          </svg>
        </div>
      )}

      {/* Internal subtle color glow + glass highlights */}
      {!isDead && pct > 0 && <span className="hp-orb-inner-glow" aria-hidden="true" />}
      <span className="hp-orb-gloss" aria-hidden="true" />
      <span className="hp-orb-rim" aria-hidden="true" />

      {/* Centered HP number or skull */}
      <span className={`hp-orb-value font-cinzel font-black leading-none select-none ${textCls}`}>
        {isDead ? (
          <i className={`ph-bold ph-skull ${size === 'sm' ? 'text-[11px]' : 'text-sm'} text-[#d4b89a]`}></i>
        ) : (
          safeCur
        )}
      </span>
    </div>
  );
}

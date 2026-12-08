import { resolveTokenFrame } from '../utils/tokenImage.js';

const SIZE_MAP = {
  xxs:      { px: 18, ring: 1.5, inset: 0.5 },
  badge:    { px: 22, ring: 2, inset: 1 },
  xs:       { px: 26, ring: 2, inset: 1 },
  emblemSm: { px: 28, ring: 2, inset: 1 },
  sm:       { px: 32, ring: 2.5, inset: 1 },
  md:       { px: 40, ring: 3, inset: 1.5 },
  crest:    { px: 52, ring: 3, inset: 1.5 },
  lg:       { px: 74, ring: 3.5, inset: 2 },
  xl:       { px: 176, ring: 5, inset: 2.5 },
};

/**
 * Circular TTRPG Token / Peana renderer with customizable metallic ring color.
 * - In 'circle' mode: clips image cleanly inside the colored metallic ring.
 * - In 'cutout' mode: renders the colored ring slightly inset so protruding hats/weapons pop out cleanly.
 */
export default function TokenAvatar({
  token,
  tokenFrame = 'auto',
  tokenMode = 'circle',
  creatureType = 'enemy',
  name = '',
  size = 'sm',
  isTurn = false,
  isDead = false,
  className = '',
}) {
  if (!token) return null;

  const dims = SIZE_MAP[size] || SIZE_MAP.sm;
  const frame = resolveTokenFrame(tokenFrame, creatureType);
  const hasRing = tokenFrame !== 'none';
  const isCutout = tokenMode === 'cutout';
  const isBoxShape = tokenMode === 'square' || tokenMode === 'rect' || tokenMode === 'wide';

  const boxWidth  = tokenMode === 'rect' ? Math.round(dims.px * 0.74) : dims.px;
  const boxHeight = tokenMode === 'wide' ? Math.round(dims.px * 0.74) : dims.px;
  const radiusCls = isBoxShape
    ? (dims.px <= 28 ? 'rounded' : dims.px >= 120 ? 'rounded-xl' : 'rounded-lg')
    : 'rounded-full';

  if (!hasRing) {
    return (
      <div
        className={`relative inline-flex items-center justify-center flex-shrink-0 select-none ${isDead ? 'grayscale opacity-70' : ''} ${className}`}
        style={{ width: boxWidth, height: boxHeight }}
      >
        <img
          src={token}
          alt={name || 'Peana'}
          draggable={false}
          className={`w-full h-full ${isBoxShape ? `object-cover ${radiusCls}` : `object-contain ${isCutout ? '' : 'rounded-full'}`}`}
          style={{
            filter: isTurn
              ? `drop-shadow(0 0 6px ${frame.glow || 'rgba(139,105,20,0.6)'})`
              : 'drop-shadow(0 2px 3px rgba(44,26,14,0.38))',
          }}
        />
      </div>
    );
  }

  if (isCutout) {
    // Pop-out look: metallic ring sits cleanly behind/around the circular token body
    // while protruding spear tips or wizard hats stay unclipped in front.
    const ringInset = Math.round(dims.px * 0.045);
    return (
      <div
        className={`relative inline-flex items-center justify-center flex-shrink-0 select-none ${isDead ? 'grayscale opacity-70' : ''} ${className}`}
        style={{ width: dims.px, height: dims.px }}
      >
        <span
          aria-hidden="true"
          className="absolute rounded-full pointer-events-none"
          style={{
            inset: ringInset,
            border: `${dims.ring}px solid ${frame.border}`,
            boxShadow: [
              `0 0 0 1px ${frame.outer}`,
              `inset 0 0 0 1px ${frame.inner}`,
              isTurn ? `0 0 12px ${frame.glow}` : '0 2px 5px rgba(44,26,14,0.45)',
            ].join(', '),
          }}
        />
        <img
          src={token}
          alt={name || 'Peana'}
          draggable={false}
          className="relative z-[1] w-full h-full object-contain pointer-events-none"
          style={{ filter: 'drop-shadow(0 1px 2px rgba(44,26,14,0.35))' }}
        />
      </div>
    );
  }

  // Standard framed token: circular, square, vertical (3:4) or horizontal (4:3)
  return (
    <div
      className={`relative inline-flex items-center justify-center flex-shrink-0 ${radiusCls} overflow-hidden select-none ${isDead ? 'grayscale opacity-70' : ''} ${className}`}
      style={{
        width: boxWidth,
        height: boxHeight,
        border: `${dims.ring}px solid ${frame.border}`,
        boxShadow: [
          `0 0 0 1px ${frame.outer}`,
          `inset 0 0 0 ${dims.inset}px ${frame.inner}`,
          isTurn ? `0 0 12px ${frame.glow}` : '0 2px 5px rgba(44,26,14,0.42)',
        ].join(', '),
        backgroundColor: '#2c1a0e',
      }}
    >
      <img
        src={token}
        alt={name || 'Peana'}
        draggable={false}
        className="w-full h-full object-cover pointer-events-none"
      />
      {/* Subtle metallic inner bevel overlay */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 ${radiusCls} pointer-events-none`}
        style={{
          boxShadow: `inset 0 0 0 1px ${frame.inner}88, inset 0 2px 4px rgba(255,255,255,0.18), inset 0 -2px 4px rgba(0,0,0,0.28)`,
        }}
      />
    </div>
  );
}

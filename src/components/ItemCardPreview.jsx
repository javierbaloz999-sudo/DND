import { buildCardSubtitle } from '../utils/customCards.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';

/**
 * Resolves the visible bullet blocks for a card (evolving levels + extra traits),
 * honoring `printUnlockedOnly` when `currentLevel > 0`.
 */
export function getVisibleCardBullets(card) {
  const rawLevels = Array.isArray(card?.levels)
    ? card.levels.filter(l => l && (l.levelLabel?.trim() || l.title?.trim() || l.text?.trim()))
    : [];
  const curLv = Number(card?.currentLevel) || 0;
  const visibleLevels = (card?.printUnlockedOnly && curLv > 0)
    ? rawLevels.slice(0, curLv)
    : rawLevels;

  const levelBullets = visibleLevels.map((l, idx) => {
    const prefix = (l.levelLabel || `Nivel ${idx + 1}`).trim();
    const titlePart = (l.title || '').trim();
    return {
      id: l.id || `lv_${idx}`,
      title: titlePart ? `${prefix}: ${titlePart}` : prefix,
      text: (l.text || '').trim(),
      locked: curLv > 0 && idx + 1 > curLv,
    };
  });

  const rawTraits = Array.isArray(card?.traits)
    ? card.traits.filter(t => t && (t.title?.trim() || t.text?.trim()))
    : [];
  const traitBullets = rawTraits.map((t, idx) => ({
    id: t.id || `tr_${idx}`,
    title: (t.title || '').trim(),
    text: (t.text || '').trim(),
    locked: false,
  }));

  return [...levelBullets, ...traitBullets];
}

/**
 * Renders a classic D&D 5e parchment printable item/weapon card.
 * Uses explicit inline parchment colors so the print preview stays true to paper
 * even when the DM is working in Grimorio Oscuro dark mode.
 */
export default function ItemCardPreview({ card, compact = false, className = '' }) {
  const [distanceUnit] = useDistanceUnit();
  if (!card) return null;

  const title = (card.name || 'Sin nombre').trim();
  const subtitle = buildCardSubtitle(card);
  const loreText = formatDistances((card.lore || card.description || '').trim(), distanceUnit);
  const bullets = getVisibleCardBullets(card);
  const chargesMax = Number(card.charges?.max) || 0;
  const quote = (card.quote || '').trim();

  const weaponStats = [];
  if (card.showCombatStats !== false && (card.itemKind === 'weapon' || card.dmg)) {
    const mb = parseInt(card.magicBonus, 10) || 0;
    if (mb !== 0) weaponStats.push({ label: 'Bono', value: mb > 0 ? `+${mb} Atq/Daño` : `${mb} Atq/Daño` });
    if (card.dmg) weaponStats.push({ label: 'Daño', value: card.dmg });
    if (card.hit && mb === 0) weaponStats.push({ label: 'Ataque', value: card.hit });
    if (card.range) weaponStats.push({ label: 'Alcance', value: formatDistances(card.range, distanceUnit) });
    if (card.mastery) weaponStats.push({ label: 'Maestría', value: card.mastery });
  }

  const posY = typeof card.imagePosY === 'number' ? card.imagePosY : 50;
  const aspectCss = card.imageAspect === '4/3' ? '4 / 3' : card.imageAspect === '1/1' ? '1 / 1' : '16 / 7';
  const frameMode = ['solid', 'none'].includes(card.imageFrame) ? card.imageFrame : 'soft';
  const SOFT_MASK = 'linear-gradient(to right, transparent, #000 9%, #000 91%, transparent), linear-gradient(to bottom, transparent, #000 12%, #000 88%, transparent)';
  const artStyle = frameMode === 'solid'
    ? { border: '1.5px solid #2c1a0e', boxShadow: '0 3px 10px rgba(0,0,0,0.28)', backgroundColor: '#1b120b', borderRadius: '0.5rem' }
    : frameMode === 'none'
      ? { borderRadius: '4px' }
      : { WebkitMaskImage: SOFT_MASK, WebkitMaskComposite: 'source-in', maskImage: SOFT_MASK, maskComposite: 'intersect' };

  return (
    <article
      className={`relative rounded-xl overflow-hidden select-text ${className}`}
      style={{
        background: 'radial-gradient(ellipse at 50% 20%, #faf3e0 0%, #f1e3c4 62%, #e6d2a8 100%)',
        border: '2px solid #9a742e',
        boxShadow: 'inset 0 0 0 3px #f6ecd6, inset 0 0 0 4px rgba(139,105,20,0.45), inset 0 0 28px rgba(120,82,28,0.2), 0 8px 24px rgba(0,0,0,0.28)',
        color: '#1f140b',
        fontFamily: "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif",
      }}
    >
      <div className={compact ? 'p-3.5 space-y-2' : 'p-5 space-y-3'}>
        {/* Title & italic subtitle */}
        <div>
          <h3
            className={compact ? 'text-base leading-tight' : 'text-[22px] leading-tight'}
            style={{
              fontFamily: "'Cinzel', Georgia, serif",
              fontWeight: 800,
              color: '#6e1410',
              letterSpacing: '0.02em',
              fontVariant: 'small-caps',
            }}
          >
            {title}
          </h3>
          {subtitle && (
            <p
              className={compact ? 'text-[11px] mt-0.5' : 'text-[13px] mt-0.5'}
              style={{
                color: '#24160b',
                fontStyle: 'italic',
                fontWeight: 700,
              }}
            >
              {subtitle}
            </p>
          )}
        </div>

        {/* Artwork */}
        {card.cardImage && (
          <div
            className="w-full overflow-hidden"
            style={{ aspectRatio: aspectCss, ...artStyle }}
          >
            <img
              src={card.cardImage}
              alt={title}
              className="w-full h-full object-cover block"
              style={{ objectPosition: `50% ${posY}%` }}
            />
          </div>
        )}

        {/* Narrative lore paragraph */}
        {loreText && (
          <p
            className={compact ? 'text-[11.5px] leading-snug whitespace-pre-line' : 'text-[13px] leading-[1.48] whitespace-pre-line'}
            style={{ color: '#1f140b' }}
          >
            {loreText}
          </p>
        )}

        {/* Evolving levels + Bullet traits */}
        {bullets.length > 0 && (
          <ul className={compact ? 'space-y-1.5 pt-0.5' : 'space-y-2.5 pt-1'}>
            {bullets.map((tr, idx) => (
              <li
                key={tr.id || idx}
                className="flex items-start gap-2"
                style={{ color: '#1f140b', opacity: tr.locked ? 0.55 : 1 }}
              >
                <span
                  className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: '#1f140b' }}
                  aria-hidden="true"
                />
                <div className={compact ? 'text-[11px] leading-snug' : 'text-[12.5px] leading-[1.45]'}>
                  {tr.title && (
                    <div style={{ fontWeight: 800, color: '#180e07' }}>
                      {tr.title}
                    </div>
                  )}
                  {tr.text && (
                    <div className="whitespace-pre-line" style={{ color: '#24160b' }}>
                      {formatDistances(tr.text, distanceUnit)}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Optional printable Charges row (open circles to mark with pencil) */}
        {chargesMax > 0 && (
          <div
            className="flex items-center flex-wrap gap-2 pt-2"
            style={{
              borderTop: '1px solid rgba(110,20,16,0.22)',
              fontSize: compact ? '10.5px' : '12px',
              color: '#24160b',
            }}
          >
            <strong style={{ color: '#6e1410' }}>
              Cargas{card.charges?.recharge ? ` (${card.charges.recharge})` : ''}:
            </strong>
            <span className="inline-flex items-center gap-1.5 flex-wrap">
              {Array.from({ length: Math.min(20, chargesMax) }, (_, i) => (
                <span
                  key={i}
                  className="inline-block rounded-full"
                  style={{
                    width: compact ? '11px' : '13px',
                    height: compact ? '11px' : '13px',
                    border: '1.5px solid #6e1410',
                    backgroundColor: 'rgba(255,250,240,0.75)',
                  }}
                />
              ))}
            </span>
          </div>
        )}

        {/* Optional combat stats footer strip (for weapons) */}
        {weaponStats.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 mt-1"
            style={{
              borderTop: '1px solid rgba(110,20,16,0.28)',
              fontSize: compact ? '10px' : '11.5px',
              color: '#3d2512',
            }}
          >
            {weaponStats.map(st => (
              <span key={st.label}>
                <strong style={{ color: '#6e1410' }}>{st.label}:</strong> {st.value}
              </span>
            ))}
          </div>
        )}

        {/* Optional flavor inscription / quote */}
        {quote && (
          <p
            className="pt-1.5 text-center"
            style={{
              borderTop: weaponStats.length === 0 && chargesMax === 0 ? '1px solid rgba(110,20,16,0.22)' : 'none',
              fontSize: compact ? '10px' : '11.5px',
              fontStyle: 'italic',
              color: '#5c3317',
            }}
          >
            «{quote.replace(/^["«]|["»]$/g, '')}»
          </p>
        )}
      </div>
    </article>
  );
}

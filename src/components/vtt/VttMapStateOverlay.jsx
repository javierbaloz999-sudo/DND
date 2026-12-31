import { parseCellKey, getCellPolygon } from '../../utils/mapGrid.js';

/**
 * Renders the Map State B image masked strictly to the cells of active events
 * with a smooth 0.6s fade transition. Also renders subtle dashed outlines when
 * the DM is painting cells for an event in Design mode.
 */
export default function VttMapStateOverlay({
  mapState,
  stateBDataUrl,
  paintingEventId = null,
  grid,
  refW,
  refH,
}) {
  const events = mapState?.events || [];
  if (!refW || !refH || events.length === 0) return null;

  const maskId = `vtt-state-b-mask`;

  return (
    <svg
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 4 }}
      aria-hidden="true"
    >
      {stateBDataUrl && (
        <>
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width={refW} height={refH} fill="black" />
              {events.map(evt => {
                const polys = (evt.cells || [])
                  .map(k => {
                    const p = parseCellKey(k);
                    return p ? getCellPolygon(p.col, p.row, grid, refW, refH) : null;
                  })
                  .filter(Boolean);
                if (polys.length === 0) return null;
                return (
                  <g
                    key={`m-${evt.id}`}
                    style={{
                      opacity: evt.active ? 1 : 0,
                      transition: 'opacity 0.6s ease',
                    }}
                  >
                    {polys.map((pts, i) => (
                      <polygon
                        key={i}
                        points={pts}
                        fill="white"
                        stroke="white"
                        strokeWidth="1.5"
                      />
                    ))}
                  </g>
                );
              })}
            </mask>
          </defs>
          <image
            href={stateBDataUrl}
            x="0"
            y="0"
            width={refW}
            height={refH}
            preserveAspectRatio="xMidYMid meet"
            mask={`url(#${maskId})`}
          />
        </>
      )}

      {/* Design mode outlines when painting an event */}
      {paintingEventId && events
        .filter(e => e.id === paintingEventId)
        .map(evt =>
          (evt.cells || []).map(k => {
            const p = parseCellKey(k);
            if (!p) return null;
            const pts = getCellPolygon(p.col, p.row, grid, refW, refH);
            if (!pts) return null;
            return (
              <polygon
                key={`paint-${evt.id}-${k}`}
                points={pts}
                fill={`${evt.color || '#f59e0b'}33`}
                stroke={evt.color || '#f59e0b'}
                strokeWidth="2.4"
                strokeDasharray="6 4"
              />
            );
          })
        )}
    </svg>
  );
}

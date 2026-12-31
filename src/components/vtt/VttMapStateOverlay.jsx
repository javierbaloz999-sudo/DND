import { parseCellKey, getCellPolygon } from '../../utils/mapGrid.js';

/**
 * Renders:
 * 1. Multi-layer Map State images (Capa B, C, D…) strictly below the grid overlay,
 *    each masked to its active events' cells with a smooth 0.6s fade, plus optional
 *    full-map preview aligned identically to Map A (`stageStyle` & `imgStyle`).
 * 2. Painted-cell / hovered-event highlights above the grid.
 */
export function VttMapStateImageLayer({
  mapState,
  layerDataUrls = {},
  previewLayerId = null,
  previewOpacity = 0,
  stageStyle = null,
  imgStyle = null,
  grid,
  refW,
  refH,
}) {
  const layers = mapState?.layers || [];
  const events = mapState?.events || [];
  if (!refW || !refH || layers.length === 0) return null;

  const previewUrl = previewLayerId && previewOpacity > 0 ? layerDataUrls[previewLayerId] : '';

  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {layers.map((layer) => {
        const url = layerDataUrls[layer.id];
        if (!url) return null;
        const layerEvents = events.filter(ev => (ev.layerId || layers[0]?.id) === layer.id);
        if (layerEvents.length === 0) return null;
        const maskId = `vtt-state-mask-${layer.id}`;
        return (
          <svg
            key={layer.id}
            viewBox={`0 0 ${refW} ${refH}`}
            preserveAspectRatio="xMidYMid meet"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={refW} height={refH}>
                <rect x="0" y="0" width={refW} height={refH} fill="black" />
                {layerEvents.map(evt => {
                  const polys = (evt.cells || [])
                    .map(k => {
                      const p = parseCellKey(k);
                      if (!p) return null;
                      const poly = getCellPolygon(p.col, p.row, grid, refW, refH);
                      return poly?.points || null;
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
                          strokeWidth="2"
                        />
                      ))}
                    </g>
                  );
                })}
              </mask>
            </defs>
            <image
              href={url}
              x="0"
              y="0"
              width={refW}
              height={refH}
              preserveAspectRatio="none"
              mask={`url(#${maskId})`}
            />
          </svg>
        );
      })}

      {/* Full-map Preview aligned identically to Map A stage/img transforms */}
      {previewUrl && (
        stageStyle && imgStyle ? (
          <div style={{ ...stageStyle, opacity: previewOpacity, transition: 'opacity 0.25s ease' }} className="pointer-events-none">
            <img src={previewUrl} alt="" draggable={false} style={imgStyle} />
          </div>
        ) : (
          <img
            src={previewUrl}
            alt=""
            draggable={false}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            style={{ opacity: previewOpacity, transition: 'opacity 0.25s ease' }}
          />
        )
      )}
    </div>
  );
}

/**
 * Highlight / painted-cell outlines rendered above the grid when painting
 * or previewing which cells an event affects.
 */
export default function VttMapStateOverlay({
  mapState,
  paintingEventId = null,
  highlightedEventId = null,
  grid,
  refW,
  refH,
}) {
  const events = mapState?.events || [];
  const targetId = paintingEventId || highlightedEventId;
  if (!refW || !refH || !targetId) return null;

  return (
    <svg
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 20 }}
      aria-hidden="true"
    >
      {events
        .filter(e => e.id === targetId)
        .map(evt =>
          (evt.cells || []).map(k => {
            const p = parseCellKey(k);
            if (!p) return null;
            const poly = getCellPolygon(p.col, p.row, grid, refW, refH);
            if (!poly?.points) return null;
            const col = evt.color || '#f59e0b';
            return (
              <g key={`paint-${evt.id}-${k}`}>
                <polygon
                  points={poly.points}
                  fill={col}
                  fillOpacity={paintingEventId ? '0.32' : '0.24'}
                  stroke={col}
                  strokeWidth={paintingEventId ? '3' : '2.6'}
                  strokeDasharray={paintingEventId ? '7 4' : undefined}
                />
                {paintingEventId && poly.cx != null && poly.cy != null && (
                  <circle cx={poly.cx} cy={poly.cy} r="3.5" fill="#fff7ed" stroke={col} strokeWidth="1.5" />
                )}
              </g>
            );
          })
        )}
    </svg>
  );
}

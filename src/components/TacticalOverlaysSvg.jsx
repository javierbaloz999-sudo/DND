import { useMemo } from 'react';
import {
  getCellPolygon,
  parseCellKey,
  measureMapDistance,
  SCALE_UNITS,
} from '../utils/mapGrid.js';

export const AREA_TOOLS = [
  { id: 'ruler',  label: 'Regla',  icon: 'ph-ruler',        color: '#38bdf8' },
  { id: 'circle', label: 'Esfera', icon: 'ph-circle',       color: '#f97316' },
  { id: 'cone',   label: 'Cono',   icon: 'ph-triangle',     color: '#ef4444' },
  { id: 'cube',   label: 'Cubo',   icon: 'ph-square',       color: '#a855f7' },
  { id: 'ray',    label: 'Línea',  icon: 'ph-arrows-out-line-horizontal', color: '#eab308' },
];

export const DM_BRUSH_TOOLS = [
  { id: 'fog',          label: 'Niebla',       icon: 'ph-cloud-fog',    desc: 'Cubrir/revelar casillas de Niebla de Guerra' },
  { id: 'difficult',    label: 'Difícil ×2',   icon: 'ph-mountains',    desc: 'Terreno difícil (cuesta ×2 de velocidad)' },
  { id: 'cover-half',   label: 'Cob. ½ (+2)',  icon: 'ph-shield',       desc: 'Media cobertura (+2 CA y Salv. DES)' },
  { id: 'cover-three',  label: 'Cob. ¾ (+5)',  icon: 'ph-shield-check', desc: 'Tres cuartos de cobertura (+5 CA y Salv. DES)' },
  { id: 'elevation',    label: 'Altura',       icon: 'ph-stairs',       desc: 'Marcar elevación (+10 ft / -10 ft)' },
  { id: 'eraser',       label: 'Borrar',       icon: 'ph-eraser',       desc: 'Borrar todas las capas tácticas de la casilla' },
];

/**
 * Renders terrain/cover/elevation layers (below tokens), Fog of War (above
 * tokens for players, translucent for DM), and spell AoE measurement templates
 * (Regla, Esfera, Cono 53°, Cubo, Línea 5ft).
 */
export function TacticalCellLayersSvg({
  cellLayers = {},
  grid,
  vw,
  vh,
  isPlayerView = false,
  mode = 'terrain', // 'terrain' (below tokens) | 'fog' (above tokens)
}) {
  const entries = useMemo(() => {
    if (!grid || grid.type === 'none' || !cellLayers) return [];
    const out = [];
    for (const [key, data] of Object.entries(cellLayers)) {
      if (!data) continue;
      if (mode === 'fog' && !data.fog) continue;
      if (mode === 'terrain' && !data.difficult && !data.cover && !data.elevation) continue;
      const parsed = parseCellKey(key);
      if (!parsed) continue;
      const poly = getCellPolygon(parsed.col, parsed.row, grid, vw, vh);
      if (!poly) continue;
      out.push({ key, data, poly });
    }
    return out;
  }, [cellLayers, grid, vw, vh, mode]);

  if (entries.length === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className={`absolute inset-0 w-full h-full pointer-events-none ${mode === 'fog' ? 'z-35' : 'z-10'}`}
    >
      {mode === 'terrain' && (
        <defs>
          <pattern id="difficultHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="10" stroke="rgba(217, 119, 6, 0.55)" strokeWidth="2.5" />
          </pattern>
        </defs>
      )}

      {mode === 'terrain' && entries.map(({ key, data, poly }) => {
        const fontSize = Math.max(8, Math.min(13, poly.size * 0.22));
        return (
          <g key={key}>
            {data.difficult && (
              <>
                <polygon points={poly.points} fill="rgba(180, 83, 9, 0.22)" />
                <polygon points={poly.points} fill="url(#difficultHatch)" stroke="rgba(245, 158, 11, 0.6)" strokeWidth="1.2" />
              </>
            )}
            {data.cover === 'half' && (
              <>
                <polygon points={poly.points} fill="rgba(56, 189, 248, 0.18)" stroke="rgba(56, 189, 248, 0.8)" strokeWidth="1.8" />
                <text
                  x={poly.cx}
                  y={poly.cy + fontSize * 0.35}
                  textAnchor="middle"
                  fill="#bae6fd"
                  fontSize={fontSize}
                  fontWeight="900"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                >
                  ½
                </text>
              </>
            )}
            {data.cover === 'three-quarters' && (
              <>
                <polygon points={poly.points} fill="rgba(37, 99, 235, 0.28)" stroke="rgba(96, 165, 250, 0.95)" strokeWidth="2.2" />
                <text
                  x={poly.cx}
                  y={poly.cy + fontSize * 0.35}
                  textAnchor="middle"
                  fill="#dbeafe"
                  fontSize={fontSize}
                  fontWeight="900"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                >
                  ¾
                </text>
              </>
            )}
            {typeof data.elevation === 'number' && data.elevation !== 0 && (
              <>
                <polygon
                  points={poly.points}
                  fill={data.elevation > 0 ? 'rgba(16, 185, 129, 0.16)' : 'rgba(120, 53, 15, 0.24)'}
                  stroke={data.elevation > 0 ? 'rgba(52, 211, 153, 0.75)' : 'rgba(217, 119, 6, 0.65)'}
                  strokeWidth="1.5"
                />
                <text
                  x={poly.cx}
                  y={poly.cy - (data.cover ? fontSize * 0.65 : -fontSize * 0.35)}
                  textAnchor="middle"
                  fill={data.elevation > 0 ? '#a7f3d0' : '#fde68a'}
                  fontSize={Math.max(8, fontSize * 0.88)}
                  fontWeight="800"
                  style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                >
                  {data.elevation > 0 ? `+${data.elevation}ft` : `${data.elevation}ft`}
                </text>
              </>
            )}
          </g>
        );
      })}

      {mode === 'fog' && entries.map(({ key, poly }) => (
        <polygon
          key={key}
          points={poly.points}
          fill={isPlayerView ? '#060403' : 'rgba(8, 6, 5, 0.64)'}
          stroke={isPlayerView ? '#060403' : 'rgba(148, 163, 184, 0.28)'}
          strokeWidth={isPlayerView ? 1.5 : 1}
        />
      ))}
    </svg>
  );
}

/**
 * Renders interactive Spell AoE & Measurement Templates (Regla, Esfera, Cono 53°, Cubo, Línea 5ft).
 */
export function SpellAreaOverlaySvg({
  template, // { kind: 'ruler'|'circle'|'cone'|'cube'|'ray', p1: {x,y}, p2: {x,y} }
  grid,
  vw,
  vh,
}) {
  if (!template || !template.p1 || !template.p2) return null;

  const x1 = template.p1.x * vw;
  const y1 = template.p1.y * vh;
  const x2 = template.p2.x * vw;
  const y2 = template.p2.y * vh;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distPx = Math.hypot(dx, dy);
  if (distPx < 3) return null;

  const measure = measureMapDistance(template.p1, template.p2, grid, vw, vh);
  const cols = Math.max(4, Math.min(80, Number(grid?.columns) || 20));
  const cellPx = vw / cols;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid?.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid?.scaleUnit || 'ft');
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const kind = template.kind || 'ruler';

  const meta = AREA_TOOLS.find(t => t.id === kind) || AREA_TOOLS[0];
  const stroke = meta.color;

  let labelText = measure.label;
  if (kind === 'circle') labelText = `Radio ${measure.scaled} ${unitShort} (${measure.cells})`;
  else if (kind === 'cone') labelText = `Cono ${measure.scaled} ${unitShort}`;
  else if (kind === 'cube') labelText = `Cubo ${measure.scaled} ${unitShort}`;
  else if (kind === 'ray') labelText = `Línea ${measure.scaled} ${unitShort}`;

  const labelW = Math.max(122, labelText.length * 7.2 + 20);

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-25"
    >
      {kind === 'ruler' && (
        <g>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="3" strokeDasharray="7 4" />
          <circle cx={x1} cy={y1} r="5" fill={stroke} />
          <circle cx={x2} cy={y2} r="5" fill={stroke} />
        </g>
      )}

      {kind === 'circle' && (
        <g>
          <circle cx={x1} cy={y1} r={distPx} fill="rgba(249, 115, 22, 0.22)" stroke={stroke} strokeWidth="2.5" strokeDasharray="8 4" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
          <circle cx={x1} cy={y1} r="4.5" fill={stroke} />
        </g>
      )}

      {kind === 'cone' && (() => {
        // D&D 5e cone: width at the far end equals its length (half-angle = atan(0.5) ≈ 26.565°)
        const angle = Math.atan2(dy, dx);
        const halfAngle = Math.atan(0.5);
        const sideLen = distPx / Math.cos(halfAngle);
        const lx = x1 + Math.cos(angle - halfAngle) * sideLen;
        const ly = y1 + Math.sin(angle - halfAngle) * sideLen;
        const rx = x1 + Math.cos(angle + halfAngle) * sideLen;
        const ry = y1 + Math.sin(angle + halfAngle) * sideLen;
        const pathD = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)} A${sideLen.toFixed(1)} ${sideLen.toFixed(1)} 0 0 1 ${rx.toFixed(1)} ${ry.toFixed(1)} Z`;
        return (
          <g>
            <path d={pathD} fill="rgba(239, 68, 68, 0.24)" stroke={stroke} strokeWidth="2.5" />
            <circle cx={x1} cy={y1} r="4.5" fill={stroke} />
          </g>
        );
      })()}

      {kind === 'cube' && (() => {
        const angle = Math.atan2(dy, dx);
        const side = distPx;
        const deg = (angle * 180) / Math.PI;
        return (
          <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`}>
            <rect
              x="0"
              y={(-side / 2).toFixed(1)}
              width={side.toFixed(1)}
              height={side.toFixed(1)}
              fill="rgba(168, 85, 247, 0.22)"
              stroke={stroke}
              strokeWidth="2.5"
              strokeDasharray="6 3"
            />
            <circle cx="0" cy="0" r="4.5" fill={stroke} />
          </g>
        );
      })()}

      {kind === 'ray' && (() => {
        const angle = Math.atan2(dy, dx);
        const deg = (angle * 180) / Math.PI;
        const bandH = Math.max(14, cellPx);
        return (
          <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`}>
            <rect
              x="0"
              y={(-bandH / 2).toFixed(1)}
              width={distPx.toFixed(1)}
              height={bandH.toFixed(1)}
              rx="4"
              fill="rgba(234, 179, 8, 0.24)"
              stroke={stroke}
              strokeWidth="2.5"
            />
            <circle cx="0" cy="0" r="4.5" fill={stroke} />
          </g>
        );
      })()}

      {/* Floating measurement pill */}
      <g>
        <rect
          x={mx - labelW / 2}
          y={my - 26}
          width={labelW}
          height="22"
          rx="6"
          fill="rgba(12, 18, 28, 0.92)"
          stroke={stroke}
          strokeWidth="1.2"
        />
        <text
          x={mx}
          y={my - 11}
          textAnchor="middle"
          fill="#f8fafc"
          fontSize="11.5"
          fontWeight="800"
        >
          {labelText}
        </text>
      </g>
    </svg>
  );
}

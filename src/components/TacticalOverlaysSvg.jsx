import { useMemo } from 'react';
import {
  getCellPolygon,
  parseCellKey,
  getAllVisibleCellKeys,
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
  liveVisibleCells = null, // Set<cellKey> | null — when set in player fog mode, enables dynamic per-PJ vision
  exploredCells = null, // Set<cellKey> | null — cells visited by this PJ (rendered in memory penumbra)
}) {
  const dynamicFogActive = Boolean(mode === 'fog' && isPlayerView && liveVisibleCells);

  const entries = useMemo(() => {
    if (!grid || grid.type === 'none') return [];
    if (dynamicFogActive) {
      const allKeys = getAllVisibleCellKeys(grid, vw, vh);
      const out = [];
      for (const key of allKeys) {
        // Currently in live LOS/vision: 100% clear
        if (liveVisibleCells.has(key)) continue;
        const parsed = parseCellKey(key);
        if (!parsed) continue;
        const poly = getCellPolygon(parsed.col, parsed.row, grid, vw, vh);
        if (!poly) continue;
        const hasBaseFog = Boolean(cellLayers?.[key]?.fog);
        const wasExplored = Boolean(exploredCells?.has(key)) || !hasBaseFog;
        out.push({ key, poly, kind: wasExplored ? 'dim' : 'opaque' });
      }
      return out;
    }
    if (!cellLayers) return [];
    const out = [];
    for (const [key, data] of Object.entries(cellLayers)) {
      if (!data) continue;
      if (mode === 'fog' && !data.fog) continue;
      if (mode === 'terrain' && !data.difficult && !data.cover && !data.elevation) continue;
      const parsed = parseCellKey(key);
      if (!parsed) continue;
      const poly = getCellPolygon(parsed.col, parsed.row, grid, vw, vh);
      if (!poly) continue;
      out.push({ key, data, poly, kind: 'opaque' });
    }
    return out;
  }, [cellLayers, grid, vw, vh, mode, dynamicFogActive, liveVisibleCells, exploredCells]);

  if (entries.length === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className={`absolute inset-0 w-full h-full pointer-events-none ${mode === 'fog' ? 'z-[35]' : 'z-10'}`}
    >
      {mode === 'terrain' && (
        <defs>
          <pattern id="difficultHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="10" stroke="rgba(217, 119, 6, 0.55)" strokeWidth="2.5" />
          </pattern>
        </defs>
      )}

      {mode === 'fog' && (
        <defs>
          <filter id={isPlayerView ? 'fogSoftEdgePlayer' : 'fogSoftEdgeDm'} x="-8%" y="-8%" width="116%" height="116%">
            <feGaussianBlur stdDeviation="4.2" />
          </filter>
          <radialGradient id="fogPuffLight" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#64748b" stopOpacity="0.44" />
            <stop offset="55%" stopColor="#334155" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#0d111a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="fogPuffSoft" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.30" />
            <stop offset="60%" stopColor="#475569" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#0d111a" stopOpacity="0" />
          </radialGradient>
          <pattern id={isPlayerView ? 'fogMistPlayer' : 'fogMistDm'} width="140" height="140" patternUnits="userSpaceOnUse">
            <rect width="140" height="140" fill={isPlayerView ? '#0d111a' : '#111622'} />
            <circle cx="28" cy="30" r="46" fill="url(#fogPuffLight)" />
            <circle cx="102" cy="44" r="52" fill="url(#fogPuffSoft)" />
            <circle cx="64" cy="96" r="56" fill="url(#fogPuffLight)" />
            <circle cx="122" cy="118" r="44" fill="url(#fogPuffSoft)" />
            <circle cx="14" cy="112" r="40" fill="url(#fogPuffSoft)" />
            <ellipse cx="72" cy="24" rx="44" ry="22" fill="url(#fogPuffSoft)" />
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

      {mode === 'fog' && dynamicFogActive ? (
        <>
          {/* Explored memory penumbra (architecture visible, creatures hidden) */}
          <g filter={`url(#${isPlayerView ? 'fogSoftEdgePlayer' : 'fogSoftEdgeDm'})`}>
            {entries.map(({ key, poly, kind }) => kind === 'dim' ? (
              <polygon
                key={`dim-${key}`}
                points={poly.points}
                fill="rgba(8, 12, 20, 0.68)"
                stroke="rgba(8, 12, 20, 0.45)"
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
            ) : null)}
          </g>
          {/* Unexplored opaque fog */}
          <g opacity={1} filter={`url(#${isPlayerView ? 'fogSoftEdgePlayer' : 'fogSoftEdgeDm'})`}>
            {entries.map(({ key, poly, kind }) => kind === 'opaque' ? (
              <polygon
                key={`fog-${key}`}
                points={poly.points}
                fill="url(#fogMistPlayer)"
                stroke="#0d111a"
                strokeWidth={3.5}
                strokeLinejoin="round"
              />
            ) : null)}
          </g>
        </>
      ) : mode === 'fog' && (
        <g opacity={isPlayerView ? 1 : 0.66} filter={isPlayerView ? 'url(#fogSoftEdgePlayer)' : 'url(#fogSoftEdgeDm)'}>
          {entries.map(({ key, poly }) => (
            <polygon
              key={key}
              points={poly.points}
              fill={`url(#${isPlayerView ? 'fogMistPlayer' : 'fogMistDm'})`}
              stroke={isPlayerView ? '#0d111a' : 'rgba(148, 163, 184, 0.35)'}
              strokeWidth={isPlayerView ? 3.5 : 1.4}
              strokeLinejoin="round"
            />
          ))}
        </g>
      )}
    </svg>
  );
}

/**
 * Compact floating legend + visibility toggle for terrain/cover/elevation layers.
 * Never affects Fog of War (which only the DM can reveal/cover).
 */
export function TacticalTerrainLegend({
  cellLayers = {},
  showTerrainLayers = true,
  onToggleTerrainLayers = null,
}) {
  const present = useMemo(() => {
    const flags = { difficult: false, half: false, three: false, elevation: false };
    Object.values(cellLayers || {}).forEach(c => {
      if (!c) return;
      if (c.difficult) flags.difficult = true;
      if (c.cover === 'half') flags.half = true;
      if (c.cover === 'three-quarters') flags.three = true;
      if (typeof c.elevation === 'number' && c.elevation !== 0) flags.elevation = true;
    });
    return flags;
  }, [cellLayers]);

  const hasAny = present.difficult || present.half || present.three || present.elevation;
  if (!hasAny) return null;

  return (
    <div
      onPointerDown={e => e.stopPropagation()}
      className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 flex-wrap justify-center max-w-[72%] px-2.5 py-1.5 rounded-xl bg-[#1c120a]/92 border border-[#8b6914]/50 shadow-xl text-[10px] text-[#f2e0b6] backdrop-blur-sm"
    >
      {onToggleTerrainLayers && (
        <button
          type="button"
          onClick={onToggleTerrainLayers}
          title={showTerrainLayers ? 'Ocultar marcas de terreno/cobertura/altura (no afecta a la Niebla)' : 'Mostrar marcas de terreno/cobertura/altura'}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-bold transition-colors ${
            showTerrainLayers
              ? 'bg-[#3d2512] border-[#d4a84b]/50 text-[#f2d08b]'
              : 'bg-[#2c1a0e] border-[#8b6914]/35 text-[#a08060] hover:text-[#f2e0b6]'
          }`}
        >
          <i className={`ph-bold ${showTerrainLayers ? 'ph-eye' : 'ph-eye-slash'} text-[11px]`}></i>
          <span>Terreno</span>
        </button>
      )}
      {showTerrainLayers && (
        <>
          {present.difficult && (
            <span className="inline-flex items-center gap-1 text-[#fcd34d] font-bold">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#b45309]/70 border border-[#f59e0b] inline-block" />
              Difícil (×2 mov)
            </span>
          )}
          {present.half && (
            <span className="inline-flex items-center gap-1 text-[#bae6fd] font-bold">
              <span className="px-1 rounded bg-[#0284c7]/40 border border-[#38bdf8] text-[9px] leading-tight">½</span>
              Cobertura (+2 CA)
            </span>
          )}
          {present.three && (
            <span className="inline-flex items-center gap-1 text-[#dbeafe] font-bold">
              <span className="px-1 rounded bg-[#2563eb]/50 border border-[#60a5fa] text-[9px] leading-tight">¾</span>
              Cobertura (+5 CA)
            </span>
          )}
          {present.elevation && (
            <span className="inline-flex items-center gap-1 text-[#a7f3d0] font-bold">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]/35 border border-[#34d399] inline-block" />
              Altura
            </span>
          )}
        </>
      )}
    </div>
  );
}

function inferAreaElement(label = '', color = '', kind = '') {
  const norm = String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/fuego|llama|bola de fuego|inmol|fire|ardient|muro de fuego|esfera flam/.test(norm)) return 'fire';
  if (/frio|hielo|escarcha|ventisca|granizo|cold|ice|frost/.test(norm)) return 'frost';
  if (/veneno|apestos|mortal|acido|niebla|nube|poison|acid|fog/.test(norm)) return 'poison';
  if (/relampago|rayo|trueno|electric|tormenta|lightning|thunder/.test(norm)) return 'lightning';
  if (/luz|solar|radiant|sagrada|sanct|espiritu|guardian/.test(norm)) return 'radiant';
  if (/oscur|hambre|arcano|fuerza|hadar|silencio|muro de fuerza|cube|cubo/.test(norm)) return 'arcane';
  const c = String(color || '').toLowerCase();
  if (c === '#f97316' || c === '#fb923c' || c === '#ef4444' || kind === 'cone') return 'fire';
  if (c === '#38bdf8' || c === '#60a5fa') return 'frost';
  if (c === '#22c55e' || c === '#34d399' || c === '#84cc16') return 'poison';
  if (c === '#eab308' || c === '#facc15' || kind === 'ray') return 'radiant';
  if (c === '#a855f7' || c === '#c084fc' || kind === 'cube') return 'arcane';
  return 'default';
}

function safeSvgId(raw = '') {
  return String(raw || 'x').replace(/[^a-zA-Z0-9_-]/g, '_');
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
  const rawStepX = vw / cols;
  const cellPx = grid?.type === 'hex-flat'
    ? (rawStepX / 1.5) * Math.sqrt(3)
    : rawStepX;
  const shapeDistPx = (grid && grid.type && grid.type !== 'none' && measure.cells > 0)
    ? measure.cells * cellPx
    : distPx;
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
  const gradId = `aoe_tpl_grad_${kind}`;
  const patId = `aoe_tpl_pat_${kind}`;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[25]"
    >
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.40" />
          <stop offset="65%" stopColor={stroke} stopOpacity="0.18" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.06" />
        </radialGradient>
        <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <line x1="0" y1="0" x2="0" y2="18" stroke={stroke} strokeWidth="1" strokeOpacity="0.22" />
          <circle cx="9" cy="9" r="1.2" fill="#fef9c3" fillOpacity="0.28" />
        </pattern>
      </defs>

      {kind === 'ruler' && (
        <g>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="3" strokeDasharray="7 4" />
          <circle cx={x1} cy={y1} r="5" fill={stroke} />
          <circle cx={x2} cy={y2} r="5" fill={stroke} />
        </g>
      )}

      {kind === 'circle' && (
        <g>
          <circle cx={x1} cy={y1} r={shapeDistPx} fill={`url(#${gradId})`} />
          <circle cx={x1} cy={y1} r={shapeDistPx} fill={`url(#${patId})`} stroke={stroke} strokeWidth="2.8" />
          <circle
            cx={x1}
            cy={y1}
            r={Math.max(8, shapeDistPx * 0.92)}
            fill="none"
            stroke="#fef3c7"
            strokeWidth="1.2"
            strokeDasharray="10 7 3 7"
            opacity="0.72"
            className="vtt-aoe-spin"
          />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth="2" strokeDasharray="4 4" opacity="0.85" />
          <circle cx={x1} cy={y1} r="4.5" fill="#fef9c3" stroke={stroke} strokeWidth="1.8" />
        </g>
      )}

      {kind === 'cone' && (() => {
        // D&D 5e cone: width at the far end equals its length (half-angle = atan(0.5) ≈ 26.565°)
        const angle = Math.atan2(dy, dx);
        const halfAngle = Math.atan(0.5);
        const sideLen = shapeDistPx / Math.cos(halfAngle);
        const lx = x1 + Math.cos(angle - halfAngle) * sideLen;
        const ly = y1 + Math.sin(angle - halfAngle) * sideLen;
        const rx = x1 + Math.cos(angle + halfAngle) * sideLen;
        const ry = y1 + Math.sin(angle + halfAngle) * sideLen;
        const pathD = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)} A${sideLen.toFixed(1)} ${sideLen.toFixed(1)} 0 0 1 ${rx.toFixed(1)} ${ry.toFixed(1)} Z`;
        return (
          <g className="vtt-aoe-pulse">
            <path d={pathD} fill={`url(#${gradId})`} stroke={stroke} strokeWidth="4" strokeOpacity="0.35" />
            <path d={pathD} fill={`url(#${patId})`} stroke={stroke} strokeWidth="2.4" />
            <circle cx={x1} cy={y1} r="4.5" fill="#fef9c3" stroke={stroke} strokeWidth="1.8" />
          </g>
        );
      })()}

      {kind === 'cube' && (() => {
        const angle = Math.atan2(dy, dx);
        const side = shapeDistPx;
        const deg = (angle * 180) / Math.PI;
        return (
          <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`} className="vtt-aoe-pulse">
            <rect
              x="0"
              y={(-side / 2).toFixed(1)}
              width={side.toFixed(1)}
              height={side.toFixed(1)}
              fill={`url(#${gradId})`}
              stroke={stroke}
              strokeWidth="4"
              strokeOpacity="0.35"
            />
            <rect
              x="0"
              y={(-side / 2).toFixed(1)}
              width={side.toFixed(1)}
              height={side.toFixed(1)}
              fill={`url(#${patId})`}
              stroke={stroke}
              strokeWidth="2.3"
              strokeDasharray="6 3"
            />
            <circle cx="0" cy="0" r="4.5" fill="#fef9c3" stroke={stroke} strokeWidth="1.8" />
          </g>
        );
      })()}

      {kind === 'ray' && (() => {
        const angle = Math.atan2(dy, dx);
        const deg = (angle * 180) / Math.PI;
        const bandH = Math.max(14, cellPx);
        return (
          <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`} className="vtt-aoe-pulse">
            <rect
              x="0"
              y={(-bandH / 2).toFixed(1)}
              width={shapeDistPx.toFixed(1)}
              height={bandH.toFixed(1)}
              rx="4"
              fill={`url(#${gradId})`}
              stroke={stroke}
              strokeWidth="4.5"
              strokeOpacity="0.35"
            />
            <rect
              x="0"
              y={(-bandH / 2).toFixed(1)}
              width={shapeDistPx.toFixed(1)}
              height={bandH.toFixed(1)}
              rx="4"
              fill={`url(#${patId})`}
              stroke="#fef9c3"
              strokeWidth="1.8"
            />
            <circle cx="0" cy="0" r="4.5" fill="#fef9c3" stroke={stroke} strokeWidth="1.8" />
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

export const AURA_COLORS = [
  { id: '#facc15', label: 'Dorado' },
  { id: '#38bdf8', label: 'Celeste' },
  { id: '#34d399', label: 'Esmeralda' },
  { id: '#c084fc', label: 'Arcano' },
  { id: '#fb923c', label: 'Fuego' },
  { id: '#f87171', label: 'Carmesí' },
];

export const AURA_RADII = [5, 10, 15, 20, 30, 40];

/**
 * Renders glowing D&D 5e/2024 Emanations / Auras attached to creature tokens.
 * Radiates from the token's edge (`tokenRadius + auraCells * cellPx`).
 */
export function TokenAurasOverlaySvg({
  items = [], // [{ id, x, y, size, aura: { radiusFt, color, label } }]
  grid,
  vw,
  vh,
}) {
  const active = useMemo(
    () => (items || []).filter(it => it?.aura && Number(it.aura.radiusFt) > 0),
    [items]
  );
  if (active.length === 0) return null;

  const cols = Math.max(4, Math.min(80, Number(grid?.columns) || 20));
  const rawStepX = vw / cols;
  const cellPx = grid?.type === 'hex-flat' ? (rawStepX / 1.5) * Math.sqrt(3) : rawStepX;
  const scaleVal = Number(grid?.scaleValue) > 0 ? Number(grid.scaleValue) : 5;
  const scaleUnit = grid?.scaleUnit || 'ft';
  const ftPerCell = scaleUnit === 'm'
    ? scaleVal * 3.28084
    : scaleUnit === 'squares'
      ? scaleVal * 5
      : scaleVal;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[12]"
    >
      <defs>
        {active.map(it => {
          const sid = safeSvgId(it.id);
          const color = it.aura.color || '#facc15';
          return (
            <radialGradient key={`ag-${sid}`} id={`aura_grad_${sid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={color} stopOpacity="0.06" />
              <stop offset="68%" stopColor={color} stopOpacity="0.16" />
              <stop offset="100%" stopColor={color} stopOpacity="0.28" />
            </radialGradient>
          );
        })}
      </defs>
      {active.map(it => {
        const sid = safeSvgId(it.id);
        const cx = it.x * vw;
        const cy = it.y * vh;
        const tokenRadius = ((Number(it.size) || 1) * cellPx) / 2;
        const auraCells = Number(it.aura.radiusFt) / Math.max(0.5, ftPerCell);
        const r = Math.max(cellPx * 0.6, tokenRadius + auraCells * cellPx);
        const color = it.aura.color || '#facc15';
        const lbl = it.aura.label ? `${it.aura.label} (${it.aura.radiusFt}ft)` : `Aura ${it.aura.radiusFt}ft`;
        const lblW = Math.max(66, lbl.length * 6.2 + 14);
        return (
          <g key={it.id}>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill={`url(#aura_grad_${sid})`}
              stroke={color}
              strokeOpacity="0.82"
              strokeWidth="2"
              strokeDasharray="7 5"
              className="vtt-aoe-pulse"
            />
            <circle
              cx={cx}
              cy={cy}
              r={Math.max(10, r * 0.88)}
              fill="none"
              stroke={color}
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeDasharray="12 10 2 10"
              className="vtt-aoe-spin"
            />
            <rect
              x={cx - lblW / 2}
              y={cy - r - 10}
              width={lblW}
              height="16"
              rx="8"
              fill="rgba(12, 16, 24, 0.88)"
              stroke={color}
              strokeWidth="1"
            />
            <text
              x={cx}
              y={cy - r + 1.5}
              textAnchor="middle"
              fill="#f8fafc"
              fontSize="9.5"
              fontWeight="800"
            >
              {lbl}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Renders persistent pinned Spell AoE zones (e.g., Darkness, Fog Cloud, Wall of Fire)
 * visible to both DM and players at z-[13] (below tokens, above terrain).
 */
export function PinnedAreasOverlaySvg({
  areas = [], // [{ id, kind, p1, p2, color, label }]
  grid,
  vw,
  vh,
}) {
  if (!Array.isArray(areas) || areas.length === 0) return null;
  const cols = Math.max(4, Math.min(80, Number(grid?.columns) || 20));
  const rawStepX = vw / cols;
  const cellPx = grid?.type === 'hex-flat' ? (rawStepX / 1.5) * Math.sqrt(3) : rawStepX;
  const unitMeta = SCALE_UNITS.find(u => u.id === (grid?.scaleUnit || 'ft'));
  const unitShort = unitMeta ? unitMeta.short : (grid?.scaleUnit || 'ft');

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[13]"
    >
      <defs>
        {areas.map(area => {
          if (!area?.p1 || !area?.p2) return null;
          const sid = safeSvgId(area.id);
          const kind = area.kind || 'circle';
          const meta = AREA_TOOLS.find(t => t.id === kind) || AREA_TOOLS[1];
          const color = area.color || meta.color;
          const el = inferAreaElement(area.label, color, kind);
          return (
            <g key={`pdef-${sid}`}>
              <radialGradient id={`pin_grad_${sid}`} cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor={color} stopOpacity={el === 'fire' ? '0.42' : el === 'arcane' ? '0.36' : '0.28'} />
                <stop offset="68%" stopColor={color} stopOpacity="0.20" />
                <stop offset="100%" stopColor={color} stopOpacity="0.08" />
              </radialGradient>
              <pattern id={`pin_pat_${sid}`} width="22" height="22" patternUnits="userSpaceOnUse">
                {el === 'fire' && (
                  <>
                    <circle cx="6" cy="7" r="2" fill="#fef08a" fillOpacity="0.32" />
                    <circle cx="16" cy="15" r="1.4" fill="#fb923c" fillOpacity="0.38" />
                  </>
                )}
                {el === 'frost' && (
                  <path d="M11 3v16M3 11h16M5.5 5.5l11 11M16.5 5.5l-11 11" stroke="#e0f2fe" strokeWidth="0.7" strokeOpacity="0.28" />
                )}
                {el === 'poison' && (
                  <>
                    <circle cx="7" cy="8" r="4" fill={color} fillOpacity="0.18" />
                    <circle cx="16" cy="16" r="3" fill="#bef264" fillOpacity="0.18" />
                  </>
                )}
                {(el === 'lightning' || el === 'arcane' || el === 'radiant' || el === 'default') && (
                  <>
                    <line x1="0" y1="22" x2="22" y2="0" stroke={color} strokeWidth="0.9" strokeOpacity="0.22" />
                    <circle cx="11" cy="11" r="1.2" fill="#fef9c3" fillOpacity="0.3" />
                  </>
                )}
              </pattern>
            </g>
          );
        })}
      </defs>
      {areas.map(area => {
        if (!area?.p1 || !area?.p2) return null;
        const sid = safeSvgId(area.id);
        const x1 = area.p1.x * vw;
        const y1 = area.p1.y * vh;
        const x2 = area.p2.x * vw;
        const y2 = area.p2.y * vh;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const distPx = Math.hypot(dx, dy);
        if (distPx < 3) return null;

        const measure = measureMapDistance(area.p1, area.p2, grid, vw, vh);
        const shapeDistPx = (grid && grid.type && grid.type !== 'none' && measure.cells > 0)
          ? measure.cells * cellPx
          : distPx;
        const kind = area.kind || 'circle';
        const meta = AREA_TOOLS.find(t => t.id === kind) || AREA_TOOLS[1];
        const color = area.color || meta.color;
        const label = area.label?.trim()
          ? `${area.label.trim()} · ${measure.scaled} ${unitShort}`
          : `${meta.label} ${measure.scaled} ${unitShort}`;
        const labelW = Math.max(88, label.length * 6.5 + 16);
        const lx = kind === 'circle' ? x1 : (x1 + x2) / 2;
        const ly = kind === 'circle' ? y1 - shapeDistPx : (y1 + y2) / 2;

        return (
          <g key={area.id}>
            {kind === 'circle' && (
              <>
                <circle cx={x1} cy={y1} r={shapeDistPx} fill={`url(#pin_grad_${sid})`} />
                <circle cx={x1} cy={y1} r={shapeDistPx} fill={`url(#pin_pat_${sid})`} stroke={color} strokeWidth="2.4" className="vtt-aoe-pulse" />
                <circle cx={x1} cy={y1} r={Math.max(8, shapeDistPx * 0.88)} fill="none" stroke={color} strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="10 8" className="vtt-aoe-spin" />
              </>
            )}
            {kind === 'cone' && (() => {
              const angle = Math.atan2(dy, dx);
              const halfAngle = Math.atan(0.5);
              const sideLen = shapeDistPx / Math.cos(halfAngle);
              const pxL = x1 + Math.cos(angle - halfAngle) * sideLen;
              const pyL = y1 + Math.sin(angle - halfAngle) * sideLen;
              const pxR = x1 + Math.cos(angle + halfAngle) * sideLen;
              const pyR = y1 + Math.sin(angle + halfAngle) * sideLen;
              const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} L${pxL.toFixed(1)} ${pyL.toFixed(1)} A${sideLen.toFixed(1)} ${sideLen.toFixed(1)} 0 0 1 ${pxR.toFixed(1)} ${pyR.toFixed(1)} Z`;
              return (
                <g className="vtt-aoe-pulse">
                  <path d={d} fill={`url(#pin_grad_${sid})`} stroke={color} strokeWidth="3.5" strokeOpacity="0.35" />
                  <path d={d} fill={`url(#pin_pat_${sid})`} stroke={color} strokeWidth="2.2" />
                </g>
              );
            })()}
            {kind === 'cube' && (() => {
              const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
              return (
                <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`} className="vtt-aoe-pulse">
                  <rect x="0" y={(-shapeDistPx / 2).toFixed(1)} width={shapeDistPx.toFixed(1)} height={shapeDistPx.toFixed(1)} fill={`url(#pin_grad_${sid})`} stroke={color} strokeWidth="3.5" strokeOpacity="0.35" />
                  <rect x="0" y={(-shapeDistPx / 2).toFixed(1)} width={shapeDistPx.toFixed(1)} height={shapeDistPx.toFixed(1)} fill={`url(#pin_pat_${sid})`} stroke={color} strokeWidth="2.2" />
                </g>
              );
            })()}
            {kind === 'ray' && (() => {
              const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
              const bandH = Math.max(14, cellPx);
              return (
                <g transform={`translate(${x1.toFixed(1)} ${y1.toFixed(1)}) rotate(${deg.toFixed(1)})`} className="vtt-aoe-pulse">
                  <rect x="0" y={(-bandH / 2).toFixed(1)} width={shapeDistPx.toFixed(1)} height={bandH.toFixed(1)} rx="4" fill={`url(#pin_grad_${sid})`} stroke={color} strokeWidth="3.5" strokeOpacity="0.35" />
                  <rect x="0" y={(-bandH / 2).toFixed(1)} width={shapeDistPx.toFixed(1)} height={bandH.toFixed(1)} rx="4" fill={`url(#pin_pat_${sid})`} stroke={color} strokeWidth="2.2" />
                </g>
              );
            })()}
            <rect
              x={lx - labelW / 2}
              y={ly - 10}
              width={labelW}
              height="18"
              rx="9"
              fill="rgba(12, 16, 24, 0.88)"
              stroke={color}
              strokeWidth="1.1"
            />
            <text x={lx} y={ly + 2.5} textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="800">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Renders a shared animated Ping beacon (Alt + click) visible for ~2.5s.
 */
export function MapPingOverlaySvg({ ping, vw, vh }) {
  if (!ping || typeof ping.x !== 'number' || typeof ping.y !== 'number') return null;
  const cx = ping.x * vw;
  const cy = ping.y * vh;
  const color = ping.color || '#facc15';
  const name = ping.name || '';
  const nameW = name ? Math.max(54, name.length * 6.8 + 14) : 0;

  return (
    <svg
      key={ping.id || ping.ts}
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[45]"
    >
      <circle cx={cx} cy={cy} r="10" fill="none" stroke={color} strokeWidth="3.5" opacity="0.9">
        <animate attributeName="r" from="8" to="54" dur="1.1s" repeatCount="indefinite" />
        <animate attributeName="opacity" from="0.95" to="0" dur="1.1s" repeatCount="indefinite" />
      </circle>
      <circle cx={cx} cy={cy} r="6" fill="none" stroke={color} strokeWidth="2.5" opacity="0.8">
        <animate attributeName="r" from="6" to="38" begin="0.35s" dur="1.1s" repeatCount="indefinite" />
        <animate attributeName="opacity" from="0.85" to="0" begin="0.35s" dur="1.1s" repeatCount="indefinite" />
      </circle>
      <circle cx={cx} cy={cy} r="5.5" fill={color} stroke="#0d0906" strokeWidth="1.5" />
      {name && (
        <g>
          <rect
            x={cx - nameW / 2}
            y={cy - 32}
            width={nameW}
            height="19"
            rx="9"
            fill="rgba(12, 16, 24, 0.92)"
            stroke={color}
            strokeWidth="1.2"
          />
          <text x={cx} y={cy - 19} textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="800">
            {name}
          </text>
        </g>
      )}
    </svg>
  );
}

export const WALL_TOOLS = [
  { id: 'wall',        label: 'Muro sólido', icon: 'ph-wall',       color: '#fb923c', desc: 'Bloquea completamente el paso de jugadores' },
  { id: 'door',        label: 'Puerta',      icon: 'ph-door',       color: '#38bdf8', desc: 'Cerrada bloquea · clic para abrir/cerrar en vivo' },
  { id: 'climbable',   label: 'Escalable',   icon: 'ph-ladder',     color: '#34d399', desc: 'Almena o valla · requiere permiso DM (clic para habilitar, ×2 mov.)' },
  { id: 'wall-eraser', label: 'Borrar muro', icon: 'ph-eraser',     color: '#f87171', desc: 'Haz clic sobre cualquier línea para quitarla' },
];

/**
 * Renders tactical barrier lines (walls, doors, climbable walls) on both DM and Player maps.
 * - DM sees all walls, can click door/climbable badges to toggle open/closed, or click segments in wall-eraser mode.
 * - Players see doors/climbables (and solid walls only if `showWallsToPlayers` is true, or briefly highlighted in red when colliding).
 */
export function TacticalWallsOverlaySvg({
  walls = [],
  draftWall = null,       // { x1, y1, x2, y2, kind }
  vw,
  vh,
  isDm = false,
  showWallsToPlayers = false,
  eraserActive = false,
  hitWallIds = [],
  climbWallIds = [],
  onToggleWallOpen = null,
  onDeleteWall = null,
  onWallContextMenu = null,
}) {
  const hitSet = useMemo(() => new Set(hitWallIds || []), [hitWallIds]);
  const climbSet = useMemo(() => new Set(climbWallIds || []), [climbWallIds]);

  if ((!walls || walls.length === 0) && !draftWall) return null;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[14]"
    >
      {(walls || []).map(w => {
        if (!w) return null;
        const kind = w.kind || 'wall';
        const isHit = hitSet.has(w.id);
        const isClimbHit = climbSet.has(w.id);

        // On player view: hide solid walls unless showWallsToPlayers is enabled OR player is actively colliding with it
        if (!isDm && kind === 'wall' && !showWallsToPlayers && !isHit) {
          return null;
        }

        const x1 = w.x1 * vw;
        const y1 = w.y1 * vh;
        const x2 = w.x2 * vw;
        const y2 = w.y2 * vh;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;

        let stroke = '#f97316';
        let dash = undefined;
        let opacity = isDm ? 0.92 : 0.78;
        let width = isDm ? 5 : 4;

        if (kind === 'wall') {
          stroke = isHit ? '#ef4444' : '#f97316';
        } else if (kind === 'door') {
          stroke = w.open ? '#4ade80' : (isHit ? '#ef4444' : '#38bdf8');
          dash = w.open ? '6 6' : undefined;
          opacity = w.open ? 0.65 : 0.95;
        } else if (kind === 'climbable') {
          stroke = w.open ? (isClimbHit ? '#fde047' : '#34d399') : (isHit ? '#ef4444' : '#f59e0b');
          dash = '9 5';
        }

        const canToggle = !eraserActive && Boolean(onToggleWallOpen) && (
          isDm ? (kind === 'door' || kind === 'climbable') : (kind === 'door' && !w.locked)
        );
        const canDelete = isDm && eraserActive && Boolean(onDeleteWall);

        return (
          <g key={w.id}>
            {/* Dark outer halo for contrast on bright/dark maps */}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="rgba(10, 8, 6, 0.85)"
              strokeWidth={width + 3}
              strokeLinecap="round"
              strokeDasharray={dash}
              opacity={opacity * 0.9}
            />
            {/* Main colored wall line */}
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={isHit ? width + 2 : width}
              strokeLinecap="round"
              strokeDasharray={dash}
              opacity={opacity}
            />
            {/* Endpoint anchors (DM only) */}
            {isDm && (
              <>
                <circle cx={x1} cy={y1} r="3.5" fill={stroke} stroke="#0d0906" strokeWidth="1.2" />
                <circle cx={x2} cy={y2} r="3.5" fill={stroke} stroke="#0d0906" strokeWidth="1.2" />
              </>
            )}

            {/* Wide transparent hit target when wall-eraser is active, or for DM right-click menu on individual wall */}
            {canDelete ? (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="transparent"
                strokeWidth="20"
                strokeLinecap="round"
                className="pointer-events-auto cursor-pointer"
                onPointerDown={e => {
                  e.stopPropagation();
                  if (e.button === 0) onDeleteWall(w.id);
                }}
              >
                <title>Clic para borrar esta línea</title>
              </line>
            ) : (isDm && onWallContextMenu) ? (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="transparent"
                strokeWidth="16"
                strokeLinecap="round"
                className="pointer-events-auto"
                onContextMenu={e => {
                  e.preventDefault();
                  e.stopPropagation();
                  onWallContextMenu(e, w.id);
                }}
              />
            ) : null}

            {/* Interactive center badge for Door / Climbable (DM sees Athletics DC on climbables) */}
            {(kind === 'door' || kind === 'climbable') && (() => {
              const showDc = isDm && kind === 'climbable' && Number(w.dc) > 0;
              const badgeText = kind === 'door'
                ? (w.open ? 'A' : 'C')
                : showDc
                  ? `${w.open ? '✓' : '▲'} CD ${w.dc}`
                  : (w.open ? '✓' : '▲');
              const pillW = showDc ? Math.max(46, badgeText.length * 6.4 + 10) : 0;
              return (
                <g
                  className={canToggle ? 'pointer-events-auto cursor-pointer' : undefined}
                  onPointerDown={canToggle ? (e => {
                    if (e.button === 0) {
                      e.stopPropagation();
                      onToggleWallOpen(w.id);
                    }
                  }) : undefined}
                  onContextMenu={(isDm && onWallContextMenu) ? (e => {
                    e.preventDefault();
                    e.stopPropagation();
                    onWallContextMenu(e, w.id);
                  }) : undefined}
                >
                  <title>
                    {kind === 'door'
                      ? (w.open
                        ? (canToggle ? 'Puerta abierta (clic para cerrar)' : 'Puerta abierta')
                        : (canToggle ? 'Puerta cerrada (clic para abrir)' : (w.locked ? 'Puerta cerrada con llave' : 'Puerta cerrada')))
                      : (w.open
                        ? (isDm
                          ? `Escalable permitido (×2 mov.)${showDc ? ` · Atletismo CD ${w.dc}` : ''} (clic para bloquear)`
                          : 'Escalable permitido (×2 mov.)')
                        : (isDm
                          ? `Escalable bloqueado${showDc ? ` · Atletismo CD ${w.dc}` : ''} (clic para permitir a PJ)`
                          : 'Muro escalable (requiere permiso del DM)'))}
                  </title>
                  {showDc ? (
                    <rect
                      x={mx - pillW / 2}
                      y={my - 10}
                      width={pillW}
                      height="20"
                      rx="10"
                      fill={w.open ? '#14532d' : '#78350f'}
                      stroke={stroke}
                      strokeWidth="1.8"
                    />
                  ) : (
                    <circle
                      cx={mx}
                      cy={my}
                      r={isDm ? 11 : 9.5}
                      fill={w.open ? '#14532d' : (kind === 'door' ? '#0c4a6e' : '#78350f')}
                      stroke={stroke}
                      strokeWidth="2"
                    />
                  )}
                  <text
                    x={mx}
                    y={my + 3.5}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize={showDc ? '9' : (isDm ? '9.5' : '8.5')}
                    fontWeight="900"
                  >
                    {badgeText}
                  </text>
                </g>
              );
            })()}
          </g>
        );
      })}

      {/* Live preview segment while DM is drawing a wall chain */}
      {draftWall && (
        <g>
          <line
            x1={draftWall.x1 * vw}
            y1={draftWall.y1 * vh}
            x2={draftWall.x2 * vw}
            y2={draftWall.y2 * vh}
            stroke="rgba(10, 8, 6, 0.8)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="6 4"
          />
          <line
            x1={draftWall.x1 * vw}
            y1={draftWall.y1 * vh}
            x2={draftWall.x2 * vw}
            y2={draftWall.y2 * vh}
            stroke={WALL_TOOLS.find(t => t.id === draftWall.kind)?.color || '#fb923c'}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 4"
          />
          <circle cx={draftWall.x1 * vw} cy={draftWall.y1 * vh} r="5" fill="#facc15" stroke="#0d0906" strokeWidth="1.5" />
          <circle cx={draftWall.x2 * vw} cy={draftWall.y2 * vh} r="4.5" fill="#ffffff" stroke="#0d0906" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
}

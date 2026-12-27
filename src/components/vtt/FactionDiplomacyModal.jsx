import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  PARTY_NODE_ID,
  ENEMIES_NODE_ID,
  NEUTRALS_NODE_ID,
  makeFactionPairKey,
  getFactionRelation,
  getCreatureDiplomacyNode,
} from '../../utils/factions.js';

const STANCE_META = {
  hostile: {
    id: 'hostile',
    label: 'Hostil',
    short: 'Hostil',
    color: '#ef4444',
    stroke: '#ef4444',
    bg: 'rgba(127,29,29,0.92)',
    border: '#f87171',
    text: '#fecaca',
    icon: 'ph-sword',
    dash: '',
    desc: 'Dispara Ataques de Oportunidad y Contrahechizos',
  },
  ally: {
    id: 'ally',
    label: 'Aliado',
    short: 'Aliado',
    color: '#22c55e',
    stroke: '#22c55e',
    bg: 'rgba(20,83,45,0.92)',
    border: '#4ade80',
    text: '#bbf7d0',
    icon: 'ph-handshake',
    dash: '',
    desc: 'No provocan reacciones entre sí',
  },
  neutral: {
    id: 'neutral',
    label: 'Neutral',
    short: 'Neutral',
    color: '#f59e0b',
    stroke: '#d97706',
    bg: 'rgba(69,26,3,0.92)',
    border: '#fbbf24',
    text: '#fde68a',
    icon: 'ph-scales',
    dash: '6 5',
    desc: 'Sin hostilidad activa ni reacciones automáticas',
  },
};

const STANCE_CYCLE = ['hostile', 'ally', 'neutral'];

function nextStance(cur) {
  const idx = STANCE_CYCLE.indexOf(cur);
  return STANCE_CYCLE[(idx + 1) % STANCE_CYCLE.length];
}

export default function FactionDiplomacyModal({
  factions = [],
  factionRelations = {},
  creatures = [],
  placements = {},
  onSetRelation,
  onReplaceRelations,
  onClose,
}) {
  const [viewMode, setViewMode] = useState('diagram'); // 'diagram' | 'matrix'
  const [onlyOnMap, setOnlyOnMap] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // Count creatures per diplomacy node (respecting onlyOnMap filter)
  const { membersByNode, onMapNodeIds } = useMemo(() => {
    const m = new Map();
    const onMap = new Set();
    (creatures || []).forEach(c => {
      if (!c) return;
      const isPlaced = Boolean(placements?.[c.id]);
      const nodeId = getCreatureDiplomacyNode(c, placements);
      if (isPlaced) onMap.add(nodeId);
      if (onlyOnMap && !isPlaced) return;
      if (!m.has(nodeId)) m.set(nodeId, []);
      m.get(nodeId).push(c);
    });
    return { membersByNode: m, onMapNodeIds: onMap };
  }, [creatures, placements, onlyOnMap]);

  // Build ordered diplomacy nodes (by default only those with tokens on the active map)
  const nodes = useMemo(() => {
    const list = [];
    const partyMembers = membersByNode.get(PARTY_NODE_ID) || [];
    if (!onlyOnMap || onMapNodeIds.has(PARTY_NODE_ID)) {
      list.push({
        id: PARTY_NODE_ID,
        name: 'Grupo de PJs',
        color: '#38bdf8',
        icon: 'ph-shield-star',
        iconImage: '',
        isSystem: true,
        members: partyMembers,
      });
    }

    (factions || []).forEach(f => {
      if (onlyOnMap && !onMapNodeIds.has(f.id)) return;
      list.push({
        id: f.id,
        name: f.name,
        color: f.color || '#d97706',
        icon: f.icon || 'ph-flag-banner',
        iconImage: f.iconImage || '',
        isSystem: false,
        members: membersByNode.get(f.id) || [],
      });
    });

    const unaffiliatedEnemies = membersByNode.get(ENEMIES_NODE_ID) || [];
    if ((!onlyOnMap && (unaffiliatedEnemies.length > 0 || list.length < 2)) || (onlyOnMap && onMapNodeIds.has(ENEMIES_NODE_ID))) {
      list.push({
        id: ENEMIES_NODE_ID,
        name: 'Enemigos',
        color: '#dc2626',
        icon: 'ph-skull',
        iconImage: '',
        isSystem: true,
        members: unaffiliatedEnemies,
      });
    }

    const unaffiliatedNeutrals = membersByNode.get(NEUTRALS_NODE_ID) || [];
    if ((!onlyOnMap && unaffiliatedNeutrals.length > 0) || (onlyOnMap && onMapNodeIds.has(NEUTRALS_NODE_ID))) {
      list.push({
        id: NEUTRALS_NODE_ID,
        name: 'Neutrales',
        color: '#94a3b8',
        icon: 'ph-users',
        iconImage: '',
        isSystem: true,
        members: unaffiliatedNeutrals,
      });
    }

    return list;
  }, [factions, membersByNode, onMapNodeIds, onlyOnMap]);

  // Layout nodes on an ellipse in a 720x440 SVG viewBox
  const W = 720;
  const H = 440;
  const cx = W / 2;
  const cy = H / 2;
  const rx = nodes.length <= 3 ? 210 : nodes.length <= 5 ? 235 : 260;
  const ry = nodes.length <= 3 ? 135 : 155;

  const nodePositions = useMemo(() => {
    const map = new Map();
    const n = nodes.length;
    nodes.forEach((node, idx) => {
      if (n === 1) {
        map.set(node.id, { x: cx, y: cy });
        return;
      }
      // Start at top (-90 deg) so Grupo de PJs sits prominently at the top
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      map.set(node.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    });
    return map;
  }, [nodes, cx, cy, rx, ry]);

  // All unique undirected pairs
  const edges = useMemo(() => {
    const out = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const key = makeFactionPairKey(a.id, b.id);
        const stance = getFactionRelation(factionRelations, a.id, b.id);
        const pA = nodePositions.get(a.id) || { x: cx, y: cy };
        const pB = nodePositions.get(b.id) || { x: cx, y: cy };
        // Slight curve offset for diagonal chords so center badges don't pile up on the exact center
        const midX = (pA.x + pB.x) / 2;
        const midY = (pA.y + pB.y) / 2;
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const dist = Math.hypot(dx, dy) || 1;
        const isChord = Math.abs(i - j) > 1 && !(i === 0 && j === nodes.length - 1);
        const bend = isChord && nodes.length >= 4 ? (((i + j) % 2 === 0 ? 1 : -1) * Math.min(34, dist * 0.11)) : 0;
        const nx = -dy / dist;
        const ny = dx / dist;
        const ctrlX = midX + nx * bend;
        const ctrlY = midY + ny * bend;
        // Point at t = 0.5 on quadratic Bezier: 0.25*A + 0.5*C + 0.25*B
        const badgeX = 0.25 * pA.x + 0.5 * ctrlX + 0.25 * pB.x;
        const badgeY = 0.25 * pA.y + 0.5 * ctrlY + 0.25 * pB.y;
        out.push({ key, a, b, stance, pA, pB, ctrlX, ctrlY, badgeX, badgeY });
      }
    }
    return out;
  }, [nodes, factionRelations, nodePositions, cx, cy]);

  const applyPreset = (preset) => {
    const next = {};
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i].id;
        const b = nodes[j].id;
        const key = makeFactionPairKey(a, b);
        if (preset === 'ffa') {
          next[key] = 'hostile';
        } else if (preset === 'peace') {
          next[key] = 'neutral';
        } else if (preset === 'allies_vs_enemies') {
          const involvesEnemy = a === ENEMIES_NODE_ID || b === ENEMIES_NODE_ID;
          next[key] = involvesEnemy ? 'hostile' : 'ally';
        }
      }
    }
    onReplaceRelations?.(next);
  };

  const selectedNode = useMemo(
    () => (selectedNodeId ? nodes.find(n => n.id === selectedNodeId) || null : null),
    [nodes, selectedNodeId]
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[105] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Diagrama de Alianzas y Facciones"
      onPointerDown={e => e.stopPropagation()}
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-[#140c06] border-2 border-[#d4a84b]/60 shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-[#f2e0b6]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#1e1208] border-b border-[#8b6914]/45 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2c1a0e] border border-[#f59e0b]/50 flex items-center justify-center text-[#f5d07a]">
              <i className="ph-bold ph-graph text-lg"></i>
            </div>
            <div className="min-w-0">
              <h3 className="font-cinzel font-bold text-sm sm:text-base text-[#f5d07a] tracking-wide truncate">
                Diagrama de Alianzas y Facciones
              </h3>
              <p className="text-[11px] text-[#c9a96e]">
                Haz clic en cualquier línea para cambiar entre <strong className="text-[#fca5a5]">Hostil</strong>, <strong className="text-[#86efac]">Aliado</strong> y <strong className="text-[#fde68a]">Neutral</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Scope toggle: En mapa vs Todas */}
            <div className="inline-flex items-center rounded-lg bg-[#120a05] border border-[#8b6914]/45 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => { setOnlyOnMap(true); setSelectedNodeId(null); }}
                className={`px-2 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                  onlyOnMap
                    ? 'bg-[#2c1a0e] text-[#fde68a] border border-[#f59e0b]/45'
                    : 'text-[#a08060] hover:text-[#fde68a]'
                }`}
                title="Mostrar solo las facciones que tienen peanas colocadas en este mapa"
              >
                <i className="ph-bold ph-map-pin text-xs"></i>
                En mapa ({onMapNodeIds.size})
              </button>
              <button
                type="button"
                onClick={() => { setOnlyOnMap(false); setSelectedNodeId(null); }}
                className={`px-2 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                  !onlyOnMap
                    ? 'bg-[#2c1a0e] text-[#fde68a] border border-[#f59e0b]/45'
                    : 'text-[#a08060] hover:text-[#fde68a]'
                }`}
                title="Mostrar todas las facciones de la campaña"
              >
                Todas
              </button>
            </div>

            {/* View toggle */}
            <div className="inline-flex items-center rounded-lg bg-[#120a05] border border-[#8b6914]/45 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setViewMode('diagram')}
                className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                  viewMode === 'diagram'
                    ? 'bg-[#d97706] text-white'
                    : 'text-[#c9a96e] hover:text-[#fde68a]'
                }`}
              >
                <i className="ph-bold ph-graph text-xs"></i>
                Diagrama
              </button>
              <button
                type="button"
                onClick={() => setViewMode('matrix')}
                className={`px-2.5 py-1 rounded-md transition-colors inline-flex items-center gap-1 ${
                  viewMode === 'matrix'
                    ? 'bg-[#d97706] text-white'
                    : 'text-[#c9a96e] hover:text-[#fde68a]'
                }`}
              >
                <i className="ph-bold ph-grid-four text-xs"></i>
                Matriz
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d4a84b] flex items-center justify-center transition-colors"
              title="Cerrar (Esc)"
            >
              <i className="ph-bold ph-x text-sm"></i>
            </button>
          </div>
        </div>

        {/* Presets & Legend bar */}
        <div className="px-4 py-2 bg-[#180e07] border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-wrap text-[11px]">
          <div className="flex items-center gap-3 flex-wrap">
            {Object.values(STANCE_META).map(m => (
              <span key={m.id} className="inline-flex items-center gap-1.5 text-[#d8c4a0]" title={m.desc}>
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: m.color }}
                />
                <span className="font-bold" style={{ color: m.text }}>{m.label}</span>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase tracking-wider text-[#a08060] font-bold mr-0.5">Ajuste rápido:</span>
            <button
              type="button"
              onClick={() => applyPreset('ffa')}
              className="px-2 py-1 rounded-md bg-[#3f1414] hover:bg-[#5c1c1c] border border-[#ef4444]/45 text-[#fecaca] font-bold transition-colors"
              title="Todas las facciones son hostiles entre sí"
            >
              Todos contra todos
            </button>
            <button
              type="button"
              onClick={() => applyPreset('allies_vs_enemies')}
              className="px-2 py-1 rounded-md bg-[#12301d] hover:bg-[#19472a] border border-[#22c55e]/45 text-[#bbf7d0] font-bold transition-colors"
              title="PJs y facciones aliados contra Enemigos"
            >
              Aliados vs Enemigos
            </button>
            <button
              type="button"
              onClick={() => applyPreset('peace')}
              className="px-2 py-1 rounded-md bg-[#2f1d09] hover:bg-[#452b0d] border border-[#f59e0b]/45 text-[#fde68a] font-bold transition-colors"
              title="Todas las facciones en estado neutral"
            >
              Tregua (Neutral)
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {nodes.length < 2 ? (
            <div className="rounded-xl border border-[#8b6914]/40 bg-[#180f07] py-12 px-6 text-center">
              <i className="ph-bold ph-map-trifold text-3xl text-[#a08060] mb-2 block"></i>
              <p className="font-cinzel font-bold text-sm text-[#f5d07a]">
                {onlyOnMap ? 'Se necesitan al menos 2 bandos en el mapa' : 'Crea o asigna al menos 2 facciones'}
              </p>
              <p className="text-xs text-[#c9a96e] mt-1">
                {onlyOnMap
                  ? 'Coloca peanas de distintas facciones en este mapa o cambia a "Todas" arriba.'
                  : 'Agrega facciones desde el panel de peanas para configurar alianzas.'}
              </p>
            </div>
          ) : viewMode === 'diagram' ? (
            <div className="relative rounded-xl bg-[radial-gradient(circle_at_center,#24150a_0%,#110904_100%)] border border-[#8b6914]/40 overflow-hidden">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="w-full h-auto max-h-[450px] select-none block"
                onClick={() => setSelectedNodeId(null)}
              >
                <defs>
                  {nodes.map(node => (
                    <clipPath key={`clip-${node.id}`} id={`fac-clip-${node.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`}>
                      <circle cx="0" cy="0" r="24" />
                    </clipPath>
                  ))}
                </defs>

                {/* Subtle orbital guide ring */}
                {nodes.length > 2 && (
                  <ellipse
                    cx={cx}
                    cy={cy}
                    rx={rx}
                    ry={ry}
                    fill="none"
                    stroke="rgba(212,168,75,0.12)"
                    strokeWidth="1"
                    strokeDasharray="4 6"
                  />
                )}

                {/* Relationship edges */}
                {edges.map(edge => {
                  const meta = STANCE_META[edge.stance] || STANCE_META.neutral;
                  const isRelatedToSelected = !selectedNodeId || edge.a.id === selectedNodeId || edge.b.id === selectedNodeId;
                  const isHovered = hoveredEdgeKey === edge.key;
                  const opacity = isRelatedToSelected ? (isHovered ? 1 : 0.88) : 0.16;
                  const pathD = `M ${edge.pA.x} ${edge.pA.y} Q ${edge.ctrlX} ${edge.ctrlY} ${edge.pB.x} ${edge.pB.y}`;

                  return (
                    <g
                      key={edge.key}
                      className="cursor-pointer transition-opacity duration-150"
                      style={{ opacity }}
                      onMouseEnter={() => setHoveredEdgeKey(edge.key)}
                      onMouseLeave={() => setHoveredEdgeKey(null)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSetRelation?.(edge.a.id, edge.b.id, nextStance(edge.stance));
                      }}
                    >
                      {/* Wide invisible hit target */}
                      <path d={pathD} fill="none" stroke="transparent" strokeWidth="18" />
                      {/* Visible line */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={meta.stroke}
                        strokeWidth={isHovered ? 3.5 : 2.2}
                        strokeDasharray={meta.dash || undefined}
                        strokeLinecap="round"
                      />
                      {/* Center stance pill */}
                      <g transform={`translate(${edge.badgeX}, ${edge.badgeY})`}>
                        <rect
                          x="-30"
                          y="-11"
                          width="60"
                          height="22"
                          rx="11"
                          fill={meta.bg}
                          stroke={meta.border}
                          strokeWidth={isHovered ? 2 : 1.2}
                        />
                        <text
                          x="0"
                          y="4"
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="700"
                          fill={meta.text}
                          style={{ pointerEvents: 'none', fontFamily: 'inherit' }}
                        >
                          {edge.stance === 'hostile' ? '⚔ Hostil' : edge.stance === 'ally' ? '★ Aliado' : '⚖ Neutr.'}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* Faction Nodes */}
                {nodes.map(node => {
                  const pos = nodePositions.get(node.id) || { x: cx, y: cy };
                  const isSelected = selectedNodeId === node.id;
                  const clipId = `fac-clip-${node.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(prev => (prev === node.id ? null : node.id));
                      }}
                    >
                      {/* Outer selection halo */}
                      {isSelected && (
                        <circle
                          cx="0"
                          cy="0"
                          r="34"
                          fill="none"
                          stroke="#f5d07a"
                          strokeWidth="2.5"
                          strokeDasharray="4 3"
                        />
                      )}

                      {/* Node medallion */}
                      <circle
                        cx="0"
                        cy="0"
                        r="27"
                        fill="#1a0f08"
                        stroke={node.color}
                        strokeWidth={isSelected ? 4 : 3}
                      />

                      {node.iconImage ? (
                        <image
                          href={node.iconImage}
                          x="-24"
                          y="-24"
                          width="48"
                          height="48"
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#${clipId})`}
                        />
                      ) : (
                        <text
                          x="0"
                          y="6"
                          textAnchor="middle"
                          fontSize="16"
                          fontWeight="800"
                          fill={node.color}
                        >
                          {node.id === PARTY_NODE_ID ? '★' : node.id === ENEMIES_NODE_ID ? '☠' : (node.name || '?').slice(0, 2).toUpperCase()}
                        </text>
                      )}

                      {/* Member count badge */}
                      <g transform="translate(20, -20)">
                        <circle cx="0" cy="0" r="10" fill="#120a05" stroke={node.color} strokeWidth="1.5" />
                        <text x="0" y="3.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#f5e6c8">
                          {node.members.length}
                        </text>
                      </g>

                      {/* Label pill below node */}
                      <g transform="translate(0, 41)">
                        <rect
                          x="-62"
                          y="-11"
                          width="124"
                          height="20"
                          rx="6"
                          fill="rgba(16,10,5,0.92)"
                          stroke={isSelected ? '#f5d07a' : `${node.color}88`}
                          strokeWidth="1.2"
                        />
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fontSize="10.5"
                          fontWeight="700"
                          fill="#f5e6c8"
                        >
                          {(node.name || '').length > 18 ? `${node.name.slice(0, 17)}…` : node.name}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            /* Matrix view */
            <div className="overflow-x-auto rounded-xl border border-[#8b6914]/40 bg-[#180f07]">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#8b6914]/35 bg-[#22150a]">
                    <th className="p-2.5 text-left font-cinzel text-[#f5d07a]">Facción</th>
                    {nodes.map(col => (
                      <th key={col.id} className="p-2 text-center font-bold min-w-[96px]">
                        <div className="inline-flex items-center gap-1.5 justify-center">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: col.color }} />
                          <span className="truncate max-w-[95px]">{col.name}</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {nodes.map(row => (
                    <tr key={row.id} className="border-b border-[#8b6914]/20 last:border-b-0">
                      <td className="p-2.5 font-bold bg-[#1c1108] whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: row.color }} />
                          <span>{row.name}</span>
                          <span className="text-[10px] font-mono text-[#a08060]">({row.members.length})</span>
                        </div>
                      </td>
                      {nodes.map(col => {
                        if (row.id === col.id) {
                          return (
                            <td key={col.id} className="p-2 text-center text-[#70583c] bg-black/20">
                              —
                            </td>
                          );
                        }
                        const stance = getFactionRelation(factionRelations, row.id, col.id);
                        const meta = STANCE_META[stance] || STANCE_META.neutral;
                        return (
                          <td key={col.id} className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => onSetRelation?.(row.id, col.id, nextStance(stance))}
                              className="w-full px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-transform hover:scale-[1.03]"
                              style={{
                                backgroundColor: meta.bg,
                                borderColor: meta.border,
                                color: meta.text,
                              }}
                              title={`${row.name} ↔ ${col.name}: ${meta.label}. Clic para cambiar.`}
                            >
                              {meta.short}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Selected Node Inspector Strip */}
          {selectedNode && (
            <div className="mt-3 p-3 rounded-xl bg-[#1c1209] border border-[#d4a84b]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedNode.color }} />
                  <span className="font-cinzel font-bold text-sm text-[#f5d07a]">{selectedNode.name}</span>
                  <span className="text-[11px] text-[#a08060]">({selectedNode.members.length} en campaña)</span>
                </div>
                {selectedNode.members.length > 0 ? (
                  <p className="text-[11px] text-[#d8c4a0] mt-1 truncate">
                    Miembros: {selectedNode.members.map(m => m.name).join(', ')}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#8a7054] mt-1">Sin criaturas asignadas actualmente.</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {nodes.filter(o => o.id !== selectedNode.id).map(other => {
                  const st = getFactionRelation(factionRelations, selectedNode.id, other.id);
                  const meta = STANCE_META[st] || STANCE_META.neutral;
                  return (
                    <button
                      key={other.id}
                      type="button"
                      onClick={() => onSetRelation?.(selectedNode.id, other.id, nextStance(st))}
                      className="px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 transition-colors"
                      style={{ backgroundColor: meta.bg, borderColor: meta.border, color: meta.text }}
                      title={`Cambiar relación con ${other.name}`}
                    >
                      <span>{other.name}:</span>
                      <span>{meta.short}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#1b1008] border-t border-[#8b6914]/40 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-[11px] text-[#c9a96e]">
            <i className="ph-bold ph-lightning text-[#c084fc]"></i>
            <span>
              Solo las relaciones <strong className="text-[#fca5a5]">Hostiles</strong> disparan Ataques de Oportunidad y Contrahechizos.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#b45309] text-white font-bold text-xs transition-colors"
          >
            Listo
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

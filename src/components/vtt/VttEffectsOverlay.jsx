import { useState, useEffect, useRef } from 'react';
import { playVttSfx } from '../../utils/vttAudio.js';

const ELEMENT_PALETTE = {
  fuego:      { main: '#f97316', glow: '#fde047', fill: 'rgba(249,115,22,0.28)' },
  fire:       { main: '#f97316', glow: '#fde047', fill: 'rgba(249,115,22,0.28)' },
  frio:       { main: '#38bdf8', glow: '#e0f2fe', fill: 'rgba(56,189,248,0.26)' },
  cold:       { main: '#38bdf8', glow: '#e0f2fe', fill: 'rgba(56,189,248,0.26)' },
  relampago:  { main: '#60a5fa', glow: '#fef08a', fill: 'rgba(96,165,250,0.28)' },
  lightning:  { main: '#60a5fa', glow: '#fef08a', fill: 'rgba(96,165,250,0.28)' },
  trueno:     { main: '#818cf8', glow: '#e0e7ff', fill: 'rgba(129,140,248,0.28)' },
  acido:      { main: '#84cc16', glow: '#ecfccb', fill: 'rgba(132,204,22,0.26)' },
  veneno:     { main: '#22c55e', glow: '#bbf7d0', fill: 'rgba(34,197,94,0.26)' },
  necrotico:  { main: '#a855f7', glow: '#e9d5ff', fill: 'rgba(168,85,247,0.28)' },
  radiante:   { main: '#facc15', glow: '#fef9c3', fill: 'rgba(250,204,21,0.28)' },
  fuerza:     { main: '#c084fc', glow: '#f3e8ff', fill: 'rgba(192,132,252,0.28)' },
  psiquico:   { main: '#ec4899', glow: '#fbcfe8', fill: 'rgba(236,72,153,0.26)' },
  curacion:   { main: '#4ade80', glow: '#fef08a', fill: 'rgba(74,222,128,0.26)' },
  default:    { main: '#f59e0b', glow: '#fef3c7', fill: 'rgba(245,158,11,0.24)' },
};

function getElementPalette(damageType) {
  const norm = String(damageType || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  for (const [k, pal] of Object.entries(ELEMENT_PALETTE)) {
    if (k !== 'default' && norm.includes(k)) return pal;
  }
  return ELEMENT_PALETTE.default;
}

/**
 * Helper to dispatch a VTT visual effect from anywhere in the app.
 * Payload shapes:
 * - { kind: 'slash', targetId, crit?, damageType? }
 * - { kind: 'projectile', fromId, toId, damageType?, count?, miss? }
 * - { kind: 'aoe_burst', targetIds?: string[], centerPos?: {x,y}, damageType? }
 * - { kind: 'heal', targetId }
 * - { kind: 'shield', targetId, color?: string }
 * - { kind: 'shove', fromId, toId }
 * - { kind: 'move_trail', points: [{x,y}, ...], color?: string }
 */
export function emitVttVfx(detail) {
  if (!detail?.kind) return;
  try {
    window.dispatchEvent(new CustomEvent('dnd-vtt-vfx', { detail }));
  } catch {
    // ignore in non-browser contexts
  }
}

/**
 * Pure SVG 60fps VFX overlay for the Tactical VTT Map.
 */
export default function VttEffectsOverlay({
  refW = 1000,
  refH = 1000,
  placementsRef,
  enabled = true,
}) {
  const [effects, setEffects] = useState([]);
  const timersRef = useRef([]);

  useEffect(() => () => {
    timersRef.current.forEach(t => clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const spawn = (eff, durationMs = 650) => {
      const id = `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setEffects(prev => [...prev.slice(-18), { ...eff, id }]);
      const t = setTimeout(() => {
        setEffects(prev => prev.filter(x => x.id !== id));
      }, durationMs);
      timersRef.current.push(t);
    };

    const resolvePos = (id, explicitPos) => {
      if (explicitPos && typeof explicitPos.x === 'number') return explicitPos;
      if (id && placementsRef?.current?.[id]) return placementsRef.current[id];
      return null;
    };

    const onVfx = (ev) => {
      const d = ev?.detail;
      if (!d?.kind) return;
      const pal = getElementPalette(d.damageType);

      if (d.kind === 'slash') {
        const pos = resolvePos(d.targetId, d.pos);
        if (!pos) return;
        playVttSfx(d.crit ? 'crit' : 'slash');
        spawn({ kind: 'slash', pos, crit: Boolean(d.crit), pal }, d.crit ? 680 : 520);
        return;
      }

      if (d.kind === 'projectile') {
        const fromPos = resolvePos(d.fromId, d.fromPos);
        const toPos = resolvePos(d.toId, d.toPos);
        if (!fromPos || !toPos) return;
        playVttSfx('projectile');
        const count = Math.max(1, Math.min(6, Number(d.count) || 1));
        for (let i = 0; i < count; i++) {
          const delay = i * 95;
          const curveSign = count === 1 ? 0 : (i % 2 === 0 ? 1 : -1) * (0.6 + (i * 0.25));
          const t = setTimeout(() => {
            spawn({ kind: 'projectile', fromPos, toPos, pal, curveSign, miss: Boolean(d.miss) }, 520);
          }, delay);
          timersRef.current.push(t);
        }
        return;
      }

      if (d.kind === 'aoe_burst') {
        playVttSfx('explosion');
        if (Array.isArray(d.targetIds) && d.targetIds.length > 0) {
          d.targetIds.forEach((tid, idx) => {
            const pos = resolvePos(tid, null);
            if (!pos) return;
            const t = setTimeout(() => {
              spawn({ kind: 'aoe_burst', pos, pal, radius: 34 }, 640);
            }, idx * 45);
            timersRef.current.push(t);
          });
        } else if (d.centerPos) {
          spawn({ kind: 'aoe_burst', pos: d.centerPos, pal, radius: 52 }, 680);
        }
        return;
      }

      if (d.kind === 'heal') {
        const pos = resolvePos(d.targetId, d.pos);
        if (!pos) return;
        playVttSfx('heal');
        spawn({ kind: 'heal', pos }, 880);
        return;
      }

      if (d.kind === 'shield') {
        const pos = resolvePos(d.targetId, d.pos);
        if (!pos) return;
        playVttSfx('shield');
        spawn({ kind: 'shield', pos, color: d.color || '#38bdf8' }, 760);
        return;
      }

      if (d.kind === 'shove') {
        const fromPos = resolvePos(d.fromId, d.fromPos);
        const toPos = resolvePos(d.toId, d.toPos);
        if (!fromPos || !toPos) return;
        playVttSfx('shove');
        spawn({ kind: 'shove', fromPos, toPos }, 560);
        return;
      }

      if (d.kind === 'move_trail') {
        if (!Array.isArray(d.points) || d.points.length < 2) return;
        spawn({ kind: 'move_trail', points: d.points, color: d.color || '#facc15' }, 540);
        return;
      }

      if (d.kind === 'jump_arc') {
        const fromPos = resolvePos(d.fromId, d.fromPos);
        const toPos = resolvePos(d.toId, d.toPos);
        if (!fromPos || !toPos) return;
        playVttSfx('jump');
        spawn({ kind: 'jump_arc', fromPos, toPos }, 640);
      }
    };

    window.addEventListener('dnd-vtt-vfx', onVfx);
    return () => window.removeEventListener('dnd-vtt-vfx', onVfx);
  }, [enabled, placementsRef]);

  if (!enabled || effects.length === 0) return null;

  return (
    <svg
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="xMidYMid meet"
      className="absolute inset-0 w-full h-full pointer-events-none z-[52] overflow-visible"
    >
      {effects.map(ef => {
        if (ef.kind === 'slash') {
          const cx = ef.pos.x * refW;
          const cy = ef.pos.y * refH;
          const mainCol = ef.crit ? '#facc15' : (ef.pal?.main || '#f87171');
          const glowCol = ef.crit ? '#fef9c3' : '#fecaca';
          return (
            <g key={ef.id} transform={`translate(${cx}, ${cy})`}>
              {ef.crit && (
                <circle
                  cx="0"
                  cy="0"
                  r="38"
                  fill="rgba(250,204,21,0.18)"
                  stroke="#facc15"
                  strokeWidth="3"
                  className="vtt-vfx-shockwave"
                />
              )}
              <path
                d="M -26 -22 Q 4 -6 26 24"
                fill="none"
                stroke={mainCol}
                strokeWidth={ef.crit ? '7' : '5'}
                strokeLinecap="round"
                className="vtt-vfx-slash"
              />
              <path
                d="M -24 -20 Q 4 -6 24 22"
                fill="none"
                stroke={glowCol}
                strokeWidth="2.2"
                strokeLinecap="round"
                className="vtt-vfx-slash"
              />
              {ef.crit && (
                <path
                  d="M 24 -22 Q -2 -4 -24 22"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="5"
                  strokeLinecap="round"
                  className="vtt-vfx-slash"
                />
              )}
              <polygon
                points="0,-16 4,-4 16,0 4,4 0,16 -4,4 -16,0 -4,-4"
                fill={glowCol}
                opacity="0.92"
                className="vtt-vfx-spark"
              />
            </g>
          );
        }

        if (ef.kind === 'projectile') {
          const x1 = ef.fromPos.x * refW;
          const y1 = ef.fromPos.y * refH;
          const x2 = ef.toPos.x * refW;
          const y2 = ef.toPos.y * refH;
          const dx = x2 - x1;
          const dy = y2 - y1;
          const dist = Math.hypot(dx, dy) || 1;
          const bend = (ef.curveSign || 0) * Math.min(48, dist * 0.22);
          const cx = (x1 + x2) / 2 + (-dy / dist) * bend;
          const cy = (y1 + y2) / 2 + (dx / dist) * bend;
          const pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          const stroke = ef.miss ? '#94a3b8' : ef.pal.main;
          const glow = ef.miss ? '#e2e8f0' : ef.pal.glow;
          return (
            <g key={ef.id}>
              <path
                d={pathD}
                fill="none"
                stroke={stroke}
                strokeWidth="5"
                strokeLinecap="round"
                pathLength="100"
                className="vtt-vfx-beam"
              />
              <path
                d={pathD}
                fill="none"
                stroke={glow}
                strokeWidth="2"
                strokeLinecap="round"
                pathLength="100"
                className="vtt-vfx-beam"
              />
              <circle
                cx={x2}
                cy={y2}
                r={ef.miss ? 14 : 22}
                fill={ef.miss ? 'rgba(148,163,184,0.16)' : ef.pal.fill}
                stroke={stroke}
                strokeWidth="2.5"
                className="vtt-vfx-shockwave"
              />
            </g>
          );
        }

        if (ef.kind === 'aoe_burst') {
          const cx = ef.pos.x * refW;
          const cy = ef.pos.y * refH;
          const r = ef.radius || 36;
          const gradId = `vfx_burst_${ef.id}`;
          return (
            <g key={ef.id} transform={`translate(${cx}, ${cy})`}>
              <defs>
                <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={ef.pal.glow} stopOpacity="0.88" />
                  <stop offset="52%" stopColor={ef.pal.main} stopOpacity="0.52" />
                  <stop offset="100%" stopColor={ef.pal.main} stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle
                cx="0"
                cy="0"
                r={r * 1.15}
                fill={`url(#${gradId})`}
                className="vtt-vfx-shockwave"
              />
              <circle
                cx="0"
                cy="0"
                r={r}
                fill="none"
                stroke={ef.pal.main}
                strokeWidth="3.5"
                className="vtt-vfx-shockwave"
              />
              <circle
                cx="0"
                cy="0"
                r={r * 0.68}
                fill="none"
                stroke={ef.pal.glow}
                strokeWidth="2"
                strokeDasharray="6 5"
                className="vtt-aoe-spin"
              />
              <g className="vtt-vfx-spark">
                {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
                  <line
                    key={deg}
                    x1="0"
                    y1={-r * 0.35}
                    x2="0"
                    y2={-r * 1.05}
                    stroke={ef.pal.glow}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    transform={`rotate(${deg})`}
                  />
                ))}
              </g>
            </g>
          );
        }

        if (ef.kind === 'heal') {
          const cx = ef.pos.x * refW;
          const cy = ef.pos.y * refH;
          const motes = [
            { x: -16, y: 6, r: 3.5, c: '#4ade80' },
            { x: -6,  y: 12, r: 4.2, c: '#fef08a' },
            { x: 8,   y: 8, r: 3.8, c: '#86efac' },
            { x: 17,  y: 4, r: 3.0, c: '#fde047' },
            { x: 0,   y: 0, r: 4.5, c: '#4ade80' },
          ];
          return (
            <g key={ef.id} transform={`translate(${cx}, ${cy})`}>
              <circle
                cx="0"
                cy="0"
                r="26"
                fill="rgba(74,222,128,0.18)"
                stroke="#4ade80"
                strokeWidth="2.5"
                className="vtt-vfx-shockwave"
              />
              <circle
                cx="0"
                cy="0"
                r="19"
                fill="none"
                stroke="#fde68a"
                strokeWidth="1.5"
                strokeDasharray="5 4"
                className="vtt-aoe-spin"
              />
              {motes.map((m, idx) => (
                <circle
                  key={idx}
                  cx={m.x}
                  cy={m.y}
                  r={m.r}
                  fill={m.c}
                  className="vtt-vfx-heal-mote"
                  style={{ animationDelay: `${idx * 65}ms` }}
                />
              ))}
            </g>
          );
        }

        if (ef.kind === 'shield') {
          const cx = ef.pos.x * refW;
          const cy = ef.pos.y * refH;
          return (
            <g key={ef.id} transform={`translate(${cx}, ${cy})`}>
              <circle
                cx="0"
                cy="0"
                r="31"
                fill={`${ef.color}28`}
                stroke={ef.color}
                strokeWidth="3.5"
                className="vtt-vfx-shield"
              />
              <circle
                cx="0"
                cy="0"
                r="23"
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.4"
                strokeDasharray="5 4"
                className="vtt-vfx-shield"
              />
            </g>
          );
        }

        if (ef.kind === 'shove') {
          const x1 = ef.fromPos.x * refW;
          const y1 = ef.fromPos.y * refH;
          const x2 = ef.toPos.x * refW;
          const y2 = ef.toPos.y * refH;
          return (
            <g key={ef.id}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#fb923c"
                strokeWidth="4.5"
                strokeLinecap="round"
                pathLength="100"
                className="vtt-vfx-beam"
              />
              <circle
                cx={x2}
                cy={y2}
                r="26"
                fill="rgba(251,146,60,0.2)"
                stroke="#fb923c"
                strokeWidth="3"
                className="vtt-vfx-shockwave"
              />
            </g>
          );
        }

        if (ef.kind === 'move_trail') {
          const poly = ef.points.map(p => `${(p.x * refW).toFixed(1)},${(p.y * refH).toFixed(1)}`).join(' ');
          const first = ef.points[0];
          return (
            <g key={ef.id} className="vtt-vfx-trail">
              <polyline
                points={poly}
                fill="none"
                stroke={ef.color}
                strokeWidth="3"
                strokeDasharray="6 6"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.7"
              />
              <circle cx={first.x * refW} cy={first.y * refH} r="5" fill={ef.color} opacity="0.65" />
            </g>
          );
        }

        if (ef.kind === 'jump_arc') {
          const x1 = ef.fromPos.x * refW;
          const y1 = ef.fromPos.y * refH;
          const x2 = ef.toPos.x * refW;
          const y2 = ef.toPos.y * refH;
          const dist = Math.hypot(x2 - x1, y2 - y1) || 1;
          const lift = Math.max(36, Math.min(95, dist * 0.45));
          const cx = (x1 + x2) / 2;
          const cy = Math.min(y1, y2) - lift;
          const pathD = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
          return (
            <g key={ef.id}>
              <path
                d={pathD}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="4.5"
                strokeLinecap="round"
                pathLength="100"
                className="vtt-vfx-beam"
              />
              <path
                d={pathD}
                fill="none"
                stroke="#e0f2fe"
                strokeWidth="2"
                strokeLinecap="round"
                pathLength="100"
                className="vtt-vfx-beam"
              />
              <circle
                cx={x2}
                cy={y2}
                r="28"
                fill="rgba(56,189,248,0.22)"
                stroke="#38bdf8"
                strokeWidth="3"
                className="vtt-vfx-shockwave"
              />
            </g>
          );
        }

        return null;
      })}
    </svg>
  );
}

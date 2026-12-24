import { useState, useEffect } from 'react';
import { getCheckModifierDetails, DND_CHECK_GROUPS } from '../../constants/dndChecks.js';

export const CHECK_ZONES_STORAGE_KEY = 'dndTracker_TacticalCheckZones';

export function loadCheckZonesStore() {
  try {
    const raw = localStorage.getItem(CHECK_ZONES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveCheckZonesStore(store) {
  try {
    localStorage.setItem(CHECK_ZONES_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function getZoneCenter(zone, vw, vh) {
  if (zone.shape === 'circle') {
    return { cx: (zone.cx || 0.5) * vw, cy: (zone.cy || 0.5) * vh };
  }
  if (zone.shape === 'rect') {
    return {
      cx: ((zone.x || 0) + (zone.w || 0) / 2) * vw,
      cy: ((zone.y || 0) + (zone.h || 0) / 2) * vh,
    };
  }
  if (zone.shape === 'freehand' && Array.isArray(zone.points) && zone.points.length > 0) {
    let sx = 0;
    let sy = 0;
    zone.points.forEach(p => {
      sx += p.x;
      sy += p.y;
    });
    return {
      cx: (sx / zone.points.length) * vw,
      cy: (sy / zone.points.length) * vh,
    };
  }
  return { cx: vw * 0.5, cy: vh * 0.5 };
}

function applyZoneOffset(zone, dx, dy) {
  if (!dx && !dy) return zone;
  if (zone.shape === 'circle') {
    return { ...zone, cx: (zone.cx || 0.5) + dx, cy: (zone.cy || 0.5) + dy };
  }
  if (zone.shape === 'rect') {
    return { ...zone, x: (zone.x || 0) + dx, y: (zone.y || 0) + dy };
  }
  if (zone.shape === 'freehand' && Array.isArray(zone.points)) {
    return { ...zone, points: zone.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
  }
  return zone;
}

function renderZoneShape(zone, vw, vh, { isPreview = false, isDragging = false, onPointerDown = null } = {}) {
  const isHazard = zone.zoneType === 'hazard';
  const stroke = zone.triggered ? '#4ade80' : isHazard ? '#ef4444' : '#38bdf8';
  const fill = zone.triggered
    ? 'rgba(74, 222, 128, 0.14)'
    : isHazard
      ? isPreview || isDragging
        ? 'rgba(239, 68, 68, 0.30)'
        : 'rgba(239, 68, 68, 0.20)'
      : isPreview || isDragging
        ? 'rgba(56, 189, 248, 0.25)'
        : 'rgba(56, 189, 248, 0.16)';
  const common = {
    fill,
    stroke,
    strokeWidth: isPreview || isDragging ? 2.5 : 2,
    strokeDasharray: isPreview ? '5 4' : '7 4',
    vectorEffect: 'non-scaling-stroke',
    style: onPointerDown ? { pointerEvents: 'auto', cursor: isDragging ? 'grabbing' : 'grab' } : undefined,
    onPointerDown: onPointerDown || undefined,
  };

  if (zone.shape === 'circle') {
    const cx = (zone.cx || 0.5) * vw;
    const cy = (zone.cy || 0.5) * vh;
    const r = Math.max(8, (zone.r || 0.05) * vw);
    return <circle cx={cx} cy={cy} r={r} {...common} />;
  }

  if (zone.shape === 'rect') {
    const x = (zone.x || 0) * vw;
    const y = (zone.y || 0) * vh;
    const w = Math.max(8, (zone.w || 0.05) * vw);
    const h = Math.max(8, (zone.h || 0.05) * vh);
    return <rect x={x} y={y} width={w} height={h} rx={6} {...common} />;
  }

  if (zone.shape === 'freehand' && Array.isArray(zone.points) && zone.points.length >= 2) {
    const ptsStr = zone.points.map(p => `${p.x * vw},${p.y * vh}`).join(' ');
    if (isPreview) {
      return <polyline points={ptsStr} {...common} strokeLinecap="round" strokeLinejoin="round" />;
    }
    return <polygon points={ptsStr} {...common} strokeLinejoin="round" />;
  }

  return null;
}

/**
 * DM-only SVG overlay for Skill Check / CD trigger areas (Circle, Rectangle, Freehand).
 * Supports holding left-click to drag/reposition any zone, or short click to open its menu.
 */
export function VttCheckZonesOverlaySvg({
  zones = [],
  drawingPreview = null,
  draggingZone = null,
  isDrawingMode = false,
  isPlayerView = false,
  vw = 1000,
  vh = 1000,
  onZonePointerDown = null,
  onPlayerZoneClick = null,
}) {
  if ((!zones || zones.length === 0) && !drawingPreview) return null;

  return (
    <>
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ zIndex: 9 }}
      >
        {(zones || []).map(zone => {
          const isDraggingThis = draggingZone?.id === zone.id;
          const displayZone = isDraggingThis ? applyZoneOffset(zone, draggingZone.dx, draggingZone.dy) : zone;
          return (
            <g key={zone.id}>
              {renderZoneShape(displayZone, vw, vh, {
                isDragging: isDraggingThis,
                onPointerDown: !isPlayerView && !isDrawingMode && onZonePointerDown ? (e => onZonePointerDown(e, zone)) : null,
              })}
            </g>
          );
        })}
        {drawingPreview && (
          <g>{renderZoneShape(drawingPreview, vw, vh, { isPreview: true })}</g>
        )}
      </svg>

      {/* Interactive centered badges for each check zone (drag to move, click to open menu) */}
      {(zones || []).map(zone => {
        const isDraggingThis = draggingZone?.id === zone.id;
        const displayZone = isDraggingThis ? applyZoneOffset(zone, draggingZone.dx, draggingZone.dy) : zone;
        const { cx, cy } = getZoneCenter(displayZone, vw, vh);
        const leftPct = (cx / vw) * 100;
        const topPct = (cy / vh) * 100;
        const isHazard = zone.zoneType === 'hazard';
        const isVisibleToPlayers = Array.isArray(zone.visibleTo) && zone.visibleTo.length > 0;
        const hazardDcMatch = isHazard && !isPlayerView
          ? String(zone.disarmDc || zone.detectDc || '').match(/\d+/)
          : null;
        const badgeLabel = isPlayerView
          ? (isHazard ? (zone.title || 'Peligro') : (zone.title || zone.skill || 'Zona'))
          : isHazard
            ? `${zone.title || 'Peligro'}${hazardDcMatch ? ` · CD ${hazardDcMatch[0]}` : ''}`
            : `${zone.skill} CD ${zone.dc}`;
        const tooltipText = isPlayerView
          ? `${badgeLabel}${zone.note ? ` · ${zone.note}` : ''}`
          : isHazard
            ? [
                zone.title || 'Peligro',
                zone.detectDc ? `Detectar CD ${zone.detectDc}` : '',
                zone.disarmDc ? `Desarme/Salv. ${zone.disarmDc}` : '',
                zone.damageOrEffect || '',
                '(clic: abrir menú · mantén clic izquierdo: mover)',
              ].filter(Boolean).join(' · ')
            : `${zone.skill} CD ${zone.dc}${zone.note ? ` · ${zone.note}` : ''} (clic: abrir menú · mantén clic izquierdo: mover)`;

        return (
          <button
            key={`lbl_${zone.id}`}
            type="button"
            onPointerDown={e => {
              if (isPlayerView) {
                e.stopPropagation();
                return;
              }
              if (isDrawingMode) return;
              onZonePointerDown?.(e, zone);
            }}
            onClick={e => {
              if (!isPlayerView) return;
              e.stopPropagation();
              onPlayerZoneClick?.({
                kind: isHazard ? 'hazard' : 'check',
                title: badgeLabel,
                description: zone.note || '',
                triggered: Boolean(zone.triggered),
              });
            }}
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isDraggingThis ? 34 : 12,
            }}
            title={tooltipText}
            className={`px-2 py-0.5 rounded-full border shadow-lg text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-transform max-w-[200px] ${
              isPlayerView
                ? 'hover:scale-105 cursor-pointer'
                : isDraggingThis
                  ? `scale-105 cursor-grabbing ring-2 ${isHazard ? 'ring-[#fca5a5]' : 'ring-[#7dd3fc]'}`
                  : 'hover:scale-105 cursor-grab'
            } ${
              zone.triggered
                ? 'bg-[#14532d]/90 border-[#4ade80]/70 text-[#dcfce7]'
                : isHazard
                  ? 'bg-[#450a0a]/92 border-[#ef4444]/80 text-[#fee2e2]'
                  : 'bg-[#0c4a6e]/90 border-[#38bdf8]/75 text-[#e0f2fe]'
            }`}
          >
            <i
              className={`ph-bold ${
                zone.triggered
                  ? 'ph-check-circle text-[#4ade80]'
                  : isHazard
                    ? 'ph-warning-octagon text-[#f87171]'
                    : 'ph-dice-twenty text-[#7dd3fc]'
              } text-[11px] flex-shrink-0`}
            ></i>
            <span className="truncate">{badgeLabel}</span>
            {!isPlayerView && isVisibleToPlayers && (
              <i
                className="ph-bold ph-eye text-[#fde68a] text-[10px] flex-shrink-0 ml-0.5"
                title={zone.visibleTo.includes('all') ? 'Visible para todos los PJ' : `Visible para ${zone.visibleTo.length} PJ`}
              ></i>
            )}
          </button>
        );
      })}
    </>
  );
}

/**
 * DM-only Popover when clicking a Skill Check zone on the VTT map.
 * Lets the DM send an interactive check roll request to selected players (or all), privately or publicly.
 */
export function VttCheckZonePopover({
  zone,
  players = [],
  effectCounts = null,
  isUnderFog = false,
  onUpdateVisibleTo = null,
  onToggleTriggered,
  onSendCheckRequest,
  onRemove,
  onClose,
}) {
  const [selectedIds, setSelectedIds] = useState([]); // empty = Todos
  const [isPrivate, setIsPrivate] = useState(false);
  const [autoExecute, setAutoExecute] = useState(true);

  const isHazard = zone?.zoneType === 'hazard';
  const defaultHazardDc = (() => {
    const m = String(zone?.disarmDc || zone?.detectDc || '').match(/\d+/);
    return m ? m[0] : '14';
  })();
  const [hazardSkill, setHazardSkill] = useState('Salvación de Destreza');
  const [hazardDc, setHazardDc] = useState(defaultHazardDc);

  useEffect(() => {
    setSelectedIds([]);
    setIsPrivate(false);
    setAutoExecute(true);
    const m = String(zone?.disarmDc || zone?.detectDc || '').match(/\d+/);
    setHazardDc(m ? m[0] : '14');
    setHazardSkill('Salvación de Destreza');
  }, [zone?.id]);

  if (!zone) return null;
  const shapeLabel = zone.shape === 'circle' ? 'Círculo' : zone.shape === 'rect' ? 'Cuadrado' : 'Forma libre';
  const allSelected = selectedIds.length === 0;
  const activeSkill = isHazard ? hazardSkill : zone.skill;
  const activeDc = isHazard ? (Number(hazardDc) || 0) : (Number(zone.dc) || 0);

  const togglePlayer = (id) => {
    setSelectedIds(prev => (
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    ));
  };

  const handleSend = () => {
    if (!onSendCheckRequest) return;
    const targetIds = allSelected ? players.map(p => p.id) : selectedIds;
    const targetNames = allSelected
      ? []
      : players.filter(p => selectedIds.includes(p.id)).map(p => p.name);
    onSendCheckRequest(zone, {
      skill: activeSkill,
      dc: activeDc,
      allowedCreatureIds: allSelected ? [] : selectedIds,
      allowedCreatureNames: targetNames,
      isPrivate: isPrivate && targetIds.length > 0,
      targetCreatureIds: isPrivate ? targetIds : [],
      autoExecute: Boolean(autoExecute),
    });
    onClose?.();
  };

  const fmtMod = (n) => (n >= 0 ? `+${n}` : `${n}`);

  const visibleTo = Array.isArray(zone.visibleTo) ? zone.visibleTo : [];
  const isVisibleAll = visibleTo.includes('all');
  const isHiddenVis = visibleTo.length === 0;
  const togglePlayerVis = (pid) => {
    if (!onUpdateVisibleTo) return;
    if (isVisibleAll) {
      onUpdateVisibleTo(zone.id, [pid]);
      return;
    }
    const next = visibleTo.includes(pid)
      ? visibleTo.filter(x => x !== pid)
      : [...visibleTo, pid];
    onUpdateVisibleTo(zone.id, next);
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl bg-[#1c120a] border-2 text-[#f2e0b6] shadow-2xl overflow-hidden ${
          isHazard ? 'border-[#ef4444]/75' : 'border-[#38bdf8]/70'
        }`}
      >
        <div
          className={`px-4 py-3 border-b flex items-start justify-between gap-2 ${
            isHazard ? 'bg-[#3b0d0d] border-[#ef4444]/40' : 'bg-[#0c2d42] border-[#38bdf8]/35'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 ${
                isHazard
                  ? 'bg-[#ef4444]/20 border-[#ef4444]/50 text-[#f87171]'
                  : 'bg-[#38bdf8]/20 border-[#38bdf8]/45 text-[#7dd3fc]'
              }`}
            >
              <i className={`ph-bold ${isHazard ? 'ph-warning-octagon' : 'ph-dice-twenty'} text-base`}></i>
            </div>
            <div className="min-w-0">
              <div
                className={`text-[9.5px] font-bold uppercase tracking-wider ${
                  isHazard ? 'text-[#fca5a5]' : 'text-[#7dd3fc]'
                }`}
              >
                {isHazard ? `Zona de Peligro (${shapeLabel})` : `Zona de Prueba (${shapeLabel})`}
              </div>
              <h3
                className={`font-cinzel font-bold text-sm truncate ${
                  isHazard ? 'text-[#fee2e2]' : 'text-[#e0f2fe]'
                }`}
              >
                {isHazard ? (zone.title || 'Peligro / Trampa') : `${zone.skill} · CD ${zone.dc}`}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1 hover:text-white rounded ${isHazard ? 'text-[#fca5a5]' : 'text-[#7dd3fc]'}`}
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {isHazard && (zone.detectDc || zone.disarmDc || zone.damageOrEffect) && (
            <div className="flex flex-wrap gap-1.5">
              {zone.detectDc && (
                <span className="px-2 py-0.5 rounded-md bg-[#450a0a]/80 border border-[#ef4444]/40 text-[#fecaca] text-[10.5px] font-bold">
                  Detectar CD {zone.detectDc}
                </span>
              )}
              {zone.disarmDc && (
                <span className="px-2 py-0.5 rounded-md bg-[#450a0a]/80 border border-[#ef4444]/40 text-[#fecaca] text-[10.5px] font-bold">
                  Desarme / Salv. {zone.disarmDc}
                </span>
              )}
              {zone.damageOrEffect && (
                <span className="px-2 py-0.5 rounded-md bg-[#7f1d1d]/70 border border-[#f87171]/45 text-[#fee2e2] text-[10.5px] font-bold">
                  {zone.damageOrEffect}
                </span>
              )}
            </div>
          )}

          {zone.note ? (
            <p className="text-xs text-[#f2e0b6] whitespace-pre-wrap leading-relaxed bg-[#120b05]/70 border border-[#8b6914]/30 rounded-xl p-3">
              {zone.note}
            </p>
          ) : (
            <p className="text-[11px] text-[#a08060] italic">
              {isHazard ? 'Sin descripción adicional añadida.' : 'Sin nota de resultado añadida.'}
            </p>
          )}

          {isHazard && zone.dmNotes && (
            <div className="p-2.5 rounded-xl bg-[#2a1c10]/80 border border-[#d4a84b]/35 text-[11px] text-[#e8d5b0]">
              <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#f2c96d] mb-0.5">
                Notas privadas del DM
              </div>
              <p className="whitespace-pre-wrap leading-snug">{zone.dmNotes}</p>
            </div>
          )}

          {/* Request roll to selected players (Public or Private) */}
          {onSendCheckRequest && (
            <div
              className={`p-3 rounded-xl border space-y-2.5 ${
                isHazard
                  ? 'bg-[#3b0d0d]/45 border-[#ef4444]/40'
                  : 'bg-[#0c2d42]/45 border-[#38bdf8]/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[10px] uppercase font-bold tracking-wider inline-flex items-center gap-1 ${
                    isHazard ? 'text-[#fca5a5]' : 'text-[#7dd3fc]'
                  }`}
                >
                  <i className="ph-bold ph-paper-plane-tilt"></i>
                  Pedir tirada a jugadores
                </span>
                <span className={`text-[9.5px] ${isHazard ? 'text-[#fecaca]/80' : 'text-[#bae6fd]/80'}`}>
                  La CD permanece oculta
                </span>
              </div>

              {isHazard && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={hazardSkill}
                    onChange={e => setHazardSkill(e.target.value)}
                    className="flex-1 min-w-0 text-[11px] font-semibold bg-[#120b05]/90 border border-[#ef4444]/40 rounded-lg px-2 py-1 text-[#fee2e2] focus:outline-none focus:border-[#f87171]"
                  >
                    {DND_CHECK_GROUPS.map(group => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1 text-[10px] font-bold text-[#fca5a5] flex-shrink-0">
                    CD
                    <input
                      type="number"
                      min={1}
                      max={35}
                      value={hazardDc}
                      onChange={e => setHazardDc(e.target.value)}
                      className="w-12 text-center text-[11px] font-bold bg-[#120b05]/90 border border-[#ef4444]/40 rounded-lg px-1 py-1 text-[#fee2e2] focus:outline-none focus:border-[#f87171]"
                    />
                  </label>
                </div>
              )}

              {/* Player multi-select chips */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors ${
                    allSelected
                      ? (isHazard ? 'bg-[#ef4444] text-white border-[#fca5a5]' : 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]')
                      : (isHazard ? 'bg-[#120b05]/80 text-[#fecaca] border-[#ef4444]/35 hover:bg-[#450a0a]' : 'bg-[#120b05]/80 text-[#bae6fd] border-[#38bdf8]/35 hover:bg-[#0c4a6e]')
                  }`}
                >
                  Todos ({players.length})
                </button>
                {players.map(p => {
                  const active = selectedIds.includes(p.id);
                  const mod = getCheckModifierDetails(p, activeSkill).totalMod;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                        active
                          ? (isHazard ? 'bg-[#ef4444] text-white border-[#fca5a5]' : 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]')
                          : (isHazard ? 'bg-[#120b05]/80 text-[#fee2e2] border-[#ef4444]/30 hover:bg-[#450a0a]/60' : 'bg-[#120b05]/80 text-[#e0f2fe] border-[#38bdf8]/30 hover:bg-[#0c4a6e]/60')
                      }`}
                      title={`Modificador de ${p.name} en ${activeSkill}: ${fmtMod(mod)}`}
                    >
                      <span>{p.name}</span>
                      <span
                        className={`text-[9.5px] font-mono ${
                          active
                            ? (isHazard ? 'text-white/85' : 'text-[#082f49]/80')
                            : (isHazard ? 'text-[#fca5a5]' : 'text-[#7dd3fc]')
                        }`}
                      >
                        ({fmtMod(mod)})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Visibility: Public vs Private */}
              <div
                className={`grid grid-cols-2 gap-1.5 p-1 rounded-lg border ${
                  isHazard ? 'bg-[#1f0707] border-[#ef4444]/30' : 'bg-[#0a1924] border-[#38bdf8]/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`py-1 px-2 rounded-md text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                    !isPrivate
                      ? (isHazard ? 'bg-[#991b1b] text-[#fee2e2] shadow-sm' : 'bg-[#1a3a6b] text-[#e0f2fe] shadow-sm')
                      : (isHazard ? 'text-[#fca5a5]/75 hover:text-[#fee2e2]' : 'text-[#7dd3fc]/75 hover:text-[#e0f2fe]')
                  }`}
                >
                  <i className="ph-bold ph-globe text-xs"></i>
                  <span>Pública (en Chat)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`py-1 px-2 rounded-md text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                    isPrivate
                      ? 'bg-[#6b21a8] text-[#f3e8ff] shadow-sm'
                      : 'text-[#c084fc]/75 hover:text-[#f3e8ff]'
                  }`}
                >
                  <i className="ph-bold ph-lock-simple text-xs"></i>
                  <span>Privada (susurro)</span>
                </button>
              </div>

              {!isHazard && (() => {
                const okCount = Number(effectCounts?.onSuccess) || 0;
                const failCount = Number(effectCounts?.onFailure) || 0;
                const totalEffects = okCount + failCount;
                return (
                  <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0a1924]/80 border border-[#38bdf8]/25 cursor-pointer select-none">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={autoExecute}
                        onChange={e => setAutoExecute(e.target.checked)}
                        className="accent-[#38bdf8] w-3.5 h-3.5 rounded flex-shrink-0"
                      />
                      <span className="text-[10.5px] font-bold text-[#e0f2fe] leading-tight">
                        Ejecutar consecuencias automáticamente
                      </span>
                    </span>
                    <span className={`text-[9.5px] font-bold flex-shrink-0 px-1.5 py-0.5 rounded ${
                      totalEffects > 0
                        ? 'bg-[#38bdf8]/20 text-[#7dd3fc] border border-[#38bdf8]/35'
                        : 'text-[#94a3b8]'
                    }`}>
                      {totalEffects > 0
                        ? `${okCount} éxito · ${failCount} fallo`
                        : 'Sin consecuencias configuradas'}
                    </span>
                  </label>
                );
              })()}

              <button
                type="button"
                onClick={handleSend}
                className={`w-full py-2 px-3 rounded-lg text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow transition-colors ${
                  isHazard ? 'bg-[#dc2626] hover:bg-[#b91c1c]' : 'bg-[#0284c7] hover:bg-[#0369a1]'
                }`}
              >
                <i className={`ph-bold ${isHazard ? 'ph-warning-octagon' : 'ph-dice-twenty'} text-sm`}></i>
                <span>
                  {isPrivate
                    ? (allSelected ? 'Enviar petición privada a todos' : `Enviar petición privada (${selectedIds.length})`)
                    : (allSelected ? 'Solicitar tirada pública a todos' : `Solicitar tirada pública (${selectedIds.length})`)}
                </span>
              </button>
            </div>
          )}

          {onUpdateVisibleTo && (
            <div className="p-2.5 rounded-xl bg-[#120b05]/75 border border-[#8b6914]/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#f2d08b] inline-flex items-center gap-1">
                  <i className={`ph-bold ${isHiddenVis ? 'ph-eye-slash text-[#a08060]' : 'ph-eye text-[#4ade80]'} text-xs`}></i>
                  Visibilidad en mapa de PJ
                </span>
                <span className={`text-[9.5px] font-bold ${isHiddenVis ? 'text-[#a08060]' : 'text-[#86efac]'}`}>
                  {isHiddenVis
                    ? 'Oculto (solo DM)'
                    : isVisibleAll
                      ? 'Visible para todos'
                      : `Visible para ${visibleTo.length} PJ`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateVisibleTo(zone.id, [])}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                    isHiddenVis
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/60'
                      : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#f2e0b6]'
                  }`}
                >
                  Oculto
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateVisibleTo(zone.id, ['all'])}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                    isVisibleAll
                      ? 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/55'
                      : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#dcfce7]'
                  }`}
                >
                  Todos
                </button>
                {players.map(p => {
                  const active = isVisibleAll || visibleTo.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayerVis(p.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                        active
                          ? 'bg-[#14532d]/85 text-[#dcfce7] border-[#4ade80]/50'
                          : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/30 hover:bg-[#2c1a0e]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
              {isUnderFog && !isHiddenVis && (
                <div className="px-2 py-1 rounded-lg bg-[#78350f]/40 border border-[#f59e0b]/45 text-[10px] font-bold text-[#fde68a] flex items-center gap-1.5">
                  <i className="ph-bold ph-cloud-fog text-xs text-[#fbbf24] flex-shrink-0"></i>
                  <span>Bajo niebla de guerra (los PJ lo verán al despejar la niebla)</span>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onToggleTriggered?.(zone.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                zone.triggered
                  ? 'bg-[#14532d]/80 border-[#4ade80]/55 text-[#dcfce7]'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2e0b6]'
              }`}
            >
              <i className={`ph-bold ${zone.triggered ? 'ph-check-circle text-[#4ade80]' : 'ph-circle'} text-xs`}></i>
              <span>{zone.triggered ? (isHazard ? 'Desactivado / Resuelto' : 'Resuelta') : (isHazard ? 'Marcar desactivado' : 'Marcar resuelta')}</span>
            </button>

            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(zone.id)}
                title={isHazard ? 'Quitar esta zona de peligro del mapa' : 'Quitar esta zona de prueba del mapa'}
                className="p-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#7a1c1c] border border-[#8b6914]/40 text-[#a08060] hover:text-white transition-colors"
              >
                <i className="ph-bold ph-trash text-xs"></i>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

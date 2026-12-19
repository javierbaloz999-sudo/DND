import { useState } from 'react';
import { getCheckModifierDetails } from '../../constants/dndChecks.js';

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
  const stroke = zone.triggered ? '#4ade80' : '#38bdf8';
  const fill = zone.triggered
    ? 'rgba(74, 222, 128, 0.14)'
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
  vw = 1000,
  vh = 1000,
  onZonePointerDown = null,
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
                onPointerDown: !isDrawingMode && onZonePointerDown ? (e => onZonePointerDown(e, zone)) : null,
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
        return (
          <button
            key={`lbl_${zone.id}`}
            type="button"
            onPointerDown={e => {
              if (isDrawingMode) return;
              onZonePointerDown?.(e, zone);
            }}
            style={{
              position: 'absolute',
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isDraggingThis ? 34 : 12,
            }}
            title={`${zone.skill} CD ${zone.dc}${zone.note ? ` · ${zone.note}` : ''} (clic: abrir menú · mantén clic izquierdo: mover)`}
            className={`px-2 py-0.5 rounded-full border shadow-lg text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap transition-transform ${
              isDraggingThis ? 'scale-105 cursor-grabbing ring-2 ring-[#7dd3fc]' : 'hover:scale-105 cursor-grab'
            } ${
              zone.triggered
                ? 'bg-[#14532d]/90 border-[#4ade80]/70 text-[#dcfce7]'
                : 'bg-[#0c4a6e]/90 border-[#38bdf8]/75 text-[#e0f2fe]'
            }`}
          >
            <i className={`ph-bold ${zone.triggered ? 'ph-check-circle text-[#4ade80]' : 'ph-dice-twenty text-[#7dd3fc]'} text-[11px]`}></i>
            <span>{zone.skill} CD {zone.dc}</span>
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
  onToggleTriggered,
  onSendCheckRequest,
  onRemove,
  onClose,
}) {
  const [selectedIds, setSelectedIds] = useState([]); // empty = Todos
  const [isPrivate, setIsPrivate] = useState(false);

  if (!zone) return null;
  const shapeLabel = zone.shape === 'circle' ? 'Círculo' : zone.shape === 'rect' ? 'Cuadrado' : 'Forma libre';
  const allSelected = selectedIds.length === 0;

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
      allowedCreatureIds: allSelected ? [] : selectedIds,
      allowedCreatureNames: targetNames,
      isPrivate: isPrivate && targetIds.length > 0,
      targetCreatureIds: isPrivate ? targetIds : [],
    });
    onClose?.();
  };

  const fmtMod = (n) => (n >= 0 ? `+${n}` : `${n}`);

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#1c120a] border-2 border-[#38bdf8]/70 text-[#f2e0b6] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#0c2d42] border-b border-[#38bdf8]/35 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#38bdf8]/20 border border-[#38bdf8]/45 text-[#7dd3fc] flex items-center justify-center flex-shrink-0">
              <i className="ph-bold ph-dice-twenty text-base"></i>
            </div>
            <div className="min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#7dd3fc]">
                Zona de Prueba ({shapeLabel})
              </div>
              <h3 className="font-cinzel font-bold text-sm text-[#e0f2fe] truncate">
                {zone.skill} · CD {zone.dc}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#7dd3fc] hover:text-white rounded"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          {zone.note ? (
            <p className="text-xs text-[#f2e0b6] whitespace-pre-wrap leading-relaxed bg-[#120b05]/70 border border-[#8b6914]/30 rounded-xl p-3">
              {zone.note}
            </p>
          ) : (
            <p className="text-[11px] text-[#a08060] italic">Sin nota de resultado añadida.</p>
          )}

          {/* Request roll to selected players (Public or Private) */}
          {onSendCheckRequest && (
            <div className="p-3 rounded-xl bg-[#0c2d42]/45 border border-[#38bdf8]/35 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7dd3fc] inline-flex items-center gap-1">
                  <i className="ph-bold ph-paper-plane-tilt"></i>
                  Pedir tirada a jugadores
                </span>
                <span className="text-[9.5px] text-[#bae6fd]/80">
                  La CD permanece oculta
                </span>
              </div>

              {/* Player multi-select chips */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-colors ${
                    allSelected
                      ? 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]'
                      : 'bg-[#120b05]/80 text-[#bae6fd] border-[#38bdf8]/35 hover:bg-[#0c4a6e]'
                  }`}
                >
                  Todos ({players.length})
                </button>
                {players.map(p => {
                  const active = selectedIds.includes(p.id);
                  const mod = getCheckModifierDetails(p, zone.skill).totalMod;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePlayer(p.id)}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border inline-flex items-center gap-1 transition-colors ${
                        active
                          ? 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]'
                          : 'bg-[#120b05]/80 text-[#e0f2fe] border-[#38bdf8]/30 hover:bg-[#0c4a6e]/60'
                      }`}
                      title={`Modificador de ${p.name} en ${zone.skill}: ${fmtMod(mod)}`}
                    >
                      <span>{p.name}</span>
                      <span className={`text-[9.5px] font-mono ${active ? 'text-[#082f49]/80' : 'text-[#7dd3fc]'}`}>
                        ({fmtMod(mod)})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Visibility: Public vs Private */}
              <div className="grid grid-cols-2 gap-1.5 bg-[#0a1924] p-1 rounded-lg border border-[#38bdf8]/25">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`py-1 px-2 rounded-md text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                    !isPrivate
                      ? 'bg-[#1a3a6b] text-[#e0f2fe] shadow-sm'
                      : 'text-[#7dd3fc]/75 hover:text-[#e0f2fe]'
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

              <button
                type="button"
                onClick={handleSend}
                className="w-full py-2 px-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow transition-colors"
              >
                <i className="ph-bold ph-dice-twenty text-sm"></i>
                <span>
                  {isPrivate
                    ? (allSelected ? 'Enviar petición privada a todos' : `Enviar petición privada (${selectedIds.length})`)
                    : (allSelected ? 'Solicitar tirada pública a todos' : `Solicitar tirada pública (${selectedIds.length})`)}
                </span>
              </button>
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
              <span>{zone.triggered ? 'Resuelta' : 'Marcar resuelta'}</span>
            </button>

            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(zone.id)}
                title="Quitar esta zona de prueba del mapa"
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

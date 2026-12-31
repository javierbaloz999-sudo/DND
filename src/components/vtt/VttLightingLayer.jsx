import { useId } from 'react';
import { getCreatureDarkvisionFt } from '../../utils/mapGrid.js';
import { VTT_PROP_MAP } from '../../utils/vttProps.js';

export const AMBIENT_LIGHT_PRESETS = [
  { id: 'day',      label: 'Día',      opacity: 0,    tint: '#000000', icon: 'ph-sun' },
  { id: 'dim',      label: 'Penumbra', opacity: 0.42, tint: '#0b0e1c', icon: 'ph-cloud-moon' },
  { id: 'night',    label: 'Noche',    opacity: 0.72, tint: '#070a18', icon: 'ph-moon-stars' },
  { id: 'darkness', label: 'Oscuro',   opacity: 0.90, tint: '#04050c', icon: 'ph-sparkle' },
];

/**
 * Lightweight 60fps SVG <mask> dynamic lighting & darkvision overlay.
 * - Reads existing creature darkvision (getCreatureDarkvisionFt) and torches (explorationCfg.torches).
 * - Supports extra pinned map lights (torches, campfires, braziers) dropped with 1 click.
 * - Keeps DM view comfortably readable (caps max darkness unless previewing as player).
 */
export function VttLightingSvg({
  refW,
  refH,
  grid,
  creatures,
  placements,
  explorationCfg,
  ambientLevel = 'day',
  extraLights = [],
  mapProps = [],
  isDmView = true,
  placingLight = false,
  onPlaceLight,
}) {
  const maskId = useId().replace(/:/g, '');
  const preset = AMBIENT_LIGHT_PRESETS.find(p => p.id === ambientLevel) || AMBIENT_LIGHT_PRESETS[0];
  const cellFt = Math.max(1, Number(grid?.cellFt) || 5);
  const cols = Math.max(1, Number(grid?.cols) || 20);
  const pxPerFt = (refW / cols) / cellFt;

  const handleClick = (e) => {
    if (!placingLight || !onPlaceLight) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    onPlaceLight({ x, y });
  };

  if (preset.opacity <= 0 && !placingLight) return null;

  // Keep DM view readable so the GM never loses sight of the battle map
  const effectiveOpacity = isDmView ? Math.min(0.62, preset.opacity) : preset.opacity;
  const torches = explorationCfg?.torches || {};
  const brightSources = [];
  const darkvisionSources = [];

  for (const c of creatures || []) {
    const pl = placements?.[c.id];
    if (!pl || typeof pl.x !== 'number' || typeof pl.y !== 'number') continue;
    const cx = pl.x * refW;
    const cy = pl.y * refH;
    const hasTorch = Boolean(torches[c.id]) || Boolean(pl.lightFt);
    const lightFt = Number(pl.lightFt) || (hasTorch ? 30 : 0);
    if (lightFt > 0) {
      brightSources.push({ id: `t-${c.id}`, cx, cy, r: lightFt * pxPerFt, warm: true });
    }
    const dvFt = getCreatureDarkvisionFt(c);
    if (dvFt > 0 && (c.type === 'player' || !isDmView)) {
      darkvisionSources.push({ id: `dv-${c.id}`, cx, cy, r: dvFt * pxPerFt });
    }
  }

  for (const lt of extraLights || []) {
    brightSources.push({
      id: lt.id,
      cx: lt.x * refW,
      cy: lt.y * refH,
      r: (Number(lt.radiusFt) || 30) * pxPerFt,
      warm: true,
    });
  }

  for (const prop of mapProps || []) {
    const meta = VTT_PROP_MAP.get(prop.kind);
    const lFt = Number(prop.lightFt || meta?.lightFt) || 0;
    if (lFt > 0 && typeof prop.x === 'number' && typeof prop.y === 'number') {
      brightSources.push({
        id: `prop-${prop.id}`,
        cx: prop.x * refW,
        cy: prop.y * refH,
        r: lFt * pxPerFt,
        warm: true,
      });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${refW} ${refH}`}
      preserveAspectRatio="none"
      onClick={handleClick}
      onPointerDown={e => { if (placingLight) e.stopPropagation(); }}
      className={`absolute inset-0 w-full h-full ${placingLight ? 'cursor-crosshair' : ''}`}
      style={{ zIndex: placingLight ? 41 : 25, pointerEvents: placingLight ? 'all' : 'none' }}
    >
      {placingLight && <rect x="0" y="0" width={refW} height={refH} fill="rgba(0,0,0,0.001)" pointerEvents="all" />}
      <defs>
        <radialGradient id={`${maskId}-warm`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="black" stopOpacity="1" />
          <stop offset="55%" stopColor="black" stopOpacity="0.88" />
          <stop offset="100%" stopColor="black" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${maskId}-dv`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="black" stopOpacity="0.65" />
          <stop offset="70%" stopColor="black" stopOpacity="0.45" />
          <stop offset="100%" stopColor="black" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${maskId}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.22" />
          <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <mask id={`${maskId}-mask`}>
          <rect x="0" y="0" width={refW} height={refH} fill="white" />
          {darkvisionSources.map(s => (
            <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r} fill={`url(#${maskId}-dv)`} />
          ))}
          {brightSources.map(s => (
            <circle key={s.id} cx={s.cx} cy={s.cy} r={s.r} fill={`url(#${maskId}-warm)`} />
          ))}
        </mask>
      </defs>

      {preset.opacity > 0 && (
        <>
          <rect
            x="0"
            y="0"
            width={refW}
            height={refH}
            fill={preset.tint}
            opacity={effectiveOpacity}
            mask={`url(#${maskId}-mask)`}
          />
          {/* Subtle warm flicker glow for active torches / braziers */}
          {brightSources.map(s => (
            <circle
              key={`glow-${s.id}`}
              cx={s.cx}
              cy={s.cy}
              r={s.r * 0.92}
              fill={`url(#${maskId}-glow)`}
            />
          ))}
        </>
      )}

      {/* Small marker dot for pinned lights so the DM can spot them */}
      {isDmView && (extraLights || []).map(lt => (
        <g key={`pin-${lt.id}`}>
          <circle cx={lt.x * refW} cy={lt.y * refH} r="7" fill="#f59e0b" opacity="0.92" stroke="#1c1208" strokeWidth="1.5" />
          <circle cx={lt.x * refW} cy={lt.y * refH} r="2.8" fill="#fef3c7" />
        </g>
      ))}
    </svg>
  );
}

/**
 * Compact floating control pill for ambient light level & pinned map torches.
 */
export function VttLightingBar({
  ambientLevel,
  setAmbientLevel,
  placingLight,
  setPlacingLight,
  lightRadiusFt,
  setLightRadiusFt,
  extraLightsCount,
  onClearLights,
  onClose,
}) {
  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-[#160f09]/95 border border-[#d4a84b]/55 shadow-2xl backdrop-blur-md text-[#f2e0b6]"
    >
      <div className="flex items-center gap-0.5 bg-black/35 p-0.5 rounded-lg border border-[#8b6914]/30">
        {AMBIENT_LIGHT_PRESETS.map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => setAmbientLevel(p.id)}
            title={`Ambiente: ${p.label}`}
            className={`px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 transition-colors ${ambientLevel === p.id ? 'bg-[#d4a84b] text-[#1a0e05]' : 'text-[#c9a96e] hover:text-white'}`}
          >
            <i className={`ph-bold ${p.icon} text-xs`}></i>
            <span>{p.label}</span>
          </button>
        ))}
      </div>

      <div className="w-px h-5 bg-[#8b6914]/35" />

      <select
        value={lightRadiusFt}
        onChange={e => setLightRadiusFt(Number(e.target.value))}
        className="bg-[#2c1d11] border border-[#8b6914]/45 rounded-lg px-1.5 py-1 text-[10.5px] font-bold text-[#f2e0b6]"
        title="Radio de luz al colocar antorcha"
      >
        <option value={20}>20 ft</option>
        <option value={30}>30 ft</option>
        <option value={40}>40 ft</option>
        <option value={60}>60 ft</option>
      </select>

      <button
        type="button"
        onClick={() => setPlacingLight(v => !v)}
        title="Clic en el mapa para colocar una antorcha / hoguera"
        className={`px-2 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 border transition-colors ${placingLight ? 'bg-[#f59e0b] text-[#1a0e05] border-[#fef3c7]' : 'bg-[#2c1d11] text-[#f5d07a] border-[#8b6914]/45 hover:bg-[#3d2512]'}`}
      >
        <i className="ph-bold ph-flame text-xs"></i>
        <span>{placingLight ? 'Clic en mapa' : '+ Luz'}</span>
      </button>

      {extraLightsCount > 0 && (
        <button
          type="button"
          onClick={onClearLights}
          title={`Quitar todas las luces fijas (${extraLightsCount})`}
          className="px-1.5 py-1 rounded-lg text-[10px] font-bold text-[#fca5a5] hover:bg-[#7f1d1d]/40 flex items-center gap-1"
        >
          <i className="ph-bold ph-trash text-xs"></i>
          <span>{extraLightsCount}</span>
        </button>
      )}

      <button
        type="button"
        onClick={onClose}
        title="Cerrar controles de iluminación"
        className="p-1 rounded-lg text-[#c9a96e] hover:bg-[#2c1a0e] hover:text-white"
      >
        <i className="ph-bold ph-x text-sm"></i>
      </button>
    </div>
  );
}

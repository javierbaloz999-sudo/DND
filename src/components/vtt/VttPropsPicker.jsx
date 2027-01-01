import { useState } from 'react';
import { VTT_PROP_CATEGORIES, VTT_PROP_TYPES } from '../../utils/vttProps.js';

/**
 * Categorized VTT Object Picker dropdown (Edit mode only).
 * Uses solid translucent surface bg-[#160e07]/95 (valid Tailwind opacity) so it is always readable.
 */
export function VttPropsPicker({
  onSelectProp,
  mapPropsCount = 0,
  onClearAll,
  align = 'rail',
}) {
  const [cat, setCat] = useState('explosive');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const filtered = q
    ? VTT_PROP_TYPES.filter(p => {
        const hay = `${p.name || ''} ${p.short || ''} ${p.desc || ''}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        return hay.includes(q);
      })
    : VTT_PROP_TYPES.filter(p => p.category === cat);
  const posCls = align === 'rail'
    ? 'left-full top-0 ml-2.5'
    : align === 'left'
      ? 'left-0 top-full mt-1.5'
      : 'right-0 top-full mt-1.5';

  return (
    <div
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      onWheel={e => e.stopPropagation()}
      className={`absolute ${posCls} z-50 w-[372px] max-w-[92vw] rounded-xl bg-[#160e07]/95 backdrop-blur-md border border-[#d4a84b]/65 shadow-2xl p-2 space-y-2`}
    >
      <div className="flex items-center justify-between px-1">
        <span className="text-[9.5px] uppercase tracking-wider font-cinzel font-bold text-[#e2c27f]">
          Colocar objeto ({VTT_PROP_TYPES.length})
        </span>
        {mapPropsCount > 0 && (
          <span className="text-[9.5px] font-mono font-bold text-[#fde68a]" title="Objetos colocados en este mapa">
            En mapa: {mapPropsCount}
          </span>
        )}
      </div>

      {/* Instant search */}
      <div className="relative">
        <i className="ph-bold ph-magnifying-glass absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-[#a08060] pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Buscar objeto (ej. mesa, trampa, cofre...)"
          className="w-full rounded-lg bg-black/45 border border-[#8b6914]/35 pl-7 pr-6 py-1 text-[11px] text-[#f2e0b6] placeholder:text-[#8f7a5e] focus:outline-none focus:border-[#d4a84b]"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#a08060] hover:text-[#f2e0b6]"
            title="Limpiar búsqueda"
          >
            <i className="ph-bold ph-x text-[10px]" />
          </button>
        )}
      </div>

      {/* Category tabs */}
      {!q && (
        <div className="grid grid-cols-5 gap-1 bg-black/40 p-1 rounded-lg border border-[#8b6914]/30">
          {VTT_PROP_CATEGORIES.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              title={c.label}
              className={`py-1 px-0.5 rounded-md flex flex-col items-center gap-0.5 text-[8.5px] font-bold transition-colors ${
                cat === c.id
                  ? 'bg-[#d4a84b] text-[#1a0e05]'
                  : 'text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-white/5'
              }`}
            >
              <i className={`ph-bold ${c.icon} text-xs`}></i>
              <span className="leading-tight whitespace-nowrap">{c.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Items grid */}
      <div className="space-y-1 max-h-72 overflow-y-auto custom-scrollbar pr-0.5">
        {filtered.length === 0 ? (
          <div className="text-center py-5 text-[11px] text-[#a08060]">
            No hay objetos que coincidan con &ldquo;{search}&rdquo;.
          </div>
        ) : filtered.map(pt => (
          <button
            key={pt.id}
            type="button"
            onClick={() => onSelectProp(pt)}
            className="w-full text-left px-2 py-1.5 rounded-lg bg-[#21150c]/80 hover:bg-[#332013] border border-[#8b6914]/25 hover:border-[#d4a84b]/60 flex items-center gap-2.5 transition-colors"
          >
            <img
              src={pt.iconUrl}
              alt=""
              className="vtt-prop-icon w-8 h-8 flex-shrink-0 drop-shadow"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-bold text-[#f2e0b6] truncate flex items-center gap-1.5">
                <span className="truncate">{pt.name}</span>
                {pt.lightFt && <span className="text-[8.5px] px-1 rounded bg-[#78350f]/80 text-[#fde68a] font-mono">☀{pt.lightFt}</span>}
                {pt.hiddenForPlayers && <span className="text-[8.5px] px-1 rounded bg-[#7f1d1d]/80 text-[#fecaca]">DM</span>}
              </div>
              <div className="text-[9.5px] text-[#b89b72] truncate">{pt.desc}</div>
            </div>
          </button>
        ))}
      </div>

      {mapPropsCount > 0 && (
        <button
          type="button"
          onClick={onClearAll}
          className="w-full text-center px-2 py-1.5 rounded-lg text-[10px] font-bold text-[#fca5a5] bg-[#450a0a]/45 hover:bg-[#7f1d1d]/60 border border-[#ef4444]/35 transition-colors"
        >
          Limpiar todos los objetos ({mapPropsCount})
        </button>
      )}
    </div>
  );
}

/**
 * Compact modal for DM to edit title, message/loot, lock DC, or visibility of a map prop.
 */
export function VttPropEditModal({ prop, meta, onSave, onClose }) {
  const [title, setTitle] = useState(prop.title || meta.name || '');
  const [message, setMessage] = useState(prop.message ?? meta.defaultMessage ?? '');
  const [lockedDc, setLockedDc] = useState(prop.lockedDc ?? meta.lockedDc ?? '');
  const [hidden, setHidden] = useState(Boolean(prop.hidden ?? meta.hiddenForPlayers));

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#1c120a] border border-[#d4a84b]/60 shadow-2xl overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#2a1a0e] border-b border-[#8b6914]/40 flex items-center gap-2.5">
          <img src={meta.iconUrl} alt="" className="vtt-prop-icon w-8 h-8 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-cinzel font-bold text-sm truncate">Editar objeto</div>
            <div className="text-[10px] text-[#c9a96e] truncate">{meta.name}</div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#c9a96e] hover:text-white"><i className="ph-bold ph-x"></i></button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[10px] uppercase font-bold text-[#e2c27f]">Título visible</span>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              className="w-full rounded-lg bg-[#120b06] border border-[#8b6914]/45 px-2.5 py-1.5 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] uppercase font-bold text-[#e2c27f]">
              {meta.interactionKind === 'container' ? 'Contenido / Botín' : 'Mensaje al interactuar (≤10 ft)'}
            </span>
            <textarea
              rows={4}
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Escribe lo que descubrirán los jugadores al hacer clic..."
              className="w-full rounded-lg bg-[#120b06] border border-[#8b6914]/45 px-2.5 py-1.5 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] resize-none"
            />
          </label>

          {meta.interactionKind === 'container' && (
            <label className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-bold text-[#c9a96e]">CD de Cerradura (opcional)</span>
              <input
                type="number"
                min="0"
                max="30"
                value={lockedDc}
                onChange={e => setLockedDc(e.target.value)}
                placeholder="Libre"
                className="w-20 text-center rounded-lg bg-[#120b06] border border-[#8b6914]/45 px-2 py-1 text-xs font-mono text-[#f2e0b6]"
              />
            </label>
          )}

          <label className="flex items-center justify-between text-[11px] text-[#f2e0b6] cursor-pointer">
            <span>Oculto para jugadores (solo DM)</span>
            <input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)} className="accent-[#d4a84b] w-4 h-4" />
          </label>
        </div>

        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#c9a96e] hover:text-white">Cancelar</button>
          <button
            type="button"
            onClick={() => onSave({
              title: title.trim() || meta.name,
              message,
              lockedDc: lockedDc === '' ? null : Number(lockedDc),
              hidden,
            })}
            className="px-4 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be66] text-[#1a0e05] font-cinzel font-bold text-xs"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

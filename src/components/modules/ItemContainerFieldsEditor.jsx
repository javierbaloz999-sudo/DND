export default function ItemContainerFieldsEditor({ resource, onChange }) {
  if (!resource || resource.type !== 'item') return null;
  const isContainer = Boolean(resource.isContainer);

  return (
    <div className="bg-[#f0e6cc]/70 border border-[#8b6914]/30 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isContainer}
            onChange={e => onChange?.({ isContainer: e.target.checked })}
            className="accent-[#8b6914] w-3.5 h-3.5 rounded"
          />
          <span className="text-[11px] font-bold text-[#2c1a0e] inline-flex items-center gap-1.5">
            <i className="ph-bold ph-package text-[#8b6914] text-sm"></i>
            Es un contenedor (cofre, ropero, monedero, bolsa...)
          </span>
        </label>

        <div className="flex items-center gap-1.5">
          <label className="text-[9px] uppercase font-bold text-[#6b4c2a]">Peso (lb)</label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={resource.weight ?? ''}
            onChange={e => onChange?.({ weight: e.target.value === '' ? '' : Number(e.target.value) })}
            placeholder="0"
            className="w-20 text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
          />
        </div>
      </div>

      {isContainer && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#8b6914]/20">
          <div>
            <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
              Espacios máximos (cantidad de objetos)
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={resource.containerSlots ?? ''}
              onChange={e => onChange?.({ containerSlots: e.target.value === '' ? '' : Math.max(1, Number(e.target.value)) })}
              placeholder="Ej. 10 (vacío = sin límite)"
              className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
            />
          </div>
          <div>
            <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
              Peso máximo que soporta (lb)
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={resource.containerMaxWeight ?? ''}
              onChange={e => onChange?.({ containerMaxWeight: e.target.value === '' ? '' : Math.max(0, Number(e.target.value)) })}
              placeholder="Ej. 30 (vacío = sin límite)"
              className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

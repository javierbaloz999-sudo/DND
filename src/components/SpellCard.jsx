import { useState } from 'react';
import { SCHOOL_COLORS } from '../constants/index.js';

const LEVEL_LABELS = ['Truco', 'Nv.1', 'Nv.2', 'Nv.3', 'Nv.4', 'Nv.5', 'Nv.6', 'Nv.7', 'Nv.8', 'Nv.9'];

export default function SpellCard({ spellName, spellData, onRemove, defaultOpen = false, onCast = null, slotsAvailable = null, restType = 'long', onAddAsAttack = null, attackAlreadyAdded = false }) {
  const [open, setOpen] = useState(defaultOpen);

  const schoolStyle = SCHOOL_COLORS[spellData?.school] || { color: '#6b4c2a', icon: 'ph-magic-wand' };
  const levelLabel  = spellData ? LEVEL_LABELS[spellData.level] ?? `Nv.${spellData.level}` : '?';

  if (!spellData) {
    return (
      <div className="flex items-center gap-2 bg-[#faf4e8]/80 rounded p-2 border border-[#8b6914]/25 border-dashed">
        <i className="ph-bold ph-warning text-[#8b6914] text-base ml-1"></i>
        <span className="flex-1 text-xs text-[#6b4c2a] italic">{spellName} — hechizo no encontrado</span>
        {onRemove && (
          <button onClick={onRemove} className="text-[#6b4c2a] hover:text-[#7a1c1c] p-1 transition-colors" title="Quitar hechizo">
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-[#faf4e8]/80 rounded border border-[#8b6914]/30 overflow-hidden">
      {/* Collapsed header */}
      <div className="flex items-center gap-2 p-2">
        <button
          onClick={() => setOpen(o => !o)}
          className="flex-1 flex items-center gap-2 text-left min-w-0"
        >
          <i className={`ph-bold ${schoolStyle.icon} text-base ml-1 flex-shrink-0`} style={{ color: schoolStyle.color }}></i>
          <span className="flex-1 min-w-0 text-xs font-bold text-[#2c1a0e] truncate">{spellName}</span>
          <span
            className="text-[9px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0"
            style={{ color: schoolStyle.color, borderColor: `${schoolStyle.color}50`, backgroundColor: `${schoolStyle.color}18` }}
          >
            {levelLabel}
          </span>
          <span className="text-[9px] flex-shrink-0 hidden sm:inline" style={{ color: schoolStyle.color }}>{spellData.school}</span>
          <i className={`ph-bold ${open ? 'ph-caret-up' : 'ph-caret-down'} text-[#6b4c2a] text-xs flex-shrink-0`}></i>
        </button>
        {onRemove && (
          <button onClick={onRemove} className="text-[#6b4c2a] hover:text-[#7a1c1c] p-1 transition-colors flex-shrink-0" title="Quitar hechizo">
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        )}
      </div>

      {/* Expanded details */}
      {open && (
        <div className="border-t border-[#8b6914]/25 p-3 space-y-3 animate-in fade-in duration-150 bg-[#faf4e8]/60">
          {/* Attribute grid */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
            {[
              { label: 'Tiempo de lanzamiento', value: spellData.castingTime },
              { label: 'Alcance',               value: spellData.range       },
              { label: 'Duración',              value: spellData.duration    },
              { label: 'Componentes',           value: spellData.components  },
            ].map(({ label, value }) => value && (
              <div key={label} className="flex flex-col gap-0.5">
                <span className="uppercase font-bold text-[#8b6914] tracking-wider">{label}</span>
                <span className="text-[#2c1a0e]">{value}</span>
              </div>
            ))}
          </div>

          {/* Damage / effect row */}
          {(spellData.damage || spellData.savingThrow || spellData.areaOfEffect) && (
            <div className="flex flex-wrap gap-2">
              {spellData.damage && spellData.damage !== 'Ninguno' && (
                <span className="inline-flex items-center gap-1 bg-[#7a1c1c]/10 text-[#7a1c1c] border border-[#7a1c1c]/25 rounded px-2 py-0.5 text-[10px] font-bold font-mono">
                  <i className="ph-bold ph-sword text-xs"></i> {spellData.damage}
                  {spellData.damageType && spellData.damageType !== 'Curación' && spellData.damageType !== 'Utilidad' && spellData.damageType !== 'Abjuración'
                    ? ` ${spellData.damageType}` : ''}
                </span>
              )}
              {spellData.damage === 'Ninguno' || spellData.damageType === 'Curación' ? (
                spellData.damage && spellData.damage !== 'Ninguno' && (
                  <span className="inline-flex items-center gap-1 bg-[#1a5c2a]/10 text-[#1a5c2a] border border-[#1a5c2a]/25 rounded px-2 py-0.5 text-[10px] font-bold font-mono">
                    <i className="ph-bold ph-heart text-xs"></i> {spellData.damage}
                  </span>
                )
              ) : null}
              {spellData.savingThrow && spellData.savingThrow !== 'Ninguna' && (
                <span className="inline-flex items-center gap-1 bg-[#8b6914]/10 text-[#8b6914] border border-[#8b6914]/25 rounded px-2 py-0.5 text-[10px] font-bold">
                  <i className="ph-bold ph-dice-five text-xs"></i> Sal. {spellData.savingThrow}
                </span>
              )}
              {spellData.areaOfEffect && (
                <span className="inline-flex items-center gap-1 bg-[#1a3a6b]/10 text-[#1a3a6b] border border-[#1a3a6b]/25 rounded px-2 py-0.5 text-[10px] font-bold">
                  <i className="ph-bold ph-circles-three text-xs"></i> {spellData.areaOfEffect}
                </span>
              )}
            </div>
          )}

          {/* Description */}
          <p className="text-[10px] text-[#2c1a0e] leading-relaxed">{spellData.description}</p>

          {/* Higher levels */}
          {spellData.higherLevels && (
            <div className="bg-[#e8d4a8]/50 border border-[#8b6914]/25 rounded p-2">
              <span className="text-[9px] uppercase font-bold text-[#8b6914] tracking-wider">En niveles superiores: </span>
              <span className="text-[10px] text-[#2c1a0e]">{spellData.higherLevels}</span>
            </div>
          )}

          {/* Action row: cast + add as attack */}
          {(onCast !== null || onAddAsAttack) && (
            <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-[#8b6914]/20">
              {onCast !== null && (
                slotsAvailable > 0 ? (
                  <button
                    onClick={onCast}
                    className="flex items-center gap-1.5 bg-[#4a1c6b]/15 hover:bg-[#4a1c6b]/30 text-[#4a1c6b] border border-[#4a1c6b]/35 rounded px-3 py-1 text-[10px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-sparkle text-xs"></i>
                    Conjurar
                    <span className="opacity-60">({slotsAvailable} restante{slotsAvailable !== 1 ? 's' : ''})</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#a08060] italic">
                    <i className="ph-bold ph-moon-stars text-xs"></i>
                    Sin espacios — necesitas un descanso {restType === 'short' ? 'corto' : 'largo'}
                  </span>
                )
              )}
              {onAddAsAttack && spellData.attack && (
                attackAlreadyAdded ? (
                  <span className="inline-flex items-center gap-1.5 text-[10px] text-[#6b35a8] italic">
                    <i className="ph-bold ph-check-circle text-xs"></i>
                    Ya añadido a combate
                  </span>
                ) : (
                  <button
                    onClick={onAddAsAttack}
                    className="flex items-center gap-1.5 bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] border border-[#7a1c1c]/35 rounded px-3 py-1 text-[10px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-sword text-xs"></i>
                    Añadir como ataque
                    <span className="opacity-60">({spellData.attack})</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { WEAPON_MASTERIES } from '../../utils/generalResourcesStore.js';

/**
 * Reusable mechanical weapon stats editor for Module / General / Session 'item' resources.
 * When enabled (isWeapon = true), delivering this item to a PJ automatically equips it
 * into creature.weapons with full attack/damage roll support.
 */
export default function ItemWeaponStatsEditor({ resource, onChange }) {
  if (!resource) return null;
  const isWeapon = Boolean(resource.isWeapon || (resource.weaponDmg && String(resource.weaponDmg).trim()));
  const magicBonus = parseInt(resource.weaponMagicBonus, 10) || 0;

  return (
    <div className="bg-[#f0e6cc]/75 border border-[#8b6914]/35 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isWeapon}
            onChange={e => onChange({ isWeapon: e.target.checked })}
            className="accent-[#7a1c1c] w-3.5 h-3.5"
          />
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#5c3317] flex items-center gap-1">
            <i className="ph-bold ph-sword text-[#7a1c1c] text-xs"></i>
            <span>Es un arma (tiradas de ataque y daño en hoja del PJ)</span>
          </span>
        </label>
        {isWeapon && (
          <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
            Se equipa en Combate al entregar
          </span>
        )}
      </div>

      {isWeapon && (
        <div className="space-y-2 pt-1.5 border-t border-[#8b6914]/20">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Daño base (dado + tipo)
              </label>
              <input
                type="text"
                value={resource.weaponDmg || ''}
                onChange={e => onChange({ isWeapon: true, weaponDmg: e.target.value })}
                placeholder="Ej. 1d8 cortante"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Daño extra mágico (opcional)
              </label>
              <input
                type="text"
                value={resource.weaponExtraDmg || ''}
                onChange={e => onChange({ isWeapon: true, weaponExtraDmg: e.target.value })}
                placeholder="Ej. 1d6 fuego"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Bono mágico (Ataque / Daño)
              </label>
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3].map(b => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => onChange({ isWeapon: true, weaponMagicBonus: b })}
                    className={`flex-1 text-[10.5px] font-bold py-1 rounded border transition-colors ${
                      magicBonus === b
                        ? 'bg-[#4a1c6b] text-[#faf4e8] border-[#4a1c6b]'
                        : 'bg-white/80 text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#e8d4a8]'
                    }`}
                  >
                    {b === 0 ? '+0' : `+${b}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Atributo ataque
              </label>
              <select
                value={resource.weaponHitStat || ''}
                onChange={e => onChange({ isWeapon: true, weaponHitStat: e.target.value })}
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
              >
                <option value="">Automático</option>
                <option value="str">FUE</option>
                <option value="dex">DES</option>
                <option value="finesse">Sutileza (FUE/DES)</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Categoría
              </label>
              <select
                value={resource.weaponCategory || 'melee'}
                onChange={e => onChange({ isWeapon: true, weaponCategory: e.target.value })}
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
              >
                <option value="melee">Cuerpo a cuerpo</option>
                <option value="ranged">A distancia</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Maestría (D&D 5.5)
              </label>
              <select
                value={resource.weaponMastery || ''}
                onChange={e => onChange({ isWeapon: true, weaponMastery: e.target.value })}
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none cursor-pointer"
              >
                <option value="">Sin maestría</option>
                {WEAPON_MASTERIES.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Alcance
              </label>
              <input
                type="text"
                value={resource.weaponRange || ''}
                onChange={e => onChange({ isWeapon: true, weaponRange: e.target.value })}
                placeholder="Ej. 80/320 o 10 ft"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Cargas máximas (si es mágica)
              </label>
              <input
                type="number"
                min="0"
                max="99"
                value={resource.weaponChargesMax || ''}
                onChange={e => onChange({ isWeapon: true, weaponChargesMax: parseInt(e.target.value, 10) || 0 })}
                placeholder="0 (sin cargas)"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Recarga
              </label>
              <input
                type="text"
                value={resource.weaponChargesRecharge || ''}
                onChange={e => onChange({ isWeapon: true, weaponChargesRecharge: e.target.value })}
                placeholder="Ej. 1d4+1 al amanecer"
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-0.5">
                Conjuros / Habilidades especiales
              </label>
              <input
                type="text"
                value={resource.weaponSpells || ''}
                onChange={e => onChange({ isWeapon: true, weaponSpells: e.target.value })}
                placeholder="Ej. Bola de Fuego (1 carga), Luz..."
                className="w-full text-xs bg-white/80 border border-[#8b6914]/30 rounded px-2 py-1 text-[#2c1a0e] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

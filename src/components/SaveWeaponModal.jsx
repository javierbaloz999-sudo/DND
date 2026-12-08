import { useState, useEffect } from 'react';
import WeaponIcon from './WeaponIcon.jsx';
import {
  saveWeaponToCompendium,
  loadWeaponModules,
  saveWeaponToModule,
  getLastWeaponCompendiumDest,
} from '../utils/customWeapons.js';

const MASTERIES = ['Partir', 'Rozar', 'Mellar', 'Empujar', 'Debilitar', 'Ralentizar', 'Derribar', 'Hostigar'];

export default function SaveWeaponModal({ weapon, defaultCategory = 'melee', onSaved, onClose }) {
  const [modules] = useState(() => loadWeaponModules());
  const lastDest = getLastWeaponCompendiumDest();
  const hasLastMod = lastDest?.scope === 'module' && modules.some(m => m.id === lastDest.moduleId);

  const [scope, setScope] = useState(hasLastMod ? 'module' : (modules.length > 0 ? 'module' : 'general'));
  const [selectedModId, setSelectedModId] = useState(hasLastMod ? lastDest.moduleId : (modules[0]?.id || ''));
  const [creatingNewMod, setCreatingNewMod] = useState(modules.length === 0);
  const [newModName, setNewModName] = useState('');

  const [category, setCategory] = useState(weapon?.category || defaultCategory || 'melee');
  const [proficiency, setProficiency] = useState(weapon?.proficiency || 'martial');
  const [mastery, setMastery] = useState(weapon?.mastery || '');
  const [magicBonus, setMagicBonus] = useState(parseInt(weapon?.magicBonus, 10) || 0);
  const [range, setRange] = useState(weapon?.range || '');
  const [description, setDescription] = useState(weapon?.description || '');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      ...weapon,
      name: weapon?.name || 'Arma sin nombre',
      dmg: weapon?.dmg || '',
      hit: weapon?.hit || '',
      magicBonus: parseInt(magicBonus, 10) || 0,
      range: range.trim(),
      description: description.trim(),
      category,
      proficiency,
      mastery: mastery || null,
    };

    if (scope === 'module') {
      const targetId = creatingNewMod ? '' : selectedModId;
      const res = saveWeaponToModule(payload, targetId, newModName);
      if (!res) return;
      onSaved?.(`"${res.entry.name}" ${res.updated ? 'actualizada' : 'guardada'} en carpeta «${res.moduleName}»`);
    } else {
      const res = saveWeaponToCompendium(payload);
      onSaved?.(`"${res.entry.name}" ${res.updated ? 'actualizada' : 'guardada'} en Mis Propios`);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guardar arma en Compendio o Módulo"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#8b6914]/40 bg-[#e8d4a8]/70">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-folder-simple-plus text-[#1a5c2a] text-base flex-shrink-0"></i>
            <span className="font-cinzel text-xs font-black text-[#2c1a0e] truncate">
              Guardar Arma en Compendio
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Weapon preview */}
          <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#faf4e8] border border-[#8b6914]/30">
            <span className={`w-8 h-8 rounded-lg flex items-center justify-center bg-[#e8d4a8]/70 border border-[#8b6914]/30 flex-shrink-0 ${category === 'ranged' ? 'text-[#1a5c8b]' : 'text-[#7a3c10]'}`}>
              <WeaponIcon name={weapon?.name} category={category} className="w-5 h-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#2c1a0e] truncate">{weapon?.name}</div>
              <div className="text-[10px] text-[#6b4c2a] flex items-center gap-2 flex-wrap">
                {weapon?.dmg && <span>{weapon.dmg}</span>}
                {weapon?.hit && <span className="font-mono font-bold text-[#1a3a6b]">{weapon.hit} Atq</span>}
              </div>
            </div>
          </div>

          {/* Quick metadata adjustments */}
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Tipo</label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="melee">CaC</option>
                <option value="ranged">Distancia</option>
              </select>
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Competencia</label>
              <select
                value={proficiency}
                onChange={e => setProficiency(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="simple">Simple</option>
                <option value="martial">Marcial</option>
              </select>
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Maestría</label>
              <select
                value={mastery}
                onChange={e => setMastery(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-1.5 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="">Ninguna</option>
                {MASTERIES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Bono</label>
              <input
                type="number"
                min="-5"
                max="10"
                value={magicBonus}
                onChange={e => setMagicBonus(parseInt(e.target.value, 10) || 0)}
                title="Bonificador mágico (+1/+2/+3) a ataque y daño"
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-1.5 py-1 text-[11px] font-mono font-bold text-center text-[#1a3a6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Alcance</label>
              <input
                type="text"
                value={range}
                onChange={e => setRange(e.target.value)}
                placeholder="20/60"
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[9px] uppercase font-bold text-[#6b4c2a] mb-0.5">Nota</label>
              <input
                type="text"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Propiedad especial..."
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none"
              />
            </div>
          </div>

          {/* Destination selector (mirrors CreatureInspector) */}
          <div className="space-y-2 pt-1 border-t border-[#8b6914]/25">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#5c3317]">
              ¿Dónde guardar?
            </span>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#2c1a0e] cursor-pointer">
              <input
                type="radio"
                name="weapon-save-scope"
                checked={scope === 'general'}
                onChange={() => setScope('general')}
                className="accent-[#1a5c2a]"
              />
              <span>Mis Propios (Compendio General)</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#2c1a0e] cursor-pointer">
              <input
                type="radio"
                name="weapon-save-scope"
                checked={scope === 'module'}
                onChange={() => setScope('module')}
                className="accent-[#7a1c1c]"
              />
              <span>Carpeta de Módulo</span>
            </label>

            {scope === 'module' && (
              <div className="pl-5 flex flex-col gap-1.5">
                {modules.length > 0 && !creatingNewMod && (
                  <select
                    value={selectedModId}
                    onChange={e => setSelectedModId(e.target.value)}
                    className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
                  >
                    {modules.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.weapons.length} arma{m.weapons.length !== 1 ? 's' : ''})
                      </option>
                    ))}
                  </select>
                )}

                {(creatingNewMod || modules.length === 0) ? (
                  <div className="flex flex-col gap-1">
                    <input
                      type="text"
                      value={newModName}
                      onChange={e => setNewModName(e.target.value)}
                      placeholder="Nombre de la nueva carpeta (ej. Acto 1)"
                      autoFocus
                      className="w-full bg-white border border-[#8b6914]/50 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a5c2a]"
                    />
                    {modules.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setCreatingNewMod(false); setNewModName(''); }}
                        className="self-start text-[11px] font-bold text-[#6b4c2a] hover:underline"
                      >
                        Usar carpeta existente
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setCreatingNewMod(true); setNewModName(''); }}
                    className="self-start inline-flex items-center gap-1 text-[11px] font-bold text-[#1a5c2a] hover:underline pt-0.5"
                  >
                    <i className="ph-bold ph-folder-plus text-xs"></i>
                    Crear nueva carpeta
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-1.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 text-[11px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={scope === 'module' && (creatingNewMod || modules.length === 0) && !newModName.trim()}
              className="px-3.5 py-1 text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] rounded-lg transition-colors"
            >
              Guardar
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

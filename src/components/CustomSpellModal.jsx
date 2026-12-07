import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { saveCustomSpell, deleteCustomSpell } from '../utils/customSpells.js';

const SCHOOLS = [
  'Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento',
  'Evocación', 'Ilusión', 'Nigromancia', 'Transmutación',
];

const SPELL_CLASSES = [
  'Artificiero', 'Bardo', 'Brujo', 'Clérigo', 'Druida',
  'Explorador', 'Hechicero', 'Mago', 'Paladín',
];

const SAVE_OPTIONS = ['', 'FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];

export default function CustomSpellModal({
  initialName = '',
  initialData = null,
  defaultClass = '',
  onSaved,
  onDeleted = null,
  onClose,
}) {
  const isEditing = Boolean(initialName && initialData?.isCustom);

  const [name, setName] = useState(initialName || '');
  const [nameAlt, setNameAlt] = useState(initialData?.nameAlt || '');
  const [level, setLevel] = useState(initialData?.level ?? 1);
  const [school, setSchool] = useState(initialData?.school || 'Conjuración');
  const [castingTime, setCastingTime] = useState(initialData?.castingTime || '1 Acción');
  const [range, setRange] = useState(initialData?.range || '60 pies');
  const [duration, setDuration] = useState(initialData?.duration || 'Instantáneo');
  const [components, setComponents] = useState(initialData?.components || 'V, S');
  const [concentration, setConcentration] = useState(Boolean(initialData?.concentration));
  const [ritual, setRitual] = useState(Boolean(initialData?.ritual));
  const [damage, setDamage] = useState(initialData?.damage || '');
  const [savingThrow, setSavingThrow] = useState(initialData?.savingThrow || '');
  const [attack, setAttack] = useState(initialData?.attack || '');
  const [areaOfEffect, setAreaOfEffect] = useState(initialData?.areaOfEffect || '');
  const [classes, setClasses] = useState(() => {
    if (Array.isArray(initialData?.classes)) return [...initialData.classes];
    return defaultClass && SPELL_CLASSES.includes(defaultClass) ? [defaultClass] : [];
  });
  const [description, setDescription] = useState(initialData?.description || '');
  const [higherLevels, setHigherLevels] = useState(initialData?.higherLevels || '');
  const [error, setError] = useState('');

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

  const toggleClass = (cls) => {
    setClasses(prev => prev.includes(cls) ? prev.filter(c => c !== cls) : [...prev, cls]);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Escribe el nombre del conjuro.');
      return;
    }
    const saved = saveCustomSpell(
      cleanName,
      {
        nameAlt,
        level,
        school,
        castingTime,
        range,
        duration,
        components,
        concentration,
        ritual,
        damage,
        savingThrow,
        attack,
        areaOfEffect,
        classes,
        description,
        higherLevels,
      },
      isEditing ? initialName : null
    );
    if (saved && onSaved) onSaved(saved.name, saved.data);
    onClose();
  };

  const handleDelete = () => {
    if (!isEditing) return;
    if (!window.confirm(`¿Eliminar el conjuro propio "${initialName}" del grimorio?`)) return;
    deleteCustomSpell(initialName);
    if (onDeleted) onDeleted(initialName);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#2c1a0e]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? `Editar conjuro ${initialName}` : 'Crear conjuro propio'}
      onClick={onClose}
    >
      <div
        className="bg-[#f0e6cc] border border-[#4a1c6b] rounded-xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#4a1c6b]/12 border-b border-[#4a1c6b]/30">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-sparkle text-[#4a1c6b] text-lg flex-shrink-0"></i>
            <h3 className="font-cinzel text-[#2c1a0e] text-sm font-black tracking-wide truncate">
              {isEditing ? `Editar Conjuro Propio` : 'Crear Conjuro Propio'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
            aria-label="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 overflow-y-auto custom-scrollbar flex flex-col gap-3">
          {error && (
            <div className="rounded bg-[#7a1c1c]/12 border border-[#7a1c1c]/40 px-2.5 py-1.5 text-xs text-[#7a1c1c] font-semibold">
              {error}
            </div>
          )}

          {/* Name + Alt name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
                Nombre del conjuro *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej. Hambre de Hadar"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
                Nombre en inglés (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej. Hunger of Hadar"
                value={nameAlt}
                onChange={e => setNameAlt(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
          </div>

          {/* Level + School + C / R toggles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Nivel</label>
              <select
                value={level}
                onChange={e => setLevel(parseInt(e.target.value, 10))}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              >
                <option value={0}>Truco (0)</option>
                {[1,2,3,4,5,6,7,8,9].map(lv => (
                  <option key={lv} value={lv}>Nivel {lv}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Escuela</label>
              <select
                value={school}
                onChange={e => setSchool(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              >
                {SCHOOLS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#8b6914]/35 bg-[#faf4e8] cursor-pointer text-xs font-bold text-[#8b6914]">
              <input
                type="checkbox"
                checked={concentration}
                onChange={e => setConcentration(e.target.checked)}
                className="accent-[#8b6914]"
              />
              Concentración
            </label>
            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#1a3a6b]/35 bg-[#faf4e8] cursor-pointer text-xs font-bold text-[#1a3a6b]">
              <input
                type="checkbox"
                checked={ritual}
                onChange={e => setRitual(e.target.checked)}
                className="accent-[#1a3a6b]"
              />
              Ritual
            </label>
          </div>

          {/* Casting time, Range, Duration, Components */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Lanzamiento</label>
              <input
                type="text"
                placeholder="1 Acción"
                value={castingTime}
                onChange={e => setCastingTime(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Alcance</label>
              <input
                type="text"
                placeholder="150 pies"
                value={range}
                onChange={e => setRange(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Duración</label>
              <input
                type="text"
                placeholder="1 Minuto"
                value={duration}
                onChange={e => setDuration(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Componentes</label>
              <input
                type="text"
                placeholder="V, S, M"
                value={components}
                onChange={e => setComponents(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
          </div>

          {/* Damage / Save / Area / Attack */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Daño / Curación</label>
              <input
                type="text"
                placeholder="2d6 Frío"
                value={damage}
                onChange={e => setDamage(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs font-mono text-[#7a1c1c] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Salvación</label>
              <select
                value={savingThrow}
                onChange={e => setSavingThrow(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              >
                <option value="">Ninguna</option>
                {SAVE_OPTIONS.filter(Boolean).map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Área de efecto</label>
              <input
                type="text"
                placeholder="Esfera 20 pies"
                value={areaOfEffect}
                onChange={e => setAreaOfEffect(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">Tirada ataque</label>
              <input
                type="text"
                placeholder="A distancia / CaC"
                value={attack}
                onChange={e => setAttack(e.target.value)}
                className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg px-2 py-1.5 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none"
              />
            </div>
          </div>

          {/* Classes */}
          <div>
            <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
              Clases que pueden usarlo
            </label>
            <div className="flex flex-wrap gap-1">
              {SPELL_CLASSES.map(cls => {
                const active = classes.includes(cls);
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleClass(cls)}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                      active
                        ? 'bg-[#4a1c6b] text-[#f2e0b6] border-[#4a1c6b]'
                        : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#4a1c6b]'
                    }`}
                  >
                    {cls}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
              Descripción
            </label>
            <textarea
              rows={4}
              placeholder="Abres un portal hacia el oscuro vacío entre las estrellas..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg p-2 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none resize-y custom-scrollbar"
            />
          </div>

          {/* Higher levels */}
          <div>
            <label className="text-[10px] uppercase font-bold text-[#6b4c2a] block mb-1">
              En niveles superiores (opcional)
            </label>
            <textarea
              rows={2}
              placeholder="El daño aumenta en 1d6 por cada nivel de espacio por encima..."
              value={higherLevels}
              onChange={e => setHigherLevels(e.target.value)}
              className="w-full bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg p-2 text-xs text-[#2c1a0e] focus:bg-white focus:border-[#4a1c6b] focus:outline-none resize-y custom-scrollbar"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#8b6914]/30">
            <div>
              {isEditing && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7a1c1c] hover:bg-[#7a1c1c]/10 px-2.5 py-1.5 rounded-lg transition-colors"
                >
                  <i className="ph-bold ph-trash text-xs"></i>
                  Eliminar
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#6b4c2a] hover:bg-[#e0ccaa] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#4a1c6b] hover:bg-[#381354] text-[#f2e0b6] text-xs font-bold transition-colors"
              >
                <i className="ph-bold ph-check text-xs"></i>
                {isEditing ? 'Guardar cambios' : 'Guardar conjuro'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

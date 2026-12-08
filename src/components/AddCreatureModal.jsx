import { useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CHARACTER_CLASSES, RACES, BACKGROUNDS, SUBCLASSES, SUBCLASS_SOURCES } from '../constants/index.js';
import MonsterPickerModal from './MonsterPickerModal.jsx';
import { getClassIconUrl, raceIcons } from '../icons/index.js';
const DndBeyondIcon = ({ className = '' }) => (
  <svg viewBox="0 0 100 100" className={`fill-current inline-block flex-shrink-0 ${className}`} aria-hidden="true">
    <path d="m94.742 55.955c-3.5408-3.4335-8.2618-6.0086-14.378-7.7253 2.4678-0.64378 4.721-1.6094 6.7597-2.897 2.1459-1.2876 3.7554-2.5751 5.1502-4.1846 1.3948-1.6094 2.5751-3.2189 3.2189-5.0429 0.85837-1.6094 1.1803-3.2189 1.1803-4.8283v-3.1116c0-3.7554-0.85837-7.2962-2.5751-10.3-1.824-3.1116-4.1846-5.794-7.4034-7.9399-3.2189-2.2532-7.7253-3.8627-12.232-5.1502-4.5064-1.1803-9.5494-1.824-15.021-1.824h-56.438l8.3691 8.691v29.614h-11.373l11.481 14.7v32.404l-8.3691 8.691h59.335c11.159 0 20.815-1.9313 27.575-6.0086 6.7597-4.0773 9.9785-9.8713 9.9785-17.704v-5.3648c-0.10729-4.5065-1.9313-8.5837-5.2575-12.017zm-56.009-35.408h15.129c4.3991 0 7.9399 0.64378 10.622 1.9313 2.7897 1.2876 4.0773 3.7554 4.0773 7.2962v3.1116c0 2.7897-0.96566 4.8283-3.1116 6.4378-2.1459 1.6094-4.8283 2.4678-8.3691 2.4678h-18.348zm33.047 50.322c0 1.9313-0.32189 3.5408-1.1803 4.721-0.85837 1.1803-1.824 2.1459-3.1116 2.897-1.2876 0.64378-2.7897 1.1803-4.5064 1.5022-1.824 0.21459-3.5408 0.32189-5.3648 0.32189h-18.884v-22.747h19.206c3.5408 0 6.6524 0.85837 9.5494 2.4678 2.7897 1.6094 4.1846 3.7554 4.1846 6.4378v4.5065h0.1073z"/>
  </svg>
);

const EMPTY_STATS = { str: '', dex: '', con: '', int: '', wis: '', cha: '' };

const EMPTY_FORM = {
  name: '', type: 'enemy', initiative: '', hp: '', ac: '',
  quantity: '1', legActCount: '3', legResCount: '3',
  template: null, race: '', background: '', characterClass: '', subclass: '',
  level: '1', stats: EMPTY_STATS,
  legendaryActionsText: '', lairActionsText: '',
};

const TYPE_CHIPS = [
  { id: 'player',  label: 'PJ',   icon: 'ph-user',          activeClass: 'active-player'  },
  { id: 'enemy',   label: 'ENE',  icon: 'ph-skull',          activeClass: 'active-enemy'   },
  { id: 'neutral', label: 'PNJ',  icon: 'ph-person-simple',  activeClass: 'active-neutral' },
  { id: 'boss',    label: 'BOSS', icon: 'ph-crown-simple',   activeClass: 'active-boss'    },
];

const STAT_KEYS = [
  { key: 'str', label: 'FUE' },
  { key: 'dex', label: 'DES' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'SAB' },
  { key: 'cha', label: 'CAR' },
];

// D&D Beyond import helpers
const DDB_STAT_ID = { 1: 'str', 2: 'dex', 3: 'con', 4: 'int', 5: 'wis', 6: 'cha' };
const DDB_SUBTYPE = {
  'strength-score': 'str', 'dexterity-score': 'dex', 'constitution-score': 'con',
  'intelligence-score': 'int', 'wisdom-score': 'wis', 'charisma-score': 'cha',
};
const DDB_CLASS_MAP = {
  Artificer: 'Artificiero', Barbarian: 'Bárbaro', Bard: 'Bardo',
  Cleric: 'Clérigo', Druid: 'Druida', Fighter: 'Guerrero',
  Monk: 'Monje', Paladin: 'Paladín', Ranger: 'Explorador',
  Rogue: 'Pícaro', Sorcerer: 'Hechicero', Warlock: 'Brujo', Wizard: 'Mago',
};

function calcDdbStats(char) {
  const base = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const s of (char.stats ?? [])) {
    const key = DDB_STAT_ID[s.id];
    if (key) base[key] = s.value ?? 0;
  }
  // bonusStats are flat per-stat bonuses stored separately from modifiers
  const flatBonus = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const s of (char.bonusStats ?? [])) {
    const key = DDB_STAT_ID[s.id];
    if (key && s.value != null) flatBonus[key] += s.value;
  }
  const bonuses = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  for (const group of Object.values(char.modifiers ?? {})) {
    if (!Array.isArray(group)) continue;
    for (const mod of group) {
      const key = DDB_SUBTYPE[mod.subType];
      if (key && mod.type === 'bonus' && mod.value != null) bonuses[key] += mod.value;
    }
  }
  const result = {};
  for (const key of Object.keys(base)) {
    // overrideStats fully replace base + all bonuses for that stat
    const over = (char.overrideStats ?? []).find(s => DDB_STAT_ID[s.id] === key);
    result[key] = over?.value != null
      ? String(over.value)
      : String(base[key] + bonuses[key] + flatBonus[key]);
  }
  return result;
}

function calcDdbAc(char, stats) {
  const dexMod = Math.floor(((parseInt(stats.dex) || 10) - 10) / 2);
  let armorAc = null;
  let armorType = null; // 1=light, 2=medium, 3=heavy
  let shieldBonus = 0;
  for (const item of (char.inventory ?? [])) {
    if (!item.equipped) continue;
    const def = item.definition;
    if (!def?.armorTypeId) continue;
    if (def.armorTypeId === 4) {
      shieldBonus = 2;
    } else if (def.armorTypeId >= 1 && def.armorTypeId <= 3) {
      armorAc = def.armorClass ?? 0;
      armorType = def.armorTypeId;
    }
  }
  let base;
  if (armorAc == null) {
    base = 10 + dexMod; // unarmored
  } else if (armorType === 1) {
    base = armorAc + dexMod; // light: full dex
  } else if (armorType === 2) {
    base = armorAc + Math.min(dexMod, 2); // medium: max +2 dex
  } else {
    base = armorAc; // heavy: no dex
  }
  return String(base + shieldBonus);
}

function DropdownWithTooltip({ label, icon, value, onChange, options, emptyLabel }) {
  const [tooltipPos, setTooltipPos] = useState(null);
  const selectedOption = options.find(o => o.id === value);

  const handleEnter = useCallback((e) => {
    if (!selectedOption) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltipPos({ x: rect.left, y: rect.top });
  }, [selectedOption]);

  const handleLeave = useCallback(() => setTooltipPos(null), []);

  return (
    <div>
      <p className="form-field-label">
        <i className={`ph-bold ${icon} text-[9px]`}></i>{label}
      </p>
      <div onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
        <select
          value={value}
          onChange={e => onChange(e.target.value)}
          className="input-rune-slot w-full"
        >
          <option value="">{emptyLabel}</option>
          {options.map(o => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </div>
      {tooltipPos && selectedOption && createPortal(
        <div
          className="fixed z-[9999] w-72 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-2 shadow-xl pointer-events-none"
          style={{ left: tooltipPos.x, top: tooltipPos.y - 8, transform: 'translateY(-100%)' }}
        >
          <div className="font-bold mb-0.5">{selectedOption.name}</div>
          <div className="leading-snug opacity-90">{selectedOption.description}</div>
          <div className="absolute top-full left-4 border-4 border-transparent border-t-[#2c1a0e]" />
        </div>,
        document.body
      )}
    </div>
  );
}

export default function AddCreatureModal({ onAddCreature, onClose, initialType = 'enemy', lockType = false }) {
  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, type: initialType }));
  const [showMonsterPicker, setShowMonsterPicker] = useState(false);
  const [ddbId, setDdbId] = useState('');
  const [ddbLoading, setDdbLoading] = useState(false);
  const [ddbStatus, setDdbStatus] = useState(null); // { type: 'ok'|'err', msg }

  const isPlayer = form.type === 'player';

  const handleDdbImport = async () => {
    const id = ddbId.trim();
    if (!id) return;
    setDdbLoading(true);
    setDdbStatus(null);
    try {
      const res = await fetch(`https://www.dndbeyond.com/character/${id}/json`, {
        headers: { Accept: 'application/json' },
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const char = json.data ?? json;

      const stats    = calcDdbStats(char);
      const name     = char.name ?? '';
      const hp       = String(char.overrideHitPoints || char.baseHitPoints || '');
      const ac       = String(char.overrideAc || calcDdbAc(char, stats));
      const clsEn    = char.classes?.[0]?.definition?.name ?? '';
      const level    = String(char.classes?.[0]?.level ?? '1');
      const raceName = (char.race?.fullName ?? char.race?.baseName ?? '').toLowerCase();

      const matchedRace = RACES.find(r =>
        raceName.includes(r.name.toLowerCase()) || r.name.toLowerCase().includes(raceName)
      );
      const clsEs       = DDB_CLASS_MAP[clsEn] ?? clsEn;
      const matchedClass = CHARACTER_CLASSES.find(c => c.toLowerCase() === clsEs.toLowerCase()) ?? '';

      setForm(f => ({ ...f, name, hp, ac, level, stats, characterClass: matchedClass, race: matchedRace?.id ?? '' }));
      setDdbStatus({ type: 'ok', msg: `¡${name} importado! Revisa PV y CA.` });
    } catch (err) {
      const msg = err.name === 'TypeError'
        ? 'Error de red. ¿Es el personaje público?'
        : err.message;
      setDdbStatus({ type: 'err', msg });
    } finally {
      setDdbLoading(false);
    }
  };

  // Compute combined stat bonuses from race + background
  const bonuses = useMemo(() => {
    const zero = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    const race = RACES.find(r => r.id === form.race);
    const bg   = BACKGROUNDS.find(b => b.id === form.background);
    const rb = race?.statBonuses || zero;
    const bb = bg?.statBonuses   || zero;
    return {
      str: rb.str + bb.str,
      dex: rb.dex + bb.dex,
      con: rb.con + bb.con,
      int: rb.int + bb.int,
      wis: rb.wis + bb.wis,
      cha: rb.cha + bb.cha,
    };
  }, [form.race, form.background]);

  const hasBonuses = Object.values(bonuses).some(v => v !== 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isPlayer) {
      onAddCreature(form);
    } else {
      // Apply bonuses to base stats
      const finalStats = {};
      for (const { key } of STAT_KEYS) {
        const base = parseInt(form.stats[key]) || 0;
        finalStats[key] = base > 0 ? String(base + bonuses[key]) : '';
      }
      onAddCreature({ ...form, stats: finalStats });
    }
    setForm({ ...EMPTY_FORM, type: initialType });
    onClose();
  };

  const setFormField = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const setStatField = (key, value) => setForm(f => ({ ...f, stats: { ...f.stats, [key]: value } }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden"
        style={{ maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/60 flex-shrink-0">
          <div className="sidebar-chapter-heading">
            <i className="ph-bold ph-plus-circle text-[#1a5c2a] text-base flex-shrink-0"></i>
            {lockType && initialType === 'player' ? 'Nuevo Personaje Jugador (PJ)' : 'Añadir Entidad'}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Scrollable form body */}
        <div className="overflow-y-auto custom-scrollbar">
          <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-3.5">

            {/* Type selector (hidden when locked to a specific type, e.g. PJ from Módulos) */}
            {!lockType && (
              <div>
                <p className="form-field-label mb-2">
                  <i className="ph-bold ph-tag text-[9px]"></i>Tipo
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {TYPE_CHIPS.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setForm({ ...EMPTY_FORM, type: t.id })}
                      className={`type-chip ${form.type === t.id ? t.activeClass : ''}`}
                    >
                      <i className={`ph-bold ${t.icon} text-base`}></i>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Name */}
            <div>
              <p className="form-field-label">
                <i className="ph-bold ph-pencil-line text-[9px]"></i>Nombre
              </p>
              <input
                type="text"
                placeholder="Nombre de la criatura…"
                required
                value={form.name}
                onChange={e => setFormField('name', e.target.value)}
                className="input-scroll-name"
              />
            </div>

            {/* Ini / PV / CA */}
            <div className={`grid gap-2.5 ${isPlayer ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {[
                !isPlayer && { label: 'Iniciativa', icon: 'ph-lightning', key: 'initiative' },
                { label: 'PV Máx', icon: 'ph-heart',  key: 'hp' },
                { label: 'CA',     icon: 'ph-shield',  key: 'ac' },
              ].filter(Boolean).map(f => (
                <div key={f.key}>
                  <p className="form-field-label">
                    <i className={`ph-bold ${f.icon} text-[9px]`}></i>{f.label}
                  </p>
                  <input
                    type="number" placeholder="0"
                    value={form[f.key]}
                    onChange={e => setFormField(f.key, e.target.value)}
                    className="input-rune-slot"
                  />
                </div>
              ))}
            </div>

            {/* Quantity + boss fields — hidden for players */}
            {!isPlayer && <div className={`grid gap-2.5 ${form.type === 'boss' ? 'grid-cols-3' : 'grid-cols-1'}`}>
              <div>
                <p className="form-field-label">
                  <i className="ph-bold ph-copy text-[9px]"></i>Cantidad
                </p>
                <input
                  type="number" placeholder="1" min="1" max="20"
                  value={form.quantity}
                  onChange={e => setFormField('quantity', e.target.value)}
                  className="input-rune-slot"
                />
              </div>

              {form.type === 'boss' && (
                <>
                  <div>
                    <p className="form-field-label" style={{ color: '#4a1c6b' }}>
                      <i className="ph-bold ph-star text-[9px]"></i>Acc. Leg.
                    </p>
                    <input
                      type="number" placeholder="3" min="1" max="10"
                      value={form.legActCount}
                      onChange={e => setFormField('legActCount', e.target.value)}
                      className="input-rune-slot"
                      style={{ borderColor: 'rgba(74,28,107,0.35)' }}
                    />
                  </div>
                  <div>
                    <p className="form-field-label" style={{ color: '#4a1c6b' }}>
                      <i className="ph-bold ph-shield-check text-[9px]"></i>Res. Leg.
                    </p>
                    <input
                      type="number" placeholder="3" min="1" max="10"
                      value={form.legResCount}
                      onChange={e => setFormField('legResCount', e.target.value)}
                      className="input-rune-slot"
                      style={{ borderColor: 'rgba(74,28,107,0.35)' }}
                    />
                  </div>
                </>
              )}
            </div>}

            {/* ── Boss legendary/lair action text ── */}
            {form.type === 'boss' && (
              <div className="flex flex-col gap-2.5">
                <div>
                  <p className="form-field-label" style={{ color: '#4a1c6b' }}>
                    <i className="ph-bold ph-star text-[9px]"></i>Acciones Legendarias
                  </p>
                  <textarea
                    placeholder="Descripción de acciones legendarias..."
                    value={form.legendaryActionsText}
                    onChange={e => setFormField('legendaryActionsText', e.target.value)}
                    className="input-rune-slot w-full h-16 resize-none text-[10px]"
                    style={{ minHeight: '60px' }}
                  />
                </div>
                <div>
                  <p className="form-field-label" style={{ color: '#4a1c6b' }}>
                    <i className="ph-bold ph-castle-turret text-[9px]"></i>Acciones de Guarida
                  </p>
                  <textarea
                    placeholder="Descripción de acciones de guarida..."
                    value={form.lairActionsText}
                    onChange={e => setFormField('lairActionsText', e.target.value)}
                    className="input-rune-slot w-full h-16 resize-none text-[10px]"
                    style={{ minHeight: '60px' }}
                  />
                </div>
              </div>
            )}

            {/* ── Player-only fields ── */}
            {isPlayer && (
              <>
                {/* D&D Beyond import */}
                <div className="rounded-lg border border-[#8b6914]/40 bg-[#e8d4a8]/40 p-3 flex flex-col gap-2">
                  <p className="form-field-label mb-0">
                    <DndBeyondIcon className="w-[9px] h-[9px]" />
                    Importar desde D&amp;D Beyond
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="ID del personaje (ej. 138533903)"
                      value={ddbId}
                      onChange={e => setDdbId(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleDdbImport())}
                      className="input-rune-slot flex-grow min-w-0"
                    />
                    <button
                      type="button"
                      onClick={handleDdbImport}
                      disabled={ddbLoading || !ddbId.trim()}
                      className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1a3a6b] text-white text-xs font-semibold hover:bg-[#1a3a6b]/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {ddbLoading
                        ? <i className="ph-bold ph-circle-notch animate-spin text-sm"></i>
                        : <DndBeyondIcon className="w-[14px] h-[14px]" />
                      }
                    </button>
                  </div>
                  {ddbStatus && (
                    <p className={`text-[10px] leading-snug ${ddbStatus.type === 'ok' ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                      {ddbStatus.type === 'ok'
                        ? <><i className="ph-bold ph-check-circle"></i> {ddbStatus.msg}</>
                        : <><i className="ph-bold ph-warning-circle"></i> {ddbStatus.msg}</>
                      }
                    </p>
                  )}
                </div>

                <hr className="border-[#8b6914]/20" />

                {/* Class + Level */}
                <div className="flex flex-col gap-1.5">
                  <p className="form-field-label">
                    <i className="ph-bold ph-graduation-cap text-[9px]"></i>Clase
                  </p>
                  <div className="grid grid-cols-7 gap-1">
                    {/* "None" chip */}
                    <button
                      type="button"
                      onClick={() => setForm(f => ({ ...f, characterClass: '', subclass: '' }))}
                      title="Sin clase"
                      className={`flex flex-col items-center gap-0.5 p-1 rounded border transition-all text-[8px] font-bold ${
                        !form.characterClass
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-inner'
                          : 'bg-[#e8d4a8]/60 text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#d4c090] hover:border-[#8b6914]'
                      }`}
                    >
                      <i className="ph-bold ph-minus text-sm"></i>
                      <span>Ninguna</span>
                    </button>
                    {CHARACTER_CLASSES.map(cls => {
                      const iconUrl = getClassIconUrl(cls);
                      const isActive = form.characterClass === cls;
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, characterClass: cls, subclass: '' }))}
                          title={cls}
                          className={`flex flex-col items-center gap-0.5 p-1 rounded border transition-all text-[8px] font-bold ${
                            isActive
                              ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-inner'
                              : 'bg-[#e8d4a8]/60 text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#d4c090] hover:border-[#8b6914]'
                          }`}
                        >
                          {iconUrl ? (
                            <img
                              src={iconUrl}
                              alt={cls}
                              className="w-5 h-5"
                              style={{ filter: isActive
                                ? 'brightness(10) saturate(0)'
                                : 'brightness(0.25) sepia(1) hue-rotate(-10deg) saturate(3)' }}
                            />
                          ) : (
                            <i className="ph-bold ph-shield-star text-sm"></i>
                          )}
                          <span className="truncate w-full text-center leading-tight" style={{ fontSize: '7px' }}>{cls}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Subclass — only when a class is selected */}
                {form.characterClass && SUBCLASSES[form.characterClass] && (
                  <div className="flex flex-col gap-1.5">
                    <p className="form-field-label">
                      <i className="ph-bold ph-sparkle text-[9px]"></i>Subclase
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {/* "None" chip */}
                      <button
                        type="button"
                        onClick={() => setFormField('subclass', '')}
                        title="Sin subclase"
                        className={`flex items-center gap-1 px-2 py-1 rounded border transition-all text-[9px] font-bold ${
                          !form.subclass
                            ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-inner'
                            : 'bg-[#e8d4a8]/60 text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#d4c090] hover:border-[#8b6914]'
                        }`}
                      >
                        <i className="ph-bold ph-minus text-[10px]"></i>
                        Ninguna
                      </button>
                      {SUBCLASSES[form.characterClass].map(sub => {
                        const source = SUBCLASS_SOURCES[form.characterClass]?.[sub];
                        const isActive = form.subclass === sub;
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => setFormField('subclass', sub)}
                            title={source ? `${sub} (${source})` : sub}
                            className={`flex items-center gap-1 px-2 py-1 rounded border transition-all text-[9px] font-bold ${
                              isActive
                                ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-inner'
                                : 'bg-[#e8d4a8]/60 text-[#6b4c2a] border-[#8b6914]/30 hover:bg-[#d4c090] hover:border-[#8b6914]'
                            }`}
                          >
                            {sub}
                            {source && (
                              <span className={`text-[7px] opacity-60 ${isActive ? 'text-[#f2e0b6]' : 'text-[#8b6914]'}`}>
                                {source}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Level */}
                <div className="w-24">
                  <p className="form-field-label">
                    <i className="ph-bold ph-number-circle-one text-[9px]"></i>Nivel
                  </p>
                  <input
                    type="number" placeholder="1" min="1" max="20"
                    value={form.level}
                    onChange={e => setFormField('level', e.target.value)}
                    className="input-rune-slot"
                  />
                </div>

                {/* Race + Background */}
                <div className="grid grid-cols-2 gap-2.5">
                  <DropdownWithTooltip
                    label="Raza"
                    icon="ph-person"
                    value={form.race}
                    onChange={v => setFormField('race', v)}
                    options={RACES}
                    emptyLabel="— Raza —"
                  />
                  <DropdownWithTooltip
                    label="Trasfondo"
                    icon="ph-scroll"
                    value={form.background}
                    onChange={v => setFormField('background', v)}
                    options={BACKGROUNDS}
                    emptyLabel="— Trasfondo —"
                  />
                </div>

                {/* Stats grid */}
                <div>
                  <p className="form-field-label mb-1.5">
                    <i className="ph-bold ph-barbell text-[9px]"></i>Características base
                  </p>
                  <div className="grid grid-cols-6 gap-1.5">
                    {STAT_KEYS.map(({ key, label }) => {
                      const base    = parseInt(form.stats[key]) || 0;
                      const bonus   = bonuses[key];
                      const total   = base + bonus;
                      const showSum = base > 0 && hasBonuses;
                      return (
                        <div key={key} className="flex flex-col items-center gap-0.5">
                          <span className="text-[9px] font-bold text-[#6b4c2a] uppercase">{label}</span>
                          <input
                            type="number" placeholder="—" min="1" max="30"
                            value={form.stats[key]}
                            onChange={e => setStatField(key, e.target.value)}
                            className="input-rune-slot text-center w-full px-0"
                            style={{ textAlign: 'center' }}
                          />
                          {showSum ? (
                            <div className="flex flex-col items-center leading-none">
                              {bonus !== 0 && (
                                <span className={`text-[9px] font-semibold ${bonus > 0 ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                                  {bonus > 0 ? `+${bonus}` : bonus}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-[#2c1a0e] border-t border-[#8b6914]/40 w-full text-center mt-0.5 pt-0.5">
                                {total}
                              </span>
                            </div>
                          ) : bonus !== 0 ? (
                            <span className={`text-[9px] font-semibold ${bonus > 0 ? 'text-[#1a5c2a]' : 'text-[#7a1c1c]'}`}>
                              {bonus > 0 ? `+${bonus}` : bonus}
                            </span>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  {hasBonuses && (
                    <p className="text-[9px] text-[#6b4c2a] italic mt-1">
                      Los bonos de raza y trasfondo se añaden automáticamente al confirmar.
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Load monster — hidden for players */}
            {!isPlayer && (
              <button
                type="button"
                onClick={() => setShowMonsterPicker(true)}
                className="btn-grimoire mt-0.5"
              >
                <i className="ph-bold ph-book-open-text text-base"></i>
                Cargar Monstruo
              </button>
            )}

            {/* Submit */}
            <button type="submit" className="btn-cta-add mt-0.5">
              <span className="btn-cta-add-shimmer" aria-hidden="true" />
              <i className="ph-bold ph-sword text-sm"></i>
              Añadir al Combate
            </button>

          </form>
        </div>

        {showMonsterPicker && (
          <MonsterPickerModal
            onSelect={m => {
              onAddCreature({
                ...form,
                name:        m.name,
                type:        m.type,
                hp:          String(m.hp),
                ac:          String(m.ac),
                legActCount: String(m.legActCount || 3),
                legResCount: String(m.legResCount || 3),
                template:    m,
              });
              setForm(EMPTY_FORM);
              onClose();
            }}
            onClose={() => setShowMonsterPicker(false)}
          />
        )}
      </div>
    </div>
  );
}

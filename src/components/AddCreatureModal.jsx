import { useState, useCallback, useMemo, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { CHARACTER_CLASSES, RACES, BACKGROUNDS, SUBCLASSES, SUBCLASS_SOURCES } from '../constants/index.js';
import TokenAvatar from './TokenAvatar.jsx';
import { getEntryKind } from '../utils/combatActions.js';
import { getClassIconUrl } from '../icons/index.js';

const MonsterPickerModal = lazy(() => import('./MonsterPickerModal.jsx'));
const SpellPickerModal   = lazy(() => import('./SpellPickerModal.jsx'));
const TokenEditorModal   = lazy(() => import('./TokenEditorModal.jsx'));
const DndBeyondIcon = ({ className = '' }) => (
  <svg viewBox="0 0 100 100" className={`fill-current inline-block flex-shrink-0 ${className}`} aria-hidden="true">
    <path d="m94.742 55.955c-3.5408-3.4335-8.2618-6.0086-14.378-7.7253 2.4678-0.64378 4.721-1.6094 6.7597-2.897 2.1459-1.2876 3.7554-2.5751 5.1502-4.1846 1.3948-1.6094 2.5751-3.2189 3.2189-5.0429 0.85837-1.6094 1.1803-3.2189 1.1803-4.8283v-3.1116c0-3.7554-0.85837-7.2962-2.5751-10.3-1.824-3.1116-4.1846-5.794-7.4034-7.9399-3.2189-2.2532-7.7253-3.8627-12.232-5.1502-4.5064-1.1803-9.5494-1.824-15.021-1.824h-56.438l8.3691 8.691v29.614h-11.373l11.481 14.7v32.404l-8.3691 8.691h59.335c11.159 0 20.815-1.9313 27.575-6.0086 6.7597-4.0773 9.9785-9.8713 9.9785-17.704v-5.3648c-0.10729-4.5065-1.9313-8.5837-5.2575-12.017zm-56.009-35.408h15.129c4.3991 0 7.9399 0.64378 10.622 1.9313 2.7897 1.2876 4.0773 3.7554 4.0773 7.2962v3.1116c0 2.7897-0.96566 4.8283-3.1116 6.4378-2.1459 1.6094-4.8283 2.4678-8.3691 2.4678h-18.348zm33.047 50.322c0 1.9313-0.32189 3.5408-1.1803 4.721-0.85837 1.1803-1.824 2.1459-3.1116 2.897-1.2876 0.64378-2.7897 1.1803-4.5064 1.5022-1.824 0.21459-3.5408 0.32189-5.3648 0.32189h-18.884v-22.747h19.206c3.5408 0 6.6524 0.85837 9.5494 2.4678 2.7897 1.6094 4.1846 3.7554 4.1846 6.4378v4.5065h0.1073z"/>
  </svg>
);

const EMPTY_STATS = { str: '', dex: '', con: '', int: '', wis: '', cha: '' };

const MONSTER_TYPE_OPTIONS = [
  { key: '',            label: 'Sin tipo' },
  { key: 'aberration',  label: 'Aberración' },
  { key: 'beast',       label: 'Bestia' },
  { key: 'celestial',   label: 'Celestial' },
  { key: 'construct',   label: 'Constructo' },
  { key: 'dragon',      label: 'Dragón' },
  { key: 'elemental',   label: 'Elemental' },
  { key: 'fae',         label: 'Hada' },
  { key: 'fiend',       label: 'Demonio' },
  { key: 'giant',       label: 'Gigante' },
  { key: 'humanoid',    label: 'Humanoide' },
  { key: 'monstrosity', label: 'Monstruo' },
  { key: 'ooze',        label: 'Cieno' },
  { key: 'plant',       label: 'Planta' },
  { key: 'undead',      label: 'No-muerto' },
];

const EMPTY_FORM = {
  name: '', type: 'enemy', initiative: '', hp: '', ac: '',
  speed: '30', cr: '', monsterType: '',
  quantity: '1', grouped: true, legActCount: '3', legResCount: '3',
  template: null, race: '', background: '', characterClass: '', subclass: '',
  level: '1', stats: EMPTY_STATS,
  weapons: [],
  spells: [],
  spellcastingAbility: '',
  actionDescription: '',
  legendaryActionsText: '', lairActionsText: '',
  token: '', tokenFrame: 'auto', tokenMode: 'circle',
  customMechanics: [],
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
  const [showSpellPicker, setShowSpellPicker] = useState(false);
  const [showTokenEditor, setShowTokenEditor] = useState(false);
  const [showAdvancedMonster, setShowAdvancedMonster] = useState(false);
  const [ddbId, setDdbId] = useState('');
  const [ddbLoading, setDdbLoading] = useState(false);
  const [ddbStatus, setDdbStatus] = useState(null); // { type: 'ok'|'err', msg }
  const [ddbImported, setDdbImported] = useState(false);
  const [npcClassOpen, setNpcClassOpen] = useState(false);

  const isPlayer = form.type === 'player';

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !showMonsterPicker && !showSpellPicker && !showTokenEditor) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, showMonsterPicker, showSpellPicker, showTokenEditor]);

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
      setDdbImported(true);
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
    if (!isPlayer || ddbImported) {
      onAddCreature(form);
    } else {
      // Apply race/background bonuses to base stats (only when not already computed by D&D Beyond)
      const finalStats = {};
      for (const { key } of STAT_KEYS) {
        const base = parseInt(form.stats[key], 10) || 0;
        finalStats[key] = base > 0 ? String(base + bonuses[key]) : '';
      }
      onAddCreature({ ...form, stats: finalStats });
    }
    setForm({ ...EMPTY_FORM, type: initialType });
    setDdbImported(false);
    onClose();
  };

  const setFormField = (key, value) => {
    if (key === 'race' || key === 'background') setDdbImported(false);
    setForm(f => ({ ...f, [key]: value }));
  };
  const setStatField = (key, value) => {
    setDdbImported(false);
    setForm(f => ({ ...f, stats: { ...f.stats, [key]: value } }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Añadir Entidad"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden"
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
                      onClick={() => {
                        setDdbImported(false);
                        setForm(f => ({
                          ...EMPTY_FORM,
                          type: t.id,
                          name: f.name,
                          hp: f.hp,
                          ac: f.ac,
                          initiative: f.initiative,
                          speed: f.speed,
                          cr: f.cr,
                          monsterType: f.monsterType,
                          stats: f.stats,
                          weapons: f.weapons,
                          spells: f.spells,
                          spellcastingAbility: f.spellcastingAbility,
                          actionDescription: f.actionDescription,
                          legendaryActionsText: f.legendaryActionsText,
                          lairActionsText: f.lairActionsText,
                          characterClass: f.characterClass,
                          subclass: f.subclass,
                          level: f.level,
                          race: f.race,
                          background: f.background,
                          token: f.token,
                          tokenFrame: f.tokenFrame,
                          tokenMode: f.tokenMode,
                          template: t.id === 'player' ? null : f.template,
                        }));
                      }}
                      className={`type-chip ${form.type === t.id ? t.activeClass : ''}`}
                    >
                      <i className={`ph-bold ${t.icon} text-base`}></i>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Name + Optional Token */}
            <div className="flex items-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowTokenEditor(true)}
                title={form.token ? 'Editar peana / retrato' : 'Añadir peana / retrato'}
                className="flex-shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#8b6914]"
              >
                {form.token ? (
                  <TokenAvatar
                    token={form.token}
                    tokenFrame={form.tokenFrame || 'auto'}
                    tokenMode={form.tokenMode || 'circle'}
                    creatureType={form.type}
                    name={form.name}
                    size="md"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#faf4e8]/90 border-2 border-dashed border-[#8b6914]/45 hover:border-[#8b6914] flex flex-col items-center justify-center text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
                    <i className="ph-bold ph-camera-plus text-sm"></i>
                  </div>
                )}
              </button>
              <div className="flex-1 min-w-0">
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
            </div>

            {/* Ini / PV / CA */}
            <div className={`grid gap-2.5 ${isPlayer ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {[
                !isPlayer && { label: 'Iniciativa', icon: 'ph-lightning', key: 'initiative', placeholder: 'Auto', title: 'Vacío = autolanza 1d20 + DES' },
                { label: 'PV Máx', icon: 'ph-heart',  key: 'hp', placeholder: '0' },
                { label: 'CA',     icon: 'ph-shield',  key: 'ac', placeholder: '0' },
              ].filter(Boolean).map(f => (
                <div key={f.key}>
                  <p className="form-field-label">
                    <i className={`ph-bold ${f.icon} text-[9px]`}></i>{f.label}
                  </p>
                  <input
                    type="number"
                    placeholder={f.placeholder}
                    title={f.title}
                    value={form[f.key]}
                    onChange={e => setFormField(f.key, e.target.value)}
                    className="input-rune-slot"
                  />
                </div>
              ))}
            </div>

            {/* Quantity + boss fields — hidden for players */}
            {!isPlayer && (
              <div className="flex flex-col gap-2">
                {form.template && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#1a5c2a]/12 border border-[#1a5c2a]/35 text-[#1a5c2a] text-xs font-semibold">
                    <span className="flex items-center gap-1.5 truncate">
                      <i className="ph-bold ph-check-circle text-sm flex-shrink-0"></i>
                      <span className="truncate">Bestiario: {form.template.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormField('template', null)}
                      className="text-[10px] underline hover:opacity-75 flex-shrink-0"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <div className={`grid gap-2.5 ${form.type === 'boss' ? 'grid-cols-3' : 'grid-cols-1'}`}>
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
                </div>

                {(parseInt(form.quantity, 10) || 1) > 1 && (
                  <label className="flex items-center gap-2 px-2.5 py-2 rounded-lg bg-[#e8d4a8]/60 border border-[#8b6914]/35 cursor-pointer hover:bg-[#e8d4a8] transition-colors">
                    <input
                      type="checkbox"
                      checked={Boolean(form.grouped)}
                      onChange={e => setFormField('grouped', e.target.checked)}
                      className="accent-[#7a1c1c] w-4 h-4 rounded cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#2c1a0e] leading-tight">
                        Agrupar con iniciativa compartida
                      </div>
                      <div className="text-[10px] text-[#6b4c2a] leading-tight">
                        Actúan juntos en un solo turno ({form.name || 'Enemigo'} 1, 2, …)
                      </div>
                    </div>
                  </label>
                )}

                {/* Collapsible full monster sheet editor (auto-opened when loaded from compendium/folder) */}
                <div className="rounded-lg border border-[#8b6914]/35 bg-[#faf4e8]/65 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedMonster(v => !v)}
                    className="w-full flex items-center justify-between px-3 py-2 bg-[#e8d4a8]/55 hover:bg-[#e8d4a8] text-xs font-cinzel font-bold text-[#5c3317] transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <i className={`ph-bold ${showAdvancedMonster ? 'ph-caret-down' : 'ph-caret-right'} text-xs`}></i>
                      Datos, Atributos, Ataques y Magia
                      {form.weapons.length > 0 && (
                        <span className="text-[10px] font-sans font-bold px-1.5 py-0 rounded-full bg-[#faf4e8] border border-[#8b6914]/35 text-[#6b4c2a]">
                          {form.weapons.length} atq
                        </span>
                      )}
                      {(form.spells?.length || 0) > 0 && (
                        <span className="text-[10px] font-sans font-bold px-1.5 py-0 rounded-full bg-[#4a1c6b]/12 border border-[#4a1c6b]/35 text-[#4a1c6b]">
                          {form.spells.length} conj
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] font-sans font-semibold text-[#8b6914]">
                      {showAdvancedMonster ? 'Ocultar' : 'Editar antes de añadir'}
                    </span>
                  </button>

                  {showAdvancedMonster && (
                    <div className="p-3 flex flex-col gap-3">
                      {/* Monster Type / CR / Speed */}
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <p className="form-field-label">Tipo</p>
                          <select
                            value={form.monsterType || ''}
                            onChange={e => setFormField('monsterType', e.target.value)}
                            className="input-rune-slot w-full text-xs"
                          >
                            {MONSTER_TYPE_OPTIONS.map(opt => (
                              <option key={opt.key} value={opt.key}>{opt.label}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <p className="form-field-label">CR</p>
                          <input
                            type="text"
                            placeholder="1/4"
                            value={form.cr || ''}
                            onChange={e => setFormField('cr', e.target.value)}
                            className="input-rune-slot"
                          />
                        </div>
                        <div>
                          <p className="form-field-label">Velocidad (pies)</p>
                          <input
                            type="number"
                            placeholder="30"
                            min="0"
                            value={form.speed ?? '30'}
                            onChange={e => setFormField('speed', e.target.value)}
                            className="input-rune-slot"
                          />
                        </div>
                      </div>

                      {/* 6 Stats */}
                      <div>
                        <p className="form-field-label mb-1">
                          <i className="ph-bold ph-barbell text-[9px]"></i>Características
                        </p>
                        <div className="grid grid-cols-6 gap-1.5">
                          {STAT_KEYS.map(({ key, label }) => {
                            const v = parseInt(form.stats?.[key], 10);
                            const mod = Number.isNaN(v) ? null : Math.floor((v - 10) / 2);
                            return (
                              <div key={key} className="flex flex-col items-center gap-0.5">
                                <span className="text-[9px] font-bold text-[#6b4c2a] uppercase">{label}</span>
                                <input
                                  type="number"
                                  placeholder="10"
                                  min="1"
                                  max="30"
                                  value={form.stats?.[key] ?? ''}
                                  onChange={e => setStatField(key, e.target.value)}
                                  className="input-rune-slot text-center w-full px-0"
                                  style={{ textAlign: 'center' }}
                                />
                                {mod !== null && (
                                  <span className="text-[9px] font-mono font-bold text-[#5c3317]">
                                    {mod >= 0 ? `+${mod}` : mod}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Editable Attacks & Weapons */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="form-field-label mb-0">
                            <i className="ph-bold ph-sword text-[9px]"></i>Armas y Ataques / Acciones
                          </p>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setForm(f => ({
                                ...f,
                                weapons: [...(f.weapons || []), { kind: 'attack', name: '', hit: '', saveDc: '', recharge: '', range: '', dmg: '', description: '' }],
                              }))}
                              className="text-[10px] font-bold text-[#7a1c1c] hover:underline inline-flex items-center gap-0.5"
                            >
                              <i className="ph-bold ph-plus text-[10px]"></i>
                              Ataque / Acción
                            </button>
                            <button
                              type="button"
                              onClick={() => setForm(f => ({
                                ...f,
                                weapons: [...(f.weapons || []), { kind: 'weapon', name: '', hit: '', dmg: '', range: '', description: '' }],
                              }))}
                              className="text-[10px] font-bold text-[#7a3c10] hover:underline inline-flex items-center gap-0.5"
                            >
                              <i className="ph-bold ph-sword text-[10px]"></i>
                              Arma
                            </button>
                          </div>
                        </div>

                        {(form.weapons || []).length === 0 ? (
                          <p className="text-[10px] text-[#8a6d50] italic">Sin armas ni ataques cargados todavía.</p>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            {(form.weapons || []).map((w, idx) => {
                              const kind = getEntryKind(w, form.type);
                              const isAtk = kind === 'attack';
                              return (
                              <div key={idx} className={`bg-[#f0e6cc]/80 border border-[#8b6914]/30 border-l-2 ${isAtk ? 'border-l-[#7a1c1c]' : 'border-l-[#7a3c10]'} rounded p-1.5 flex flex-col gap-1`}>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setForm(f => ({
                                      ...f,
                                      weapons: f.weapons.map((item, i) => i === idx ? { ...item, kind: isAtk ? 'weapon' : 'attack' } : item),
                                    }))}
                                    title="Clic para cambiar entre Ataque/Acción y Arma"
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 transition-colors ${
                                      isAtk
                                        ? 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
                                        : 'bg-[#7a3c10]/12 text-[#7a3c10] border-[#7a3c10]/35'
                                    }`}
                                  >
                                    {isAtk ? 'Ataque' : 'Arma'}
                                  </button>
                                  <input
                                    type="text"
                                    placeholder={isAtk ? 'Nombre (ej. Mordisco, Aliento)' : 'Nombre (ej. Cimitarra)'}
                                    value={w.name || ''}
                                    onChange={e => setForm(f => ({
                                      ...f,
                                      weapons: f.weapons.map((item, i) => i === idx ? { ...item, name: e.target.value } : item),
                                    }))}
                                    className="flex-1 min-w-0 bg-[#faf4e8] border border-[#8b6914]/35 rounded px-1.5 py-0.5 text-xs font-semibold text-[#2c1a0e] focus:outline-none focus:bg-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="+Atq"
                                    title="Bono de ataque"
                                    value={w.hit || ''}
                                    onChange={e => setForm(f => ({
                                      ...f,
                                      weapons: f.weapons.map((item, i) => i === idx ? { ...item, hit: e.target.value } : item),
                                    }))}
                                    className="w-11 text-center bg-[#faf4e8] border border-[#8b6914]/35 rounded px-1 py-0.5 text-xs font-mono text-[#2c1a0e] focus:outline-none focus:bg-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="1d6+2"
                                    title="Fórmula de daño"
                                    value={w.dmg || ''}
                                    onChange={e => setForm(f => ({
                                      ...f,
                                      weapons: f.weapons.map((item, i) => i === idx ? { ...item, dmg: e.target.value } : item),
                                    }))}
                                    className="w-24 bg-[#faf4e8] border border-[#8b6914]/35 rounded px-1.5 py-0.5 text-xs font-mono text-[#2c1a0e] focus:outline-none focus:bg-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setForm(f => ({
                                      ...f,
                                      weapons: f.weapons.filter((_, i) => i !== idx),
                                    }))}
                                    title="Quitar"
                                    className="text-[#7a1c1c]/60 hover:text-[#7a1c1c] p-0.5"
                                  >
                                    <i className="ph-bold ph-x text-xs"></i>
                                  </button>
                                </div>
                                {isAtk && (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      placeholder="CD (ej. CD 14 DES)"
                                      value={w.saveDc || ''}
                                      onChange={e => setForm(f => ({
                                        ...f,
                                        weapons: f.weapons.map((item, i) => i === idx ? { ...item, saveDc: e.target.value } : item),
                                      }))}
                                      className="w-28 bg-[#faf4e8] border border-[#4a1c6b]/30 rounded px-1.5 py-0.5 text-[10px] text-[#4a1c6b] font-semibold focus:outline-none focus:bg-white"
                                    />
                                    <input
                                      type="text"
                                      placeholder="Recarga (5-6)"
                                      value={w.recharge || ''}
                                      onChange={e => setForm(f => ({
                                        ...f,
                                        weapons: f.weapons.map((item, i) => i === idx ? { ...item, recharge: e.target.value } : item),
                                      }))}
                                      className="w-24 bg-[#faf4e8] border border-[#8b6914]/30 rounded px-1.5 py-0.5 text-[10px] text-[#5c3317] focus:outline-none focus:bg-white"
                                    />
                                    <input
                                      type="text"
                                      placeholder="Alcance / Área"
                                      value={w.range || ''}
                                      onChange={e => setForm(f => ({
                                        ...f,
                                        weapons: f.weapons.map((item, i) => i === idx ? { ...item, range: e.target.value } : item),
                                      }))}
                                      className="flex-1 min-w-0 bg-[#faf4e8] border border-[#1a5c8b]/30 rounded px-1.5 py-0.5 text-[10px] text-[#1a5c8b] focus:outline-none focus:bg-white"
                                    />
                                  </div>
                                )}
                                <input
                                  type="text"
                                  placeholder="Descripción / efecto adicional (opcional)"
                                  value={w.description || ''}
                                  onChange={e => setForm(f => ({
                                    ...f,
                                    weapons: f.weapons.map((item, i) => i === idx ? { ...item, description: e.target.value } : item),
                                  }))}
                                  className="w-full bg-[#faf4e8]/70 border border-[#8b6914]/20 rounded px-1.5 py-0.5 text-[10px] text-[#5c3317] focus:outline-none focus:bg-white"
                                />
                              </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Editable Spells */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <p className="form-field-label mb-0" style={{ color: '#4a1c6b' }}>
                            <i className="ph-bold ph-magic-wand text-[9px]"></i>Hechizos
                          </p>
                          <div className="flex items-center gap-2">
                            <select
                              value={form.spellcastingAbility || ''}
                              onChange={e => setFormField('spellcastingAbility', e.target.value)}
                              title="Característica de lanzamiento de conjuros"
                              className="bg-[#faf4e8] border border-[#4a1c6b]/35 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#4a1c6b] focus:outline-none"
                            >
                              <option value="">Aptitud: —</option>
                              <option value="int">Aptitud: INT</option>
                              <option value="wis">Aptitud: SAB</option>
                              <option value="cha">Aptitud: CAR</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => setShowSpellPicker(true)}
                              className="text-[10px] font-bold text-[#4a1c6b] hover:underline inline-flex items-center gap-0.5"
                            >
                              <i className="ph-bold ph-plus text-[10px]"></i>
                              Añadir hechizo
                            </button>
                          </div>
                        </div>

                        {(form.spells || []).length === 0 ? (
                          <p className="text-[10px] text-[#8a6d50] italic">Sin hechizos cargados.</p>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {(form.spells || []).map(sp => (
                              <span
                                key={sp}
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#4a1c6b]/12 text-[#4a1c6b] border border-[#4a1c6b]/30"
                              >
                                <i className="ph-bold ph-sparkle text-[9px]"></i>
                                {sp}
                                <button
                                  type="button"
                                  onClick={() => setForm(f => ({
                                    ...f,
                                    spells: (f.spells || []).filter(s => s !== sp),
                                  }))}
                                  title={`Quitar ${sp}`}
                                  className="hover:text-[#7a1c1c] ml-0.5"
                                >
                                  <i className="ph-bold ph-x text-[9px]"></i>
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Special actions / notes */}
                      <div>
                        <p className="form-field-label">
                          <i className="ph-bold ph-scroll text-[9px]"></i>Rasgos / Acciones especiales
                        </p>
                        <textarea
                          placeholder="Ataque múltiple, habilidades especiales, notas..."
                          value={form.actionDescription || ''}
                          onChange={e => setFormField('actionDescription', e.target.value)}
                          className="input-rune-slot w-full h-14 resize-none text-xs"
                          style={{ minHeight: '52px' }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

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
              </>
            )}

            {/* ── Class / Subclass / Level / Race / Background (for ALL types: PJ, Enemigo, PNJ, Jefe) ── */}
            {!isPlayer && (
              <button
                type="button"
                onClick={() => setNpcClassOpen(o => !o)}
                className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg border border-[#8b6914]/35 bg-[#e8d4a8]/45 hover:bg-[#e8d4a8]/75 text-[11px] font-bold text-[#5c3317] transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <i className="ph-bold ph-graduation-cap text-xs text-[#8b6914]"></i>
                  Clase, subclase y nivel (opcional)
                  {form.characterClass && (
                    <span className="text-[10px] px-1.5 py-0 rounded-full bg-[#1a3a6b]/15 text-[#1a3a6b]">
                      {form.characterClass}{form.subclass ? ` · ${form.subclass}` : ''} Nv. {form.level || 1}
                    </span>
                  )}
                </span>
                <i className={`ph-bold ${npcClassOpen || form.characterClass ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#8b6914]`}></i>
              </button>
            )}

            {(isPlayer || npcClassOpen || Boolean(form.characterClass)) && (
              <>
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
                              className={`w-5 h-5 ${isActive ? '' : 'svg-ink'}`}
                              style={isActive ? { filter: 'brightness(10) saturate(0)' } : undefined}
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
              </>
            )}

            {/* ── Player-only base stats & initial spells ── */}
            {isPlayer && (
              <>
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

                {/* Initial Spells for PCs */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="form-field-label mb-0" style={{ color: '#4a1c6b' }}>
                      <i className="ph-bold ph-magic-wand text-[9px]"></i>Hechizos iniciales (opcional)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSpellPicker(true)}
                      className="text-[10px] font-bold text-[#4a1c6b] hover:underline inline-flex items-center gap-0.5"
                    >
                      <i className="ph-bold ph-plus text-[10px]"></i>
                      Añadir hechizo
                    </button>
                  </div>
                  {(form.spells || []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {(form.spells || []).map(sp => (
                        <span
                          key={sp}
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#4a1c6b]/12 text-[#4a1c6b] border border-[#4a1c6b]/30"
                        >
                          <i className="ph-bold ph-sparkle text-[9px]"></i>
                          {sp}
                          <button
                            type="button"
                            onClick={() => setForm(f => ({
                              ...f,
                              spells: (f.spells || []).filter(s => s !== sp),
                            }))}
                            title={`Quitar ${sp}`}
                            className="hover:text-[#7a1c1c] ml-0.5"
                          >
                            <i className="ph-bold ph-x text-[9px]"></i>
                          </button>
                        </span>
                      ))}
                    </div>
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
          <Suspense fallback={null}>
            <MonsterPickerModal
              onSelect={m => {
                const loadedStats = m.stats
                  ? {
                      str: String(m.stats.str ?? ''),
                      dex: String(m.stats.dex ?? ''),
                      con: String(m.stats.con ?? ''),
                      int: String(m.stats.int ?? ''),
                      wis: String(m.stats.wis ?? ''),
                      cha: String(m.stats.cha ?? ''),
                    }
                  : { ...EMPTY_STATS };
                const loadedWeapons = Array.isArray(m.weapons)
                  ? m.weapons.map(w => ({ ...w }))
                  : [];
                setForm(f => ({
                  ...f,
                  name:                 m.name || '',
                  type:                 m.type || 'enemy',
                  hp:                   String(m.hp ?? ''),
                  ac:                   String(m.ac ?? ''),
                  speed:                String(m.speed ?? 30),
                  cr:                   m.cr ? String(m.cr) : '',
                  monsterType:          m.monsterType || '',
                  stats:                loadedStats,
                  weapons:              loadedWeapons,
                  spells:               Array.isArray(m.spells) ? [...m.spells] : [],
                  spellcastingAbility:  m.spellcastingAbility || '',
                  actionDescription:    m.actionDescription || '',
                  legendaryActionsText: m.legendaryActionsText || '',
                  lairActionsText:      m.lairActionsText || '',
                  legActCount:          String(m.legActCount || 3),
                  legResCount:          String(m.legResCount || 3),
                  token:                m.token || '',
                  tokenFrame:           m.tokenFrame || 'auto',
                  tokenMode:            m.tokenMode || 'circle',
                  customMechanics:      Array.isArray(m.customMechanics) ? m.customMechanics.map(x => ({ ...x })) : [],
                  template:             m,
                }));
                setShowAdvancedMonster(true);
                setShowMonsterPicker(false);
              }}
              onClose={() => setShowMonsterPicker(false)}
            />
          </Suspense>
        )}
        {showSpellPicker && (
          <Suspense fallback={null}>
            <SpellPickerModal
              addedSpells={form.spells || []}
              defaultClass={form.characterClass || ''}
              onAddMany={names => {
                setForm(f => {
                  const cur = f.spells || [];
                  const toAdd = names.filter(n => !cur.includes(n));
                  return { ...f, spells: [...cur, ...toAdd] };
                });
                setShowSpellPicker(false);
              }}
              onClose={() => setShowSpellPicker(false)}
            />
          </Suspense>
        )}
        {showTokenEditor && (
          <Suspense fallback={null}>
            <TokenEditorModal
              creatureName={form.name}
              creatureType={form.type}
              initialToken={form.token || ''}
              initialFrame={form.tokenFrame || 'auto'}
              initialMode={form.tokenMode || 'circle'}
              onSave={({ token, tokenFrame, tokenMode }) =>
                setForm(f => ({ ...f, token, tokenFrame, tokenMode }))
              }
              onRemove={() =>
                setForm(f => ({ ...f, token: '', tokenFrame: 'auto', tokenMode: 'circle' }))
              }
              onClose={() => setShowTokenEditor(false)}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}

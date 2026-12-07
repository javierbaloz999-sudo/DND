import { useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ARMOR_PROFS, WEAPON_PROFS, CHARACTER_CLASSES, SUBCLASSES, SUBCLASS_SOURCES, RACES, BACKGROUNDS, PROF_ABBR, PROF_BONUS, DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { CLASS_FEATURES } from '../data/classFeatures.js';
import { SUBCLASS_FEATURES } from '../data/subclassFeatures.js';
import { SUBCLASS_SPELLS } from '../data/subclassSpells.js';
import SpellPanelInline from './SpellPanelInline.jsx';
import WeaponPickerModal from './WeaponPickerModal.jsx';
import Open5eItemPickerModal from './Open5eItemPickerModal.jsx';
import CustomMechanicsPanel from './CustomMechanicsPanel.jsx';
import weaponsData from '../data/weapons.json';
import { getClassIconUrl, getRaceIconUrl, combatIcons } from '../icons/index.js';
import { DieIcon } from './DiceTray.jsx';
import { rollDice, parseDamageFormula } from '../utils/dice.js';
import { getEntryKind } from '../utils/combatActions.js';
import { isPreparedCasterClass, getMaxCastableSpellLevel } from '../utils/customSpells.js';

const WEAPON_MASTERY_MAP   = Object.fromEntries(weaponsData.map(w => [w.name, w.mastery]));
const WEAPON_CATEGORY_MAP  = Object.fromEntries(weaponsData.map(w => [w.name, w.category]));
const WEAPON_RANGE_MAP     = Object.fromEntries(weaponsData.filter(w => w.range).map(w => [w.name, w.range]));

const CONSUMABLE_KEYWORDS = [
  'poción', 'pocion', 'vial', 'antídoto', 'antidoto',
  'flecha', 'virote', 'bala', 'munición', 'municion',
  'aceite', 'veneno', 'ración', 'racion', 'antorcha',
  'pergamino', 'scroll',
];
function isConsumable(name) {
  const n = name.toLowerCase();
  return CONSUMABLE_KEYWORDS.some(k => n.includes(k));
}

const MASTERY_DESCRIPTIONS = {
  'Partir':     'Al impactar, atacas a otra criatura adyacente con la misma tirada de daño.',
  'Rozar':      'Al fallar, causas daño igual a tu modificador de característica.',
  'Mellar':     'Como parte de la acción de Ataque, realizas un ataque adicional sin bonificador.',
  'Empujar':    'Al impactar, puedes empujar al objetivo 10 pies.',
  'Debilitar':  'Al impactar, el objetivo tiene desventaja en su siguiente tirada de ataque.',
  'Ralentizar': 'Al impactar, la velocidad del objetivo se reduce 10 pies hasta tu próximo turno.',
  'Derribar':   'Al impactar, el objetivo debe superar una salvación de CON o quedar tumbado.',
  'Hostigar':   'Al impactar, tienes ventaja en tu próximo ataque contra ese objetivo.',
};

const MASTERY_COLORS = {
  'Partir':     'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35',
  'Rozar':      'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35',
  'Mellar':     'bg-[#8b6914]/15 text-[#8b6914] border-[#8b6914]/35',
  'Empujar':    'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35',
  'Debilitar':  'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35',
  'Ralentizar': 'bg-[#1a5c6b]/15 text-[#1a5c6b] border-[#1a5c6b]/35',
  'Derribar':   'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35',
  'Hostigar':   'bg-[#5c4a10]/15 text-[#5c4a10] border-[#5c4a10]/35',
};

function SectionHeader({ icon, imgUrl, label, sectionKey, collapsed, toggle }) {
  return (
    <button
      onClick={() => toggle(sectionKey)}
      className="flex items-center justify-between w-full mb-2 group"
    >
      <div className="flex items-center gap-1">
        {imgUrl ? (
          <img src={imgUrl} alt="" className="w-4 h-4" style={{ filter: 'brightness(0.3) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
        ) : (
          <i className={`ph-bold ${icon} text-[#6b4c2a] text-sm`}></i>
        )}
        <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">{label}</span>
      </div>
      <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed[sectionKey] ? '' : 'rotate-180'}`}></i>
    </button>
  );
}

function SelectWithPortalTooltip({ label, value, onChange, options, emptyLabel, disabled = false }) {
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
      <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">{label}</label>
      <div onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
        <select
          value={value || ''}
          onChange={e => onChange(e.target.value)}
          disabled={disabled}
          className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none ${disabled ? 'opacity-60 cursor-default pointer-events-none' : ''}`}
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

function ClassProgression({ cls, currentLevel, subclass }) {
  const clsFeatures = CLASS_FEATURES[cls] || {};
  const subclassFeatures = subclass ? (SUBCLASS_FEATURES[cls]?.[subclass] || {}) : {};
  const [tooltip, setTooltip] = useState(null); // { classFeats, subclassFeats, x, y }

  const handleEnter = useCallback((e, classFeats, subclassFeats) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({ classFeats, subclassFeats, x: rect.left + rect.width / 2, y: rect.top });
  }, []);

  const handleLeave = useCallback(() => setTooltip(null), []);

  return (
    <div>
      <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-2 tracking-wider">Progresión de Clase</label>
      <div className="flex gap-0.5 flex-wrap">
        {Array.from({ length: 20 }, (_, i) => {
          const lv = i + 1;
          const classFeats = clsFeatures[lv] || [];
          const subclassFeats = subclassFeatures[lv] || [];
          const isCurrentLevel = lv === currentLevel;
          const isPast = lv <= currentLevel;
          const hasClassFeats = classFeats.length > 0;
          const hasSubclassFeats = subclassFeats.length > 0;
          const hasFeatures = hasClassFeats || hasSubclassFeats;
          return (
            <div
              key={lv}
              onMouseEnter={hasFeatures ? (e) => handleEnter(e, classFeats, subclassFeats) : undefined}
              onMouseLeave={hasFeatures ? handleLeave : undefined}
            >
              <div className={`w-6 h-6 flex items-center justify-center rounded text-[9px] font-bold select-none border transition-colors
                ${isCurrentLevel ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]' :
                  isPast ? 'bg-[#8b6914]/20 text-[#6b4c2a] border-[#8b6914]/30' :
                  'bg-[#e8d4a8]/40 text-[#a08060] border-transparent'}
                ${hasSubclassFeats ? 'ring-2 ring-[#6b1a8b]/60 cursor-default' : hasClassFeats ? 'ring-1 ring-[#8b6914]/50 cursor-default' : ''}`}
              >
                {lv}
              </div>
            </div>
          );
        })}
      </div>
      {subclass && (
        <div className="flex items-center gap-1 mt-1.5">
          <span className="w-3 h-0.5 rounded bg-[#6b1a8b]/60 inline-block"></span>
          <span className="text-[9px] text-[#6b1a8b] opacity-80">anillo doble = rasgo de subclase</span>
        </div>
      )}
      {tooltip && createPortal(
        <div
          className="fixed z-[9999] w-56 bg-[#2c1a0e] text-[#f2e0b6] rounded p-2 text-[10px] shadow-xl pointer-events-none"
          style={{ left: tooltip.x, top: tooltip.y - 8, transform: 'translate(-50%, -100%)' }}
        >
          {tooltip.classFeats.map(f => (
            <div key={f.name} className="mb-1 last:mb-0">
              <div className="font-bold text-[#d4a84b] text-[10px]">{f.name}</div>
              <div className="leading-snug opacity-80 text-[9px]">{f.desc}</div>
            </div>
          ))}
          {tooltip.subclassFeats.length > 0 && tooltip.classFeats.length > 0 && (
            <div className="border-t border-[#6b1a8b]/40 my-1"></div>
          )}
          {tooltip.subclassFeats.map(f => (
            <div key={f.name} className="mb-1 last:mb-0">
              <div className="font-bold text-[#b87de8] text-[10px]">{f.name}</div>
              <div className="leading-snug opacity-80 text-[9px]">{f.desc}</div>
            </div>
          ))}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#2c1a0e]"></div>
        </div>,
        document.body
      )}
    </div>
  );
}

function DamageFormulaIcons({ dmgString, large = false }) {
  const components = parseDamageFormula(dmgString);
  if (!components.length) return null;

  const dieSize   = large ? 28 : 16;
  const textSize  = large ? 'text-[10px]' : 'text-[9px]';
  const iconSize  = large ? 'text-[11px]' : 'text-[9px]';
  const badgePx   = large ? 'px-1.5 py-0.5' : 'px-1 py-0.5';
  const gap       = large ? 'gap-2'       : 'gap-1';
  const innerGap  = large ? 'gap-1'       : 'gap-0.5';
  const sepSize   = large ? 'text-[10px]' : 'text-[9px]';

  return (
    <div className={`flex items-center ${gap} flex-wrap ${large ? 'mt-1' : 'mt-0.5'}`}>
      {components.map((comp, i) => {
        const style = comp.type ? DAMAGE_TYPE_STYLES[comp.type] : null;
        const sides = comp.dice ? parseInt(comp.dice.match(/d(\d+)/i)?.[1]) : null;
        return (
          <span key={i} className={`flex items-center ${innerGap}`}>
            {i > 0 && <span className={`text-[#8b6914]/60 ${sepSize} font-bold`}>+</span>}
            {sides && <DieIcon sides={sides} size={dieSize} />}
            {comp.mod && (
              <span className={`${textSize} font-mono text-[#7a4020]`}>{comp.mod}</span>
            )}
            {style ? (
              <span className={`flex items-center ${innerGap} ${textSize} font-bold ${badgePx} rounded border`}
                style={{ color: style.color, borderColor: style.color + '60', backgroundColor: style.color + '18' }}>
                {!comp.dice && comp.flat && (
                  <span className="font-mono">+{comp.flat}</span>
                )}
                <i className={`ph-bold ${style.icon} ${iconSize}`} />
                <span>{comp.type}</span>
              </span>
            ) : (
              !comp.dice && comp.flat && (
                <span className={`${textSize} font-mono text-[#7a4020]`}>+{comp.flat}</span>
              )
            )}
          </span>
        );
      })}
    </div>
  );
}

function ResourceCounter({ k, res, creatureId, onUpdateClassResource, onUpdateClassResourceMax }) {
  return (
    <div className="inline-flex flex-col gap-1 bg-[#faf4e8]/60 rounded px-2 py-1.5 border border-[#8b6914]/20 w-fit">
      <span className="text-[10px] font-bold text-[#3d2512] whitespace-nowrap leading-tight">{res.label}</span>
      <div className="flex items-center gap-0.5">
        <button onClick={() => onUpdateClassResource(creatureId, k, res.current - 1)} disabled={res.current === 0}
          className="w-5 h-5 flex items-center justify-center rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/20 text-[#7a1c1c] font-bold text-xs disabled:opacity-30 transition-colors">−</button>
        <span className="font-mono font-bold text-sm text-[#2c1a0e] w-6 text-center">{res.current}</span>
        <span className="text-[9px] text-[#a08060]">/</span>
        <input type="number" value={res.max} onChange={e => onUpdateClassResourceMax(creatureId, k, e.target.value)}
          className="w-7 text-center bg-transparent border-b border-[#8b6914]/30 text-[10px] font-mono text-[#6b4c2a] focus:outline-none" title="Máximo (editable)" />
        <button onClick={() => onUpdateClassResource(creatureId, k, res.current + 1)} disabled={res.current >= res.max}
          className="w-5 h-5 flex items-center justify-center rounded bg-[#1a5c2a]/10 hover:bg-[#1a5c2a]/20 text-[#1a5c2a] font-bold text-xs disabled:opacity-30 transition-colors">+</button>
      </div>
    </div>
  );
}

export default function ExpandableDetails({
  creature,
  activeTab,
  readOnly = false,
  isPlayerView = false,
  lockClassProfile = false,
  inInspector = false,
  onUpdateWeapon, onAddWeapon, onRemoveWeapon,
  onToggleResistance, onToggleImmunity, onToggleVulnerability,
  onToggleArmorProf, onToggleWeaponProf,
  onUpdate, onAddSpell, onAddSpells, onRemoveSpell,
  onSetCharacterClass, onSetCreatureLevel, onUpdateClassResource, onUpdateClassResourceMax, onApplyRest,
  onAddItem, onRemoveItem, onUpdateItem,
  onAddNote, onRemoveNote, onUpdateNote,
}) {
  const [collapsed, setCollapsed] = useState({
    weapons: false,
    attacks: false,
    actionDesc: false,
    combatSpells: false,
    spells: false, resources: false,
    profs: true, notes: true,
    gold: true, items: true,
    legActText: false, lairActText: false,
  });
  const [weaponPickerIdx, setWeaponPickerIdx] = useState(null);
  const [dmgPopup, setDmgPopup] = useState(null); // { idx, suggestions }
  const [showActionDescEditor, setShowActionDescEditor] = useState(false);

  function getDmgToken(value) {
    const parts = value.split(/[\s+]+/);
    const last = parts[parts.length - 1];
    if (/^\d+$/.test(last)) return null;                      // plain number → no suggestions
    if (!last || /^\d*d\d+([+-]\d+)?$/i.test(last)) return ''; // empty/dice → show all
    return last;                                               // partial type → filter
  }

  function applyDmgSuggestion(value, token, type) {
    if (!token) return value.trimEnd() + ' ' + type;
    const lastIdx = value.lastIndexOf(token);
    if (lastIdx === -1) return value;
    return value.slice(0, lastIdx) + type;
  }
  const [spendCoin, setSpendCoin] = useState('silver');
  const [spendAmount, setSpendAmount] = useState('');
  const [spendError, setSpendError] = useState('');
  const [spendMsg, setSpendMsg] = useState('');
  const [spendUndo, setSpendUndo] = useState(null);
  const [addCoin, setAddCoin] = useState('gold');
  const [addAmount, setAddAmount] = useState('');

  const COIN_NAMES = { gold: 'oro', electrum: 'electrum', silver: 'plata', copper: 'cobre' };

  function handleSpend() {
    const amount = parseInt(spendAmount) || 0;
    if (amount <= 0) { setSpendError('Ingresa una cantidad válida'); setSpendMsg(''); return; }

    const cpValues = { gold: 100, electrum: 50, silver: 10, copper: 1 };
    const costCp = amount * cpValues[spendCoin];
    const totalWithoutElectrum =
      (creature.gold || 0) * 100 + (creature.silver || 0) * 10 + (creature.copper || 0);
    const totalCp = totalWithoutElectrum + (creature.electrum || 0) * 50;

    if (costCp > totalCp) { setSpendError('Fondos insuficientes'); setSpendMsg(''); return; }

    let rem, gold, electrum, silver, copper;
    if (costCp <= totalWithoutElectrum) {
      rem = totalWithoutElectrum - costCp;
      gold   = Math.floor(rem / 100); rem %= 100;
      silver = Math.floor(rem / 10);  rem %= 10;
      copper = rem;
      electrum = creature.electrum || 0;
    } else {
      rem = totalCp - costCp;
      gold     = Math.floor(rem / 100); rem %= 100;
      electrum = Math.floor(rem / 50);  rem %= 50;
      silver   = Math.floor(rem / 10);  rem %= 10;
      copper   = rem;
    }

    const before = { gold: creature.gold||0, electrum: creature.electrum||0, silver: creature.silver||0, copper: creature.copper||0 };
    const after  = { gold, electrum, silver, copper };
    const coins  = ['gold','electrum','silver','copper'];
    const broken = coins.filter(c => c !== spendCoin && after[c] < before[c])
      .map(c => `${before[c] - after[c]} de ${COIN_NAMES[c]}`);
    const gained = coins.filter(c => after[c] > before[c])
      .map(c => `${after[c] - before[c]} de ${COIN_NAMES[c]}`);
    let msg = `El mercader cobra ${amount} de ${COIN_NAMES[spendCoin]}`;
    if (broken.length) msg += ` · se cambia ${broken.join(' y ')}`;
    if (gained.length) msg += ` · vuelto: ${gained.join(' y ')}`;

    setSpendUndo(before);
    onUpdate(creature.id, { gold, electrum, silver, copper });
    setSpendAmount('');
    setSpendError('');
    setSpendMsg(msg);
  }

  function handleUndo() {
    if (!spendUndo) return;
    onUpdate(creature.id, spendUndo);
    setSpendUndo(null);
    setSpendMsg('');
  }

  function handleAdd() {
    const amount = parseInt(addAmount) || 0;
    if (amount <= 0) return;
    onUpdate(creature.id, { [addCoin]: (creature[addCoin] || 0) + amount });
    setAddAmount('');
  }


  const [spellPickerOpen, setSpellPickerOpen] = useState(false);
  const [open5ePickerOpen, setOpen5ePickerOpen] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(null); // item id pending confirmation

  const toggle = key => setCollapsed(p => ({ ...p, [key]: !p[key] }));


  return (
    <div className={`${inInspector ? '' : 'col-span-4 mt-2 pt-3 border-t border-[#8b6914]/30 '}animate-in fade-in duration-200${readOnly ? ' pointer-events-none select-none opacity-90' : ''}`}>

      {/* ── COMBATE TAB ── */}
      {activeTab === 'combate' && (() => {
        const indexedEntries = (creature.weapons || []).map((w, idx) => ({
          weapon: w,
          idx,
          kind: getEntryKind(w, creature.type),
        }));
        const weaponEntries = indexedEntries.filter(e => e.kind === 'weapon');
        const attackEntries = indexedEntries.filter(e => e.kind === 'attack');

        const renderRollButtons = (weapon) => {
          const pb = creature.profBonus ?? 2;
          const statScore = weapon.hitStat ? parseInt(creature.stats?.[weapon.hitStat]) || 10 : null;
          const statMod = statScore !== null ? Math.floor((statScore - 10) / 2) : null;
          const calcHit = statMod !== null ? (weapon.hitProficient ? pb + statMod : statMod) : null;
          const hitVal = weapon.hit !== '' && weapon.hit != null
            ? String(weapon.hit)
            : (calcHit !== null ? (calcHit >= 0 ? `+${calcHit}` : `${calcHit}`) : null);

          const comps = parseDamageFormula(weapon.dmg);
          const dmgParts = comps.map(c => {
            if (c.dice) return c.dice + (c.mod || '');
            if (c.flat) { const n = parseInt(c.flat); return isNaN(n) || n === 0 ? '' : n > 0 ? `+${n}` : `${n}`; }
            return '';
          }).filter(Boolean);
          const dmgNotation = dmgParts.join('+').replace(/\+\+/g, '+').replace(/\+-/g, '-');
          const hasDmgRoll = /\d*d\d+/i.test(dmgNotation);

          let atkBtn = null;
          if (hitVal && /^[+-]?\d+$/.test(hitVal.trim())) {
            const numericHit = parseInt(hitVal.trim().replace('+', ''), 10);
            const notation = numericHit >= 0 ? `1d20+${numericHit}` : `1d20${numericHit}`;
            atkBtn = (
              <button
                type="button"
                className="dice-roll-btn dice-roll-btn-atk"
                title={`Tirar ataque: ${notation}`}
                onClick={e => { e.stopPropagation(); rollDice(notation, `Ataque — ${weapon.name || 'Ataque'}`); }}
              >
                <i className="ph-bold ph-crosshair"></i>
                <span>ATQ</span>
              </button>
            );
          }

          const dmgBtn = hasDmgRoll ? (
            <button
              type="button"
              className="dice-roll-btn dice-roll-btn-dmg"
              title={`Tirar daño: ${dmgNotation}`}
              onClick={e => { e.stopPropagation(); rollDice(dmgNotation, `Daño — ${weapon.name || 'Ataque'}`, null, comps); }}
            >
              <i className="ph-bold ph-sword"></i>
              <span>DMG</span>
            </button>
          ) : null;

          if (!atkBtn && !dmgBtn) return null;
          return (
            <div className="flex flex-col gap-1 justify-center items-end flex-shrink-0">
              {atkBtn}
              {dmgBtn}
            </div>
          );
        };

        const renderDmgInput = (weapon, idx, placeholder = 'Daño y tipo') => (
          <div className="flex flex-col gap-0.5 flex-1 min-w-0">
            {!isPlayerView && (
              <div className="flex items-center gap-1 relative">
                <input
                  type="text"
                  placeholder={placeholder}
                  value={weapon.dmg || ''}
                  onChange={e => {
                    const val = e.target.value;
                    onUpdateWeapon(creature.id, idx, 'dmg', val);
                    const token = getDmgToken(val);
                    const allTypes = Object.keys(DAMAGE_TYPE_STYLES);
                    const suggestions = token === null ? [] :
                      token ? allTypes.filter(t => t.toLowerCase().startsWith(token.toLowerCase()))
                            : allTypes;
                    setDmgPopup(suggestions.length ? { idx, suggestions } : null);
                  }}
                  onBlur={() => setTimeout(() => setDmgPopup(null), 120)}
                  onKeyDown={e => { if (e.key === 'Escape') setDmgPopup(null); }}
                  className="flex-1 min-w-0 text-center bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs focus:border-[#7a1c1c] focus:outline-none focus:bg-white py-1 text-[#7a1c1c] font-mono"
                />
                {dmgPopup?.idx === idx && dmgPopup.suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-0.5 bg-[#2c1a0e] rounded shadow-xl z-50 overflow-hidden border border-[#8b6914]/40 max-h-48 overflow-y-auto">
                    {dmgPopup.suggestions.map(type => {
                      const s = DAMAGE_TYPE_STYLES[type];
                      return (
                        <button
                          key={type}
                          type="button"
                          className="w-full flex items-center gap-1.5 px-2 py-1 text-left hover:bg-[#8b6914]/30 transition-colors"
                          onMouseDown={e => {
                            e.preventDefault();
                            const token = getDmgToken(weapon.dmg || '');
                            const next = applyDmgSuggestion(weapon.dmg || '', token, type);
                            onUpdateWeapon(creature.id, idx, 'dmg', next);
                            setDmgPopup(null);
                          }}
                        >
                          <i className={`ph-bold ${s.icon} text-[10px] flex-shrink-0`} style={{ color: s.color }} />
                          <span className="text-[11px] font-bold" style={{ color: s.color }}>{type}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <DamageFormulaIcons dmgString={weapon.dmg} large={isPlayerView} />
          </div>
        );

        const weaponsSection = (
          <div key="weapons-section">
            <div className="flex items-center justify-between gap-2 mb-2">
              <button
                type="button"
                onClick={() => toggle('weapons')}
                className="flex items-center gap-1.5 group"
              >
                {combatIcons['melee'] ? (
                  <img src={combatIcons['melee']} alt="" className="w-4 h-4" style={{ filter: 'brightness(0.3) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
                ) : (
                  <i className="ph-bold ph-sword text-[#7a3c10] text-sm"></i>
                )}
                <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  Armas {weaponEntries.length > 0 ? `(${weaponEntries.length})` : ''}
                </span>
                <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed.weapons ? '' : 'rotate-180'}`}></i>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed(p => ({ ...p, weapons: false }));
                    setWeaponPickerIdx(-1);
                  }}
                  className="text-[10px] uppercase font-bold text-[#7a3c10] hover:text-[#a04010] inline-flex items-center gap-0.5 transition-colors"
                >
                  <i className="ph-bold ph-sword text-[10px]"></i> Del catálogo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed(p => ({ ...p, weapons: false }));
                    onAddWeapon(creature.id, { kind: 'weapon', name: '', hit: '', dmg: '', description: '', hitStat: '', hitProficient: false });
                  }}
                  className="text-[10px] uppercase font-bold text-[#6b4c2a] hover:text-[#1a3a6b] inline-flex items-center gap-0.5 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[10px]"></i> Arma manual
                </button>
              </div>
            </div>

            {!collapsed.weapons && (
              weaponEntries.length === 0 ? (
                <p className="text-[11px] text-[#8a6d50] italic ml-1 mb-1">
                  Sin armas equipadas.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {weaponEntries.map(({ weapon, idx }) => {
                    const rangeLabel = weapon.range || WEAPON_RANGE_MAP[weapon.name] || null;
                    const wCat = WEAPON_CATEGORY_MAP[weapon.name] || 'melee';
                    const borderAccent = wCat === 'ranged' ? 'border-l-[#1a5c8b]' : 'border-l-[#7a3c10]';
                    return (
                      <div key={idx} className={`group/weapon flex flex-row gap-2 bg-[#faf4e8]/85 rounded p-1.5 border border-[#8b6914]/30 border-l-2 ${borderAccent}`}>
                        <div className="flex flex-col gap-1 flex-1 min-w-0">
                          {/* Row 1: icon | name | range | +atq | swap | delete */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setWeaponPickerIdx(idx)}
                              className="text-[#7a3c10] hover:text-[#a04010] transition-colors flex-shrink-0"
                              title="Elegir arma del catálogo"
                            >
                              {combatIcons[wCat] || combatIcons['melee'] ? (
                                <img src={combatIcons[wCat] || combatIcons['melee']} alt={wCat} className="w-4 h-4" style={{ filter: 'brightness(0.3) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
                              ) : (
                                <i className="ph-bold ph-sword text-base"></i>
                              )}
                            </button>
                            <div className="relative group/wdesc flex-1 min-w-0">
                              <input
                                type="text"
                                placeholder="Nombre del arma"
                                value={weapon.name || ''}
                                onChange={e => onUpdateWeapon(creature.id, idx, 'name', e.target.value)}
                                className="w-full bg-transparent text-xs px-1 border-b border-transparent focus:border-[#8b6914] focus:outline-none text-[#2c1a0e] font-semibold"
                              />
                              {weapon.description && (
                                <div className="absolute bottom-full left-0 mb-2 w-56 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-2 shadow-xl z-20 pointer-events-none invisible group-hover/wdesc:visible opacity-0 group-hover/wdesc:opacity-100 transition-opacity duration-150">
                                  <div className="leading-snug">{weapon.description}</div>
                                  <div className="absolute top-full left-4 border-4 border-transparent border-t-[#2c1a0e]"></div>
                                </div>
                              )}
                            </div>
                            {weapon.description && (
                              <i className="ph-bold ph-note-pencil text-[10px] flex-shrink-0 text-[#8b6914]/60" title={weapon.description}></i>
                            )}
                            {rangeLabel && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                                style={{ color: '#1a5c8b', backgroundColor: '#1a5c8b18', border: '1px solid #1a5c8b40' }}
                              >
                                <i className="ph-bold ph-arrows-out-simple text-[8px]"></i>
                                {rangeLabel}
                              </span>
                            )}
                            {creature.type === 'player' ? (() => {
                              const pb = creature.profBonus ?? 2;
                              const statScore = weapon.hitStat ? parseInt(creature.stats?.[weapon.hitStat]) || 10 : null;
                              const statMod = statScore !== null ? Math.floor((statScore - 10) / 2) : null;
                              const calcHit = statMod !== null ? (weapon.hitProficient ? pb + statMod : statMod) : null;
                              const isAuto = (weapon.hit === '' || weapon.hit == null) && calcHit !== null;
                              const displayVal = weapon.hit !== '' && weapon.hit != null ? weapon.hit : (calcHit !== null ? (calcHit >= 0 ? `+${calcHit}` : `${calcHit}`) : '');
                              return (
                                <div className="flex flex-col items-center gap-0.5">
                                  <div className="flex items-center gap-0.5">
                                    <select
                                      value={weapon.hitStat || ''}
                                      onChange={e => onUpdateWeapon(creature.id, idx, 'hitStat', e.target.value)}
                                      title="Característica para el ataque"
                                      className="w-9 text-[9px] bg-[#faf4e8] border border-[#8b6914]/30 rounded py-0.5 text-[#2c1a0e] focus:outline-none"
                                    >
                                      <option value="">—</option>
                                      {[['str','FUE'],['dex','DES'],['int','INT'],['wis','SAB'],['cha','CAR']].map(([k,l]) => (
                                        <option key={k} value={k}>{l}</option>
                                      ))}
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => onUpdateWeapon(creature.id, idx, 'hitProficient', !weapon.hitProficient)}
                                      title={weapon.hitProficient ? 'Con competencia' : 'Sin competencia'}
                                      className={`w-4 h-4 rounded-sm border flex-shrink-0 transition-colors ${weapon.hitProficient ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/40'}`}
                                    />
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="+Atq"
                                    value={displayVal}
                                    onChange={e => onUpdateWeapon(creature.id, idx, 'hit', e.target.value)}
                                    title={isAuto ? `Auto: ${displayVal} (borrar para recalcular)` : 'Bono manual (borrar para usar cálculo automático)'}
                                    className={`w-10 text-center border rounded text-xs focus:outline-none py-0.5 font-mono ${isAuto ? 'bg-[#e8d4a8]/60 border-[#8b6914]/20 text-[#8b6914] focus:bg-[#faf4e8] focus:border-[#1a3a6b]' : 'bg-[#faf4e8] border-[#8b6914]/40 text-[#1a3a6b] focus:border-[#1a3a6b] focus:bg-white'}`}
                                  />
                                </div>
                              );
                            })() : (
                              <input
                                type="text"
                                placeholder="+Atq"
                                value={weapon.hit || ''}
                                onChange={e => onUpdateWeapon(creature.id, idx, 'hit', e.target.value)}
                                className="w-10 text-center bg-[#faf4e8] border border-[#8b6914]/40 rounded text-xs focus:border-[#1a3a6b] focus:outline-none focus:bg-white py-1 text-[#1a3a6b] font-mono"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => onUpdateWeapon(creature.id, idx, 'kind', 'attack')}
                              className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/20 text-[#7a1c1c] border border-[#7a1c1c]/30 transition-colors flex-shrink-0"
                              title="Mover a la sección Ataques y Acciones"
                            >
                              <i className="ph-bold ph-arrows-left-right text-[9px]"></i>
                              <span>Ataque</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveWeapon(creature.id, idx)}
                              className="text-[#6b4c2a] hover:text-[#7a1c1c] p-0.5 transition-colors flex-shrink-0"
                              title="Eliminar Arma"
                            >
                              <i className="ph-bold ph-x text-xs"></i>
                            </button>
                          </div>

                          {/* Row 2: mastery | damage */}
                          <div className="flex items-center justify-between gap-1.5 pl-6">
                            {(() => {
                              const mastery = WEAPON_MASTERY_MAP[weapon.name];
                              if (!mastery) return <span />;
                              return (
                                <div className="relative group/mastery flex-shrink-0">
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border cursor-default select-none ${MASTERY_COLORS[mastery]}`}>
                                    {mastery}
                                  </span>
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-2 shadow-xl z-20 pointer-events-none invisible group-hover/mastery:visible opacity-0 group-hover/mastery:opacity-100 transition-opacity duration-150">
                                    <div className="font-bold mb-0.5">{mastery}</div>
                                    <div className="leading-snug opacity-90">{MASTERY_DESCRIPTIONS[mastery]}</div>
                                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#2c1a0e]"></div>
                                  </div>
                                </div>
                              );
                            })()}
                            {renderDmgInput(weapon, idx, 'Daño y tipo')}
                          </div>

                          {/* Weapon note — slides in on hover or focus */}
                          <div className="max-h-0 overflow-hidden group-hover/weapon:max-h-16 focus-within:max-h-16 transition-all duration-200">
                            <input
                              type="text"
                              value={weapon.description || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'description', e.target.value)}
                              placeholder="Nota especial del arma (ej. +1 mágico, versátil 1d10)..."
                              className="w-full bg-[#faf4e8]/40 border-t border-[#8b6914]/20 px-1.5 py-1 text-[10px] text-[#2c1a0e] focus:outline-none placeholder-[#a08060] italic"
                            />
                          </div>
                        </div>
                        {renderRollButtons(weapon)}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );

        const attacksSection = (
          <div key="attacks-section">
            <div className="flex items-center justify-between gap-2 mb-2">
              <button
                type="button"
                onClick={() => toggle('attacks')}
                className="flex items-center gap-1.5 group"
              >
                {combatIcons['target'] ? (
                  <img src={combatIcons['target']} alt="" className="w-4 h-4" style={{ filter: 'brightness(0.3) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
                ) : (
                  <i className="ph-bold ph-crosshair text-[#7a1c1c] text-sm"></i>
                )}
                <span className="text-[10px] uppercase font-bold text-[#7a1c1c] tracking-wider">
                  Ataques y Acciones {attackEntries.length > 0 ? `(${attackEntries.length})` : ''}
                </span>
                <i className={`ph-bold ph-caret-down text-[#7a1c1c] text-xs transition-transform duration-150 ${collapsed.attacks ? '' : 'rotate-180'}`}></i>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCollapsed(p => ({ ...p, attacks: false }));
                  onAddWeapon(creature.id, { kind: 'attack', name: '', hit: '', saveDc: '', recharge: '', range: '', dmg: '', description: '' });
                }}
                className="text-[10px] uppercase font-bold text-[#7a1c1c] hover:text-[#5c1010] inline-flex items-center gap-0.5 transition-colors"
              >
                <i className="ph-bold ph-plus text-[10px]"></i> Añadir Ataque / Acción
              </button>
            </div>

            {!collapsed.attacks && (
              attackEntries.length === 0 ? (
                <p className="text-[11px] text-[#8a6d50] italic ml-1 mb-1">
                  Sin ataques naturales ni acciones especiales.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {attackEntries.map(({ weapon, idx }) => {
                    const isSpell = weapon.isSpell === true;
                    const spellLevelLabel = isSpell ? (weapon.spellLevel === 0 ? 'Truco' : `Nv.${weapon.spellLevel}`) : null;
                    const borderAccent = isSpell ? 'border-l-[#6b35a8]' : 'border-l-[#7a1c1c]';
                    const cardStyle = isSpell ? { background: 'color-mix(in srgb, #7a35c0 8%, #faf4e8 92%)' } : {};
                    return (
                      <div
                        key={idx}
                        className={`group/attack flex flex-row gap-2 bg-[#faf4e8]/90 rounded-lg p-2 border border-[#8b6914]/30 border-l-2 ${borderAccent}`}
                        style={cardStyle}
                      >
                        <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                          {/* Row 1: Icon + Name + Badges/Quick metadata + +Atq + Swap + Delete */}
                          <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                            <span className="flex-shrink-0 w-4 h-4 flex items-center justify-center" title={isSpell ? 'Ataque de conjuro' : 'Ataque / Acción'}>
                              <i className={`ph-bold ${isSpell ? 'ph-sparkle text-[#7a35c0]' : 'ph-flame text-[#7a1c1c]'} text-sm`}></i>
                            </span>
                            <input
                              type="text"
                              placeholder="Ataque o acción (ej. Mordisco, Aliento de Fuego, Multiataque)"
                              value={weapon.name || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'name', e.target.value)}
                              className="flex-1 min-w-[7rem] bg-transparent text-xs px-1 border-b border-transparent focus:border-[#8b6914] focus:outline-none text-[#2c1a0e] font-bold"
                            />
                            {spellLevelLabel && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded flex-shrink-0" style={{ color: '#7a35c0', backgroundColor: '#7a35c018', border: '1px solid #7a35c040' }}>
                                {spellLevelLabel}
                              </span>
                            )}
                            {(() => {
                              const pb = creature.profBonus ?? 2;
                              const statScore = weapon.hitStat ? parseInt(creature.stats?.[weapon.hitStat], 10) : NaN;
                              const statMod = Number.isNaN(statScore) ? null : Math.floor((statScore - 10) / 2);
                              const calcHit = statMod !== null ? (weapon.hitProficient ? pb + statMod : statMod) : null;
                              const isAuto = (weapon.hit === '' || weapon.hit == null) && calcHit !== null;
                              const displayHit = weapon.hit !== '' && weapon.hit != null
                                ? weapon.hit
                                : (calcHit !== null ? (calcHit >= 0 ? `+${calcHit}` : `${calcHit}`) : '');
                              return (
                                <input
                                  type="text"
                                  placeholder="+Atq"
                                  title={isAuto ? `Bono automático (${displayHit}) — escribe para sobrescribir` : 'Bono de ataque (ej. +6)'}
                                  value={displayHit}
                                  onChange={e => onUpdateWeapon(creature.id, idx, 'hit', e.target.value)}
                                  className={`w-11 text-center border rounded text-xs focus:border-[#1a3a6b] focus:outline-none focus:bg-white py-0.5 font-mono flex-shrink-0 ${
                                    isAuto
                                      ? 'bg-[#e8d4a8]/65 border-[#8b6914]/25 text-[#8b6914]'
                                      : 'bg-[#faf4e8] border-[#8b6914]/35 text-[#1a3a6b]'
                                  }`}
                                />
                              );
                            })()}
                            <input
                              type="text"
                              placeholder="CD"
                              title="Tirada de salvación (ej. CD 14 DES)"
                              value={weapon.saveDc || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'saveDc', e.target.value)}
                              className="w-20 text-center bg-[#4a1c6b]/8 border border-[#4a1c6b]/30 rounded text-[11px] focus:border-[#4a1c6b] focus:outline-none focus:bg-white py-0.5 text-[#4a1c6b] font-bold flex-shrink-0 placeholder-[#4a1c6b]/45"
                            />
                            <input
                              type="text"
                              placeholder="Recarga"
                              title="Recarga o usos (ej. 5-6, 1/día)"
                              value={weapon.recharge || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'recharge', e.target.value)}
                              className="w-16 text-center bg-[#8b6914]/10 border border-[#8b6914]/30 rounded text-[10px] focus:border-[#8b6914] focus:outline-none focus:bg-white py-0.5 text-[#5c3317] font-semibold flex-shrink-0 placeholder-[#8a6d50]/60"
                            />
                            {!isSpell && (
                              <button
                                type="button"
                                onClick={() => onUpdateWeapon(creature.id, idx, 'kind', 'weapon')}
                                className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#7a3c10]/10 hover:bg-[#7a3c10]/20 text-[#7a3c10] border border-[#7a3c10]/30 transition-colors flex-shrink-0"
                                title="Mover a la sección Armas"
                              >
                                <i className="ph-bold ph-arrows-left-right text-[9px]"></i>
                                <span>Arma</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveWeapon(creature.id, idx)}
                              className="text-[#6b4c2a] hover:text-[#7a1c1c] p-0.5 transition-colors flex-shrink-0"
                              title="Eliminar Ataque / Acción"
                            >
                              <i className="ph-bold ph-x text-xs"></i>
                            </button>
                          </div>

                          {/* Row 2: Range/Area + Damage formula */}
                          <div className="flex items-start gap-1.5 pl-5">
                            <input
                              type="text"
                              placeholder="Alcance / Área"
                              title="Alcance o área (ej. 5 pies, Cono 15 pies)"
                              value={weapon.range || weapon.spellRange || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'range', e.target.value)}
                              className="w-28 bg-[#faf4e8] border border-[#8b6914]/30 rounded px-1.5 py-1 text-[11px] text-[#1a5c8b] font-semibold focus:border-[#1a5c8b] focus:outline-none focus:bg-white flex-shrink-0 placeholder-[#8a6d50]/60"
                            />
                            {renderDmgInput(weapon, idx, 'Daño y tipo (ej. 3d6 Fuego)')}
                          </div>

                          {/* Row 3: Always-visible Description / Effect */}
                          <div className="pl-5">
                            <textarea
                              rows={weapon.description && weapon.description.length > 90 ? 2 : 1}
                              value={weapon.description || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'description', e.target.value)}
                              placeholder="Descripción / efecto (ej. Hace dos ataques, derriba si falla FUE, mitad daño con éxito...)"
                              className="w-full bg-[#f0e6cc]/45 hover:bg-[#faf4e8] focus:bg-white border border-[#8b6914]/20 focus:border-[#8b6914]/60 rounded px-2 py-1 text-[11px] text-[#3d2512] leading-snug focus:outline-none resize-y placeholder-[#a08060]"
                            />
                          </div>
                        </div>

                        {renderRollButtons(weapon)}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );

        const isPlayer = creature.type === 'player';

        return (
        <div className="flex flex-col gap-4">
          {isPlayer ? (
            <>
              {weaponsSection}
              <div className="pt-3 border-t border-[#8b6914]/25">{attacksSection}</div>
            </>
          ) : (
            <>
              {attacksSection}
              <div className="pt-3 border-t border-[#8b6914]/25">{weaponsSection}</div>
            </>
          )}

          {/* General Traits / Action Notes (`actionDescription`) */}
          {(creature.actionDescription?.trim() || showActionDescEditor) ? (
            <div className="pt-3 border-t border-[#8b6914]/25">
              <button
                type="button"
                onClick={() => toggle('actionDesc')}
                className="flex items-center justify-between w-full mb-1.5"
              >
                <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  <i className="ph-bold ph-scroll text-xs"></i>
                  Rasgos y Notas de Acción
                </span>
                <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed.actionDesc ? '' : 'rotate-180'}`}></i>
              </button>
              {!collapsed.actionDesc && (
                <textarea
                  value={creature.actionDescription || ''}
                  onChange={e => onUpdate(creature.id, { actionDescription: e.target.value })}
                  placeholder="Rasgos pasivos, tácticas de manada, aura, notas de combate..."
                  className="w-full min-h-[58px] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none resize-y custom-scrollbar"
                />
              )}
            </div>
          ) : (
            <div className="flex justify-end -mt-2">
              <button
                type="button"
                onClick={() => setShowActionDescEditor(true)}
                className="text-[10px] font-bold text-[#8a6d50] hover:text-[#5c3317] inline-flex items-center gap-1 transition-colors"
              >
                <i className="ph-bold ph-scroll text-[11px]"></i>
                + Añadir rasgos / notas de acción
              </button>
            </div>
          )}

          {weaponPickerIdx !== null && (
            <WeaponPickerModal
              onSelect={w => {
                if (weaponPickerIdx === -1) {
                  onAddWeapon(creature.id, {
                    kind: 'weapon',
                    name: w.name,
                    hit: '',
                    dmg: w.dmg,
                    range: w.range || '',
                    description: '',
                    hitStat: '',
                    hitProficient: creature.type === 'player',
                  });
                } else {
                  onUpdateWeapon(creature.id, weaponPickerIdx, 'kind', 'weapon');
                  onUpdateWeapon(creature.id, weaponPickerIdx, 'name', w.name);
                  onUpdateWeapon(creature.id, weaponPickerIdx, 'dmg', w.dmg);
                  onUpdateWeapon(creature.id, weaponPickerIdx, 'range', w.range || '');
                }
                setWeaponPickerIdx(null);
              }}
              onClose={() => setWeaponPickerIdx(null)}
            />
          )}
          {/* ── ANY CASTER (PC, Enemy, NPC, Boss): Inline Magic section right inside Combate tab ── */}
          {(() => {
            const cls = creature.characterClass;
            const sub = creature.characterSubclass;
            const lv  = creature.characterLevel || 1;
            const subSpellsByLevel = (cls && sub) ? (SUBCLASS_SPELLS[cls]?.[sub] || {}) : {};
            const activeSubclassSpells = Object.entries(subSpellsByLevel)
              .filter(([charLv]) => parseInt(charLv, 10) <= lv)
              .flatMap(([, names]) => names);

            const totalSpells = new Set([...(creature.spells || []), ...activeSubclassSpells]).size;
            const hasPreparedBook = creature.type === 'player'
              && isPreparedCasterClass(cls)
              && getMaxCastableSpellLevel(cls, lv) > 0;
            if (totalSpells === 0 && !creature.spellcastingAbility && !hasPreparedBook) return null;

            const ABILITY_LABELS = { str: 'FUE', dex: 'DES', con: 'CON', int: 'INT', wis: 'SAB', cha: 'CAR' };
            const ability = creature.spellcastingAbility || '';
            const pb = creature.profBonus ?? (PROF_BONUS[(creature.characterLevel || 1) - 1] ?? 2);
            const score = ability ? (parseInt(creature.stats?.[ability], 10) || 10) : null;
            const mod = score !== null ? Math.floor((score - 10) / 2) : null;
            const spellDC = mod !== null ? 8 + pb + mod : null;
            const spellAtk = mod !== null ? pb + mod : null;

            return (
              <div className="mt-4 pt-3 border-t border-[#4a1c6b]/25">
                <div className="flex items-center justify-between w-full mb-2 gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <i className="ph-bold ph-magic-wand text-[#4a1c6b] text-sm"></i>
                    <span className="text-[10px] uppercase font-bold text-[#4a1c6b] tracking-wider">
                      Magia ({totalSpells})
                    </span>
                    {mod !== null && (
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#4a1c6b]/10 text-[#4a1c6b] border border-[#4a1c6b]/25">
                        <span>{ABILITY_LABELS[ability]}</span>
                        <span>CD {spellDC}</span>
                        <span>Atq {spellAtk >= 0 ? `+${spellAtk}` : spellAtk}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setSpellPickerOpen(true)}
                      title="Añadir hechizo"
                      className="w-4 h-4 flex items-center justify-center rounded-full bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[9px]"></i>
                    </button>
                  </div>
                  <button type="button" onClick={() => toggle('combatSpells')}>
                    <i className={`ph-bold ph-caret-down text-[#4a1c6b] text-xs transition-transform duration-150 ${collapsed.combatSpells ? '' : 'rotate-180'}`}></i>
                  </button>
                </div>

                {!collapsed.combatSpells && (
                  <SpellPanelInline
                    creature={creature}
                    subclassSpells={activeSubclassSpells}
                    onUpdate={onUpdate}
                    onAddSpells={onAddSpells}
                    onRemoveSpell={onRemoveSpell}
                    onUpdateClassResource={onUpdateClassResource}
                    onAddWeapon={onAddWeapon}
                    pickerOpen={spellPickerOpen}
                    onPickerClose={() => setSpellPickerOpen(false)}
                  />
                )}
              </div>
            );
          })()}

          {/* ── BOSS: Legendary + Lair actions ── */}
          {creature.type === 'boss' && (
            <div className="flex flex-col gap-3 mt-2">
              {/* Legendary actions */}
              <div>
                <button
                  className="flex items-center gap-1.5 text-[9px] uppercase font-bold tracking-wider text-[#4a1c6b] hover:text-[#6b2e8b] transition-colors w-full text-left mb-1"
                  onClick={() => setCollapsed(p => ({ ...p, legActText: !p.legActText }))}
                >
                  <i className={`ph-bold ${collapsed.legActText ? 'ph-caret-right' : 'ph-caret-down'} text-[9px]`}></i>
                  <i className="ph-bold ph-star text-[10px]"></i>
                  Acciones Legendarias
                </button>
                {!collapsed.legActText && (
                  <textarea
                    value={creature.legendaryActionsText || ''}
                    onChange={e => onUpdate(creature.id, { legendaryActionsText: e.target.value })}
                    placeholder="Descripción de acciones legendarias..."
                    className="w-full h-24 bg-[#faf4e8]/80 border border-[#4a1c6b]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#4a1c6b] focus:outline-none resize-y custom-scrollbar"
                  />
                )}
              </div>
              {/* Lair actions */}
              <div>
                <button
                  className="flex items-center gap-1.5 text-[9px] uppercase font-bold tracking-wider text-[#4a1c6b] hover:text-[#6b2e8b] transition-colors w-full text-left mb-1"
                  onClick={() => setCollapsed(p => ({ ...p, lairActText: !p.lairActText }))}
                >
                  <i className={`ph-bold ${collapsed.lairActText ? 'ph-caret-right' : 'ph-caret-down'} text-[9px]`}></i>
                  <i className="ph-bold ph-castle-turret text-[10px]"></i>
                  Acciones de Guarida
                </button>
                {!collapsed.lairActText && (
                  <textarea
                    value={creature.lairActionsText || ''}
                    onChange={e => onUpdate(creature.id, { lairActionsText: e.target.value })}
                    placeholder="Descripción de acciones de guarida..."
                    className="w-full h-24 bg-[#faf4e8]/80 border border-[#4a1c6b]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#4a1c6b] focus:outline-none resize-y custom-scrollbar"
                  />
                )}
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* ── MAGIA TAB ── */}
      {activeTab === 'magia' && (
        <div className="flex flex-col gap-4">

          {/* Spell stats: casting ability, save DC, attack modifier */}
          {(() => {
            const ABILITY_ENTRIES = [
              ['str','FUE'], ['dex','DES'], ['con','CON'],
              ['int','INT'], ['wis','SAB'], ['cha','CAR'],
            ];
            const stats = creature.stats || {};
            const pb = creature.profBonus ?? (PROF_BONUS[(creature.characterLevel || 1) - 1] ?? 2);
            const ability = creature.spellcastingAbility || '';
            const score = ability ? (parseInt(stats[ability]) || 10) : null;
            const mod = score !== null ? Math.floor((score - 10) / 2) : null;
            const spellDC = mod !== null ? 8 + pb + mod : null;
            const spellAtk = mod !== null ? pb + mod : null;
            const fmtMod = v => v >= 0 ? `+${v}` : `${v}`;
            const fmtSigned = v => v >= 0 ? `+${v}` : `${v}`;
            return (
              <div className="spell-stat-panel p-3">
                {/* Title */}
                <div className="spell-divider mb-3">
                  <i className="ph-bold ph-sparkle text-[#4a1c6b] text-[10px]"></i>
                  <span>Lanzamiento de Conjuros</span>
                  <i className="ph-bold ph-sparkle text-[#4a1c6b] text-[10px]"></i>
                </div>

                {/* Ability chip picker */}
                <div className="mb-3">
                  <p className="font-cinzel text-[8px] uppercase tracking-widest text-[#4a1c6b]/60 mb-1.5 text-center">Característica</p>
                  <div className="flex gap-1 justify-center flex-wrap">
                    <button
                      onClick={() => onUpdate(creature.id, { spellcastingAbility: '' })}
                      className={`spell-ability-chip ${!ability ? 'active' : ''}`}
                    >—</button>
                    {ABILITY_ENTRIES.map(([key, label]) => (
                      <button
                        key={key}
                        onClick={() => onUpdate(creature.id, { spellcastingAbility: key })}
                        className={`spell-ability-chip ${ability === key ? 'active' : ''}`}
                      >{label}</button>
                    ))}
                  </div>
                </div>

                {/* Orbs row */}
                <div className="flex gap-4 justify-center items-start">
                  {/* Spell Save DC */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className={`spell-orb ${mod !== null ? 'active' : ''}`}>
                      <span className="font-cinzel font-black text-lg leading-none text-[#4a1c6b]">
                        {spellDC !== null ? spellDC : '—'}
                      </span>
                    </div>
                    <span className="font-cinzel text-[8px] font-bold uppercase tracking-wider text-[#4a1c6b]/70 text-center leading-tight">CD<br/>Conjuro</span>
                    {mod !== null && (
                      <span className="text-[7.5px] text-[#6b4c2a]/70 text-center leading-tight">
                        8 + {pb} {fmtSigned(mod)}
                      </span>
                    )}
                  </div>

                  {/* Divider glyph */}
                  <div className="flex flex-col items-center justify-center mt-3 opacity-30">
                    <div className="w-px h-8 bg-[#4a1c6b]"></div>
                    <i className="ph-bold ph-diamond text-[#4a1c6b] text-[8px] my-0.5"></i>
                    <div className="w-px h-8 bg-[#4a1c6b]"></div>
                  </div>

                  {/* Spell Attack Mod */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className={`spell-orb ${mod !== null ? 'active' : ''}`}>
                      <span className="font-cinzel font-black text-lg leading-none text-[#4a1c6b]">
                        {spellAtk !== null ? fmtMod(spellAtk) : '—'}
                      </span>
                    </div>
                    <span className="font-cinzel text-[8px] font-bold uppercase tracking-wider text-[#4a1c6b]/70 text-center leading-tight">Ataque<br/>Conjuro</span>
                    {mod !== null && (
                      <span className="text-[7.5px] text-[#6b4c2a]/70 text-center leading-tight">
                        {pb} {fmtSigned(mod)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Spells */}
          <div>
            <div className="flex items-center justify-between w-full mb-2">
              <div className="flex items-center gap-1.5">
                <i className="ph-bold ph-magic-wand text-[#6b4c2a] text-sm"></i>
                <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">Hechizos</span>
                <button
                  onClick={() => setSpellPickerOpen(true)}
                  title="Añadir hechizo"
                  className="w-4 h-4 flex items-center justify-center rounded-full bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[9px]"></i>
                </button>
              </div>
              <button onClick={() => toggle('spells')}>
                <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed.spells ? '' : 'rotate-180'}`}></i>
              </button>
            </div>
            {!collapsed.spells && (() => {
              const cls = creature.characterClass;
              const sub = creature.characterSubclass;
              const lv  = creature.characterLevel || 1;
              const subSpellsByLevel = (cls && sub) ? (SUBCLASS_SPELLS[cls]?.[sub] || {}) : {};
              const activeSubclassSpells = Object.entries(subSpellsByLevel)
                .filter(([charLv]) => parseInt(charLv) <= lv)
                .flatMap(([, names]) => names);
              return (
                <SpellPanelInline
                  creature={creature}
                  subclassSpells={activeSubclassSpells}
                  onUpdate={onUpdate}
                  onAddSpells={onAddSpells}
                  onRemoveSpell={onRemoveSpell}
                  onUpdateClassResource={onUpdateClassResource}
                  onAddWeapon={onAddWeapon}
                  pickerOpen={spellPickerOpen}
                  onPickerClose={() => setSpellPickerOpen(false)}
                />
              );
            })()}
          </div>

        </div>
      )}

      {/* ── CLASE TAB ── */}
      {activeTab === 'clase' && (
        <div className="flex flex-col gap-4">
          {creature.type !== 'player' ? (
            <p className="text-xs text-[#a08060] italic">Solo disponible para personajes jugadores.</p>
          ) : (
            <>
              {/* Class + Level selectors + Rest buttons */}
              <div className="flex gap-2 items-end flex-wrap">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">Clase</label>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const iconUrl = getClassIconUrl(creature.characterClass);
                      return iconUrl ? (
                        <img src={iconUrl} alt={creature.characterClass} className="w-6 h-6 flex-shrink-0" style={{ filter: 'brightness(0.25) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
                      ) : null;
                    })()}
                    <select
                      value={creature.characterClass || ''}
                      onChange={e => onSetCharacterClass(creature.id, e.target.value)}
                      disabled={lockClassProfile}
                      className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none ${lockClassProfile ? 'opacity-60 cursor-default pointer-events-none' : ''}`}
                    >
                      <option value="">— Sin clase —</option>
                      {CHARACTER_CLASSES.map(cls => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">Nivel</label>
                  <select
                    value={creature.characterLevel || 1}
                    onChange={e => onSetCreatureLevel(creature.id, parseInt(e.target.value))}
                    disabled={!creature.characterClass || lockClassProfile}
                    className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none disabled:opacity-40 ${lockClassProfile ? 'cursor-default pointer-events-none' : ''}`}
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map(lv => (
                      <option key={lv} value={lv}>{lv}</option>
                    ))}
                  </select>
                </div>
                {creature.characterClass && (
                  <div>
                    <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">Subclase</label>
                    <select
                      value={creature.characterSubclass || ''}
                      onChange={e => onUpdate(creature.id, { characterSubclass: e.target.value })}
                      disabled={lockClassProfile}
                      className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#6b1a8b] focus:outline-none ${lockClassProfile ? 'opacity-60 cursor-default pointer-events-none' : ''}`}
                    >
                      <option value="">— Sin subclase —</option>
                      {(SUBCLASSES[creature.characterClass] || []).map(sc => {
                        const src = SUBCLASS_SOURCES[creature.characterClass]?.[sc];
                        const label = src && src !== 'PHB' ? `${sc} [${src}]` : sc;
                        return <option key={sc} value={sc}>{label}</option>;
                      })}
                    </select>
                  </div>
                )}
                {creature.characterClass && (
                  <div className="flex gap-1 self-end mb-0.5">
                    <button
                      onClick={() => onApplyRest(creature.id, 'short')}
                      title="Descanso Corto"
                      className="w-7 h-7 flex items-center justify-center rounded bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/25 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                    >
                      <i className="ph-bold ph-moon text-sm"></i>
                    </button>
                    <button
                      onClick={() => onApplyRest(creature.id, 'long')}
                      title="Descanso Largo"
                      className="w-7 h-7 flex items-center justify-center rounded bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                    >
                      <i className="ph-bold ph-sun text-sm"></i>
                    </button>
                  </div>
                )}
              </div>

              {/* Class feature progression */}
              {creature.characterClass && (
                <ClassProgression cls={creature.characterClass} currentLevel={creature.characterLevel || 1} subclass={creature.characterSubclass || ''} />
              )}

              {/* Raza + Trasfondo */}
              <div className="flex gap-2 items-end flex-wrap">
                <div className="flex items-end gap-1.5">
                  {(() => {
                    const raceIconUrl = getRaceIconUrl(creature.race);
                    return raceIconUrl ? (
                      <img src={raceIconUrl} alt="" className="w-6 h-6 mb-1.5 flex-shrink-0" style={{ filter: 'brightness(0.25) sepia(1) hue-rotate(-10deg) saturate(3)' }} />
                    ) : null;
                  })()}
                  <SelectWithPortalTooltip
                    label="Raza"
                    value={creature.race || ''}
                    onChange={v => onUpdate(creature.id, { race: v })}
                    options={RACES}
                    emptyLabel="— Sin raza —"
                    disabled={lockClassProfile}
                  />
                </div>
                <SelectWithPortalTooltip
                  label="Trasfondo"
                  value={creature.background || ''}
                  onChange={v => onUpdate(creature.id, { background: v })}
                  options={BACKGROUNDS}
                  emptyLabel="— Sin trasfondo —"
                  disabled={lockClassProfile}
                />
              </div>

              {/* Resources: spell slot dot grid + other resource counters */}
              {creature.characterClass && (() => {
                const allRes = Object.entries(creature.classResources || {});
                if (allRes.length === 0) return (
                  <p className="text-xs text-[#a08060] italic">Sin recursos en este nivel.</p>
                );

                const slotEntries = allRes
                  .filter(([k]) => /^slot\d+$/.test(k))
                  .sort(([a], [b]) => parseInt(a.slice(4)) - parseInt(b.slice(4)));
                const cantripsEntry = allRes.find(([k]) => k === 'cantrips');
                const otherRes = allRes.filter(([k]) => !/^slot\d+$/.test(k) && k !== 'cantrips');

                const longRes  = otherRes.filter(([, r]) => r.restType === 'long');
                const shortRes = otherRes.filter(([, r]) => r.restType === 'short');
                const turnRes  = otherRes.filter(([, r]) => r.restType === 'turn');

                return (
                  <>
                    {/* ── Spell slots (left) + Right column: short rest + proficiencies ── */}
                    <div className="flex gap-3 items-start">
                      {/* Spell slot dot grid */}
                      {(slotEntries.length > 0 || cantripsEntry) && (
                        <div className="bg-[#faf4e8]/60 border border-[#8b6914]/25 rounded p-2 flex-shrink-0">
                          <div className="flex items-center gap-1 mb-2">
                            <i className="ph-bold ph-magic-wand text-[10px] text-[#4a1c6b]"></i>
                            <span className="text-[9px] font-bold uppercase tracking-wider text-[#4a1c6b]">Conjuros</span>
                          </div>
                          {/* Cantrips row */}
                          {cantripsEntry && (() => {
                            const [, res] = cantripsEntry;
                            return (
                              <div className="flex items-center gap-1.5 mb-1">
                                <span className="text-[9px] font-bold text-[#8b6914] w-4 text-right flex-shrink-0">T</span>
                                <div className="flex gap-1">
                                  {Array.from({ length: res.max }, (_, i) => (
                                    <span key={i} className="w-4 h-4 flex items-center justify-center">
                                      <span className="w-3 h-3 rounded-sm bg-[#8b6914]/30 border-2 border-[#8b6914]/50 block" title="Truco (a voluntad)" />
                                    </span>
                                  ))}
                                </div>
                              </div>
                            );
                          })()}
                          {slotEntries.map(([key, res]) => (
                            <div key={key} className="flex items-center gap-1.5 mb-1 last:mb-0">
                              <span className="text-[9px] font-bold text-[#6b4c2a] w-4 text-right flex-shrink-0">{key.slice(4)}</span>
                              <div className="flex gap-1">
                                {Array.from({ length: res.max }, (_, i) => {
                                  const avail = i < res.current;
                                  return (
                                    <button key={i}
                                      onClick={() => onUpdateClassResource(creature.id, key, avail ? res.current - 1 : res.current + 1)}
                                      title={avail ? 'Gastar espacio' : 'Recuperar espacio'}
                                      className="w-4 h-4 flex items-center justify-center rounded-full transition-all hover:scale-110"
                                    >
                                      <span className={`w-3 h-3 rounded-full border-2 transition-colors block ${
                                        avail ? 'bg-[#4a1c6b] border-[#4a1c6b] shadow-sm' : 'bg-[#e8d4a8] border-[#8b6914]/40'
                                      }`} />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Right column: short rest + proficiencies side by side */}
                      <div className="flex-1 flex flex-row gap-3 items-start flex-wrap">
                        {shortRes.length > 0 && (
                          <div>
                            <div className="flex items-center gap-1 mb-1.5">
                              <i className="ph-bold ph-moon text-[10px]" style={{ color: '#1a3a6b' }}></i>
                              <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: '#1a3a6b' }}>D. Corto</span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {shortRes.map(([k, res]) => (
                                <ResourceCounter
                                  key={k}
                                  k={k}
                                  res={res}
                                  creatureId={creature.id}
                                  onUpdateClassResource={onUpdateClassResource}
                                  onUpdateClassResourceMax={onUpdateClassResourceMax}
                                />
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Compact proficiency toggles */}
                        <div>
                          <div className="flex items-center gap-1 mb-1.5">
                            <i className="ph-bold ph-medal text-[10px] text-[#6b4c2a]"></i>
                            <span className="text-[9px] font-bold uppercase tracking-wider text-[#6b4c2a]">Competencias</span>
                          </div>
                          <div className="flex flex-col gap-1">
                            {[
                              { label: 'Arm', items: ARMOR_PROFS,  active: creature.armorProf  || [], toggleFn: onToggleArmorProf,  activeCls: 'bg-[#1a5c2a] border-[#1a5c2a] text-[#f2e0b6]' },
                              { label: 'Arm', items: WEAPON_PROFS, active: creature.weaponProf || [], toggleFn: onToggleWeaponProf, activeCls: 'bg-[#7a3c10] border-[#7a3c10] text-[#f2e0b6]' },
                            ].map(({ label, items, active, toggleFn, activeCls }, rowIdx) => (
                              <div key={rowIdx} className="flex gap-1 flex-wrap">
                                {items.map(item => {
                                  const isActive = active.includes(item);
                                  return (
                                    <button
                                      key={item}
                                      onClick={() => toggleFn(creature.id, item)}
                                      title={item}
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border transition-all ${
                                        isActive
                                          ? activeCls
                                          : 'bg-[#e8d4a8] border-[#8b6914]/30 text-[#a08060] hover:border-[#8b6914]/60 hover:text-[#6b4c2a]'
                                      }`}
                                    >
                                      {PROF_ABBR[item] ?? item}
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ── Long rest resources ── */}
                    {longRes.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1 mb-1.5">
                          <i className="ph-bold ph-moon-stars text-[10px]" style={{ color: '#4a1c6b' }}></i>
                          <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: '#4a1c6b' }}>D. Largo</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {longRes.map(([k, res]) => (
                            <ResourceCounter
                              key={k}
                              k={k}
                              res={res}
                              creatureId={creature.id}
                              onUpdateClassResource={onUpdateClassResource}
                              onUpdateClassResourceMax={onUpdateClassResourceMax}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                    {turnRes.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1 mb-1.5">
                          <i className="ph-bold ph-arrows-clockwise text-[10px]" style={{ color: '#8b6914' }}></i>
                          <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: '#8b6914' }}>Por Turno</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {turnRes.map(([k, res]) => (
                            <ResourceCounter
                              key={k}
                              k={k}
                              res={res}
                              creatureId={creature.id}
                              onUpdateClassResource={onUpdateClassResource}
                              onUpdateClassResourceMax={onUpdateClassResourceMax}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}

            </>
          )}
        </div>
      )}

      {/* ── PERFIL TAB ── */}
      {activeTab === 'perfil' && (
        <div className="flex flex-col gap-4">

          {/* Photo + Lore */}
          <div className="flex gap-3 items-start">
            <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
              {creature.photoUrl ? (
                <img
                  src={creature.photoUrl}
                  alt={creature.name}
                  className="w-16 h-16 rounded-full object-cover border-2 border-[#8b6914]/50 shadow"
                  onError={e => { e.currentTarget.style.display = 'none'; }}
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[#e8d4a8] border-2 border-[#8b6914]/30 flex items-center justify-center">
                  <i className="ph-bold ph-user text-[#8b6914] text-2xl"></i>
                </div>
              )}
              {!isPlayerView && (
                <input
                  type="text"
                  placeholder="URL foto..."
                  value={creature.photoUrl || ''}
                  onChange={e => onUpdate(creature.id, { photoUrl: e.target.value })}
                  className="w-20 text-[9px] bg-[#faf4e8] border border-[#8b6914]/30 rounded px-1 py-0.5 text-[#6b4c2a] focus:outline-none focus:border-[#8b6914] truncate"
                />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">Trasfondo / Lore</label>
              <textarea
                value={creature.backgroundLore || ''}
                onChange={e => onUpdate(creature.id, { backgroundLore: e.target.value })}
                placeholder="Historia del personaje, motivaciones, secretos..."
                className="w-full h-[72px] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-1.5 text-[10px] text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none resize-none custom-scrollbar"
              />
            </div>
          </div>

          {/* ── Icon toolbar: Purse · Backpack · Scroll ── */}
          <div className="flex justify-around gap-2">
            {[
              { key: 'gold',  icon: 'ph-coins',    label: 'Monedas' },
              { key: 'items', icon: 'ph-backpack',  label: 'Objetos' },
              { key: 'notes', icon: 'ph-scroll',    label: 'Notas'   },
            ].map(({ key, icon, label }) => (
              <button
                key={key}
                onClick={() => toggle(key)}
                className={`flex flex-col items-center gap-1 flex-1 py-2.5 rounded-lg border transition-colors ${
                  !collapsed[key]
                    ? 'bg-[#3d2512] border-[#3d2512] text-[#f2e0b6]'
                    : 'bg-[#e8d4a8]/60 border-[#8b6914]/30 text-[#6b4c2a] hover:bg-[#e0ccaa] hover:border-[#8b6914]'
                }`}
                title={label}
              >
                <i className={`ph-bold ${icon} text-xl`}></i>
                <span className="text-[9px] font-bold uppercase tracking-wider">{label}</span>
              </button>
            ))}
          </div>

          {/* Coins tracker */}
          <div>
            {!collapsed.gold && <div className="flex items-center gap-1 mb-2">
              <i className="ph-bold ph-coins text-[#8b6914] text-sm"></i>
              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Monedas</span>
            </div>}
            {!collapsed.gold && (
              <div className="flex gap-4 items-start flex-wrap">
                {/* Coin tracker */}
                <div className="flex flex-col gap-2">
                  {[
                    { key: 'gold',     label: 'Oro',      abbr: 'po', border: 'border-[#8b6914]/40', bg: 'bg-[#faf4e8]', hover: 'hover:bg-[#e0ccaa]', textCls: 'text-[#8b6914]' },
                    { key: 'electrum', label: 'Electrum',  abbr: 'pe', border: 'border-[#1a5c6b]/40', bg: 'bg-[#faf4e8]', hover: 'hover:bg-[#d0e8ed]', textCls: 'text-[#1a5c6b]' },
                    { key: 'silver',   label: 'Plata',     abbr: 'pp', border: 'border-[#5a6472]/40', bg: 'bg-[#faf4e8]', hover: 'hover:bg-[#e0e4e8]', textCls: 'text-[#5a6472]' },
                    { key: 'copper',   label: 'Cobre',     abbr: 'pc', border: 'border-[#7a3c10]/40', bg: 'bg-[#faf4e8]', hover: 'hover:bg-[#edd8c8]', textCls: 'text-[#7a3c10]' },
                  ].map(({ key, label, abbr, border, bg, hover, textCls }) => (
                    <div key={key} className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold uppercase w-16 flex-shrink-0 ${textCls}`}>{label}</span>
                      {isPlayerView ? (
                        /* Player: read-only coin amount */
                        <span className={`w-16 text-center py-0.5 text-sm font-bold text-[#2c1a0e] ${bg}/80 border ${border} rounded`}>
                          {creature[key] || 0}
                        </span>
                      ) : (
                        /* DM: editable with +/- buttons */
                        <>
                          <button
                            onClick={() => onUpdate(creature.id, { [key]: Math.max(0, (creature[key] || 0) - 1) })}
                            className={`w-6 h-6 flex items-center justify-center rounded border ${border} ${bg} ${textCls} font-bold text-sm ${hover} transition-colors`}
                          >−</button>
                          <input
                            type="number"
                            min="0"
                            value={creature[key] || 0}
                            onChange={e => onUpdate(creature.id, { [key]: Math.max(0, parseInt(e.target.value) || 0) })}
                            className={`w-16 text-center ${bg}/80 border ${border} rounded py-0.5 text-sm font-bold text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors`}
                          />
                          <button
                            onClick={() => onUpdate(creature.id, { [key]: (creature[key] || 0) + 1 })}
                            className={`w-6 h-6 flex items-center justify-center rounded border ${border} ${bg} ${textCls} font-bold text-sm ${hover} transition-colors`}
                          >+</button>
                        </>
                      )}
                      <span className={`text-xs font-bold uppercase tracking-wider ${textCls}`}>{abbr}</span>
                    </div>
                  ))}
                </div>

                {/* Spending box */}
                <div className="flex flex-col gap-2 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded-lg p-2.5 min-w-[150px]">
                  <div className="flex items-center gap-1 mb-0.5">
                    <i className="ph-bold ph-shopping-cart text-[#6b4c2a] text-xs"></i>
                    <span className="text-[10px] font-bold uppercase text-[#6b4c2a] tracking-wider">Gasto</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min="1"
                      value={spendAmount}
                      onChange={e => { setSpendAmount(e.target.value); setSpendError(''); }}
                      onKeyDown={e => e.key === 'Enter' && handleSpend()}
                      placeholder="0"
                      className="w-16 text-center bg-white border border-[#8b6914]/40 rounded py-0.5 text-sm font-bold text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none transition-colors"
                    />
                    <select
                      value={spendCoin}
                      onChange={e => { setSpendCoin(e.target.value); setSpendError(''); }}
                      className="flex-1 bg-white border border-[#8b6914]/40 rounded py-0.5 text-[10px] font-bold text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none transition-colors cursor-pointer"
                    >
                      <option value="gold">Oro</option>
                      <option value="electrum">Electrum</option>
                      <option value="silver">Plata</option>
                      <option value="copper">Cobre</option>
                    </select>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={handleSpend}
                      className="flex-1 py-1 rounded bg-[#3d2512] hover:bg-[#5a3a1a] text-[#f2e0b6] text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1"
                    >
                      <i className="ph-bold ph-minus-circle text-xs"></i> Gastar
                    </button>
                    {!isPlayerView && (
                      <button
                        onClick={handleUndo}
                        disabled={!spendUndo}
                        title="Deshacer último gasto"
                        className="px-2 py-1 rounded border border-[#8b6914]/40 bg-[#faf4e8] hover:bg-[#e0ccaa] text-[#6b4c2a] text-xs transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <i className="ph-bold ph-arrow-counter-clockwise"></i>
                      </button>
                    )}
                  </div>
                  {spendError && (
                    <div className="flex items-center gap-1 text-[#7a1c1c]">
                      <i className="ph-bold ph-warning text-[10px]"></i>
                      <span className="text-[9px] font-bold">{spendError}</span>
                    </div>
                  )}
                  {spendMsg && !spendError && (
                    <div className="flex items-start gap-1 text-[#3d6b2a]">
                      <i className="ph-bold ph-check-circle text-[10px] mt-px flex-shrink-0"></i>
                      <span className="text-[9px] leading-snug italic">{spendMsg}</span>
                    </div>
                  )}
                </div>

                {/* Add coins box — DM only */}
                {!isPlayerView && (
                  <div className="flex flex-col gap-2 bg-[#f0f7ee]/80 border border-[#3d6b2a]/30 rounded-lg p-2.5 min-w-[150px]">
                    <div className="flex items-center gap-1 mb-0.5">
                      <i className="ph-bold ph-plus-circle text-[#3d6b2a] text-xs"></i>
                      <span className="text-[10px] font-bold uppercase text-[#3d6b2a] tracking-wider">Añadir</span>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min="1"
                        value={addAmount}
                        onChange={e => setAddAmount(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAdd()}
                        placeholder="0"
                        className="w-16 text-center bg-white border border-[#3d6b2a]/40 rounded py-0.5 text-sm font-bold text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none transition-colors"
                      />
                      <select
                        value={addCoin}
                        onChange={e => setAddCoin(e.target.value)}
                        className="flex-1 bg-white border border-[#3d6b2a]/40 rounded py-0.5 text-[10px] font-bold text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none transition-colors cursor-pointer"
                      >
                        <option value="gold">Oro</option>
                        <option value="electrum">Electrum</option>
                        <option value="silver">Plata</option>
                        <option value="copper">Cobre</option>
                      </select>
                    </div>
                    <button
                      onClick={handleAdd}
                      className="w-full py-1 rounded bg-[#2a5c1a] hover:bg-[#3d7a28] text-white text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1"
                    >
                      <i className="ph-bold ph-plus-circle text-xs"></i> Añadir
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Items */}
          <div>
            {!collapsed.items && <div className="flex items-center gap-1 mb-2">
              <i className="ph-bold ph-backpack text-[#8b6914] text-sm"></i>
              <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Objetos</span>
            </div>}
            {!collapsed.items && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5">
                  {(creature.items || []).map(item => (
                    <div key={item.id} className="group flex flex-col rounded border border-[#8b6914]/20 overflow-hidden bg-[#faf4e8]/60 hover:bg-[#faf4e8] transition-colors">
                      {/* Name row + delete */}
                      <div className="flex items-center gap-1 px-1.5 pt-1.5 pb-0.5">
                        {isPlayerView ? (
                          <>
                            <span className="flex-1 min-w-0 text-xs font-semibold text-[#2c1a0e] truncate">{item.name || <span className="text-[#a08060] italic">Sin nombre</span>}</span>
                            {discardConfirm === item.id ? (
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <span className="text-[8px] text-[#7a1c1c] font-bold">¿Descartar?</span>
                                <button
                                  onClick={() => { onRemoveItem(creature.id, item.id); setDiscardConfirm(null); }}
                                  className="text-[8px] font-bold px-1 py-0.5 rounded bg-[#7a1c1c] text-white hover:bg-[#5a1010] transition-colors leading-none"
                                >Sí</button>
                                <button
                                  onClick={() => setDiscardConfirm(null)}
                                  className="text-[8px] font-bold px-1 py-0.5 rounded bg-[#e8d4a8] text-[#6b4c2a] hover:bg-[#d8c498] transition-colors leading-none"
                                >No</button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setDiscardConfirm(item.id)}
                                className="flex-shrink-0 text-[#c0a87a]/50 hover:text-[#7a1c1c] text-[10px] leading-none transition-colors ml-0.5"
                                title="Descartar objeto"
                              >✕</button>
                            )}
                          </>
                        ) : (
                          <>
                            <input
                              value={item.name}
                              onChange={e => onUpdateItem(creature.id, item.id, 'name', e.target.value)}
                              placeholder="Nombre..."
                              className="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[#8b6914]/40 focus:border-[#1a3a6b] focus:outline-none text-xs font-semibold text-[#2c1a0e] placeholder-[#a08060] transition-colors truncate"
                            />
                            <button
                              onClick={() => onRemoveItem(creature.id, item.id)}
                              className="flex-shrink-0 text-[#c0a87a]/60 hover:text-[#7a1c1c] text-[10px] leading-none transition-colors"
                              title="Eliminar objeto"
                            >✕</button>
                          </>
                        )}
                      </div>
                      {/* Stats row */}
                      <div className="flex items-center gap-1.5 px-1.5 pb-1.5">
                        <div className="flex items-center gap-0.5">
                          <span className="text-[8px] text-[#a08060] uppercase font-bold">×</span>
                          {isPlayerView ? (
                            <div className="flex items-center gap-0.5">
                              <span className="min-w-[1.75rem] text-center bg-[#e8dcc8]/60 rounded text-[10px] font-bold text-[#2c1a0e] py-px px-1">{item.quantity}</span>
                              {isConsumable(item.name) && (
                                <button
                                  title="Gastar uno"
                                  onClick={() => {
                                    if (item.quantity <= 1) onRemoveItem(creature.id, item.id);
                                    else onUpdateItem(creature.id, item.id, 'quantity', item.quantity - 1);
                                  }}
                                  className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] leading-none transition-colors"
                                >Usar</button>
                              )}
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => onUpdateItem(creature.id, item.id, 'quantity', Math.max(1, item.quantity - 1))}
                                className="w-4 h-4 flex items-center justify-center rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] font-bold text-[10px] leading-none transition-colors"
                              >−</button>
                              <input
                                type="number"
                                min="1"
                                value={item.quantity}
                                onChange={e => onUpdateItem(creature.id, item.id, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                                className="w-7 text-center bg-[#e8dcc8]/60 rounded text-[10px] text-[#2c1a0e] focus:outline-none focus:bg-white border border-transparent focus:border-[#1a3a6b] transition-colors"
                              />
                              <button
                                onClick={() => onUpdateItem(creature.id, item.id, 'quantity', item.quantity + 1)}
                                className="w-4 h-4 flex items-center justify-center rounded bg-[#1a5c2a]/10 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] font-bold text-[10px] leading-none transition-colors"
                              >+</button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5">
                          {isPlayerView ? (
                            <span className="w-8 text-center bg-[#e8dcc8]/60 rounded text-[10px] font-bold text-[#2c1a0e] py-px">{item.value}</span>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              value={item.value}
                              onChange={e => onUpdateItem(creature.id, item.id, 'value', Math.max(0, parseInt(e.target.value) || 0))}
                              className="w-8 text-center bg-[#e8dcc8]/60 rounded text-[10px] text-[#2c1a0e] focus:outline-none focus:bg-white border border-transparent focus:border-[#1a3a6b] transition-colors"
                            />
                          )}
                          <span className="text-[8px] text-[#8b6914] font-bold">gp</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {isPlayerView ? (
                            <span className="w-8 text-center bg-[#e8dcc8]/60 rounded text-[10px] font-bold text-[#2c1a0e] py-px">{item.weight}</span>
                          ) : (
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={item.weight}
                              onChange={e => onUpdateItem(creature.id, item.id, 'weight', Math.max(0, parseFloat(e.target.value) || 0))}
                              className="w-8 text-center bg-[#e8dcc8]/60 rounded text-[10px] text-[#2c1a0e] focus:outline-none focus:bg-white border border-transparent focus:border-[#1a3a6b] transition-colors"
                            />
                          )}
                          <span className="text-[8px] text-[#8b6914] font-bold">lb</span>
                        </div>
                      </div>
                      {/* Description — reveals on hover */}
                      <div className="max-h-0 overflow-hidden group-hover:max-h-24 transition-all duration-200">
                        {isPlayerView ? (
                          <p className="w-full h-16 bg-[#faf4e8]/40 border-t border-[#8b6914]/20 px-1.5 py-1 text-[10px] text-[#2c1a0e] overflow-y-auto custom-scrollbar">
                            {item.description || <span className="text-[#a08060] italic">Sin descripción</span>}
                          </p>
                        ) : (
                          <textarea
                            value={item.description}
                            onChange={e => onUpdateItem(creature.id, item.id, 'description', e.target.value)}
                            placeholder="Descripción..."
                            className="w-full h-16 bg-[#faf4e8]/40 border-t border-[#8b6914]/20 px-1.5 py-1 text-[10px] text-[#2c1a0e] focus:outline-none resize-none placeholder-[#a08060] custom-scrollbar"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {!isPlayerView && (
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      onClick={() => onAddItem(creature.id)}
                      className="text-[10px] font-bold text-[#6b4c2a] hover:text-[#1a3a6b] uppercase tracking-wider flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-plus-circle text-sm"></i> Añadir objeto
                    </button>
                    <button
                      onClick={() => setOpen5ePickerOpen(true)}
                      className="text-[10px] font-bold text-[#1a3a6b] hover:text-[#4a1c6b] uppercase tracking-wider flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-download-simple text-sm"></i> Importar objeto
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Notes */}
          {!collapsed.notes && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <i className="ph-bold ph-scroll text-[#8b6914] text-sm"></i>
                <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Notas</span>
              </div>
              {/* Structured notes list */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Lista</span>
                  <button
                    onClick={() => onAddNote && onAddNote(creature.id)}
                    className="text-[9px] font-bold text-[#1a3a6b] hover:text-[#4a1c6b] flex items-center gap-1 transition-colors"
                  >
                    <i className="ph-bold ph-plus text-[9px]"></i> Añadir
                  </button>
                </div>
                <div className="flex flex-col gap-1">
                  {(creature.notes || []).map(note => (
                    <div key={note.id} className="flex items-center gap-1.5">
                      <i className="ph-bold ph-dot-outline text-[#8b6914] text-xs flex-shrink-0"></i>
                      <input
                        type="text"
                        value={note.text}
                        onChange={e => onUpdateNote && onUpdateNote(creature.id, note.id, e.target.value)}
                        placeholder="Nota..."
                        className="flex-1 bg-[#faf4e8]/80 border-b border-[#8b6914]/30 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none py-0.5 min-w-0"
                      />
                      <button
                        onClick={() => onRemoveNote && onRemoveNote(creature.id, note.id)}
                        className="text-[#a08060] hover:text-[#7a1c1c] text-[10px] flex-shrink-0 transition-colors"
                        title="Eliminar nota"
                      >
                        <i className="ph-bold ph-x text-[9px]"></i>
                      </button>
                    </div>
                  ))}
                  {(creature.notes || []).length === 0 && (
                    <p className="text-[9px] text-[#a08060] italic">Sin notas. Haz click en &quot;Añadir&quot; para comenzar.</p>
                  )}
                </div>
              </div>
              {/* Free-form notes / actions */}
              <div>
                <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider block mb-1.5">Acciones y habilidades</span>
                <textarea
                  value={creature.actionDescription || ''}
                  onChange={e => onUpdate(creature.id, { actionDescription: e.target.value })}
                  placeholder="Habilidades especiales, conjuros, notas..."
                  className="w-full h-24 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors custom-scrollbar resize-y placeholder-[#a08060]"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── ESPECIAL TAB (Mecánicas de campaña y lore a medida) ── */}
      {activeTab === 'especial' && (
        <CustomMechanicsPanel creature={creature} onUpdate={onUpdate} onApplyRest={onApplyRest} />
      )}

      {open5ePickerOpen && (
        <Open5eItemPickerModal
          onSelect={item => {
            const id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
            onUpdate(creature.id, {
              items: [
                ...(creature.items || []),
                { id, name: item.name, description: item.description, quantity: 1, value: item.value, weight: item.weight },
              ],
            });
          }}
          onClose={() => setOpen5ePickerOpen(false)}
        />
      )}
    </div>
  );
}

import { useState, useCallback, useEffect, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { ARMOR_PROFS, WEAPON_PROFS, CHARACTER_CLASSES, SUBCLASSES, SUBCLASS_SOURCES, SUBCLASS_UNLOCK_LEVEL, RACES, BACKGROUNDS, PROF_ABBR, PROF_BONUS, DAMAGE_TYPE_STYLES, FULL_CASTER_SLOTS, SKILLS, CLASS_SKILL_POOL } from '../constants/index.js';
import { CLASS_FEATURES } from '../data/classFeatures.js';
import { SUBCLASS_FEATURES } from '../data/subclassFeatures.js';
import { SUBCLASS_SPELLS } from '../data/subclassSpells.js';
import { FEAT_CATEGORIES, STAT_LABELS_ES, getAsiLevelsForClass } from '../data/feats.js';
import { getHomebrewClassByName, getHomebrewRaceByIdOrName, getHomebrewSubclassSpells } from '../utils/homebrewStore.js';
import { COMPANION_CLASSES, COMPANION_TEMPLATES, buildCompanionCreaturePayload } from '../data/companions.js';
import TokenAvatar from './TokenAvatar.jsx';

const TokenEditorModal = lazy(() => import('./TokenEditorModal.jsx'));
const MonsterPickerModal = lazy(() => import('./MonsterPickerModal.jsx'));
const FeatPickerModal = lazy(() => import('./FeatPickerModal.jsx'));
const CustomMechanicsPanel = lazy(() => import('./CustomMechanicsPanel.jsx'));
import CreatureThemeSongEditor from './CreatureThemeSongEditor.jsx';
import CreatureJournalTab from './CreatureJournalTab.jsx';
import MerchantProfileSection from './MerchantProfileSection.jsx';
import ItemSlotGrid from './ItemSlotGrid.jsx';
import { ItemRpgIcon } from '../utils/itemIcons.jsx';
import {
  getUnifiedCreatureItems,
  isItemEquippedAsWeapon,
  buildToggleWeaponEquipPatch,
} from '../utils/merchantInventory.js';
import weaponsData from '../data/weapons.json';
import { getClassIconUrl, getRaceIconUrl, combatIcons } from '../icons/index.js';
import { DieIcon } from './DiceTray.jsx';
import WeaponIcon, { WeaponsHeaderIcon, AttackActionIcon } from './WeaponIcon.jsx';
import { hasRichCardData, RARITY_BADGE_CLS } from '../utils/customCards.js';
import {
  computeWeaponRolls,
  inferWeaponCategory,
  STAT_LABELS,
  formatSigned,
  FIGHTING_STYLES,
  classHasNativeFightingStyle,
} from '../utils/weaponMath.js';
import { rollDice, parseDamageFormula, useAutoDice } from '../utils/dice.js';
import { getSpellcastingProfile, formatSignedSpell } from '../utils/spellMath.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import { getEntryKind } from '../utils/combatActions.js';
import { isPreparedCasterClass, getMaxCastableSpellLevel, getClassSpellLimits } from '../utils/spellSlotMath.js';
import {
  isQuickCombatItem,
  extractItemDiceFormula,
  getConditionCombatWarnings,
  isWeaponEntryEmpty,
  parsePassiveTraits,
  computeSyncedClassResources,
  weaponSupportsAmmo,
  isAmmoItem,
  parseAmmoEffect,
  applyAmmoToWeaponCalc,
  getCreatureHitDiceInfo,
} from '../utils/combatHelpers.js';

const SpellPanelInline      = lazy(() => import('./SpellPanelInline.jsx'));
const WeaponPickerModal     = lazy(() => import('./WeaponPickerModal.jsx'));
const SaveWeaponModal       = lazy(() => import('./SaveWeaponModal.jsx'));
const ItemCardForgeModal    = lazy(() => import('./ItemCardForgeModal.jsx'));
const ItemCardQuickViewModal = lazy(() => import('./ItemCardQuickViewModal.jsx'));
const Open5eItemPickerModal = lazy(() => import('./Open5eItemPickerModal.jsx'));

const WEAPON_MASTERY_MAP   = Object.fromEntries(weaponsData.map(w => [w.name, w.mastery]));
const WEAPON_CATEGORY_MAP  = Object.fromEntries(weaponsData.map(w => [w.name, w.category]));
const WEAPON_PROF_MAP      = Object.fromEntries(weaponsData.map(w => [w.name, w.proficiency]));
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
          <img src={imgUrl} alt="" className="w-4 h-4 svg-ink" />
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
  const hbClass = getHomebrewClassByName(cls);
  const clsFeatures = CLASS_FEATURES[cls] || hbClass?.featuresByLevel || {};
  const hbSub = subclass && hbClass?.subclasses
    ? hbClass.subclasses.find(sc => sc.name === subclass)
    : null;
  const subclassFeatures = subclass
    ? (SUBCLASS_FEATURES[cls]?.[subclass] || hbSub?.featuresByLevel || {})
    : {};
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

function DamageFormulaIcons({ dmgString, componentsOverride = null, large = false, showDiceText = false }) {
  const components = componentsOverride || parseDamageFormula(dmgString);
  if (!components.length) return null;

  const dieSize   = large ? 28 : 16;
  const textSize  = large ? 'text-[10px]' : 'text-[9px]';
  const iconSize  = large ? 'text-[11px]' : 'text-[9px]';
  const badgePx   = large ? 'px-1.5 py-0.5' : 'px-1 py-0.5';
  const gap       = large ? 'gap-2'       : 'gap-1';
  const innerGap  = large ? 'gap-1'       : 'gap-0.5';
  const sepSize   = large ? 'text-[10px]' : 'text-[9px]';

  return (
    <div className={`flex items-center ${gap} flex-wrap ${showDiceText ? '' : (large ? 'mt-1' : 'mt-0.5')}`}>
      {components.map((comp, i) => {
        const style = comp.type ? DAMAGE_TYPE_STYLES[comp.type] : null;
        const sides = comp.dice ? parseInt(comp.dice.match(/d(\d+)/i)?.[1]) : null;
        return (
          <span key={i} className={`inline-flex items-center flex-wrap max-w-full ${innerGap}`}>
            {i > 0 && <span className={`text-[#8b6914]/60 ${sepSize} font-bold`}>+</span>}
            {sides && <DieIcon sides={sides} size={dieSize} />}
            {showDiceText && comp.dice ? (
              <span className="text-xs font-mono font-black text-[#7a1c1c]">
                {comp.dice}{comp.mod || ''}
              </span>
            ) : (
              comp.mod && (
                <span className={`${textSize} font-mono text-[#7a4020]`}>{comp.mod}</span>
              )
            )}
            {style ? (
              <span className={`flex items-center ${innerGap} ${textSize} font-bold ${badgePx} rounded border`}
                style={{ color: style.color, borderColor: style.color + '60', backgroundColor: style.color + '18' }}>
                {!comp.dice && comp.flat && (
                  <span className="font-mono">{showDiceText ? comp.flat : `+${comp.flat}`}</span>
                )}
                <i className={`ph-bold ${style.icon} ${iconSize}`} />
                <span>{comp.type}</span>
              </span>
            ) : (
              !comp.dice && comp.flat && (
                <span className={`${showDiceText ? 'text-xs font-mono font-black text-[#7a1c1c]' : `${textSize} font-mono text-[#7a4020]`}`}>
                  {showDiceText ? comp.flat : `+${comp.flat}`}
                </span>
              )
            )}
          </span>
        );
      })}
    </div>
  );
}

function ResourceCounter({ k, res, creatureId, onUpdateClassResource, onUpdateClassResourceMax, isPlayerView = false }) {
  return (
    <div className="inline-flex flex-col gap-1 bg-[#faf4e8]/60 rounded px-2 py-1.5 border border-[#8b6914]/20 w-fit">
      <span className="text-[10px] font-bold text-[#3d2512] whitespace-nowrap leading-tight">{res.label}</span>
      <div className="flex items-center gap-0.5">
        <button onClick={() => onUpdateClassResource(creatureId, k, res.current - 1)} disabled={res.current === 0}
          className="w-5 h-5 flex items-center justify-center rounded bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/20 text-[#7a1c1c] font-bold text-xs disabled:opacity-30 transition-colors">−</button>
        <span className="font-mono font-bold text-sm text-[#2c1a0e] w-6 text-center">{res.current}</span>
        <span className="text-[9px] text-[#a08060]">/</span>
        {isPlayerView ? (
          <span className="w-6 text-center text-[10px] font-mono text-[#6b4c2a] select-none">{res.max}</span>
        ) : (
          <input type="number" value={res.max} onChange={e => onUpdateClassResourceMax(creatureId, k, e.target.value)}
            className="w-7 text-center bg-transparent border-b border-[#8b6914]/30 text-[10px] font-mono text-[#6b4c2a] focus:outline-none" title="Máximo (editable)" />
        )}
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
  narrow = false,
  onUpdateWeapon, onAddWeapon, onRemoveWeapon,
  onToggleResistance, onToggleImmunity, onToggleVulnerability,
  onToggleArmorProf, onToggleWeaponProf,
  onUpdate, onAddSpell, onAddSpells, onRemoveSpell,
  onSetCharacterClass, onSetCreatureLevel, onUpdateClassResource, onUpdateClassResourceMax, onApplyRest,
  onSyncClassResources, onCleanEmptyWeapons,
  onAddItem, onRemoveItem, onUpdateItem,
  onAddNote, onRemoveNote, onUpdateNote,
  onRequestDM = null,
  allCreatures = [],
  journalEntries = null,
  defaultSessionLabel = '',
  onSummonCompanion = null,
  onDismissCompanion = null,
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
  const [savingWeapon, setSavingWeapon] = useState(null); // { weapon, category }
  const [weaponSaveMsg, setWeaponSaveMsg] = useState(null);
  const [cardForgeState, setCardForgeState] = useState(null);
  const [quickViewCardState, setQuickViewCardState] = useState(null); // { card, onEdit }
  const [weaponAddMenuOpen, setWeaponAddMenuOpen] = useState(false);
  const [openWeaponMenuIdx, setOpenWeaponMenuIdx] = useState(null);
  const [openWeaponCalcIdx, setOpenWeaponCalcIdx] = useState(null);
  const [openAttackMenuIdx, setOpenAttackMenuIdx] = useState(null);
  const [editingAttackIdx, setEditingAttackIdx] = useState(null);
  const [expandedWeaponLevels, setExpandedWeaponLevels] = useState({});
  const [showFightingStylesOverride, setShowFightingStylesOverride] = useState(false);
  const [showCompanionPanelOverride, setShowCompanionPanelOverride] = useState(false);
  const [showAddCompanionForm, setShowAddCompanionForm] = useState(false);
  const [showCompanionMonsterPicker, setShowCompanionMonsterPicker] = useState(false);
  const [editingCompanionToken, setEditingCompanionToken] = useState(null);
  const [companionDraft, setCompanionDraft] = useState({
    templateId: 'beast-land',
    name: '',
    ac: 13,
    maxHp: 15,
    speed: 30,
    attackName: 'Mordisco',
    attackHit: '+4',
    attackDmg: '1d6+2 Perforante',
    notes: '',
  });
  const [featPickerState, setFeatPickerState] = useState(null); // null | { title, subtitle, initialCategory }
  const [expandedFeatKey, setExpandedFeatKey] = useState(null);
  const [levelUpFeatLevel, setLevelUpFeatLevel] = useState(null);
  const [dmgPopup, setDmgPopup] = useState(null); // { idx, suggestions }

  const handleAddFeatToCreature = ({ feat, asiChanges, applyStats, applyHpBonus, customNote, levelTaken }) => {
    const existing = Array.isArray(creature.feats) ? creature.feats : [];
    const newEntry = {
      key: `${feat.id}_${Date.now()}`,
      id: feat.id,
      name: feat.name,
      category: feat.category,
      summary: feat.summary,
      description: feat.description,
      levelTaken: levelTaken || (creature.characterLevel || 1),
      asiApplied: applyStats && asiChanges && Object.keys(asiChanges).length > 0 ? asiChanges : null,
      note: customNote || '',
    };
    const patch = { feats: [...existing, newEntry] };
    if (applyStats && asiChanges && Object.keys(asiChanges).length > 0) {
      const cap = feat.maxStatCap || 20;
      const nextStats = { ...(creature.stats || {}) };
      Object.entries(asiChanges).forEach(([k, delta]) => {
        const cur = parseInt(nextStats[k], 10);
        const base = Number.isNaN(cur) ? 10 : cur;
        nextStats[k] = Math.min(cap, base + delta);
      });
      patch.stats = nextStats;
    }
    if (applyHpBonus > 0) {
      patch.maxHp = (parseInt(creature.maxHp, 10) || 0) + applyHpBonus;
      patch.currentHp = (parseInt(creature.currentHp, 10) || 0) + applyHpBonus;
    }
    onUpdate?.(creature.id, patch);
    setLevelUpFeatLevel(null);
  };

  const handleRemoveFeatFromCreature = (featKey) => {
    const existing = Array.isArray(creature.feats) ? creature.feats : [];
    onUpdate?.(creature.id, { feats: existing.filter(f => (f.key || f.id) !== featKey) });
  };
  const [distanceUnit] = useDistanceUnit();
  const [autoDice] = useAutoDice();

  useEffect(() => {
    if (!weaponAddMenuOpen && openWeaponMenuIdx === null && openWeaponCalcIdx === null && openAttackMenuIdx === null) return undefined;
    const closeMenus = () => {
      setWeaponAddMenuOpen(false);
      setOpenWeaponMenuIdx(null);
      setOpenWeaponCalcIdx(null);
      setOpenAttackMenuIdx(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, [weaponAddMenuOpen, openWeaponMenuIdx, openWeaponCalcIdx, openAttackMenuIdx]);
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
  const [itemsViewMode, setItemsViewMode] = useState(() => {
    try {
      return localStorage.getItem('dndTracker_ItemsViewMode') || 'grid';
    } catch {
      return 'grid';
    }
  });
  const toggleItemsViewMode = (mode) => {
    setItemsViewMode(mode);
    try {
      localStorage.setItem('dndTracker_ItemsViewMode', mode);
    } catch { /* ignore */ }
  };
  const [expandedTraitName, setExpandedTraitName] = useState(null);

  const toggle = key => setCollapsed(p => ({ ...p, [key]: !p[key] }));


  return (
    <div className={`${inInspector ? '' : 'col-span-4 mt-2 pt-3 border-t border-[#8b6914]/30 '}animate-in fade-in duration-200${readOnly ? ' pointer-events-none select-none opacity-90' : ''}`}>

      {/* ── GENERAL TAB (Atributos, Salvaciones, Habilidades, Pasivas y Competencias) ── */}
      {activeTab === 'general' && (() => {
        const STAT_LIST = [
          { key: 'str', label: 'FUE', full: 'Fuerza' },
          { key: 'dex', label: 'DES', full: 'Destreza' },
          { key: 'con', label: 'CON', full: 'Constitución' },
          { key: 'int', label: 'INT', full: 'Inteligencia' },
          { key: 'wis', label: 'SAB', full: 'Sabiduría' },
          { key: 'cha', label: 'CAR', full: 'Carisma' },
        ];
        const pb = creature.profBonus !== undefined && creature.profBonus !== ''
          ? (parseInt(creature.profBonus, 10) || 2)
          : (PROF_BONUS[Math.max(1, Math.min(20, parseInt(creature.characterLevel, 10) || 1)) - 1] ?? 2);
        const classPool = CLASS_SKILL_POOL[creature.characterClass] || [];
        const getMod = (k) => {
          const v = parseInt(creature.stats?.[k], 10);
          return Number.isNaN(v) ? 0 : Math.floor((v - 10) / 2);
        };
        const fmtS = (n) => (n >= 0 ? `+${n}` : `${n}`);
        const rollCheck = (mod, label) => {
          const notation = mod === 0 ? '1d20' : `1d20${mod > 0 ? '+' : ''}${mod}`;
          rollDice(notation, `${label} (${creature.name})`);
        };
        const toggleSaveProf = (statKey) => {
          if (readOnly) return;
          const cur = creature.saveProfs || {};
          onUpdate?.(creature.id, { saveProfs: { ...cur, [statKey]: !cur[statKey] } });
        };
        const toggleSkillProf = (skillKey) => {
          if (readOnly) return;
          const cur = creature.skillProfs || {};
          onUpdate?.(creature.id, { skillProfs: { ...cur, [skillKey]: !cur[skillKey] } });
        };
        const passivePerc = 10 + getMod('wis') + (creature.skillProfs?.percepcion === 'expertise' ? pb * 2 : creature.skillProfs?.percepcion ? pb : 0);
        const passiveIns  = 10 + getMod('wis') + (creature.skillProfs?.perspicacia === 'expertise' ? pb * 2 : creature.skillProfs?.perspicacia ? pb : 0);
        const passiveInv  = 10 + getMod('int') + (creature.skillProfs?.investigacion === 'expertise' ? pb * 2 : creature.skillProfs?.investigacion ? pb : 0);
        const initMod = creature.initiativeBonus !== undefined && creature.initiativeBonus !== ''
          ? Number(creature.initiativeBonus)
          : getMod('dex');

        return (
          <div className="space-y-3">
            {/* Passive senses & quick derived strip (3x2 with icons when narrow, 6x1 when wide) */}
            <div className={`grid gap-1.5 ${narrow ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'}`}>
              {[
                { label: 'BC', sub: 'Comp.', icon: 'ph-shield-star', val: `+${pb}`, title: 'Bono de Competencia' },
                { label: 'Iniciativa', icon: 'ph-lightning', val: fmtS(initMod), title: 'Clic para tirar iniciativa', onClick: () => rollCheck(initMod, 'Iniciativa') },
                { label: 'Velocidad', icon: 'ph-person-simple-run', val: `${creature.speed ?? 30} ft`, title: 'Velocidad base' },
                { label: 'Percepción', sub: 'Pas.', icon: 'ph-eye', val: passivePerc, title: 'Percepción Pasiva' },
                { label: 'Perspicacia', sub: 'Pas.', icon: 'ph-mask-happy', val: passiveIns, title: 'Perspicacia Pasiva' },
                { label: 'Investigación', sub: 'Pas.', icon: 'ph-magnifying-glass', val: passiveInv, title: 'Investigación Pasiva' },
              ].map(item => (
                <div
                  key={item.label}
                  onClick={item.onClick}
                  title={item.title}
                  className={`rounded-lg border border-[#8b6914]/35 bg-[#faf4e8]/90 px-2 py-1.5 flex flex-col items-center justify-center gap-0.5 text-center ${item.onClick ? 'cursor-pointer hover:bg-[#e8d4a8] transition-colors' : ''}`}
                >
                  <div className="flex items-center justify-center gap-1 text-[9.5px] font-bold uppercase tracking-wide text-[#6b4c2a] leading-none whitespace-nowrap">
                    <i className={`ph-bold ${item.icon} text-[11px] text-[#8b6914] flex-shrink-0`}></i>
                    <span>{item.label}</span>
                  </div>
                  <div className="font-mono font-black text-sm text-[#2c1a0e] leading-tight whitespace-nowrap">
                    {item.val}
                    {item.sub ? <span className="ml-1 text-[8.5px] font-sans font-bold uppercase text-[#8a6d50]">{item.sub}</span> : null}
                  </div>
                </div>
              ))}
            </div>

            {/* 6 Ability Scores + Saving Throws + 18 Skills */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {STAT_LIST.map(st => {
                const score = parseInt(creature.stats?.[st.key], 10);
                const safeScore = Number.isNaN(score) ? 10 : score;
                const mod = getMod(st.key);
                const saveProf = Boolean(creature.saveProfs?.[st.key]);
                const saveMod = mod + (saveProf ? pb : 0);
                const statSkills = SKILLS.filter(s => s.ability === st.key);
                return (
                  <div
                    key={st.key}
                    className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/85 p-2.5 flex flex-col gap-1.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#8b6914]/20">
                      <button
                        type="button"
                        onClick={() => rollCheck(mod, `Prueba de ${st.full}`)}
                        title={`Tirar 1d20${fmtS(mod)} (${st.full})`}
                        className="flex items-center gap-2 text-left hover:text-[#1a3a6b] transition-colors"
                      >
                        <span className="font-cinzel font-black text-xs text-[#2c1a0e]">{st.full}</span>
                        <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#e8d4a8] border border-[#8b6914]/35 text-[#2c1a0e]">
                          {safeScore} ({fmtS(mod)})
                        </span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleSaveProf(st.key)}
                          title={readOnly ? 'Competencia en salvación' : 'Clic para marcar/quitar competencia en salvación'}
                          className={`w-3.5 h-3.5 rotate-45 border flex items-center justify-center transition-colors ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-white border-[#8b6914]/50 hover:border-[#1a3a6b]'}`}
                        />
                        <button
                          type="button"
                          onClick={() => rollCheck(saveMod, `Salvación de ${st.full}`)}
                          title={`Tirar salvación de ${st.full}`}
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border transition-colors ${saveProf ? 'bg-[#1a3a6b]/12 border-[#1a3a6b]/40 text-[#1a3a6b]' : 'border-transparent text-[#6b4c2a] hover:bg-[#e8d4a8]'}`}
                        >
                          Salv. <span className="font-mono font-black">{fmtS(saveMod)}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-0.5">
                      {statSkills.length === 0 ? (
                        <span className="text-[10px] italic text-[#8a6d50] px-1">Sin habilidades asociadas</span>
                      ) : statSkills.map(sk => {
                        const rawProf = creature.skillProfs?.[sk.key];
                        const isExp = rawProf === 'expertise';
                        const isProf = Boolean(rawProf);
                        const skMod = mod + (isExp ? pb * 2 : isProf ? pb : 0);
                        const inClass = classPool.includes(sk.key);
                        return (
                          <div key={sk.key} className="flex items-center justify-between gap-1.5 px-1 py-0.5 rounded hover:bg-[#e8d4a8]/60 transition-colors">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <button
                                type="button"
                                onClick={() => toggleSkillProf(sk.key)}
                                title={readOnly ? (isProf ? 'Competente' : 'Sin competencia') : (isProf ? 'Quitar competencia' : 'Marcar competencia')}
                                className={`w-3 h-3 rounded-full border flex-shrink-0 transition-colors ${isExp ? 'bg-[#8b6914] border-[#5c3317]' : isProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : inClass ? 'bg-white border-[#1a3a6b]/60' : 'bg-white border-[#8b6914]/45'}`}
                              />
                              <button
                                type="button"
                                onClick={() => rollCheck(skMod, sk.label)}
                                className={`text-[11.5px] truncate text-left hover:text-[#1a3a6b] ${isProf ? 'font-bold text-[#1a3a6b]' : 'text-[#2c1a0e]'}`}
                                title={`Tirar ${sk.label} (1d20${fmtS(skMod)})`}
                              >
                                {sk.label}
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => rollCheck(skMod, sk.label)}
                              className="font-mono text-[11px] font-black text-[#2c1a0e] hover:text-[#1a3a6b] flex-shrink-0"
                            >
                              {fmtS(skMod)}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Proficiencies summary */}
            {((creature.armorProf?.length || 0) > 0 || (creature.weaponProf?.length || 0) > 0 || !readOnly) && (
              <div className="rounded-xl border border-[#8b6914]/35 bg-[#faf4e8]/85 p-2.5 flex flex-wrap gap-3 text-[11px]">
                <div className="flex-1 min-w-[140px]">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">Armaduras</div>
                  <div className="flex flex-wrap gap-1">
                    {ARMOR_PROFS.map(a => {
                      const on = (creature.armorProf || []).includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => !readOnly && onToggleArmorProf?.(creature.id, a)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors ${on ? 'bg-[#1a3a6b]/15 border-[#1a3a6b]/45 text-[#1a3a6b]' : 'bg-white/60 border-[#8b6914]/25 text-[#8a6d50]'} ${readOnly ? 'cursor-default' : 'hover:border-[#1a3a6b]'}`}
                        >
                          {PROF_ABBR[a] || a}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex-1 min-w-[140px]">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#6b4c2a] mb-1">Armas</div>
                  <div className="flex flex-wrap gap-1">
                    {WEAPON_PROFS.map(w => {
                      const on = (creature.weaponProf || []).includes(w);
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() => !readOnly && onToggleWeaponProf?.(creature.id, w)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors ${on ? 'bg-[#1a3a6b]/15 border-[#1a3a6b]/45 text-[#1a3a6b]' : 'bg-white/60 border-[#8b6914]/25 text-[#8a6d50]'} ${readOnly ? 'cursor-default' : 'hover:border-[#1a3a6b]'}`}
                        >
                          {PROF_ABBR[w] || w}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── COMBATE TAB ── */}
      {activeTab === 'combate' && (() => {
        const indexedEntries = (creature.weapons || []).map((w, idx) => ({
          weapon: w,
          idx,
          kind: getEntryKind(w, creature.type),
          isEmpty: isWeaponEntryEmpty(w),
        }));
        const hiddenEmptyCount = indexedEntries.filter(
          e => e.isEmpty && e.idx !== editingAttackIdx && e.idx !== openWeaponCalcIdx
        ).length;
        const visibleEntries = indexedEntries.filter(
          e => !e.isEmpty || e.idx === editingAttackIdx || e.idx === openWeaponCalcIdx
        );
        const weaponEntries = visibleEntries.filter(e => e.kind === 'weapon');
        const attackEntries = visibleEntries.filter(e => e.kind === 'attack');
        const condWarnings = getConditionCombatWarnings(creature.conditions, creature.exhaustionLevel);
        const passiveTraits = parsePassiveTraits(creature.actionDescription);
        const quickCombatItems = (creature.items || []).filter(isQuickCombatItem);

        const renderRollButtons = (weapon, precomputed = null) => {
          const calc = precomputed || computeWeaponRolls(weapon, creature, {
            fallbackCategory: WEAPON_CATEGORY_MAP[weapon.name] || null,
            fallbackProficiency: weapon.proficiency || WEAPON_PROF_MAP[weapon.name] || 'martial',
          });

          let atkBtn = null;
          if (calc.hitDisplay && /^[+-]?\d+$/.test(calc.hitDisplay)) {
            const numericHit = parseInt(calc.hitDisplay.replace('+', ''), 10);
            const notation = numericHit >= 0 ? `1d20+${numericHit}` : `1d20${numericHit}`;
            atkBtn = (
              <button
                type="button"
                className="dice-roll-btn dice-roll-btn-atk"
                title={`Tirar ataque: ${notation}${calc.hitBreakdown ? ` (${calc.hitBreakdown})` : ''}`}
                onClick={e => { e.stopPropagation(); rollDice(notation, `Ataque — ${weapon.name || 'Ataque'}`); }}
              >
                <i className="ph-bold ph-crosshair"></i>
                <span>ATQ</span>
              </button>
            );
          }

          const dmgBtn = calc.hasDmgRoll ? (
            <button
              type="button"
              className="dice-roll-btn dice-roll-btn-dmg"
              title={`Tirar daño: ${calc.dmgNotation}${calc.dmgBreakdown ? ` (${calc.dmgBreakdown})` : ''}`}
              onClick={e => { e.stopPropagation(); rollDice(calc.dmgNotation, `Daño — ${weapon.name || 'Ataque'}`, null, calc.effectiveComps); }}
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

        const renderDmgInput = (weapon, idx, placeholder = 'Daño y tipo', componentsOverride = null) => (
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
            <DamageFormulaIcons dmgString={weapon.dmg} componentsOverride={componentsOverride} large={isPlayerView} />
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
                <WeaponsHeaderIcon className="w-4 h-4 text-[#7a3c10] flex-shrink-0" />
                <span className="text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  Armas {weaponEntries.length > 0 ? `(${weaponEntries.length})` : ''}
                </span>
                <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed.weapons ? '' : 'rotate-180'}`}></i>
              </button>
              {!isPlayerView && (
              <div className="relative" onClick={e => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => { setOpenWeaponMenuIdx(null); setWeaponAddMenuOpen(v => !v); }}
                  className="inline-flex items-center gap-1 text-[10px] uppercase font-bold px-2 py-1 rounded-lg bg-[#e8d4a8]/75 hover:bg-[#d8c290] text-[#5c3317] border border-[#8b6914]/35 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[10px]"></i>
                  <span>Añadir</span>
                  <i className={`ph-bold ph-caret-down text-[9px] transition-transform ${weaponAddMenuOpen ? 'rotate-180' : ''}`}></i>
                </button>
                {weaponAddMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 w-48 rounded-lg bg-[#f0e6cc] border border-[#8b6914]/60 shadow-xl py-1 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setWeaponAddMenuOpen(false);
                        setCollapsed(p => ({ ...p, weapons: false }));
                        setWeaponPickerIdx(-1);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#2c1a0e] font-semibold flex items-center gap-2 transition-colors"
                    >
                      <i className="ph-bold ph-book-open text-xs text-[#7a3c10]"></i>
                      Del catálogo / Módulos
                    </button>
                    {!isPlayerView && (
                      <button
                        type="button"
                        onClick={() => {
                          setWeaponAddMenuOpen(false);
                          setCollapsed(p => ({ ...p, weapons: false }));
                          setCardForgeState({
                            initialCard: null,
                            defaultKind: 'weapon',
                            initialMode: 'edit',
                            readOnly: false,
                            target: { kind: 'newWeapon' },
                          });
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#4a1c6b] font-semibold flex items-center gap-2 transition-colors"
                      >
                        <i className="ph-bold ph-plus-circle text-xs"></i>
                        Crear arma nueva
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setWeaponAddMenuOpen(false);
                        setCollapsed(p => ({ ...p, weapons: false }));
                        onAddWeapon(creature.id, { kind: 'weapon', name: '', hit: '', magicBonus: 0, addModToDmg: true, dmg: '', description: '', hitStat: '' });
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#6b4c2a] font-semibold flex items-center gap-2 border-t border-[#8b6914]/20 mt-0.5 pt-1.5 transition-colors"
                    >
                      <i className="ph-bold ph-lightning text-xs"></i>
                      Arma rápida en línea
                    </button>
                  </div>
                )}
              </div>
              )}
            </div>

            {weaponSaveMsg && (
              <div className="mb-2 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#1a5c2a]/12 text-[#1a5c2a] border border-[#1a5c2a]/35 flex items-center gap-1.5">
                <i className="ph-bold ph-check-circle text-xs flex-shrink-0"></i>
                <span className="truncate">{weaponSaveMsg}</span>
              </div>
            )}

            {!collapsed.weapons && (
              weaponEntries.length === 0 ? (
                <p className="text-[11px] text-[#8a6d50] italic ml-1 mb-1">
                  Sin armas equipadas.
                </p>
              ) : (
                <div className={`grid grid-cols-1 ${narrow ? '' : 'sm:grid-cols-2'} gap-2`}>
                  {(() => {
                    const ammoItems = (creature.items || []).filter(isAmmoItem);
                    return weaponEntries.map(({ weapon, idx }) => {
                    const rangeLabel = weapon.range || WEAPON_RANGE_MAP[weapon.name] || null;
                    const wCat = inferWeaponCategory(weapon, WEAPON_CATEGORY_MAP[weapon.name] || null);
                    const wProf = weapon.proficiency || WEAPON_PROF_MAP[weapon.name] || 'martial';
                    const mastery = weapon.mastery || WEAPON_MASTERY_MAP[weapon.name];
                    const supportsAmmo = weaponSupportsAmmo(weapon, WEAPON_CATEGORY_MAP[weapon.name] || null);
                    const selectedAmmo = supportsAmmo && weapon.selectedAmmoId
                      ? (ammoItems.find(it => it.id === weapon.selectedAmmoId) || null)
                      : null;
                    const activeAmmo = selectedAmmo && (Number(selectedAmmo.quantity) || 0) > 0 ? selectedAmmo : null;
                    const baseCalc = computeWeaponRolls(weapon, creature, { fallbackCategory: WEAPON_CATEGORY_MAP[weapon.name] || null, fallbackProficiency: wProf });
                    const calc = applyAmmoToWeaponCalc(baseCalc, activeAmmo);
                    const consumeActiveAmmo = () => {
                      if (!activeAmmo || !onUpdateItem) return;
                      const curQty = Number(activeAmmo.quantity) || 0;
                      const nextQty = Math.max(0, curQty - 1);
                      onUpdateItem(creature.id, activeAmmo.id, 'quantity', nextQty);
                      if (nextQty <= 0) {
                        onUpdateWeapon(creature.id, idx, 'selectedAmmoId', '');
                      }
                    };
                    const calcOpen = openWeaponCalcIdx === idx;
                    const hasCard = hasRichCardData(weapon);
                    const levelsList = Array.isArray(weapon.levels) ? weapon.levels : [];
                    const hasLevels = levelsList.length > 0;
                    const curLevel = Number(weapon.currentLevel) || 0;
                    const levelsExpanded = Boolean(expandedWeaponLevels[idx]);
                    const chargesMax = Number(weapon.charges?.max) || 0;
                    const chargesCur = Math.max(0, Math.min(chargesMax, Number(weapon.charges?.current ?? chargesMax) || 0));
                    const menuOpen = openWeaponMenuIdx === idx;
                    const RARITY_BORDER_L = {
                      'Poco común': 'border-l-[#1a5c2a]',
                      'Raro':       'border-l-[#1a3a6b]',
                      'Muy raro':   'border-l-[#4a1c6b]',
                      'Legendario': 'border-l-[#c2410c]',
                      'Artefacto':  'border-l-[#7a1c1c]',
                    };
                    const borderAccent = (weapon.rarity && RARITY_BORDER_L[weapon.rarity])
                      || (wCat === 'ranged' ? 'border-l-[#1a5c8b]' : 'border-l-[#7a3c10]');
                    const nameHasMagicSuffix = calc.magicBonus !== 0 && new RegExp(`\\${formatSigned(calc.magicBonus)}\\s*$`).test((weapon.name || '').trim());

                    const weaponCardData = {
                      ...weapon,
                      itemKind: 'weapon',
                      category: wCat,
                      proficiency: wProf,
                      range: rangeLabel || weapon.range || '',
                      mastery: mastery || '',
                    };

                    const openWeaponCard = () => setCardForgeState({
                      initialCard: weaponCardData,
                      defaultKind: 'weapon',
                      initialMode: 'edit',
                      readOnly: isPlayerView,
                      target: { kind: 'weapon', idx },
                    });

                    const openWeaponQuickView = () => setQuickViewCardState({
                      card: weaponCardData,
                      onEdit: isPlayerView ? null : () => {
                        setQuickViewCardState(null);
                        openWeaponCard();
                      },
                    });

                    return (
                      <div key={idx} className={`group/weapon flex flex-col gap-1.5 bg-[#faf4e8]/85 rounded-lg p-2 border border-[#8b6914]/30 border-l-[3px] ${borderAccent}`}>
                        {/* Row 1 (full width): Artwork/Icon + roomy Name + Quick-View Card + Menu */}
                        <div className="flex items-center gap-1.5 pb-1 border-b border-[#8b6914]/15">
                          {weapon.cardImage ? (
                            <button
                              type="button"
                              onClick={openWeaponQuickView}
                              className="w-7 h-7 rounded-md overflow-hidden border border-[#8b6914]/60 shadow-sm hover:scale-105 transition-transform flex-shrink-0 bg-[#1b120b]"
                              title="Ver carta de esta arma"
                            >
                              <img
                                src={weapon.cardImage}
                                alt={weapon.name || 'Arma'}
                                className="w-full h-full object-cover block"
                                style={{ objectPosition: `50% ${typeof weapon.imagePosY === 'number' ? weapon.imagePosY : 50}%` }}
                              />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setWeaponPickerIdx(idx)}
                              className={`${wCat === 'ranged' ? 'text-[#1a5c8b] hover:text-[#1a3a6b]' : 'text-[#7a3c10] hover:text-[#a04010]'} transition-colors flex-shrink-0`}
                              title="Cambiar arma desde el catálogo"
                            >
                              <WeaponIcon name={weapon.name} category={wCat} className="w-[18px] h-[18px]" />
                            </button>
                          )}

                          <div className="flex-1 min-w-0 flex items-center gap-1">
                            <input
                              type="text"
                              placeholder="Nombre del arma..."
                              value={weapon.name || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'name', e.target.value)}
                              className="flex-1 min-w-0 bg-transparent text-xs px-1 py-0.5 border-b border-transparent hover:border-[#8b6914]/35 focus:border-[#8b6914] focus:outline-none text-[#2c1a0e] font-bold placeholder-[#a08060]"
                            />
                            {calc.magicBonus !== 0 && !nameHasMagicSuffix && (
                              <span
                                className="text-xs font-mono font-black text-[#8b6914] flex-shrink-0 select-none"
                                title={`Bono mágico ${formatSigned(calc.magicBonus)} aplicado a ataque y daño`}
                              >
                                {formatSigned(calc.magicBonus)}
                              </span>
                            )}
                          </div>

                          {/* 1-click Quick Card Preview button */}
                          <button
                            type="button"
                            onClick={openWeaponQuickView}
                            className={`p-1 rounded transition-colors flex-shrink-0 ${
                              hasCard
                                ? 'text-[#4a1c6b] hover:bg-[#4a1c6b]/15'
                                : 'text-[#8a6d50] hover:text-[#5c3317] hover:bg-[#e8d4a8]'
                            }`}
                            title="Ver carta del arma (imagen, habilidades, alcance, rareza)"
                            aria-label="Ver carta del arma"
                          >
                            <i className={`ph-${hasCard ? 'fill' : 'bold'} ph-cards text-sm`}></i>
                          </button>

                          {/* Single clean dropdown menu trigger */}
                          <div className="relative flex-shrink-0" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => { setWeaponAddMenuOpen(false); setOpenWeaponMenuIdx(menuOpen ? null : idx); }}
                              className={`p-1 rounded transition-colors ${
                                menuOpen
                                  ? 'bg-[#3d2512] text-[#f2e0b6]'
                                  : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                              }`}
                              title="Opciones del arma (editar, cálculo, guardar, mover, eliminar)"
                              aria-label="Opciones del arma"
                            >
                              <i className="ph-bold ph-dots-three-vertical text-sm"></i>
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 top-full mt-1 w-48 rounded-lg bg-[#f0e6cc] border border-[#8b6914]/60 shadow-xl py-1 z-30 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenWeaponMenuIdx(null);
                                    if (isPlayerView) openWeaponQuickView();
                                    else openWeaponCard();
                                  }}
                                  className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#4a1c6b] font-semibold flex items-center gap-2 transition-colors"
                                >
                                  <i className={`ph-bold ${isPlayerView ? 'ph-cards' : 'ph-pencil-simple'} text-xs`}></i>
                                  {isPlayerView ? 'Ver / Imprimir carta' : 'Editar arma / Carta'}
                                </button>
                                {!isPlayerView && (
                                  <button
                                    type="button"
                                    onClick={() => { setOpenWeaponMenuIdx(null); setOpenWeaponCalcIdx(idx); }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#1a3a6b] font-semibold flex items-center gap-2 transition-colors"
                                  >
                                    <i className="ph-bold ph-sliders text-xs"></i>
                                    Ajustar cálculo / bono
                                  </button>
                                )}
                                {!isPlayerView && weapon.name?.trim() && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenWeaponMenuIdx(null);
                                      setSavingWeapon({ weapon: { ...weapon, category: wCat, mastery: mastery || null }, category: wCat });
                                    }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#1a5c2a] font-semibold flex items-center gap-2 transition-colors"
                                  >
                                    <i className="ph-bold ph-folder-simple-plus text-xs"></i>
                                    Guardar en módulo
                                  </button>
                                )}
                                {!isPlayerView && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => { setOpenWeaponMenuIdx(null); setWeaponPickerIdx(idx); }}
                                      className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#2c1a0e] font-semibold flex items-center gap-2 transition-colors"
                                    >
                                      <i className="ph-bold ph-swap text-xs text-[#7a3c10]"></i>
                                      Cambiar del catálogo
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setOpenWeaponMenuIdx(null); onUpdateWeapon(creature.id, idx, 'kind', 'attack'); }}
                                      className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#2c1a0e] font-semibold flex items-center gap-2 transition-colors"
                                    >
                                      <i className="ph-bold ph-arrows-left-right text-xs text-[#7a1c1c]"></i>
                                      Mover a Ataques
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setOpenWeaponMenuIdx(null); onRemoveWeapon(creature.id, idx); }}
                                      className="w-full text-left px-3 py-1.5 hover:bg-[#7a1c1c]/12 text-[#7a1c1c] font-semibold flex items-center gap-2 border-t border-[#8b6914]/20 mt-0.5 pt-1.5 transition-colors"
                                    >
                                      <i className="ph-bold ph-trash text-xs"></i>
                                      Eliminar arma
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Row 2: Direct-roll Attack & Damage blocks (no duplicate ATQ/DMG buttons!) */}
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-stretch gap-1.5">
                              {/* Direct-roll Attack button (+9) + anchored Weapon Config popover */}
                              <div className="relative flex-shrink-0 flex" onClick={e => e.stopPropagation()}>
                                {(() => {
                                  const canRollAtk = Boolean(calc.hitDisplay && /^[+-]?\d+$/.test(calc.hitDisplay));
                                  const atkNotation = canRollAtk
                                    ? (() => {
                                        const n = parseInt(calc.hitDisplay.replace('+', ''), 10);
                                        return n >= 0 ? `1d20+${n}` : `1d20${n}`;
                                      })()
                                    : null;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenWeaponMenuIdx(null);
                                        setWeaponAddMenuOpen(false);
                                        if (atkNotation) {
                                          if (autoDice) {
                                            rollDice(atkNotation, `Ataque — ${weapon.name || 'Arma'}${activeAmmo ? ` (${activeAmmo.name})` : ''}`);
                                            consumeActiveAmmo();
                                          }
                                          } else if (!isPlayerView) {
                                            setOpenWeaponCalcIdx(calcOpen ? null : idx);
                                          }
                                      }}
                                      title={
                                        atkNotation
                                          ? `Clic para tirar ataque (${atkNotation})${calc.hitBreakdown ? ` · ${calc.hitBreakdown}` : ''}${autoDice && activeAmmo ? ` · Descuenta 1 ${activeAmmo.name}` : ''}`
                                          : 'Clic para configurar ataque'
                                      }
                                      className={`min-w-[4.1rem] px-2.5 py-1.5 rounded-lg border text-center transition-all active:scale-95 flex flex-col items-center justify-center leading-none ${
                                        calcOpen
                                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                                          : calc.hasManualHit
                                            ? 'bg-[#e8d4a8]/75 hover:bg-[#d8c290] border-[#8b6914]/55 text-[#5c3317]'
                                            : 'bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 border-[#1a3a6b]/40 text-[#1a3a6b]'
                                      }`}
                                    >
                                      <span className="text-sm font-mono font-black">
                                        {calc.hitDisplay || '+Atq'}
                                      </span>
                                      <span className={`inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 ${
                                        calcOpen
                                          ? 'text-[#f2d08b]'
                                          : calc.hasManualHit
                                            ? 'text-[#7a3c10]'
                                            : 'text-[#1a3a6b]/80'
                                      }`}>
                                        <i className="ph-bold ph-crosshair text-[8px]"></i>
                                        {calc.hasManualHit ? 'Manual' : (STAT_LABELS[calc.statKey] || 'ATQ')}
                                      </span>
                                    </button>
                                  );
                                })()}

                                {calcOpen && (
                                  <div className="absolute left-0 top-full mt-1 w-64 rounded-xl bg-[#f0e6cc] border border-[#8b6914]/70 shadow-2xl p-2.5 z-40 space-y-2.5 text-xs">
                                    <div className="flex items-center justify-between border-b border-[#8b6914]/25 pb-1">
                                      <span className="font-cinzel text-[10px] font-black uppercase text-[#5c3317]">
                                        Cálculo de Arma
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setOpenWeaponCalcIdx(null)}
                                        className="text-[#6b4c2a] hover:text-[#2c1a0e]"
                                      >
                                        <i className="ph-bold ph-x text-xs"></i>
                                      </button>
                                    </div>

                                    {/* Explicit Auto vs Manual mode toggle */}
                                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#e8d4a8]/70 border border-[#8b6914]/30">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const updated = (creature.weapons || []).map((w, i) => {
                                            if (i !== idx) return w;
                                            const copy = { ...w, hit: '' };
                                            delete copy.hitProficient;
                                            return copy;
                                          });
                                          onUpdate(creature.id, { weapons: updated });
                                        }}
                                        className={`inline-flex items-center justify-center gap-1 py-1 px-2 rounded-md text-[10px] font-bold transition-colors ${
                                          !calc.hasManualHit
                                            ? 'bg-[#1a3a6b] text-[#f2e0b6] shadow-sm'
                                            : 'text-[#5c3317] hover:bg-[#faf4e8]/60'
                                        }`}
                                      >
                                        <i className="ph-bold ph-calculator text-[11px]"></i>
                                        Automático
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!calc.hasManualHit) {
                                            const seed = calc.hitTotal !== null ? formatSigned(calc.hitTotal - calc.magicBonus) : '+0';
                                            onUpdateWeapon(creature.id, idx, 'hit', seed);
                                          }
                                        }}
                                        className={`inline-flex items-center justify-center gap-1 py-1 px-2 rounded-md text-[10px] font-bold transition-colors ${
                                          calc.hasManualHit
                                            ? 'bg-[#7a3c10] text-[#f2e0b6] shadow-sm'
                                            : 'text-[#5c3317] hover:bg-[#faf4e8]/60'
                                        }`}
                                      >
                                        <i className="ph-bold ph-pencil-simple text-[11px]"></i>
                                        Manual
                                      </button>
                                    </div>

                                    {/* Base damage formula input (moved here so the card never duplicates damage text) */}
                                    {!isPlayerView && (
                                      <div className="space-y-1">
                                        <span className="block text-[10px] font-bold text-[#6b4c2a]">Daño base del arma</span>
                                        <div className="relative">
                                          <input
                                            type="text"
                                            placeholder="ej. 1d8 Perforante"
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
                                            className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1 text-xs font-mono text-[#7a1c1c] placeholder-[#a08060] focus:outline-none focus:border-[#7a1c1c]"
                                          />
                                          {dmgPopup?.idx === idx && dmgPopup.suggestions.length > 0 && (
                                            <div className="absolute top-full left-0 right-0 mt-0.5 bg-[#2c1a0e] rounded shadow-xl z-50 overflow-hidden border border-[#8b6914]/40 max-h-40 overflow-y-auto">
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
                                      </div>
                                    )}

                                    {/* Weapon Magic Bonus (+0, +1, +2, +3...) — applies in both modes */}
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        <div className="text-[11px] font-bold text-[#2c1a0e]">Bono del arma</div>
                                        <div className="text-[9px] text-[#6b4c2a]">Suma a ataque y daño</div>
                                      </div>
                                      <div className="inline-flex items-center bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg overflow-hidden">
                                        <button
                                          type="button"
                                          onClick={() => onUpdateWeapon(creature.id, idx, 'magicBonus', Math.max(-5, calc.magicBonus - 1))}
                                          className="w-6 h-6 flex items-center justify-center bg-[#e8d4a8]/70 hover:bg-[#d8c290] text-[#2c1a0e] font-bold"
                                        >−</button>
                                        <span className="w-8 text-center font-mono font-black text-xs text-[#8b6914]">
                                          {calc.magicBonus >= 0 ? `+${calc.magicBonus}` : calc.magicBonus}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => onUpdateWeapon(creature.id, idx, 'magicBonus', Math.min(10, calc.magicBonus + 1))}
                                          className="w-6 h-6 flex items-center justify-center bg-[#e8d4a8]/70 hover:bg-[#d8c290] text-[#2c1a0e] font-bold"
                                        >+</button>
                                      </div>
                                    </div>

                                    {!calc.hasManualHit ? (
                                      <>
                                        {/* Ability score & Melee/Ranged category */}
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[11px] font-bold text-[#2c1a0e]">Atributo</span>
                                          <select
                                            value={weapon.hitStat || ''}
                                            onChange={e => onUpdateWeapon(creature.id, idx, 'hitStat', e.target.value)}
                                            className="bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-0.5 text-[11px] font-bold text-[#2c1a0e]"
                                          >
                                            <option value="">Auto ({STAT_LABELS[calc.statKey] || 'FUE'})</option>
                                            {[['str','FUE'],['dex','DES'],['con','CON'],['int','INT'],['wis','SAB'],['cha','CAR']].map(([k,l]) => (
                                              <option key={k} value={k}>{l}</option>
                                            ))}
                                          </select>
                                        </div>

                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-[11px] font-bold text-[#2c1a0e]">Alcance / Tipo</span>
                                          <select
                                            value={wCat}
                                            onChange={e => onUpdateWeapon(creature.id, idx, 'category', e.target.value)}
                                            className="bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-0.5 text-[11px] font-bold text-[#2c1a0e]"
                                          >
                                            <option value="melee">Cuerpo a cuerpo</option>
                                            <option value="ranged">A distancia</option>
                                          </select>
                                        </div>

                                        {/* Proficiency & Add MOD to damage checkboxes */}
                                        <div className="flex flex-col gap-1">
                                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2c1a0e] cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={calc.proficient}
                                              onChange={e => onUpdateWeapon(creature.id, idx, 'hitProficient', e.target.checked)}
                                              className="accent-[#1a3a6b]"
                                            />
                                            <span>Competente (+{calc.profBonus})</span>
                                          </label>
                                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2c1a0e] cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={calc.addModToDmg}
                                              onChange={e => onUpdateWeapon(creature.id, idx, 'addModToDmg', e.target.checked)}
                                              className="accent-[#7a1c1c]"
                                            />
                                            <span>Sumar MOD al daño</span>
                                          </label>
                                        </div>

                                        {/* Helpful 1-click cleaner if legacy damage already has +N baked in */}
                                        {(() => {
                                          const bakedMatch = String(weapon.dmg || '').match(/^(\d*d\d+)\s*([+-]\s*\d+)/i);
                                          if (!bakedMatch) return null;
                                          const cleaned = String(weapon.dmg).replace(/^(\d*d\d+)\s*[+-]\s*\d+/i, '$1').trim();
                                          return (
                                            <div className="text-[10px] bg-[#8b6914]/12 border border-[#8b6914]/35 rounded-lg p-1.5 space-y-1 text-[#5c3317]">
                                              <div>Tu daño ya trae <strong>{bakedMatch[2].replace(/\s+/g, '')}</strong> fijo. Para calcularlo automático:</div>
                                              <button
                                                type="button"
                                                onClick={() => onUpdateWeapon(creature.id, idx, 'dmg', cleaned)}
                                                className="w-full text-center py-0.5 px-2 rounded bg-[#8b6914] hover:bg-[#705310] text-[#f2e0b6] font-bold text-[10px] transition-colors"
                                              >
                                                Dejar daño base «{cleaned}»
                                              </button>
                                            </div>
                                          );
                                        })()}

                                        {calc.statMod === null && (
                                          <div className="text-[10px] text-[#7a1c1c] bg-[#7a1c1c]/10 border border-[#7a1c1c]/25 rounded px-2 py-1">
                                            Esta criatura no tiene puntuación en <strong>{STAT_LABELS[calc.statKey]}</strong> (pestaña Perfil).
                                          </div>
                                        )}
                                      </>
                                    ) : (
                                      <div className="flex items-center justify-between gap-2 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded-lg px-2.5 py-2">
                                        <span className="text-[11px] font-bold text-[#5c3317]">Ataque fijo</span>
                                        <input
                                          type="text"
                                          placeholder="+5"
                                          value={weapon.hit || ''}
                                          autoFocus
                                          onChange={e => onUpdateWeapon(creature.id, idx, 'hit', e.target.value)}
                                          className="w-16 text-center bg-white border border-[#8b6914]/45 rounded px-1.5 py-1 text-xs font-mono font-bold text-[#1a3a6b] focus:outline-none focus:border-[#7a3c10]"
                                        />
                                      </div>
                                    )}

                                    {/* Ammo / Thrown property toggle (works in both Auto & Manual modes) */}
                                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2c1a0e] cursor-pointer pt-0.5">
                                      <input
                                        type="checkbox"
                                        checked={supportsAmmo}
                                        onChange={e => {
                                          const checked = e.target.checked;
                                          onUpdateWeapon(creature.id, idx, 'usesAmmo', checked);
                                          if (!checked && weapon.selectedAmmoId) {
                                            onUpdateWeapon(creature.id, idx, 'selectedAmmoId', '');
                                          }
                                        }}
                                        className="accent-[#8b6914]"
                                      />
                                      <span>Usa munición / arrojadiza</span>
                                    </label>

                                    {/* Per-weapon strikes per Attack action (Auto = class/level or Multiataque text) */}
                                    <div className="flex items-center justify-between gap-2 bg-[#faf4e8]/80 border border-[#8b6914]/25 rounded-lg px-2 py-1.5">
                                      <span className="text-[10.5px] font-bold text-[#5c3317]">Golpes / Acción</span>
                                      <div className="inline-flex items-center gap-0.5">
                                        {[
                                          { v: 0, label: 'Auto' },
                                          { v: 1, label: '1' },
                                          { v: 2, label: '2' },
                                          { v: 3, label: '3' },
                                          { v: 4, label: '4' },
                                        ].map(opt => {
                                          const curHits = Number(weapon.hits) || 0;
                                          const active = curHits === opt.v;
                                          return (
                                            <button
                                              key={opt.v}
                                              type="button"
                                              onClick={() => onUpdateWeapon(creature.id, idx, 'hits', opt.v === 0 ? '' : opt.v)}
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                                active
                                                  ? 'bg-[#8b6914] text-[#f2e0b6] border-[#8b6914]'
                                                  : 'bg-white text-[#6b4c2a] border-[#8b6914]/30 hover:border-[#8b6914]'
                                              }`}
                                              title={opt.v === 0 ? 'Automático (por clase/nivel en PJ o texto de Multiataque)' : `Esta arma realiza ${opt.v} ${opt.v === 1 ? 'golpe' : 'golpes'} por acción`}
                                            >
                                              {opt.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {/* Optional independent Extra Atk / Extra Dmg (feats, spells, Rage, etc.) */}
                                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                      <div className="flex items-center justify-between gap-1 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded px-1.5 py-1">
                                        <span className="text-[10px] font-bold text-[#6b4c2a]">Extra Atq</span>
                                        <input
                                          type="number"
                                          min="-10"
                                          max="20"
                                          value={weapon.extraAtk || 0}
                                          onChange={e => onUpdateWeapon(creature.id, idx, 'extraAtk', parseInt(e.target.value, 10) || 0)}
                                          className="w-10 text-center bg-white border border-[#8b6914]/35 rounded text-[11px] font-mono font-bold text-[#1a3a6b] focus:outline-none"
                                        />
                                      </div>
                                      <div className="flex items-center justify-between gap-1 bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded px-1.5 py-1">
                                        <span className="text-[10px] font-bold text-[#6b4c2a]">Extra Daño</span>
                                        <input
                                          type="number"
                                          min="-10"
                                          max="20"
                                          value={weapon.extraDmg || 0}
                                          onChange={e => onUpdateWeapon(creature.id, idx, 'extraDmg', parseInt(e.target.value, 10) || 0)}
                                          className="w-10 text-center bg-white border border-[#8b6914]/35 rounded text-[11px] font-mono font-bold text-[#7a1c1c] focus:outline-none"
                                        />
                                      </div>
                                    </div>

                                    {calc.activeStyleBadges.length > 0 && (
                                      <div className="flex items-center gap-1 flex-wrap">
                                        {calc.activeStyleBadges.map(st => (
                                          <span
                                            key={st}
                                            className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/12 text-[#1a5c2a] border border-[#1a5c2a]/35"
                                          >
                                            <i className="ph-bold ph-medal text-[9px]"></i>
                                            {st}
                                          </span>
                                        ))}
                                      </div>
                                    )}

                                    {calc.hitBreakdown && (
                                      <div className="text-[10px] text-[#5c3317] bg-[#faf4e8]/80 rounded px-2 py-1 border border-[#8b6914]/25">
                                        <div><strong>Atq:</strong> {calc.hitBreakdown}</div>
                                        {calc.dmgNotation && (
                                          <div><strong>Daño:</strong> {calc.dmgNotation}</div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>

                              {/* Direct-roll Damage button (clicks roll 3D damage directly; opens config if empty) */}
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation();
                                  setOpenWeaponMenuIdx(null);
                                  setWeaponAddMenuOpen(false);
                                  if (calc.hasDmgRoll) {
                                    rollDice(calc.dmgNotation, `Daño — ${weapon.name || 'Arma'}${activeAmmo ? ` (${activeAmmo.name})` : ''}`, null, calc.effectiveComps);
                                  } else if (!isPlayerView) {
                                    setOpenWeaponCalcIdx(calcOpen ? null : idx);
                                  }
                                }}
                                title={
                                  calc.hasDmgRoll
                                    ? `Clic para tirar daño (${calc.dmgNotation})${calc.dmgBreakdown ? ` · ${calc.dmgBreakdown}` : ''}`
                                    : 'Clic para configurar el daño del arma'
                                }
                                className="flex-1 min-w-0 overflow-hidden px-2.5 py-1.5 rounded-lg border border-[#7a1c1c]/30 bg-[#7a1c1c]/8 hover:bg-[#7a1c1c]/16 transition-all active:scale-[0.98] text-left flex flex-col justify-center min-h-[2.6rem]"
                              >
                                {calc.effectiveComps.length > 0 ? (
                                  <>
                                    <DamageFormulaIcons
                                      dmgString={weapon.dmg}
                                      componentsOverride={calc.effectiveComps}
                                      showDiceText
                                    />
                                    <span className="inline-flex items-center gap-1 text-[8px] font-bold uppercase tracking-tight text-[#8a6d50] mt-0.5 truncate">
                                      <i className="ph-bold ph-sword text-[8px] text-[#7a1c1c]"></i>
                                      <span>Daño{calc.dmgBreakdown ? ` · ${calc.dmgBreakdown}` : ''}</span>
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-[10px] text-[#a08060] italic">
                                    + Configurar daño…
                                  </span>
                                )}
                              </button>
                            </div>

                            {/* Compact Ammo / Thrown selector (auto-applies +bonus & extra damage dice, consumes -1 on attack or click) */}
                            {supportsAmmo && ammoItems.length > 0 && (
                              <div className="space-y-1 pt-0.5" onClick={e => e.stopPropagation()}>
                                <div className="flex items-center gap-1.5">
                                  <div className="flex-1 min-w-0 flex items-center gap-1 bg-[#faf4e8]/85 border border-[#8b6914]/35 rounded-md px-1.5 py-0.5">
                                    <i className={`ph-bold ph-crosshair text-[11px] flex-shrink-0 ${activeAmmo ? 'text-[#7a1c1c]' : 'text-[#8a6d50]'}`}></i>
                                    <select
                                      value={activeAmmo ? activeAmmo.id : ''}
                                      onChange={e => onUpdateWeapon(creature.id, idx, 'selectedAmmoId', e.target.value)}
                                      disabled={readOnly}
                                      title="Elegir munición o proyectil activo (aplica sus bonos y dados automáticamente)"
                                      className="flex-1 min-w-0 bg-transparent text-[10.5px] font-semibold text-[#2c1a0e] focus:outline-none truncate cursor-pointer disabled:opacity-60"
                                    >
                                      <option value="">Munición normal (sin límite)</option>
                                      {ammoItems.map(it => {
                                        const qty = Number(it.quantity) || 0;
                                        const eff = parseAmmoEffect(it);
                                        const detail = eff.summary ? ` · ${eff.summary}` : '';
                                        const suffix = qty <= 0 ? ' · Agotada' : '';
                                        return (
                                          <option key={it.id} value={it.id} disabled={qty <= 0}>
                                            {it.name} (×{qty}{detail}{suffix})
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </div>
                                  {activeAmmo && !readOnly && (
                                    <button
                                      type="button"
                                      onClick={consumeActiveAmmo}
                                      title={
                                        autoDice
                                          ? `Gastar 1 ${activeAmmo.name} manualmente (tirar Ataque ya descuenta 1 automáticamente)`
                                          : `Disparar / lanzar y descontar 1 ${activeAmmo.name}`
                                      }
                                      className={`flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors ${
                                        autoDice
                                          ? 'bg-[#e8d4a8]/70 hover:bg-[#d8c290] border-[#8b6914]/40 text-[#5c3317]'
                                          : 'bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/22 border-[#7a1c1c]/40 text-[#7a1c1c]'
                                      }`}
                                    >
                                      <span>{autoDice ? '−1' : 'Usar −1'}</span>
                                    </button>
                                  )}
                                </div>
                                {activeAmmo && calc.ammoEffect?.note && (
                                  <div className="text-[10px] text-[#5c3317] bg-[#8b6914]/10 border border-[#8b6914]/25 rounded px-1.5 py-0.5 leading-snug">
                                    <i className="ph-bold ph-sparkle text-[10px] text-[#8b6914] mr-1"></i>
                                    {calc.ammoEffect.note}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Minimal inline strip: only mastery / evolving levels (range, rarity, abilities & notes live inside Quick Card View) */}
                            {(mastery || hasLevels) && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-[#6b4c2a]">
                                {mastery && (
                                  <div className="relative group/mastery inline-flex items-center">
                                    <span className="font-bold text-[#8b6914] underline decoration-dotted underline-offset-2 cursor-help select-none">
                                      {mastery}
                                    </span>
                                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-2 shadow-xl z-20 pointer-events-none invisible group-hover/mastery:visible opacity-0 group-hover/mastery:opacity-100 transition-opacity duration-150">
                                      <div className="font-bold mb-0.5">{mastery}</div>
                                      <div className="leading-snug opacity-90">{formatDistances(MASTERY_DESCRIPTIONS[mastery], distanceUnit)}</div>
                                      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#2c1a0e]"></div>
                                    </div>
                                  </div>
                                )}
                                {mastery && hasLevels && (
                                  <span className="opacity-40 select-none">·</span>
                                )}
                                {hasLevels && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedWeaponLevels(p => ({ ...p, [idx]: !p[idx] }))}
                                    className="inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-0 rounded-full bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/22 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                                    title="Ver o avanzar niveles evolutivos del arma"
                                  >
                                    <i className="ph-bold ph-stairs text-[9px]"></i>
                                    <span>{curLevel > 0 ? `Nv. ${curLevel}/${levelsList.length}` : `${levelsList.length} nv.`}</span>
                                    <i className={`ph-bold ph-caret-down text-[8px] transition-transform ${levelsExpanded ? 'rotate-180' : ''}`}></i>
                                  </button>
                                )}
                              </div>
                            )}
                        </div>

                        {/* Optional Charges tracker (interactive dots right on the weapon card) */}
                        {chargesMax > 0 && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#8b6914]/15 text-[10px]">
                            <span className="font-bold text-[#8b6914] truncate">
                              Cargas{weapon.charges?.recharge ? ` · ${weapon.charges.recharge}` : ''}
                            </span>
                            <div className="flex items-center gap-1 flex-wrap">
                              {Array.from({ length: Math.min(12, chargesMax) }, (_, ci) => {
                                const filled = ci < chargesCur;
                                return (
                                  <button
                                    key={ci}
                                    type="button"
                                    onClick={() => {
                                      const nextCur = filled ? ci : ci + 1;
                                      onUpdateWeapon(creature.id, idx, 'charges', { ...weapon.charges, current: nextCur });
                                    }}
                                    title={`${chargesCur}/${chargesMax} cargas (clic para gastar o recargar)`}
                                    className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                                      filled
                                        ? 'bg-[#8b6914] border-[#8b6914]'
                                        : 'bg-transparent border-[#8b6914]/50 hover:border-[#8b6914]'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Optional expandable Evolving Levels section */}
                        {hasLevels && levelsExpanded && (
                          <div className="pt-1.5 mt-0.5 border-t border-[#4a1c6b]/25 space-y-1.5">
                            {!isPlayerView && (
                              <div className="flex items-center justify-between gap-1 text-[10px]">
                                <span className="font-bold text-[#4a1c6b]">Progreso del arma</span>
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateWeapon(creature.id, idx, 'currentLevel', Math.max(0, (curLevel || levelsList.length) - 1))}
                                    className="w-5 h-5 flex items-center justify-center rounded bg-[#e8d4a8] hover:bg-[#d8c290] text-[#2c1a0e] font-bold"
                                    title="Bajar nivel desbloqueado"
                                  >−</button>
                                  <span className="font-mono font-bold text-[#4a1c6b] min-w-[3.2rem] text-center">
                                    {curLevel > 0 ? `Nv. ${curLevel}/${levelsList.length}` : 'Todos'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateWeapon(creature.id, idx, 'currentLevel', Math.min(levelsList.length, curLevel + 1))}
                                    className="w-5 h-5 flex items-center justify-center rounded bg-[#4a1c6b]/15 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] font-bold"
                                    title="Subir nivel desbloqueado"
                                  >+</button>
                                </div>
                              </div>
                            )}
                            <div className="space-y-1">
                              {levelsList.map((lv, li) => {
                                const unlocked = curLevel === 0 || li + 1 <= curLevel;
                                if (isPlayerView && weapon.printUnlockedOnly && !unlocked) return null;
                                return (
                                  <div
                                    key={lv.id || li}
                                    className={`text-[10.5px] leading-snug p-1.5 rounded border ${
                                      unlocked
                                        ? 'bg-[#4a1c6b]/8 border-[#4a1c6b]/25 text-[#2c1a0e]'
                                        : 'bg-[#e8d4a8]/30 border-[#8b6914]/20 text-[#8a6d50] opacity-65'
                                    }`}
                                  >
                                    <div className="font-bold flex items-center gap-1">
                                      <i className={`ph-bold ${unlocked ? 'ph-check-circle text-[#1a5c2a]' : 'ph-lock-simple text-[#8a6d50]'} text-[10px]`}></i>
                                      <span>{lv.levelLabel || `Nivel ${li + 1}`}{lv.title ? `: ${lv.title}` : ''}</span>
                                    </div>
                                    {lv.text && <p className="mt-0.5 whitespace-pre-line">{lv.text}</p>}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  });
                  })()}
                </div>
              )
            )}
          </div>
        );

        const isPlayer = creature.type === 'player';

        const parseAttackRecharge = (raw) => {
          const s = String(raw || '').trim();
          if (!s) return null;
          const usesMatch = s.match(/(\d+)\s*\/\s*(d[ií]a|descanso|corto|largo|combate|turno)/i);
          if (usesMatch) {
            const max = Math.max(1, Math.min(10, parseInt(usesMatch[1], 10)));
            return { kind: 'uses', max, label: s };
          }
          const diceMatch = s.match(/([4-6])(?:\s*[-–]\s*6)?/);
          if (diceMatch && !/\//.test(s)) {
            const min = parseInt(diceMatch[1], 10);
            return { kind: 'dice', min, label: min === 6 ? '6' : `${min}-6` };
          }
          return { kind: 'text', label: s };
        };

        const addNewAttack = () => {
          const nextIdx = (creature.weapons || []).length;
          setCollapsed(p => ({ ...p, attacks: false }));
          onAddWeapon(creature.id, { kind: 'attack', name: '', hit: '', saveDc: '', recharge: '', range: '', dmg: '', description: '' });
          setEditingAttackIdx(nextIdx);
        };

        const attacksSection = (isPlayer && attackEntries.length === 0) ? (
          isPlayerView ? null : (
            <div key="attacks-section" className="flex justify-end -mt-1">
              <button
                type="button"
                onClick={addNewAttack}
                className="text-[10px] font-bold text-[#7a1c1c]/80 hover:text-[#7a1c1c] inline-flex items-center gap-1 transition-colors"
              >
                <i className="ph-bold ph-plus text-[10px]"></i>
                Añadir ataque / acción especial
              </button>
            </div>
          )
        ) : (
          <div key="attacks-section">
            <div className="flex items-center justify-between gap-2 mb-2">
              <button
                type="button"
                onClick={() => toggle('attacks')}
                className="flex items-center gap-1.5 group"
              >
                {combatIcons['target'] ? (
                  <img src={combatIcons['target']} alt="" className="w-4 h-4 svg-type-enemy" />
                ) : (
                  <i className="ph-bold ph-crosshair text-[#7a1c1c] text-sm"></i>
                )}
                <span className="text-[10px] uppercase font-bold text-[#7a1c1c] tracking-wider">
                  Ataques y Acciones {attackEntries.length > 0 ? `(${attackEntries.length})` : ''}
                </span>
                <i className={`ph-bold ph-caret-down text-[#7a1c1c] text-xs transition-transform duration-150 ${collapsed.attacks ? '' : 'rotate-180'}`}></i>
              </button>
              {!isPlayerView && (
                <button
                  type="button"
                  onClick={addNewAttack}
                  className="text-[10px] uppercase font-bold text-[#7a1c1c] hover:text-[#5c1010] inline-flex items-center gap-0.5 transition-colors"
                >
                  <i className="ph-bold ph-plus text-[10px]"></i> Añadir Ataque / Acción
                </button>
              )}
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
                    const isEditing = editingAttackIdx === idx;
                    const menuOpen = openAttackMenuIdx === idx;

                    // Compute attack bonus (manual override OR auto from stat + prof + focus)
                    const pb = creature.profBonus ?? (PROF_BONUS[(creature.characterLevel || 1) - 1] ?? 2);
                    const hitStatScore = weapon.hitStat ? parseInt(creature.stats?.[weapon.hitStat], 10) : NaN;
                    const hitStatMod = Number.isNaN(hitStatScore) ? null : Math.floor((hitStatScore - 10) / 2);
                    const focusBonus = isSpell ? (parseInt(creature.spellFocusAtk, 10) || 0) : 0;
                    const autoHitVal = hitStatMod !== null
                      ? (weapon.hitProficient !== false ? pb + hitStatMod : hitStatMod) + focusBonus
                      : null;
                    const hasManualHit = weapon.hit !== '' && weapon.hit != null;
                    const displayHit = hasManualHit
                      ? String(weapon.hit).trim()
                      : (autoHitVal !== null ? formatSigned(autoHitVal) : '');
                    const canRollAtk = Boolean(displayHit && /^[+-]?\d+$/.test(displayHit));
                    const atkNotation = canRollAtk
                      ? (() => {
                          const n = parseInt(displayHit.replace('+', ''), 10);
                          return n >= 0 ? `1d20+${n}` : `1d20${n}`;
                        })()
                      : null;

                    // Compute Save DC (manual override OR auto from saveDcStat: 8 + pb + mod)
                    const dcStatScore = weapon.saveDcStat ? parseInt(creature.stats?.[weapon.saveDcStat], 10) : NaN;
                    const dcStatMod = Number.isNaN(dcStatScore) ? null : Math.floor((dcStatScore - 10) / 2);
                    const autoDcStr = dcStatMod !== null
                      ? `CD ${8 + pb + dcStatMod}${weapon.saveTargetStat ? ` ${weapon.saveTargetStat}` : ''}`
                      : '';
                    const hasManualDc = Boolean(weapon.saveDc && String(weapon.saveDc).trim());
                    const displayDc = hasManualDc ? String(weapon.saveDc).trim() : autoDcStr;

                    // Damage components & notation
                    const dmgComps = weapon.dmg ? parseDamageFormula(weapon.dmg) : [];
                    const dmgNotation = dmgComps
                      .map(c => (c.dice ? `${c.dice}${c.mod || ''}` : c.flat))
                      .filter(Boolean)
                      .join('+');
                    const hasDmgRoll = Boolean(dmgNotation);

                    // Range & Recharge
                    const rawRange = (weapon.range || weapon.spellRange || '').trim();
                    const formattedRange = rawRange ? formatDistances(rawRange, distanceUnit) : '';
                    const rechargeInfo = parseAttackRecharge(weapon.recharge);
                    const usesLeft = rechargeInfo?.kind === 'uses'
                      ? Math.max(0, Math.min(rechargeInfo.max, weapon.usesLeft ?? rechargeInfo.max))
                      : 0;

                    const hasCombatBlocks = Boolean(displayHit || displayDc || hasDmgRoll || formattedRange);

                    if (isEditing) {
                      const useAutoHit = !hasManualHit && Boolean(weapon.hitStat);
                      const useAutoDc = !hasManualDc && Boolean(weapon.saveDcStat);
                      return (
                        <div
                          key={idx}
                          className={`flex flex-col gap-2 bg-[#faf4e8] rounded-lg p-2.5 border border-[#8b6914]/55 border-l-[3px] ${borderAccent} shadow-sm`}
                        >
                          {/* Editor Header */}
                          <div className="flex items-center gap-1.5">
                            <span className={`flex-shrink-0 ${isSpell ? 'text-[#7a35c0]' : 'text-[#7a1c1c]'}`}>
                              <AttackActionIcon name={weapon.name} dmg={weapon.dmg} isSpell={isSpell} className="w-[17px] h-[17px]" />
                            </span>
                            <input
                              type="text"
                              autoFocus
                              placeholder="Nombre (ej. Mordisco, Aliento de Fuego, Multiataque)"
                              value={weapon.name || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'name', e.target.value)}
                              className="flex-1 min-w-0 bg-white border border-[#8b6914]/40 rounded px-2 py-1 text-xs font-bold text-[#2c1a0e] focus:border-[#7a1c1c] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingAttackIdx(null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1a5c2a] hover:bg-[#144720] text-[#f2e0b6] text-[10px] font-bold transition-colors flex-shrink-0"
                            >
                              <i className="ph-bold ph-check text-xs"></i>
                              Listo
                            </button>
                          </div>

                          {/* Attack & Save DC (Manual or Auto from stat) */}
                          <div className={`grid grid-cols-1 ${narrow ? '' : 'sm:grid-cols-2'} gap-2`}>
                            {/* Attack config */}
                            <div className="bg-[#f0e6cc]/60 border border-[#8b6914]/25 rounded-lg p-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[9.5px] uppercase font-bold text-[#1a3a6b]">Ataque</span>
                                <div className="inline-flex rounded border border-[#8b6914]/35 overflow-hidden text-[9px] font-bold">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateWeapon(creature.id, idx, 'hitStat', '')}
                                    className={`px-1.5 py-px ${!useAutoHit ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-white text-[#5c3317]'}`}
                                  >Manual</button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = (creature.weapons || []).map((w, i) =>
                                        i === idx ? { ...w, hit: '', hitStat: w.hitStat || 'str', hitProficient: true } : w
                                      );
                                      onUpdate(creature.id, { weapons: updated });
                                    }}
                                    className={`px-1.5 py-px ${useAutoHit ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-white text-[#5c3317]'}`}
                                  >Auto</button>
                                </div>
                              </div>
                              {useAutoHit ? (
                                <div className="flex items-center gap-1.5">
                                  <select
                                    value={weapon.hitStat || 'str'}
                                    onChange={e => onUpdateWeapon(creature.id, idx, 'hitStat', e.target.value)}
                                    className="flex-1 bg-white border border-[#8b6914]/35 rounded px-1.5 py-0.5 text-[11px] font-bold text-[#2c1a0e]"
                                  >
                                    {Object.entries(STAT_LABELS).map(([k, lbl]) => (
                                      <option key={k} value={k}>{lbl}</option>
                                    ))}
                                  </select>
                                  <label className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5c3317] cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={weapon.hitProficient !== false}
                                      onChange={e => onUpdateWeapon(creature.id, idx, 'hitProficient', e.target.checked)}
                                      className="accent-[#1a3a6b]"
                                    />
                                    +Comp
                                  </label>
                                  <span className="text-xs font-mono font-black text-[#1a3a6b]">{displayHit}</span>
                                </div>
                              ) : (
                                <input
                                  type="text"
                                  placeholder="ej. +7 (vacío si no tira ataque)"
                                  value={weapon.hit || ''}
                                  onChange={e => onUpdateWeapon(creature.id, idx, 'hit', e.target.value)}
                                  className="w-full bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-xs font-mono text-[#1a3a6b] focus:outline-none focus:border-[#1a3a6b]"
                                />
                              )}
                            </div>

                            {/* Save DC config */}
                            <div className="bg-[#f0e6cc]/60 border border-[#8b6914]/25 rounded-lg p-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[9.5px] uppercase font-bold text-[#4a1c6b]">Salvación (CD)</span>
                                <div className="inline-flex rounded border border-[#8b6914]/35 overflow-hidden text-[9px] font-bold">
                                  <button
                                    type="button"
                                    onClick={() => onUpdateWeapon(creature.id, idx, 'saveDcStat', '')}
                                    className={`px-1.5 py-px ${!useAutoDc ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-white text-[#5c3317]'}`}
                                  >Manual</button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = (creature.weapons || []).map((w, i) =>
                                        i === idx ? { ...w, saveDc: '', saveDcStat: w.saveDcStat || 'con', saveTargetStat: w.saveTargetStat || 'DES' } : w
                                      );
                                      onUpdate(creature.id, { weapons: updated });
                                    }}
                                    className={`px-1.5 py-px ${useAutoDc ? 'bg-[#4a1c6b] text-[#f2e0b6]' : 'bg-white text-[#5c3317]'}`}
                                  >Auto</button>
                                </div>
                              </div>
                              {useAutoDc ? (
                                <div className="flex items-center gap-1">
                                  <select
                                    value={weapon.saveDcStat || 'con'}
                                    onChange={e => onUpdateWeapon(creature.id, idx, 'saveDcStat', e.target.value)}
                                    title="Atributo base (8 + Comp + Atributo)"
                                    className="flex-1 bg-white border border-[#8b6914]/35 rounded px-1 py-0.5 text-[10.5px] font-bold text-[#2c1a0e]"
                                  >
                                    {Object.entries(STAT_LABELS).map(([k, lbl]) => (
                                      <option key={k} value={k}>8+Comp+{lbl}</option>
                                    ))}
                                  </select>
                                  <select
                                    value={weapon.saveTargetStat || 'DES'}
                                    onChange={e => onUpdateWeapon(creature.id, idx, 'saveTargetStat', e.target.value)}
                                    title="Salvación del objetivo"
                                    className="w-16 bg-white border border-[#8b6914]/35 rounded px-1 py-0.5 text-[10.5px] font-bold text-[#4a1c6b]"
                                  >
                                    {Object.values(STAT_LABELS).map(lbl => (
                                      <option key={lbl} value={lbl}>vs {lbl}</option>
                                    ))}
                                  </select>
                                </div>
                              ) : (
                                <input
                                  type="text"
                                  placeholder="ej. CD 15 DES"
                                  value={weapon.saveDc || ''}
                                  onChange={e => onUpdateWeapon(creature.id, idx, 'saveDc', e.target.value)}
                                  className="w-full bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-xs font-bold text-[#4a1c6b] focus:outline-none focus:border-[#4a1c6b]"
                                />
                              )}
                            </div>
                          </div>

                          {/* Damage + Range + Recharge */}
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-start">
                            <div className="sm:col-span-6">
                              {renderDmgInput(weapon, idx, 'Daño y tipo (ej. 6d6 Fuego)')}
                            </div>
                            <input
                              type="text"
                              placeholder="Alcance / Área (ej. Cono 15 ft)"
                              value={weapon.range || weapon.spellRange || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'range', e.target.value)}
                              className="sm:col-span-3 bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#1a5c8b] font-semibold focus:border-[#1a5c8b] focus:outline-none placeholder-[#a08060]"
                            />
                            <input
                              type="text"
                              placeholder="Recarga (5-6, 1/día)"
                              value={weapon.recharge || ''}
                              onChange={e => onUpdateWeapon(creature.id, idx, 'recharge', e.target.value)}
                              className="sm:col-span-3 bg-white border border-[#8b6914]/35 rounded px-2 py-1 text-[11px] text-[#5c3317] font-semibold focus:border-[#8b6914] focus:outline-none placeholder-[#a08060]"
                            />
                          </div>

                          {/* Description */}
                          <textarea
                            rows={2}
                            value={weapon.description || ''}
                            onChange={e => onUpdateWeapon(creature.id, idx, 'description', e.target.value)}
                            placeholder="Descripción / efecto (ej. Hace dos ataques, derriba si falla FUE, mitad de daño con éxito...)"
                            className="w-full bg-white border border-[#8b6914]/35 rounded px-2 py-1.5 text-[11px] text-[#2c1a0e] leading-snug focus:border-[#8b6914] focus:outline-none resize-y placeholder-[#a08060]"
                          />
                        </div>
                      );
                    }

                    return (
                      <div
                        key={idx}
                        className={`group/attack flex flex-col gap-1.5 bg-[#faf4e8]/85 rounded-lg p-2 border border-[#8b6914]/30 border-l-[3px] ${borderAccent}`}
                      >
                        {/* Row 1: Icon + Name + Recharge / Uses interactive widget + Single ⋮ Menu */}
                        <div className="flex items-center gap-1.5 pb-1 border-b border-[#8b6914]/15">
                          <span
                            className={`flex-shrink-0 flex items-center justify-center ${isSpell ? 'text-[#7a35c0]' : 'text-[#7a1c1c]'}`}
                            title={isSpell ? 'Ataque de conjuro' : 'Ataque / Acción'}
                          >
                            <AttackActionIcon name={weapon.name} dmg={weapon.dmg} isSpell={isSpell} className="w-[17px] h-[17px]" />
                          </span>

                          <button
                            type="button"
                            onClick={() => setEditingAttackIdx(idx)}
                            className="flex-1 min-w-0 text-left text-xs font-bold text-[#2c1a0e] truncate hover:text-[#7a1c1c] transition-colors"
                            title="Clic para editar esta acción"
                          >
                            {weapon.name?.trim() || <span className="italic text-[#a08060]">Acción sin nombre</span>}
                          </button>

                          {spellLevelLabel && (
                            <span
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded flex-shrink-0"
                              style={{ color: '#7a35c0', backgroundColor: '#7a35c018', border: '1px solid #7a35c040' }}
                            >
                              {spellLevelLabel}
                            </span>
                          )}

                          {/* Interactive Recharge 5-6 / 6 OR daily uses dots */}
                          {rechargeInfo?.kind === 'dice' && (
                            weapon.rechargeSpent ? (
                              <div className="inline-flex items-center gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => rollDice(
                                    '1d6',
                                    `Recarga ${rechargeInfo.label} — ${weapon.name || 'Acción'}`,
                                    (total) => {
                                      if (total >= rechargeInfo.min) {
                                        onUpdateWeapon(creature.id, idx, 'rechargeSpent', false);
                                      }
                                    }
                                  )}
                                  title={`Gastada — clic para tirar 1d6 (se recarga con ${rechargeInfo.min}+)`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#7a1c1c]/15 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] border border-[#7a1c1c]/40 text-[9.5px] font-bold transition-colors"
                                >
                                  <i className="ph-bold ph-dice-six text-[10px]"></i>
                                  Recargar ({rechargeInfo.label})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onUpdateWeapon(creature.id, idx, 'rechargeSpent', false)}
                                  title="Marcar como recargada manualmente"
                                  className="p-0.5 text-[#6b4c2a] hover:text-[#1a5c2a] text-[10px]"
                                >
                                  <i className="ph-bold ph-arrow-counter-clockwise"></i>
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onUpdateWeapon(creature.id, idx, 'rechargeSpent', true)}
                                title={`Recarga ${rechargeInfo.label} lista — clic al usarla para marcar como gastada`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#1a5c2a]/12 hover:bg-[#8b6914]/20 text-[#1a5c2a] border border-[#1a5c2a]/35 text-[9.5px] font-bold flex-shrink-0 transition-colors"
                              >
                                <i className="ph-bold ph-lightning text-[9px]"></i>
                                Recarga {rechargeInfo.label}
                              </button>
                            )
                          )}

                          {rechargeInfo?.kind === 'uses' && (
                            <div
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#8b6914]/10 border border-[#8b6914]/30 flex-shrink-0"
                              title={`${rechargeInfo.label} (${usesLeft}/${rechargeInfo.max} restantes)`}
                            >
                              <span className="text-[9px] font-bold text-[#6b4c2a]">{rechargeInfo.label}</span>
                              <div className="flex items-center gap-0.5">
                                {Array.from({ length: rechargeInfo.max }, (_, ui) => {
                                  const filled = ui < usesLeft;
                                  return (
                                    <button
                                      key={ui}
                                      type="button"
                                      onClick={() => onUpdateWeapon(creature.id, idx, 'usesLeft', filled ? ui : ui + 1)}
                                      className={`w-2.5 h-2.5 rounded-full border transition-colors ${
                                        filled ? 'bg-[#8b6914] border-[#8b6914]' : 'bg-transparent border-[#8b6914]/50'
                                      }`}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {rechargeInfo?.kind === 'text' && (
                            <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-[#8b6914]/12 text-[#5c3317] border border-[#8b6914]/30 flex-shrink-0">
                              {rechargeInfo.label}
                            </span>
                          )}

                          {/* Single clean ⋮ menu (DM only) */}
                          {!isPlayerView && (
                          <div className="relative flex-shrink-0" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenWeaponMenuIdx(null);
                                setOpenWeaponCalcIdx(null);
                                setOpenAttackMenuIdx(menuOpen ? null : idx);
                              }}
                              className={`p-1 rounded transition-colors ${
                                menuOpen ? 'bg-[#3d2512] text-[#f2e0b6]' : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                              }`}
                              title="Opciones de la acción"
                              aria-label="Opciones de la acción"
                            >
                              <i className="ph-bold ph-dots-three-vertical text-sm"></i>
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 top-full mt-1 w-44 rounded-lg bg-[#f0e6cc] border border-[#8b6914]/60 shadow-xl py-1 z-30 text-xs">
                                <button
                                  type="button"
                                  onClick={() => { setOpenAttackMenuIdx(null); setEditingAttackIdx(idx); }}
                                  className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#2c1a0e] font-semibold flex items-center gap-2 transition-colors"
                                >
                                  <i className="ph-bold ph-pencil-simple text-xs text-[#4a1c6b]"></i>
                                  Editar acción
                                </button>
                                {!isSpell && (
                                  <button
                                    type="button"
                                    onClick={() => { setOpenAttackMenuIdx(null); onUpdateWeapon(creature.id, idx, 'kind', 'weapon'); }}
                                    className="w-full text-left px-3 py-1.5 hover:bg-[#e8d4a8] text-[#2c1a0e] font-semibold flex items-center gap-2 transition-colors"
                                  >
                                    <i className="ph-bold ph-arrows-left-right text-xs text-[#7a3c10]"></i>
                                    Mover a Armas
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => { setOpenAttackMenuIdx(null); onRemoveWeapon(creature.id, idx); }}
                                  className="w-full text-left px-3 py-1.5 hover:bg-[#7a1c1c]/12 text-[#7a1c1c] font-semibold flex items-center gap-2 border-t border-[#8b6914]/20 mt-0.5 pt-1.5 transition-colors"
                                >
                                  <i className="ph-bold ph-trash text-xs"></i>
                                  Eliminar
                                </button>
                              </div>
                            )}
                          </div>
                          )}
                        </div>

                        {/* Row 2: Direct-roll Attack / Save DC / Damage / Range blocks (only what applies!) */}
                        {hasCombatBlocks && (
                          <div className="flex items-stretch gap-1.5 flex-wrap">
                            {displayHit && (
                              <button
                                type="button"
                                disabled={!atkNotation}
                                onClick={() => {
                                  if (atkNotation) rollDice(atkNotation, `Ataque — ${weapon.name || 'Acción'}`);
                                }}
                                title={atkNotation ? `Clic para tirar ataque (${atkNotation})` : displayHit}
                                className={`min-w-[4.1rem] px-2.5 py-1.5 rounded-lg border text-center flex flex-col items-center justify-center leading-none transition-all ${
                                  atkNotation
                                    ? 'bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 border-[#1a3a6b]/40 text-[#1a3a6b] active:scale-95 cursor-pointer'
                                    : 'bg-[#e8d4a8]/65 border-[#8b6914]/35 text-[#5c3317] cursor-default'
                                }`}
                              >
                                <span className="text-sm font-mono font-black">{displayHit}</span>
                                <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-80">
                                  <i className="ph-bold ph-crosshair text-[8px]"></i>
                                  {!hasManualHit && weapon.hitStat ? STAT_LABELS[weapon.hitStat] : 'ATQ'}
                                </span>
                              </button>
                            )}

                            {displayDc && (
                              <div
                                className="px-2.5 py-1.5 rounded-lg border border-[#4a1c6b]/35 bg-[#4a1c6b]/10 text-[#4a1c6b] flex flex-col items-center justify-center leading-none"
                                title={!hasManualDc && weapon.saveDcStat ? `Calculado: 8 + ${pb} comp + ${STAT_LABELS[weapon.saveDcStat]}` : 'Tirada de salvación'}
                              >
                                <span className="text-xs font-mono font-black">{displayDc}</span>
                                <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-80">
                                  <i className="ph-bold ph-shield-warning text-[8px]"></i>
                                  Salvación
                                </span>
                              </div>
                            )}

                            {hasDmgRoll && (
                              <button
                                type="button"
                                onClick={() => rollDice(dmgNotation, `Daño — ${weapon.name || 'Acción'}`, null, dmgComps)}
                                title={`Clic para tirar daño (${dmgNotation})`}
                                className="flex-1 min-w-[7rem] px-2.5 py-1.5 rounded-lg border border-[#7a1c1c]/30 bg-[#7a1c1c]/8 hover:bg-[#7a1c1c]/16 transition-all active:scale-[0.98] text-left flex flex-col justify-center"
                              >
                                <DamageFormulaIcons dmgString={weapon.dmg} showDiceText />
                                <span className="inline-flex items-center gap-1 text-[8px] font-bold uppercase tracking-tight text-[#8a6d50] mt-0.5">
                                  <i className="ph-bold ph-flame text-[8px] text-[#7a1c1c]"></i>
                                  Daño
                                </span>
                              </button>
                            )}

                            {formattedRange && (
                              <div className="px-2 py-1.5 rounded-lg border border-[#1a5c8b]/30 bg-[#1a5c8b]/8 text-[#1a5c8b] flex flex-col items-center justify-center leading-none">
                                <span className="text-[11px] font-bold whitespace-nowrap">{formattedRange}</span>
                                <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-80">
                                  <i className="ph-bold ph-arrows-out-simple text-[8px]"></i>
                                  Alcance
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Row 3: Clean Description (only when present, converted to ft/m) */}
                        {weapon.description?.trim() && (
                          <p className="text-[11px] text-[#3d2512] leading-snug whitespace-pre-line pt-0.5">
                            {formatDistances(weapon.description, distanceUnit)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );

        return (
        <div className="flex flex-col gap-4">
          {/* Mechanical Condition Warnings (Disadvantage, Incapacitated, Exhaustion) */}
          {condWarnings.badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#7a3c10]/10 border border-[#7a3c10]/35">
              {condWarnings.badges.map(b => (
                <span
                  key={b.id}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    b.tone === 'crimson'
                      ? 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/40'
                      : 'bg-[#8b6914]/15 text-[#7a3c10] border-[#8b6914]/40'
                  }`}
                >
                  <i className={`ph-bold ${b.icon} text-[11px]`}></i>
                  <span>{b.label}</span>
                </span>
              ))}
            </div>
          )}

          {/* Key Passive Traits Indicator (e.g. Implacable, Evasión, Resistencia mágica, Ancla temporal) */}
          {passiveTraits.length > 0 && (
            <div className="rounded-lg bg-[#f0e6cc]/65 border border-[#8b6914]/30 px-2.5 py-2 flex flex-col gap-1.5">
              <div className="flex items-center gap-1.5 text-[9.5px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                <i className="ph-bold ph-shield-star text-xs text-[#8b6914]"></i>
                <span>Rasgos pasivos clave ({passiveTraits.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {passiveTraits.map(tr => {
                  const isOpen = expandedTraitName === tr.name;
                  return (
                    <button
                      key={tr.name}
                      type="button"
                      onClick={() => setExpandedTraitName(isOpen ? null : tr.name)}
                      title={tr.text}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors ${
                        isOpen
                          ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                          : 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#3d2512] border-[#8b6914]/35'
                      }`}
                    >
                      <i className="ph-bold ph-sparkle text-[9px] text-[#8b6914]"></i>
                      <span>{tr.name}</span>
                    </button>
                  );
                })}
              </div>
              {expandedTraitName && (() => {
                const activeTrait = passiveTraits.find(t => t.name === expandedTraitName);
                if (!activeTrait) return null;
                return (
                  <p className="text-[11px] text-[#2c1a0e] bg-[#faf4e8]/90 border border-[#8b6914]/25 rounded px-2.5 py-1.5 leading-snug">
                    <strong className="text-[#7a3c10]">{activeTrait.name}:</strong> {formatDistances(activeTrait.text, distanceUnit)}
                  </p>
                );
              })()}
            </div>
          )}

          {/* Cleanup pill if legacy blank weapon rows were hidden */}
          {hiddenEmptyCount > 0 && !isPlayerView && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-[#8b6914]/10 border border-[#8b6914]/25 text-[10px] text-[#6b4c2a]">
              <span>
                Se {hiddenEmptyCount === 1 ? 'ocultó 1 fila de arma vacía' : `ocultaron ${hiddenEmptyCount} filas de arma vacías`}.
              </span>
              <button
                type="button"
                onClick={() => {
                  if (onCleanEmptyWeapons) {
                    onCleanEmptyWeapons(creature.id);
                  } else {
                    const cleaned = (creature.weapons || []).filter(w => !isWeaponEntryEmpty(w));
                    onUpdate(creature.id, { weapons: cleaned });
                  }
                }}
                className="font-bold text-[#7a1c1c] hover:underline flex items-center gap-1"
              >
                <i className="ph-bold ph-broom text-xs"></i>
                Limpiar
              </button>
            </div>
          )}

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

          {/* Quick Combat Ammo & Consumables Strip */}
          {quickCombatItems.length > 0 && (
            <div className="pt-3 border-t border-[#8b6914]/25 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold text-[#6b4c2a] tracking-wider">
                  <i className="ph-bold ph-crosshair text-xs text-[#7a3c10]"></i>
                  Munición y Consumibles rápidos ({quickCombatItems.length})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {quickCombatItems.map(item => {
                  const qty = Number(item.quantity) || 0;
                  const diceFormula = extractItemDiceFormula(item);
                  return (
                    <div
                      key={item.id}
                      title={item.description || item.name}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition-colors ${
                        qty <= 0
                          ? 'bg-[#e8dcc8]/40 border-[#8b6914]/20 opacity-55'
                          : 'bg-[#faf4e8] border-[#8b6914]/35 shadow-sm'
                      }`}
                    >
                      <span className="font-bold text-[#2c1a0e] truncate max-w-[140px]">{item.name}</span>
                      <div className="inline-flex items-center gap-0.5 bg-[#e8d4a8]/65 rounded px-1 py-0.5">
                        <button
                          type="button"
                          disabled={qty <= 0}
                          onClick={() => onUpdateItem?.(creature.id, item.id, 'quantity', Math.max(0, qty - 1))}
                          title="Gastar 1"
                          className="w-4 h-4 flex items-center justify-center rounded bg-[#7a1c1c]/15 hover:bg-[#7a1c1c]/30 text-[#7a1c1c] font-bold text-[10px] disabled:opacity-30"
                        >
                          −1
                        </button>
                        <span className="font-mono font-bold text-[11px] text-[#2c1a0e] px-1 min-w-[24px] text-center">
                          ×{qty}
                        </span>
                        {!isPlayerView && (
                          <button
                            type="button"
                            onClick={() => onUpdateItem?.(creature.id, item.id, 'quantity', qty + 1)}
                            title="Añadir 1"
                            className="w-4 h-4 flex items-center justify-center rounded bg-[#1a5c2a]/15 hover:bg-[#1a5c2a]/30 text-[#1a5c2a] font-bold text-[10px]"
                          >
                            +
                          </button>
                        )}
                      </div>
                      {diceFormula && (
                        <button
                          type="button"
                          onClick={() => rollDice(diceFormula, item.name)}
                          title={`Tirar ${diceFormula} (${item.name})`}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] border border-[#7a1c1c]/30 font-mono font-bold text-[10px] transition-colors"
                        >
                          <i className="ph-bold ph-dice-five text-[10px]"></i>
                          <span>{diceFormula}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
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
                isPlayerView ? (
                  <p className="w-full bg-[#faf4e8]/60 border border-[#8b6914]/25 rounded p-2 text-xs text-[#2c1a0e] whitespace-pre-line">
                    {creature.actionDescription}
                  </p>
                ) : (
                  <textarea
                    value={creature.actionDescription || ''}
                    onChange={e => onUpdate(creature.id, { actionDescription: e.target.value })}
                    placeholder="Rasgos pasivos, tácticas de manada, aura, notas de combate..."
                    className="w-full min-h-[58px] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-2 text-xs text-[#2c1a0e] focus:border-[#8b6914] focus:outline-none resize-y custom-scrollbar"
                  />
                )
              )}
            </div>
          ) : !isPlayerView ? (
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
          ) : null}

          {weaponPickerIdx !== null && (
            <Suspense fallback={null}>
              <WeaponPickerModal
                onSelect={w => {
                  const cardExtras = {
                    itemKind: w.itemKind || 'weapon',
                    subtitle: w.subtitle || '',
                    rarity: w.rarity || '',
                    requiresAttunement: Boolean(w.requiresAttunement),
                    attunementNote: w.attunementNote || '',
                    cardImage: w.cardImage || '',
                    imageAspect: w.imageAspect || '16/7',
                    imageFrame: w.imageFrame || 'soft',
                    imagePosY: typeof w.imagePosY === 'number' ? w.imagePosY : 50,
                    lore: w.lore || '',
                    quote: w.quote || '',
                    showCombatStats: w.showCombatStats !== false,
                    currentLevel: Number(w.currentLevel) || 0,
                    printUnlockedOnly: Boolean(w.printUnlockedOnly),
                    levels: Array.isArray(w.levels) ? w.levels : [],
                    charges: w.charges || null,
                    traits: Array.isArray(w.traits) ? w.traits : [],
                  };
                  if (weaponPickerIdx === -1) {
                    onAddWeapon(creature.id, {
                      kind: 'weapon',
                      name: w.name,
                      hit: w.hit || '',
                      magicBonus: parseInt(w.magicBonus, 10) || 0,
                      hitStat: w.hitStat || '',
                      addModToDmg: w.addModToDmg !== false,
                      dmg: w.dmg,
                      range: w.range || '',
                      description: w.description || '',
                      category: w.category || 'melee',
                      proficiency: w.proficiency || 'martial',
                      mastery: w.mastery || null,
                      ...cardExtras,
                    });
                  } else {
                    const updatedWeapons = (creature.weapons || []).map((cur, i) =>
                      i === weaponPickerIdx
                        ? {
                            ...cur,
                            kind: 'weapon',
                            name: w.name,
                            dmg: w.dmg,
                            range: w.range || '',
                            hit: w.hit !== undefined ? (w.hit || '') : cur.hit,
                            magicBonus: parseInt(w.magicBonus, 10) || 0,
                            hitStat: w.hitStat || '',
                            addModToDmg: w.addModToDmg !== false,
                            description: w.description !== undefined ? (w.description || '') : cur.description,
                            category: w.category || cur.category || 'melee',
                            proficiency: w.proficiency || cur.proficiency || 'martial',
                            mastery: w.mastery !== undefined ? (w.mastery || null) : cur.mastery,
                            ...cardExtras,
                          }
                        : cur
                    );
                    onUpdate(creature.id, { weapons: updatedWeapons });
                  }
                  setWeaponPickerIdx(null);
                }}
                onClose={() => setWeaponPickerIdx(null)}
              />
            </Suspense>
          )}
          {savingWeapon && (
            <Suspense fallback={null}>
              <SaveWeaponModal
                weapon={savingWeapon.weapon}
                defaultCategory={savingWeapon.category}
                onSaved={msg => {
                  setWeaponSaveMsg(msg);
                  setTimeout(() => setWeaponSaveMsg(null), 3500);
                }}
                onClose={() => setSavingWeapon(null)}
              />
            </Suspense>
          )}
          {/* ── ANY CASTER (PC, Enemy, NPC, Boss): Inline Magic section right inside Combate tab ── */}
          {(() => {
            const cls = creature.characterClass;
            const sub = creature.characterSubclass;
            const lv  = creature.characterLevel || 1;
            const subSpellsByLevel = (cls && sub) ? (SUBCLASS_SPELLS[cls]?.[sub] || getHomebrewSubclassSpells(cls, sub)) : {};
            const activeSubclassSpells = Object.entries(subSpellsByLevel)
              .filter(([charLv]) => parseInt(charLv, 10) <= lv)
              .flatMap(([, names]) => names);

            const totalSpells = new Set([...(creature.spells || []), ...activeSubclassSpells]).size;
            const hasPreparedBook = isPreparedCasterClass(cls)
              && getMaxCastableSpellLevel(cls, lv) > 0;
            if (totalSpells === 0 && !creature.spellcastingAbility && !hasPreparedBook) return null;

            const spellProfile = getSpellcastingProfile(creature);
            const { ability, abilityLabel, mod, spellDC, spellAtk, focusAtk, focusDc } = spellProfile;
            const combatLimits = getClassSpellLimits(creature);

            return (
              <div className="mt-4 pt-3 border-t border-[#4a1c6b]/25">
                <div className="flex items-center justify-between w-full mb-2 gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <i className="ph-bold ph-magic-wand text-[#4a1c6b] text-sm"></i>
                    <span className="text-[10px] uppercase font-bold text-[#4a1c6b] tracking-wider">
                      Magia ({totalSpells})
                    </span>
                    {mod !== null && (
                      <span
                        className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#4a1c6b]/10 text-[#4a1c6b] border border-[#4a1c6b]/25"
                        title={`CD: ${spellProfile.dcBreakdown} · Atq: ${spellProfile.atkBreakdown}`}
                      >
                        <span>{abilityLabel}</span>
                        <span>CD {spellDC}</span>
                        <span>Atq {formatSignedSpell(spellAtk)}</span>
                        {(focusAtk > 0 || focusDc > 0) && (
                          <span className="text-[#8b6914]">
                            · Foco {focusAtk === focusDc ? `+${focusAtk}` : `+${focusAtk}/+${focusDc}`}
                          </span>
                        )}
                      </span>
                    )}
                    {combatLimits.slots.length > 0 && (
                      <span
                        className="inline-flex items-center gap-1.5 text-[9.5px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#faf4e8]/80 text-[#5c3317] border border-[#8b6914]/30"
                        title="Espacios de conjuro disponibles"
                      >
                        {combatLimits.slots.map((s, si) => (
                          <span key={s.key} className={s.current === 0 ? 'opacity-45' : ''}>
                            {si > 0 ? '· ' : ''}{s.label} <strong className="text-[#4a1c6b]">{s.current}/{s.max}</strong>
                          </span>
                        ))}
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
                  <Suspense fallback={<div className="py-3 text-center text-[11px] text-[#8b6914]">Cargando grimorio…</div>}>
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
                  </Suspense>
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

          {/* Spotify Theme Song (ideal para Bosses y enemigos memorables) */}
          {creature.type !== 'player' && (
            <CreatureThemeSongEditor
              creature={creature}
              onSave={(nextTheme) => onUpdate(creature.id, { themeSong: nextTheme })}
            />
          )}
        </div>
        );
      })()}

      {/* ── MAGIA TAB ── */}
      {activeTab === 'magia' && (
        <div className="flex flex-col gap-4">

          {/* Spell stats: casting ability, save DC, attack modifier & optional magic focus */}
          {(() => {
            const ABILITY_ENTRIES = [
              ['str','FUE'], ['dex','DES'], ['con','CON'],
              ['int','INT'], ['wis','SAB'], ['cha','CAR'],
            ];
            const spellProfile = getSpellcastingProfile(creature);
            const { ability, inferred, mod, spellDC, spellAtk, focusAtk, focusDc, dcBreakdown, atkBreakdown } = spellProfile;
            const explicitAbility = creature.spellcastingAbility || '';
            const stepFocus = (field, delta) => {
              const cur = parseInt(creature[field], 10) || 0;
              const next = Math.max(0, Math.min(5, cur + delta));
              onUpdate(creature.id, { [field]: next });
            };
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
                  <p className="font-cinzel text-[8px] uppercase tracking-widest text-[#4a1c6b]/60 mb-1.5 text-center">
                    Característica{inferred ? ` (auto: ${spellProfile.abilityLabel})` : ''}
                  </p>
                  <div className="flex gap-1 justify-center flex-wrap">
                    <button
                      type="button"
                      disabled={isPlayerView || readOnly}
                      onClick={() => !isPlayerView && onUpdate(creature.id, { spellcastingAbility: '' })}
                      className={`spell-ability-chip ${!explicitAbility ? 'active' : ''} ${isPlayerView ? 'cursor-default opacity-80' : ''}`}
                    >—</button>
                    {ABILITY_ENTRIES.map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        disabled={isPlayerView || readOnly}
                        onClick={() => !isPlayerView && onUpdate(creature.id, { spellcastingAbility: key })}
                        className={`spell-ability-chip ${ability === key ? 'active' : ''} ${isPlayerView ? 'cursor-default opacity-80' : ''}`}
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
                        {dcBreakdown}
                      </span>
                    )}
                  </div>

                  {/* Divider glyph */}
                  <div className="flex flex-col items-center justify-center mt-3 opacity-30">
                    <div className="w-px h-8 bg-[#4a1c6b]"></div>
                    <i className="ph-bold ph-diamond text-[#4a1c6b] text-[8px] my-0.5"></i>
                    <div className="w-px h-8 bg-[#4a1c6b]"></div>
                  </div>

                  {/* Spell Attack Mod (clickable to roll 1d20+spellAtk) */}
                  <div className="flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      disabled={spellAtk === null}
                      onClick={() => {
                        if (spellAtk === null) return;
                        const notation = spellAtk >= 0 ? `1d20+${spellAtk}` : `1d20${spellAtk}`;
                        rollDice(notation, `Ataque de conjuro — ${creature.name}`);
                      }}
                      title={spellAtk !== null ? `Clic para tirar ataque de conjuro (1d20${formatSignedSpell(spellAtk)})` : 'Elige característica de lanzamiento'}
                      className={`spell-orb ${mod !== null ? 'active cursor-pointer hover:scale-105 transition-transform' : 'cursor-default'}`}
                    >
                      <span className="font-cinzel font-black text-lg leading-none text-[#4a1c6b]">
                        {spellAtk !== null ? formatSignedSpell(spellAtk) : '—'}
                      </span>
                    </button>
                    <span className="font-cinzel text-[8px] font-bold uppercase tracking-wider text-[#4a1c6b]/70 text-center leading-tight">Ataque<br/>Conjuro</span>
                    {mod !== null && (
                      <span className="text-[7.5px] text-[#6b4c2a]/70 text-center leading-tight">
                        {atkBreakdown}
                      </span>
                    )}
                  </div>
                </div>

                {/* Optional Magic Focus bonus (+1/+2/+3 to Spell Attack &/or Save DC) */}
                {mod !== null && (
                  <div className="mt-3 pt-2.5 border-t border-[#4a1c6b]/15 flex items-center justify-center gap-3 flex-wrap text-[10px]">
                    <span
                      className="inline-flex items-center gap-1 font-bold text-[#6b4c2a]"
                      title="Bono de foco mágico: ej. Varita del Mago de Guerra (+Atq), Grimorio Arcano / Vara del Pacto (+Atq y +CD)"
                    >
                      <i className="ph-bold ph-magic-wand text-[#8b6914] text-xs"></i>
                      Foco mágico:
                    </span>
                    <div className="inline-flex items-center gap-1 bg-[#faf4e8]/80 border border-[#4a1c6b]/25 rounded-full px-1.5 py-0.5">
                      <span className="font-bold text-[#4a1c6b] text-[9.5px]">Atq</span>
                      {!readOnly && !isPlayerView && (
                        <button
                          type="button"
                          onClick={() => stepFocus('spellFocusAtk', -1)}
                          disabled={focusAtk <= 0}
                          className="w-4 h-4 rounded-full hover:bg-[#4a1c6b]/15 text-[#4a1c6b] font-bold leading-none disabled:opacity-30"
                        >−</button>
                      )}
                      <span className="font-mono font-black text-[#8b6914] min-w-[1.25rem] text-center">
                        +{focusAtk}
                      </span>
                      {!readOnly && !isPlayerView && (
                        <button
                          type="button"
                          onClick={() => stepFocus('spellFocusAtk', 1)}
                          disabled={focusAtk >= 5}
                          className="w-4 h-4 rounded-full hover:bg-[#4a1c6b]/15 text-[#4a1c6b] font-bold leading-none disabled:opacity-30"
                        >+</button>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 bg-[#faf4e8]/80 border border-[#4a1c6b]/25 rounded-full px-1.5 py-0.5">
                      <span className="font-bold text-[#4a1c6b] text-[9.5px]">CD</span>
                      {!readOnly && !isPlayerView && (
                        <button
                          type="button"
                          onClick={() => stepFocus('spellFocusDc', -1)}
                          disabled={focusDc <= 0}
                          className="w-4 h-4 rounded-full hover:bg-[#4a1c6b]/15 text-[#4a1c6b] font-bold leading-none disabled:opacity-30"
                        >−</button>
                      )}
                      <span className="font-mono font-black text-[#8b6914] min-w-[1.25rem] text-center">
                        +{focusDc}
                      </span>
                      {!readOnly && !isPlayerView && (
                        <button
                          type="button"
                          onClick={() => stepFocus('spellFocusDc', 1)}
                          disabled={focusDc >= 5}
                          className="w-4 h-4 rounded-full hover:bg-[#4a1c6b]/15 text-[#4a1c6b] font-bold leading-none disabled:opacity-30"
                        >+</button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Interactive Spell Slots table (by class & level, with 1-click initializer for NPC casters) */}
          {(() => {
            const limits = getClassSpellLimits(creature);
            if (limits.slots.length === 0) {
              const hasSpells = (creature.spells || []).length > 0;
              if (isPlayerView || creature.type === 'player' || !hasSpells || !onUpdate) return null;
              const crNum = (() => {
                const raw = String(creature.cr || '').trim();
                if (!raw) return 0;
                if (raw.includes('/')) return 1;
                const n = parseFloat(raw);
                return Number.isFinite(n) ? Math.round(n) : 0;
              })();
              const inferredLv = Math.max(1, Math.min(20, Number(creature.characterLevel) || crNum || 3));
              const handleInitNpcSlots = (lvVal) => {
                const safeLv = Math.max(1, Math.min(20, parseInt(lvVal, 10) || inferredLv));
                const row = FULL_CASTER_SLOTS[safeLv - 1] || FULL_CASTER_SLOTS[0];
                const nextRes = { ...(creature.classResources || {}) };
                row.forEach((maxSlots, i) => {
                  const key = `slot${i + 1}`;
                  if (maxSlots > 0) {
                    nextRes[key] = { label: `Espacios Nv.${i + 1}`, current: maxSlots, max: maxSlots, restType: 'long' };
                  } else {
                    delete nextRes[key];
                  }
                });
                onUpdate(creature.id, { classResources: nextRes });
              };
              return (
                <div className="spell-slots-panel p-2 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <i className="ph-bold ph-sparkle text-xs text-[#4a1c6b]"></i>
                    <span className="text-[10px] font-bold text-[#4a1c6b]">
                      Ranuras libres (sin pool configurado)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="text-[9.5px] font-bold text-[#6b4c2a]">Nv.</label>
                    <select
                      id={`npc-slot-lv-${creature.id}`}
                      defaultValue={inferredLv}
                      className="bg-[#faf4e8] border border-[#8b6914]/40 rounded px-1.5 py-0.5 text-[10.5px] font-mono font-bold text-[#2c1a0e] focus:outline-none"
                    >
                      {Array.from({ length: 20 }, (_, i) => i + 1).map(lv => (
                        <option key={lv} value={lv}>{lv}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const sel = document.getElementById(`npc-slot-lv-${creature.id}`);
                        handleInitNpcSlots(sel ? sel.value : inferredLv);
                      }}
                      title="Inicializar espacios de conjuro de lanzador completo según nivel/CR"
                      className="px-2 py-0.5 rounded-lg bg-[#4a1c6b] hover:bg-[#5f268a] text-[#f2e0b6] text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                    >
                      <i className="ph-bold ph-lightning text-[10px]"></i>
                      <span>Inicializar ranuras</span>
                    </button>
                  </div>
                </div>
              );
            }
            const totalAvail = limits.slots.reduce((s, r) => s + r.current, 0);
            const totalMax = limits.slots.reduce((s, r) => s + r.max, 0);
            return (
              <div className="spell-slots-panel p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 font-cinzel text-[10px] uppercase font-black text-[#4a1c6b] tracking-wider">
                    <i className="ph-bold ph-sparkle text-xs"></i>
                    Espacios de Conjuro
                  </span>
                  <span className="spell-slot-count text-[10px] font-mono font-bold">
                    {totalAvail}/{totalMax} disponibles
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {limits.slots.map(slot => (
                    <div
                      key={slot.key}
                      className={`spell-slot-cell flex items-center justify-between gap-2 px-2 py-1.5 ${slot.current === 0 ? 'depleted' : ''}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="spell-slot-level font-cinzel text-[10px] font-black px-1.5 py-0.5 rounded whitespace-nowrap leading-none">
                          {slot.label}
                        </span>
                        {slot.isPact && (
                          <span className="text-[8.5px] font-semibold text-[#1a5c8b] whitespace-nowrap">
                            D. Corto
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: slot.max }, (_, i) => {
                            const avail = i < slot.current;
                            return (
                              <button
                                key={i}
                                type="button"
                                disabled={!onUpdateClassResource}
                                onClick={() => onUpdateClassResource?.(creature.id, slot.key, avail ? slot.current - 1 : slot.current + 1)}
                                title={avail ? `Gastar espacio ${slot.label}` : `Recuperar espacio ${slot.label}`}
                                className="p-0.5 flex items-center justify-center rounded-full transition-transform hover:scale-115 active:scale-95 disabled:cursor-default"
                              >
                                <span className={`spell-slot-gem block ${avail ? 'avail' : 'spent'}`} />
                              </button>
                            );
                          })}
                        </div>
                        <span className="spell-slot-count text-[10.5px] font-mono font-bold min-w-[1.8rem] text-right">
                          {slot.current}/{slot.max}
                        </span>
                      </div>
                    </div>
                  ))}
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
                {!isPlayerView ? (
                  <button
                    onClick={() => setSpellPickerOpen(true)}
                    title="Añadir hechizo"
                    className="w-4 h-4 flex items-center justify-center rounded-full bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                  >
                    <i className="ph-bold ph-plus text-[9px]"></i>
                  </button>
                ) : (
                  onRequestDM && (
                    <button
                      type="button"
                      onClick={() => onRequestDM('spell')}
                      title="Solicitar al DM añadir un hechizo a tu ficha"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/20 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                    >
                      <i className="ph-bold ph-hand-waving text-[10px]"></i>
                      Pedir hechizo
                    </button>
                  )
                )}
              </div>
              <button onClick={() => toggle('spells')}>
                <i className={`ph-bold ph-caret-down text-[#6b4c2a] text-xs transition-transform duration-150 ${collapsed.spells ? '' : 'rotate-180'}`}></i>
              </button>
            </div>
            {!collapsed.spells && (() => {
              const cls = creature.characterClass;
              const sub = creature.characterSubclass;
              const lv  = creature.characterLevel || 1;
              const subSpellsByLevel = (cls && sub) ? (SUBCLASS_SPELLS[cls]?.[sub] || getHomebrewSubclassSpells(cls, sub)) : {};
              const activeSubclassSpells = Object.entries(subSpellsByLevel)
                .filter(([charLv]) => parseInt(charLv) <= lv)
                .flatMap(([, names]) => names);
              return (
                <Suspense fallback={<div className="py-4 text-center text-xs text-[#8b6914]">Cargando hechizos…</div>}>
                  <SpellPanelInline
                    creature={creature}
                    subclassSpells={activeSubclassSpells}
                    isPlayerView={isPlayerView}
                    readOnly={readOnly}
                    onUpdate={onUpdate}
                    onAddSpells={onAddSpells}
                    onRemoveSpell={onRemoveSpell}
                    onUpdateClassResource={onUpdateClassResource}
                    onAddWeapon={isPlayerView ? null : onAddWeapon}
                    pickerOpen={isPlayerView ? false : spellPickerOpen}
                    onPickerClose={() => setSpellPickerOpen(false)}
                  />
                </Suspense>
              );
            })()}
          </div>

        </div>
      )}

      {/* ── CLASE TAB (disponible para PJ, PNJ, Enemigos y Jefes) ── */}
      {activeTab === 'clase' && (
        <div className="flex flex-col gap-4">
              {/* Class + Level selectors + Rest buttons */}
              <div className="flex gap-2 items-end flex-wrap">
                <div>
                  <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">Clase</label>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const iconUrl = getClassIconUrl(creature.characterClass);
                      return iconUrl ? (
                        <img src={iconUrl} alt={creature.characterClass} className="w-6 h-6 flex-shrink-0 svg-ink" />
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
                    onChange={e => {
                      const prevLv = parseInt(creature.characterLevel, 10) || 1;
                      const nextLv = parseInt(e.target.value, 10) || 1;
                      onSetCreatureLevel(creature.id, nextLv);
                      if (!lockClassProfile && nextLv > prevLv) {
                        const asiLevels = getAsiLevelsForClass(creature.characterClass);
                        const crossed = asiLevels.filter(l => l > prevLv && l <= nextLv);
                        if (crossed.length > 0) {
                          setLevelUpFeatLevel(crossed[crossed.length - 1]);
                        }
                      }
                    }}
                    disabled={!creature.characterClass || lockClassProfile}
                    className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none disabled:opacity-40 ${lockClassProfile ? 'cursor-default pointer-events-none' : ''}`}
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map(lv => (
                      <option key={lv} value={lv}>{lv}</option>
                    ))}
                  </select>
                </div>
                {creature.characterClass && (() => {
                  const subLockedByLevel = (creature.characterLevel || 1) < SUBCLASS_UNLOCK_LEVEL;
                  const subDisabled = lockClassProfile || subLockedByLevel;
                  return (
                    <div>
                      <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1">
                        Subclase{subLockedByLevel ? ` (Nv. ${SUBCLASS_UNLOCK_LEVEL})` : ''}
                      </label>
                      <select
                        value={subLockedByLevel ? '' : (creature.characterSubclass || '')}
                        onChange={e => onUpdate(creature.id, { characterSubclass: e.target.value })}
                        disabled={subDisabled}
                        title={subLockedByLevel ? `En D&D 2024 todas las clases eligen subclase al Nivel ${SUBCLASS_UNLOCK_LEVEL}` : 'Elegir subclase'}
                        className={`bg-[#faf4e8] border border-[#8b6914]/40 rounded p-1.5 text-xs text-[#2c1a0e] focus:border-[#6b1a8b] focus:outline-none ${subDisabled ? 'opacity-55 cursor-not-allowed' : ''}`}
                      >
                        <option value="">
                          {subLockedByLevel ? `— Disponible en Nv. ${SUBCLASS_UNLOCK_LEVEL} —` : '— Sin subclase —'}
                        </option>
                        {(SUBCLASSES[creature.characterClass] || []).map(sc => {
                          const src = SUBCLASS_SOURCES[creature.characterClass]?.[sc];
                          const label = src && src !== 'PHB' ? `${sc} [${src}]` : sc;
                          return <option key={sc} value={sc}>{label}</option>;
                        })}
                      </select>
                    </div>
                  );
                })()}
                {creature.characterClass && (() => {
                  const syncCheck = computeSyncedClassResources(creature);
                  const pendingCount = syncCheck.missingCount + syncCheck.outdatedCount;
                  const hd = getCreatureHitDiceInfo(creature);
                  const conScore = parseInt(creature?.stats?.con, 10);
                  const conMod = Number.isNaN(conScore) ? 0 : Math.floor((conScore - 10) / 2);
                  const spendHitDie = () => {
                    if (hd.current <= 0) return;
                    const modStr = conMod === 0 ? '' : (conMod > 0 ? `+${conMod}` : `${conMod}`);
                    rollDice(`1d${hd.sides}${modStr}`, `Dado de Golpe · ${creature.name}`, (tot) => {
                      const healed = Math.max(1, Number(tot) || 1);
                      const nextHp = Math.min(Number(creature.maxHp) || 0, (Number(creature.currentHp) || 0) + healed);
                      onUpdate(creature.id, {
                        hitDiceCurrent: Math.max(0, hd.current - 1),
                        currentHp: nextHp,
                      });
                    }, null, { force: true });
                  };
                  return (
                    <div className="flex gap-1 self-end mb-0.5 flex-wrap items-center">
                      <button
                        type="button"
                        onClick={() => onUpdate(creature.id, { heroicInspiration: !creature.heroicInspiration })}
                        title={creature.heroicInspiration ? 'Inspiración Heroica activa (clic para gastar)' : 'Otorgar Inspiración Heroica (D&D 2024)'}
                        className={`h-7 px-1.5 inline-flex items-center justify-center gap-0.5 rounded border text-[10px] font-bold transition-colors ${
                          creature.heroicInspiration
                            ? 'bg-[#78350f] border-[#fbbf24] text-[#fde047] shadow-sm'
                            : 'bg-[#1a120a]/10 border-[#8b6914]/35 text-[#8b6914] hover:border-[#d4a84b]'
                        }`}
                      >
                        <i className={`${creature.heroicInspiration ? 'ph-fill' : 'ph-bold'} ph-star text-xs`}></i>
                      </button>
                      {!isPlayerView && (
                        <button
                          type="button"
                          disabled={hd.current <= 0}
                          onClick={spendHitDie}
                          title={`Gastar 1 Dado de Golpe (1d${hd.sides}${conMod >= 0 ? `+${conMod}` : conMod}) para curarse. Descanso Largo restaura el 100% (regla 2024).`}
                          className="h-7 px-1.5 inline-flex items-center gap-1 rounded bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/25 disabled:opacity-40 text-[#1a5c2a] border border-[#1a5c2a]/35 text-[9.5px] font-mono font-bold transition-colors"
                        >
                          <i className="ph-bold ph-heart text-[11px]"></i>
                          <span>d{hd.sides} {hd.current}/{hd.max}</span>
                        </button>
                      )}
                      {!isPlayerView ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onApplyRest(creature.id, 'short')}
                            title="Descanso Corto"
                            className="w-7 h-7 flex items-center justify-center rounded bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/25 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                          >
                            <i className="ph-bold ph-moon text-sm"></i>
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyRest(creature.id, 'long')}
                            title="Descanso Largo"
                            className="w-7 h-7 flex items-center justify-center rounded bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                          >
                            <i className="ph-bold ph-sun text-sm"></i>
                          </button>
                        </>
                      ) : (
                        onRequestDM && (
                          <>
                            <button
                              type="button"
                              onClick={() => onRequestDM('rest', { restType: 'short' })}
                              title="Pedir Descanso Corto al DM"
                              className="h-7 px-2 inline-flex items-center gap-1 rounded bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/20 text-[#1a3a6b] border border-[#1a3a6b]/30 text-[10px] font-bold transition-colors"
                            >
                              <i className="ph-bold ph-moon text-xs"></i>
                              Pedir corto
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDM('rest', { restType: 'long' })}
                              title="Pedir Descanso Largo al DM"
                              className="h-7 px-2 inline-flex items-center gap-1 rounded bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/20 text-[#4a1c6b] border border-[#4a1c6b]/30 text-[10px] font-bold transition-colors"
                            >
                              <i className="ph-bold ph-sun text-xs"></i>
                              Pedir largo
                            </button>
                          </>
                        )
                      )}
                      {!lockClassProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onSyncClassResources) {
                              onSyncClassResources(creature.id);
                            } else if (syncCheck.needsSync) {
                              onUpdate(creature.id, { classResources: syncCheck.nextResources });
                            }
                          }}
                          title={
                            syncCheck.needsSync
                              ? `Sincronizar recursos con ${creature.characterClass} Nv.${creature.characterLevel || 1} (D&D 2024): ${pendingCount} cambio(s) pendiente(s)`
                              : `Recursos sincronizados con ${creature.characterClass} Nv.${creature.characterLevel || 1} (D&D 2024)`
                          }
                          className={`h-7 px-2 flex items-center gap-1 rounded text-[10px] font-bold border transition-colors ${
                            syncCheck.needsSync
                              ? 'bg-[#8b6914] hover:bg-[#6b4c2a] text-[#faf4e8] border-[#8b6914] shadow-sm'
                              : 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/35'
                          }`}
                        >
                          <i className="ph-bold ph-arrows-clockwise text-xs"></i>
                          <span>Sincronizar 2024</span>
                          {syncCheck.needsSync && (
                            <span className="px-1 rounded-full bg-white/25 text-[9px] font-mono">
                              {pendingCount}
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Level-up Feat / ASI prompt when reaching level 4, 6/8/10/12/14/16/19 */}
              {!lockClassProfile && levelUpFeatLevel && (
                <div className="p-2.5 rounded-xl bg-gradient-to-r from-[#5c3317]/15 via-[#d4a84b]/20 to-[#5c3317]/15 border border-[#8b6914]/55 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <i className="ph-bold ph-sparkle text-base text-[#8b6914] flex-shrink-0"></i>
                    <div className="text-[11px] leading-tight text-[#2c1a0e]">
                      <strong className="font-cinzel">¡Nivel {levelUpFeatLevel} alcanzado!</strong>{' '}
                      Puedes elegir una <strong>Dote</strong> o <strong>Mejora de Característica (+2 / +1+1)</strong>.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setFeatPickerState({
                        title: `Dote o Mejora — Nivel ${levelUpFeatLevel}`,
                        subtitle: `${creature.name} · ${creature.characterClass || ''} Nv. ${creature.characterLevel || levelUpFeatLevel}`,
                        initialCategory: levelUpFeatLevel >= 19 ? 'epic' : 'general',
                      })}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-white text-[10.5px] font-bold transition-colors shadow-sm"
                    >
                      <i className="ph-bold ph-medal text-xs"></i>
                      Elegir Dote / ASI
                    </button>
                    <button
                      type="button"
                      onClick={() => setLevelUpFeatLevel(null)}
                      className="p-1 rounded hover:bg-[#8b6914]/20 text-[#6b4c2a]"
                      title="Ocultar aviso"
                    >
                      <i className="ph-bold ph-x text-xs"></i>
                    </button>
                  </div>
                </div>
              )}

              {/* Homebrew Species Senses & Traits by level (when PJ uses a Homebrew species) */}
              {(() => {
                const hbRace = getHomebrewRaceByIdOrName(creature.race);
                if (!hbRace) return null;
                const curLv = Math.max(1, parseInt(creature.characterLevel, 10) || 1);
                const traits = Array.isArray(hbRace.traits) ? hbRace.traits : [];
                if (!hbRace.darkvision && !hbRace.extraSenses && traits.length === 0) return null;
                return (
                  <div className="bg-[#faf4e8]/85 border border-[#6b1a8b]/35 rounded-xl p-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#6b1a8b] flex items-center gap-1.5">
                        <i className="ph-bold ph-flask text-xs"></i>
                        Especie Homebrew · {hbRace.name}
                      </span>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {hbRace.darkvision > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#1a3a6b]/15 text-[#1a3a6b]">
                            👁 Visión osc. {hbRace.darkvision} ft
                          </span>
                        )}
                        {hbRace.extraSenses && (
                          <span className="px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#5c3317]">
                            {hbRace.extraSenses}
                          </span>
                        )}
                      </div>
                    </div>
                    {traits.length > 0 && (
                      <div className="space-y-1">
                        {traits.map((tr, i) => {
                          const unlocked = curLv >= (tr.level || 1);
                          return (
                            <div
                              key={i}
                              className={`text-[11px] px-2 py-1 rounded border ${
                                unlocked
                                  ? 'bg-white/80 border-[#8b6914]/25 text-[#2c1a0e]'
                                  : 'bg-[#f0e6cc]/45 border-[#8b6914]/15 text-[#8a6d50] opacity-65'
                              }`}
                            >
                              <span className={`font-black mr-1.5 ${unlocked ? 'text-[#6b1a8b]' : 'text-[#8b6914]'}`}>
                                Nv.{tr.level || 1}
                              </span>
                              <strong>{tr.name}</strong>
                              {!unlocked && <span className="ml-1 text-[9px] uppercase font-bold">(Bloqueado)</span>}
                              {tr.desc && <span className="text-[#5c3317]"> — {tr.desc}</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Character Feats (Dotes) Section */}
              {(() => {
                const featsList = Array.isArray(creature.feats) ? creature.feats : [];
                if (lockClassProfile && featsList.length === 0) return null;
                return (
                  <div className="bg-[#faf4e8]/85 border border-[#8b6914]/30 rounded-xl p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#5c3317] flex items-center gap-1.5">
                        <i className="ph-bold ph-medal text-xs text-[#8b6914]"></i>
                        Dotes (Feats){featsList.length > 0 ? ` · ${featsList.length}` : ''}
                      </span>
                      {!lockClassProfile && (
                        <button
                          type="button"
                          onClick={() => setFeatPickerState({
                            title: 'Añadir Dote (Feat)',
                            subtitle: `${creature.name} · ${creature.characterClass || 'Sin clase'} Nv. ${creature.characterLevel || 1}`,
                            initialCategory: (creature.characterLevel || 1) >= 4 ? 'all' : 'origin',
                          })}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] text-[10px] font-bold transition-colors"
                        >
                          <i className="ph-bold ph-plus text-[9px]"></i>
                          Añadir Dote
                        </button>
                      )}
                    </div>

                    {featsList.length === 0 ? (
                      <p className="text-[11px] text-[#8b6914] italic">
                        Sin dotes añadidas aún. Pulsa «Añadir Dote» para elegir Dotes de Origen, Generales (Nv. 4+) o Bendiciones Épicas.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {featsList.map((f, i) => {
                          const fKey = f.key || `${f.id || f.name}_${i}`;
                          const isOpen = expandedFeatKey === fKey;
                          const cat = FEAT_CATEGORIES[f.category] || FEAT_CATEGORIES.general;
                          const asiText = f.asiApplied
                            ? Object.entries(f.asiApplied).map(([k, v]) => `+${v} ${STAT_LABELS_ES[k] || k}`).join(', ')
                            : '';
                          return (
                            <div key={fKey} className="rounded-lg bg-white/80 border border-[#8b6914]/25 overflow-hidden">
                              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedFeatKey(isOpen ? null : fKey)}
                                  className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
                                >
                                  <i className={`ph-bold ${isOpen ? 'ph-caret-down' : 'ph-caret-right'} text-[10px] text-[#8b6914] flex-shrink-0`}></i>
                                  <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">{f.name}</span>
                                  <span
                                    className={`text-[8.5px] font-bold px-1.5 py-px rounded-full flex-shrink-0 feat-cat-${f.category || 'general'}`}
                                  >
                                    {cat.short}
                                  </span>
                                  {asiText && (
                                    <span className="text-[9.5px] font-mono font-bold px-1.5 py-px rounded bg-[#1a5c2a]/12 text-[#1a5c2a] flex-shrink-0">
                                      {asiText}
                                    </span>
                                  )}
                                  {f.note && (
                                    <span className="text-[10px] text-[#6b4c2a] italic truncate">({f.note})</span>
                                  )}
                                </button>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  {f.levelTaken && (
                                    <span className="text-[9px] font-mono text-[#8b6914]">Nv.{f.levelTaken}</span>
                                  )}
                                  {!lockClassProfile && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFeatFromCreature(fKey)}
                                      title="Quitar dote"
                                      className="p-0.5 text-[#a08060] hover:text-[#7a1c1c]"
                                    >
                                      <i className="ph-bold ph-x text-[11px]"></i>
                                    </button>
                                  )}
                                </div>
                              </div>
                              {isOpen && (
                                <div className="px-3 pb-2.5 pt-1 border-t border-[#8b6914]/15 text-[11px] text-[#3d2512] leading-relaxed bg-[#faf4e8]/55">
                                  {f.description || f.summary}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {featPickerState && (
                <Suspense fallback={null}>
                  <FeatPickerModal
                    creature={creature}
                    title={featPickerState.title}
                    subtitle={featPickerState.subtitle}
                    initialCategory={featPickerState.initialCategory}
                    onSelect={handleAddFeatToCreature}
                    onClose={() => setFeatPickerState(null)}
                  />
                </Suspense>
              )}

              {/* Fighting Styles (native for Fighter, Paladin, Ranger, Swords Bard, or opt-in via feat) */}
              {(() => {
                const activeStyles = Array.isArray(creature.fightingStyles) ? creature.fightingStyles : [];
                const isNative = classHasNativeFightingStyle(creature.characterClass, creature.characterSubclass);
                const showSection = isNative || activeStyles.length > 0 || showFightingStylesOverride;
                const toggleStyle = (styleId) => {
                  if (lockClassProfile) return;
                  const next = activeStyles.includes(styleId)
                    ? activeStyles.filter(s => s !== styleId)
                    : [...activeStyles, styleId];
                  onUpdate(creature.id, { fightingStyles: next });
                };

                if (!showSection) {
                  if (lockClassProfile) return null;
                  return (
                    <div className="flex">
                      <button
                        type="button"
                        onClick={() => setShowFightingStylesOverride(true)}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6b4c2a] hover:text-[#1a5c2a] transition-colors"
                      >
                        <i className="ph-bold ph-medal text-xs"></i>
                        + Estilo de combate (dote / multiclase)
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="p-2.5 rounded-lg bg-[#faf4e8]/80 border border-[#8b6914]/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#5c3317] flex items-center gap-1.5">
                        <i className="ph-bold ph-medal text-sm text-[#8b6914]"></i>
                        Estilo de Combate
                        {activeStyles.length > 0 && (
                          <span className="text-[9px] px-1.5 py-0 rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                            {activeStyles.length} activo{activeStyles.length !== 1 ? 's' : ''}
                          </span>
                        )}
                      </span>
                      <span className="text-[9px] text-[#8a6d50] hidden sm:inline">
                        Arquería, Duelista, Arrojadizas y Desarmado se suman automáticamente a tus armas
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {FIGHTING_STYLES.map(st => {
                        const selected = activeStyles.includes(st.id);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            disabled={lockClassProfile}
                            onClick={() => toggleStyle(st.id)}
                            title={st.desc}
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full border transition-colors ${
                              selected
                                ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a] shadow-sm'
                                : 'bg-[#e8d4a8]/65 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#d8c290]'
                            } ${lockClassProfile ? 'cursor-default opacity-80' : ''}`}
                          >
                            {selected && <i className="ph-bold ph-check text-[10px]"></i>}
                            <span>{st.label}</span>
                            <span className={`text-[9px] font-mono ${selected ? 'text-[#c8f0b0]' : 'text-[#8b6914]'}`}>
                              {st.shortBonus}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {activeStyles.length > 0 && (
                      <div className="space-y-1 pt-1 border-t border-[#8b6914]/20">
                        {activeStyles.map(id => {
                          const st = FIGHTING_STYLES.find(x => x.id === id);
                          if (!st) return null;
                          return (
                            <p key={id} className="text-[10.5px] text-[#5c3317] leading-snug">
                              <strong className="text-[#2c1a0e]">{st.label}:</strong> {st.desc}
                            </p>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Companion / Familiar / Summon (discreet on non-companion classes, prominent on Ranger/Druid/Wizard/Warlock/Artificer/Paladin) */}
              {creature.type === 'player' && (() => {
                const companionsList = Array.isArray(creature.companions) ? creature.companions : [];
                const isNativeCompClass = COMPANION_CLASSES.has(creature.characterClass);
                const showCompSection = isNativeCompClass || companionsList.length > 0 || showCompanionPanelOverride;

                if (!showCompSection) {
                  if (lockClassProfile || isPlayerView) return null;
                  return (
                    <div className="flex">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanionPanelOverride(true);
                          setShowAddCompanionForm(true);
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6b4c2a] hover:text-[#1a3a6b] transition-colors"
                      >
                        <i className="ph-bold ph-paw-print text-xs"></i>
                        + Compañero / Familiar / Invocación (campaña)
                      </button>
                    </div>
                  );
                }

                const handleSaveCompanion = () => {
                  const tpl = COMPANION_TEMPLATES.find(t => t.id === companionDraft.templateId);
                  const entry = {
                    id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    templateId: companionDraft.templateId,
                    name: companionDraft.name.trim() || tpl?.name || 'Compañero',
                    ...(companionDraft.templateId === 'custom' ? {
                      ac: parseInt(companionDraft.ac, 10) || 12,
                      maxHp: parseInt(companionDraft.maxHp, 10) || 15,
                      speed: parseInt(companionDraft.speed, 10) || 30,
                      attackName: companionDraft.attackName.trim(),
                      attackHit: companionDraft.attackHit.trim() || '+4',
                      attackDmg: companionDraft.attackDmg.trim() || '1d6+2',
                    } : {}),
                    notes: companionDraft.notes.trim(),
                  };
                  onUpdate(creature.id, { companions: [...companionsList, entry] });
                  setShowAddCompanionForm(false);
                  setCompanionDraft(d => ({ ...d, name: '', notes: '' }));
                };

                const handleDeleteCompanion = (comp) => {
                  const label = comp.name || 'este compañero';
                  if (!window.confirm(`¿Eliminar a «${label}» de la ficha de ${creature.name}?`)) return;
                  if (onDismissCompanion) onDismissCompanion(creature.id, comp.id);
                  onUpdate(creature.id, { companions: companionsList.filter(c => c.id !== comp.id) });
                };

                return (
                  <div className="p-2.5 rounded-xl bg-[#faf4e8]/85 border border-[#8b6914]/30 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] uppercase font-bold tracking-wider text-[#5c3317] flex items-center gap-1.5">
                        <i className="ph-bold ph-paw-print text-xs text-[#8b6914]"></i>
                        Compañero / Invocación{companionsList.length > 0 ? ` · ${companionsList.length}` : ''}
                      </span>
                      {!lockClassProfile && !isPlayerView && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowCompanionMonsterPicker(true)}
                            title="Importar una criatura completa desde el Bestiario, Monstruos Propios o Módulos"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#8b6914] hover:bg-[#6e520e] text-[#faf4e8] text-[10px] font-bold transition-colors"
                          >
                            <i className="ph-bold ph-book-open-text text-[10px]"></i>
                            Importar criatura
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const rec = COMPANION_TEMPLATES.find(t => t.recommendedClasses.includes(creature.characterClass));
                              if (rec && !showAddCompanionForm) {
                                setCompanionDraft(d => ({ ...d, templateId: rec.id }));
                              }
                              setShowAddCompanionForm(v => !v);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1a5c2a] hover:bg-[#12421e] text-[#f2e0b6] text-[10px] font-bold transition-colors"
                          >
                            <i className={`ph-bold ${showAddCompanionForm ? 'ph-x' : 'ph-plus'} text-[9px]`}></i>
                            {showAddCompanionForm ? 'Cancelar' : 'Plantilla'}
                          </button>
                        </div>
                      )}
                    </div>

                    {showAddCompanionForm && !lockClassProfile && !isPlayerView && (
                      <div className="p-2.5 rounded-lg bg-white/80 border border-[#8b6914]/30 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[9.5px] font-bold text-[#5c3317] mb-0.5">Plantilla escalable</label>
                            <select
                              value={companionDraft.templateId}
                              onChange={e => setCompanionDraft(d => ({ ...d, templateId: e.target.value }))}
                              className="w-full px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-[11px] font-bold text-[#2c1a0e]"
                            >
                              {COMPANION_TEMPLATES.map(t => (
                                <option key={t.id} value={t.id}>{t.name} — {t.tag}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9.5px] font-bold text-[#5c3317] mb-0.5">Nombre propio (opcional)</label>
                            <input
                              type="text"
                              value={companionDraft.name}
                              onChange={e => setCompanionDraft(d => ({ ...d, name: e.target.value }))}
                              placeholder="Ej. Colmillo, Búho Arcano, Rex..."
                              className="w-full px-2 py-1 rounded bg-white border border-[#8b6914]/35 text-[11px] font-bold text-[#2c1a0e]"
                            />
                          </div>
                        </div>

                        {companionDraft.templateId === 'custom' && (
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">CA</label>
                              <input type="number" value={companionDraft.ac} onChange={e => setCompanionDraft(d => ({ ...d, ac: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] font-bold text-[#2c1a0e]" />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">PG</label>
                              <input type="number" value={companionDraft.maxHp} onChange={e => setCompanionDraft(d => ({ ...d, maxHp: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] font-bold text-[#2c1a0e]" />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">Vel (ft)</label>
                              <input type="number" step={5} value={companionDraft.speed} onChange={e => setCompanionDraft(d => ({ ...d, speed: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] font-bold text-[#2c1a0e]" />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">Ataque</label>
                              <input type="text" value={companionDraft.attackName} onChange={e => setCompanionDraft(d => ({ ...d, attackName: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] text-[#2c1a0e]" />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">Impacto</label>
                              <input type="text" value={companionDraft.attackHit} onChange={e => setCompanionDraft(d => ({ ...d, attackHit: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] text-[#2c1a0e]" />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-[#5c3317]">Daño</label>
                              <input type="text" value={companionDraft.attackDmg} onChange={e => setCompanionDraft(d => ({ ...d, attackDmg: e.target.value }))} className="w-full px-1.5 py-0.5 rounded bg-white border border-[#8b6914]/35 text-[11px] text-[#2c1a0e]" />
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={companionDraft.notes}
                            onChange={e => setCompanionDraft(d => ({ ...d, notes: e.target.value }))}
                            placeholder="Notas o rasgos extra (opcional)..."
                            className="flex-1 px-2 py-1 rounded bg-white border border-[#8b6914]/30 text-[11px] text-[#2c1a0e]"
                          />
                          <button
                            type="button"
                            onClick={handleSaveCompanion}
                            className="px-3 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#12421e] text-[#f2e0b6] text-[11px] font-bold"
                          >
                            Guardar
                          </button>
                        </div>
                      </div>
                    )}

                    {companionsList.length === 0 ? (
                      <p className="text-[11px] text-[#8b6914] italic">
                        Sin compañeros configurados. Añade una bestia, familiar o invocación para sacarlo en bloque con {creature.name} en 1 clic.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {companionsList.map(comp => {
                          const preview = buildCompanionCreaturePayload(comp, creature);
                          const activeInCombat = (allCreatures || []).find(
                            c => c.companionOf === creature.id && c.companionEntryId === comp.id
                          );
                          const tpl = COMPANION_TEMPLATES.find(t => t.id === comp.templateId);
                          const effectiveToken = activeInCombat?.token || comp.token || '';
                          const effectiveFrame = activeInCombat?.tokenFrame || comp.tokenFrame || 'auto';
                          const effectiveMode = activeInCombat?.tokenMode || comp.tokenMode || 'circle';
                          return (
                            <div
                              key={comp.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/80 border border-[#8b6914]/25"
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <button
                                  type="button"
                                  disabled={lockClassProfile || isPlayerView}
                                  onClick={() => setEditingCompanionToken({
                                    ...comp,
                                    token: effectiveToken,
                                    tokenFrame: effectiveFrame,
                                    tokenMode: effectiveMode,
                                    activeId: activeInCombat?.id || null,
                                  })}
                                  title={lockClassProfile || isPlayerView ? preview.name : 'Cambiar imagen / peana del compañero'}
                                  className="relative group flex-shrink-0 rounded-full focus:outline-none"
                                >
                                  <TokenAvatar
                                    token={effectiveToken}
                                    tokenFrame={effectiveFrame}
                                    tokenMode={effectiveMode}
                                    name={preview.name}
                                    type="neutral"
                                    size={34}
                                    fallback={
                                      <div className="w-[34px] h-[34px] rounded-full bg-[#e8d4a8] border border-[#8b6914]/45 flex items-center justify-center text-[#5c3317]">
                                        <i className={`ph-bold ${tpl?.icon || 'ph-paw-print'} text-sm`}></i>
                                      </div>
                                    }
                                  />
                                  {!lockClassProfile && !isPlayerView && (
                                    <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#1a3a6b] text-[#f2e0b6] flex items-center justify-center shadow text-[9px] opacity-85 group-hover:opacity-100">
                                      <i className="ph-bold ph-camera"></i>
                                    </span>
                                  )}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {!lockClassProfile && !isPlayerView ? (
                                      <input
                                        type="text"
                                        value={comp.name ?? preview.name}
                                        onChange={e => {
                                          const newName = e.target.value;
                                          const updatedList = companionsList.map(c =>
                                            c.id === comp.id ? { ...c, name: newName } : c
                                          );
                                          onUpdate(creature.id, { companions: updatedList });
                                          if (activeInCombat) {
                                            onUpdate(activeInCombat.id, { name: newName || preview.name });
                                          }
                                        }}
                                        placeholder="Nombre del compañero..."
                                        title="Haz clic para renombrar al compañero"
                                        className="font-bold text-xs text-[#2c1a0e] bg-transparent border-b border-transparent hover:border-[#8b6914]/45 focus:border-[#1a3a6b] focus:outline-none max-w-[160px]"
                                      />
                                    ) : (
                                      <span className="font-bold text-xs text-[#2c1a0e]">{preview.name}</span>
                                    )}
                                    <span className="text-[10px] font-bold text-[#7a1c1c]">♥ {preview.maxHp}</span>
                                    <span className="text-[10px] font-bold text-[#1a3a6b]">🛡 {preview.ac}</span>
                                    <span className="text-[10px] text-[#6b4c2a]">⚡ {preview.speed} ft</span>
                                    {preview.cr && (
                                      <span className="text-[9.5px] font-bold text-[#8b6914]">CR {preview.cr}</span>
                                    )}
                                    {activeInCombat && (
                                      <span
                                        className="text-[9px] font-bold uppercase px-1.5 py-px rounded-full bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35"
                                        title={`En bloque con ${creature.name} y controlable por el jugador en el mapa y su hoja`}
                                      >
                                        En bloque · Controlable
                                      </span>
                                    )}
                                  </div>
                                  {preview.weapons.length > 0 && (
                                    <div className="text-[10px] text-[#5c3317] flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
                                      {preview.weapons.map((w, wi) => (
                                        <span key={wi}>
                                          {w.name}: <strong>{w.hit}</strong> ({w.dmg})
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {!lockClassProfile && !isPlayerView ? (
                                    <input
                                      type="text"
                                      value={comp.notes || ''}
                                      onChange={e => {
                                        const newNotes = e.target.value;
                                        const updatedList = companionsList.map(c =>
                                          c.id === comp.id ? { ...c, notes: newNotes } : c
                                        );
                                        onUpdate(creature.id, { companions: updatedList });
                                        if (activeInCombat) {
                                          onUpdate(activeInCombat.id, { actionDescription: newNotes });
                                        }
                                      }}
                                      placeholder="Multiataque / rasgos (ej. Multiataque: 1 Pico + 1 Garras)..."
                                      className="w-full mt-0.5 text-[10px] text-[#6b4c2a] bg-transparent border-b border-transparent hover:border-[#8b6914]/35 focus:border-[#1a3a6b] focus:outline-none placeholder:text-[#a08060]/70"
                                    />
                                  ) : (
                                    preview.actionDescription && (
                                      <div className="text-[10px] text-[#6b4c2a] truncate mt-0.5">{preview.actionDescription}</div>
                                    )
                                  )}
                                </div>
                              </div>

                              {!isPlayerView && onSummonCompanion && (
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  {!lockClassProfile && (
                                    <button
                                      type="button"
                                      onClick={() => setEditingCompanionToken({
                                        ...comp,
                                        token: effectiveToken,
                                        tokenFrame: effectiveFrame,
                                        tokenMode: effectiveMode,
                                        activeId: activeInCombat?.id || null,
                                      })}
                                      title="Configurar peana e imagen"
                                      className="px-2 py-0.5 rounded bg-[#8b6914]/15 hover:bg-[#8b6914]/25 text-[#5c3317] text-[10px] font-bold transition-colors flex items-center gap-1"
                                    >
                                      <i className="ph-bold ph-image text-[10px]"></i>
                                      Peana
                                    </button>
                                  )}
                                  {activeInCombat ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onSummonCompanion(creature.id, comp)}
                                        title="Recalcular PG, CA y ataque al nivel actual del PJ"
                                        className="px-2 py-0.5 rounded bg-[#1a3a6b]/15 hover:bg-[#1a3a6b]/25 text-[#1a3a6b] text-[10px] font-bold transition-colors"
                                      >
                                        ↻ Nv.{creature.characterLevel || 1}
                                      </button>
                                      {onDismissCompanion && (
                                        <button
                                          type="button"
                                          onClick={() => onDismissCompanion(creature.id, comp.id)}
                                          className="px-2 py-0.5 rounded bg-[#7a1c1c]/12 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] text-[10px] font-bold transition-colors"
                                        >
                                          Retirar
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onSummonCompanion(creature.id, comp)}
                                      className="px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] text-[10px] font-bold transition-colors flex items-center gap-1"
                                    >
                                      <i className="ph-bold ph-swords text-[10px]"></i>
                                      Sacar en bloque
                                    </button>
                                  )}
                                  {!lockClassProfile && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCompanion(comp)}
                                      className="p-1 text-[#a08060] hover:text-[#7a1c1c] transition-colors"
                                      title="Eliminar compañero"
                                    >
                                      <i className="ph-bold ph-trash text-xs"></i>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {editingCompanionToken && (
                      <Suspense fallback={null}>
                        <TokenEditorModal
                          creatureName={editingCompanionToken.name || 'Compañero'}
                          creatureType="neutral"
                          initialToken={editingCompanionToken.token || ''}
                          initialFrame={editingCompanionToken.tokenFrame || 'auto'}
                          initialMode={editingCompanionToken.tokenMode || 'circle'}
                          onSave={({ token, tokenFrame, tokenMode }) => {
                            const updatedList = companionsList.map(c =>
                              c.id === editingCompanionToken.id
                                ? { ...c, token, tokenFrame, tokenMode }
                                : c
                            );
                            onUpdate(creature.id, { companions: updatedList });
                            if (editingCompanionToken.activeId) {
                              onUpdate(editingCompanionToken.activeId, { token, tokenFrame, tokenMode });
                            }
                            setEditingCompanionToken(null);
                          }}
                          onClose={() => setEditingCompanionToken(null)}
                        />
                      </Suspense>
                    )}

                    {showCompanionMonsterPicker && (
                      <Suspense fallback={null}>
                        <MonsterPickerModal
                          onSelect={(monster) => {
                            const entry = {
                              id: `comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              templateId: 'monster',
                              name: monster.name || 'Compañero',
                              token: monster.token || '',
                              tokenFrame: monster.tokenFrame || 'auto',
                              tokenMode: monster.tokenMode || 'circle',
                              monsterTemplate: {
                                name: monster.name,
                                ac: monster.ac,
                                maxHp: monster.maxHp ?? monster.hp,
                                speed: monster.speed,
                                cr: monster.cr,
                                monsterType: monster.monsterType,
                                stats: monster.stats ? { ...monster.stats } : null,
                                weapons: Array.isArray(monster.weapons) ? monster.weapons.map(w => ({ ...w })) : [],
                                spells: Array.isArray(monster.spells) ? [...monster.spells] : [],
                                resistances: Array.isArray(monster.resistances) ? [...monster.resistances] : [],
                                immunities: Array.isArray(monster.immunities) ? [...monster.immunities] : [],
                                vulnerabilities: Array.isArray(monster.vulnerabilities) ? [...monster.vulnerabilities] : [],
                                savingThrowProfs: monster.savingThrowProfs ? { ...monster.savingThrowProfs } : null,
                                actionDescription: monster.actionDescription || '',
                                token: monster.token || '',
                                tokenFrame: monster.tokenFrame || 'auto',
                                tokenMode: monster.tokenMode || 'circle',
                              },
                            };
                            onUpdate(creature.id, { companions: [...companionsList, entry] });
                            setShowCompanionMonsterPicker(false);
                          }}
                          onClose={() => setShowCompanionMonsterPicker(false)}
                        />
                      </Suspense>
                    )}
                  </div>
                );
              })()}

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
                      <img src={raceIconUrl} alt="" className="w-6 h-6 mb-1.5 flex-shrink-0 svg-ink" />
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

                const otherRes = allRes.filter(([k]) => !/^slot\d+$/.test(k) && k !== 'cantrips' && k !== 'pactSlots');

                const longRes  = otherRes.filter(([, r]) => r.restType === 'long');
                const shortRes = otherRes.filter(([, r]) => r.restType === 'short');
                const turnRes  = otherRes.filter(([, r]) => r.restType === 'turn');

                return (
                  <>
                    {/* ── Short rest resources + proficiencies (spell slots now live in Magia tab) ── */}
                    <div className="flex gap-3 items-start">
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
                                  isPlayerView={isPlayerView}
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
                                      disabled={isPlayerView || readOnly}
                                      onClick={() => !isPlayerView && toggleFn(creature.id, item)}
                                      title={item}
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded border transition-all ${
                                        isActive
                                          ? activeCls
                                          : 'bg-[#e8d4a8] border-[#8b6914]/30 text-[#a08060] hover:border-[#8b6914]/60 hover:text-[#6b4c2a]'
                                      } ${isPlayerView ? 'cursor-default' : ''}`}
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
                              isPlayerView={isPlayerView}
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
                              isPlayerView={isPlayerView}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
        </div>
      )}

      {/* ── PERFIL TAB ── */}
      {activeTab === 'perfil' && (
        <div className="flex flex-col gap-4">

          {/* Lore */}
          <div>
            <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">Trasfondo / Lore</label>
            <textarea
              value={creature.backgroundLore || ''}
              onChange={e => onUpdate(creature.id, { backgroundLore: e.target.value })}
              placeholder="Historia del personaje..."
              className="w-full h-[72px] bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-1.5 text-[10px] text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none resize-none custom-scrollbar"
            />
          </div>

          {/* Narrative fields integrated from Módulos: Descripción, Diálogos y Secretos (Solo DM) */}
          <div className="flex flex-col gap-2.5">
            <div>
              <label className="text-[9px] uppercase font-bold text-[#6b4c2a] block mb-1 tracking-wider">
                Descripción
              </label>
              <textarea
                value={creature.profileDescription || ''}
                onChange={e => onUpdate(creature.id, { profileDescription: e.target.value })}
                disabled={readOnly}
                placeholder="Rasgos físicos, apariencia, personalidad y forma de hablar..."
                rows={3}
                className="w-full bg-[#faf4e8]/80 border border-[#8b6914]/30 rounded p-2 text-[11px] text-[#2c1a0e] focus:border-[#1a3a6b] focus:outline-none resize-y custom-scrollbar disabled:opacity-75"
              />
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-[#4a1c6b] block mb-1 tracking-wider">
                Diálogos o frases clave
              </label>
              <textarea
                value={creature.keyDialogues || ''}
                onChange={e => onUpdate(creature.id, { keyDialogues: e.target.value })}
                disabled={readOnly}
                placeholder='"Si cruzan el puente al anochecer, no miren hacia el barranco..."'
                rows={2}
                className="w-full bg-[#f5ead4]/80 border border-[#4a1c6b]/30 rounded p-2 text-[11px] text-[#2c1a0e] italic focus:border-[#4a1c6b] focus:outline-none resize-y custom-scrollbar disabled:opacity-75"
              />
            </div>

            {!isPlayerView && (
              <div>
                <label className="text-[9px] uppercase font-bold text-[#7a1c1c] block mb-1 tracking-wider">
                  <i className="ph-bold ph-lock-simple mr-1"></i>
                  Secretos y Motivaciones (Solo DM)
                </label>
                <textarea
                  value={creature.dmSecrets || ''}
                  onChange={e => onUpdate(creature.id, { dmSecrets: e.target.value })}
                  placeholder="Información privada que solo tú ves..."
                  rows={3}
                  className="w-full bg-[#7a1c1c]/8 border border-[#7a1c1c]/30 rounded p-2 text-[11px] text-[#2c1a0e] focus:border-[#7a1c1c] focus:outline-none resize-y custom-scrollbar"
                />
              </div>
            )}

            {!isPlayerView && creature.type !== 'player' && (
              <MerchantProfileSection creature={creature} onUpdate={onUpdate} />
            )}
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
            {!collapsed.items && <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1">
                <i className="ph-bold ph-backpack text-[#8b6914] text-sm"></i>
                <span className="text-[9px] uppercase font-bold text-[#6b4c2a] tracking-wider">Objetos</span>
                <span className="text-[9px] font-bold text-[#a08060]">({getUnifiedCreatureItems(creature).length})</span>
              </div>
              <div className="inline-flex rounded-md border border-[#8b6914]/35 overflow-hidden bg-[#faf4e8]/80">
                <button
                  type="button"
                  onClick={() => toggleItemsViewMode('grid')}
                  title="Vista Mochila (grilla estilo RPG)"
                  className={`px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1 transition-colors ${
                    itemsViewMode === 'grid'
                      ? 'bg-[#2c1a0e] text-[#f5d07a]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]/60'
                  }`}
                >
                  <i className="ph-bold ph-squares-four text-[10px]"></i>
                  <span>Mochila</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleItemsViewMode('list')}
                  title="Vista Lista clásica"
                  className={`px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1 transition-colors ${
                    itemsViewMode === 'list'
                      ? 'bg-[#2c1a0e] text-[#f5d07a]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]/60'
                  }`}
                >
                  <i className="ph-bold ph-list-bullets text-[10px]"></i>
                  <span>Lista</span>
                </button>
              </div>
            </div>}
            {!collapsed.items && (
              <div className="flex flex-col gap-2">
                {itemsViewMode === 'grid' ? (
                  <ItemSlotGrid
                    items={getUnifiedCreatureItems(creature)}
                    narrow={narrow}
                    isPlayerView={isPlayerView}
                    readOnly={readOnly}
                    showPrice={Boolean(creature.isMerchant)}
                    canToggleForSale={!isPlayerView && creature.type !== 'player'}
                    emptyLabel="Sin objetos"
                    isConsumable={isConsumable}
                    isQuickCombatItem={isQuickCombatItem}
                    hasRichCardData={hasRichCardData}
                    isWeaponEquipped={(item) => isItemEquippedAsWeapon(creature, item)}
                    onToggleEquipWeapon={!readOnly ? (item) => {
                      const patch = buildToggleWeaponEquipPatch(creature, item);
                      if (patch) onUpdate(creature.id, patch);
                    } : null}
                    onUpdateItem={(itemId, field, value) => {
                      const hasLegacy = Array.isArray(creature.merchantItems) && creature.merchantItems.length > 0;
                      if (hasLegacy || (field === 'forSale' && value && !creature.isMerchant)) {
                        const unified = getUnifiedCreatureItems(creature).map(it =>
                          it.id !== itemId ? it : { ...it, [field]: value }
                        );
                        const patch = { items: unified, merchantItems: [] };
                        if (field === 'forSale' && value && !creature.isMerchant) {
                          patch.isMerchant = true;
                        }
                        onUpdate(creature.id, patch);
                      } else {
                        onUpdateItem(creature.id, itemId, field, value);
                      }
                    }}
                    onRemoveItem={(itemId) => {
                      const hasLegacy = Array.isArray(creature.merchantItems) && creature.merchantItems.length > 0;
                      if (hasLegacy) {
                        const unified = getUnifiedCreatureItems(creature).filter(it => it.id !== itemId);
                        onUpdate(creature.id, { items: unified, merchantItems: [] });
                      } else {
                        onRemoveItem(creature.id, itemId);
                      }
                    }}
                    onOpenCard={(item) => {
                      if (isPlayerView) {
                        if (hasRichCardData(item)) {
                          setQuickViewCardState({
                            card: { ...item, itemKind: item.itemKind || 'wondrous' },
                            onEdit: null,
                          });
                        }
                        return;
                      }
                      if (hasRichCardData(item)) {
                        setQuickViewCardState({
                          card: { ...item, itemKind: item.itemKind || 'wondrous' },
                          onEdit: () => {
                            setQuickViewCardState(null);
                            setCardForgeState({
                              initialCard: { ...item, itemKind: item.itemKind || 'wondrous' },
                              defaultKind: item.itemKind || 'wondrous',
                              initialMode: 'edit',
                              readOnly: false,
                              target: { kind: 'item', itemId: item.id },
                            });
                          },
                        });
                      } else {
                        setCardForgeState({
                          initialCard: { ...item, itemKind: item.itemKind || 'wondrous' },
                          defaultKind: item.itemKind || 'wondrous',
                          initialMode: 'edit',
                          readOnly: false,
                          target: { kind: 'item', itemId: item.id },
                        });
                      }
                    }}
                  />
                ) : (
                <div className={`grid ${narrow ? 'grid-cols-1' : 'grid-cols-2 md:grid-cols-3'} gap-1.5`}>
                  {(creature.items || []).map(item => (
                    <div key={item.id} className="group flex flex-col rounded border border-[#8b6914]/20 overflow-hidden bg-[#faf4e8]/60 hover:bg-[#faf4e8] transition-colors">
                      {/* Name row + delete */}
                      <div className="flex items-center gap-1 px-1.5 pt-1.5 pb-0.5">
                        {isPlayerView ? (
                          <>
                            {item.cardImage ? (
                              <button
                                type="button"
                                onClick={() => setQuickViewCardState({
                                  card: { ...item, itemKind: item.itemKind || 'wondrous' },
                                  onEdit: null,
                                })}
                                className="w-6 h-6 rounded overflow-hidden border border-[#8b6914]/55 flex-shrink-0 hover:scale-105 transition-transform bg-[#1b120b]"
                                title="Ver carta del objeto"
                              >
                                <img
                                  src={item.cardImage}
                                  alt={item.name || 'Objeto'}
                                  className="w-full h-full object-cover block"
                                  style={{ objectPosition: `50% ${typeof item.imagePosY === 'number' ? item.imagePosY : 50}%` }}
                                />
                              </button>
                            ) : (
                              <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 flex items-center justify-center flex-shrink-0">
                                <ItemRpgIcon item={item} size={13} />
                              </span>
                            )}
                            <span className="flex-1 min-w-0 text-xs font-semibold text-[#2c1a0e] truncate">{item.name || <span className="text-[#a08060] italic">Sin nombre</span>}</span>
                            {hasRichCardData(item) && (
                              <button
                                type="button"
                                onClick={() => setQuickViewCardState({
                                  card: { ...item, itemKind: item.itemKind || 'wondrous' },
                                  onEdit: null,
                                })}
                                className="flex-shrink-0 text-[#4a1c6b] hover:bg-[#4a1c6b]/15 p-0.5 rounded transition-colors"
                                title="Ver carta del objeto"
                              >
                                <i className="ph-fill ph-cards text-xs"></i>
                              </button>
                            )}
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
                            {item.cardImage ? (
                              <button
                                type="button"
                                onClick={() => setQuickViewCardState({
                                  card: { ...item, itemKind: item.itemKind || 'wondrous' },
                                  onEdit: () => {
                                    setQuickViewCardState(null);
                                    setCardForgeState({
                                      initialCard: { ...item, itemKind: item.itemKind || 'wondrous' },
                                      defaultKind: item.itemKind || 'wondrous',
                                      initialMode: 'edit',
                                      readOnly: false,
                                      target: { kind: 'item', itemId: item.id },
                                    });
                                  },
                                })}
                                className="w-6 h-6 rounded overflow-hidden border border-[#8b6914]/55 flex-shrink-0 hover:scale-105 transition-transform bg-[#1b120b]"
                                title="Ver carta del objeto"
                              >
                                <img
                                  src={item.cardImage}
                                  alt={item.name || 'Objeto'}
                                  className="w-full h-full object-cover block"
                                  style={{ objectPosition: `50% ${typeof item.imagePosY === 'number' ? item.imagePosY : 50}%` }}
                                />
                              </button>
                            ) : (
                              <span className="w-5 h-5 rounded bg-[#231811] border border-[#8b6914]/45 flex items-center justify-center flex-shrink-0">
                                <ItemRpgIcon item={item} size={13} />
                              </span>
                            )}
                            <input
                              value={item.name}
                              onChange={e => onUpdateItem(creature.id, item.id, 'name', e.target.value)}
                              placeholder="Nombre..."
                              className="flex-1 min-w-0 bg-transparent border-b border-transparent hover:border-[#8b6914]/40 focus:border-[#1a3a6b] focus:outline-none text-xs font-semibold text-[#2c1a0e] placeholder-[#a08060] transition-colors truncate"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (hasRichCardData(item)) {
                                  setQuickViewCardState({
                                    card: { ...item, itemKind: item.itemKind || 'wondrous' },
                                    onEdit: () => {
                                      setQuickViewCardState(null);
                                      setCardForgeState({
                                        initialCard: { ...item, itemKind: item.itemKind || 'wondrous' },
                                        defaultKind: item.itemKind || 'wondrous',
                                        initialMode: 'edit',
                                        readOnly: false,
                                        target: { kind: 'item', itemId: item.id },
                                      });
                                    },
                                  });
                                } else {
                                  setCardForgeState({
                                    initialCard: { ...item, itemKind: item.itemKind || 'wondrous' },
                                    defaultKind: item.itemKind || 'wondrous',
                                    initialMode: 'edit',
                                    readOnly: false,
                                    target: { kind: 'item', itemId: item.id },
                                  });
                                }
                              }}
                              className={`flex-shrink-0 p-0.5 rounded transition-colors ${
                                hasRichCardData(item)
                                  ? 'text-[#4a1c6b] bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/22'
                                  : 'text-[#8a6d50] hover:text-[#4a1c6b]'
                              }`}
                              title={hasRichCardData(item) ? 'Ver carta de este objeto' : 'Crear carta imprimible para este objeto'}
                            >
                              <i className={`ph-${hasRichCardData(item) ? 'fill' : 'bold'} ph-cards text-xs`}></i>
                            </button>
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
                        {!isPlayerView && (
                          <button
                            type="button"
                            onClick={() => {
                              const currentlyShown = isQuickCombatItem(item);
                              onUpdateItem(creature.id, item.id, 'showInCombat', !currentlyShown);
                            }}
                            title={isQuickCombatItem(item) ? 'Visible en Combate (clic para ocultar)' : 'Mostrar en acceso rápido de Combate'}
                            className={`ml-auto px-1.5 py-0.5 rounded text-[9px] font-bold border flex items-center gap-0.5 transition-colors ${
                              isQuickCombatItem(item)
                                ? 'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/40'
                                : 'bg-transparent text-[#a08060] border-transparent hover:border-[#8b6914]/35 hover:text-[#6b4c2a]'
                            }`}
                          >
                            <i className="ph-bold ph-crosshair text-[10px]"></i>
                            <span className="hidden sm:inline">Combate</span>
                          </button>
                        )}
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
                )}
                {!isPlayerView ? (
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
                    <button
                      type="button"
                      onClick={() => setCardForgeState({
                        initialCard: null,
                        defaultKind: 'wondrous',
                        initialMode: 'edit',
                        readOnly: false,
                        target: { kind: 'newItem' },
                      })}
                      className="text-[10px] font-bold text-[#4a1c6b] hover:text-[#7a1c1c] uppercase tracking-wider flex items-center gap-1 transition-colors"
                      title="Forjar una carta de objeto mágico imprimible o cargar una guardada"
                    >
                      <i className="ph-bold ph-cards text-sm"></i> Forjar / Cargar carta
                    </button>
                  </div>
                ) : (
                  onRequestDM && (
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <button
                        type="button"
                        onClick={() => onRequestDM('item')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#8b6914]/12 hover:bg-[#8b6914]/22 text-[#5c3317] border border-[#8b6914]/35 text-[10.5px] font-bold transition-colors"
                      >
                        <i className="ph-bold ph-hand-waving text-xs text-[#8b6914]"></i>
                        Pedir objeto al DM
                      </button>
                    </div>
                  )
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

          {/* ── ESPECIAL (Sellos, facciones y mecánicas custom integradas en Perfil) ── */}
          <div className="mt-3 pt-3 border-t-2 border-[#8b6914]/30">
            <div className="flex items-center gap-1.5 mb-2">
              <i className="ph-bold ph-sparkle text-[#8b6914] text-sm"></i>
              <span className="font-cinzel font-bold text-xs uppercase tracking-wider text-[#5c3317]">
                Especial · Sellos, Facciones y Mecánicas
              </span>
            </div>
            <Suspense fallback={null}>
              <CustomMechanicsPanel
                creature={creature}
                onUpdate={onUpdate}
                onApplyRest={onApplyRest}
                readOnly={readOnly}
                isPlayerView={isPlayerView}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* ── ESPECIAL TAB (Mecánicas de campaña y lore a medida) ── */}
      {activeTab === 'especial' && (
        <Suspense fallback={null}>
          <CustomMechanicsPanel
            creature={creature}
            onUpdate={onUpdate}
            onApplyRest={onApplyRest}
            readOnly={readOnly}
            isPlayerView={isPlayerView}
          />
        </Suspense>
      )}

      {/* ── DIARIO TAB (Pistas PNJ / Diario estilo Baldur's Gate 3 + Notas libres) ── */}
      {activeTab === 'diario' && (
        <CreatureJournalTab
          creature={creature}
          allCreatures={allCreatures}
          journalEntries={journalEntries}
          isPlayerView={isPlayerView}
          canEdit={!readOnly}
          defaultSessionLabel={defaultSessionLabel}
          onUpdate={onUpdate}
        />
      )}

      {open5ePickerOpen && (
        <Suspense fallback={null}>
          <Open5eItemPickerModal
            showForSaleOption={creature.type !== 'player'}
            defaultForSale={Boolean(creature.isMerchant)}
            onSelectMany={importedItems => {
              let nextItems = [...getUnifiedCreatureItems(creature)];
              let anyForSale = false;
              for (const item of importedItems) {
                const qty = Math.max(1, Number(item.quantity) || 1);
                if (item.forSale) anyForSale = true;
                const existingIdx = nextItems.findIndex(
                  x => (x.name || '').toLowerCase() === (item.name || '').toLowerCase()
                    && (x.rarity || '') === (item.rarity || '')
                    && Boolean(x.forSale) === Boolean(item.forSale)
                );
                if (existingIdx >= 0) {
                  nextItems[existingIdx] = {
                    ...nextItems[existingIdx],
                    quantity: (Number(nextItems[existingIdx].quantity) || 1) + qty,
                  };
                } else {
                  const id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
                  nextItems.push({
                    id,
                    name: item.name,
                    description: item.description || '',
                    quantity: qty,
                    value: item.value || 0,
                    price: item.price || '',
                    weight: item.weight || 0,
                    category: item.category || 'Equipo',
                    itemCategory: item.itemCategory || item.category || 'Equipo',
                    rarity: item.rarity || '',
                    icon: item.icon || '',
                    ...(item.isWeapon
                      ? {
                          isWeapon: true,
                          weaponDmg: item.weaponDmg || '',
                          weaponExtraDmg: item.weaponExtraDmg || '',
                          weaponCategory: item.weaponCategory || 'melee',
                          weaponProficiency: item.weaponProficiency || 'martial',
                          weaponHitStat: item.weaponHitStat || 'str',
                          weaponMastery: item.weaponMastery || '',
                          weaponRange: item.weaponRange || '',
                          weaponMagicBonus: item.weaponMagicBonus || 0,
                        }
                      : {}),
                    ...(item.forSale ? { forSale: true } : {}),
                  });
                }
              }
              const patch = { items: nextItems, merchantItems: [] };
              if (anyForSale && !creature.isMerchant) patch.isMerchant = true;
              onUpdate(creature.id, patch);
            }}
            onClose={() => setOpen5ePickerOpen(false)}
          />
        </Suspense>
      )}

      {quickViewCardState && (
        <Suspense fallback={null}>
          <ItemCardQuickViewModal
            card={quickViewCardState.card}
            onEdit={quickViewCardState.onEdit}
            onClose={() => setQuickViewCardState(null)}
          />
        </Suspense>
      )}

      {cardForgeState && (
        <Suspense fallback={null}>
          <ItemCardForgeModal
            initialCard={cardForgeState.initialCard}
            defaultKind={cardForgeState.defaultKind}
            initialMode={cardForgeState.initialMode}
            readOnly={cardForgeState.readOnly}
            applyLabel={
              cardForgeState.target?.kind === 'newWeapon'
                ? 'Equipar arma en ficha'
                : cardForgeState.target?.kind === 'newItem'
                  ? 'Añadir objeto a ficha'
                  : 'Aplicar cambios a ficha'
            }
            onApply={cardForgeState.readOnly ? null : (cardData) => {
              const tgt = cardForgeState.target;
              if (!tgt) return;
              if (tgt.kind === 'weapon') {
                const updatedWeapons = (creature.weapons || []).map((cur, i) => {
                  if (i !== tgt.idx) return cur;
                  const next = { ...cur, ...cardData, kind: 'weapon' };
                  // Let character Competencias (Sim/Mar/Bal/Fue) + weapon.proficiency govern automatically
                  delete next.hitProficient;
                  return next;
                });
                onUpdate(creature.id, { weapons: updatedWeapons });
              } else if (tgt.kind === 'newWeapon') {
                const nextNew = {
                  kind: 'weapon',
                  hitStat: '',
                  ...cardData,
                };
                if (nextNew.hitProficient === undefined) delete nextNew.hitProficient;
                onAddWeapon(creature.id, nextNew);
              } else if (tgt.kind === 'item') {
                const updatedItems = (creature.items || []).map(it =>
                  it.id === tgt.itemId ? { ...it, ...cardData, id: it.id } : it
                );
                onUpdate(creature.id, { items: updatedItems });
              } else if (tgt.kind === 'newItem') {
                const id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));
                onUpdate(creature.id, {
                  items: [
                    ...(creature.items || []),
                    {
                      quantity: 1,
                      value: 0,
                      weight: 0,
                      ...cardData,
                      id,
                    },
                  ],
                });
              }
            }}
            onClose={() => setCardForgeState(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

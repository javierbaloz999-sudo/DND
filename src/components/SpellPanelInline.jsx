import { useState, useRef } from 'react';
import SpellPickerModal from './SpellPickerModal.jsx';
import SpellCard from './SpellCard.jsx';
import spellsData from '../data/spells.json';
import { SCHOOL_COLORS } from '../constants/index.js';

const LEVEL_LABELS = ['Trucos', 'Nivel 1', 'Nivel 2', 'Nivel 3', 'Nivel 4', 'Nivel 5', 'Nivel 6', 'Nivel 7', 'Nivel 8', 'Nivel 9'];

const DAMAGE_TYPE_ES = {
  'Acid': 'Ácido', 'Bludgeoning': 'Contundente', 'Cold': 'Frío',
  'Fire': 'Fuego', 'Force': 'Fuerza', 'Lightning': 'Relámpago',
  'Necrotic': 'Necrótico', 'Piercing': 'Perforante', 'Poison': 'Veneno',
  'Psychic': 'Psíquico', 'Radiant': 'Radiante', 'Slashing': 'Cortante',
  'Thunder': 'Trueno',
};

function spellDmgFormula(spData) {
  const rawType = (spData?.damage || '').replace(/\s*\(.*?\)/g, '').trim();
  const spanishType = DAMAGE_TYPE_ES[rawType] || rawType;
  const dice = (spData?.description || '').match(/\d+d\d+/)?.[0] || '';
  return dice ? `${dice} ${spanishType}` : spanishType;
}

export default function SpellPanelInline({ creature, subclassSpells = [], onAddSpells, onRemoveSpell, onUpdateClassResource, onAddWeapon = null, pickerOpen, onPickerClose }) {
  const [selected, setSelected] = useState(null);
  const spells = creature.spells || [];

  const [addedToast, setAddedToast] = useState(false);
  const toastTimer = useRef(null);

  const toggle = (name) => setSelected(prev => prev === name ? null : name);

  const showAddedToast = () => {
    setAddedToast(true);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setAddedToast(false), 2500);
  };

  // Group regular spells by level
  const byLevel = spells.reduce((acc, name) => {
    const level = spellsData[name]?.level ?? 0;
    (acc[level] ??= []).push({ name, fromSubclass: false });
    return acc;
  }, {});

  // Merge subclass spells into the same structure (skip duplicates already in spells[])
  subclassSpells.forEach(name => {
    if (spells.includes(name)) {
      // Mark existing pill as subclass origin instead of adding duplicate
      const level = spellsData[name]?.level ?? 0;
      if (byLevel[level]) {
        const existing = byLevel[level].find(e => e.name === name);
        if (existing) existing.fromSubclass = true;
      }
    } else {
      const level = spellsData[name]?.level ?? 0;
      (byLevel[level] ??= []).push({ name, fromSubclass: true });
    }
  });

  const levels = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
  // All spell names (regular + subclass) for SpellCard detection
  const allSpellNames = [...new Set([...spells, ...subclassSpells])];

  const Pill = ({ name, fromSubclass }) => {
    const isSelected = selected === name;
    const school = spellsData[name]?.school;
    const sc = SCHOOL_COLORS[school] || { color: '#6b4c2a', icon: 'ph-magic-wand' };
    const pillStyle = isSelected
      ? { backgroundColor: sc.color, borderColor: sc.color, color: '#f2e0b6' }
      : { backgroundColor: `${sc.color}18`, borderColor: `${sc.color}50`, color: sc.color };
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] border px-2 py-0.5 rounded-full font-semibold cursor-pointer transition-colors hover:opacity-80"
        style={pillStyle}
        onClick={() => toggle(name)}
      >
        {fromSubclass
          ? <i className="ph-fill ph-star text-[8px]" style={{ color: isSelected ? '#f2e0b6' : '#b87de8' }} title="Conjuro de subclase (siempre preparado)"></i>
          : <i className={`ph-bold ${sc.icon} text-[8px]`}></i>
        }
        {name}
        {!fromSubclass && (
          <button
            onClick={e => { e.stopPropagation(); onRemoveSpell(creature.id, name); if (selected === name) setSelected(null); }}
            className="leading-none ml-0.5 opacity-60 hover:opacity-100 transition-opacity"
            title="Quitar hechizo"
          >
            <i className="ph-bold ph-x text-[8px]"></i>
          </button>
        )}
      </span>
    );
  };

  const hasSubclass = subclassSpells.length > 0;

  return (
    <div className="flex flex-col gap-2 px-1 pb-2 relative">
      {addedToast && (
        <div className="flex items-center gap-1.5 bg-[#2a5c1a]/90 text-[#c8f0b0] text-[10px] font-bold px-3 py-1.5 rounded border border-[#4a9c2a]/50 self-start animate-in fade-in duration-150">
          <i className="ph-bold ph-sword text-xs"></i>
          Conjuro añadido a combate
        </div>
      )}
      {allSpellNames.length === 0 && (
        <span className="text-[10px] text-[#a08060] italic">Sin hechizos</span>
      )}

      {levels.map(level => (
        <div key={level} className="flex items-start gap-2">
          <span className="text-[9px] font-bold uppercase tracking-wider text-[#8b6914] w-12 flex-shrink-0 pt-0.5">
            {LEVEL_LABELS[level] ?? `Nv ${level}`}
          </span>
          <div className="flex flex-wrap gap-1">
            {byLevel[level].map(({ name, fromSubclass }) => (
              <Pill key={name} name={name} fromSubclass={fromSubclass} />
            ))}
          </div>
        </div>
      ))}

      {hasSubclass && (
        <div className="flex items-center gap-1 mt-0.5">
          <i className="ph-fill ph-star text-[8px] text-[#b87de8]"></i>
          <span className="text-[9px] text-[#b87de8] opacity-80">conjuro de subclase (siempre preparado)</span>
        </div>
      )}

      {selected && allSpellNames.includes(selected) && (() => {
        const selLevel = spellsData[selected]?.level ?? 0;
        const isPlayer = creature.type === 'player';
        const slotKey = selLevel > 0 ? `slot${selLevel}` : null;
        const slotRes = isPlayer && slotKey ? (creature.classResources?.[slotKey] ?? null) : null;
        const slotsAvailable = slotRes ? slotRes.current : null;
        const restType = slotRes?.restType ?? 'long';
        const onCast = slotRes
          ? () => onUpdateClassResource(creature.id, slotKey, slotRes.current - 1)
          : null;
        const spData = spellsData[selected];
        const alreadyAdded = (creature.weapons || []).some(w => w.isSpell && w.name === selected);
        const onAddAsAttack = (onAddWeapon && spData?.attack)
          ? () => {
              if (alreadyAdded) return;
              onAddWeapon(creature.id, {
                name: selected,
                hit: '',
                dmg: spellDmgFormula(spData),
                description: spData.attack,
                hitStat: creature.spellcastingAbility || '',
                hitProficient: true,
                isSpell: true,
                spellLevel: spData?.level ?? 0,
                spellRange: spData?.range || '',
              }); showAddedToast(); }
          : null;
        return (
          <SpellCard
            key={selected}
            spellName={selected}
            spellData={spData}
            onRemove={spells.includes(selected) ? () => { onRemoveSpell(creature.id, selected); setSelected(null); } : null}
            defaultOpen={true}
            onCast={onCast}
            slotsAvailable={slotsAvailable}
            restType={restType}
            onAddAsAttack={onAddAsAttack}
            attackAlreadyAdded={alreadyAdded}
          />
        );
      })()}

      {pickerOpen && (
        <SpellPickerModal
          addedSpells={spells}
          onAddMany={names => onAddSpells(creature.id, names)}
          onClose={onPickerClose}
        />
      )}
    </div>
  );
}

import { useRef, useEffect } from 'react';
import CreatureCard from './CreatureCard.jsx';

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-[#6b4c2a] space-y-6 py-16 px-8">
      <i className="ph-bold ph-swords text-6xl empty-sword-icon"></i>
      <p className="font-cinzel font-bold text-base tracking-wide text-[#8b6914]">La arena está vacía</p>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        {[
          { n: '1', icon: 'ph-user-plus',   text: 'Elige tipo y nombre en el panel lateral' },
          { n: '2', icon: 'ph-lightning',   text: 'Añade iniciativa, PV máximos y CA'        },
          { n: '3', icon: 'ph-caret-right', text: 'Pulsa "Siguiente" o → para empezar'       },
        ].map(s => (
          <div key={s.n} className="flex items-center gap-3 text-sm">
            <span className="w-6 h-6 rounded-full empty-step-number text-xs font-bold flex items-center justify-center flex-shrink-0">{s.n}</span>
            <i className={`ph-bold ${s.icon} text-base text-[#6b4c2a] flex-shrink-0`}></i>
            <span className="text-[#6b4c2a]">{s.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CombatList({
  creatures, turnIndex, nextCreatureIndex, hpFlash, viewMode,
  onToggleInCombat,
  onUpdate, onRemove, onDuplicate,
  onApplyHpChange, onToggleCondition,
  onToggleResistance, onToggleImmunity, onToggleVulnerability,
  onToggleArmorProf, onToggleWeaponProf,
  onToggleDeathSave, onToggleBossStat,
  onUpdateStat, onUpdateWeapon, onAddWeapon, onRemoveWeapon,
  onAddSpell, onAddSpells, onRemoveSpell,
  onSetCharacterClass, onSetCreatureLevel, onUpdateClassResource, onUpdateClassResourceMax, onApplyRest,
  onToggleSavingThrowProf, onToggleSkillProf,
  onAddItem, onRemoveItem, onUpdateItem,
  onAddNote, onRemoveNote, onUpdateNote,
}) {
  const activeCreatureRef = useRef(null);

  useEffect(() => {
    activeCreatureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turnIndex]);

  return (
    <section className="flex-grow flex flex-col overflow-hidden combat-list-section rounded-xl shadow-2xl relative">


      <div className="flex-grow overflow-y-auto p-2 md:p-4 space-y-3 pb-32 custom-scrollbar">
        {creatures.length === 0 ? (
          <EmptyState />
        ) : (
          creatures.map((creature, index) => {
            // In combat mode, hide creatures not in combat
            if (viewMode === 'combat' && !creature.inCombat) return null;
            const isTurn  = index === turnIndex;
            const isNext  = index === nextCreatureIndex && !isTurn;
            const flashCls = hpFlash[creature.id] === 'damage' ? 'flash-damage'
                           : hpFlash[creature.id] === 'heal'   ? 'flash-heal'
                           : '';
            return (
              <CreatureCard
                key={creature.id}
                creature={creature}
                isTurn={isTurn}
                isNext={isNext}
                flashCls={flashCls}
                cardRef={isTurn ? activeCreatureRef : null}
                onUpdate={onUpdate}
                onRemove={onRemove}
                onDuplicate={onDuplicate}
                onApplyHpChange={onApplyHpChange}
                onToggleCondition={onToggleCondition}
                onToggleResistance={onToggleResistance}
                onToggleImmunity={onToggleImmunity}
                onToggleVulnerability={onToggleVulnerability}
                onToggleArmorProf={onToggleArmorProf}
                onToggleWeaponProf={onToggleWeaponProf}
                onToggleDeathSave={onToggleDeathSave}
                onToggleBossStat={onToggleBossStat}
                onUpdateStat={onUpdateStat}
                onUpdateWeapon={onUpdateWeapon}
                onAddWeapon={onAddWeapon}
                onRemoveWeapon={onRemoveWeapon}
                onAddSpell={onAddSpell}
                onAddSpells={onAddSpells}
                onRemoveSpell={onRemoveSpell}
                onSetCharacterClass={onSetCharacterClass}
                onSetCreatureLevel={onSetCreatureLevel}
                onUpdateClassResource={onUpdateClassResource}
                onUpdateClassResourceMax={onUpdateClassResourceMax}
                onApplyRest={onApplyRest}
                onToggleSavingThrowProf={onToggleSavingThrowProf}
                onToggleSkillProf={onToggleSkillProf}
                onAddItem={onAddItem}
                onRemoveItem={onRemoveItem}
                onUpdateItem={onUpdateItem}
                onAddNote={onAddNote}
                onRemoveNote={onRemoveNote}
                onUpdateNote={onUpdateNote}
                viewMode={viewMode}
                onToggleInCombat={onToggleInCombat}
              />
            );
          })
        )}
      </div>
    </section>
  );
}

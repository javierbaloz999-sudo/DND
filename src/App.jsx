import { useState, useEffect } from 'react';
import { useCombatLogic } from './hooks/useCombatLogic.js';
import ConcentrationModal from './components/ConcentrationModal.jsx';
import Header from './components/Header.jsx';
import Sidebar from './components/Sidebar.jsx';
import CombatList from './components/CombatList.jsx';
import NPCTracker from './components/NPCTracker.jsx';
import SessionTracker from './components/SessionTracker.jsx';

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeView, setActiveView] = useState('combat');

  const combat = useCombatLogic();

  // Scroll active creature into view when turn changes
  useEffect(() => {
    // scrollIntoView is handled inside CombatList via the cardRef passed to the active card
  }, [combat.turnIndex]);

  return (
    <div className="min-h-screen flex flex-col selection:bg-[#8b6914]/30">

      <ConcentrationModal
        concCheck={combat.concCheck}
        onClose={() => combat.setConcCheck(null)}
      />

      <Header
        round={combat.round}
        viewMode={combat.viewMode}
        activeView={activeView}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen(o => !o)}
        onNextTurn={combat.nextTurn}
        onPrevTurn={combat.prevTurn}
        onReset={combat.resetCombat}
        onViewChange={setActiveView}
      />

      <main className="flex-grow flex flex-col lg:flex-row max-w-7xl mx-auto w-full p-4 gap-6 relative overflow-hidden">
        {activeView === 'combat' && (
          <>
            <Sidebar
              isOpen={sidebarOpen}
              creatures={combat.creatures}
              onAddCreature={combat.handleAddCreature}
              onSort={combat.sortInitiative}
              onSortWithValues={combat.sortInitiativeWithValues}
              onClear={combat.clearNPCs}
              onExport={combat.exportCombat}
              onImport={combat.handleFileUpload}
              fileInputRef={combat.fileInputRef}
              viewMode={combat.viewMode}
              onEnterCombat={combat.enterCombat}
              onExitCombat={combat.exitCombat}
            />

            <CombatList
              creatures={combat.creatures}
              turnIndex={combat.turnIndex}
              nextCreatureIndex={combat.nextCreatureIndex}
              hpFlash={combat.hpFlash}
              viewMode={combat.viewMode}
              onToggleInCombat={combat.toggleInCombat}
              onUpdate={combat.updateCreature}
              onRemove={combat.removeCreature}
              onDuplicate={combat.duplicateCreature}
              onApplyHpChange={combat.applyHpChange}
              onToggleCondition={combat.toggleCondition}
              onToggleResistance={combat.toggleResistance}
              onToggleImmunity={combat.toggleImmunity}
              onToggleVulnerability={combat.toggleVulnerability}
              onToggleArmorProf={combat.toggleArmorProf}
              onToggleWeaponProf={combat.toggleWeaponProf}
              onToggleDeathSave={combat.toggleDeathSave}
              onToggleBossStat={combat.toggleBossStat}
              onUpdateStat={combat.updateStat}
              onUpdateWeapon={combat.updateWeapon}
              onAddWeapon={combat.addWeapon}
              onRemoveWeapon={combat.removeWeapon}
              onAddSpell={combat.addSpell}
              onAddSpells={combat.addSpells}
              onRemoveSpell={combat.removeSpell}
              onSetCharacterClass={combat.setCharacterClass}
              onSetCreatureLevel={combat.setCreatureLevel}
              onUpdateClassResource={combat.updateClassResource}
              onUpdateClassResourceMax={combat.updateClassResourceMax}
              onApplyRest={combat.applyRest}
              onToggleSavingThrowProf={combat.toggleSavingThrowProf}
              onToggleSkillProf={combat.toggleSkillProf}
              onAddItem={combat.addItem}
              onRemoveItem={combat.removeItem}
              onUpdateItem={combat.updateItem}
              onAddNote={combat.addNote}
              onRemoveNote={combat.removeNote}
              onUpdateNote={combat.updateNote}
            />
          </>
        )}
        {activeView === 'npcs' && <NPCTracker />}
        {activeView === 'session' && <SessionTracker />}
      </main>
    </div>
  );
}

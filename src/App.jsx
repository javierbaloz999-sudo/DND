import { useState, useEffect, useCallback } from 'react';
import { useCombatLogic } from './hooks/useCombatLogic.js';
import { useSyncSession } from './hooks/useSyncSession.js';
import ConcentrationModal from './components/ConcentrationModal.jsx';
import DiceTray from './components/DiceTray.jsx';
import Header from './components/Header.jsx';
import Sidebar from './components/Sidebar.jsx';
import CombatList from './components/CombatList.jsx';
import NPCTracker from './components/NPCTracker.jsx';
import ModulesManager from './components/modules/ModulesManager.jsx';
import PlayerView from './components/PlayerView.jsx';
import PlayerViewPopup from './components/PlayerViewPopup.jsx';
import RollLog from './components/RollLog.jsx';

// Detect player view via URL query params (?session=X&char=Y)
const urlParams  = new URLSearchParams(window.location.search);
const urlSession = urlParams.get('session');
const urlChar    = urlParams.get('char');
const IS_PLAYER  = Boolean(urlSession && urlChar);
const IS_POPUP   = IS_PLAYER && urlParams.get('mode') === 'popup';

export default function App() {
  // ── Player mode: render the player sheet, nothing else ─────────────────
  if (IS_PLAYER) {
    if (IS_POPUP) return <PlayerViewPopup sessionId={urlSession} shareToken={urlChar} />;
    return <PlayerView sessionId={urlSession} shareToken={urlChar} />;
  }

  return <DMApp />;
}

function DMApp() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeView, setActiveView] = useState('combat');
  const [localRollLog, setLocalRollLog] = useState([]);

  const combat = useCombatLogic();

  const sync = useSyncSession(
    combat.creatures,
    combat.round,
    combat.turnIndex,
    {
      onRemoteCreatureUpdate: (id, fields) => combat.updateCreature(id, fields),
    }
  );

  // Listen for DM dice rolls — add to local log and Firebase (when session active)
  useEffect(() => {
    const handler = (e) => {
      const { total, rolls, mod, label, ts, breakdown } = e.detail || {};
      const entry = { name: 'DM', total, rolls, mod, label, ts, breakdown };
      setLocalRollLog(prev => [...prev, entry].slice(-100));
      if (sync.active) sync.appendRoll(entry);
    };
    window.addEventListener('dnd-roll-result', handler);
    return () => window.removeEventListener('dnd-roll-result', handler);
  }, [sync.active, sync.appendRoll]);

  // Merge: when session active use Firebase log (has player rolls too), else local
  const rollLog = sync.active ? sync.rollLog : localRollLog;
  const handleClearRolls = () => {
    setLocalRollLog([]);
    if (sync.active) sync.clearRolls();
  };

  // When DM gives a shop item to a player creature, push it directly to Firebase
  // because 'items' is in PLAYER_EDITABLE_FIELDS and the bulk sync skips it.
  const handleGiveItemToPlayer = (creatureId, itemObj) => {
    if (sync.active && sync.permissions[creatureId]) {
      const creature = combat.creatures.find(c => c.id === creatureId);
      if (creature) {
        const existing = (creature.items || []).find(it => it.name === itemObj.name);
        const nextItems = existing
          ? (creature.items || []).map(it =>
              it.id === existing.id ? { ...it, quantity: it.quantity + itemObj.quantity } : it
            )
          : [...(creature.items || []), itemObj];
        sync.immediateHpSync(creatureId, { items: nextItems });
      }
    }
    combat.addItemToCreature(creatureId, itemObj);
  };

  // For editable player creatures, coin field changes must bypass the bulk sync
  // (gold/silver/etc. are in PLAYER_EDITABLE_FIELDS so bulk sync skips them).
  const COIN_FIELDS = ['gold', 'silver', 'electrum', 'copper'];
  const handleCreatureUpdate = (id, fields) => {
    combat.updateCreature(id, fields);
    if (sync.active && sync.permissions[id]) {
      const coinUpdate = Object.fromEntries(
        Object.entries(fields).filter(([k]) => COIN_FIELDS.includes(k))
      );
      if (Object.keys(coinUpdate).length > 0) {
        sync.immediateHpSync(id, coinUpdate);
      }
    }
  };

  // For editable player creatures, DM condition changes must bypass the bulk sync
  // (conditions is in PLAYER_EDITABLE_FIELDS so bulk sync skips it).
  // We use immediateHpSync to write them directly to Firestore.
  const handleToggleCondition = (id, cond) => {
    combat.toggleCondition(id, cond);
    if (sync.active && sync.permissions[id]) {
      const creature = combat.creatures.find(c => c.id === id);
      if (creature) {
        const a = creature.conditions || [];
        const next = a.includes(cond) ? a.filter(x => x !== cond) : [...a, cond];
        sync.immediateHpSync(id, { conditions: next });
      }
    }
  };

  // For editable player creatures, DM HP/damage changes must bypass the bulk sync
  // (currentHp, tempHp, deathSaves, conditions are all in PLAYER_EDITABLE_FIELDS).
  const handleApplyHpChange = (id, isDamage, amount) => {
    if (sync.active && sync.permissions[id]) {
      const c = combat.creatures.find(x => x.id === id);
      if (c) {
        const parsed = parseInt(amount);
        if (!isNaN(parsed) && parsed !== 0) {
          let hp = c.currentHp, tmp = c.tempHp || 0;
          if (isDamage) {
            const abs = Math.min(tmp, parsed);
            tmp = tmp - abs;
            hp  = Math.max(0, hp - (parsed - abs));
          } else {
            hp = Math.min(c.maxHp, hp + parsed);
          }
          const ds = (hp > 0 && c.type === 'player') ? { successes: 0, failures: 0 } : c.deathSaves;
          let newConditions = [...(c.conditions || [])];
          if (c.type === 'player') {
            if (c.currentHp > 0 && hp === 0 && !newConditions.includes('Inconsciente')) {
              newConditions = [...newConditions, 'Inconsciente'];
            } else if (c.currentHp === 0 && hp > 0) {
              newConditions = newConditions.filter(cond => cond !== 'Inconsciente');
            }
          }
          sync.immediateHpSync(id, { currentHp: hp, tempHp: tmp, deathSaves: ds, conditions: newConditions });
        }
      }
    }
    combat.applyHpChange(id, isDamage, amount);
  };

  // Scroll active creature into view when turn changes
  useEffect(() => {
    // scrollIntoView is handled inside CombatList via the cardRef passed to the active card
  }, [combat.turnIndex]);

  return (
    <div className="min-h-screen flex flex-col selection:bg-[#8b6914]/30">

      <DiceTray />
      <RollLog entries={rollLog} onClear={handleClearRolls} />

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
              // Session sync props
              sessionActive={sync.active}
              sessionPlayerUrls={sync.playerUrls}
              sessionPermissions={sync.permissions}
              sessionSyncing={sync.syncing}
              onStartSession={sync.startSession}
              onStopSession={sync.stopSession}
              onSetPlayerPermission={sync.setPermission}
              onGiveItemToPlayer={handleGiveItemToPlayer}
            />

            <CombatList
              creatures={combat.creatures}
              turnIndex={combat.turnIndex}
              nextCreatureIndex={combat.nextCreatureIndex}
              hpFlash={combat.hpFlash}
              viewMode={combat.viewMode}
              onToggleInCombat={combat.toggleInCombat}
              onUpdate={handleCreatureUpdate}
              onRemove={combat.removeCreature}
              onDuplicate={combat.duplicateCreature}
              onApplyHpChange={handleApplyHpChange}
              onToggleCondition={handleToggleCondition}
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
        {activeView === 'modules' && (
          <ModulesManager
            combatPlayers={combat.creatures.filter(c => c.type === 'player')}
            onCreateCombatPlayer={combat.handleAddCreature}
            sessionActive={sync.active}
            sessionId={sync.sessionId}
            sessionPlayerUrls={sync.playerUrls}
          />
        )}
      </main>
    </div>
  );
}

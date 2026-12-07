import { useRef, useEffect } from 'react';
import CreatureCard from './CreatureCard.jsx';
import CreatureGroupCard from './CreatureGroupCard.jsx';

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-[#6b4c2a] space-y-6 py-16 px-8">
      <i className="ph-bold ph-swords text-6xl empty-sword-icon"></i>
      <p className="font-cinzel font-bold text-base tracking-wide text-[#8b6914]">La arena está vacía</p>
      <div className="flex flex-col gap-3 w-full max-w-xs">
        {[
          { n: '1', icon: 'ph-user-plus',   text: 'Pulsa "Nueva Entidad" en el panel lateral' },
          { n: '2', icon: 'ph-users-three', text: 'Puedes añadir grupos (ej. 4 Goblins) con iniciativa compartida' },
          { n: '3', icon: 'ph-sword',       text: 'Haz clic en cualquier ficha para ver sus detalles a la derecha' },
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
  creatures,
  turnIndex,
  nextCreatureIndex,
  hpFlash,
  viewMode,
  selectedCreatureId,
  selectedTab,
  onSelectCreature,
  onExitCombat,
  onToggleInCombat,
  onUpdate,
  onRemove,
  onDuplicate,
  onAddMemberToGroup,
  onRemoveGroup,
  onUpdateGroupInitiative,
  onUpdateGroupName,
  onToggleGroupInCombat,
  onRestoreAllHp,
  onPartyRest,
  skipDefeated,
  onToggleSkipDefeated,
  followTurn,
  onToggleFollowTurn,
  onApplyHpChange,
  onToggleCondition,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleDeathSave,
  onToggleBossStat,
  partyTreasury,
  onTransferPartyToPlayer,
  onTransferPlayerToParty,
}) {
  const activeCreatureRef = useRef(null);

  useEffect(() => {
    activeCreatureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turnIndex]);

  const visibleEntries = creatures
    .map((creature, index) => ({ creature, index }))
    .filter(({ creature }) => viewMode !== 'combat' || creature.inCombat);

  // Build renderable items: single creatures and grouped clusters
  const renderItems = [];
  const groupBuckets = new Map();
  for (const entry of visibleEntries) {
    const { creature, index } = entry;
    if (creature.groupId) {
      if (!groupBuckets.has(creature.groupId)) {
        const bucket = {
          kind: 'group',
          groupId: creature.groupId,
          groupName: creature.groupName || creature.name.replace(/\s+\d+$/, ''),
          entries: [entry],
        };
        groupBuckets.set(creature.groupId, bucket);
        renderItems.push(bucket);
      } else {
        groupBuckets.get(creature.groupId).entries.push(entry);
      }
    } else {
      renderItems.push({ kind: 'single', creature, index });
    }
  }

  const inCombatCount = creatures.filter(c => c.inCombat).length;
  const anyHurt = creatures.some(c => c.maxHp > 0 && c.currentHp < c.maxHp);
  const isPrepMode = viewMode === 'module';

  return (
    <section className="flex-1 min-w-0 flex flex-col overflow-hidden combat-list-section rounded-xl shadow-2xl relative">
      {/* Mode-aware Combat / Preparation List Header */}
      <div
        className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 flex-shrink-0 ${
          isPrepMode
            ? 'bg-[#e8d4a8]/65 border-[#8b6914]/35'
            : 'bg-[#7a1c1c]/12 border-[#7a1c1c]/30'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-cinzel font-black uppercase tracking-wider px-2 py-0.5 rounded-full border flex-shrink-0 ${
              isPrepMode
                ? 'bg-[#faf4e8] text-[#8b6914] border-[#8b6914]/45'
                : 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c]'
            }`}
          >
            <i className={`ph-bold ${isPrepMode ? 'ph-pencil-simple' : 'ph-swords'} text-[10px]`}></i>
            {isPrepMode ? 'Preparación' : 'Combate Activo'}
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#faf4e8] border border-[#8b6914]/30 text-[#5c3317] truncate">
            {isPrepMode
              ? `${creatures.length} entidades${inCombatCount > 0 ? ` · ${inCombatCount} marcadas` : ''}`
              : `${visibleEntries.length} en combate`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
          {isPrepMode ? (
            <>
              {onPartyRest && creatures.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onPartyRest('short')}
                    title="Aplicar Descanso Corto a toda la party (recarga recursos y mecánicas de descanso corto)"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                  >
                    <i className="ph-bold ph-moon text-[10px]"></i>
                    D. Corto
                  </button>
                  <button
                    type="button"
                    onClick={() => onPartyRest('long')}
                    title="Aplicar Descanso Largo a toda la party (cura PV, restaura espacios, recursos y mecánicas)"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/22 text-[#4a1c6b] border border-[#4a1c6b]/30 transition-colors"
                  >
                    <i className="ph-bold ph-moon-stars text-[10px]"></i>
                    D. Largo
                  </button>
                </>
              )}
              {anyHurt && onRestoreAllHp && (
                <button
                  type="button"
                  onClick={onRestoreAllHp}
                  title="Restaurar PV al máximo a todas las criaturas"
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#1a5c2a]/15 hover:bg-[#1a5c2a]/25 text-[#1a5c2a] border border-[#1a5c2a]/35 transition-colors"
                >
                  <i className="ph-bold ph-heart text-[10px]"></i>
                  Curar todos
                </button>
              )}
            </>
          ) : (
            <>
              {onToggleSkipDefeated && (
                <button
                  type="button"
                  onClick={onToggleSkipDefeated}
                  title="Saltar automáticamente enemigos/PNJs en 0 PV al avanzar turno (los PJ nunca se saltan)"
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                    skipDefeated
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <i className="ph-bold ph-skip-forward text-[10px]"></i>
                  Saltar caídos
                </button>
              )}
              {onToggleFollowTurn && (
                <button
                  type="button"
                  onClick={onToggleFollowTurn}
                  title="Cambiar automáticamente el Inspector a la criatura cuyo turno comienza"
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                    followTurn
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/35 hover:border-[#8b6914]'
                  }`}
                >
                  <i className="ph-bold ph-crosshair text-[10px]"></i>
                  Seguir turno
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Scrollable Compact Rows */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 pb-20 custom-scrollbar">
        {creatures.length === 0 ? (
          <EmptyState />
        ) : visibleEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3 text-[#6b4c2a]">
            <i className="ph-bold ph-users-three text-4xl opacity-50"></i>
            <p className="font-cinzel font-bold text-sm text-[#5c3317]">
              No hay criaturas marcadas en combate
            </p>
            <p className="text-xs max-w-xs">
              Añade refuerzos con &quot;Nueva Entidad&quot; o vuelve al modo módulo para elegir quién participa.
            </p>
            {onExitCombat && (
              <button
                type="button"
                onClick={onExitCombat}
                className="mt-1 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#8b6914] hover:bg-[#a07820] text-[#f2e0b6] transition-colors"
              >
                Volver al Módulo
              </button>
            )}
          </div>
        ) : (
          renderItems.map(item => {
            if (item.kind === 'group') {
              const members = item.entries.map(e => e.creature);
              const isTurn = item.entries.some(e => e.index === turnIndex);
              const isNext = !isTurn && item.entries.some(e => e.index === nextCreatureIndex);
              return (
                <CreatureGroupCard
                  key={`group-${item.groupId}`}
                  groupId={item.groupId}
                  groupName={item.groupName}
                  members={members}
                  isTurn={isTurn}
                  isNext={isNext}
                  selectedCreatureId={selectedCreatureId}
                  hpFlash={hpFlash}
                  cardRef={isTurn ? activeCreatureRef : null}
                  viewMode={viewMode}
                  onSelect={onSelectCreature}
                  onUpdate={onUpdate}
                  onUpdateGroupInitiative={onUpdateGroupInitiative}
                  onUpdateGroupName={onUpdateGroupName}
                  onToggleGroupInCombat={onToggleGroupInCombat}
                  onAddMemberToGroup={onAddMemberToGroup}
                  onRemoveGroup={onRemoveGroup}
                  onApplyHpChange={onApplyHpChange}
                  onToggleCondition={onToggleCondition}
                  onToggleResistance={onToggleResistance}
                  onToggleImmunity={onToggleImmunity}
                  onToggleVulnerability={onToggleVulnerability}
                  onRemove={onRemove}
                />
              );
            }

            const { creature, index } = item;
            const isTurn = index === turnIndex;
            const isNext = index === nextCreatureIndex && !isTurn;
            const flashCls = hpFlash[creature.id] === 'damage' ? 'flash-damage'
                           : hpFlash[creature.id] === 'heal'   ? 'flash-heal'
                           : '';
            return (
              <CreatureCard
                key={creature.id}
                creature={creature}
                isTurn={isTurn}
                isNext={isNext}
                isSelected={selectedCreatureId === creature.id}
                flashCls={flashCls}
                cardRef={isTurn ? activeCreatureRef : null}
                viewMode={viewMode}
                onSelect={onSelectCreature}
                onToggleInCombat={onToggleInCombat}
                onUpdate={onUpdate}
                onRemove={onRemove}
                onDuplicate={onDuplicate}
                onApplyHpChange={onApplyHpChange}
                onToggleCondition={onToggleCondition}
                onToggleResistance={onToggleResistance}
                onToggleImmunity={onToggleImmunity}
                onToggleVulnerability={onToggleVulnerability}
                onToggleDeathSave={onToggleDeathSave}
                onToggleBossStat={onToggleBossStat}
                partyTreasury={partyTreasury}
                onTransferPartyToPlayer={onTransferPartyToPlayer}
                onTransferPlayerToParty={onTransferPlayerToParty}
              />
            );
          })
        )}
      </div>
    </section>
  );
}

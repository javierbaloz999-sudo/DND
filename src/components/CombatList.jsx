import { useRef, useEffect, useState } from 'react';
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
  onReorderPrepItems,
  onLinkCreatures,
  onUnlinkGroup,
  onUnlinkCreatureFromGroup,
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
  const [dragKeys, setDragKeys] = useState([]);
  const [dropTarget, setDropTarget] = useState(null); // { key, position: 'before' | 'after' }
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [anchorKey, setAnchorKey] = useState(null);
  const [linkNameDraft, setLinkNameDraft] = useState('');
  const [initRollMenuOpen, setInitRollMenuOpen] = useState(false);

  const rollEncounterInitiatives = (includePlayers = false) => {
    const rollD20 = () => Math.floor(Math.random() * 20) + 1;
    const getDexMod = (c) => {
      const dex = parseInt(c?.stats?.dex, 10);
      return Number.isNaN(dex) ? 0 : Math.floor((dex - 10) / 2);
    };
    const seenGroups = new Set();
    for (const c of creatures) {
      if (!c.inCombat) continue;
      if (!includePlayers && c.type === 'player') continue;
      if (c.groupId) {
        if (seenGroups.has(c.groupId)) continue;
        seenGroups.add(c.groupId);
        const total = rollD20() + getDexMod(c);
        onUpdateGroupInitiative?.(c.groupId, total);
      } else {
        const total = rollD20() + getDexMod(c);
        onUpdate?.(c.id, { initiative: total });
      }
    }
    setInitRollMenuOpen(false);
  };

  useEffect(() => {
    activeCreatureRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turnIndex]);

  useEffect(() => {
    if (viewMode !== 'module') {
      setDragKeys([]);
      setDropTarget(null);
      setSelectedKeys(new Set());
      setAnchorKey(null);
      setLinkNameDraft('');
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'module' || selectedKeys.size === 0) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) {
        setSelectedKeys(new Set());
        setLinkNameDraft('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, selectedKeys.size]);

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

  // Compute valid multi-selected items in Prep mode
  const renderKeys = renderItems.map(it => (it.kind === 'group' ? `group:${it.groupId}` : `single:${it.creature.id}`));
  const activeSelectedKeys = isPrepMode ? renderKeys.filter(k => selectedKeys.has(k)) : [];
  const selectedCreatureTotal = activeSelectedKeys.reduce((acc, key) => {
    const it = renderItems.find(r => (r.kind === 'group' ? `group:${r.groupId}` : `single:${r.creature.id}`) === key);
    if (!it) return acc;
    return acc + (it.kind === 'group' ? it.entries.length : 1);
  }, 0);
  const selectedGroupIds = activeSelectedKeys
    .filter(k => k.startsWith('group:'))
    .map(k => k.slice('group:'.length));
  const canLinkSelected = activeSelectedKeys.length >= 2 && selectedCreatureTotal >= 2;

  // Key of the currently open creature/group in the Inspector (for natural Ctrl+click seeding)
  const inspectedKey = (() => {
    if (!selectedCreatureId) return null;
    const found = creatures.find(c => c.id === selectedCreatureId);
    if (!found) return null;
    return found.groupId ? `group:${found.groupId}` : `single:${found.id}`;
  })();

  const handleMultiClick = (e, itemKey) => {
    if (!isPrepMode) return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      setSelectedKeys(prev => {
        const next = new Set(prev);
        // If starting a Ctrl+click multi-selection while a creature is already focused
        // in the Inspector, include that first creature automatically (standard OS behavior)
        if (next.size === 0 && inspectedKey && inspectedKey !== itemKey && renderKeys.includes(inspectedKey)) {
          next.add(inspectedKey);
          next.add(itemKey);
          return next;
        }
        if (next.has(itemKey)) next.delete(itemKey);
        else next.add(itemKey);
        return next;
      });
      setAnchorKey(itemKey);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const baseAnchor = anchorKey || inspectedKey || itemKey;
      const startIdx = renderKeys.indexOf(baseAnchor);
      const endIdx = renderKeys.indexOf(itemKey);
      if (startIdx >= 0 && endIdx >= 0) {
        const [lo, hi] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setSelectedKeys(new Set(renderKeys.slice(lo, hi + 1)));
      }
      return;
    }
    if (selectedKeys.size > 0) {
      setSelectedKeys(new Set());
      setLinkNameDraft('');
    }
    setAnchorKey(itemKey);
  };

  const handleConfirmLink = (e) => {
    e?.preventDefault?.();
    if (!canLinkSelected || !onLinkCreatures) return;
    onLinkCreatures(activeSelectedKeys, linkNameDraft);
    setSelectedKeys(new Set());
    setLinkNameDraft('');
  };

  const handleUnlinkSelectedGroups = () => {
    if (!onUnlinkGroup || selectedGroupIds.length === 0) return;
    selectedGroupIds.forEach(gid => onUnlinkGroup(gid));
    setSelectedKeys(new Set());
    setLinkNameDraft('');
  };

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
              ? `${creatures.length} ${creatures.length === 1 ? 'entidad' : 'entidades'}`
              : `${visibleEntries.length} en combate`}
          </span>
          {isPrepMode && renderItems.length > 1 && activeSelectedKeys.length === 0 && (
            <span className="hidden xl:inline text-[10px] text-[#6b4c2a]/85 truncate" title="Usa Ctrl+clic para seleccionar varias unidades, vincular su iniciativa o moverlas juntas">
              Ctrl+clic: vincular / mover juntas
            </span>
          )}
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
              {inCombatCount > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setInitRollMenuOpen(v => !v)}
                    title="Lanzar iniciativas automáticamente (1d20 + mod DES) para el encuentro"
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#d4a84b]/25 hover:bg-[#d4a84b]/40 text-[#5c3317] border border-[#8b6914]/45 transition-colors"
                  >
                    <i className="ph-bold ph-dice-five text-[10px]"></i>
                    Iniciativas
                    <i className="ph-bold ph-caret-down text-[9px] opacity-75"></i>
                  </button>
                  {initRollMenuOpen && (
                    <div className="absolute right-0 top-full mt-1 w-48 rounded-lg bg-[#faf4e8] border border-[#8b6914]/50 shadow-xl p-1 z-30 text-[11px] space-y-0.5">
                      <button
                        type="button"
                        onClick={() => rollEncounterInitiatives(false)}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[#e8d4a8] text-[#2c1a0e] font-bold text-left"
                      >
                        <i className="ph-bold ph-skull text-xs text-[#7a1c1c]"></i>
                        <span>Solo enemigos / PNJs</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => rollEncounterInitiatives(true)}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[#e8d4a8] text-[#2c1a0e] font-bold text-left"
                      >
                        <i className="ph-bold ph-users-three text-xs text-[#1a3a6b]"></i>
                        <span>Todos (incluye PJs)</span>
                      </button>
                    </div>
                  )}
                </div>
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

      {/* Contextual Multi-Select Action Bar (Prep mode, Ctrl+click / Shift+click) */}
      {isPrepMode && activeSelectedKeys.length > 0 && (
        <form
          onSubmit={handleConfirmLink}
          className="px-3 py-2 bg-[#1a3a6b]/12 border-b border-[#1a3a6b]/30 flex flex-wrap items-center gap-2 flex-shrink-0"
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b] text-[#f2e0b6] flex-shrink-0">
            <i className="ph-bold ph-check-square text-xs"></i>
            {activeSelectedKeys.length} {activeSelectedKeys.length === 1 ? 'seleccionada' : 'seleccionadas'}
            {selectedCreatureTotal > activeSelectedKeys.length ? ` (${selectedCreatureTotal})` : ''}
          </span>

          {canLinkSelected ? (
            <>
              <input
                type="text"
                value={linkNameDraft}
                onChange={e => setLinkNameDraft(e.target.value)}
                placeholder="Nombre del grupo (opcional)…"
                className="flex-1 min-w-[9rem] max-w-[14rem] bg-white border border-[#1a3a6b]/40 rounded-lg px-2 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#1a3a6b]"
              />
              <button
                type="submit"
                title="Unir en un grupo visual con iniciativa compartida"
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex-shrink-0"
              >
                <i className="ph-bold ph-link text-xs"></i>
                Vincular iniciativa
              </button>
            </>
          ) : (
            <span className="text-[11px] text-[#1a3a6b] font-medium">
              Ctrl+clic en otra ficha para vincular o arrastrar juntas
            </span>
          )}

          {selectedGroupIds.length > 0 && onUnlinkGroup && (
            <button
              type="button"
              onClick={handleUnlinkSelectedGroups}
              title="Desvincular los grupos seleccionados en fichas individuales"
              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/40 transition-colors flex-shrink-0"
            >
              <i className="ph-bold ph-link-break text-xs"></i>
              Separar
            </button>
          )}

          {activeSelectedKeys.length >= 2 && (
            <span className="hidden 2xl:inline text-[10px] text-[#1a3a6b]/80">
              · Arrastra cualquiera para mover juntas
            </span>
          )}

          <button
            type="button"
            onClick={() => { setSelectedKeys(new Set()); setLinkNameDraft(''); }}
            title="Limpiar selección (Esc)"
            className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-1 rounded-lg text-[#5c3317] hover:bg-[#e8d4a8]/70 transition-colors flex-shrink-0"
          >
            <i className="ph-bold ph-x text-xs"></i>
            Limpiar
          </button>
        </form>
      )}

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
            const itemKey = item.kind === 'group' ? `group:${item.groupId}` : `single:${item.creature.id}`;
            const isMultiSelected = isPrepMode && selectedKeys.has(itemKey);
            const isDragging = isPrepMode && dragKeys.includes(itemKey);
            const showDropBefore = isPrepMode && dropTarget?.key === itemKey && dropTarget.position === 'before' && !dragKeys.includes(itemKey);
            const showDropAfter  = isPrepMode && dropTarget?.key === itemKey && dropTarget.position === 'after'  && !dragKeys.includes(itemKey);

            const cardEl = item.kind === 'group' ? (() => {
              const members = item.entries.map(e => e.creature);
              const isTurn = item.entries.some(e => e.index === turnIndex);
              const isNext = !isTurn && item.entries.some(e => e.index === nextCreatureIndex);
              return (
                <CreatureGroupCard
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
                  onUnlinkGroup={onUnlinkGroup}
                  onUnlinkMember={onUnlinkCreatureFromGroup}
                  onApplyHpChange={onApplyHpChange}
                  onToggleCondition={onToggleCondition}
                  onToggleResistance={onToggleResistance}
                  onToggleImmunity={onToggleImmunity}
                  onToggleVulnerability={onToggleVulnerability}
                  onRemove={onRemove}
                  partyTreasury={partyTreasury}
                  onTransferPartyToPlayer={onTransferPartyToPlayer}
                  onTransferPlayerToParty={onTransferPlayerToParty}
                />
              );
            })() : (() => {
              const { creature, index } = item;
              const isTurn = index === turnIndex;
              const isNext = index === nextCreatureIndex && !isTurn;
              const flashCls = hpFlash[creature.id] === 'damage' ? 'flash-damage'
                             : hpFlash[creature.id] === 'heal'   ? 'flash-heal'
                             : '';
              return (
                <CreatureCard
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
            })();

            if (!isPrepMode) {
              return <div key={itemKey}>{cardEl}</div>;
            }

            return (
              <div
                key={itemKey}
                draggable
                onClickCapture={e => handleMultiClick(e, itemKey)}
                onDragStart={e => {
                  if (e.target.closest('input, textarea, select')) {
                    e.preventDefault();
                    return;
                  }
                  const keysToMove = selectedKeys.has(itemKey) && activeSelectedKeys.length > 1
                    ? activeSelectedKeys
                    : [itemKey];
                  setDragKeys(keysToMove);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', JSON.stringify(keysToMove));
                }}
                onDragOver={e => {
                  if (dragKeys.length === 0 || dragKeys.includes(itemKey)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (dropTarget?.key !== itemKey || dropTarget?.position !== position) {
                    setDropTarget({ key: itemKey, position });
                  }
                }}
                onDrop={e => {
                  e.preventDefault();
                  let sourceKeys = dragKeys;
                  if (sourceKeys.length === 0) {
                    try { sourceKeys = JSON.parse(e.dataTransfer.getData('text/plain') || '[]'); }
                    catch { sourceKeys = []; }
                  }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  if (sourceKeys.length > 0 && !sourceKeys.includes(itemKey) && onReorderPrepItems) {
                    onReorderPrepItems(sourceKeys, itemKey, position);
                  }
                  setDragKeys([]);
                  setDropTarget(null);
                }}
                onDragEnd={() => {
                  setDragKeys([]);
                  setDropTarget(null);
                }}
                className={`relative transition-all rounded-lg ${isDragging ? 'opacity-40' : ''} ${
                  isMultiSelected ? 'ring-2 ring-[#1a3a6b] shadow-md' : ''
                }`}
              >
                {isMultiSelected && (
                  <span
                    className="absolute -top-1.5 -left-1.5 z-20 w-4 h-4 rounded-full bg-[#1a3a6b] text-[#f2e0b6] border border-[#faf4e8] flex items-center justify-center shadow pointer-events-none"
                    aria-hidden="true"
                  >
                    <i className="ph-bold ph-check text-[9px]"></i>
                  </span>
                )}
                {showDropBefore && (
                  <div className="absolute -top-1 left-1 right-1 h-[3px] rounded-full bg-[#8b6914] shadow-sm pointer-events-none z-20" />
                )}
                {cardEl}
                {showDropAfter && (
                  <div className="absolute -bottom-1 left-1 right-1 h-[3px] rounded-full bg-[#8b6914] shadow-sm pointer-events-none z-20" />
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

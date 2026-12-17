import { useState, lazy, Suspense } from 'react';
import AddCreatureModal from '../AddCreatureModal.jsx';
import TokenAvatar from '../TokenAvatar.jsx';

const CharacterCreatorModal = lazy(() => import('../CharacterCreatorModal.jsx'));

export default function ModulePlayersPanel({
  module,
  combatPlayers,
  onAddFromCombat,
  onCreateCombatPlayer,
  onUpdatePlayer,
  onRemovePlayer,
  onOpenPlayerSheet = null,
}) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState('wizard'); // 'wizard' | 'quick'

  const assigned = module.players || [];
  const linkedCombatIds = new Set(assigned.map(p => p.combatCreatureId).filter(Boolean));
  const availableCombatPlayers = (combatPlayers || []).filter(c => !linkedCombatIds.has(c.id));

  const handleCreatedPJ = (form) => {
    if (!onCreateCombatPlayer) return;
    const created = onCreateCombatPlayer({ ...form, type: 'player' });
    if (Array.isArray(created) && created[0]) {
      onAddFromCombat(module.id, created[0]);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top action bar: import from Combat + create new PJ using existing modal */}
      <div className="bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl p-4 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] flex items-center gap-1.5">
              <i className="ph-bold ph-swords text-[#8b6914]"></i>
              Personajes disponibles en Combate
            </h4>
            <p className="text-[10px] text-[#6b4c2a] mt-0.5">
              Elige PJs existentes o crea uno nuevo con el creador completo (clase, raza, estadísticas y D&amp;D Beyond).
            </p>
          </div>
          <button
            type="button"
            onClick={() => { setCreateMode('wizard'); setShowCreateModal(true); }}
            className="text-xs font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <i className="ph-bold ph-sparkle text-sm text-[#f2c96d]"></i>
            <span>Crear nuevo PJ</span>
          </button>
        </div>

        <div className="pt-2 border-t border-[#8b6914]/20">
          {combatPlayers.length === 0 ? (
            <p className="text-[11px] text-[#8b6914] italic">
              No hay personajes de tipo PJ en la pestaña Combate todavía. Usa el botón &ldquo;Crear nuevo PJ&rdquo; para añadir el primero.
            </p>
          ) : availableCombatPlayers.length === 0 ? (
            <p className="text-[11px] text-[#1a5c2a] flex items-center gap-1.5">
              <i className="ph-bold ph-check-circle"></i>
              Todos los PJs del tablero de Combate ya pertenecen a este módulo.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {availableCombatPlayers.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onAddFromCombat(module.id, c)}
                  className="flex items-center gap-1.5 text-xs bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/35 text-[#2c1a0e] px-2.5 py-1.5 rounded-lg transition-colors"
                >
                  <i className="ph-bold ph-plus text-[#1a3a6b] text-[10px]"></i>
                  <span className="font-semibold">{c.name}</span>
                  {(c.characterClass || c.characterLevel || c.level) && (
                    <span className="text-[10px] text-[#6b4c2a]">
                      ({[c.characterClass, (c.characterLevel || c.level) ? `Nv. ${c.characterLevel || c.level}` : ''].filter(Boolean).join(' ')})
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Assigned players list */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e]">
            Grupo de este módulo ({assigned.length})
          </h4>
        </div>

        {assigned.length === 0 ? (
          <div className="bg-[#faf4e8]/60 border border-dashed border-[#8b6914]/30 rounded-xl p-6 text-center">
            <i className="ph-bold ph-users-three text-2xl text-[#8b6914]/50 mb-1 block"></i>
            <p className="text-xs text-[#6b4c2a]">
              Todavía no has asignado personajes a este módulo.
            </p>
            <p className="text-[10px] text-[#8b6914] mt-1">
              Elígelos desde Combate o pulsa &ldquo;Crear nuevo PJ&rdquo; arriba.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assigned.map(p => {
              const combatMatch = (combatPlayers || []).find(c => c.id === p.combatCreatureId);
              const initials = (p.name || '?').slice(0, 2).toUpperCase();
              return (
              <div
                key={p.id}
                className="bg-[#faf4e8] border border-[#8b6914]/30 rounded-xl p-3 flex flex-col gap-2 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex-shrink-0 pt-0.5">
                    {combatMatch?.token ? (
                      <TokenAvatar
                        token={combatMatch.token}
                        tokenFrame={combatMatch.tokenFrame}
                        tokenMode={combatMatch.tokenMode}
                        creatureType="player"
                        name={p.name}
                        size="sm"
                      />
                    ) : (
                      <span className="w-9 h-9 rounded-full bg-[#1a3a6b] text-[#f2e0b6] text-xs font-bold inline-flex items-center justify-center border border-[#d4a84b]/40">
                        {initials}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={p.name}
                      onChange={e => onUpdatePlayer(module.id, p.id, { name: e.target.value })}
                      className="font-cinzel font-bold text-sm text-[#2c1a0e] bg-transparent border-b border-transparent hover:border-[#8b6914]/30 focus:border-[#8b6914] focus:outline-none w-full"
                    />
                    <div className="flex items-center gap-1.5 mt-1">
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                          p.combatCreatureId
                            ? 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/30'
                            : 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/30'
                        }`}
                      >
                        {p.combatCreatureId ? 'Vinculado a Combate' : 'Manual'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {combatMatch && onOpenPlayerSheet && (
                      <button
                        type="button"
                        onClick={() => onOpenPlayerSheet(combatMatch.id)}
                        className="text-[11px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 shadow-sm"
                        title="Abrir hoja completa de personaje"
                      >
                        <i className="ph-bold ph-identification-card text-xs text-[#f2c96d]"></i>
                        <span>Hoja</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemovePlayer(module.id, p.id)}
                      className="text-[#a08060] hover:text-[#7a1c1c] transition-colors p-1"
                      title="Quitar del módulo"
                    >
                      <i className="ph-bold ph-trash text-sm"></i>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#8b6914]/15">
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#8b6914] block">Jugador</label>
                    <input
                      type="text"
                      value={p.playerName || ''}
                      onChange={e => onUpdatePlayer(module.id, p.id, { playerName: e.target.value })}
                      placeholder="Nombre..."
                      className="w-full text-[11px] bg-transparent text-[#2c1a0e] focus:outline-none border-b border-transparent focus:border-[#8b6914]/40"
                    />
                  </div>
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#8b6914] block">Clase</label>
                    <input
                      type="text"
                      value={p.characterClass || ''}
                      onChange={e => onUpdatePlayer(module.id, p.id, { characterClass: e.target.value })}
                      placeholder="Clase..."
                      className="w-full text-[11px] bg-transparent text-[#2c1a0e] focus:outline-none border-b border-transparent focus:border-[#8b6914]/40"
                    />
                  </div>
                  <div>
                    <label className="text-[8px] uppercase font-bold text-[#8b6914] block">Nivel</label>
                    <input
                      type="text"
                      value={p.level || ''}
                      onChange={e => onUpdatePlayer(module.id, p.id, { level: e.target.value })}
                      placeholder="Nv."
                      className="w-full text-[11px] bg-transparent text-[#2c1a0e] focus:outline-none border-b border-transparent focus:border-[#8b6914]/40"
                    />
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {showCreateModal && createMode === 'wizard' && (
        <Suspense fallback={null}>
          <CharacterCreatorModal
            onCreateCreature={handleCreatedPJ}
            onClose={() => setShowCreateModal(false)}
            onSwitchToQuickForm={() => setCreateMode('quick')}
          />
        </Suspense>
      )}
      {showCreateModal && createMode === 'quick' && (
        <AddCreatureModal
          initialType="player"
          lockType={true}
          onAddCreature={handleCreatedPJ}
          onClose={() => setShowCreateModal(false)}
        />
      )}
    </div>
  );
}

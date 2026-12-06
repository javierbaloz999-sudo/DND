import { useState } from 'react';
import AddCreatureModal from './AddCreatureModal.jsx';
import ShopModal from './ShopModal.jsx';
import SessionSharePanel from './SessionSharePanel.jsx';
import { getTypeIcon } from '../utils/index.jsx';
import { TYPE_STYLES } from '../constants/index.js';
import { rollDice } from '../utils/dice.js';

export default function Sidebar({
  isOpen, creatures, onAddCreature, onSort, onSortWithValues, onClear, onExport, onImport, fileInputRef, viewMode, onEnterCombat, onExitCombat,
  // Session props
  sessionActive, sessionPlayerUrls, sessionPermissions, sessionSyncing, onStartSession, onStopSession, onSetPlayerPermission,
  onGiveItemToPlayer,
}) {
  const [showAddModal,      setShowAddModal]      = useState(false);
  const [showShop,          setShowShop]          = useState(false);
  const [utilitiesOpen,     setUtilitiesOpen]     = useState(false);
  const [showReorderDialog, setShowReorderDialog] = useState(false);
  const [draftInit,         setDraftInit]         = useState({});

  const openReorderDialog = () => {
    setDraftInit(Object.fromEntries((creatures || []).map(c => [c.id, String(c.initiative ?? 0)])));
    setShowReorderDialog(true);
  };

  const handleConfirmReorder = () => {
    onSortWithValues(Object.fromEntries(Object.entries(draftInit).map(([id, v]) => [id, Number(v) || 0])));
    setShowReorderDialog(false);
    if (viewMode === 'module' && onEnterCombat) onEnterCombat();
  };

  return (
    <>
      {/* ── Re-order initiative dialog ── */}
      {showReorderDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
          onClick={() => setShowReorderDialog(false)}
        >
          <div
            className="bg-[#1e1208] border border-[#8b6914]/50 rounded-xl p-6 w-full max-w-xs mx-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="font-cinzel text-[#d4aa70] text-sm font-bold tracking-wide mb-4 flex items-center gap-2">
              <i className="ph-bold ph-sort-ascending text-base"></i>
              Re-ordenar Iniciativas
            </h3>

            {(creatures || []).length === 0 ? (
              <p className="text-[#8b6914] text-sm text-center py-4">No hay entidades en combate.</p>
            ) : (
              <div className="flex flex-col gap-2 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                {(creatures || []).map(c => {
                  const ts = TYPE_STYLES[c.type] || TYPE_STYLES.enemy;
                  return (
                  <div key={c.id} className={`flex items-center gap-2 pl-2 border-l-2 ${ts.borderL}`}>
                    <span className="flex-shrink-0 text-base leading-none">
                      {getTypeIcon(c.type, c.characterClass)}
                    </span>
                    <span className="text-[#c8a96e] text-sm flex-1 truncate">{c.name}</span>
                    <button
                      type="button"
                      title="Tirar iniciativa (1d20)"
                      className="dice-init-btn"
                      onClick={() => {
                        const dexMod = c.stats?.dex
                          ? Math.floor((parseInt(c.stats.dex) - 10) / 2)
                          : 0;
                        const notation = dexMod >= 0 ? `1d20+${dexMod}` : `1d20-${Math.abs(dexMod)}`;
                        rollDice(notation, `Iniciativa — ${c.name}`, (total) => {
                          setDraftInit(prev => ({ ...prev, [c.id]: String(total) }));
                        });
                      }}
                    >
                      <i className="ph-bold ph-dice-five text-xs"></i>
                      1d20
                    </button>
                    <input
                      type="number"
                      value={draftInit[c.id] ?? ''}
                      onChange={e => setDraftInit(prev => ({ ...prev, [c.id]: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') handleConfirmReorder(); if (e.key === 'Escape') setShowReorderDialog(false); }}
                      className="w-16 text-center bg-[#0f0802] border border-[#8b6914]/40 text-[#e8d5b0] rounded px-2 py-1 text-sm focus:outline-none focus:border-[#8b6914] focus:ring-1 focus:ring-[#8b6914]/30"
                    />
                  </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2 mt-5 justify-end">
              <button
                onClick={() => setShowReorderDialog(false)}
                className="px-3 py-1.5 text-sm text-[#8b6914] hover:text-[#d4aa70] rounded transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmReorder}
                disabled={(creatures || []).length === 0}
                className="px-4 py-1.5 text-sm bg-[#8b6914] hover:bg-[#a07820] disabled:opacity-40 text-[#1a0e05] font-bold rounded transition-colors"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      <aside className={`flex-shrink-0 flex flex-col gap-4 transition-all duration-300 overflow-hidden ${isOpen ? 'sidebar-open' : 'sidebar-closed'}`}>

        {/* Collapsed — icon buttons only */}
        {!isOpen && (
          <div className="hidden lg:flex flex-col items-center gap-3 pt-2">
            <button onClick={openReorderDialog} title="Re-ordenar Iniciativas" className="p-2 text-[#8b6914] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-sort-ascending text-lg"></i></button>
            <button onClick={onClear}           title="Limpiar Enemigos/PNJs"  className="p-2 text-[#7a1c1c] hover:text-[#5c1010] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-broom text-lg"></i></button>
            <button onClick={onExport}          title="Exportar Combate"        className="p-2 text-[#1a3a6b] hover:text-[#0f2548] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-download text-lg"></i></button>
            <button onClick={() => fileInputRef.current.click()} title="Importar Combate" className="p-2 text-[#1a5c2a] hover:text-[#0f3d1c] hover:bg-[#e0ccaa] rounded-lg transition-colors"><i className="ph-bold ph-upload text-lg"></i></button>
          </div>
        )}

        {/* Expanded */}
        {isOpen && (
          <>
            {/* ── Add creature panel ── */}
            <div className="sidebar-panel rounded-xl overflow-hidden">
              <div className="sidebar-panel-header px-4 py-3">
                <div className="sidebar-chapter-heading">
                  <i className="ph-bold ph-plus-circle text-[#1a5c2a] text-base flex-shrink-0"></i>
                  Añadir Entidad
                </div>
              </div>
              <div className="p-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="btn-cta-add w-full"
                >
                  <span className="btn-cta-add-shimmer" aria-hidden="true" />
                  <i className="ph-bold ph-plus-circle text-sm"></i>
                  Nueva Entidad
                </button>
              </div>
            </div>

            {/* ── Utilities (collapsible) ── */}
            <div className="sidebar-panel rounded-xl overflow-hidden">
              <div className="sidebar-panel-header px-4 py-3 flex items-center justify-between">
                <div className="sidebar-chapter-heading">
                  <i className="ph-bold ph-gear text-[#6b4c2a] text-base flex-shrink-0"></i>
                  Utilidades
                </div>
                <button
                  type="button"
                  onClick={() => setUtilitiesOpen(o => !o)}
                  className="p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa] rounded transition-colors"
                  title={utilitiesOpen ? 'Ocultar utilidades' : 'Mostrar utilidades'}
                >
                  <i className={`ph-bold ${utilitiesOpen ? 'ph-caret-up' : 'ph-caret-down'} text-sm`}></i>
                </button>
              </div>

              {utilitiesOpen && (
                <div className="p-3 flex flex-col gap-2">
                  {viewMode === 'module' ? (
                    <button
                      onClick={() => { openReorderDialog(); }}
                      className="util-btn util-btn-sort"
                    >
                      <i className="ph-bold ph-sword text-base"></i>
                      Iniciar Combate
                    </button>
                  ) : (
                    <button onClick={onExitCombat} className="util-btn util-btn-sort">
                      <i className="ph-bold ph-arrow-u-up-left text-base"></i>
                      Volver al Módulo
                    </button>
                  )}
                  <button onClick={openReorderDialog} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-sort-ascending text-base"></i>
                    Re-ordenar Iniciativas
                  </button>
                  <button onClick={onClear} className="util-btn util-btn-clear">
                    <i className="ph-bold ph-broom text-base"></i>
                    Limpiar Enemigos / PNJs
                  </button>
                  <button onClick={() => setShowShop(true)} className="util-btn util-btn-sort">
                    <i className="ph-bold ph-storefront text-base"></i>
                    Tienda
                  </button>
                  <div className="flex gap-2 mt-1">
                    <button onClick={onExport} className="util-btn util-btn-export">
                      <i className="ph-bold ph-download text-sm"></i>
                      Exportar
                    </button>
                    <input type="file" accept=".json" style={{ display: 'none' }} ref={fileInputRef} onChange={onImport} />
                    <button onClick={() => fileInputRef.current.click()} className="util-btn util-btn-import">
                      <i className="ph-bold ph-upload text-sm"></i>
                      Importar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── Session sharing panel ── */}
            <SessionSharePanel
              creatures={creatures}
              active={sessionActive}
              playerUrls={sessionPlayerUrls}
              permissions={sessionPermissions}
              syncing={sessionSyncing}
              onStartSession={onStartSession}
              onStopSession={onStopSession}
              onSetPermission={onSetPlayerPermission}
            />

            {showAddModal && (
              <AddCreatureModal
                onAddCreature={onAddCreature}
                onClose={() => setShowAddModal(false)}
              />
            )}
            {showShop && (
              <ShopModal
                onClose={() => setShowShop(false)}
                players={(creatures || []).filter(c => c.type === 'player')}
                onGiveItem={onGiveItemToPlayer}
              />
            )}
          </>
        )}
      </aside>
    </>
  );
}

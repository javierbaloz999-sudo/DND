import { useState, useEffect, useRef } from 'react';
import { usePlayerSession } from '../hooks/usePlayerSession.js';
import PlayerHeader from './PlayerHeader.jsx';
import PlayerCharacterPanel from './PlayerCharacterPanel.jsx';
import PlayerCombatPanel from './PlayerCombatPanel.jsx';
import PlayerSharedResourcesPanel, { SharedResourceModal } from './PlayerSharedResourcesPanel.jsx';
import ExpandableDetails from './ExpandableDetails.jsx';
import DiceTray from './DiceTray.jsx';

const DETAIL_TABS = [
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword'          },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand'     },
  { id: 'clase',    label: 'Clase',    icon: 'ph-graduation-cap' },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user'           },
  { id: 'especial', label: 'Especial', icon: 'ph-sparkle'        },
  { id: 'recursos', label: 'Recursos', icon: 'ph-scroll'         },
];

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center">
      <div className="flex flex-col items-center gap-4 text-center">
        <i className="ph-bold ph-circle-notch text-[#8b6914] text-4xl animate-spin"></i>
        <p className="font-cinzel text-[#8b6914] text-sm">Conectando a la sesión…</p>
      </div>
    </div>
  );
}

function ErrorScreen({ message }) {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <i className="ph-bold ph-wifi-slash text-[#7a1c1c] text-4xl mb-4"></i>
        <h2 className="font-cinzel text-[#d4aa70] text-lg font-bold mb-2">Error de conexión</h2>
        <p className="text-[#8b6914] text-sm leading-relaxed">{message}</p>
        <p className="text-[#6b4c2a] text-xs mt-4">Verifica que el enlace sea correcto o contacta con tu DM.</p>
      </div>
    </div>
  );
}

function EndedScreen() {
  return (
    <div className="min-h-screen bg-[#f2e8d5] flex items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <i className="ph-bold ph-moon text-[#8b6914] text-4xl mb-4"></i>
        <h2 className="font-cinzel text-[#d4aa70] text-lg font-bold mb-2">Sesión terminada</h2>
        <p className="text-[#8b6914] text-sm">El DM ha cerrado la sesión. ¡Hasta la próxima aventura!</p>
      </div>
    </div>
  );
}

export default function PlayerView({ sessionId, shareToken, isDark = false, onToggleTheme = null }) {
  const {
    loading, error, ended,
    myCreature, canEdit,
    combatInfo, partyInfo, enemies, sharedResources,
    updateMyCreature,
    appendRoll,
  } = usePlayerSession(sessionId, shareToken);

  const [activeTab,   setActiveTab]   = useState(null);
  const [coinToast,   setCoinToast]   = useState(null);
  const [popOutDone,  setPopOutDone]  = useState(false);
  const [openResource, setOpenResource] = useState(null);
  const [resourceToast, setResourceToast] = useState(null);
  const [hasUnreadResources, setHasUnreadResources] = useState(false);
  const seenResourceIdsRef = useRef(null);
  const resourceToastTimerRef = useRef(null);

  const handlePopOut = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'popup');
    window.open(
      url.toString(),
      'dnd-player-panel',
      `width=420,height=${screen.availHeight},left=0,top=0,resizable=yes,scrollbars=yes`
    );
    window.close();
    setPopOutDone(true);
  };
  const prevCoinsRef = useRef(null);
  const toastTimerRef = useRef(null);
  const upd = (fields) => updateMyCreature?.(fields);

  // Forward dice rolls to the DM's roll log via Firebase
  useEffect(() => {
    if (!myCreature || !appendRoll) return;
    const handler = (e) => {
      const { total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll, secret } = e.detail || {};
      if (secret) return;
      appendRoll({ name: myCreature.name, total, rolls, mod, label, ts, breakdown, dieSides, advMode, keptRoll });
    };
    window.addEventListener('dnd-roll-result', handler);
    return () => window.removeEventListener('dnd-roll-result', handler);
  }, [myCreature?.name, appendRoll]); // eslint-disable-line react-hooks/exhaustive-deps

  const COIN_LABELS = { gold: 'Oro', electrum: 'Electrum', silver: 'Plata', copper: 'Cobre' };
  const COIN_KEYS = ['gold', 'electrum', 'silver', 'copper'];

  // Detect when the DM shares a new resource — show toast + unread badge
  useEffect(() => {
    const currentIds = new Set((sharedResources || []).map(r => `${r.id}:${r.sharedAt || 0}`));
    if (seenResourceIdsRef.current === null) {
      seenResourceIdsRef.current = currentIds;
      return;
    }
    const newest = (sharedResources || []).find(
      r => !seenResourceIdsRef.current.has(`${r.id}:${r.sharedAt || 0}`)
    );
    seenResourceIdsRef.current = currentIds;
    if (newest) {
      clearTimeout(resourceToastTimerRef.current);
      setResourceToast(newest);
      if (activeTab !== 'recursos') setHasUnreadResources(true);
      resourceToastTimerRef.current = setTimeout(() => setResourceToast(null), 6500);
    }
  }, [sharedResources, activeTab]);

  // Detect when the DM adds coins — show a toast notification
  useEffect(() => {
    if (!myCreature) return;
    const prev = prevCoinsRef.current;
    if (prev) {
      const received = COIN_KEYS
        .filter(k => (myCreature[k] || 0) > (prev[k] || 0))
        .map(k => `${(myCreature[k] || 0) - (prev[k] || 0)} de ${COIN_LABELS[k]}`);
      if (received.length > 0) {
        clearTimeout(toastTimerRef.current);
        setCoinToast(`Recibiste ${received.join(', ')}`);
        toastTimerRef.current = setTimeout(() => setCoinToast(null), 4000);
      }
    }
    prevCoinsRef.current = Object.fromEntries(COIN_KEYS.map(k => [k, myCreature[k] || 0]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCreature?.gold, myCreature?.silver, myCreature?.electrum, myCreature?.copper]);

  if (loading) return <LoadingScreen />;
  if (error)   return <ErrorScreen message={error} />;
  if (ended)   return <EndedScreen />;
  if (!myCreature) return <ErrorScreen message="No se encontró tu personaje en esta sesión." />;

  if (popOutDone) return (
    <div className="min-h-screen bg-[#1a1008] flex flex-col items-center justify-center gap-4 px-6 text-center">
      <i className="ph-bold ph-check-circle text-[#5aaa5a] text-5xl" />
      <p className="font-cinzel text-[#d4aa70] text-base font-bold">Panel abierto</p>
      <p className="text-[#8b6914] text-sm">Ya puedes cerrar esta pestaña.</p>
      <button
        onClick={() => window.close()}
        className="mt-2 px-5 py-2 rounded-lg font-cinzel font-bold text-sm text-[#f2e0b6] transition-colors"
        style={{ background: 'rgba(139,105,20,0.25)', border: '1px solid rgba(139,105,20,0.5)' }}
      >
        Cerrar pestaña
      </button>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col selection:bg-[#8b6914]/30">
      <PlayerHeader
        characterName={myCreature.name}
        combatInfo={combatInfo}
        onPopOut={handlePopOut}
        isDark={isDark}
        onToggleTheme={onToggleTheme}
      />

      {/* Coin received toast */}
      {coinToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-[#2a5c1a] text-white px-5 py-3 rounded-xl shadow-xl text-sm font-bold animate-in fade-in slide-in-from-bottom-2 duration-300">
          <i className="ph-bold ph-coins text-base text-[#a8e090]"></i>
          <span>{coinToast}</span>
        </div>
      )}

      {/* New DM shared resource toast */}
      {resourceToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#1a3a6b] text-[#f2e0b6] border border-[#d4a84b]/60 px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-bold max-w-[92vw]">
          <i className="ph-bold ph-scroll text-base text-[#d4a84b] flex-shrink-0"></i>
          <span className="truncate">El DM compartió: {resourceToast.title || 'Nuevo recurso'}</span>
          <button
            type="button"
            onClick={() => {
              setOpenResource(resourceToast);
              setResourceToast(null);
              setHasUnreadResources(false);
            }}
            className="bg-[#d4a84b] text-[#1a0e05] px-2.5 py-1 rounded-lg text-xs font-bold flex-shrink-0 hover:bg-[#e5bd62] transition-colors"
          >
            Ver
          </button>
          <button
            type="button"
            onClick={() => setResourceToast(null)}
            className="opacity-70 hover:opacity-100 flex-shrink-0"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>
      )}

      <SharedResourceModal
        resource={openResource}
        onClose={() => setOpenResource(null)}
      />

      <main className="flex-1 flex flex-col gap-4 p-4 max-w-3xl mx-auto w-full">

        {/* Top row: character card + combat sidebar */}
        <div className="flex flex-col lg:flex-row gap-4 w-full">
          <PlayerCharacterPanel
            creature={myCreature}
            canEdit={canEdit}
            onUpdate={updateMyCreature}
            onOpenSpecial={() => setActiveTab('especial')}
          />
          <PlayerCombatPanel
            combatInfo={combatInfo}
            partyInfo={partyInfo}
            enemies={enemies}
          />
        </div>

        {/* Bottom: detail tabs — full width */}
        <div className="sidebar-panel rounded-xl overflow-hidden">
          <div className="sidebar-panel-header px-2 py-2 flex items-center gap-1 flex-wrap">
            {DETAIL_TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(prev => prev === tab.id ? null : tab.id);
                  if (tab.id === 'recursos') setHasUnreadResources(false);
                }}
                className={`flex items-center gap-1 px-3 py-1.5 rounded text-xs font-cinzel font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#3d2512] text-[#f2e0b6]'
                    : 'text-[#6b4c2a] hover:bg-[#e0ccaa]/60 hover:text-[#2c1a0e]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-xs`}></i>
                <span>{tab.label}</span>
                {tab.id === 'recursos' && (sharedResources || []).length > 0 && (
                  <span
                    className={`ml-0.5 text-[10px] px-1.5 rounded-full ${
                      hasUnreadResources
                        ? 'bg-[#7a1c1c] text-white animate-pulse'
                        : activeTab === tab.id
                        ? 'bg-[#d4a84b]/30 text-[#f2e0b6]'
                        : 'bg-[#8b6914]/20 text-[#6b4c2a]'
                    }`}
                  >
                    {sharedResources.length}
                  </span>
                )}
              </button>
            ))}
            {!canEdit && (
              <span className="ml-auto text-[10px] text-[#8b6914] flex items-center gap-1 pr-1">
                <i className="ph-bold ph-eye text-xs"></i>
                Solo lectura
              </span>
            )}
            <button
              onClick={() => window.open(
                window.location.href,
                'dnd-tracker-popup',
                'width=400,height=700,resizable=yes,scrollbars=yes'
              )}
              className={`${canEdit ? 'ml-auto' : ''} p-1 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa]/60 rounded transition-colors flex-shrink-0`}
              title="Abrir en ventana flotante"
            >
              <i className="ph-bold ph-arrow-square-out text-xs"></i>
            </button>
          </div>
          {activeTab && (
            <div className="px-4 pb-4">
              {activeTab === 'recursos' ? (
                <PlayerSharedResourcesPanel
                  resources={sharedResources}
                  onOpenResource={setOpenResource}
                />
              ) : (
              <ExpandableDetails
                creature={myCreature}
                activeTab={activeTab}
                readOnly={!canEdit}
                isPlayerView={true}
                lockClassProfile={true}
                onUpdate={(id, fields) => upd(fields)}
                onUpdateWeapon={(id, idx, field, value) => {
                  const w = [...(myCreature.weapons || [])];
                  w[idx] = { ...w[idx], [field]: value };
                  upd({ weapons: w });
                }}
                onAddWeapon={(id, weapon) => upd({ weapons: [...(myCreature.weapons || []), weapon] })}
                onRemoveWeapon={(id, idx) => upd({ weapons: (myCreature.weapons || []).filter((_, i) => i !== idx) })}
                onToggleResistance={(id, val) => {
                  const cur = myCreature.resistances || [];
                  upd({ resistances: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] });
                }}
                onToggleImmunity={(id, val) => {
                  const cur = myCreature.immunities || [];
                  upd({ immunities: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] });
                }}
                onToggleVulnerability={(id, val) => {
                  const cur = myCreature.vulnerabilities || [];
                  upd({ vulnerabilities: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] });
                }}
                onToggleArmorProf={(id, val) => {
                  const cur = myCreature.armorProf || [];
                  upd({ armorProf: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] });
                }}
                onToggleWeaponProf={(id, val) => {
                  const cur = myCreature.weaponProf || [];
                  upd({ weaponProf: cur.includes(val) ? cur.filter(v => v !== val) : [...cur, val] });
                }}
                onAddSpell={(id, spell) => upd({ spells: [...(myCreature.spells || []), spell] })}
                onAddSpells={(id, spells) => {
                  const cur = new Set(myCreature.spells || []);
                  spells.forEach(s => cur.add(s));
                  upd({ spells: [...cur] });
                }}
                onRemoveSpell={(id, name) => upd({ spells: (myCreature.spells || []).filter(s => s !== name) })}
                onSetCharacterClass={(id, cls) => upd({ characterClass: cls })}
                onSetCreatureLevel={(id, level) => upd({ characterLevel: level })}
                onUpdateClassResource={(id, name, current) =>
                  upd({ classResources: { ...myCreature.classResources, [name]: { ...myCreature.classResources?.[name], current } } })
                }
                onUpdateClassResourceMax={(id, name, max) =>
                  upd({ classResources: { ...myCreature.classResources, [name]: { ...myCreature.classResources?.[name], max } } })
                }
                onApplyRest={(id, type) => {
                  if (!myCreature.classResources) return;
                  const updated = { ...myCreature.classResources };
                  Object.entries(updated).forEach(([name, res]) => {
                    if (type === 'long' || res.restType === type) updated[name] = { ...res, current: res.max };
                  });
                  upd({ classResources: updated });
                }}
                onAddNote={(id) => {
                  const note = { id: crypto.randomUUID?.() ?? Date.now().toString(36), text: '' };
                  upd({ notes: [...(myCreature.notes || []), note] });
                }}
                onRemoveNote={(id, noteId) => upd({ notes: (myCreature.notes || []).filter(n => n.id !== noteId) })}
                onUpdateNote={(id, noteId, text) => upd({ notes: (myCreature.notes || []).map(n => n.id === noteId ? { ...n, text } : n) })}
                onAddItem={(id) => {
                  const item = { id: crypto.randomUUID?.() ?? Date.now().toString(36), name: '', description: '', quantity: 1, value: 0, weight: 0 };
                  upd({ items: [...(myCreature.items || []), item] });
                }}
                onRemoveItem={(id, itemId) => upd({ items: (myCreature.items || []).filter(i => i.id !== itemId) })}
                onUpdateItem={(id, itemId, field, value) => upd({ items: (myCreature.items || []).map(i => i.id === itemId ? { ...i, [field]: value } : i) })}
              />
              )}
            </div>
          )}
        </div>

      </main>

      <DiceTray />
    </div>
  );
}

import { useState, useMemo } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { AREA_TOOLS } from '../TacticalOverlaysSvg.jsx';

const MODULES_STORAGE_KEY = 'dndTracker_Modules';
const ACTIVE_MODULE_KEY = 'dndTracker_ActiveModuleId';

function loadActiveModuleResources() {
  try {
    const raw = localStorage.getItem(MODULES_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list) || list.length === 0) return { characters: [], encounters: [] };
    const activeId = localStorage.getItem(ACTIVE_MODULE_KEY);
    const mod =
      (activeId && list.find(m => m.id === activeId)) ||
      list.find(m => (m.players || []).length > 0 || (m.resources || []).length > 0) ||
      list[0];
    const resources = mod?.resources || [];
    return {
      characters: resources.filter(r => r.type === 'character'),
      encounters: resources.filter(r => r.type === 'encounter'),
      descriptions: resources.filter(r => r.type === 'description'),
    };
  } catch {
    return { characters: [], encounters: [], descriptions: [] };
  }
}

const SUBTYPE_LABELS = {
  place: 'Lugar',
  item: 'Objeto',
  trap: 'Trampa',
  document: 'Pista',
  other: 'Otro',
};

export default function VttTokensTab({
  creatures = [],
  placements = {},
  activeCreatureId = null,
  selectedCreatureId = null,
  activeTool = 'select',
  activeSessionResourceIds = null, // null = all module resources, Set = only session resources
  onPlaceCreature,
  onPlaceMany,
  onSelectPlaced,
  onToggleHide,
  onRemovePlacement,
  onSpawnModuleNpc,
  onDeployModuleEncounter,
  onOpenDescription,
  onSelectAreaTool,
  onSwitchToLegacyView,
}) {
  const [search, setSearch] = useState('');
  const [openFolders, setOpenFolders] = useState({
    players: true,
    enemies: true,
    npcs: false,
    encounters: false,
    descriptions: true,
    aoe: false,
  });

  const moduleData = useMemo(() => loadActiveModuleResources(), []);

  const toggleFolder = (key) => {
    setOpenFolders(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const q = search.trim().toLowerCase();

  const players = useMemo(
    () => creatures.filter(c => c.type === 'player' && (!q || (c.name || '').toLowerCase().includes(q))),
    [creatures, q]
  );

  const enemiesAndNpcs = useMemo(
    () => creatures.filter(c => c.type !== 'player' && (!q || (c.name || '').toLowerCase().includes(q))),
    [creatures, q]
  );

  const moduleNpcs = useMemo(
    () => moduleData.characters.filter(r =>
      (!activeSessionResourceIds || activeSessionResourceIds.has(r.id)) &&
      (!q || (r.title || '').toLowerCase().includes(q) || (r.role || '').toLowerCase().includes(q))
    ),
    [moduleData.characters, activeSessionResourceIds, q]
  );

  const moduleEncounters = useMemo(
    () => moduleData.encounters.filter(r =>
      (!activeSessionResourceIds || activeSessionResourceIds.has(r.id)) &&
      (!q || (r.title || '').toLowerCase().includes(q))
    ),
    [moduleData.encounters, activeSessionResourceIds, q]
  );

  const moduleDescriptions = useMemo(
    () => moduleData.descriptions.filter(r =>
      (!activeSessionResourceIds || activeSessionResourceIds.has(r.id)) &&
      (!q || (r.title || '').toLowerCase().includes(q) || (r.content || '').toLowerCase().includes(q))
    ),
    [moduleData.descriptions, activeSessionResourceIds, q]
  );

  const renderCreatureRow = (c) => {
    const entry = placements[c.id];
    const isPlaced = Boolean(entry);
    const isActive = c.id === activeCreatureId;
    const isSelected = c.id === selectedCreatureId;

    return (
      <div
        key={c.id}
        onClick={() => (isPlaced ? onSelectPlaced?.(c.id) : onPlaceCreature?.(c.id))}
        className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition-colors ${
          isSelected
            ? 'bg-[#3d2512] border-[#d4a84b]'
            : isPlaced
            ? 'bg-[#22160c] border-[#8b6914]/40 hover:border-[#d4a84b]/60'
            : 'bg-[#160f09]/80 border-[#8b6914]/20 hover:bg-[#22160c]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <TokenAvatar creature={c} size={24} />
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#f2e0b6] truncate flex items-center gap-1">
              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] flex-shrink-0" />}
              <span className="truncate">{c.name}</span>
            </div>
            <div className="text-[9.5px] text-[#a08060] flex items-center gap-1.5">
              <span>PV {c.currentHp}/{c.maxHp}</span>
              <span>CA {c.ac}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
          {isPlaced ? (
            <>
              <button
                type="button"
                onClick={() => onToggleHide?.(c.id)}
                title={entry.hidden ? 'Mostrar a jugadores' : 'Ocultar a jugadores'}
                className={`p-1 rounded text-xs transition-colors ${
                  entry.hidden
                    ? 'bg-[#7a1c1c]/40 text-[#fca5a5]'
                    : 'text-[#a08060] hover:text-[#f2e0b6]'
                }`}
              >
                <i className={`ph-bold ${entry.hidden ? 'ph-eye-slash' : 'ph-eye'}`}></i>
              </button>
              <button
                type="button"
                onClick={() => onRemovePlacement?.(c.id)}
                title="Quitar del mapa"
                className="p-1 rounded text-xs text-[#a08060] hover:text-[#ef4444] transition-colors"
              >
                <i className="ph-bold ph-x"></i>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onPlaceCreature?.(c.id)}
              title="Colocar en el mapa"
              className="px-2 py-0.5 rounded bg-[#d4a84b]/20 hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] text-[10px] font-bold transition-colors"
            >
              + Mapa
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-user-circle text-[#d4a84b] text-sm"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6]">Tokens</span>
        </div>
        {onSwitchToLegacyView && (
          <button
            type="button"
            onClick={onSwitchToLegacyView}
            className="text-[10px] font-bold text-[#c9a96e] hover:text-[#f2e0b6] bg-[#2c1a0e] border border-[#8b6914]/40 px-2 py-0.5 rounded transition-colors"
            title="Cambiar a vista de encuentro y vinculación de grupos"
          >
            Vista grupos
          </button>
        )}
      </div>

      {/* Search */}
      <div className="p-2.5 border-b border-[#8b6914]/20 flex-shrink-0">
        <div className="relative">
          <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar tokens..."
            className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
          />
        </div>
      </div>

      {/* Folders list */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {/* Folder 1: Players */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors">
            <button
              type="button"
              onClick={() => toggleFolder('players')}
              className="flex items-center gap-2 flex-1 text-left min-w-0"
            >
              <i className={`ph-bold ${openFolders.players ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
              <span className="font-bold text-xs text-[#f2e0b6] truncate">Jugadores (PJ)</span>
              <span className="text-[10px] text-[#a08060]">({players.length})</span>
            </button>
            {players.some(p => !placements[p.id]) && (
              <button
                type="button"
                onClick={() => onPlaceMany?.(players.filter(p => !placements[p.id]).map(p => p.id))}
                className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#1a3a6b] hover:bg-[#234d8c] text-[#e0f2fe] transition-colors"
                title="Colocar todos los PJ en el mapa"
              >
                + Todos
              </button>
            )}
          </div>
          {openFolders.players && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2">
              {players.length === 0 ? (
                <p className="text-[10px] text-[#8b6914] italic px-1">Sin jugadores en el tablero.</p>
              ) : (
                players.map(renderCreatureRow)
              )}
            </div>
          )}
        </div>

        {/* Folder 2: Enemies & Bosses in Combat */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors">
            <button
              type="button"
              onClick={() => toggleFolder('enemies')}
              className="flex items-center gap-2 flex-1 text-left min-w-0"
            >
              <i className={`ph-bold ${openFolders.enemies ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
              <span className="font-bold text-xs text-[#f2e0b6] truncate">Monstruos y PNJ activos</span>
              <span className="text-[10px] text-[#a08060]">({enemiesAndNpcs.length})</span>
            </button>
            {enemiesAndNpcs.some(c => !placements[c.id]) && (
              <button
                type="button"
                onClick={() => onPlaceMany?.(enemiesAndNpcs.filter(c => !placements[c.id]).map(c => c.id))}
                className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-[#fecaca] transition-colors"
                title="Colocar todos los enemigos en el mapa"
              >
                + Todos
              </button>
            )}
          </div>
          {openFolders.enemies && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2">
              {enemiesAndNpcs.length === 0 ? (
                <p className="text-[10px] text-[#8b6914] italic px-1">Sin enemigos en Combate.</p>
              ) : (
                enemiesAndNpcs.map(renderCreatureRow)
              )}
            </div>
          )}
        </div>

        {/* Folder 3: Module NPCs (Personajes from Módulos) */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleFolder('npcs')}
            className="w-full flex items-center gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors text-left"
          >
            <i className={`ph-bold ${openFolders.npcs ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
            <span className="font-bold text-xs text-[#f2e0b6] truncate">Personajes del Módulo</span>
            <span className="text-[10px] text-[#a08060]">({moduleNpcs.length})</span>
          </button>
          {openFolders.npcs && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2">
              {moduleNpcs.length === 0 ? (
                <p className="text-[10px] text-[#8b6914] italic px-1">
                  Crea Personajes en Módulos &gt; Recursos para colocarlos rápido aquí.
                </p>
              ) : (
                moduleNpcs.map(npc => (
                  <div
                    key={npc.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#22160c] border border-[#8b6914]/30"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#f2e0b6] truncate">{npc.title || 'PNJ'}</div>
                      {npc.role && <div className="text-[9.5px] text-[#c084fc] truncate">{npc.role}</div>}
                    </div>
                    {onSpawnModuleNpc && (
                      <button
                        type="button"
                        onClick={() => onSpawnModuleNpc(npc)}
                        className="px-2 py-0.5 rounded bg-[#4a1c6b] hover:bg-[#6b21a8] text-[#f3e8ff] text-[10px] font-bold flex-shrink-0 transition-colors"
                        title="Añadir al combate y colocar en el mapa"
                      >
                        + Mapa
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Folder 4: Module Encounters (Encuentros from Módulos) */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleFolder('encounters')}
            className="w-full flex items-center gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors text-left"
          >
            <i className={`ph-bold ${openFolders.encounters ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
            <span className="font-bold text-xs text-[#f2e0b6] truncate">Encuentros del Módulo</span>
            <span className="text-[10px] text-[#a08060]">({moduleEncounters.length})</span>
          </button>
          {openFolders.encounters && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2">
              {moduleEncounters.length === 0 ? (
                <p className="text-[10px] text-[#8b6914] italic px-1">
                  Prepara Encuentros en Módulos &gt; Recursos para desplegarlos en 1 clic.
                </p>
              ) : (
                moduleEncounters.map(enc => (
                  <div
                    key={enc.id}
                    className="p-2 rounded-lg bg-[#22160c] border border-[#7a1c1c]/40 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#f2e0b6] truncate">
                        {enc.title || 'Encuentro'}
                      </span>
                      {onDeployModuleEncounter && (enc.enemies || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => onDeployModuleEncounter(enc)}
                          className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-[#fecaca] text-[10px] font-bold flex-shrink-0 transition-colors"
                          title="Crear estos enemigos en Combate y colocarlos en el mapa"
                        >
                          Desplegar
                        </button>
                      )}
                    </div>
                    {(enc.enemies || []).length > 0 && (
                      <div className="text-[9.5px] text-[#a08060] truncate">
                        {enc.enemies.map(e => `${e.count || 1}x ${e.name || 'Enemigo'}`).join(', ')}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Folder 5: Module Descriptions (Quick read-aloud & live share to phones) */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleFolder('descriptions')}
            className="w-full flex items-center gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors text-left"
          >
            <i className={`ph-bold ${openFolders.descriptions ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
            <span className="font-bold text-xs text-[#f2e0b6] truncate">Descripciones</span>
            <span className="text-[10px] text-[#a08060]">({moduleDescriptions.length})</span>
          </button>
          {openFolders.descriptions && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2">
              {moduleDescriptions.length === 0 ? (
                <p className="text-[10px] text-[#8b6914] italic px-1">
                  {activeSessionResourceIds
                    ? 'Sin descripciones asignadas a esta sesión.'
                    : 'Crea Descripciones en Módulos > Recursos para abrirlas y compartirlas desde aquí.'}
                </p>
              ) : (
                moduleDescriptions.map(desc => (
                  <button
                    key={desc.id}
                    type="button"
                    onClick={() => onOpenDescription?.(desc)}
                    className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#22160c] hover:bg-[#3d2512] border border-[#1a3a6b]/45 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#f2e0b6] truncate flex items-center gap-1.5">
                        <i className="ph-bold ph-scroll text-[#60a5fa] text-xs flex-shrink-0"></i>
                        <span className="truncate">{desc.title || 'Descripción'}</span>
                      </div>
                      {desc.subtype && SUBTYPE_LABELS[desc.subtype] && (
                        <div className="text-[9px] text-[#a08060] pl-4">{SUBTYPE_LABELS[desc.subtype]}</div>
                      )}
                    </div>
                    <span className="text-[9.5px] font-bold text-[#93c5fd] flex-shrink-0">Ver</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Folder 6: Area of Effects (AoE) */}
        <div className="rounded-xl border border-[#8b6914]/35 bg-[#1a1109]/90 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleFolder('aoe')}
            className="w-full flex items-center gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/60 transition-colors text-left"
          >
            <i className={`ph-bold ${openFolders.aoe ? 'ph-folder-open' : 'ph-folder'} text-[#eab308] text-base`}></i>
            <span className="font-bold text-xs text-[#f2e0b6] truncate">Áreas de Efecto (AoE)</span>
            <span className="text-[10px] text-[#a08060]">({AREA_TOOLS.length})</span>
          </button>
          {openFolders.aoe && (
            <div className="px-2 pb-2 grid grid-cols-2 gap-1.5 border-t border-[#8b6914]/20 pt-2">
              {AREA_TOOLS.map(a => {
                const active = activeTool === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onSelectAreaTool?.(active ? 'select' : a.id)}
                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-[#d4a84b] border-[#f2d08b] text-[#1a0e05]'
                        : 'bg-[#22160c] border-[#8b6914]/35 text-[#f2e0b6] hover:bg-[#3d2512]'
                    }`}
                  >
                    <i className={`ph-bold ${a.icon} text-xs`}></i>
                    <span className="truncate">{a.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

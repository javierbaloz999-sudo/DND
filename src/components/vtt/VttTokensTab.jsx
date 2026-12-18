import { useState, useMemo } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { AREA_TOOLS } from '../TacticalOverlaysSvg.jsx';
import { formatCoinsSummary } from '../../hooks/usePartyTreasury.js';
import { getUnifiedCreatureItems } from '../../utils/merchantInventory.js';

const MODULES_STORAGE_KEY = 'dndTracker_Modules';
const ACTIVE_MODULE_KEY = 'dndTracker_ActiveModuleId';

function loadActiveModuleResources() {
  try {
    const raw = localStorage.getItem(MODULES_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list) || list.length === 0) return { encounters: [], descriptions: [] };
    const activeId = localStorage.getItem(ACTIVE_MODULE_KEY);
    const mod =
      (activeId && list.find(m => m.id === activeId)) ||
      list.find(m => (m.players || []).length > 0 || (m.resources || []).length > 0) ||
      list[0];
    const resources = mod?.resources || [];
    return {
      encounters: resources.filter(r => r.type === 'encounter'),
      descriptions: resources.filter(r => r.type === 'description'),
    };
  } catch {
    return { encounters: [], descriptions: [] };
  }
}

const SUBTYPE_LABELS = {
  place: 'Lugar',
  item: 'Objeto',
  trap: 'Trampa',
  document: 'Pista',
  other: 'Otro',
};

const ROLE_FOLDERS = [
  {
    key: 'player',
    label: 'PJ',
    subtitle: 'Jugadores',
    icon: 'ph-shield-star',
    accentBorder: 'border-l-[#38bdf8]',
    iconCls: 'text-[#38bdf8]',
    badgeCls: 'bg-[#0c4a6e]/60 text-[#bae6fd] border-[#38bdf8]/35',
    btnCls: 'bg-[#1a3a6b] hover:bg-[#234d8c] text-[#e0f2fe]',
    fallbackCls: 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]',
  },
  {
    key: 'enemy',
    label: 'Enemigos',
    subtitle: 'Hostiles',
    icon: 'ph-skull',
    accentBorder: 'border-l-[#ef4444]',
    iconCls: 'text-[#f87171]',
    badgeCls: 'bg-[#7f1d1d]/55 text-[#fecaca] border-[#ef4444]/35',
    btnCls: 'bg-[#7a1c1c] hover:bg-[#991b1b] text-[#fecaca]',
    fallbackCls: 'bg-[#7f1d1d] border-[#ef4444] text-[#fee2e2]',
  },
  {
    key: 'neutral',
    label: 'PNJ',
    subtitle: 'Aliados / Neutrales',
    icon: 'ph-person-simple',
    accentBorder: 'border-l-[#4ade80]',
    iconCls: 'text-[#4ade80]',
    badgeCls: 'bg-[#14532d]/55 text-[#bbf7d0] border-[#4ade80]/35',
    btnCls: 'bg-[#1a5c2a] hover:bg-[#1f6e33] text-[#dcfce7]',
    fallbackCls: 'bg-[#14532d] border-[#4ade80] text-[#dcfce7]',
  },
  {
    key: 'boss',
    label: 'Jefes',
    subtitle: 'Bosses',
    icon: 'ph-crown-simple',
    accentBorder: 'border-l-[#c084fc]',
    iconCls: 'text-[#c084fc]',
    badgeCls: 'bg-[#4c1d95]/55 text-[#e9d5ff] border-[#c084fc]/35',
    btnCls: 'bg-[#4c1d95] hover:bg-[#6b21a8] text-[#f3e8ff]',
    fallbackCls: 'bg-[#4c1d95] border-[#c084fc] text-[#f3e8ff]',
  },
];

export default function VttTokensTab({
  creatures = [],
  placements = {},
  activeCreatureId = null,
  selectedCreatureId = null,
  activeTool = 'select',
  activeSessionResourceIds = null,
  activeSceneBlock = null,
  activeBlockCreatureIds = null,
  moduleResources = null,
  onPlaceCreature,
  onPlaceMany,
  onSelectPlaced,
  onToggleHide,
  onRemovePlacement,
  onRemoveCreature,
  onDeployModuleEncounter,
  onOpenDescription,
  onSelectAreaTool,
  onStartCombatFromMap = null,
  onSwitchToLegacyView,
}) {
  const [search, setSearch] = useState('');
  const [filterOnlyBlock, setFilterOnlyBlock] = useState(true);
  const [openFolders, setOpenFolders] = useState({
    player: true,
    enemy: true,
    neutral: true,
    boss: true,
    encounters: false,
    descriptions: true,
    items: false,
    aoe: false,
  });

  const moduleData = useMemo(() => {
    if (Array.isArray(moduleResources)) {
      return {
        encounters: moduleResources.filter(r => r.type === 'encounter'),
        descriptions: moduleResources.filter(r => r.type === 'description'),
        items: moduleResources.filter(r => r.type === 'item'),
      };
    }
    const loaded = loadActiveModuleResources();
    return { ...loaded, items: [] };
  }, [moduleResources]);
  const toggleFolder = (key) => setOpenFolders(prev => ({ ...prev, [key]: !prev[key] }));

  const q = search.trim().toLowerCase();
  const hasBlockCreatureFilter = Boolean(
    activeSceneBlock && filterOnlyBlock && activeBlockCreatureIds && activeBlockCreatureIds.size > 0
  );

  const creaturesByRole = useMemo(() => {
    const groups = { player: [], enemy: [], neutral: [], boss: [] };
    creatures.forEach(c => {
      if (q && !(c.name || '').toLowerCase().includes(q)) return;
      const roleKey = groups[c.type] ? c.type : 'enemy';
      if (roleKey !== 'player' && hasBlockCreatureFilter && !activeBlockCreatureIds.has(c.id)) return;
      groups[roleKey].push(c);
    });
    return groups;
  }, [creatures, q, hasBlockCreatureFilter, activeBlockCreatureIds]);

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

  const moduleItems = useMemo(
    () => (moduleData.items || []).filter(r =>
      (!activeSessionResourceIds || activeSessionResourceIds.has(r.id)) &&
      (!q || (r.title || '').toLowerCase().includes(q) || (r.itemCategory || '').toLowerCase().includes(q))
    ),
    [moduleData.items, activeSessionResourceIds, q]
  );

  const renderCreatureRow = (c, fallbackCls) => {
    const entry = placements[c.id];
    const isPlaced = Boolean(entry);
    const isActive = c.id === activeCreatureId;
    const isSelected = c.id === selectedCreatureId;
    const isDead = (c.currentHp ?? 1) <= 0;
    const initials = String(c.name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(p => p[0])
      .join('')
      .toUpperCase();

    return (
      <div
        key={c.id}
        onClick={() => (isPlaced ? onSelectPlaced?.(c.id) : onPlaceCreature?.(c.id))}
        className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border cursor-pointer transition-all ${
          isSelected
            ? 'bg-[#3d2512] border-[#d4a84b] shadow-sm'
            : isPlaced
            ? 'bg-[#24180d] border-[#8b6914]/45 hover:border-[#d4a84b]/70'
            : 'bg-[#150e08]/90 border-[#8b6914]/20 hover:bg-[#22160c] hover:border-[#8b6914]/40'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {c.token ? (
            <TokenAvatar
              token={c.token}
              tokenFrame={c.tokenFrame}
              tokenMode={c.tokenMode}
              creatureType={c.type}
              name={c.name}
              size="sm"
              isTurn={isActive}
              isDead={isDead}
            />
          ) : (
            <div
              className={`w-8 h-8 rounded-full border-2 flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${fallbackCls} ${isDead ? 'grayscale opacity-60' : ''}`}
            >
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-[#f2e0b6] truncate flex items-center gap-1">
              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] animate-pulse flex-shrink-0" />}
              <span className={`truncate ${isDead ? 'line-through opacity-60' : ''}`}>{c.name}</span>
            </div>
            <div className="text-[9.5px] text-[#a08060] flex items-center gap-2 mt-0.5">
              <span className="inline-flex items-center gap-0.5">
                <i className="ph-bold ph-heart text-[#4ade80] text-[9px]"></i>
                {c.currentHp}/{c.maxHp}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <i className="ph-bold ph-shield text-[#d4a84b] text-[9px]"></i>
                {c.ac}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
          {/* Quick Purse (PJs only) */}
          {c.type === 'player' && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', { detail: { creatureId: c.id, tab: 'purse' } }))}
              title={`Monedero de ${c.name} (${formatCoinsSummary(c)})`}
              className="p-1 rounded text-xs text-[#f5d07a] hover:bg-[#3d2512] transition-colors"
            >
              <i className="ph-fill ph-coins"></i>
            </button>
          )}

          {/* Quick Backpack (PJs: bag editor; NPCs: direct BG3 shop/buy view) */}
          {(() => {
            const itemCount = getUnifiedCreatureItems(c).length;
            const isNpc = c.type !== 'player';
            return (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent(isNpc ? 'dnd-open-merchant-shop' : 'dnd-open-vtt-inventory', {
                      detail: isNpc ? { creatureId: c.id } : { creatureId: c.id, tab: 'bag' },
                    })
                  )
                }
                title={
                  isNpc
                    ? `Ver mochila / comprar de ${c.name} (${itemCount} ${itemCount === 1 ? 'objeto' : 'objetos'})`
                    : `Mochila de ${c.name} (${itemCount} ${itemCount === 1 ? 'objeto' : 'objetos'})`
                }
                className={`relative p-1 rounded text-xs transition-colors ${
                  c.isMerchant
                    ? 'text-[#fde68a] hover:bg-[#3d2512]'
                    : 'text-[#c9a96e] hover:text-[#f2e0b6] hover:bg-[#3d2512]'
                }`}
              >
                <i className={`ph-fill ${isNpc && c.isMerchant ? 'ph-storefront' : 'ph-backpack'}`}></i>
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-[#2c1a0e] border border-[#c9a227]/70 text-[8px] font-bold text-[#f5d07a] flex items-center justify-center leading-none">
                    {itemCount}
                  </span>
                )}
              </button>
            );
          })()}

          {isPlaced ? (
            <>
              <button
                type="button"
                onClick={() => onToggleHide?.(c.id)}
                title={entry.hidden ? 'Mostrar a jugadores' : 'Ocultar a jugadores'}
                className={`p-1 rounded text-xs transition-colors ${
                  entry.hidden
                    ? 'bg-[#7a1c1c]/45 text-[#fca5a5]'
                    : 'text-[#a08060] hover:text-[#f2e0b6] hover:bg-[#3d2512]'
                }`}
              >
                <i className={`ph-bold ${entry.hidden ? 'ph-eye-slash' : 'ph-eye'}`}></i>
              </button>
              <button
                type="button"
                onClick={() => onRemovePlacement?.(c.id)}
                title={c.type === 'player' ? 'Quitar peana del mapa' : 'Quitar del mapa y del combate'}
                className="p-1 rounded text-xs text-[#a08060] hover:text-[#ef4444] hover:bg-[#7a1c1c]/25 transition-colors"
              >
                <i className="ph-bold ph-x"></i>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onPlaceCreature?.(c.id)}
                title="Colocar en el mapa"
                className="px-2 py-0.5 rounded-md bg-[#d4a84b]/20 hover:bg-[#d4a84b] text-[#f2d08b] hover:text-[#1a0e05] text-[10px] font-bold transition-colors"
              >
                + Mapa
              </button>
              {c.type !== 'player' && onRemoveCreature && (
                <button
                  type="button"
                  onClick={() => onRemoveCreature(c.id)}
                  title="Quitar del combate"
                  className="p-1 rounded text-xs text-[#a08060] hover:text-[#ef4444] hover:bg-[#7a1c1c]/25 transition-colors"
                >
                  <i className="ph-bold ph-trash"></i>
                </button>
              )}
            </>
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
        <div className="flex items-center gap-1">
          {creatures.some(c => c.type !== 'player' && !c.token) && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('dnd-auto-assign-tokens'))}
              title="Asignar automáticamente peanas de la galería a todos los enemigos y PNJs sin imagen"
              className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/60 text-[#f5d07a] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              <i className="ph-bold ph-sparkle text-xs"></i>
              <span>Auto-peanas</span>
            </button>
          )}
          {onStartCombatFromMap && creatures.length > 0 && (
            <button
              type="button"
              onClick={onStartCombatFromMap}
              title="Iniciar Combate con las peanas del mapa y tirar iniciativa (1d20 + DES) a todos excepto PJs"
              className="px-2 py-0.5 rounded bg-[#7a1c1c] hover:bg-[#5c1010] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap shadow-sm"
            >
              <i className="ph-bold ph-swords text-xs"></i>
              <span>Iniciar Combate</span>
            </button>
          )}
          {onSwitchToLegacyView && (
            <button
              type="button"
              onClick={onSwitchToLegacyView}
              className="text-[10px] font-bold text-[#c9a96e] hover:text-[#f2e0b6] bg-[#2c1a0e] border border-[#8b6914]/40 px-2 py-0.5 rounded transition-colors"
              title="Cambiar a vista de encuentro y vinculación de grupos"
            >
              Grupos
            </button>
          )}
        </div>
      </div>

      {/* Active modular block indicator */}
      {activeSceneBlock && (
        <div className="px-2.5 py-1.5 border-b border-[#8b6914]/30 bg-[#2a1c10] flex items-center justify-between gap-2 flex-shrink-0">
          <div className="min-w-0 flex items-center gap-1.5">
            <i className="ph-bold ph-squares-four text-[#d4a84b] text-xs flex-shrink-0"></i>
            <span className="text-[10.5px] font-bold text-[#f2e0b6] truncate" title={activeSceneBlock.title || 'Bloque activo'}>
              {activeSceneBlock.title || 'Bloque activo'}
            </span>
          </div>
          {activeBlockCreatureIds && activeBlockCreatureIds.size > 0 && (
            <button
              type="button"
              onClick={() => setFilterOnlyBlock(v => !v)}
              className={`text-[9.5px] font-bold px-2 py-0.5 rounded border transition-colors flex-shrink-0 ${
                filterOnlyBlock
                  ? 'bg-[#d4a84b] text-[#1a0e05] border-[#d4a84b]'
                  : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/40 hover:text-white'
              }`}
              title="Alternar entre solo personajes de este bloque o todos los personajes"
            >
              {filterOnlyBlock ? 'Solo bloque' : 'Todos'}
            </button>
          )}
        </div>
      )}

      {/* Search */}
      <div className="p-2.5 border-b border-[#8b6914]/20 flex-shrink-0">
        <div className="relative">
          <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar tokens, encuentros..."
            className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
          />
        </div>
      </div>

      {/* Role folders + Module folders */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {/* 4 Role Folders: PJ, Enemigos, PNJ, Jefes */}
        {ROLE_FOLDERS.map(folder => {
          const list = creaturesByRole[folder.key] || [];
          const placedCount = list.filter(c => Boolean(placements[c.id])).length;
          const unplacedIds = list.filter(c => !placements[c.id]).map(c => c.id);
          const isOpen = Boolean(openFolders[folder.key]);

          return (
            <div
              key={folder.key}
              className={`rounded-xl border border-[#8b6914]/35 border-l-4 ${folder.accentBorder} bg-[#1c130b]/95 overflow-hidden shadow-sm`}
            >
              <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors">
                <button
                  type="button"
                  onClick={() => toggleFolder(folder.key)}
                  className="flex items-center gap-2 flex-1 text-left min-w-0"
                >
                  <i className={`ph-bold ${folder.icon} ${folder.iconCls} text-sm flex-shrink-0`}></i>
                  <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">{folder.label}</span>
                  <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${folder.badgeCls}`}>
                    {placedCount}/{list.length}
                  </span>
                </button>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {unplacedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPlaceMany?.(unplacedIds)}
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md transition-colors ${folder.btnCls}`}
                      title={`Colocar todos los ${folder.label} en el mapa`}
                    >
                      + Todos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleFolder(folder.key)}
                    className="p-0.5 text-[#a08060] hover:text-[#f2e0b6]"
                  >
                    <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
                  {list.length === 0 ? (
                    <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                      Sin {folder.label.toLowerCase()} registrados.
                    </p>
                  ) : (
                    list.map(c => renderCreatureRow(c, folder.fallbackCls))
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Divider for Module Resources */}
        <div className="pt-1 pb-0.5 px-1 text-[9px] uppercase font-bold tracking-wider text-[#8b6914]">
          Recursos de la sesión / módulo
        </div>

        {/* Folder: Module Encounters */}
        <div className="rounded-xl border border-[#8b6914]/35 border-l-4 border-l-[#d4a84b] bg-[#1c130b]/95 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => toggleFolder('encounters')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <i className="ph-bold ph-swords text-[#d4a84b] text-sm"></i>
              <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Encuentros</span>
              <span className="text-[9px] font-bold px-1.5 rounded-full bg-[#8b6914]/25 text-[#f2d08b]">
                {moduleEncounters.length}
              </span>
            </div>
            <i className={`ph-bold ${openFolders.encounters ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#a08060]`}></i>
          </button>
          {openFolders.encounters && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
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

        {/* Folder: Module Descriptions */}
        <div className="rounded-xl border border-[#8b6914]/35 border-l-4 border-l-[#60a5fa] bg-[#1c130b]/95 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => toggleFolder('descriptions')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <i className="ph-bold ph-scroll text-[#60a5fa] text-sm"></i>
              <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Descripciones</span>
              <span className="text-[9px] font-bold px-1.5 rounded-full bg-[#1a3a6b]/45 text-[#93c5fd]">
                {moduleDescriptions.length}
              </span>
            </div>
            <i className={`ph-bold ${openFolders.descriptions ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#a08060]`}></i>
          </button>
          {openFolders.descriptions && (
            <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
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

        {/* Folder: Objetos / Menú / Tienda */}
        {(moduleItems.length > 0 || activeSceneBlock) && (
          <div className="rounded-xl border border-[#8b6914]/35 border-l-4 border-l-[#d4a84b] bg-[#1c130b]/95 overflow-hidden shadow-sm">
            <button
              type="button"
              onClick={() => toggleFolder('items')}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <i className="ph-bold ph-backpack text-[#d4a84b] text-sm"></i>
                <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Objetos / Menú</span>
                <span className="text-[9px] font-bold px-1.5 rounded-full bg-[#8b6914]/25 text-[#f2d08b]">
                  {moduleItems.length}
                </span>
              </div>
              <i className={`ph-bold ${openFolders.items ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#a08060]`}></i>
            </button>
            {openFolders.items && (
              <div className="px-2 pb-2 space-y-1 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
                {moduleItems.length === 0 ? (
                  <p className="text-[10px] text-[#8b6914] italic px-1">
                    Sin objetos o ítems asignados a este bloque.
                  </p>
                ) : (
                  moduleItems.map(it => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => onOpenDescription?.(it)}
                      className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[#22160c] hover:bg-[#3d2512] border border-[#8b6914]/35 transition-colors"
                    >
                      <span className="text-[11px] font-bold text-[#f2e0b6] truncate">{it.title || 'Objeto'}</span>
                      {it.price && (
                        <span className="text-[10px] font-bold text-[#d4a84b] flex-shrink-0">{it.price}</span>
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Folder: Area of Effects (AoE) */}
        <div className="rounded-xl border border-[#8b6914]/35 border-l-4 border-l-[#f59e0b] bg-[#1c130b]/95 overflow-hidden shadow-sm">
          <button
            type="button"
            onClick={() => toggleFolder('aoe')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <i className="ph-bold ph-fire text-[#f59e0b] text-sm"></i>
              <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Áreas de Efecto (AoE)</span>
              <span className="text-[9px] font-bold px-1.5 rounded-full bg-[#8b6914]/25 text-[#f2d08b]">
                {AREA_TOOLS.length}
              </span>
            </div>
            <i className={`ph-bold ${openFolders.aoe ? 'ph-caret-up' : 'ph-caret-down'} text-xs text-[#a08060]`}></i>
          </button>
          {openFolders.aoe && (
            <div className="px-2 pb-2 grid grid-cols-2 gap-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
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

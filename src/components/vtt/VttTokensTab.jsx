import { useState, useMemo } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';
import { AREA_TOOLS } from '../TacticalOverlaysSvg.jsx';
import { formatCoinsSummary } from '../../hooks/usePartyTreasury.js';
import { getUnifiedCreatureItems } from '../../utils/merchantInventory.js';
import { FACTION_COLORS } from '../../utils/factions.js';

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
  factions = [],
  onAddFaction = null,
  onRemoveFaction = null,
  onSetCreatureFaction = null,
  onToggleBlockCreature = null,
}) {
  const [search, setSearch] = useState('');
  const [filterOnlyBlock, setFilterOnlyBlock] = useState(true);
  const [groupMode, setGroupMode] = useState('role'); // 'role' | 'faction'
  const [showFactionCreator, setShowFactionCreator] = useState(false);
  const [newFactionName, setNewFactionName] = useState('');
  const [newFactionColor, setNewFactionColor] = useState(FACTION_COLORS[0].hex);
  const [factionPickerForId, setFactionPickerForId] = useState(null);
  const [openFolders, setOpenFolders] = useState({
    player: true,
    enemy: true,
    neutral: true,
    boss: true,
    unassigned: true,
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

  const factionMap = useMemo(() => {
    const m = new Map();
    (factions || []).forEach(f => m.set(f.id, f));
    return m;
  }, [factions]);

  const creaturesByFaction = useMemo(() => {
    const playersList = [];
    const byFac = new Map();
    (factions || []).forEach(f => byFac.set(f.id, []));
    const unassigned = [];

    creatures.forEach(c => {
      if (q && !(c.name || '').toLowerCase().includes(q)) return;
      if (c.type === 'player') {
        if (c.factionId && byFac.has(c.factionId)) {
          byFac.get(c.factionId).push(c);
        } else {
          playersList.push(c);
        }
        return;
      }
      if (hasBlockCreatureFilter && !activeBlockCreatureIds.has(c.id)) return;
      if (c.factionId && byFac.has(c.factionId)) {
        byFac.get(c.factionId).push(c);
      } else {
        unassigned.push(c);
      }
    });

    return { playersList, byFac, unassigned };
  }, [creatures, factions, q, hasBlockCreatureFilter, activeBlockCreatureIds]);

  const handleCreateFaction = (e) => {
    e.preventDefault();
    if (!newFactionName.trim() || !onAddFaction) return;
    const created = onAddFaction({ name: newFactionName.trim(), color: newFactionColor });
    if (created) {
      setOpenFolders(prev => ({ ...prev, [`fac_${created.id}`]: true }));
      setGroupMode('faction');
      setNewFactionName('');
      setShowFactionCreator(false);
    }
  };

  const renderCreatureRow = (c, fallbackCls) => {
    const entry = placements[c.id];
    const isPlaced = Boolean(entry);
    const isActive = c.id === activeCreatureId;
    const isSelected = c.id === selectedCreatureId;
    const isDead = (c.currentHp ?? 1) <= 0;
    const faction = c.factionId ? factionMap.get(c.factionId) || null : null;
    const inActiveBlock = Boolean(activeBlockCreatureIds?.has(c.id));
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
              {faction && (
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: faction.color }}
                  title={`Facción: ${faction.name}`}
                />
              )}
              <span className={`truncate ${isDead ? 'line-through opacity-60' : ''}`}>{c.name}</span>
            </div>
            <div className="text-[9.5px] text-[#a08060] flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="inline-flex items-center gap-0.5">
                <i className="ph-bold ph-heart text-[#4ade80] text-[9px]"></i>
                {c.currentHp}/{c.maxHp}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <i className="ph-bold ph-shield text-[#d4a84b] text-[9px]"></i>
                {c.ac}
              </span>
              {faction && groupMode === 'role' && (
                <span
                  className="text-[8.5px] font-bold px-1.5 py-0.2 rounded-full truncate max-w-[90px]"
                  style={{
                    backgroundColor: `${faction.color}28`,
                    color: '#f2e0b6',
                    border: `1px solid ${faction.color}80`,
                  }}
                >
                  {faction.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0 relative" onClick={e => e.stopPropagation()}>
          {/* Faction quick assign (PJs and NPCs when factions exist) */}
          {onSetCreatureFaction && factions.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setFactionPickerForId(prev => (prev === c.id ? null : c.id))}
                title={faction ? `Facción: ${faction.name} (clic para cambiar)` : 'Asignar facción'}
                className="p-1 rounded text-xs hover:bg-[#3d2512] transition-colors"
                style={{ color: faction ? faction.color : '#8b6914' }}
              >
                <i className={`${faction ? 'ph-fill' : 'ph-bold'} ph-flag-banner`}></i>
              </button>
              {factionPickerForId === c.id && (
                <div className="absolute right-0 top-full mt-1 z-50 w-40 rounded-lg bg-[#1c120a] border border-[#d4a84b]/55 shadow-2xl p-1.5 space-y-1">
                  <div className="text-[9px] uppercase font-bold text-[#a08060] px-1">Facción</div>
                  {factions.map(f => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onSetCreatureFaction(c.id, f.id);
                        setFactionPickerForId(null);
                      }}
                      className={`w-full flex items-center gap-1.5 px-1.5 py-1 rounded text-[10.5px] font-bold text-left transition-colors ${
                        c.factionId === f.id
                          ? 'bg-[#3d2512] text-[#f2e0b6]'
                          : 'text-[#d8c39e] hover:bg-[#2c1a0e]'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: f.color }} />
                      <span className="truncate flex-1">{f.name}</span>
                      {c.factionId === f.id && <i className="ph-bold ph-check text-[10px] text-[#4ade80]"></i>}
                    </button>
                  ))}
                  {c.factionId && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetCreatureFaction(c.id, null);
                        setFactionPickerForId(null);
                      }}
                      className="w-full px-1.5 py-1 rounded text-[10px] font-bold text-left text-[#a08060] hover:bg-[#2c1a0e] hover:text-[#fca5a5] border-t border-[#8b6914]/25 mt-0.5 pt-1"
                    >
                      Quitar facción
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Quick link/unlink to active session block */}
          {c.type !== 'player' && activeSceneBlock && onToggleBlockCreature && (
            <button
              type="button"
              onClick={() => onToggleBlockCreature(c.id)}
              title={
                inActiveBlock
                  ? `Vinculado al bloque "${activeSceneBlock.title || 'actual'}" — clic para desvincular`
                  : `Vincular al bloque "${activeSceneBlock.title || 'actual'}"`
              }
              className={`p-1 rounded text-xs transition-colors ${
                inActiveBlock
                  ? 'text-[#f2c96d] hover:bg-[#3d2512]'
                  : 'text-[#7a5d3b] hover:text-[#f2e0b6] hover:bg-[#3d2512]'
              }`}
            >
              <i className={`${inActiveBlock ? 'ph-fill' : 'ph-bold'} ph-bookmark-simple`}></i>
            </button>
          )}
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
                title={
                  c.type === 'player'
                    ? 'Quitar peana del mapa'
                    : c.type === 'neutral'
                    ? 'Quitar del mapa (conserva ficha, inventario y tienda)'
                    : 'Quitar del mapa'
                }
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
                  onClick={() => {
                    if (c.type === 'neutral') {
                      if (!window.confirm(`¿Eliminar permanentemente al PNJ "${c.name}" y su inventario?`)) return;
                    }
                    onRemoveCreature(c.id);
                  }}
                  title={c.type === 'neutral' ? 'Eliminar PNJ permanentemente' : 'Quitar del combate'}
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
      <div className="px-3 py-2 border-b border-[#8b6914]/30 space-y-1.5 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <i className="ph-bold ph-user-circle text-[#d4a84b] text-sm flex-shrink-0"></i>
            <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Tokens</span>
          </div>
          {onSwitchToLegacyView && (
            <button
              type="button"
              onClick={onSwitchToLegacyView}
              className="text-[10px] font-bold text-[#c9a96e] hover:text-[#f2e0b6] bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 px-2 py-0.5 rounded transition-colors flex-shrink-0"
              title="Cambiar a vista de encuentro y vinculación de grupos"
            >
              Grupos
            </button>
          )}
        </div>

        {(creatures.some(c => c.type !== 'player' && !c.token) || (onStartCombatFromMap && creatures.length > 0)) && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {creatures.some(c => c.type !== 'player' && !c.token) && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('dnd-auto-assign-tokens'))}
                title="Asignar automáticamente peanas de la galería a todos los enemigos y PNJs sin imagen"
                className="flex-1 min-w-[110px] justify-center px-2 py-1 rounded-md bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/60 text-[#f5d07a] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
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
                className="flex-1 min-w-[110px] justify-center px-2 py-1 rounded-md bg-[#7a1c1c] hover:bg-[#5c1010] border border-[#d4a84b]/60 text-[#f2e0b6] text-[10px] font-bold transition-colors flex items-center gap-1 whitespace-nowrap shadow-sm"
              >
                <i className="ph-bold ph-swords text-xs"></i>
                <span>Iniciar Combate</span>
              </button>
            )}
          </div>
        )}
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

      {/* Search + Role/Faction toggle */}
      <div className="p-2.5 border-b border-[#8b6914]/20 flex-shrink-0 space-y-2">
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

        <div className="flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center bg-[#150e08] border border-[#8b6914]/35 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setGroupMode('role')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                groupMode === 'role'
                  ? 'bg-[#d4a84b] text-[#1a0e05]'
                  : 'text-[#c9a96e] hover:text-[#f2e0b6]'
              }`}
            >
              Por Rol
            </button>
            <button
              type="button"
              onClick={() => setGroupMode('faction')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors inline-flex items-center gap-1 ${
                groupMode === 'faction'
                  ? 'bg-[#d4a84b] text-[#1a0e05]'
                  : 'text-[#c9a96e] hover:text-[#f2e0b6]'
              }`}
            >
              <i className="ph-bold ph-flag-banner text-[10px]"></i>
              <span>Facciones{factions.length > 0 ? ` (${factions.length})` : ''}</span>
            </button>
          </div>

          {onAddFaction && (
            <button
              type="button"
              onClick={() => setShowFactionCreator(v => !v)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2d08b] transition-colors inline-flex items-center gap-1"
              title="Crear una nueva facción con color propio"
            >
              <i className={`ph-bold ${showFactionCreator ? 'ph-x' : 'ph-plus'} text-[10px]`}></i>
              <span>Facción</span>
            </button>
          )}
        </div>

        {showFactionCreator && onAddFaction && (
          <form onSubmit={handleCreateFaction} className="p-2 rounded-lg bg-[#1c120a] border border-[#d4a84b]/45 space-y-2">
            <input
              type="text"
              value={newFactionName}
              onChange={e => setNewFactionName(e.target.value)}
              placeholder="Ej. Culto de la Ceniza, Guardia..."
              className="w-full bg-[#2a1c10] border border-[#8b6914]/45 rounded-md px-2 py-1 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
              autoFocus
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                {FACTION_COLORS.map(col => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setNewFactionColor(col.hex)}
                    title={col.label}
                    className={`w-4 h-4 rounded-full transition-transform ${
                      newFactionColor === col.hex ? 'ring-2 ring-white scale-110' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: col.hex }}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!newFactionName.trim()}
                className="px-2.5 py-1 rounded-md bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-white text-[10px] font-bold flex-shrink-0"
              >
                Crear
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Role folders OR Faction folders + Module folders */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {groupMode === 'role' ? (
          ROLE_FOLDERS.map(folder => {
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
          })
        ) : (
          <>
            {(() => {
              const folder = ROLE_FOLDERS[0];
              const list = creaturesByFaction.playersList;
              const placedCount = list.filter(c => Boolean(placements[c.id])).length;
              const unplacedIds = list.filter(c => !placements[c.id]).map(c => c.id);
              const isOpen = Boolean(openFolders.player);
              return (
                <div className={`rounded-xl border border-[#8b6914]/35 border-l-4 ${folder.accentBorder} bg-[#1c130b]/95 overflow-hidden shadow-sm`}>
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors">
                    <button type="button" onClick={() => toggleFolder('player')} className="flex items-center gap-2 flex-1 text-left min-w-0">
                      <i className={`ph-bold ${folder.icon} ${folder.iconCls} text-sm flex-shrink-0`}></i>
                      <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">Grupo (PJ)</span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${folder.badgeCls}`}>{placedCount}/{list.length}</span>
                    </button>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {unplacedIds.length > 0 && (
                        <button type="button" onClick={() => onPlaceMany?.(unplacedIds)} className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md transition-colors ${folder.btnCls}`}>
                          + Todos
                        </button>
                      )}
                      <button type="button" onClick={() => toggleFolder('player')} className="p-0.5 text-[#a08060] hover:text-[#f2e0b6]">
                        <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
                      {list.length === 0 ? (
                        <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">Sin PJs registrados.</p>
                      ) : list.map(c => renderCreatureRow(c, folder.fallbackCls))}
                    </div>
                  )}
                </div>
              );
            })()}

            {factions.length === 0 && (
              <div className="rounded-xl border border-dashed border-[#8b6914]/45 bg-[#1c130b]/60 p-3 text-center space-y-1.5">
                <p className="text-[11px] text-[#d8c39e]">Aún no tienes facciones creadas.</p>
                <p className="text-[10px] text-[#a08060]">
                  Pulsa <strong>+ Facción</strong> arriba para crear bandos con color propio (sus peanas mostrarán ese anillo en el mapa).
                </p>
              </div>
            )}

            {factions.map(fac => {
              const key = `fac_${fac.id}`;
              const list = creaturesByFaction.byFac.get(fac.id) || [];
              const placedCount = list.filter(c => Boolean(placements[c.id])).length;
              const unplacedIds = list.filter(c => !placements[c.id]).map(c => c.id);
              const isOpen = openFolders[key] !== false;

              return (
                <div
                  key={fac.id}
                  className="rounded-xl border border-[#8b6914]/35 border-l-4 bg-[#1c130b]/95 overflow-hidden shadow-sm"
                  style={{ borderLeftColor: fac.color }}
                >
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors">
                    <button type="button" onClick={() => toggleFolder(key)} className="flex items-center gap-2 flex-1 text-left min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: fac.color }} />
                      <span className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">{fac.name}</span>
                      <span
                        className="text-[9px] font-bold px-1.5 py-0.2 rounded-full"
                        style={{ backgroundColor: `${fac.color}28`, color: '#f2e0b6', border: `1px solid ${fac.color}70` }}
                      >
                        {placedCount}/{list.length}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {unplacedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPlaceMany?.(unplacedIds)}
                          className="text-[9.5px] font-bold px-2 py-0.5 rounded-md text-white transition-opacity hover:opacity-90"
                          style={{ backgroundColor: fac.color }}
                          title={`Colocar toda la facción "${fac.name}" en el mapa`}
                        >
                          + Todos
                        </button>
                      )}
                      {onRemoveFaction && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Eliminar la facción "${fac.name}"? Sus criaturas pasarán a "Sin facción".`)) {
                              onRemoveFaction(fac.id);
                            }
                          }}
                          className="p-0.5 text-[#a08060] hover:text-[#ef4444]"
                          title="Eliminar facción"
                        >
                          <i className="ph-bold ph-trash text-[11px]"></i>
                        </button>
                      )}
                      <button type="button" onClick={() => toggleFolder(key)} className="p-0.5 text-[#a08060] hover:text-[#f2e0b6]">
                        <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                      </button>
                    </div>
                  </div>
                  {isOpen && (
                    <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
                      {list.length === 0 ? (
                        <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">
                          Sin criaturas en esta facción. Usa el icono de bandera en cualquier PNJ/enemigo para asignarlo aquí.
                        </p>
                      ) : (
                        list.map(c => renderCreatureRow(c, 'bg-[#2c1a0e] border-[#8b6914] text-[#f2e0b6]'))
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {(() => {
              const list = creaturesByFaction.unassigned;
              const placedCount = list.filter(c => Boolean(placements[c.id])).length;
              const isOpen = openFolders.unassigned !== false;
              return (
                <div className="rounded-xl border border-[#8b6914]/30 border-l-4 border-l-[#64748b] bg-[#1c130b]/90 overflow-hidden shadow-sm">
                  <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 hover:bg-[#2a1c10]/70 transition-colors">
                    <button type="button" onClick={() => toggleFolder('unassigned')} className="flex items-center gap-2 flex-1 text-left min-w-0">
                      <i className="ph-bold ph-users text-[#94a3b8] text-sm flex-shrink-0"></i>
                      <span className="font-cinzel font-bold text-xs text-[#d8c39e] truncate">Sin facción</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-slate-800/80 text-slate-300 border border-slate-500/40">
                        {placedCount}/{list.length}
                      </span>
                    </button>
                    <button type="button" onClick={() => toggleFolder('unassigned')} className="p-0.5 text-[#a08060] hover:text-[#f2e0b6]">
                      <i className={`ph-bold ${isOpen ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
                    </button>
                  </div>
                  {isOpen && (
                    <div className="px-2 pb-2 space-y-1.5 border-t border-[#8b6914]/20 pt-2 bg-[#140d07]/50">
                      {list.length === 0 ? (
                        <p className="text-[10px] text-[#8b6914] italic px-1 py-0.5">Todas las criaturas tienen facción asignada.</p>
                      ) : (
                        list.map(c => renderCreatureRow(c, 'bg-[#2c1a0e] border-[#8b6914] text-[#f2e0b6]'))
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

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

import { useState } from 'react';
import TokenAvatar from '../TokenAvatar.jsx';

export const HUB_MAP_STORAGE_KEY = 'dndTracker_TacticalHubMapId';
export const SCENE_TREE_STORAGE_KEY = 'dndTracker_TacticalSceneTree';
export const SCENE_META_STORAGE_KEY = 'dndTracker_TacticalSceneMeta';

export function loadSceneMeta() {
  try {
    const raw = localStorage.getItem(SCENE_META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSceneMeta(meta) {
  try {
    localStorage.setItem(SCENE_META_STORAGE_KEY, JSON.stringify(meta || {}));
  } catch {
    // ignore
  }
}

export function loadSceneTree() {
  try {
    const raw = localStorage.getItem(SCENE_TREE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSceneTree(tree) {
  try {
    localStorage.setItem(SCENE_TREE_STORAGE_KEY, JSON.stringify(tree || {}));
  } catch {
    // ignore
  }
}

/**
 * Checks whether setting `childId`'s parent to `candidateParentId` would introduce a cycle.
 */
export function wouldCreateCycle(sceneTree = {}, childId, candidateParentId) {
  if (!childId || !candidateParentId) return false;
  if (childId === candidateParentId) return true;
  const visited = new Set([childId]);
  let cur = candidateParentId;
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    cur = sceneTree[cur] || '';
  }
  return false;
}

/**
 * Auto-detects a clean parent->child tree from existing Portal pins across maps.
 */
export function autodetectSceneTreeFromPortals(allMaps = [], mapPinsStore = {}, preferredRootId = '') {
  const validIds = new Set((allMaps || []).map(m => m.id));
  const outCount = new Map();
  for (const m of allMaps || []) {
    const pins = (mapPinsStore[m.id] || []).filter(p => p?.kind === 'portal' && p.targetMapId && validIds.has(p.targetMapId) && p.targetMapId !== m.id);
    outCount.set(m.id, pins.length);
  }
  // Pick root order: preferredRootId first, then maps with the most outgoing portals
  const sorted = [...(allMaps || [])].sort((a, b) => {
    if (a.id === preferredRootId) return -1;
    if (b.id === preferredRootId) return 1;
    return (outCount.get(b.id) || 0) - (outCount.get(a.id) || 0);
  });

  const nextTree = {};
  const visited = new Set();
  for (const startMap of sorted) {
    if (visited.has(startMap.id)) continue;
    visited.add(startMap.id);
    const queue = [startMap.id];
    while (queue.length > 0) {
      const cur = queue.shift();
      const pins = mapPinsStore[cur] || [];
      for (const p of pins) {
        if (p?.kind === 'portal' && p.targetMapId && validIds.has(p.targetMapId) && !visited.has(p.targetMapId)) {
          visited.add(p.targetMapId);
          nextTree[p.targetMapId] = cur;
          queue.push(p.targetMapId);
        }
      }
    }
  }
  return nextTree;
}

export function loadHubMapId() {
  try {
    return localStorage.getItem(HUB_MAP_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveHubMapId(mapId) {
  try {
    if (!mapId) localStorage.removeItem(HUB_MAP_STORAGE_KEY);
    else localStorage.setItem(HUB_MAP_STORAGE_KEY, mapId);
  } catch {
    // ignore
  }
}

/**
 * Returns a map: playerId -> { mapId, mapTitle, x, y } for every player currently placed
 * on ANY map in boardsStore. If a player exists on multiple maps (e.g. legacy state),
 * prioritizes the activeMapId if present, otherwise the most recently matched non-hub scene.
 */
export function computePlayerLocations(players = [], boardsStore = {}, allMaps = [], activeMapId = null, hubMapId = '') {
  const mapTitleById = new Map((allMaps || []).map(m => [m.id, m.title || 'Escena']));
  const result = new Map();

  for (const pj of players || []) {
    const matches = [];
    for (const [mid, placements] of Object.entries(boardsStore || {})) {
      if (!placements || !placements[pj.id]) continue;
      if (!mapTitleById.has(mid)) continue;
      matches.push({
        mapId: mid,
        mapTitle: mapTitleById.get(mid),
        x: placements[pj.id].x ?? 0.5,
        y: placements[pj.id].y ?? 0.5,
      });
    }
    if (matches.length === 0) {
      result.set(pj.id, null);
    } else if (matches.length === 1) {
      result.set(pj.id, matches[0]);
    } else {
      // Prefer activeMapId, then non-hub sub-scenes, then first match
      const pick =
        matches.find(m => m.mapId === activeMapId)
        || matches.find(m => m.mapId !== hubMapId)
        || matches[0];
      result.set(pj.id, pick);
    }
  }
  return result;
}

/**
 * Returns the list of player creatures currently located inside `targetMapId`
 * (or optionally inside any sub-scene reachable from `targetMapId` without going back to `fromMapId`).
 */
export function getPlayersInPortalTarget(targetMapId, fromMapId, players = [], playerLocations = new Map(), mapPinsStore = {}) {
  if (!targetMapId) return [];
  // BFS downstream scenes reachable from targetMapId without stepping back into fromMapId
  const reachable = new Set([targetMapId]);
  const queue = [targetMapId];
  while (queue.length > 0) {
    const cur = queue.shift();
    const pins = mapPinsStore[cur] || [];
    for (const p of pins) {
      if (p?.kind === 'portal' && p.targetMapId && p.targetMapId !== fromMapId && !reachable.has(p.targetMapId)) {
        reachable.add(p.targetMapId);
        queue.push(p.targetMapId);
      }
    }
  }
  return (players || []).filter(pj => {
    const loc = playerLocations.get(pj.id);
    return loc && reachable.has(loc.mapId);
  });
}

/**
 * Computes a multi-level breadcrumb path down to `currentMapId`.
 * Uses the explicit `sceneTree` (childId -> parentId) first, falling back to `hubMapId` + portal links.
 */
export function computeSceneBreadcrumb(hubMapId, currentMapId, allMaps = [], mapPinsStore = {}, sceneTree = {}) {
  if (!currentMapId) return [];
  const mapById = new Map((allMaps || []).map(m => [m.id, m]));
  if (!mapById.has(currentMapId)) return [];

  // 1. Climb explicit sceneTree (e.g. Pueblo -> Castillo -> Main Hall)
  if (sceneTree && sceneTree[currentMapId] && mapById.has(sceneTree[currentMapId])) {
    const chain = [];
    const seen = new Set();
    let cur = currentMapId;
    while (cur && mapById.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const m = mapById.get(cur);
      chain.unshift({ id: cur, title: m?.title || 'Escena', isHub: !sceneTree[cur] });
      cur = sceneTree[cur] || '';
    }
    return chain.length > 1 ? chain : [];
  }

  // 2. Fallback: legacy hubMapId + portal BFS
  if (!hubMapId || hubMapId === currentMapId || !mapById.has(hubMapId)) return [];

  const visited = new Set([hubMapId]);
  const parent = new Map();
  const queue = [hubMapId];

  let found = false;
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === currentMapId) {
      found = true;
      break;
    }
    const pins = mapPinsStore[cur] || [];
    for (const p of pins) {
      if (p?.kind === 'portal' && p.targetMapId && mapById.has(p.targetMapId) && !visited.has(p.targetMapId)) {
        visited.add(p.targetMapId);
        parent.set(p.targetMapId, cur);
        queue.push(p.targetMapId);
      }
    }
  }

  if (!found) {
    return [
      { id: hubMapId, title: mapById.get(hubMapId).title || 'Escena Principal', isHub: true },
      { id: currentMapId, title: mapById.get(currentMapId).title || 'Escena', isHub: false },
    ];
  }

  const path = [];
  let node = currentMapId;
  while (node) {
    const m = mapById.get(node);
    path.unshift({ id: node, title: m?.title || 'Escena', isHub: node === hubMapId });
    node = parent.get(node) || null;
  }
  return path;
}

/**
 * Floating DM Overview Popover showing where every PJ is currently located,
 * with 1-click "Go to scene", "Bring here", and "Gather everyone here".
 */
export function VttPartyOverviewPopover({
  players = [],
  playerLocations = new Map(),
  activeMapId = null,
  activeMapTitle = '',
  hubMapId = '',
  onGoToPlayerScene,
  onBringPlayerHere,
  onGatherAllHere,
  onClose,
}) {
  const splitScenesCount = new Set(
    players.map(p => playerLocations.get(p.id)?.mapId).filter(Boolean)
  ).size;

  return (
    <div
      className="absolute right-0 top-full mt-1.5 z-[60] w-80 max-w-[92vw] rounded-2xl bg-[#1c120a]/98 border-2 border-[#d4a84b]/70 text-[#f2e0b6] shadow-2xl backdrop-blur-md overflow-hidden"
      onClick={e => e.stopPropagation()}
    >
      <div className="px-3.5 py-2.5 bg-[#2a1c10] border-b border-[#8b6914]/45 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <i className="ph-bold ph-compass text-[#d4a84b] text-sm flex-shrink-0"></i>
          <div className="min-w-0">
            <div className="font-cinzel font-bold text-xs text-[#f2d08b] truncate">
              Ubicación del Grupo
            </div>
            <div className="text-[9.5px] text-[#c9a96e]">
              {splitScenesCount > 1
                ? `Grupo dividido en ${splitScenesCount} escenas`
                : splitScenesCount === 1
                  ? 'Todo el grupo en la misma escena'
                  : 'Ningún PJ colocado aún'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#c9a96e] hover:text-white rounded"
        >
          <i className="ph-bold ph-x text-xs"></i>
        </button>
      </div>

      <div className="p-2.5 space-y-1.5 max-h-72 overflow-y-auto custom-scrollbar">
        {players.length === 0 ? (
          <div className="text-center py-4 text-[11px] text-[#a08060]">
            No hay Personajes Jugadores en la lista.
          </div>
        ) : (
          players.map(pj => {
            const loc = playerLocations.get(pj.id);
            const isHere = Boolean(loc && loc.mapId === activeMapId);
            const isHub = Boolean(loc && loc.mapId === hubMapId);

            return (
              <div
                key={pj.id}
                className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                  isHere
                    ? 'bg-[#14532d]/25 border-[#4ade80]/40'
                    : 'bg-[#24170c] border-[#8b6914]/35'
                }`}
              >
                <TokenAvatar
                  name={pj.name}
                  type="player"
                  token={pj.token}
                  tokenFrame={pj.tokenFrame}
                  tokenMode={pj.tokenMode}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
                    {pj.name}
                  </div>
                  <div className="text-[10px] truncate flex items-center gap-1 mt-0.5">
                    {loc ? (
                      <span className={isHere ? 'text-[#86efac] font-bold' : 'text-[#7dd3fc] font-semibold'}>
                        {isHub ? '🏛️ ' : '📍 '}
                        {loc.mapTitle}
                        {isHere ? ' (aquí)' : ''}
                      </span>
                    ) : (
                      <span className="text-[#a08060] italic">Sin colocar en ningún mapa</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {loc && !isHere && (
                    <button
                      type="button"
                      onClick={() => {
                        onGoToPlayerScene?.(loc.mapId, pj.id);
                        onClose?.();
                      }}
                      title={`Ir a ${loc.mapTitle} donde está ${pj.name}`}
                      className="px-2 py-1 rounded-lg bg-[#0c4a6e] hover:bg-[#075985] border border-[#38bdf8]/45 text-[#e0f2fe] text-[10px] font-bold transition-colors"
                    >
                      Ir
                    </button>
                  )}
                  {!isHere && activeMapId && (
                    <button
                      type="button"
                      onClick={() => onBringPlayerHere?.(pj.id)}
                      title={`Traer a ${pj.name} a ${activeMapTitle || 'esta escena'}`}
                      className="px-2 py-1 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] border border-[#d4a84b]/45 text-[#f2d08b] text-[10px] font-bold transition-colors"
                    >
                      Traer
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {players.length > 0 && activeMapId && (
        <div className="px-3 py-2 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onGatherAllHere?.();
              onClose?.();
            }}
            className="w-full py-1.5 px-3 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <i className="ph-bold ph-users-three text-xs"></i>
            <span>Reunir a todos en {activeMapTitle || 'esta escena'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Compact modal prompting the DM which PJs should cross a Portal pin.
 */
export function VttPortalPromptModal({
  pin,
  targetMap,
  players = [],
  playerLocations = new Map(),
  activeMapId = null,
  sessionActive = false,
  onUpdatePin = null,
  onEditPin = null,
  onConfirm,
  onClose,
}) {
  const playersHere = players.filter(p => playerLocations?.get?.(p.id)?.mapId === activeMapId);
  const initialSelected = () => {
    if (pin?.autoMovePlayers === false) return [];
    if (playersHere.length > 0) return playersHere.map(p => p.id);
    return players.map(p => p.id);
  };

  const [selectedIds, setSelectedIds] = useState(initialSelected);
  const [projectToPlayers, setProjectToPlayers] = useState(pin?.autoProjectPlayers !== false);

  const visibleTo = Array.isArray(pin?.visibleTo) ? pin.visibleTo : [];
  const isVisibleAll = visibleTo.includes('all');
  const isHiddenVis = visibleTo.length === 0;
  const allowPlayerUse = Boolean(pin?.allowPlayerUse);

  const toggleId = (id) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const togglePinVis = (pid) => {
    if (!onUpdatePin || !pin?.id) return;
    if (isVisibleAll) {
      onUpdatePin(pin.id, { visibleTo: [pid] });
      return;
    }
    const next = visibleTo.includes(pid)
      ? visibleTo.filter(x => x !== pid)
      : [...visibleTo, pid];
    onUpdatePin(pin.id, {
      visibleTo: next,
      ...(next.length === 0 ? { allowPlayerUse: false } : {}),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#1c120a] border-2 border-[#38bdf8]/75 text-[#f2e0b6] shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-[#10263a] border-b border-[#38bdf8]/35 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <i className={`ph-bold ${pin?.icon || 'ph-door-open'} text-[#38bdf8] text-lg flex-shrink-0`}></i>
            <div className="min-w-0">
              <div className="font-cinzel font-bold text-sm text-[#e0f2fe] truncate">
                {pin?.label || 'Cruzar Portal'}
              </div>
              <div className="text-[10.5px] text-[#7dd3fc] truncate">
                Destino: <strong>{targetMap?.title || 'Escena'}</strong>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {onEditPin && pin && (
              <button
                type="button"
                onClick={() => onEditPin(pin)}
                title="Editar este portal"
                className="p-1 text-[#d4a84b] hover:text-[#fde68a] rounded"
              >
                <i className="ph-bold ph-pencil-simple text-sm"></i>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#7dd3fc] hover:text-white rounded"
            >
              <i className="ph-bold ph-x text-sm"></i>
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#f2d08b]">
              ¿Qué PJs cruzan a esta escena?
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedIds(players.map(p => p.id))}
                className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[10px] font-bold text-[#f2d08b]"
              >
                Todos
              </button>
              {playersHere.length > 0 && playersHere.length < players.length && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(playersHere.map(p => p.id))}
                  className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[10px] font-bold text-[#86efac]"
                >
                  Solo aquí ({playersHere.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[10px] font-bold text-[#c9a96e]"
              >
                Ninguno
              </button>
            </div>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-0.5">
            {players.map(pj => {
              const checked = selectedIds.includes(pj.id);
              const loc = playerLocations?.get?.(pj.id);
              const isHere = Boolean(loc && loc.mapId === activeMapId);
              const isAlreadyInTarget = Boolean(loc && targetMap && loc.mapId === targetMap.id);

              return (
                <button
                  key={pj.id}
                  type="button"
                  onClick={() => toggleId(pj.id)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                    checked
                      ? 'bg-[#0c4a6e]/45 border-[#38bdf8]/75 text-[#f2e0b6]'
                      : 'bg-[#24170c] border-[#8b6914]/35 text-[#c9a96e] hover:border-[#8b6914]/65'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                        : 'bg-[#140d07] border-[#8b6914]/55 text-transparent'
                    }`}
                  >
                    <i className="ph-bold ph-check text-[10px]"></i>
                  </span>
                  <TokenAvatar
                    name={pj.name}
                    type="player"
                    token={pj.token}
                    tokenFrame={pj.tokenFrame}
                    tokenMode={pj.tokenMode}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
                      {pj.name}
                    </div>
                    <div className="text-[10px] truncate">
                      {isAlreadyInTarget ? (
                        <span className="text-[#38bdf8] font-semibold">Ya está en {targetMap.title}</span>
                      ) : isHere ? (
                        <span className="text-[#86efac]">En esta escena</span>
                      ) : loc ? (
                        <span className="text-[#fbbf24]">En: {loc.mapTitle}</span>
                      ) : (
                        <span className="text-[#a08060] italic">Sin colocar en mapa</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {onUpdatePin && pin?.id && (
            <div className="p-2.5 rounded-xl bg-[#120b05]/75 border border-[#8b6914]/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#f2d08b] inline-flex items-center gap-1">
                  <i className={`ph-bold ${isHiddenVis ? 'ph-eye-slash text-[#a08060]' : 'ph-eye text-[#4ade80]'} text-xs`}></i>
                  Visibilidad del portal para PJ
                </span>
                <span className={`text-[9.5px] font-bold ${isHiddenVis ? 'text-[#a08060]' : 'text-[#86efac]'}`}>
                  {isHiddenVis ? 'Oculto' : isVisibleAll ? 'Todos' : `${visibleTo.length} PJ`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => onUpdatePin(pin.id, { visibleTo: [], allowPlayerUse: false })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isHiddenVis
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/60'
                      : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#f2e0b6]'
                  }`}
                >
                  Oculto
                </button>
                <button
                  type="button"
                  onClick={() => onUpdatePin(pin.id, {
                    visibleTo: ['all'],
                    ...(isHiddenVis ? { allowPlayerUse: true } : {}),
                  })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isVisibleAll
                      ? 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/55'
                      : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#dcfce7]'
                  }`}
                >
                  Todos
                </button>
                {players.map(p => {
                  const active = isVisibleAll || visibleTo.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => togglePinVis(p.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        active
                          ? 'bg-[#14532d]/85 text-[#dcfce7] border-[#4ade80]/50'
                          : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/30 hover:bg-[#2c1a0e]'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
              {!isHiddenVis && (
                <label className="flex items-center gap-2 pt-0.5 text-[10.5px] text-[#dcfce7] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allowPlayerUse}
                    onChange={e => onUpdatePin(pin.id, { allowPlayerUse: e.target.checked })}
                    className="accent-[#4ade80]"
                  />
                  <span>Permitir que los PJ crucen solos</span>
                </label>
              )}
            </div>
          )}

          {sessionActive && (
            <label className="flex items-center gap-2 pt-1 text-[11px] text-[#c9a96e] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={projectToPlayers}
                onChange={e => setProjectToPlayers(e.target.checked)}
                className="accent-[#0284c7] rounded"
              />
              <span>Proyectar esta escena a los jugadores ahora</span>
            </label>
          )}
        </div>

        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-xs font-bold text-[#c9a96e]"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm?.({ selectedPlayerIds: selectedIds, projectToPlayers })}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-bold shadow transition-colors"
          >
            <i className="ph-bold ph-door-open text-sm"></i>
            <span>
              {selectedIds.length > 0
                ? `Entrar con ${selectedIds.length} PJ${selectedIds.length > 1 ? 's' : ''}`
                : 'Solo abrir escena'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

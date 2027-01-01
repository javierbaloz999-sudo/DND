import {
  normalizeMapConfig,
  getOccupiedCellKeys,
  collectMapLightSources,
  computeIlluminatedCellMap,
  computeCreatureEffectiveVisibleCells,
} from './mapGrid.js';
import { VTT_PROP_MAP } from './vttProps.js';

/**
 * Filters rollLog / chat entries so a player only sees public messages,
 * messages sent by them, whispers addressed to them, and private check/save
 * requests or results belonging to them.
 */
export function filterRollLogForPlayer(entries = [], viewerCreatureId = null) {
  return (Array.isArray(entries) ? entries : []).filter(entry => {
    if (!entry || entry.dmOnly || entry.secret) return false;
    const isSender = Boolean(
      viewerCreatureId && (
        entry.senderCreatureId === viewerCreatureId
        || entry.playerCreatureId === viewerCreatureId
      )
    );
    if (entry.toDmOnly) {
      return isSender;
    }
    if (Array.isArray(entry.targetCreatureIds) && entry.targetCreatureIds.length > 0) {
      return Boolean(
        viewerCreatureId && (isSender || entry.targetCreatureIds.includes(viewerCreatureId))
      );
    }
    if (entry.isPrivate) {
      if (entry.kind === 'check_request' || entry.kind === 'save_request') {
        if (Array.isArray(entry.allowedCreatureIds) && entry.allowedCreatureIds.length > 0) {
          return Boolean(viewerCreatureId && entry.allowedCreatureIds.includes(viewerCreatureId));
        }
      } else if (entry.kind === 'check_result' || entry.kind === 'save_result') {
        return isSender;
      }
    }
    return true;
  });
}

/**
 * Produces a Fog-of-War and dynamic-vision-safe combatInfo object for a player.
 * Non-player creatures are hidden from the initiative tracker if:
 *  - the player is not present on the projected map (and showMapToAbsentPlayers is false),
 *  - the creature has no visible token on the board,
 *  - all cells occupied by the creature are covered by manual fog, or
 *  - dynamic vision is enabled and none of its occupied cells are visible to any ally.
 */
export function computePlayerVisibleCombatInfo({
  combatInfo,
  tacticalBoard,
  myCreature,
  partyInfo = [],
  controlledCreatures = [],
}) {
  const base = combatInfo || {
    round: 1,
    turnIndex: -1,
    activeCreatureId: null,
    activeGroupId: null,
    activeCreatureName: null,
    sortedCreatures: [],
  };
  if (!tacticalBoard?.active) return base;

  const tokens = tacticalBoard.tokens || {};
  const controlledList = Array.isArray(controlledCreatures) ? controlledCreatures : [];
  const controlledIds = new Set(controlledList.map(c => c?.id).filter(Boolean));
  const isPresentOnBoard = Boolean(
    tacticalBoard.showMapToAbsentPlayers
    || (myCreature?.id && tokens[myCreature.id])
    || controlledList.some(c => Boolean(c?.id && tokens[c.id]))
  );

  const layers = tacticalBoard.cellLayers || {};
  const hasFog = Object.keys(layers).length > 0;
  const boardCfg = normalizeMapConfig(tacticalBoard.mapConfig);
  const refW = 1000;
  const refH = 1000 / ((boardCfg.aspect && boardCfg.aspect > 0) ? boardCfg.aspect : (16 / 9));

  // Optional dynamic vision visibility set across all allied creatures on the board
  const visionCfg = tacticalBoard.visionConfig || null;
  let dynamicVisibleCells = null;
  if (
    isPresentOnBoard
    && visionCfg?.enabled
    && visionCfg?.dynamic !== false
    && boardCfg.grid?.type !== 'none'
  ) {
    const walls = Array.isArray(tacticalBoard.walls) ? tacticalBoard.walls : [];
    const rawLighting = visionCfg.lighting || tacticalBoard.lightingConfig?.ambientLevel || 'bright';
    const isDark = rawLighting === 'dark' || rawLighting === 'night' || rawLighting === 'darkness';
    const effectiveVisionCfg = {
      enabled: true,
      dynamicVision: true,
      lighting: isDark ? 'dark' : 'bright',
      radiusCells: Number(visionCfg.radiusCells) || 6,
      torches: visionCfg.torches || tacticalBoard.lightingConfig?.torches || {},
    };

    let illuminatedCellMap = null;
    if (isDark) {
      const extraLights = Array.isArray(tacticalBoard.lightingConfig?.extraLights)
        ? tacticalBoard.lightingConfig.extraLights
        : [];
      const props = Array.isArray(tacticalBoard.props) ? tacticalBoard.props : [];
      const sources = collectMapLightSources({
        placements: tokens,
        torches: effectiveVisionCfg.torches,
        extraLights,
        mapProps: props,
        propCatalogMap: VTT_PROP_MAP,
      });
      if (sources.length > 0) {
        illuminatedCellMap = computeIlluminatedCellMap(sources, boardCfg.grid, refW, refH, walls);
      }
    }

    const allyById = new Map();
    (Array.isArray(partyInfo) ? partyInfo : []).forEach(p => {
      if (p?.id && tokens[p.id]) allyById.set(p.id, p);
    });
    if (myCreature?.id && tokens[myCreature.id]) {
      allyById.set(myCreature.id, myCreature);
    }
    controlledList.forEach(cc => {
      if (cc?.id && tokens[cc.id]) allyById.set(cc.id, cc);
    });

    dynamicVisibleCells = new Set();
    allyById.forEach((ally, aid) => {
      const pos = tokens[aid];
      if (!pos) return;
      const eff = computeCreatureEffectiveVisibleCells(
        { x: pos.x, y: pos.y },
        ally,
        effectiveVisionCfg,
        boardCfg.grid,
        refW,
        refH,
        walls,
        illuminatedCellMap
      );
      eff.forEach(k => dynamicVisibleCells.add(k));
    });
  }

  const safeSorted = (base.sortedCreatures || []).filter(c => {
    if (!c) return false;
    if (c.type === 'player' || controlledIds.has(c.id)) return true;
    if (!isPresentOnBoard) return false;
    const pos = tokens[c.id];
    if (!pos) return false;
    if (boardCfg.grid?.type !== 'none' && (hasFog || dynamicVisibleCells !== null)) {
      const occ = getOccupiedCellKeys(pos.x, pos.y, pos.size || 1, boardCfg.grid, refW, refH);
      if (occ.length > 0) {
        if (hasFog && occ.every(k => Boolean(layers[k]?.fog))) return false;
        if (dynamicVisibleCells !== null && !occ.some(k => dynamicVisibleCells.has(k))) return false;
      }
    }
    return true;
  });

  const activeId = base.activeCreatureId;
  const activeIsHidden = Boolean(
    activeId
    && (base.sortedCreatures || []).some(c => c.id === activeId && c.type !== 'player' && !controlledIds.has(c.id))
    && !safeSorted.some(c => c.id === activeId)
  );

  return {
    ...base,
    sortedCreatures: safeSorted,
    activeCreatureName: activeIsHidden ? 'Enemigo oculto' : base.activeCreatureName,
  };
}

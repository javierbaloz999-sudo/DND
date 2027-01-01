import { useState, useEffect, useCallback, useRef } from 'react';
import { generateId } from '../utils/index.jsx';
import { getClassResources, CLASS_PROF_DEFAULTS, CLASS_SAVE_PROFS, CLASS_SPELL_ABILITY, PROF_BONUS, BACKGROUND_SKILL_PROFS, RACE_SKILL_PROFS, RACES } from '../constants/index.js';
import { getHomebrewClassByName, getHomebrewClassResources } from '../utils/homebrewStore.js';
import { buildCompanionCreaturePayload } from '../data/companions.js';
import { findZeroHpPassiveTrait, computeSyncedClassResources, isWeaponEntryEmpty, getExhaustionPenalty, getInitiativeRollMode, computeConSaveMod } from '../utils/combatHelpers.js';
import { resolveTokenForCreature } from '../utils/tokenGalleryMatcher.js';

const load = (key, fallback) => {
  try {
    const s = localStorage.getItem(key);
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
};

const deepClone = (obj) => {
  try {
    return structuredClone(obj);
  } catch {
    return JSON.parse(JSON.stringify(obj));
  }
};

export const getCreatureInitiativeDetails = (creature) => {
  const dexVal = parseInt(creature?.stats?.dex, 10);
  const dexMod = Number.isNaN(dexVal) ? 0 : Math.floor((dexVal - 10) / 2);
  const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const exhPen = getExhaustionPenalty(creature);
  const initMode = getInitiativeRollMode(creature);
  if (creature?.initiativeBonus !== undefined && creature?.initiativeBonus !== '' && Number.isFinite(Number(creature.initiativeBonus))) {
    const baseMod = Number(creature.initiativeBonus);
    const totalMod = baseMod - exhPen;
    const parts = [`Bono inic. ${fmt(baseMod)}`];
    if (exhPen > 0) parts.push(`Agotado -${exhPen}`);
    return {
      totalMod,
      dexMod,
      breakdown: parts.join(', '),
      exhaustionPenalty: exhPen,
      rollMode: initMode.rollMode,
      advReasons: initMode.advReasons,
      disadvReasons: initMode.disadvReasons,
    };
  }
  const hasAlert = Array.isArray(creature?.feats) && creature.feats.some(f => {
    const fid = typeof f === 'string' ? f : (f?.featId || f?.id || f?.name || '');
    return /alerta|alert/i.test(String(fid));
  });
  const level = Math.max(1, Number(creature?.characterLevel) || 1);
  const pb = Number(creature?.profBonus) || (Math.floor((level - 1) / 4) + 2);
  const alertBonus = hasAlert ? pb : 0;
  const totalMod = dexMod + alertBonus - exhPen;
  const parts = [`DES ${fmt(dexMod)}`];
  if (alertBonus > 0) parts.push(`Alerta ${fmt(alertBonus)}`);
  if (exhPen > 0) parts.push(`Agotado -${exhPen}`);
  return {
    totalMod,
    dexMod,
    breakdown: parts.join(', '),
    exhaustionPenalty: exhPen,
    rollMode: initMode.rollMode,
    advReasons: initMode.advReasons,
    disadvReasons: initMode.disadvReasons,
  };
};

export const rollQuickInitiative = (stats, creature = null) => {
  if (creature) {
    const details = getCreatureInitiativeDetails(creature);
    const r1 = Math.floor(Math.random() * 20) + 1;
    let d20 = r1;
    if (details.rollMode === 'advantage') {
      const r2 = Math.floor(Math.random() * 20) + 1;
      d20 = Math.max(r1, r2);
    } else if (details.rollMode === 'disadvantage') {
      const r2 = Math.floor(Math.random() * 20) + 1;
      d20 = Math.min(r1, r2);
    }
    return d20 + details.totalMod;
  }
  const dexVal = parseInt(stats?.dex, 10);
  const dexMod = Number.isNaN(dexVal) ? 0 : Math.floor((dexVal - 10) / 2);
  return Math.floor(Math.random() * 20) + 1 + dexMod;
};

const normalizeCreature = (c) => ({
  ...c,
  id: c.id || generateId(),
  initiative: Number.isFinite(Number(c.initiative)) ? Number(c.initiative) : 0,
  maxHp: Math.max(0, parseInt(c.maxHp, 10) || 0),
  currentHp: Math.max(0, parseInt(c.currentHp, 10) || 0),
  tempHp: Math.max(0, parseInt(c.tempHp, 10) || 0),
  ac: Math.max(0, parseInt(c.ac, 10) || 0),
  speed: c.speed ?? 30,
  conditions: Array.isArray(c.conditions) ? c.conditions : [],
  resistances: Array.isArray(c.resistances) ? c.resistances : [],
  immunities: Array.isArray(c.immunities) ? c.immunities : [],
  vulnerabilities: Array.isArray(c.vulnerabilities) ? c.vulnerabilities : [],
  deathSaves: c.deathSaves || { successes: 0, failures: 0 },
  stats: c.stats || { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
  weapons: Array.isArray(c.weapons) ? c.weapons : [],
  spells: Array.isArray(c.spells) ? c.spells : [],
  items: Array.isArray(c.items) ? c.items : [],
  notes: Array.isArray(c.notes) ? c.notes : [],
  customMechanics: Array.isArray(c.customMechanics) ? c.customMechanics : [],
});

export function useCombatLogic({ shortcutsEnabled = true, onHistoryRestored = null } = {}) {
  const [creatures,     setCreatures]    = useState(() => load('dndTracker_React', []));
  const [round,         setRound]        = useState(() => load('dndTracker_Round', 1));
  const [turnIndex,     setTurnIndex]    = useState(() => load('dndTracker_Turn',  -1));
  const [viewMode,      setViewMode]     = useState(() => load('dndTracker_ViewMode', 'module'));
  const [skipDefeated,  setSkipDefeated] = useState(() => load('dndTracker_SkipDefeated', true));
  const [hpFlash,       setHpFlash]      = useState({});
  const [concCheckQueue, setConcCheckQueue] = useState([]);
  const concCheck = concCheckQueue[0] || null;
  const setConcCheck = useCallback((val) => {
    if (val == null) {
      setConcCheckQueue(prev => prev.slice(1));
    } else {
      setConcCheckQueue(prev => [...prev, val]);
    }
  }, []);
  const clearConcChecks = useCallback(() => setConcCheckQueue([]), []);

  const fileInputRef = useRef(null);
  const flashTimersRef = useRef({});

  // ── Undo / Redo History Stack (Ctrl+Z / Ctrl+Y) + Action Toast ───────────
  const MAX_HISTORY = 25;
  const pastRef = useRef([]);
  const futureRef = useRef([]);
  const batchMetaRef = useRef({ ts: 0, count: 0, kind: '' });
  const latestStateRef = useRef({ creatures, round, turnIndex, viewMode });
  latestStateRef.current = { creatures, round, turnIndex, viewMode };

  const [historyMeta, setHistoryMeta] = useState({
    canUndo: false,
    canRedo: false,
    undoLabel: '',
    redoLabel: '',
  });
  const [actionToast, setActionToast] = useState(null);

  const syncHistoryMeta = useCallback(() => {
    const past = pastRef.current;
    const future = futureRef.current;
    setHistoryMeta({
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      undoLabel: past.length > 0 ? past[past.length - 1].label : '',
      redoLabel: future.length > 0 ? future[future.length - 1].label : '',
    });
  }, []);

  const pushHistory = useCallback((label, { toast = false, kind = 'info', batchGroup = '' } = {}) => {
    const now = Date.now();
    // Coalesce synchronous multi-target actions (e.g. Group AoE damage hitting 4 enemies in 1 click)
    if (batchGroup && batchMetaRef.current.kind === batchGroup && (now - batchMetaRef.current.ts) < 90 && pastRef.current.length > 0) {
      batchMetaRef.current.count += 1;
      batchMetaRef.current.ts = now;
      const batchLabel = `${label.split(' a ')[0]} en área (${batchMetaRef.current.count} criaturas)`;
      pastRef.current[pastRef.current.length - 1].label = batchLabel;
      syncHistoryMeta();
      if (toast) {
        setActionToast({ id: generateId(), text: batchLabel, kind, canUndo: true });
      }
      return;
    }

    batchMetaRef.current = { ts: now, count: 1, kind: batchGroup };
    const snap = {
      creatures: deepClone(latestStateRef.current.creatures),
      round: latestStateRef.current.round,
      turnIndex: latestStateRef.current.turnIndex,
      viewMode: latestStateRef.current.viewMode,
      label,
    };
    pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), snap];
    futureRef.current = [];
    syncHistoryMeta();
    if (toast) {
      setActionToast({ id: generateId(), text: label, kind, canUndo: true });
    }
  }, [syncHistoryMeta]);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return null;
    const prevSnap = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);

    const curSnap = {
      creatures: deepClone(latestStateRef.current.creatures),
      round: latestStateRef.current.round,
      turnIndex: latestStateRef.current.turnIndex,
      viewMode: latestStateRef.current.viewMode,
      label: prevSnap.label,
    };
    futureRef.current = [...futureRef.current.slice(-(MAX_HISTORY - 1)), curSnap];

    setCreatures(prevSnap.creatures);
    setRound(prevSnap.round);
    setTurnIndex(prevSnap.turnIndex);
    setViewMode(prevSnap.viewMode);
    setConcCheckQueue([]);
    syncHistoryMeta();
    onHistoryRestored?.(prevSnap);
    setActionToast({ id: generateId(), text: `Deshecho: ${prevSnap.label}`, kind: 'ok', canUndo: false });
    return prevSnap;
  }, [syncHistoryMeta, onHistoryRestored]);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return null;
    const nextSnap = futureRef.current[futureRef.current.length - 1];
    futureRef.current = futureRef.current.slice(0, -1);

    const curSnap = {
      creatures: deepClone(latestStateRef.current.creatures),
      round: latestStateRef.current.round,
      turnIndex: latestStateRef.current.turnIndex,
      viewMode: latestStateRef.current.viewMode,
      label: nextSnap.label,
    };
    pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), curSnap];

    setCreatures(nextSnap.creatures);
    setRound(nextSnap.round);
    setTurnIndex(nextSnap.turnIndex);
    setViewMode(nextSnap.viewMode);
    syncHistoryMeta();
    onHistoryRestored?.(nextSnap);
    setActionToast({ id: generateId(), text: `Rehecho: ${nextSnap.label}`, kind: 'info', canUndo: true });
    return nextSnap;
  }, [syncHistoryMeta, onHistoryRestored]);

  const dismissToast = useCallback(() => setActionToast(null), []);

  // Global Ctrl+Z / Ctrl+Y shortcuts (active in both Prep & Combat, ignored in text inputs & modals)
  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onUndoKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target;
      const isTextField =
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) ||
        target?.isContentEditable;
      if (isTextField) return;
      if (document.querySelector('[role="dialog"]')) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (pastRef.current.length > 0) {
          e.preventDefault();
          undo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (futureRef.current.length > 0) {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener('keydown', onUndoKey);
    return () => window.removeEventListener('keydown', onUndoKey);
  }, [shortcutsEnabled, undo, redo]);

  // Persist with light debounce to avoid blocking typing, safely handling quota errors
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('dndTracker_React',     JSON.stringify(creatures));
        localStorage.setItem('dndTracker_Round',     JSON.stringify(round));
        localStorage.setItem('dndTracker_Turn',         JSON.stringify(turnIndex));
        localStorage.setItem('dndTracker_ViewMode',     JSON.stringify(viewMode));
        localStorage.setItem('dndTracker_SkipDefeated', JSON.stringify(skipDefeated));
      } catch (err) {
        console.error('Error guardando en localStorage:', err);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [creatures, round, turnIndex, viewMode, skipDefeated]);

  // Clean up HP flash timers on unmount
  useEffect(() => {
    return () => {
      Object.values(flashTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  // One-time repair for legacy non-player creatures persisted with 0/0 HP
  useEffect(() => {
    const needsRepair = latestStateRef.current.creatures.some(
      c => c.type !== 'player' && (Number(c.maxHp) || 0) <= 0
    );
    if (!needsRepair) return;
    let cancelled = false;
    (async () => {
      let monsters = [];
      try {
        const mod = await import('../data/monsters.json');
        monsters = Array.isArray(mod?.default) ? mod.default : (Array.isArray(mod) ? mod : []);
      } catch {
        // Ignore if bestiary fails to load; template HP repair can still run
      }
      if (cancelled) return;
      const hpByName = new Map();
      for (const m of monsters) {
        const key = String(m?.name || '').trim().toLowerCase();
        const hp = Number(m?.hp || m?.maxHp) || 0;
        if (key && hp > 0 && !hpByName.has(key)) {
          hpByName.set(key, hp);
        }
      }
      setCreatures(prev => {
        let changed = false;
        const next = prev.map(c => {
          if (c.type === 'player' || (Number(c.maxHp) || 0) > 0) return c;
          const templateHp = Number(c.template?.hp || c.template?.maxHp) || 0;
          const nameKey = String(c.name || '').trim().toLowerCase();
          const repairedHp = templateHp > 0 ? templateHp : (hpByName.get(nameKey) || 0);
          if (repairedHp <= 0) return c;
          changed = true;
          return {
            ...c,
            maxHp: repairedHp,
            currentHp: (Number(c.currentHp) || 0) > 0 ? c.currentHp : repairedHp,
          };
        });
        return changed ? next : prev;
      });
    })();
    return () => { cancelled = true; };
  }, []);

  // ── Creature management ──────────────────────────────────────────────────

  const handleAddCreature = (form) => {
    const {
      name, type, initiative, hp, ac, quantity, legActCount, legResCount,
      template, race, background, characterClass: formClass, subclass: formSubclass,
      stats: formStats, level: formLevel, grouped,
      speed: formSpeed, cr: formCr, monsterType: formMonsterType,
      weapons: formWeapons, spells: formSpells, spellcastingAbility: formSpellAbility,
      actionDescription: formActionDesc,
      token: formToken, tokenFrame: formTokenFrame, tokenMode: formTokenMode,
      skillProfs: formSkillProfs,
      feats: formFeats,
      fightingStyles: formFightingStyles,
      items: formItems,
      gold: formGold, silver: formSilver, electrum: formElectrum, copper: formCopper,
      backgroundLore: formBackgroundLore,
      notes: formNotes,
      armorProf: formArmorProf,
      weaponProf: formWeaponProf,
      savingThrowProfs: formSavingThrowProfs,
      resistances: formResistances,
      immunities: formImmunities,
      vulnerabilities: formVulnerabilities,
      tokenSize: formTokenSize,
    } = form;
    if (!name) return;
    const rawHp        = hp !== undefined && hp !== '' && hp !== null
      ? hp
      : (form.maxHp ?? template?.hp ?? template?.maxHp ?? 0);
    const maxHp        = Math.max(0, parseInt(rawHp, 10)          || 0);
    const cleanDmgList = (arr) =>
      Array.isArray(arr)
        ? arr.filter(v => v && String(v).trim().toLowerCase() !== 'false')
        : [];
    const qty          = Math.max(1, Math.min(20,  parseInt(quantity, 10)    || 1));
    const legActTotal  = Math.max(1, Math.min(10,  parseInt(legActCount, 10) || 3));
    const legResTotal  = Math.max(1, Math.min(10,  parseInt(legResCount, 10) || 3));
    const useGroup     = Boolean(grouped && qty > 1 && type !== 'player');
    const groupId      = useGroup ? generateId() : null;
    const groupName    = useGroup ? name.trim() : null;

    const lv = Math.max(1, Math.min(20, parseInt(formLevel, 10) || 1));
    const cls = formClass || '';
    const classProfs    = cls ? CLASS_PROF_DEFAULTS[cls] || {} : {};
    const classSaveProfs = cls && CLASS_SAVE_PROFS[cls]
      ? Object.fromEntries(['str','dex','con','int','wis','cha'].map(s => [s, CLASS_SAVE_PROFS[cls].includes(s)]))
      : { str: false, dex: false, con: false, int: false, wis: false, cha: false };
    const spellAbility = cls ? (CLASS_SPELL_ABILITY[cls] || '') : '';

    // Initial skill proficiencies from race + background
    const initialSkillProfs = {};
    [...(RACE_SKILL_PROFS[race] || []), ...(BACKGROUND_SKILL_PROFS[background] || [])].forEach(s => {
      initialSkillProfs[s] = true;
    });

    // Auto-roll 1d20 + DEX silently for non-player creatures if initiative was left blank
    const hasExplicitInit = initiative !== '' && initiative !== undefined && initiative !== null;
    const resolvedInit = hasExplicitInit
      ? (parseInt(initiative, 10) || 0)
      : (type !== 'player' ? rollQuickInitiative(template?.stats || formStats) : 0);

    const make = (i) => {
      const raceData = RACES.find(r => r.id === (race || ''));
      const hbClass = cls ? getHomebrewClassByName(cls) : null;
      const rawClassRes = cls
        ? (hbClass ? getHomebrewClassResources(hbClass, lv) : getClassResources(cls, lv))
        : {};
      const classResources = Object.fromEntries(
        Object.entries(rawClassRes).map(([k, v]) => [k, { ...v }])
      );
      const hasFormStats = formStats && Object.values(formStats).some(v => v !== '' && v !== undefined && v !== null);
      const hasFormWeapons = Array.isArray(formWeapons) && formWeapons.length > 0;
      const hasFormSpells = Array.isArray(formSpells) && formSpells.length > 0;
      const parsedFormSpeed = formSpeed !== '' && formSpeed !== undefined ? parseInt(formSpeed, 10) : NaN;

      const explicitToken = formToken || template?.token || '';
      const shouldRotateGalleryVariant = Boolean(
        i > 0 && type !== 'player' && explicitToken.startsWith('/token-gallery/')
      );
      const autoToken = ((!explicitToken || shouldRotateGalleryVariant) && type !== 'player')
        ? resolveTokenForCreature({
            name: qty > 1 ? `${name} ${i + 1}` : name,
            type,
            monsterType: formMonsterType || template?.monsterType || '',
            characterClass: cls || template?.characterClass || '',
            race: race || template?.race || '',
          }, i)
        : null;

      const base = {
        id:         generateId(),
        name:       qty > 1 ? `${name} ${i + 1}` : name,
        type,
        ...(groupId ? { groupId, groupName } : {}),
        initiative: resolvedInit,
        maxHp, currentHp: maxHp, tempHp: 0,
        ac:         Math.max(0, parseInt(ac, 10) || 0),
        speed:      !Number.isNaN(parsedFormSpeed) ? parsedFormSpeed : (raceData?.speed ?? 30),
        // Reinforcements added during an active combat enter combat immediately
        inCombat:   viewMode === 'combat',
        conditions: [],
        resistances: cleanDmgList(formResistances),
        immunities: cleanDmgList(formImmunities),
        vulnerabilities: cleanDmgList(formVulnerabilities),
        ...(formTokenSize || template?.tokenSize ? { tokenSize: formTokenSize || template?.tokenSize } : {}),
        legRes: Array(legResTotal).fill(true),
        legAct: Array(legActTotal).fill(true),
        deathSaves: { successes: 0, failures: 0 },
        stats:      hasFormStats ? { ...formStats } : { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
        weapons:    hasFormWeapons ? deepClone(formWeapons) : [],
        spells:     hasFormSpells ? [...formSpells] : [],
        actionDescription: formActionDesc || '',
        showDetails: false,
        showSpells:  false,
        legendaryActionsText: form.legendaryActionsText || '',
        lairActionsText:      form.lairActionsText      || '',
        photoUrl:        '',
        token:           explicitToken || autoToken?.token || '',
        tokenFrame:      formTokenFrame || template?.tokenFrame || (autoToken ? autoToken.tokenFrame : 'auto'),
        tokenMode:       formTokenMode || template?.tokenMode || (autoToken ? autoToken.tokenMode : 'circle'),
        backgroundLore:  formBackgroundLore || '',
        notes:           Array.isArray(formNotes) ? deepClone(formNotes) : [],
        customMechanics: Array.isArray(form.customMechanics)
          ? deepClone(form.customMechanics)
          : (Array.isArray(template?.customMechanics) ? deepClone(template.customMechanics) : []),
        ...(Array.isArray(form.specialFacets)
          ? { specialFacets: deepClone(form.specialFacets) }
          : (Array.isArray(template?.specialFacets) ? { specialFacets: deepClone(template.specialFacets) } : {})),
        ...(form.specialFacet
          ? { specialFacet: { ...form.specialFacet } }
          : (template?.specialFacet ? { specialFacet: { ...template.specialFacet } } : {})),
        ...classProfs,
        ...(Array.isArray(formArmorProf) ? { armorProf: [...formArmorProf] } : {}),
        ...(Array.isArray(formWeaponProf) ? { weaponProf: [...formWeaponProf] } : {}),
        characterClass: cls,
        characterLevel: lv,
        characterSubclass: formSubclass || '',
        classResources,
        savingThrowProfs: formSavingThrowProfs && typeof formSavingThrowProfs === 'object'
          ? { ...classSaveProfs, ...formSavingThrowProfs }
          : { ...classSaveProfs },
        skillProfs: formSkillProfs && typeof formSkillProfs === 'object'
          ? { ...initialSkillProfs, ...formSkillProfs }
          : { ...initialSkillProfs },
        profBonus: PROF_BONUS[lv - 1] ?? 2,
        spellcastingAbility: formSpellAbility || spellAbility,
        race: race || '',
        background: background || '',
        feats: Array.isArray(formFeats) ? deepClone(formFeats) : [],
        fightingStyles: Array.isArray(formFightingStyles) ? [...formFightingStyles] : [],
        items: Array.isArray(formItems) ? deepClone(formItems) : [],
        gold: Number(formGold) || 0,
        silver: Number(formSilver) || 0,
        electrum: Number(formElectrum) || 0,
        copper: Number(formCopper) || 0,
        monsterType: formMonsterType || '',
        cr: formCr ? String(formCr) : '',
      };
      if (template) {
        return {
          ...base,
          speed:                !Number.isNaN(parsedFormSpeed) ? parsedFormSpeed : (template.speed ?? base.speed),
          cr:                   formCr ? String(formCr) : (template.cr ? String(template.cr) : ''),
          characterClass:       base.characterClass || template.characterClass || '',
          characterSubclass:    base.characterSubclass || template.characterSubclass || '',
          characterLevel:       base.characterClass ? base.characterLevel : (template.characterLevel || base.characterLevel),
          race:                 base.race || template.race || '',
          background:           base.background || template.background || '',
          stats:                hasFormStats ? deepClone(formStats) : (template.stats ? deepClone(template.stats) : base.stats),
          weapons:              hasFormWeapons ? deepClone(formWeapons) : (template.weapons && template.weapons.length > 0 ? deepClone(template.weapons) : base.weapons),
          spells:               hasFormSpells ? [...formSpells] : (Array.isArray(template.spells) ? [...template.spells] : base.spells),
          spellcastingAbility:  formSpellAbility || template.spellcastingAbility || base.spellcastingAbility,
          classResources:       Object.keys(base.classResources || {}).length > 0
            ? base.classResources
            : (template.classResources ? deepClone(template.classResources) : base.classResources),
          resistances:          template.resistances          ? cleanDmgList(template.resistances)     : base.resistances,
          immunities:           template.immunities           ? cleanDmgList(template.immunities)      : base.immunities,
          vulnerabilities:      template.vulnerabilities      ? cleanDmgList(template.vulnerabilities) : base.vulnerabilities,
          savingThrowProfs:     template.savingThrowProfs     ? { ...template.savingThrowProfs }     : base.savingThrowProfs,
          skillProfs:           template.skillProfs           ? { ...base.skillProfs, ...template.skillProfs } : base.skillProfs,
          senses:               template.senses               || base.senses || '',
          size:                 template.size                 || base.size || '',
          tokenSize:            Number(template.tokenSize)    || base.tokenSize || 1,
          profBonus:            template.profBonus            ?? base.profBonus,
          monsterType:          formMonsterType || template.monsterType || '',
          actionDescription:    formActionDesc || template.actionDescription || base.actionDescription,
          legendaryActionsText: form.legendaryActionsText || template.legendaryActionsText || base.legendaryActionsText,
          lairActionsText:      form.lairActionsText      || template.lairActionsText      || base.lairActionsText,
        };
      }
      return base;
    };

    const newCreatures = Array.from({ length: qty }, (_, i) => make(i));
    setCreatures(prev => {
      const updated = [...prev, ...newCreatures];
      return turnIndex === -1 ? updated.sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0)) : updated;
    });
    return newCreatures;
  };

  const removeCreature = (id) => {
    const idx = creatures.findIndex(c => c.id === id);
    if (idx < 0) return;
    const removed = creatures[idx];
    pushHistory(`Eliminado: ${removed.name}`, { toast: true, kind: 'warn' });
    let nextCreatures = creatures.filter(c => c.id !== id);
    // If removing leaves a single member in a group, ungroup it cleanly back to a standalone creature
    if (removed?.groupId) {
      const remainingInGroup = nextCreatures.filter(c => c.groupId === removed.groupId);
      if (remainingInGroup.length === 1) {
        const lastId = remainingInGroup[0].id;
        nextCreatures = nextCreatures.map(c => {
          if (c.id !== lastId) return c;
          const single = { ...c, name: c.groupName || c.name.replace(/\s+\d+$/, '').trim() || c.name };
          delete single.groupId;
          delete single.groupName;
          return single;
        });
      }
    }
    let nti = turnIndex;
    if (nextCreatures.length === 0) {
      nti = -1;
    } else if (idx < turnIndex) {
      nti = turnIndex - 1;
    } else if (idx === turnIndex) {
      if (viewMode === 'combat') {
        const nextActiveIdx = nextCreatures.findIndex((c, i) => i >= idx && c.inCombat);
        const firstActiveIdx = nextCreatures.findIndex(c => c.inCombat);
        nti = nextActiveIdx >= 0 ? nextActiveIdx : firstActiveIdx;
      } else {
        nti = idx >= nextCreatures.length ? 0 : idx;
      }
    }
    setCreatures(nextCreatures);
    setTurnIndex(nti);
  };

  const duplicateCreature = (id) => {
    const c = creatures.find(x => x.id === id);
    if (!c) return;
    const cloned = deepClone(c);
    // If duplicating a grouped member, keep it inside the same group with next available number
    if (c.groupId) {
      const members = creatures.filter(x => x.groupId === c.groupId);
      const gName = c.groupName || c.name.replace(/\s+\d+$/, '');
      let maxNum = members.length;
      for (const m of members) {
        const match = m.name.match(/(\d+)\s*$/);
        if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
      }
      const lastIdx = creatures.reduce((acc, item, i) => (item.groupId === c.groupId ? i : acc), -1);
      const added = {
        ...cloned,
        id: generateId(),
        name: `${gName} ${maxNum + 1}`,
        currentHp: cloned.maxHp,
        tempHp: 0,
        conditions: [],
        showDetails: false,
        inCombat: viewMode === 'combat' ? true : cloned.inCombat,
      };
      setCreatures(prev => {
        const li = prev.reduce((acc, item, i) => (item.groupId === c.groupId ? i : acc), -1);
        if (li >= 0) {
          const copy = [...prev];
          copy.splice(li + 1, 0, added);
          return copy;
        }
        return [...prev, added];
      });
      if (lastIdx >= 0 && turnIndex >= 0 && lastIdx < turnIndex) {
        setTurnIndex(ti => ti + 1);
      }
      return;
    }
    setCreatures(prev => [
      ...prev,
      {
        ...cloned,
        id: generateId(),
        name: `${c.name} (copia)`,
        showDetails: false,
        inCombat: viewMode === 'combat' ? true : cloned.inCombat,
      },
    ]);
  };

  const addMemberToGroup = (groupId) => {
    const members = creatures.filter(x => x.groupId === groupId);
    if (members.length === 0) return;
    const base = deepClone(members[0]);
    const gName = base.groupName || base.name.replace(/\s+\d+$/, '');
    let maxNum = members.length;
    for (const m of members) {
      const match = m.name.match(/(\d+)\s*$/);
      if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
    const lastIdx = creatures.reduce((acc, item, i) => (item.groupId === groupId ? i : acc), -1);
    const added = {
      ...base,
      id: generateId(),
      name: `${gName} ${maxNum + 1}`,
      currentHp: base.maxHp,
      tempHp: 0,
      conditions: [],
      showDetails: false,
      inCombat: viewMode === 'combat' ? true : members.some(m => m.inCombat),
    };
    setCreatures(prev => {
      const li = prev.reduce((acc, item, i) => (item.groupId === groupId ? i : acc), -1);
      if (li >= 0) {
        const copy = [...prev];
        copy.splice(li + 1, 0, added);
        return copy;
      }
      return [...prev, added];
    });
    if (lastIdx >= 0 && turnIndex >= 0 && lastIdx < turnIndex) {
      setTurnIndex(ti => ti + 1);
    }
  };

  const removeGroup = (groupId) => {
    const groupLead = creatures.find(c => c.groupId === groupId);
    const labelName = groupLead?.groupName || groupLead?.name || 'grupo';
    pushHistory(`Grupo eliminado: ${labelName}`, { toast: true, kind: 'warn' });
    const nextCreatures = creatures.filter(c => c.groupId !== groupId);
    let nti = turnIndex;
    const active = creatures[turnIndex];
    if (nextCreatures.length === 0) {
      nti = -1;
    } else if (active && active.groupId === groupId) {
      nti = viewMode === 'combat'
        ? nextCreatures.findIndex(c => c.inCombat)
        : 0;
    } else if (active) {
      nti = nextCreatures.findIndex(c => c.id === active.id);
    }
    setCreatures(nextCreatures);
    setTurnIndex(nti);
  };

  const updateGroupInitiative = (groupId, initiative) => {
    setCreatures(prev => prev.map(c => c.groupId === groupId ? { ...c, initiative } : c));
  };

  const updateGroupName = (groupId, newGroupName) => {
    setCreatures(prev => {
      let counter = 0;
      return prev.map(c => {
        if (c.groupId !== groupId) return c;
        counter += 1;
        const clean = newGroupName.trim();
        return {
          ...c,
          groupName: newGroupName,
          name: clean ? `${clean} ${counter}` : c.name,
        };
      });
    });
  };

  const restoreAllHp = () => {
    pushHistory('PV restaurados al máximo', { toast: true, kind: 'heal' });
    setCreatures(prev => prev.map(c => ({
      ...c,
      currentHp: c.maxHp,
      tempHp: 0,
      deathSaves: { successes: 0, failures: 0 },
      conditions: (c.conditions || []).filter(cond => cond !== 'Inconsciente'),
    })));
  };

  const toggleGroupInCombat = (groupId) => {
    setCreatures(prev => {
      const anyIn = prev.some(c => c.groupId === groupId && c.inCombat);
      return prev.map(c => c.groupId === groupId ? { ...c, inCombat: !anyIn } : c);
    });
  };

  const updateCreature = (id, updates) =>
    setCreatures(prev => {
      const target = prev.find(c => c.id === id);
      const syncCompanionToken = Boolean(
        target?.companionOf &&
        target?.companionEntryId &&
        ('token' in updates || 'tokenFrame' in updates || 'tokenMode' in updates)
      );
      return prev.map(c => {
        if (syncCompanionToken && c.id === target.companionOf && Array.isArray(c.companions)) {
          return {
            ...c,
            companions: c.companions.map(comp =>
              comp.id === target.companionEntryId
                ? {
                    ...comp,
                    ...('token' in updates ? { token: updates.token } : {}),
                    ...('tokenFrame' in updates ? { tokenFrame: updates.tokenFrame } : {}),
                    ...('tokenMode' in updates ? { tokenMode: updates.tokenMode } : {}),
                  }
                : comp
            ),
          };
        }
        if (c.id !== id) return c;
      let extra = {};
      if ('race' in updates || 'background' in updates) {
        const newRace = 'race' in updates ? updates.race : c.race;
        const newBg   = 'background' in updates ? updates.background : c.background;
        const oldRaceSkills = RACE_SKILL_PROFS[c.race] || [];
        const oldBgSkills   = BACKGROUND_SKILL_PROFS[c.background] || [];
        const newRaceSkills = RACE_SKILL_PROFS[newRace] || [];
        const newBgSkills   = BACKGROUND_SKILL_PROFS[newBg] || [];
        let profs = { ...(c.skillProfs || {}) };
        // Remove old race/bg skills
        [...oldRaceSkills, ...oldBgSkills].forEach(s => { delete profs[s]; });
        // Add new race/bg skills
        [...newRaceSkills, ...newBgSkills].forEach(s => { profs[s] = true; });
        extra.skillProfs = profs;
        if ('race' in updates) {
          const raceData = RACES.find(r => r.id === newRace);
          extra.speed = raceData?.speed ?? 30;
        }
      }
      return { ...c, ...updates, ...extra };
      });
    });

  const toggleSkillProf = (id, skillKey) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const profs = c.skillProfs || {};
      return { ...c, skillProfs: { ...profs, [skillKey]: !profs[skillKey] } };
    }));

  const updateStat = (id, stat, value) =>
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, stats: { ...(c.stats || {}), [stat]: value } } : c));

  const updateWeapon = (id, index, field, value) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const w = [...(c.weapons || [])];
      if (!w[index]) w[index] = { name: '', hit: '', dmg: '' };
      w[index] = { ...w[index], [field]: value };
      return { ...c, weapons: w };
    }));

  const addWeapon = (id, weapon = null) =>
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, weapons: [...(c.weapons || []), weapon ?? { name: '', hit: '', dmg: '', description: '', hitStat: '' }] } : c));

  const removeWeapon = (id, index) =>
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, weapons: (c.weapons || []).filter((_, i) => i !== index) } : c));

  const addSpell = (id, spellName) =>
    setCreatures(prev => prev.map(c =>
      c.id === id && !(c.spells || []).includes(spellName)
        ? { ...c, spells: [...(c.spells || []), spellName] }
        : c
    ));

  const addSpells = (id, spellNames) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const existing = c.spells || [];
      const toAdd = spellNames.filter(n => !existing.includes(n));
      return toAdd.length > 0 ? { ...c, spells: [...existing, ...toAdd] } : c;
    }));

  const removeSpell = (id, spellName) =>
    setCreatures(prev => prev.map(c =>
      c.id === id
        ? { ...c, spells: (c.spells || []).filter(s => s !== spellName) }
        : c
    ));

  const addItem = (creatureId) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : {
        ...c,
        items: [...(c.items || []), { id: generateId(), name: '', description: '', quantity: 1, value: 0, weight: 0 }],
      }
    ));

  const addItemToCreature = (creatureId, itemObj) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== creatureId) return c;
      const existing = (c.items || []).find(it => it.name === itemObj.name);
      if (existing) {
        return {
          ...c,
          items: c.items.map(it =>
            it.id === existing.id ? { ...it, quantity: it.quantity + itemObj.quantity } : it
          ),
        };
      }
      return { ...c, items: [...(c.items || []), itemObj] };
    }));

  const removeItem = (creatureId, itemId) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : { ...c, items: (c.items || []).filter(it => it.id !== itemId) }
    ));

  const updateItem = (creatureId, itemId, field, value) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : {
        ...c,
        items: (c.items || []).map(it => it.id !== itemId ? it : { ...it, [field]: value }),
      }
    ));

  const addNote = (creatureId) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : {
        ...c,
        notes: [...(c.notes || []), { id: generateId(), text: '' }],
      }
    ));

  const removeNote = (creatureId, noteId) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : { ...c, notes: (c.notes || []).filter(n => n.id !== noteId) }
    ));

  const updateNote = (creatureId, noteId, text) =>
    setCreatures(prev => prev.map(c =>
      c.id !== creatureId ? c : {
        ...c,
        notes: (c.notes || []).map(n => n.id !== noteId ? n : { ...n, text }),
      }
    ));

  // ── HP & conditions ──────────────────────────────────────────────────────

  const applyHpChange = (id, isDamage, amount) => {
    const parsed = parseInt(amount, 10);
    if (isNaN(parsed) || parsed <= 0) return;

    const targetCreature = creatures.find(x => x.id === id);
    if (targetCreature) {
      pushHistory(
        `${isDamage ? '−' : '+'}${parsed} PV a ${targetCreature.name}`,
        {
          toast: true,
          kind: isDamage ? 'dmg' : 'heal',
          batchGroup: isDamage ? `dmg:${parsed}` : '',
        }
      );
    }

    if (isDamage) {
      const c = targetCreature;
      if (c) {
        const tmp = c.tempHp || 0;
        const abs = Math.min(tmp, parsed);
        const remainingHp = Math.max(0, c.currentHp - (parsed - abs));
        // Remind DM if a creature with a 0-HP passive trait (e.g. Implacable / Relentless) drops to 0 HP
        if (c.currentHp > 0 && remainingHp === 0) {
          const trait = findZeroHpPassiveTrait(c);
          if (trait) {
            setActionToast({
              id: generateId(),
              text: `⚠ ${c.name} cayó a 0 PG — recuerda su rasgo "${trait.name}"`,
              kind: 'warn',
              canUndo: true,
            });
          }
        }
        // In 5e, damage absorbed by temp HP still triggers a concentration save on full damage,
        // unless the creature drops to 0 HP (unconscious automatically breaks concentration).
        if (c.conditions.includes('Concentración') && remainingHp > 0) {
          const conInfo = computeConSaveMod(c);
          setConcCheckQueue(prev => [...prev, {
            id: generateId(),
            creatureId: c.id,
            name: c.name,
            isPlayer: c.type === 'player',
            spellName: c.concentrationSpell || '',
            damageAmount: parsed,
            dc: Math.max(10, Math.floor(parsed / 2)),
            conSaveMod: conInfo.total,
            exhaustionPenalty: conInfo.exhaustionPenalty,
          }]);
        }
      }
    }

    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      let hp = c.currentHp, tmp = c.tempHp || 0;
      if (isDamage) {
        const abs = Math.min(tmp, parsed);
        tmp = tmp - abs;
        hp  = Math.max(0, hp - (parsed - abs));
      } else {
        hp = Math.min(c.maxHp, hp + parsed);
      }
      const ds = (hp > 0 && c.type === 'player') ? { successes: 0, failures: 0 } : c.deathSaves;

      let newConditions = [...c.conditions];
      let newShowDetails = c.showDetails;

      // Dropping to 0 HP breaks concentration automatically (5e rule)
      let newConcSpell = c.concentrationSpell || '';
      if (isDamage && hp === 0 && newConditions.includes('Concentración')) {
        newConditions = newConditions.filter(cond => cond !== 'Concentración');
        newConcSpell = '';
      }

      if (c.type === 'player') {
        const wasAlive = c.currentHp > 0;
        const nowDead  = hp === 0;
        const wasDown  = c.currentHp === 0;
        const nowAlive = hp > 0;
        if (wasAlive && nowDead) {
          if (!newConditions.includes('Inconsciente')) newConditions = [...newConditions, 'Inconsciente'];
          newShowDetails = true;
        }
        if (wasDown && nowAlive) {
          newConditions = newConditions.filter(cond => cond !== 'Inconsciente');
        }
      }

      return { ...c, currentHp: hp, tempHp: tmp, deathSaves: ds, conditions: newConditions, concentrationSpell: newConcSpell, showDetails: newShowDetails };
    }));

    setHpFlash(p => ({ ...p, [id]: isDamage ? 'damage' : 'heal' }));
    if (flashTimersRef.current[id]) clearTimeout(flashTimersRef.current[id]);
    flashTimersRef.current[id] = setTimeout(() => {
      setHpFlash(p => { const n = { ...p }; delete n[id]; return n; });
      delete flashTimersRef.current[id];
    }, 700);
  };

  const toggleCondition = (id, v) => {
    const target = creatures.find(c => c.id === id);
    if (target) pushHistory(`Estado "${v}" en ${target.name}`);
    const INCAP_CONDS = ['Incapacitado', 'Aturdido', 'Paralizado', 'Petrificado', 'Inconsciente'];
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const a = c.conditions;
      const removing = a.includes(v);
      let nextConditions = removing ? a.filter(x => x !== v) : [...a, v];
      let nextConcSpell = (v === 'Concentración' && removing) ? '' : (c.concentrationSpell || '');
      let nextDurations = c.conditionDurations;
      if (removing && nextDurations && Object.prototype.hasOwnProperty.call(nextDurations, v)) {
        nextDurations = { ...nextDurations };
        delete nextDurations[v];
      }
      // D&D 2024: gaining any Incapacitated condition automatically breaks Concentration
      if (!removing && INCAP_CONDS.includes(v) && nextConditions.includes('Concentración')) {
        nextConditions = nextConditions.filter(x => x !== 'Concentración');
        nextConcSpell = '';
        if (nextDurations && Object.prototype.hasOwnProperty.call(nextDurations, 'Concentración')) {
          nextDurations = { ...nextDurations };
          delete nextDurations['Concentración'];
        }
      }
      return { ...c, conditions: nextConditions, concentrationSpell: nextConcSpell, ...(nextDurations !== undefined ? { conditionDurations: nextDurations } : {}) };
    }));
  };

  const setConditionDuration = (id, condName, rounds) => {
    const parsed = rounds === null || rounds === '' ? 0 : Math.max(0, parseInt(rounds, 10) || 0);
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const nextDurations = { ...(c.conditionDurations || {}) };
      if (parsed <= 0) {
        delete nextDurations[condName];
        return { ...c, conditionDurations: nextDurations };
      }
      nextDurations[condName] = parsed;
      const nextConditions = (c.conditions || []).includes(condName)
        ? c.conditions
        : [...(c.conditions || []), condName];
      return { ...c, conditions: nextConditions, conditionDurations: nextDurations };
    }));
  };

  const syncClassResources = (id) => {
    const target = creatures.find(c => c.id === id);
    if (!target || !target.characterClass) return;
    const { nextResources, needsSync } = computeSyncedClassResources(target);
    if (!needsSync) {
      setActionToast({ id: generateId(), text: `${target.name} ya tiene sus recursos 2024 al día`, kind: 'info', canUndo: false });
      return;
    }
    pushHistory(`Sincronizar recursos 2024 de ${target.name}`, { toast: true, kind: 'ok' });
    updateCreature(id, { classResources: nextResources });
  };

  const cleanEmptyWeapons = (id) => {
    const target = creatures.find(c => c.id === id);
    if (!target || !Array.isArray(target.weapons)) return;
    const cleaned = target.weapons.filter(w => !isWeaponEntryEmpty(w));
    if (cleaned.length === target.weapons.length) return;
    const removed = target.weapons.length - cleaned.length;
    pushHistory(`Limpiar ${removed} ${removed === 1 ? 'fila vacía' : 'filas vacías'} en ${target.name}`, { toast: true, kind: 'ok' });
    updateCreature(id, { weapons: cleaned });
  };
  const toggleResistance    = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.resistances    || []; return { ...c, resistances:     a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleImmunity      = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.immunities     || []; return { ...c, immunities:      a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleVulnerability = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.vulnerabilities|| []; return { ...c, vulnerabilities: a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleArmorProf       = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.armorProf  || []; return { ...c, armorProf:  a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleWeaponProf      = (id, v) => setCreatures(prev => prev.map(c => {
    if (c.id !== id) return c;
    const a = c.weaponProf || [];
    const nextProf = a.includes(v) ? a.filter(x => x !== v) : [...a, v];
    const syncedWeapons = (c.weapons || []).map(w => {
      if (!w || w.isSpell) return w;
      const copy = { ...w };
      delete copy.hitProficient;
      return copy;
    });
    return { ...c, weaponProf: nextProf, weapons: syncedWeapons };
  }));
  const toggleSavingThrowProf = (id, stat) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const profs = c.savingThrowProfs || { str: false, dex: false, con: false, int: false, wis: false, cha: false };
      return { ...c, savingThrowProfs: { ...profs, [stat]: !profs[stat] } };
    }));

  // ── Class resources ──────────────────────────────────────────────────────

  const setCharacterClass = (id, cls) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const resources = cls
        ? Object.fromEntries(Object.entries(getClassResources(cls, c.characterLevel || 1)).map(([k, v]) => [k, { ...v }]))
        : {};
      const profs = cls ? CLASS_PROF_DEFAULTS[cls] || {} : {};
      const saveProfs = cls && CLASS_SAVE_PROFS[cls]
        ? Object.fromEntries(['str','dex','con','int','wis','cha'].map(s => [s, CLASS_SAVE_PROFS[cls].includes(s)]))
        : { str: false, dex: false, con: false, int: false, wis: false, cha: false };
      const lv = Math.max(1, Math.min(20, c.characterLevel || 1));
      const pb = cls ? PROF_BONUS[lv - 1] : 2;
      const spellAbility = cls ? (CLASS_SPELL_ABILITY[cls] || c.spellcastingAbility || '') : (c.spellcastingAbility || '');
      return { ...c, characterClass: cls, characterSubclass: '', classResources: resources, ...profs, savingThrowProfs: saveProfs, profBonus: pb, spellcastingAbility: spellAbility };
    }));

  const setCreatureLevel = (id, level) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const oldLv = Math.max(1, Math.min(20, parseInt(c.characterLevel, 10) || 1));
      const lv = Math.max(1, Math.min(20, parseInt(level, 10) || 1));
      const pb = PROF_BONUS[lv - 1];
      const curHd = c.hitDiceCurrent != null ? Number(c.hitDiceCurrent) : oldLv;
      const nextHd = lv > oldLv
        ? Math.min(lv, curHd + (lv - oldLv))
        : Math.min(lv, Math.max(0, curHd));
      const cls = c.characterClass;
      if (!cls) return { ...c, characterLevel: lv, profBonus: pb, hitDiceCurrent: nextHd };
      const newDefs = getClassResources(cls, lv);
      const updated = Object.fromEntries(
        Object.entries(newDefs).map(([k, def]) => {
          const existing = c.classResources?.[k];
          return [k, { ...def, current: existing ? Math.min(existing.current, def.max) : def.current }];
        })
      );
      return { ...c, characterLevel: lv, classResources: updated, profBonus: pb, hitDiceCurrent: nextHd };
    }));

  const updateClassResource = (id, key, newCurrent) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const res = c.classResources?.[key];
      if (!res) return c;
      return { ...c, classResources: { ...c.classResources, [key]: { ...res, current: Math.max(0, Math.min(res.max, newCurrent)) } } };
    }));

  const updateClassResourceMax = (id, key, newMax) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const res = c.classResources?.[key];
      if (!res) return c;
      const max = Math.max(0, parseInt(newMax) || 0);
      return { ...c, classResources: { ...c.classResources, [key]: { ...res, max, current: Math.min(res.current, max) } } };
    }));

  const applyRest = (id, restType) => {
    const target = creatures.find(c => c.id === id);
    if (target) {
      pushHistory(
        `${restType === 'long' ? 'Descanso Largo' : 'Descanso Corto'} en ${target.name}`,
        { toast: true, kind: 'heal' }
      );
    }
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const isBarbarian = /b[aá]rbaro|barbarian/i.test(String(c.characterClass || ''));
      const updatedResources = c.classResources
        ? Object.fromEntries(
            Object.entries(c.classResources).map(([k, v]) => {
              if (restType === 'short' && isBarbarian && k === 'rages') {
                return [k, { ...v, current: Math.min(v.max, (v.current ?? 0) + 1) }];
              }
              const shouldReset = restType === 'long' || (restType === 'short' && (v.restType === 'short' || v.restType === 'turn'));
              return [k, shouldReset ? { ...v, current: v.max } : v];
            })
          )
        : c.classResources;

      const updatedMechanics = Array.isArray(c.customMechanics)
        ? c.customMechanics.map(m => {
            if (!m.hasCharges) return m;
            const shouldReset =
              (restType === 'short' && m.recharge === 'short') ||
              (restType === 'long' && (m.recharge === 'short' || m.recharge === 'long' || m.recharge === 'dawn'));
            return shouldReset ? { ...m, chargesCurrent: m.chargesMax } : m;
          })
        : c.customMechanics;

      const isWarlock = /bruj|warlock/i.test(String(c.characterClass || ''));
      const slotReset = (restType === 'long' || (restType === 'short' && isWarlock))
        ? { spellSlotsUsed: {} }
        : {};

      const curExh = Number(c.exhaustionLevel) || 0;
      const nextExh = restType === 'long' && curExh > 0 ? Math.max(0, curExh - 1) : curExh;
      const cleanedConds = (c.conditions || []).filter(cond => {
        if (restType === 'long' && (cond === 'Inconsciente' || cond === 'Concentración')) return false;
        if (restType === 'long' && nextExh === 0 && cond === 'Agotado') return false;
        return true;
      });

      const isHuman = /humano|human/i.test(String(c.race || ''));
      const longRestVitals = restType === 'long'
        ? {
            currentHp: c.maxHp,
            tempHp: 0,
            deathSaves: { successes: 0, failures: 0 },
            conditions: cleanedConds,
            concentrationSpell: '',
            exhaustionLevel: nextExh,
            hitDiceCurrent: Math.max(1, Number(c.characterLevel) || 1),
            ...(isHuman ? { heroicInspiration: true } : {}),
          }
        : {};

      return { ...c, ...longRestVitals, ...slotReset, classResources: updatedResources, customMechanics: updatedMechanics };
    }));
  };

  const applyPartyRest = (restType) => {
    pushHistory(
      restType === 'long' ? 'Descanso Largo del grupo' : 'Descanso Corto del grupo',
      { toast: true, kind: 'heal' }
    );
    setCreatures(prev => prev.map(c => {
      const hasMech = Array.isArray(c.customMechanics) && c.customMechanics.some(m => m.hasCharges && m.recharge && m.recharge !== 'none');
      if (c.type !== 'player' && !hasMech) return c;

      const isBarbarian = /b[aá]rbaro|barbarian/i.test(String(c.characterClass || ''));
      const updatedResources = c.classResources
        ? Object.fromEntries(
            Object.entries(c.classResources).map(([k, v]) => {
              if (restType === 'short' && isBarbarian && k === 'rages') {
                return [k, { ...v, current: Math.min(v.max, (v.current ?? 0) + 1) }];
              }
              const shouldReset = restType === 'long' || (restType === 'short' && (v.restType === 'short' || v.restType === 'turn'));
              return [k, shouldReset ? { ...v, current: v.max } : v];
            })
          )
        : c.classResources;

      const updatedMechanics = Array.isArray(c.customMechanics)
        ? c.customMechanics.map(m => {
            if (!m.hasCharges) return m;
            const shouldReset =
              (restType === 'short' && m.recharge === 'short') ||
              (restType === 'long' && (m.recharge === 'short' || m.recharge === 'long' || m.recharge === 'dawn'));
            return shouldReset ? { ...m, chargesCurrent: m.chargesMax } : m;
          })
        : c.customMechanics;

      const isWarlock = /bruj|warlock/i.test(String(c.characterClass || ''));
      const slotReset = (c.type === 'player' && (restType === 'long' || (restType === 'short' && isWarlock)))
        ? { spellSlotsUsed: {} }
        : {};

      const curExh = Number(c.exhaustionLevel) || 0;
      const nextExh = (restType === 'long' && c.type === 'player' && curExh > 0) ? Math.max(0, curExh - 1) : curExh;
      const cleanedConds = (c.conditions || []).filter(cond => {
        if (restType === 'long' && (cond === 'Inconsciente' || cond === 'Concentración')) return false;
        if (restType === 'long' && nextExh === 0 && cond === 'Agotado') return false;
        return true;
      });

      const isHuman = /humano|human/i.test(String(c.race || ''));
      const longRestVitals = (restType === 'long' && c.type === 'player')
        ? {
            currentHp: c.maxHp,
            tempHp: 0,
            deathSaves: { successes: 0, failures: 0 },
            conditions: cleanedConds,
            concentrationSpell: '',
            exhaustionLevel: nextExh,
            hitDiceCurrent: Math.max(1, Number(c.characterLevel) || 1),
            ...(isHuman ? { heroicInspiration: true } : {}),
          }
        : {};

      return { ...c, ...longRestVitals, ...slotReset, classResources: updatedResources, customMechanics: updatedMechanics };
    }));
  };

  const toggleDeathSave = (id, type, index) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const cur = c.deathSaves[type];
      const nv  = cur > index ? index : index + 1;
      return { ...c, deathSaves: { ...c.deathSaves, [type]: nv } };
    }));

  const toggleBossStat = (id, statType, index) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id) return c;
      const arr = Array.isArray(c[statType])
        ? [...c[statType]]
        : Array.from({ length: c[statType]?.total || 3 }, (_, i) => i >= (c[statType]?.used || 0));
      arr[index] = !arr[index];
      return { ...c, [statType]: arr };
    }));

  // ── Turn navigation ──────────────────────────────────────────────────────

  // In combat mode, only inCombat creatures participate in turns.
  // Creatures sharing a groupId share a single turn slot.
  // turnIndex always references the full creatures array.
  const combatCreatures = viewMode === 'combat'
    ? creatures.filter(c => c.inCombat)
    : creatures;

  const turnUnits = (() => {
    const units = [];
    const seenGroups = new Map();
    for (const c of combatCreatures) {
      if (c.groupId) {
        if (!seenGroups.has(c.groupId)) {
          const unit = { key: `group:${c.groupId}`, groupId: c.groupId, first: c, members: [c] };
          seenGroups.set(c.groupId, unit);
          units.push(unit);
        } else {
          seenGroups.get(c.groupId).members.push(c);
        }
      } else {
        units.push({ key: c.id, groupId: null, first: c, members: [c] });
      }
    }
    return units;
  })();

  const findUnitIndexForTurn = (ti) => {
    if (ti < 0 || ti >= creatures.length) return -1;
    const cur = creatures[ti];
    if (!cur) return -1;
    return turnUnits.findIndex(u =>
      cur.groupId ? u.groupId === cur.groupId : u.first.id === cur.id
    );
  };

  const isUnitDefeatedNonPlayer = (unit) =>
    unit.members.every(m => m.type !== 'player' && m.currentHp <= 0);

  const nextTurn = useCallback(() => {
    if (!turnUnits.length) return;
    pushHistory('Avanzar turno');
    const currentPos = findUnitIndexForTurn(turnIndex);
    let nextPos = currentPos;
    let nr = round;
    let steps = 0;
    do {
      nextPos += 1;
      if (nextPos >= turnUnits.length) { nextPos = 0; nr++; }
      steps += 1;
    } while (skipDefeated && steps < turnUnits.length && isUnitDefeatedNonPlayer(turnUnits[nextPos]));

    const nextUnit = turnUnits[nextPos];
    const expiredNotices = [];
    for (const member of nextUnit.members) {
      const updates = {};
      if (member?.type === 'boss') {
        updates.legAct = Array.isArray(member.legAct)
          ? member.legAct.map(() => true)
          : Array.from({ length: member.legAct?.total || 3 }, () => true);
      }
      if (member?.classResources) {
        const hasTurnRes = Object.values(member.classResources).some(r => r.restType === 'turn' && r.current < r.max);
        if (hasTurnRes) {
          updates.classResources = Object.fromEntries(
            Object.entries(member.classResources).map(([k, v]) => [k, v.restType === 'turn' ? { ...v, current: v.max } : v])
          );
        }
      }
      if (member?.conditionDurations && Object.keys(member.conditionDurations).length > 0) {
        const nextDurations = { ...member.conditionDurations };
        let nextConditions = [...(member.conditions || [])];
        const expiredHere = [];
        let changed = false;
        Object.entries(member.conditionDurations).forEach(([cond, rem]) => {
          const n = parseInt(rem, 10) || 0;
          if (n <= 1) {
            delete nextDurations[cond];
            if (nextConditions.includes(cond)) {
              nextConditions = nextConditions.filter(x => x !== cond);
              expiredHere.push(cond);
            }
            changed = true;
          } else {
            nextDurations[cond] = n - 1;
            changed = true;
          }
        });
        if (changed) {
          updates.conditionDurations = nextDurations;
          updates.conditions = nextConditions;
          if (expiredHere.includes('Concentración')) {
            updates.concentrationSpell = '';
          }
          if (expiredHere.length > 0) {
            expiredNotices.push(`${expiredHere.join(', ')} en ${member.name}`);
          }
        }
      }
      if (Object.keys(updates).length > 0) {
        updateCreature(member.id, updates);
      }
    }
    if (expiredNotices.length > 0) {
      setActionToast({
        id: generateId(),
        text: `⏱ Expiró: ${expiredNotices.join(' · ')}`,
        kind: 'info',
        canUndo: true,
      });
    }
    const ni = creatures.findIndex(c => c.id === nextUnit.first.id);
    setTurnIndex(ni >= 0 ? ni : 0);
    setRound(nr);
  }, [turnUnits, creatures, turnIndex, round, skipDefeated, pushHistory]);

  const prevTurn = useCallback(() => {
    if (!turnUnits.length) return;
    pushHistory('Retroceder turno');
    const currentPos = findUnitIndexForTurn(turnIndex);
    let prevPos = currentPos;
    let pr = round;
    let steps = 0;
    do {
      prevPos -= 1;
      if (prevPos < 0) {
        if (pr > 1) { pr--; prevPos = turnUnits.length - 1; }
        else { setTurnIndex(-1); return; }
      }
      steps += 1;
    } while (skipDefeated && steps < turnUnits.length && isUnitDefeatedNonPlayer(turnUnits[prevPos]));

    const prevUnit = turnUnits[prevPos];
    const pi = creatures.findIndex(c => c.id === prevUnit.first.id);
    setTurnIndex(pi >= 0 ? pi : -1);
    setRound(pr);
  }, [turnUnits, creatures, turnIndex, round, skipDefeated, pushHistory]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────

  useEffect(() => {
    if (!shortcutsEnabled || viewMode !== 'combat') return;
    const onKey = (e) => {
      const target = e.target;
      const isTextField =
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
        target.isContentEditable;
      if (isTextField) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); nextTurn(); return; }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); prevTurn(); return; }
      // Avoid hijacking Space when focused on a button or link
      if (e.key === ' ' && !['BUTTON', 'A'].includes(target.tagName)) {
        e.preventDefault();
        nextTurn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextTurn, prevTurn, shortcutsEnabled, viewMode]);

  // ── View mode (module / combat) ──────────────────────────────────────────

  const enterCombat = () => {
    setCreatures(prev => {
      // Respect manual inCombat selection if any; otherwise include creatures with initiative ≠ 0 (or all if none have initiative)
      const hasManual = prev.some(c => c.inCombat);
      const hasNonZeroInit = prev.some(c => (Number(c.initiative) || 0) !== 0);
      const marked = prev.map(c => ({
        ...c,
        inCombat: hasManual
          ? (c.inCombat || (Number(c.initiative) || 0) !== 0)
          : (hasNonZeroInit ? (Number(c.initiative) || 0) !== 0 : true),
      }));
      // Sort: inCombat first (by initiative desc), then rest
      return marked.sort((a, b) => {
        if (a.inCombat && !b.inCombat) return -1;
        if (!a.inCombat && b.inCombat) return 1;
        return (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
      });
    });
    setViewMode('combat');
    setTurnIndex(-1);
    setRound(1);
  };

  const exitCombat = () => {
    setViewMode('module');
    setTurnIndex(-1);
    setRound(1);
  };

  const resumeCombat = (savedRound = 1, savedTurnIndex = 0) => {
    setViewMode('combat');
    setRound(Math.max(1, Number(savedRound) || 1));
    setTurnIndex(Math.max(0, Number(savedTurnIndex) || 0));
  };

  const toggleInCombat = (id) =>
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, inCombat: !c.inCombat } : c));

  // ── Utility actions ──────────────────────────────────────────────────────

  const startCombatFromMap = (placedIds = []) => {
    const placedSet = new Set(Array.isArray(placedIds) ? placedIds : []);
    setCreatures(prev => {
      const usePlaced = placedSet.size > 0;
      const playerGroupIds = new Set(
        prev.filter(c => c.type === 'player' && c.groupId).map(c => c.groupId)
      );
      const groupRolls = new Map();

      const updated = prev.map(c => {
        const isInMap = usePlaced ? placedSet.has(c.id) : true;
        if (!isInMap) {
          return { ...c, inCombat: false };
        }
        // Keep player initiative (and player-led companion blocks) untouched
        if (c.type === 'player' || (c.groupId && playerGroupIds.has(c.groupId))) {
          return { ...c, inCombat: true };
        }
        if (c.groupId) {
          if (!groupRolls.has(c.groupId)) {
            groupRolls.set(c.groupId, rollQuickInitiative(c.stats));
          }
          return { ...c, inCombat: true, initiative: groupRolls.get(c.groupId) };
        }
        return { ...c, inCombat: true, initiative: rollQuickInitiative(c.stats) };
      });

      return updated.sort((a, b) => {
        if (a.inCombat && !b.inCombat) return -1;
        if (!a.inCombat && b.inCombat) return 1;
        return (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
      });
    });
    setViewMode('combat');
    setRound(r => (viewMode === 'combat' ? r : 1));
    setTurnIndex(0);
  };

  const sortInitiative = () => {
    setCreatures(prev => [...prev].sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0)));
    setTurnIndex(-1);
    setRound(1);
  };

  const applyInitiativeUpdates = useCallback((updatesById = {}, { sort = true, resetTurnToFirst = false } = {}) => {
    const activeIdBefore = turnIndex >= 0 ? creatures[turnIndex]?.id : null;
    const rawEntries = Object.entries(updatesById || {});
    let nextCreaturesList = null;

    setCreatures(prev => {
      const groupInits = new Map();
      if (rawEntries.length > 0) {
        const updateMap = new Map(rawEntries.map(([id, val]) => [id, Math.round(Number(val) || 0)]));
        prev.forEach(c => {
          if (updateMap.has(c.id) && c.groupId) {
            groupInits.set(c.groupId, updateMap.get(c.id));
          }
        });
      }
      const updated = prev.map(c => {
        if (updatesById && Object.prototype.hasOwnProperty.call(updatesById, c.id)) {
          return { ...c, initiative: Math.round(Number(updatesById[c.id]) || 0) };
        }
        if (c.groupId && groupInits.has(c.groupId)) {
          return { ...c, initiative: groupInits.get(c.groupId) };
        }
        return c;
      });
      if (sort) {
        updated.sort((a, b) => {
          if (a.inCombat && !b.inCombat) return -1;
          if (!a.inCombat && b.inCombat) return 1;
          const initDiff = (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
          if (initDiff !== 0) return initDiff;
          const modDiff = getCreatureInitiativeDetails(b).totalMod - getCreatureInitiativeDetails(a).totalMod;
          if (modDiff !== 0) return modDiff;
          return String(a.name || '').localeCompare(String(b.name || ''));
        });
      }
      nextCreaturesList = updated;
      return updated;
    });

    if (turnIndex >= 0) {
      if (resetTurnToFirst) {
        setTurnIndex(0);
      } else if (activeIdBefore) {
        // Defer lookup to next tick? We can compute synchronously against current creatures with same sort!
        const nextSim = [...creatures].map(c => {
          if (updatesById && Object.prototype.hasOwnProperty.call(updatesById, c.id)) {
            return { ...c, initiative: Math.round(Number(updatesById[c.id]) || 0) };
          }
          return c;
        });
        if (sort) {
          nextSim.sort((a, b) => {
            if (a.inCombat && !b.inCombat) return -1;
            if (!a.inCombat && b.inCombat) return 1;
            const initDiff = (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
            if (initDiff !== 0) return initDiff;
            const modDiff = getCreatureInitiativeDetails(b).totalMod - getCreatureInitiativeDetails(a).totalMod;
            if (modDiff !== 0) return modDiff;
            return String(a.name || '').localeCompare(String(b.name || ''));
          });
        }
        const ni = nextSim.findIndex(c => c.id === activeIdBefore);
        if (ni >= 0) setTurnIndex(ni);
      }
    }
    return nextCreaturesList;
  }, [creatures, turnIndex]);

  const reorderCombatCreatures = useCallback((orderedIds = []) => {
    if (!Array.isArray(orderedIds) || orderedIds.length < 2) return;
    const activeIdBefore = turnIndex >= 0 ? creatures[turnIndex]?.id : null;
    const idSet = new Set(orderedIds);
    const byId = new Map(creatures.map(c => [c.id, c]));
    const orderedObjects = orderedIds.map(id => byId.get(id)).filter(Boolean);
    if (orderedObjects.length < 2) return;

    let cursor = 0;
    const nextList = creatures.map(c => {
      if (idSet.has(c.id)) {
        const replacement = orderedObjects[cursor];
        cursor += 1;
        return replacement || c;
      }
      return c;
    });
    setCreatures(nextList);
    if (turnIndex >= 0 && activeIdBefore) {
      const ni = nextList.findIndex(c => c.id === activeIdBefore);
      if (ni >= 0) setTurnIndex(ni);
    }
  }, [creatures, turnIndex]);

  const startOrReorderCombat = (configMap, enterCombatMode = true) => {
    const alreadyInCombat = viewMode === 'combat';
    const activeBeforeId = alreadyInCombat && turnIndex >= 0 ? creatures[turnIndex]?.id : null;
    const activeBeforeGroup = alreadyInCombat && turnIndex >= 0 ? creatures[turnIndex]?.groupId : null;

    const result = [];
    const handledGroups = new Set();

    for (const c of creatures) {
      if (c.groupId) {
        if (handledGroups.has(c.groupId)) continue;
        handledGroups.add(c.groupId);

        const members = creatures.filter(x => x.groupId === c.groupId);
        const cfg = configMap[`group:${c.groupId}`];
        if (!cfg) {
          result.push(...members);
          continue;
        }

        const included = Boolean(cfg.included);
        const rawInit = String(cfg.initiative ?? '').trim();
        const parsedInit = rawInit === '' ? NaN : parseInt(rawInit, 10);
        const finalInit = included
          ? (Number.isNaN(parsedInit) ? 1 : parsedInit)
          : (Number.isNaN(parsedInit) ? (c.initiative || 0) : parsedInit);
        const hasPlayerInGroup = members.some(m => m.type === 'player');
        const distinctBaseNames = new Set(members.map(m => m.name.replace(/\s+\d+$/, '').trim().toLowerCase()));
        const isLinkedMixedGroup = hasPlayerInGroup || distinctBaseNames.size > 1;
        const targetQty = isLinkedMixedGroup
          ? members.length
          : Math.max(1, Math.min(20, parseInt(cfg.quantity, 10) || members.length));
        const gName = c.groupName || c.name.replace(/\s+\d+$/, '');

        let nextMembers = members.map(m => ({
          ...m,
          initiative: finalInit,
          inCombat: included,
        }));

        if (targetQty > nextMembers.length) {
          let maxNum = nextMembers.length;
          for (const m of nextMembers) {
            const match = m.name.match(/(\d+)\s*$/);
            if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
          }
          const base = deepClone(nextMembers[0]);
          for (let i = nextMembers.length; i < targetQty; i++) {
            maxNum += 1;
            nextMembers.push({
              ...deepClone(base),
              id: generateId(),
              name: `${gName} ${maxNum}`,
              groupId: c.groupId,
              groupName: gName,
              currentHp: base.maxHp,
              tempHp: 0,
              conditions: [],
              initiative: finalInit,
              inCombat: included,
            });
          }
        } else if (targetQty < nextMembers.length) {
          nextMembers = nextMembers.slice(0, targetQty);
        }

        if (nextMembers.length === 1) {
          const single = { ...nextMembers[0] };
          delete single.groupId;
          delete single.groupName;
          single.name = gName;
          result.push(single);
        } else {
          result.push(...nextMembers);
        }
      } else {
        const cfg = configMap[c.id];
        if (!cfg) {
          result.push(c);
          continue;
        }

        const included = Boolean(cfg.included);
        const rawInit = String(cfg.initiative ?? '').trim();
        const parsedInit = rawInit === '' ? NaN : parseInt(rawInit, 10);
        const finalInit = included
          ? (Number.isNaN(parsedInit) ? 1 : parsedInit)
          : (Number.isNaN(parsedInit) ? (c.initiative || 0) : parsedInit);
        const targetQty = c.type === 'player'
          ? 1
          : Math.max(1, Math.min(20, parseInt(cfg.quantity, 10) || 1));

        if (targetQty > 1) {
          const newGroupId = generateId();
          const gName = c.name.replace(/\s+\d+$/, '').trim() || c.name;
          const first = {
            ...c,
            name: `${gName} 1`,
            groupId: newGroupId,
            groupName: gName,
            initiative: finalInit,
            inCombat: included,
          };
          result.push(first);
          const base = deepClone(c);
          for (let i = 2; i <= targetQty; i++) {
            result.push({
              ...deepClone(base),
              id: generateId(),
              name: `${gName} ${i}`,
              groupId: newGroupId,
              groupName: gName,
              currentHp: base.maxHp,
              tempHp: 0,
              conditions: [],
              initiative: finalInit,
              inCombat: included,
            });
          }
        } else {
          result.push({
            ...c,
            initiative: finalInit,
            inCombat: included,
          });
        }
      }
    }

    const sorted = result.sort((a, b) => {
      if (a.inCombat && !b.inCombat) return -1;
      if (!a.inCombat && b.inCombat) return 1;
      return (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
    });

    setCreatures(sorted);
    if (enterCombatMode) setViewMode('combat');

    if (alreadyInCombat && activeBeforeId) {
      let nextIdx = sorted.findIndex(x => x.id === activeBeforeId && x.inCombat);
      if (nextIdx < 0 && activeBeforeGroup) {
        nextIdx = sorted.findIndex(x => x.groupId === activeBeforeGroup && x.inCombat);
      }
      setTurnIndex(nextIdx);
      // Preserve current round while already in combat
    } else {
      const hasCombatants = sorted.some(x => x.inCombat !== false);
      setTurnIndex(enterCombatMode && hasCombatants ? 0 : -1);
      setRound(1);
    }
  };

  const clearNPCs = () => {
    if (window.confirm('¿Seguro que quieres eliminar a todos los enemigos y PNJ?')) {
      pushHistory('Enemigos y PNJs eliminados', { toast: true, kind: 'warn' });
      setCreatures(prev => prev.filter(c => c.type === 'player'));
      setTurnIndex(-1);
      setRound(1);
    }
  };

  const resetCombat = () => {
    if (window.confirm('¿Reiniciar turnos y rondas? Los personajes se mantendrán.')) {
      pushHistory('Combate reiniciado', { toast: true, kind: 'info' });
      setTurnIndex(-1);
      setRound(1);
      setCreatures(prev => prev.map(c => {
        if (c.type !== 'boss') return c;
        return {
          ...c,
          legAct: Array.isArray(c.legAct) ? c.legAct.map(() => true) : Array.from({ length: c.legAct?.total  || 3 }, () => true),
          legRes: Array.isArray(c.legRes) ? c.legRes.map(() => true) : Array.from({ length: c.legRes?.total  || 3 }, () => true),
        };
      }));
    }
  };

  const exportCombat = () => {
    if (!creatures.length) { alert('No hay entidades en el combate para exportar.'); return; }
    const blob = new Blob([JSON.stringify({ creatures, round, turnIndex }, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', 'combate_guardado.json');
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const importEncounterCreatures = (importedList, { mode = 'append', round: nextRound = 1, turnIndex: nextTurn = -1, onCreatedIds = null } = {}) => {
    if (!Array.isArray(importedList) || importedList.length === 0) return 0;

    // Preserve pre-existing groups when restoring a JSON backup (remap groupId to avoid collisions on append)
    const groupIdMap = new Map();
    const expanded = [];
    for (const raw of importedList) {
      const type = raw.type || 'enemy';
      const hasExistingGroup = Boolean(raw.groupId);
      const qty = (type === 'player' || hasExistingGroup)
        ? 1
        : Math.max(1, Math.min(20, parseInt(raw.quantity, 10) || 1));
      const useGroup = hasExistingGroup || Boolean((raw.grouped !== undefined ? raw.grouped : qty > 1) && qty > 1 && type !== 'player');

      let groupId = null;
      let groupName = null;
      if (hasExistingGroup) {
        if (!groupIdMap.has(raw.groupId)) groupIdMap.set(raw.groupId, generateId());
        groupId = groupIdMap.get(raw.groupId);
        groupName = raw.groupName || String(raw.name || 'Criatura').replace(/\s+\d+$/, '').trim();
      } else if (useGroup) {
        groupId = generateId();
        groupName = String(raw.name || 'Criatura').trim();
      }

      let init = Number(raw.initiative) || 0;
      if (mode !== 'replace' && viewMode === 'combat' && type !== 'player' && init === 0) {
        init = rollQuickInitiative(raw.stats);
      }

      const legActTotal = Array.isArray(raw.legAct) ? raw.legAct.length : 3;
      const legResTotal = Array.isArray(raw.legRes) ? raw.legRes.length : 3;

      for (let i = 0; i < qty; i++) {
        const displayName = qty > 1 ? `${String(raw.name || 'Criatura').trim()} ${i + 1}` : String(raw.name || 'Criatura').trim();
        const instanceInit = (mode !== 'replace' && !useGroup && viewMode === 'combat' && type !== 'player' && (Number(raw.initiative) || 0) === 0)
          ? rollQuickInitiative(raw.stats)
          : init;

        const resolvedInCombat = typeof raw.inCombat === 'boolean'
          ? raw.inCombat
          : (viewMode === 'combat' ? true : (type !== 'player'));

        const built = normalizeCreature({
          ...deepClone(raw),
          id: generateId(),
          name: displayName,
          type,
          ...(groupId ? { groupId, groupName } : {}),
          initiative: instanceInit,
          inCombat: resolvedInCombat,
          legAct: type === 'boss'
            ? (Array.isArray(raw.legAct) ? [...raw.legAct] : Array.from({ length: legActTotal }, () => true))
            : raw.legAct,
          legRes: type === 'boss'
            ? (Array.isArray(raw.legRes) ? [...raw.legRes] : Array.from({ length: legResTotal }, () => true))
            : raw.legRes,
        });
        delete built.quantity;
        delete built.grouped;
        expanded.push(built);
      }
    }

    if (mode === 'replace') {
      setCreatures(expanded);
      setRound(Math.max(1, parseInt(nextRound, 10) || 1));
      const safeTurn = typeof nextTurn === 'number' && nextTurn >= -1 && nextTurn < expanded.length ? nextTurn : -1;
      setTurnIndex(safeTurn);
    } else {
      setCreatures(prev => {
        const updated = [...prev, ...expanded];
        return (viewMode === 'combat' && turnIndex === -1)
          ? updated.sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0))
          : updated;
      });
    }

    if (typeof onCreatedIds === 'function') {
      onCreatedIds(expanded.map(e => e.id));
    }
    return expanded.length;
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (Array.isArray(data)) {
          if (!data.every(p => p.name && p.type)) throw new Error('El array no tiene el formato esperado');
          const imp = data.map(p => normalizeCreature({ ...p, id: generateId(), inCombat: viewMode === 'combat' ? true : Boolean(p.inCombat) }));
          setCreatures(prev => {
            const u = [...prev, ...imp];
            return turnIndex === -1 ? u.sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0)) : u;
          });
        } else if (data.creatures && Array.isArray(data.creatures)) {
          if (!data.creatures.every(c => c.name && c.type)) throw new Error('Criaturas con formato inválido');
          const normalized = data.creatures.map(c => normalizeCreature(c));
          setCreatures(normalized);
          setRound(Math.max(1, parseInt(data.round, 10) || 1));
          const safeTurn = typeof data.turnIndex === 'number' && data.turnIndex >= -1 && data.turnIndex < normalized.length
            ? data.turnIndex
            : -1;
          setTurnIndex(safeTurn);
        } else {
          throw new Error('El archivo no tiene el formato esperado');
        }
      } catch (err) {
        alert(`Error al leer el archivo: ${err.message}`);
      }
    };
    reader.readAsText(file);
    event.target.value = null;
  };

  // ── Computed ─────────────────────────────────────────────────────────────

  const linkCreaturesIntoGroup = (itemKeys, customName = '') => {
    const keySet = new Set(Array.isArray(itemKeys) ? itemKeys : []);
    if (keySet.size === 0) return null;
    pushHistory(customName.trim() ? `Grupo vinculado: ${customName.trim()}` : 'Unidades vinculadas', { toast: true, kind: 'ok' });

    let createdGroupId = null;
    setCreatures(prev => {
      const selected = [];
      let firstIdx = -1;
      prev.forEach((c, idx) => {
        const match = keySet.has(`single:${c.id}`) || (c.groupId && keySet.has(`group:${c.groupId}`));
        if (match) {
          if (firstIdx === -1) firstIdx = idx;
          selected.push(c);
        }
      });
      if (selected.length < 2) return prev;

      const selectedIds = new Set(selected.map(c => c.id));
      // Put PJ(s) first inside the linked group so PJ + companion inherits PJ styling & initiative
      const orderedSelected = [
        ...selected.filter(c => c.type === 'player'),
        ...selected.filter(c => c.type !== 'player'),
      ];

      const lead = orderedSelected[0];
      const baseNames = [...new Set(orderedSelected.map(c => c.name.replace(/\s+\d+$/, '').trim()).filter(Boolean))];
      const resolvedName = customName.trim() || (
        baseNames.length === 1
          ? baseNames[0]
          : orderedSelected.length === 2
            ? `${orderedSelected[0].name} + ${orderedSelected[1].name}`
            : `${lead.name} + ${orderedSelected.length - 1}`
      );

      const newGroupId = generateId();
      createdGroupId = newGroupId;
      const sharedInit = lead.initiative ?? 0;

      const linkedBlock = orderedSelected.map(c => ({
        ...c,
        groupId: newGroupId,
        groupName: resolvedName,
        initiative: sharedInit,
      }));

      // Remove selected items from their old slots and insert contiguous block at firstIdx
      const before = prev.slice(0, firstIdx).filter(c => !selectedIds.has(c.id));
      const after  = prev.slice(firstIdx).filter(c => !selectedIds.has(c.id));
      const merged = [...before, ...linkedBlock, ...after];

      // Dissolve any leftover old group that now has only 1 member
      const counts = {};
      for (const c of merged) {
        if (c.groupId) counts[c.groupId] = (counts[c.groupId] || 0) + 1;
      }
      return merged.map(c => {
        if (c.groupId && counts[c.groupId] === 1) {
          const copy = { ...c };
          delete copy.groupId;
          delete copy.groupName;
          return copy;
        }
        return c;
      });
    });
    return createdGroupId;
  };

  const unlinkGroup = (groupId) => {
    if (!groupId) return;
    pushHistory('Grupo separado', { toast: true, kind: 'info' });
    setCreatures(prev => prev.map(c => {
      if (c.groupId !== groupId) return c;
      const copy = { ...c };
      delete copy.groupId;
      delete copy.groupName;
      return copy;
    }));
  };

  const unlinkCreatureFromGroup = (creatureId) => {
    if (!creatureId) return;
    const targetName = creatures.find(c => c.id === creatureId)?.name;
    pushHistory(targetName ? `${targetName} separado del grupo` : 'Separado del grupo', { toast: true, kind: 'info' });
    setCreatures(prev => {
      const target = prev.find(c => c.id === creatureId);
      if (!target?.groupId) return prev;
      const oldGroupId = target.groupId;
      const remaining = prev.filter(c => c.groupId === oldGroupId && c.id !== creatureId);
      return prev.map(c => {
        if (c.id === creatureId || (c.groupId === oldGroupId && remaining.length <= 1)) {
          const copy = { ...c };
          delete copy.groupId;
          delete copy.groupName;
          return copy;
        }
        return c;
      });
    });
  };

  const reorderPrepItems = (fromKeysInput, toKey, position = 'before') => {
    if (viewMode !== 'module' || !fromKeysInput || !toKey) return;
    const fromKeys = Array.isArray(fromKeysInput) ? fromKeysInput : [fromKeysInput];
    const fromSet = new Set(fromKeys);
    if (fromSet.size === 0 || fromSet.has(toKey)) return;

    setCreatures(prev => {
      const blocks = [];
      const groupMap = new Map();
      for (const c of prev) {
        if (c.groupId) {
          const gKey = `group:${c.groupId}`;
          if (!groupMap.has(gKey)) {
            const blk = { key: gKey, items: [c] };
            groupMap.set(gKey, blk);
            blocks.push(blk);
          } else {
            groupMap.get(gKey).items.push(c);
          }
        } else {
          blocks.push({ key: `single:${c.id}`, items: [c] });
        }
      }

      const movedBlocks = blocks.filter(b => fromSet.has(b.key));
      if (movedBlocks.length === 0) return prev;
      const remaining = blocks.filter(b => !fromSet.has(b.key));

      const toIdx = remaining.findIndex(b => b.key === toKey);
      if (toIdx < 0) return prev;
      const insertAt = position === 'after' ? toIdx + 1 : toIdx;
      remaining.splice(insertAt, 0, ...movedBlocks);

      return remaining.flatMap(b => b.items);
    });
  };

  // ── Companion / Familiar / Summon in block with owner PJ ──────────────────
  const summonCompanion = (ownerId, companionDef) => {
    if (!ownerId || !companionDef) return;
    setCreatures(prev => {
      const owner = prev.find(c => c.id === ownerId);
      if (!owner) return prev;
      const payload = buildCompanionCreaturePayload(companionDef, owner);
      const existing = prev.find(
        c => c.companionOf === ownerId && c.companionEntryId === companionDef.id
      );
      if (existing) {
        // Sync/update existing companion stats to owner's current level
        const hpDelta = payload.maxHp - (existing.maxHp || 0);
        const nextCurrent = Math.max(0, Math.min(payload.maxHp, (existing.currentHp ?? payload.maxHp) + Math.max(0, hpDelta)));
        return prev.map(c => c.id === existing.id ? {
          ...c,
          name: payload.name,
          ac: payload.ac,
          maxHp: payload.maxHp,
          currentHp: nextCurrent,
          speed: payload.speed,
          monsterType: payload.monsterType,
          stats: { ...payload.stats },
          weapons: deepClone(payload.weapons),
          actionDescription: payload.actionDescription,
          initiative: owner.initiative ?? c.initiative,
          controlledBy: owner.id,
          ...(companionDef.token !== undefined ? { token: companionDef.token } : {}),
          ...(companionDef.tokenFrame !== undefined ? { tokenFrame: companionDef.tokenFrame } : {}),
          ...(companionDef.tokenMode !== undefined ? { tokenMode: companionDef.tokenMode } : {}),
        } : c);
      }

      const groupId = owner.groupId || generateId();
      const groupName = owner.groupName || owner.name;
      const ownerLv = Math.max(1, Math.min(20, Number(owner.characterLevel) || 1));
      const ownerPb = Number(owner.profBonus) || PROF_BONUS[ownerLv - 1] || 2;
      const companionCreature = {
        id: generateId(),
        name: payload.name,
        type: 'neutral',
        groupId,
        groupName,
        initiative: owner.initiative ?? 0,
        maxHp: payload.maxHp,
        currentHp: payload.maxHp,
        tempHp: 0,
        ac: payload.ac,
        speed: payload.speed,
        inCombat: viewMode === 'combat' || Boolean(owner.inCombat),
        conditions: [],
        resistances: Array.isArray(payload.resistances) ? [...payload.resistances] : [],
        immunities: Array.isArray(payload.immunities) ? [...payload.immunities] : [],
        vulnerabilities: Array.isArray(payload.vulnerabilities) ? [...payload.vulnerabilities] : [],
        legRes: [],
        legAct: [],
        deathSaves: { successes: 0, failures: 0 },
        stats: { ...payload.stats },
        weapons: deepClone(payload.weapons),
        spells: Array.isArray(payload.spells) ? [...payload.spells] : [],
        actionDescription: payload.actionDescription,
        showDetails: false,
        showSpells: false,
        legendaryActionsText: '',
        lairActionsText: '',
        photoUrl: '',
        token: companionDef.token ?? payload.token ?? '',
        tokenFrame: companionDef.tokenFrame ?? payload.tokenFrame ?? 'auto',
        tokenMode: companionDef.tokenMode ?? payload.tokenMode ?? 'circle',
        backgroundLore: `Compañero de ${owner.name}`,
        notes: [],
        customMechanics: [],
        characterClass: '',
        characterLevel: owner.characterLevel || 1,
        characterSubclass: '',
        classResources: {},
        savingThrowProfs: payload.savingThrowProfs
          ? { str: false, dex: false, con: false, int: false, wis: false, cha: false, ...payload.savingThrowProfs }
          : { str: false, dex: false, con: false, int: false, wis: false, cha: false },
        skillProfs: {},
        profBonus: ownerPb,
        spellcastingAbility: '',
        race: '',
        background: '',
        feats: [],
        fightingStyles: [],
        items: [],
        gold: 0, silver: 0, electrum: 0, copper: 0,
        monsterType: payload.monsterType,
        cr: payload.cr || '',
        controlledBy: owner.id,
        companionOf: owner.id,
        companionEntryId: companionDef.id,
      };

      const withGroup = prev.map(c =>
        c.id === ownerId ? { ...c, groupId, groupName } : c
      );

      // Insert right after the last member of this owner's group
      let insertIdx = withGroup.findIndex(c => c.id === ownerId);
      for (let i = insertIdx + 1; i < withGroup.length; i++) {
        if (withGroup[i].groupId === groupId) insertIdx = i;
      }
      const next = [...withGroup];
      next.splice(insertIdx + 1, 0, companionCreature);
      const curTurnIdx = latestStateRef.current.turnIndex;
      if (curTurnIdx >= 0 && insertIdx + 1 <= curTurnIdx) {
        setTurnIndex(t => (t >= 0 && insertIdx + 1 <= t ? t + 1 : t));
      }
      return next;
    });
  };

  const dismissCompanion = (ownerId, companionEntryId) => {
    setCreatures(prev => {
      const removedIdx = prev.findIndex(
        c => c.companionOf === ownerId && c.companionEntryId === companionEntryId
      );
      if (removedIdx < 0) return prev;
      const target = prev[removedIdx];
      const curTurnIdx = latestStateRef.current.turnIndex;
      if (curTurnIdx >= 0) {
        if (removedIdx < curTurnIdx) {
          setTurnIndex(t => Math.max(0, t - 1));
        } else if (removedIdx === curTurnIdx) {
          const nextLen = prev.length - 1;
          setTurnIndex(t => Math.min(t, Math.max(-1, nextLen - 1)));
        }
      }
      const targetGroupId = target.groupId;
      const filtered = prev.filter(c => c.id !== target.id);
      if (!targetGroupId) return filtered;
      const remainingInGroup = filtered.filter(c => c.groupId === targetGroupId);
      if (remainingInGroup.length <= 1) {
        return filtered.map(c => c.groupId === targetGroupId ? { ...c, groupId: null, groupName: null } : c);
      }
      return filtered;
    });
  };

  // nextCreatureIndex in full creatures array (respecting grouped turns & skipDefeated)
  const nextCreatureIndex = (() => {
    if (turnUnits.length === 0 || turnIndex < 0) return -1;
    const currentPos = findUnitIndexForTurn(turnIndex);
    if (currentPos < 0) return -1;
    let nextPos = currentPos;
    let steps = 0;
    do {
      nextPos = (nextPos + 1) % turnUnits.length;
      steps += 1;
    } while (skipDefeated && steps < turnUnits.length && isUnitDefeatedNonPlayer(turnUnits[nextPos]));
    const nextUnit = turnUnits[nextPos];
    return creatures.findIndex(c => c.id === nextUnit.first.id);
  })();

  const autoAssignMissingTokens = useCallback(() => {
    const current = latestStateRef.current.creatures || [];
    const missingCount = current.filter(c => c && c.type !== 'player' && !c.token).length;
    if (missingCount === 0) return 0;

    pushHistory(`Auto-peanas (${missingCount})`, { toast: true, kind: 'ok' });
    const seenByBaseName = new Map();
    setCreatures(prev => prev.map(c => {
      if (!c || c.type === 'player' || c.token) return c;
      const baseKey = String(c.name || '').replace(/\s+\d+\s*$/, '').trim().toLowerCase();
      const idx = seenByBaseName.get(baseKey) || 0;
      seenByBaseName.set(baseKey, idx + 1);
      const match = resolveTokenForCreature(c, idx);
      if (!match) return c;
      return {
        ...c,
        token: match.token,
        tokenFrame: match.tokenFrame,
        tokenMode: match.tokenMode,
      };
    }));
    return missingCount;
  }, [pushHistory]);

  return {
    // State
    creatures, round, turnIndex, viewMode, skipDefeated, setSkipDefeated, hpFlash, concCheck, concCheckQueue, setConcCheck, clearConcChecks, fileInputRef,
    // Undo / Redo & Toast
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    undoLabel: historyMeta.undoLabel,
    redoLabel: historyMeta.redoLabel,
    undo,
    redo,
    actionToast,
    dismissToast,
    // Computed
    nextCreatureIndex, combatCreatures,
    // Creature handlers
    handleAddCreature, removeCreature, duplicateCreature, autoAssignMissingTokens,
    addMemberToGroup, removeGroup, updateGroupInitiative, updateGroupName, toggleGroupInCombat, restoreAllHp,
    updateCreature, updateStat, updateWeapon, addWeapon, removeWeapon, addSpell, addSpells, removeSpell,
    addItem, addItemToCreature, removeItem, updateItem,
    addNote, removeNote, updateNote,
    // HP & condition handlers
    applyHpChange,
    toggleCondition, setConditionDuration, toggleResistance, toggleImmunity, toggleVulnerability,
    toggleArmorProf, toggleWeaponProf, toggleSavingThrowProf, toggleSkillProf,
    toggleDeathSave, toggleBossStat,
    // Class resource & cleanup handlers
    setCharacterClass, setCreatureLevel, updateClassResource, updateClassResourceMax, syncClassResources, cleanEmptyWeapons, applyRest, applyPartyRest,
    // Turn handlers
    nextTurn, prevTurn,
    // View mode handlers
    enterCombat, exitCombat, resumeCombat, toggleInCombat, startCombatFromMap,
    // Utility handlers
    summonCompanion, dismissCompanion,
    sortInitiative, applyInitiativeUpdates, reorderCombatCreatures, startOrReorderCombat, reorderPrepItems, linkCreaturesIntoGroup, unlinkGroup, unlinkCreatureFromGroup, clearNPCs, resetCombat, exportCombat, handleFileUpload, importEncounterCreatures,
  };
}

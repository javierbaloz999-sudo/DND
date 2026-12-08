import { useState, useEffect, useCallback, useRef } from 'react';
import { generateId } from '../utils/index.jsx';
import { getClassResources, CLASS_PROF_DEFAULTS, CLASS_SAVE_PROFS, CLASS_SPELL_ABILITY, PROF_BONUS, BACKGROUND_SKILL_PROFS, RACE_SKILL_PROFS, RACES } from '../constants/index.js';

const load = (key, fallback) => {
  const s = localStorage.getItem(key);
  return s ? JSON.parse(s) : fallback;
};

export function useCombatLogic() {
  const [creatures,     setCreatures]    = useState(() => load('dndTracker_React', []));
  const [round,         setRound]        = useState(() => load('dndTracker_Round', 1));
  const [turnIndex,     setTurnIndex]    = useState(() => load('dndTracker_Turn',  -1));
  const [viewMode,      setViewMode]     = useState(() => load('dndTracker_ViewMode', 'module'));
  const [hpFlash,       setHpFlash]      = useState({});
  const [concCheck,     setConcCheck]    = useState(null);

  const fileInputRef = useRef(null);

  // Persist on every relevant change
  useEffect(() => {
    localStorage.setItem('dndTracker_React',     JSON.stringify(creatures));
    localStorage.setItem('dndTracker_Round',     JSON.stringify(round));
    localStorage.setItem('dndTracker_Turn',      JSON.stringify(turnIndex));
    localStorage.setItem('dndTracker_ViewMode',  JSON.stringify(viewMode));
  }, [creatures, round, turnIndex, viewMode]);

  // ── Creature management ──────────────────────────────────────────────────

  const handleAddCreature = (form) => {
    const { name, type, initiative, hp, ac, quantity, legActCount, legResCount, template, race, background, characterClass: formClass, stats: formStats, level: formLevel } = form;
    if (!name) return;
    const maxHp        = parseInt(hp)          || 0;
    const qty          = Math.max(1, Math.min(20,  parseInt(quantity)    || 1));
    const legActTotal  = Math.max(1, Math.min(10,  parseInt(legActCount) || 3));
    const legResTotal  = Math.max(1, Math.min(10,  parseInt(legResCount) || 3));

    const lv = Math.max(1, Math.min(20, parseInt(formLevel) || 1));
    const cls = formClass || '';
    const classProfs    = cls ? CLASS_PROF_DEFAULTS[cls] || {} : {};
    const classSaveProfs = cls && CLASS_SAVE_PROFS[cls]
      ? Object.fromEntries(['str','dex','con','int','wis','cha'].map(s => [s, CLASS_SAVE_PROFS[cls].includes(s)]))
      : { str: false, dex: false, con: false, int: false, wis: false, cha: false };
    const classResources = cls
      ? Object.fromEntries(Object.entries(getClassResources(cls, lv)).map(([k, v]) => [k, { ...v }]))
      : {};
    const spellAbility = cls ? (CLASS_SPELL_ABILITY[cls] || '') : '';

    const make = (i) => {
      const raceData = RACES.find(r => r.id === (race || ''));
      const base = {
        id:         generateId(),
        name:       qty > 1 ? `${name} ${i + 1}` : name,
        type,
        initiative: parseInt(initiative) || 0,
        maxHp, currentHp: maxHp, tempHp: 0,
        ac:         parseInt(ac) || 0,
        speed:      raceData?.speed ?? 30,
        inCombat:   false,
        conditions: [], resistances: [], immunities: [], vulnerabilities: [],
        legRes: Array(legResTotal).fill(true),
        legAct: Array(legActTotal).fill(true),
        deathSaves: { successes: 0, failures: 0 },
        stats:      formStats || { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
        weapons:    [{ name: '', hit: '', dmg: '', description: '', hitStat: '', hitProficient: false }, { name: '', hit: '', dmg: '', description: '', hitStat: '', hitProficient: false }],
        spells:     [],
        actionDescription: '',
        showDetails: false,
        showSpells:  false,
        legendaryActionsText: form.legendaryActionsText || '',
        lairActionsText:      form.lairActionsText      || '',
        photoUrl:        '',
        backgroundLore:  '',
        notes:           [],
        ...classProfs,
        characterClass: cls,
        characterLevel: lv,
        characterSubclass: '',
        classResources,
        savingThrowProfs: classSaveProfs,
        profBonus: PROF_BONUS[lv - 1] ?? 2,
        spellcastingAbility: spellAbility,
        race: race || '',
        background: background || '',
        items: [],
        gold: 0, silver: 0, electrum: 0, copper: 0,
        monsterType: '',
      };
      if (template) {
        return {
          ...base,
          stats:             template.stats             || base.stats,
          weapons:           template.weapons           || base.weapons,
          resistances:       template.resistances       || base.resistances,
          immunities:        template.immunities        || base.immunities,
          vulnerabilities:   template.vulnerabilities   || base.vulnerabilities,
          savingThrowProfs:  template.savingThrowProfs  || base.savingThrowProfs,
          profBonus:         template.profBonus         ?? base.profBonus,
          monsterType:       template.monsterType       || '',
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
    setCreatures(prev => {
      const idx = prev.findIndex(c => c.id === id);
      let nti = turnIndex;
      if (idx < turnIndex)                                  nti--;
      else if (idx === turnIndex && prev.length - 1 === 0)  nti = -1;
      else if (idx === turnIndex && idx === prev.length - 1) nti = 0;
      setTurnIndex(nti);
      return prev.filter(c => c.id !== id);
    });
  };

  const duplicateCreature = (id) => {
    const c = creatures.find(x => x.id === id);
    if (!c) return;
    setCreatures(prev => [...prev, { ...c, id: generateId(), name: `${c.name} (copia)`, showDetails: false }]);
  };

  const updateCreature = (id, updates) =>
    setCreatures(prev => prev.map(c => {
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
    }));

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
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, weapons: [...(c.weapons || []), weapon ?? { name: '', hit: '', dmg: '', description: '', hitStat: '', hitProficient: false }] } : c));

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
    const parsed = parseInt(amount);
    if (isNaN(parsed) || parsed === 0) return;

    if (isDamage) {
      const c = creatures.find(x => x.id === id);
      if (c?.conditions.includes('Concentración')) {
        const real = parsed - Math.min(c.tempHp || 0, parsed);
        if (real > 0) setConcCheck({ name: c.name, dc: Math.max(10, Math.floor(real / 2)) });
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

      return { ...c, currentHp: hp, tempHp: tmp, deathSaves: ds, conditions: newConditions, showDetails: newShowDetails };
    }));

    setHpFlash(p => ({ ...p, [id]: isDamage ? 'damage' : 'heal' }));
    setTimeout(() => setHpFlash(p => { const n = { ...p }; delete n[id]; return n; }), 700);
  };

  const toggleCondition     = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.conditions;           return { ...c, conditions:      a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleResistance    = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.resistances    || []; return { ...c, resistances:     a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleImmunity      = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.immunities     || []; return { ...c, immunities:      a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleVulnerability = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.vulnerabilities|| []; return { ...c, vulnerabilities: a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleArmorProf       = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.armorProf  || []; return { ...c, armorProf:  a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
  const toggleWeaponProf      = (id, v) => setCreatures(prev => prev.map(c => { if (c.id !== id) return c; const a = c.weaponProf || []; return { ...c, weaponProf: a.includes(v) ? a.filter(x => x !== v) : [...a, v] }; }));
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
      const lv = Math.max(1, Math.min(20, parseInt(level) || 1));
      const cls = c.characterClass;
      if (!cls) return { ...c, characterLevel: lv };
      const newDefs = getClassResources(cls, lv);
      const updated = Object.fromEntries(
        Object.entries(newDefs).map(([k, def]) => {
          const existing = c.classResources?.[k];
          return [k, { ...def, current: existing ? Math.min(existing.current, def.max) : def.current }];
        })
      );
      const pb = PROF_BONUS[lv - 1];
      return { ...c, characterLevel: lv, classResources: updated, profBonus: pb };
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

  const applyRest = (id, restType) =>
    setCreatures(prev => prev.map(c => {
      if (c.id !== id || !c.classResources) return c;
      const updated = Object.fromEntries(
        Object.entries(c.classResources).map(([k, v]) => {
          const shouldReset = restType === 'long' || (restType === 'short' && (v.restType === 'short' || v.restType === 'turn'));
          return [k, shouldReset ? { ...v, current: v.max } : v];
        })
      );
      return { ...c, classResources: updated };
    }));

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
  // turnIndex always references the full creatures array.
  const combatCreatures = viewMode === 'combat'
    ? creatures.filter(c => c.inCombat)
    : creatures;

  const nextTurn = useCallback(() => {
    if (!combatCreatures.length) return;
    // Find current position in the combat-filtered list
    const currentPos = combatCreatures.findIndex(c => c === creatures[turnIndex]);
    let nextPos = currentPos + 1;
    let nr = round;
    if (nextPos >= combatCreatures.length) { nextPos = 0; nr++; }
    const next = combatCreatures[nextPos];
    if (next?.type === 'boss') {
      const arr = Array.isArray(next.legAct)
        ? next.legAct.map(() => true)
        : Array.from({ length: next.legAct?.total || 3 }, () => true);
      updateCreature(next.id, { legAct: arr });
    }
    // Find index in full creatures array
    const ni = creatures.findIndex(c => c === next);
    setTurnIndex(ni >= 0 ? ni : 0);
    setRound(nr);
  }, [combatCreatures, creatures, turnIndex, round]);

  const prevTurn = useCallback(() => {
    if (!combatCreatures.length) return;
    const currentPos = combatCreatures.findIndex(c => c === creatures[turnIndex]);
    let prevPos = currentPos - 1;
    let pr = round;
    if (prevPos < 0) {
      if (round > 1) { pr--; prevPos = combatCreatures.length - 1; }
      else { setTurnIndex(-1); return; }
    }
    const prev = combatCreatures[prevPos];
    const pi = creatures.findIndex(c => c === prev);
    setTurnIndex(pi >= 0 ? pi : -1);
    setRound(pr);
  }, [combatCreatures, creatures, turnIndex, round]);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); nextTurn(); }
      if (e.key === 'ArrowLeft')                   { e.preventDefault(); prevTurn(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextTurn, prevTurn]);

  // ── View mode (module / combat) ──────────────────────────────────────────

  const enterCombat = () => {
    setCreatures(prev => {
      // Mark creatures with initiative ≠ 0 as inCombat
      const marked = prev.map(c => ({ ...c, inCombat: (Number(c.initiative) || 0) !== 0 }));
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

  const toggleInCombat = (id) =>
    setCreatures(prev => prev.map(c => c.id === id ? { ...c, inCombat: !c.inCombat } : c));

  // ── Utility actions ──────────────────────────────────────────────────────

  const sortInitiative = () => {
    setCreatures(prev => [...prev].sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0)));
    setTurnIndex(-1);
    setRound(1);
  };

  const sortInitiativeWithValues = (initiativeMap) => {
    setCreatures(prev => {
      const updated = prev.map(c =>
        initiativeMap[c.id] !== undefined ? { ...c, initiative: Number(initiativeMap[c.id]) || 0 } : c
      );
      return updated.sort((a, b) => (Number(b.initiative) || 0) - (Number(a.initiative) || 0));
    });
    setTurnIndex(-1);
    setRound(1);
  };

  const clearNPCs = () => {
    if (window.confirm('¿Seguro que quieres eliminar a todos los enemigos y PNJ?')) {
      setCreatures(prev => prev.filter(c => c.type === 'player'));
      setTurnIndex(-1);
      setRound(1);
    }
  };

  const resetCombat = () => {
    if (window.confirm('¿Reiniciar turnos y rondas? Los personajes se mantendrán.')) {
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

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (Array.isArray(data)) {
          if (!data.every(p => p.name && p.type)) throw new Error('El array no tiene el formato esperado');
          const imp = data.map(p => ({ ...p, id: generateId(), tempHp: p.tempHp || 0 }));
          setCreatures(prev => {
            const u = [...prev, ...imp];
            return turnIndex === -1 ? u.sort((a, b) => b.initiative - a.initiative) : u;
          });
        } else if (data.creatures && Array.isArray(data.creatures)) {
          if (!data.creatures.every(c => c.name && c.type)) throw new Error('Criaturas con formato inválido');
          setCreatures(data.creatures.map(c => ({ ...c, tempHp: c.tempHp || 0 })));
          setRound(data.round || 1);
          setTurnIndex(data.turnIndex ?? -1);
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

  // nextCreatureIndex in full creatures array
  const nextCreatureIndex = (() => {
    if (combatCreatures.length === 0 || turnIndex < 0) return -1;
    const currentPos = combatCreatures.findIndex(c => c === creatures[turnIndex]);
    if (currentPos < 0) return -1;
    const nextPos = (currentPos + 1) % combatCreatures.length;
    const nextC = combatCreatures[nextPos];
    return creatures.findIndex(c => c === nextC);
  })();

  return {
    // State
    creatures, round, turnIndex, viewMode, hpFlash, concCheck, setConcCheck, fileInputRef,
    // Computed
    nextCreatureIndex, combatCreatures,
    // Creature handlers
    handleAddCreature, removeCreature, duplicateCreature,
    updateCreature, updateStat, updateWeapon, addWeapon, removeWeapon, addSpell, addSpells, removeSpell,
    addItem, addItemToCreature, removeItem, updateItem,
    addNote, removeNote, updateNote,
    // HP & condition handlers
    applyHpChange,
    toggleCondition, toggleResistance, toggleImmunity, toggleVulnerability,
    toggleArmorProf, toggleWeaponProf, toggleSavingThrowProf, toggleSkillProf,
    toggleDeathSave, toggleBossStat,
    // Class resource handlers
    setCharacterClass, setCreatureLevel, updateClassResource, updateClassResourceMax, applyRest,
    // Turn handlers
    nextTurn, prevTurn,
    // View mode handlers
    enterCombat, exitCombat, toggleInCombat,
    // Utility handlers
    sortInitiative, sortInitiativeWithValues, clearNPCs, resetCombat, exportCombat, handleFileUpload,
  };
}

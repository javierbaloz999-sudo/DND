import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { useAutoDice } from '../utils/dice.js';

// ── Constants ─────────────────────────────────────────────────────────────────

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100];
const DICE_MODE_KEY = 'dndTracker_DiceMode';
const DICE_POS_KEY = 'dndTracker_DiceTrayPos';

function loadSavedDicePos() {
  try {
    const raw = localStorage.getItem(DICE_POS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.right === 'number' && typeof parsed?.bottom === 'number') {
      return { right: parsed.right, bottom: parsed.bottom };
    }
  } catch { /* ignore */ }
  return null;
}

function isCoarseOrMobile() {
  if (typeof window === 'undefined') return false;
  return window.innerWidth < 768 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
}

function getInitialDiceMode() {
  try {
    const saved = localStorage.getItem(DICE_MODE_KEY);
    if (saved === 'fast' || saved === '3d') return saved;
  } catch { /* ignore */ }
  return isCoarseOrMobile() ? 'fast' : '3d';
}

function secureRollDie(sides) {
  const max = Math.max(2, parseInt(sides, 10) || 20);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let r;
    do {
      crypto.getRandomValues(buf);
      r = buf[0];
    } while (r >= limit);
    return (r % max) + 1;
  }
  return Math.floor(Math.random() * max) + 1;
}

function isLightHex(hex = '') {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

const COLORS = [
  // Neutrals
  { name: 'Hueso',      hex: '#d4c9a8' },
  { name: 'Marfil',     hex: '#f5f0e8' },
  { name: 'Carbón',     hex: '#1e1e2e' },
  { name: 'Acero',      hex: '#3a3a5a' },
  { name: 'Plata',      hex: '#a8a8c0' },
  // Reds & oranges
  { name: 'Sangre',     hex: '#8b0000' },
  { name: 'Rubí',       hex: '#c0152a' },
  { name: 'Naranja',    hex: '#c05a10' },
  { name: 'Cobre',      hex: '#b87333' },
  // Yellows & greens
  { name: 'Ámbar',      hex: '#8b6410' },
  { name: 'Oro',        hex: '#d4a820' },
  { name: 'Lima',       hex: '#3a6b10' },
  { name: 'Esmeralda',  hex: '#0a4a1a' },
  { name: 'Menta',      hex: '#1a7b5a' },
  // Blues
  { name: 'Zafiro',     hex: '#0a2a6b' },
  { name: 'Cobalto',    hex: '#1a4aab' },
  { name: 'Cielo',      hex: '#1a6a9a' },
  { name: 'Hielo',      hex: '#5ab0d0' },
  // Purples & pinks
  { name: 'Amatista',   hex: '#4a1a7b' },
  { name: 'Violeta',    hex: '#7a1a9b' },
  { name: 'Fucsia',     hex: '#9b1a6a' },
  { name: 'Rosa',       hex: '#c04080' },
];

const EMPTY_COUNTS = Object.fromEntries(DICE_TYPES.map(d => [d, 0]));

// ── Component ─────────────────────────────────────────────────────────────────

export default function DiceTray({ defaultRightOffset = 16 }) {
  const [autoDice] = useAutoDice();
  // Custom dragged position { right, bottom } in px (null = use smart defaultRightOffset)
  const [customPos, setCustomPos] = useState(loadSavedDicePos);
  const [isDraggingFab, setIsDraggingFab] = useState(false);
  const dragStateRef = useRef(null);
  const didDragRef = useRef(false);
  const floatRef = useRef(null);

  const clampPos = useCallback((right, bottom) => {
    const maxR = Math.max(16, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 64);
    const maxB = Math.max(16, (typeof window !== 'undefined' ? window.innerHeight : 800) - 64);
    return {
      right: Math.max(12, Math.min(maxR, Math.round(right))),
      bottom: Math.max(12, Math.min(maxB, Math.round(bottom))),
    };
  }, []);

  const handleDragStart = (e) => {
    if (e.button !== 0) return;
    let startRight = customPos ? customPos.right : defaultRightOffset;
    let startBottom = customPos ? customPos.bottom : 18;
    if (!customPos && floatRef.current) {
      const rect = floatRef.current.getBoundingClientRect();
      startRight = Math.max(8, window.innerWidth - rect.right);
      startBottom = Math.max(8, window.innerHeight - rect.bottom);
    }
    didDragRef.current = false;
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startRight,
      startBottom,
    };

    const onMove = (ev) => {
      const st = dragStateRef.current;
      if (!st) return;
      const dx = ev.clientX - st.startX;
      const dy = ev.clientY - st.startY;
      if (!didDragRef.current && Math.hypot(dx, dy) < 6) return;
      didDragRef.current = true;
      setIsDraggingFab(true);
      const next = clampPos(st.startRight - dx, st.startBottom - dy);
      setCustomPos(next);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (didDragRef.current) {
        setCustomPos(prev => {
          if (prev) {
            try { localStorage.setItem(DICE_POS_KEY, JSON.stringify(prev)); } catch { /* ignore */ }
          }
          return prev;
        });
      }
      dragStateRef.current = null;
      setTimeout(() => setIsDraggingFab(false), 30);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };
  // Panel UI
  const [panelOpen,     setPanelOpen]     = useState(false);
  const [autoCallbackTray, setAutoCallbackTray] = useState(false);
  const panelOpenRef      = useRef(false);
  panelOpenRef.current    = panelOpen;
  const autoOpenedRef     = useRef(false);
  const autoCloseTimerRef = useRef(null);
  const [diceMode,      setDiceMode]      = useState(getInitialDiceMode); // 'fast' | '3d'
  const [diceCounts,    setDiceCounts]    = useState(EMPTY_COUNTS);
  const [modifier,      setModifier]      = useState(0);
  const [selectedColor, setSelectedColor] = useState(COLORS[0].hex);
  const [showColors,    setShowColors]    = useState(false);
  const [advMode,       setAdvMode]       = useState('normal'); // 'normal' | 'adv' | 'dis'
  const [secretRoll,    setSecretRoll]    = useState(false);

  // Roll state
  const [rolling,   setRolling]   = useState(false);
  const [rollLabel, setRollLabel] = useState('');
  const [result,    setResult]    = useState(null);
  const [hasRolled, setHasRolled] = useState(false);
  const [fastDice,  setFastDice]  = useState([]); // [{ id, sides, value, color, dropped }]
  const fastTimerRef     = useRef(null);
  const lastFastReqRef   = useRef(null); // { rollArray, rawLabel, mod, breakdown }

  // DiceBox — initialized lazily when panel first opens
  const boxRef            = useRef(null);
  const initDoneRef       = useRef(false);
  const hasInitedRef      = useRef(false);
  const pendingRef        = useRef(null);
  const onResultRef       = useRef(null);
  const modRef            = useRef(0);
  const labelRef          = useRef('');
  const hasRolledRef      = useRef(false); // mirrors hasRolled for use in callbacks
  const lastRollConfigRef = useRef(null);  // serialized dice config of last roll
  const lastDiceRef       = useRef(null);  // raw die objects from last roll, for reroll()
  const breakdownRef      = useRef(null);  // per-type component info for damage breakdowns
  const lastBreakdownRef  = useRef(null);  // preserved across reroll clicks
  const dieSidesRef       = useRef(null);  // sides of die when rolling a single die type (e.g. 20)
  const activeAdvRef      = useRef('normal'); // adv/dis applied to current roll
  const secretRef         = useRef(false);
  const skipLogRef        = useRef(false);
  const [initFailed, setInitFailed] = useState(false);

  // Close the 3D dice tray cleanly if global auto-dice is turned off (keep canvas mounted)
  useEffect(() => {
    if (!autoDice && panelOpen) setPanelOpen(false);
  }, [autoDice, panelOpen]);

  useEffect(() => { modRef.current = modifier; }, [modifier]);
  useEffect(() => { secretRef.current = secretRoll; }, [secretRoll]);
  useEffect(() => () => {
    clearInterval(fastTimerRef.current);
    clearTimeout(autoCloseTimerRef.current);
  }, []);

  const scheduleAutoMinimizeIfNeeded = useCallback((delayMs = 3800) => {
    if (!autoOpenedRef.current) return;
    clearTimeout(autoCloseTimerRef.current);
    autoCloseTimerRef.current = setTimeout(() => {
      if (autoOpenedRef.current) {
        autoOpenedRef.current = false;
        setAutoCallbackTray(false);
        setPanelOpen(false);
      }
    }, delayMs);
  }, []);

  const toggleDiceMode = () => {
    const next = diceMode === 'fast' ? '3d' : 'fast';
    setDiceMode(next);
    try { localStorage.setItem(DICE_MODE_KEY, next); } catch { /* ignore */ }
    clearInterval(fastTimerRef.current);
    setFastDice([]);
    if (next === 'fast' && boxRef.current && initDoneRef.current) {
      try { boxRef.current.clear(); } catch { /* ignore */ }
    }
  };

  // ── Lazy init: dynamically loads @3d-dice/dice-box ONLY when 3D mode is active ──
  useEffect(() => {
    if (!panelOpen || diceMode !== '3d' || hasInitedRef.current) return;
    hasInitedRef.current = true;

    (async () => {
      try {
        const container = document.getElementById('dice-box-canvas');
        if (container) container.innerHTML = '';
        const mobile = isCoarseOrMobile();
        const { default: DiceBox } = await import('@3d-dice/dice-box');
        const box = new DiceBox('#dice-box-canvas', {
          assetPath: '/assets/dice-box/',
          theme: 'default',
          offscreen: true,
          gravity: 1.6,
          mass: 1,
          friction: 0.88,
          restitution: 0.08,
          angularDamping: 0.65,
          linearDamping: 0.72,
          spinForce: 3,
          throwForce: 2.0,
          startingHeight: 8,
          settleTimeout: 3000,
          delay: 10,
          lightIntensity: 1,
          scale: 7.5,
          enableShadows: !mobile,
        });
        boxRef.current = box;

        await box.init();
        initDoneRef.current = true;
        box.onRollComplete = onRollComplete;
        if (pendingRef.current) {
          const arr = pendingRef.current;
          pendingRef.current = null;
          box.roll(arr);
        }
      } catch (err) {
        console.error('[DiceTray] init failed:', err);
        setInitFailed(true);
        setRolling(false);
        pendingRef.current = null;
      }
    })();
  }, [panelOpen, diceMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Roll-complete handler ─────────────────────────────────────────────────
  function onRollComplete(results) {
    const bd = breakdownRef.current;
    const rollAdv = activeAdvRef.current;
    let total, rolls, mod, breakdown, keptRoll = null;

    if (bd) {
      // Assign each result group (in order) back to its source component
      let diceIdx = 0;
      const typeMap = {}; // normalised type key → { type, total }
      for (const comp of bd) {
        const key = comp.type || '_none_';
        typeMap[key] ??= { type: comp.type || null, total: 0 };
        if (comp.dice) {
          const r = results[diceIdx++];
          const diceSum = r?.rolls
            ? r.rolls.reduce((s, x) => s + x.value, 0)
            : (r?.value || 0);
          typeMap[key].total += diceSum + (parseInt(comp.mod) || 0);
        } else if (comp.flat) {
          typeMap[key].total += parseInt(comp.flat) || 0;
        }
      }
      breakdown = Object.values(typeMap);
      total     = breakdown.reduce((s, e) => s + e.total, 0);
      rolls     = results.flatMap(r => r.rolls?.map(x => x.value) ?? []);
      mod       = 0;
      lastBreakdownRef.current = bd;
      breakdownRef.current = null;
    } else {
      rolls     = results.flatMap(r => r.rolls ? r.rolls.map(x => x.value) : [r.value]);
      mod       = modRef.current;
      if ((rollAdv === 'adv' || rollAdv === 'dis') && rolls.length === 2) {
        keptRoll = rollAdv === 'adv' ? Math.max(rolls[0], rolls[1]) : Math.min(rolls[0], rolls[1]);
        total    = keptRoll + mod;
      } else {
        const diceTotal = rolls.reduce((sum, v) => sum + (v || 0), 0);
        total = diceTotal + mod;
      }
      breakdown = null;
      lastBreakdownRef.current = null;
    }

    // Store individual die objects so reroll() can pick them up by position
    lastDiceRef.current = results.flatMap(r => r.rolls || []);
    setResult({ total, rolls, mod, breakdown, advMode: rollAdv, keptRoll });
    setRolling(false);
    setHasRolled(true);
    hasRolledRef.current = true;
    window.dispatchEvent(new CustomEvent('dnd-roll-result', {
      detail: {
        total,
        rolls,
        mod,
        breakdown,
        dieSides: dieSidesRef.current,
        advMode: rollAdv !== 'normal' ? rollAdv : null,
        keptRoll,
        secret: secretRef.current,
        skipLog: Boolean(skipLogRef.current),
        label: labelRef.current,
        ts: Date.now(),
      },
    }));
    skipLogRef.current = false;
    if (onResultRef.current) {
      onResultRef.current(total, keptRoll !== null ? [keptRoll] : rolls);
      onResultRef.current = null;
    }
    scheduleAutoMinimizeIfNeeded();
  }

  // ── Core roll dispatcher ──────────────────────────────────────────────────
  const doRoll = useCallback((rawRollArray, rawLabel, mod, onResult) => {
    // Auto-upgrade single 1d20 to 2d20 when Advantage / Disadvantage is active (manual rolls only)
    const isSingleD20 = !breakdownRef.current && rawRollArray.length === 1 && rawRollArray[0].qty === 1 && rawRollArray[0].sides === 20;
    const rollAdv = (isSingleD20 && !onResult) ? advMode : 'normal';
    const rollArray = rollAdv !== 'normal'
      ? [{ ...rawRollArray[0], qty: 2 }]
      : rawRollArray;
    const advTag = rollAdv === 'adv' ? ' (Ventaja)' : rollAdv === 'dis' ? ' (Desventaja)' : '';
    const label = rawLabel ? `${rawLabel}${advTag}` : (advTag ? `d20${advTag}` : '');

    modRef.current      = mod;
    labelRef.current    = label;
    activeAdvRef.current = rollAdv;
    onResultRef.current = onResult || null;
    const uniqueSides   = [...new Set(rollArray.map(d => d.sides))];
    dieSidesRef.current = uniqueSides.length === 1 ? uniqueSides[0] : null;
    setRollLabel(label);
    setResult(null);
    setRolling(true);
    setHasRolled(false);
    hasRolledRef.current = false;
    clearTimeout(autoCloseTimerRef.current);
    if (onResult && !panelOpenRef.current) {
      autoOpenedRef.current = true;
      setAutoCallbackTray(true);
    } else if (!onResult) {
      autoOpenedRef.current = false;
      setAutoCallbackTray(false);
    }
    setPanelOpen(true); // ensure panel (and canvas) is in DOM

    if (diceMode === 'fast' || initFailed) {
      clearInterval(fastTimerRef.current);
      const bd = breakdownRef.current;
      lastFastReqRef.current = {
        rollArray: rawRollArray,
        rawLabel,
        mod,
        breakdown: bd ? [...bd] : null,
      };
      let total, breakdown, keptRoll = null;
      const rolls = [];
      const finalDice = [];
      if (bd) {
        const typeMap = {};
        let raIdx = 0;
        for (const comp of bd) {
          const key = comp.type || '_none_';
          typeMap[key] ??= { type: comp.type || null, total: 0 };
          if (comp.dice) {
            const d = rollArray[raIdx++];
            if (!d || !d.qty || !d.sides) continue;
            let t = 0;
            for (let i = 0; i < d.qty; i++) {
              const v = secureRollDie(d.sides);
              rolls.push(v);
              finalDice.push({ id: `${finalDice.length}-${d.sides}`, sides: d.sides, value: v, color: d.themeColor || selectedColor, dropped: false });
              t += v;
            }
            typeMap[key].total += t + (parseInt(comp.mod) || 0);
          } else if (comp.flat) {
            typeMap[key].total += parseInt(comp.flat) || 0;
          }
        }
        breakdown = Object.values(typeMap);
        total = breakdown.reduce((s, e) => s + e.total, 0);
        lastBreakdownRef.current = bd;
        breakdownRef.current = null;
      } else {
        for (const d of rollArray) {
          if (!d || !d.qty || !d.sides) continue;
          for (let i = 0; i < d.qty; i++) {
            const v = secureRollDie(d.sides);
            rolls.push(v);
            finalDice.push({ id: `${finalDice.length}-${d.sides}`, sides: d.sides, value: v, color: d.themeColor || selectedColor, dropped: false });
          }
        }
        if ((rollAdv === 'adv' || rollAdv === 'dis') && rolls.length === 2) {
          const keptIdx = rollAdv === 'adv'
            ? (rolls[0] >= rolls[1] ? 0 : 1)
            : (rolls[0] <= rolls[1] ? 0 : 1);
          keptRoll = rolls[keptIdx];
          finalDice[1 - keptIdx].dropped = true;
          total = keptRoll + mod;
        } else {
          total = rolls.reduce((s, v) => s + v, 0) + mod;
        }
        breakdown = null;
        lastBreakdownRef.current = null;
      }
      const effectiveMod = breakdown ? 0 : mod;
      const finishFastRoll = () => {
        setFastDice(finalDice);
        setResult({ total, rolls, mod: effectiveMod, breakdown, advMode: rollAdv, keptRoll });
        setRolling(false);
        setHasRolled(true);
        hasRolledRef.current = true;
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          const isD20Crit = dieSidesRef.current === 20 && (keptRoll === 20 || (keptRoll === null && rolls.includes(20)));
          try { navigator.vibrate(isD20Crit ? [35, 30, 55] : 18); } catch { /* ignore */ }
        }
        window.dispatchEvent(new CustomEvent('dnd-roll-result', {
          detail: {
            total,
            rolls,
            mod: effectiveMod,
            breakdown,
            dieSides: dieSidesRef.current,
            advMode: rollAdv !== 'normal' ? rollAdv : null,
            keptRoll,
            secret: secretRef.current,
            skipLog: Boolean(skipLogRef.current),
            label,
            ts: Date.now(),
          },
        }));
        skipLogRef.current = false;
        if (onResult) onResult(total, keptRoll !== null ? [keptRoll] : rolls);
        scheduleAutoMinimizeIfNeeded();
      };

      // Quick lightweight CSS tumble (~320 ms) before settling on the real rolled numbers
      let ticks = 0;
      setFastDice(finalDice.map(d => ({ ...d, value: secureRollDie(d.sides), dropped: false })));
      fastTimerRef.current = setInterval(() => {
        ticks += 1;
        if (ticks >= 4) {
          clearInterval(fastTimerRef.current);
          fastTimerRef.current = null;
          finishFastRoll();
        } else {
          setFastDice(finalDice.map(d => ({ ...d, value: secureRollDie(d.sides), dropped: false })));
        }
      }, 75);
      return;
    }

    if (initDoneRef.current && boxRef.current) {
      try {
        boxRef.current.onRollComplete = onRollComplete; // re-attach in case it was lost

        // Include themeColor so changing dice color triggers a fresh colored roll
        const configKey = rollArray.map(d => `${d.qty}d${d.sides}:${d.themeColor || ''}`).sort().join(',');
        const sameConfig = hasRolledRef.current && lastRollConfigRef.current === configKey;
        lastRollConfigRef.current = configKey;

        if (sameConfig && lastDiceRef.current?.length > 0) {
          boxRef.current.reroll(lastDiceRef.current, { remove: true });
        } else {
          boxRef.current.roll(rollArray);
        }
      } catch (err) {
        console.error('[DiceTray] 3D roll failed, falling back to fast mode:', err);
        setInitFailed(true);
        setDiceMode('fast');
        setRolling(false);
      }
    } else {
      pendingRef.current = rollArray;
    }
  }, [diceMode, initFailed, advMode, selectedColor]);

  // ── External rollDice() event listener ───────────────────────────────────
  useEffect(() => {
    const handler = (e) => {
      const { notation, label = '', onResult, components, skipLog = false } = e.detail || {};
      if (!notation && !components) return;
      skipLogRef.current = Boolean(skipLog);

      if (components && components.some(c => c.dice)) {
        // Build rollArray per component so results map back to types
        breakdownRef.current = components;
        const rollArray = components
          .filter(c => c.dice)
          .map(c => {
            const m = String(c.dice).match(/^(\d*)d(\d+)$/i);
            const qty = Math.max(1, parseInt(m?.[1] || '1', 10) || 1);
            const sides = Math.max(2, parseInt(m?.[2] || '6', 10) || 6);
            return { qty, sides, themeColor: selectedColor };
          });
        doRoll(rollArray, label, 0, onResult);
      } else {
        const { dice, modifier: mod } = parseNotation(notation);
        if (dice.length === 0) return;
        doRoll(dice.map(d => ({ ...d, themeColor: selectedColor })), label, mod, onResult);
      }
    };
    window.addEventListener('roll-dice', handler);
    return () => window.removeEventListener('roll-dice', handler);
  }, [selectedColor, doRoll]);

  // ── Panel roll button ─────────────────────────────────────────────────────
  const handlePanelRoll = useCallback(() => {
    const rollArray = DICE_TYPES
      .filter(s => diceCounts[s] > 0)
      .map(s => ({ qty: diceCounts[s], sides: s, themeColor: selectedColor }));
    if (rollArray.length === 0) return;
    breakdownRef.current = null;
    skipLogRef.current = false;
    doRoll(rollArray, buildLabel(diceCounts, modifier), modifier, null);
  }, [diceCounts, modifier, selectedColor, doRoll]);

  // ── Click dice area to reroll ─────────────────────────────────────────────
  const handleDiceAreaClick = useCallback(() => {
    if (rolling || !hasRolled) return;
    skipLogRef.current = false;
    if (diceMode === 'fast' || initFailed) {
      const req = lastFastReqRef.current;
      if (!req) return;
      breakdownRef.current = req.breakdown ? [...req.breakdown] : null;
      doRoll(
        req.rollArray.map(d => ({ ...d, themeColor: selectedColor })),
        req.rawLabel,
        req.mod,
        null
      );
      return;
    }
    if (!initDoneRef.current || !boxRef.current) return;
    if (!lastDiceRef.current?.length) return;
    breakdownRef.current = lastBreakdownRef.current;
    setResult(null);
    setRolling(true);
    setHasRolled(false);
    hasRolledRef.current = false;
    boxRef.current.onRollComplete = onRollComplete;
    boxRef.current.reroll(lastDiceRef.current, { remove: true });
  }, [rolling, hasRolled, diceMode, initFailed, doRoll, selectedColor]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Die helpers ───────────────────────────────────────────────────────────
  const addDie    = (s) => setDiceCounts(p => ({ ...p, [s]: p[s] + 1 }));
  const removeDie = (s) => setDiceCounts(p => ({ ...p, [s]: Math.max(0, p[s] - 1) }));
  const clearAll  = () => {
    clearInterval(fastTimerRef.current);
    setFastDice([]);
    setDiceCounts(EMPTY_COUNTS);
    setModifier(0);
    setResult(null);
    setHasRolled(false);
    hasRolledRef.current = false;
    lastRollConfigRef.current = null;
    lastDiceRef.current = null;
    lastFastReqRef.current = null;
    if (boxRef.current && initDoneRef.current) boxRef.current.clear();
  };

  const totalDice    = Object.values(diceCounts).reduce((a, b) => a + b, 0);
  const pendingLabel = buildLabel(diceCounts, modifier);

  const resolvedPos = clampPos(
    customPos ? customPos.right : defaultRightOffset,
    customPos ? customPos.bottom : 18
  );

  // ─────────────────────────────────────────────────────────────────────────
  // When auto-opened for a combat modal roll, dock cleanly to bottom-left so it
  // never covers centered modal confirm buttons; also keep the collapsed FAB
  // above the VTT right-sidebar chat input if a legacy right-bottom pos was saved.
  const isVttChatZone = !panelOpen
    && customPos
    && resolvedPos.right < 335
    && resolvedPos.bottom < 102
    && typeof document !== 'undefined'
    && Boolean(document.querySelector('.vtt-table-surface'));

  const floatStyle = (panelOpen && autoCallbackTray)
    ? {
        zIndex: 80,
        left: '14px',
        bottom: '58px',
      }
    : customPos
      ? {
          zIndex: 80,
          right: `${resolvedPos.right}px`,
          bottom: `${isVttChatZone ? 104 : resolvedPos.bottom}px`,
        }
      : {
          zIndex: 80,
          left: '14px',
          bottom: '58px',
        };

  return createPortal(
    <div
      ref={floatRef}
      className="dp-float"
      style={floatStyle}
    >

      {/* ── Collapsed trigger (click to open, hold left-click to drag) ── */}
      {autoDice && !panelOpen && (
        <button
          className="dp-trigger"
          onPointerDown={handleDragStart}
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            clearTimeout(autoCloseTimerRef.current);
            autoOpenedRef.current = false;
            setAutoCallbackTray(false);
            setPanelOpen(true);
          }}
          style={{ cursor: isDraggingFab ? 'grabbing' : 'grab', touchAction: 'none' }}
          title="Bandeja de dados (clic para abrir · mantén clic izquierdo para mover)"
        >
          <DieIcon sides={20} size={28} />
          {totalDice > 0 && <span className="dp-trigger-badge">{totalDice}</span>}
        </button>
      )}

      {/* ── Expanded panel ──
          Always kept in the DOM once initialized so #dice-box-canvas is never
          detached (detaching it destroys the OffscreenCanvas worker reference).
          When closed, hidden via visibility:hidden so the canvas keeps its
          dimensions (display:none would collapse them and break WebGL). ── */}
      <div
        className="dp-panel"
        onMouseEnter={() => {
          if (autoOpenedRef.current) {
            clearTimeout(autoCloseTimerRef.current);
          }
        }}
        onMouseLeave={() => {
          if (autoOpenedRef.current && !rolling && hasRolledRef.current) {
            scheduleAutoMinimizeIfNeeded(1600);
          }
        }}
        onPointerDown={() => {
          if (autoOpenedRef.current) {
            clearTimeout(autoCloseTimerRef.current);
            autoOpenedRef.current = false;
            setAutoCallbackTray(false);
          }
        }}
        style={panelOpen ? {} : {
          visibility: 'hidden',
          pointerEvents: 'none',
          position: 'absolute',
          bottom: 0,
          right: 0,
        }}
      >

          {/* Header (draggable) */}
          <div
            className="dp-panel-header"
            onPointerDown={handleDragStart}
            style={{ cursor: isDraggingFab ? 'grabbing' : 'grab', touchAction: 'none' }}
            title="Arrastra para mover la bandeja de dados"
          >
            <span className="dp-panel-title">
              <DieIcon sides={20} size={14} />
              Dados
            </span>
            <div style={{ display: 'flex', gap: '.25rem', alignItems: 'center' }} onPointerDown={e => e.stopPropagation()}>
              <button
                type="button"
                className={`dp-mode-pill${diceMode === 'fast' ? ' dp-mode-pill--fast' : ''}`}
                onClick={toggleDiceMode}
                title={diceMode === 'fast'
                  ? 'Modo Rápido 2D activo (0 WebGL, ideal para móvil) — clic para cambiar a Dados 3D'
                  : 'Modo 3D activo — clic para cambiar a Modo Rápido 2D (más ligero)'}
              >
                <i className={`ph-bold ${diceMode === 'fast' ? 'ph-lightning' : 'ph-cube'}`} />
                <span>{diceMode === 'fast' ? 'Rápido' : '3D'}</span>
              </button>
              <button
                className="dp-icon-btn"
                onClick={() => setSecretRoll(s => !s)}
                title={secretRoll ? 'Tirada secreta activa (no se comparte con los jugadores)' : 'Tirada pública (clic para cambiar a Solo DM)'}
                style={{
                  color: secretRoll ? '#e0b8ff' : undefined,
                  background: secretRoll ? 'rgba(117,51,168,0.35)' : undefined,
                  borderRadius: '.35rem',
                  padding: secretRoll ? '.15rem .35rem' : undefined,
                  fontSize: secretRoll ? '.62rem' : undefined,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '.2rem',
                }}
              >
                <i className={`ph-bold ${secretRoll ? 'ph-eye-slash' : 'ph-eye'}`} />
                {secretRoll && <span>Solo DM</span>}
              </button>
              <button
                className="dp-icon-btn"
                onClick={() => setShowColors(s => !s)}
                title="Color de los dados"
                style={{ color: selectedColor !== COLORS[0].hex ? selectedColor : undefined }}
              >
                <i className="ph-bold ph-paint-bucket" />
              </button>
              <button className="dp-icon-btn" onClick={() => setPanelOpen(false)} title="Minimizar">
                <i className="ph-bold ph-caret-down" />
              </button>
            </div>
          </div>

          {/* Color swatches */}
          {showColors && (
            <div className="dp-colors">
              {COLORS.map(c => (
                <button
                  key={c.hex}
                  className={`dp-swatch${selectedColor === c.hex ? ' active' : ''}`}
                  style={{ background: c.hex }}
                  onClick={() => { setSelectedColor(c.hex); setShowColors(false); }}
                  title={c.name}
                />
              ))}
            </div>
          )}

          {/* ── Dice rolling area — 2D fast stage or 3D WebGL canvas ── */}
          <div
            className={`dp-dice-area${diceMode === 'fast' ? ' dp-dice-area--fast' : ''}${hasRolled && !rolling ? ' dp-dice-area--clickable' : ''}`}
            onClick={handleDiceAreaClick}
          >
            {/* DiceBox mounts its WebGL canvas into this div (hidden when in fast 2D mode) */}
            <div
              id="dice-box-canvas"
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 0,
                pointerEvents: 'none',
                opacity: diceMode === '3d' ? 1 : 0,
              }}
            />

            {/* Fast 2D animated polyhedral dice */}
            {(diceMode === 'fast' || initFailed) && fastDice.length > 0 && (
              <div className="dp-fast-stage">
                {fastDice.map((d, idx) => {
                  const isCrit = !rolling && !d.dropped && d.sides === 20 && d.value === 20;
                  const isFumble = !rolling && !d.dropped && d.sides === 20 && d.value === 1;
                  const fillColor = d.color || selectedColor;
                  const lightBg = isLightHex(fillColor);
                  const strokeColor = isCrit ? '#facc15' : isFumble ? '#ef4444' : (lightBg ? 'rgba(44,26,14,0.45)' : 'rgba(242,208,139,0.65)');
                  const facetColor = lightBg ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)';
                  return (
                    <div
                      key={`${d.id}-${idx}`}
                      className={`dp-fast-die${rolling ? ' dp-fast-die--rolling' : ''}${isCrit ? ' dp-fast-die--crit' : ''}${isFumble ? ' dp-fast-die--fumble' : ''}${d.dropped ? ' dp-fast-die--dropped' : ''}`}
                      style={{
                        color: lightBg ? '#1a0e05' : '#fef3c7',
                        animationDelay: rolling ? `${(idx % 4) * 35}ms` : `${idx * 25}ms`,
                      }}
                    >
                      <FastDiePolySvg sides={d.sides} fill={fillColor} stroke={strokeColor} facet={facetColor} />
                      <div
                        className="dp-fast-die-content"
                        style={d.sides === 4 ? { marginTop: '0.5rem' } : undefined}
                      >
                        <span
                          className="dp-fast-die-val"
                          style={{
                            ...(d.dropped ? { textDecoration: 'line-through' } : {}),
                            ...(d.sides === 100 && d.value >= 100 ? { fontSize: '.85rem' } : {}),
                          }}
                        >
                          {d.value}
                        </span>
                        <span className="dp-fast-die-sides">d{d.sides === 100 ? '%' : d.sides}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty state */}
            {!hasRolled && !rolling && (
              <div className="dp-area-idle" style={{ position: 'relative', zIndex: 1, pointerEvents: 'none' }}>
                <DieIcon sides={20} size={36} />
                <span>Selecciona dados y tira</span>
              </div>
            )}

            {/* Rolling indicator (3D mode only; 2D mode animates the dice directly) */}
            {rolling && diceMode === '3d' && !initFailed && (
              <div className="dp-area-rolling-dots" style={{ position: 'relative', zIndex: 1, pointerEvents: 'none' }}>
                <span className="dp-rolling-dot" />
                <span className="dp-rolling-dot" style={{ animationDelay: '.15s' }} />
                <span className="dp-rolling-dot" style={{ animationDelay: '.3s' }} />
              </div>
            )}

            {/* Click-to-reroll hint */}
            {hasRolled && !rolling && (
              <div className="dp-area-reroll-hint" style={{ zIndex: 1, pointerEvents: 'none' }}>
                <i className="ph-bold ph-arrow-clockwise" />
                Clic para repetir
              </div>
            )}
          </div>

          {/* Result strip */}
          {result && (
            <div className="dp-result-strip">
              <span className="dp-last-total">{result.total}</span>
              <div className="dp-last-detail">
                {rollLabel && <span className="dp-last-label">{rollLabel}</span>}
                {result.breakdown ? (
                  <span style={{ display: 'flex', flexWrap: 'wrap', gap: '0 .4rem', alignItems: 'center' }}>
                    {result.breakdown.map(({ type, total }) => {
                      const s = type ? DAMAGE_TYPE_STYLES[type] : null;
                      return (
                        <span key={type || '_none_'} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: s?.color || 'rgba(200,169,110,.85)', fontSize: '.68rem', fontWeight: 700 }}>
                          {s && <i className={`ph-bold ${s.icon}`} style={{ fontSize: '.62rem' }} />}
                          <span>{type ? `${type} ` : ''}{total}</span>
                        </span>
                      );
                    })}
                  </span>
                ) : result.advMode && result.advMode !== 'normal' && result.rolls.length === 2 ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
                    {(() => {
                      const keptIdx = result.advMode === 'adv'
                        ? (result.rolls[0] >= result.rolls[1] ? 0 : 1)
                        : (result.rolls[0] <= result.rolls[1] ? 0 : 1);
                      return result.rolls.map((v, idx) => (
                        <span
                          key={idx}
                          style={{
                            fontWeight: idx === keptIdx ? 800 : 400,
                            color: idx === keptIdx ? (result.advMode === 'adv' ? '#6be07b' : '#f28b82') : 'rgba(200,169,110,.45)',
                            textDecoration: idx === keptIdx ? 'none' : 'line-through',
                          }}
                        >
                          {v}
                        </span>
                      ));
                    })()}
                    {result.mod !== 0 && <span>{result.mod > 0 ? `+${result.mod}` : result.mod}</span>}
                  </span>
                ) : (
                  <span>
                    {result.rolls.join(' + ')}
                    {result.mod !== 0 && ` ${result.mod > 0 ? '+' : ''}${result.mod}`}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Die type buttons */}
          <div className="dp-dice-grid">
            {DICE_TYPES.map(sides => (
              <button
                key={sides}
                className={`dp-die-btn${diceCounts[sides] > 0 ? ' active' : ''}`}
                style={diceCounts[sides] > 0 ? { '--die-color': selectedColor } : undefined}
                onClick={() => addDie(sides)}
                onContextMenu={e => { e.preventDefault(); removeDie(sides); }}
                title={`d${sides} — clic para añadir, clic derecho para quitar`}
              >
                <DieIcon sides={sides} size={26} active={diceCounts[sides] > 0} color={selectedColor} />
                <span className="dp-die-label">d{sides === 100 ? '%' : sides}</span>
                {diceCounts[sides] > 0 && <span className="dp-die-count">{diceCounts[sides]}</span>}
              </button>
            ))}
          </div>

          {/* Pending notation + modifier */}
          <div className="dp-pending-row">
            <span className="dp-pending-notation">{pendingLabel}</span>
            <div className="dp-modifier">
              <button className="dp-mod-btn" onClick={() => setModifier(m => m - 1)}>−</button>
              <span
                className="dp-mod-val"
                style={{ color: modifier > 0 ? '#4a9a4a' : modifier < 0 ? '#9a4a4a' : undefined }}
              >
                {modifier > 0 ? `+${modifier}` : modifier}
              </span>
              <button className="dp-mod-btn" onClick={() => setModifier(m => m + 1)}>+</button>
            </div>
          </div>

          {/* Advantage / Disadvantage selector for d20 rolls */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '.25rem', padding: '0 .6rem .35rem' }}>
            {[
              { id: 'dis',    label: 'Desventaja', color: '#c95c5c' },
              { id: 'normal', label: 'Normal',     color: '#c49a3a' },
              { id: 'adv',    label: 'Ventaja',    color: '#4ea85c' },
            ].map(opt => {
              const active = advMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdvMode(opt.id)}
                  title="Aplica a cualquier tirada 1d20 (ataques, salvaciones, habilidades y bandeja)"
                  style={{
                    fontSize: '.62rem',
                    fontWeight: 800,
                    padding: '.22rem .3rem',
                    borderRadius: '.4rem',
                    border: `1px solid ${active ? opt.color : 'rgba(139,105,20,.28)'}`,
                    background: active ? `${opt.color}30` : 'rgba(255,245,220,.04)',
                    color: active ? '#f5e8c8' : 'rgba(200,169,110,.65)',
                    cursor: 'pointer',
                    transition: 'all .15s',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Roll + Clear */}
          <div className="dp-actions">
            <button
              className="dp-clear-btn"
              onClick={clearAll}
              disabled={totalDice === 0 && modifier === 0 && !hasRolled}
              title="Limpiar"
            >
              <i className="ph-bold ph-trash" />
            </button>
            <button className="dp-roll-btn" onClick={handlePanelRoll} disabled={totalDice === 0}>
              <i className="ph-bold ph-dice-five" />
              Tirar
            </button>
          </div>

          {initFailed && (
            <p style={{ fontSize: '.65rem', color: 'rgba(212,168,75,.4)', fontStyle: 'italic', textAlign: 'center', padding: '.2rem .75rem .4rem', margin: 0 }}>
              WebGL no disponible — dados virtuales
            </p>
          )}

        </div>
    </div>,
    document.body
  );
}

// ── Polyhedral SVG silhouettes for Fast 2D dice ──────────────────────────────
function FastDiePolySvg({ sides, fill, stroke, facet }) {
  const common = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  };

  if (sides === 4) {
    // Tetrahedron (triangle)
    return (
      <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
        <polygon points="50,6 95,88 5,88" fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
        <polyline points="50,6 50,88" fill="none" stroke={facet} strokeWidth="2" />
      </svg>
    );
  }
  if (sides === 6) {
    // Cube (beveled square)
    return (
      <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
        <rect x="10" y="10" width="80" height="80" rx="14" ry="14" fill={fill} stroke={stroke} strokeWidth="4" />
        <rect x="18" y="18" width="64" height="64" rx="9" ry="9" fill="none" stroke={facet} strokeWidth="2" />
      </svg>
    );
  }
  if (sides === 8) {
    // Octahedron (diamond)
    return (
      <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
        <polygon points="50,4 94,50 50,96 6,50" fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
        <polygon points="50,18 80,50 50,82 20,50" fill="none" stroke={facet} strokeWidth="2" />
      </svg>
    );
  }
  if (sides === 10 || sides === 100) {
    // Pentagonal trapezohedron (kite / crystal)
    return (
      <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
        <polygon points="50,4 92,42 78,76 50,96 22,76 8,42" fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
        <polyline points="50,4 22,76 50,96 78,76 50,4" fill="none" stroke={facet} strokeWidth="2" />
        <line x1="8" y1="42" x2="92" y2="42" stroke={facet} strokeWidth="1.5" opacity="0.7" />
      </svg>
    );
  }
  if (sides === 12) {
    // Dodecahedron (pentagon)
    return (
      <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
        <polygon points="50,5 95,38 78,92 22,92 5,38" fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
        <polygon points="50,20 80,42 68,78 32,78 20,42" fill="none" stroke={facet} strokeWidth="2" />
      </svg>
    );
  }
  // d20 — Icosahedron (hexagon with inner triangle facets)
  return (
    <svg viewBox="0 0 100 100" style={common} aria-hidden="true">
      <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" fill={fill} stroke={stroke} strokeWidth="4" strokeLinejoin="round" />
      <polygon points="50,19 80,70 20,70" fill="none" stroke={facet} strokeWidth="2" strokeLinejoin="round" />
      <line x1="50" y1="4" x2="50" y2="19" stroke={facet} strokeWidth="2" />
      <line x1="92" y1="27" x2="50" y2="19" stroke={facet} strokeWidth="1.5" />
      <line x1="8" y1="27" x2="50" y2="19" stroke={facet} strokeWidth="1.5" />
      <line x1="92" y1="73" x2="80" y2="70" stroke={facet} strokeWidth="2" />
      <line x1="8" y1="73" x2="20" y2="70" stroke={facet} strokeWidth="2" />
      <line x1="50" y1="96" x2="80" y2="70" stroke={facet} strokeWidth="1.5" />
      <line x1="50" y1="96" x2="20" y2="70" stroke={facet} strokeWidth="1.5" />
    </svg>
  );
}

// ── Die shape SVG icons ───────────────────────────────────────────────────────
// Paths from https://github.com/intrinsical/tw-dnd/tree/main/icons/dice

const DIE_PATHS = {
  4: "m1.948 93.468c-0.52646-0.2304-1.1845-0.76587-1.4624-1.1899-1.06-1.6177-0.80833-2.2315 5.145-12.55 3.1076-5.3864 9.1729-15.899 13.478-23.362s8.3435-14.451 8.9733-15.529c0.62982-1.078 3.4124-5.8948 6.1835-10.704 11.355-19.706 13.185-22.777 13.927-23.361 0.44032-0.34635 1.2284-0.61039 1.8218-0.61039 1.5999 0 2.717 1.4231 7.1006 9.0458 2.1458 3.7314 4.7217 8.209 5.7243 9.9504 1.0026 1.7413 2.2312 3.9123 2.7303 4.8244 0.49914 0.91211 1.2488 2.2011 1.6659 2.8645 0.81448 1.2953 2.435 4.0749 3.5158 6.0305 0.36662 0.66336 2.9434 5.141 5.7262 9.9504 2.7828 4.8093 6.3073 10.915 7.8323 13.569 1.525 2.6534 3.5214 6.1134 4.4365 7.6889 5.313 9.1468 10.112 17.513 10.72 18.688 0.85272 1.6486 0.69616 2.7888-0.55987 4.0773l-0.88175 0.90458-47.56 0.0662c-40.037 0.0556-47.711-1.5e-4 -48.517-0.35278zm17.029-3.3008c1.079-0.55796 1.778-1.3626 2.0174-2.3223 0.16608-0.6657 0.06286-0.83875-0.68503-1.1485-0.48432-0.20061-1.4627-0.9579-2.1742-1.6829-1.0802-1.1007-1.3167-1.5579-1.4333-2.7717-0.29445-3.0644 1.5529-3.3223 9.4523-1.3198 5.5114 1.3972 6.3686 1.4308 8.1877 0.32124 1.1094-0.67668 2.1913-2.2632 2.1605-3.1679-0.01131-0.33169-1.7408-3.1811-3.8433-6.332-3.664-5.491-3.8666-5.7324-4.8781-5.8112-1.2483-0.0972-2.875 0.80133-3.354 1.8526-0.28981 0.63608-0.06601 1.1126 1.9935 4.2448 1.276 1.9406 2.2704 3.5779 2.2098 3.6385-0.06061 0.0606-1.7351-0.37178-3.7212-0.96083-4.6961-1.3929-8.2838-1.5476-10.395-0.44848-2.9314 1.526-4.0599 3.3462-4.0485 6.5303 0.0058 1.6164 0.18755 2.499 0.77627 3.7691 1.0965 2.3655 2.9959 4.6246 4.5243 5.3812 1.5353 0.75996 2.1042 0.80034 3.2111 0.22792zm63.833-0.89001c2.6446-1.2315 5.5779-4.9804 6.46-8.256 0.64305-2.3881-0.78585-4.3027-3.2112-4.3027-1.2257 0-1.2898 0.044-1.2898 0.88494 0 2.474-2.4898 5.7486-4.3708 5.7486-0.66075 0-1.9612-1.3551-1.9612-2.0436 0-0.30987 0.61885-1.5307 1.3752-2.7129 1.1779-1.841 1.3263-2.241 1.0339-2.7873-0.39476-0.73763-2.9073-2.411-3.5989-2.3969-0.25776 5e-3 -1.0697 0.90103-1.8043 1.9906-0.82577 1.2248-1.7188 2.1638-2.3393 2.4597-0.94385 0.45011-1.0515 0.44288-1.807-0.12122-1.1764-0.87827-1.4118-1.3992-1.1831-2.6182 0.30596-1.6309 2.2136-3.8525 4.0435-4.7089 1.4052-0.65759 1.5356-0.80144 1.3673-1.5076-0.28597-1.2-0.65946-1.7918-1.4632-2.3184-2.5274-1.656-6.5998 1.0597-9.0631 6.0438-1.7688 3.579-1.4762 7.0169 0.78098 9.174 2.076 1.9839 4.6233 2.6177 6.8247 1.6979 0.59536-0.24876 1.0998-0.45158 1.121-0.45073 0.0212 9.2e-4 0.06997 0.55175 0.10838 1.2242 0.14 2.4517 1.6746 4.3685 4.2263 5.2792 1.663 0.59346 3.0536 0.51203 4.7505-0.27818zm-28.151-44.822c0.50019 0 0.56096-0.26135 0.56096-2.4122v-2.4122h1.0357c1.804 0 2.5185-0.45152 2.8884-1.8251 0.25929-0.96293 0.24552-1.535-0.06019-2.5008l-0.39638-1.2523-3.4675-0.181v-5.8797c0-6.571-0.16506-7.2762-1.8703-7.9902-1.0665-0.44657-4.1892-0.49-5.2727-0.0733-0.75972 0.29215-9.2305 11.409-10.073 13.22-0.66724 1.4343-0.72917 3.1211-0.16367 4.4572 0.80785 1.9087 1.0903 2.0012 6.3886 2.093l4.8094 0.0833 0.10134 1.8092c0.14793 2.6409 0.88597 3.2479 3.6344 2.9891 0.72796-0.0686 1.576-0.12462 1.8845-0.12462zm-9.4607-11.835c0.45885-0.70481 1.5107-2.3301 2.3374-3.6117 0.8267-1.2816 1.6049-2.3332 1.7292-2.3368 0.12438-4e-3 0.22614 1.6216 0.22614 3.6116v3.6183h-5.127z",
  6: "m23.584 99.89c-20.557-0.17571-19.601-0.0808-21.507-2.1338-2.0076-2.1625-1.8766 0.51999-1.891-38.738l-0.01311-35.779 0.73356-1.4755c0.83508-1.6797 2.7103-3.1368 4.6014-3.5754 0.71347-0.16546 16.104-0.29501 35.564-0.29934 37.156-8e-3 36.066-0.057 38.394 1.7186 0.5907 0.45055 1.3776 1.4464 1.7488 2.213 0.67361 1.3915 0.67478 1.4553 0.68336 37.162 8e-3 34.976-5e-3 35.796-0.6231 37.007-0.81849 1.6044-2.5856 3.1414-4.1079 3.5731-1.4428 0.4091-26.274 0.56085-53.584 0.32744zm23.617-20.871c4.5173-1.676 7.156-4.6527 8.2544-9.3117 0.60511-2.5666 0.60196-4.995-0.0098-7.5906-0.94657-4.0158-2.8077-6.4094-6.219-7.9983-1.5135-0.70496-2.2271-0.82833-4.8198-0.83327-3.528-7e-3 -5.2716 0.52378-7.9931 2.4318-0.96046 0.67337-1.7779 1.1927-1.8165 1.1541-0.18243-0.18244 0.97294-4.9703 1.4911-6.1791 0.76185-1.7773 2.6594-3.8579 4.266-4.6776 1.8072-0.92195 5.5406-1.121 8.217-0.43811 1.1452 0.29223 2.4069 0.61216 2.8037 0.71096 0.59643 0.1485 0.80464-0.0195 1.2013-0.96877 1.1499-2.7521 0.37996-4.8651-2.2399-6.1468-1.4865-0.72727-2.3195-0.89089-5.211-1.0236-1.931-0.0886-4.2802-6.4e-4 -5.3519 0.20053-6.2996 1.1822-10.692 5.7884-12.712 13.329-0.56744 2.1191-0.69036 3.5056-0.70998 8.0087-0.02666 6.1202 0.51839 9.01 2.4039 12.745 1.8607 3.6859 5.6629 6.5698 9.5644 7.2542 2.5677 0.45043 6.7076 0.13967 8.8808-0.66662zm-8.08-6.8108c-2.0581-0.91475-3.2697-3.0885-3.5813-6.4255-0.26437-2.8311-0.01544-3.5302 1.5926-4.4725 3.2243-1.8895 6.3724-1.7748 8.1928 0.2985 2.4796 2.8241 1.9903 8.3576-0.91346 10.331-1.2294 0.83548-3.7295 0.96239-5.2906 0.26857zm46.931-15.581c0-38.169-0.06317-36.746 1.7951-40.414 0.55489-1.095 2.4892-3.3331 5.7068-6.6031 4.1446-4.212 4.9718-4.9135 5.5702-4.7235l0.70286 0.22308-7e-3 35.777c-7e-3 34.297-0.0319 35.83-0.60734 37.059-0.37083 0.79156-3.001 3.6681-6.8805 7.5251l-6.2801 6.2437zm9.434 6.9532c0.75137-0.98511 0.81717-1.332 0.81717-4.3078 0-2.8369 0.0989-3.4223 0.80087-4.7426 0.69813-1.313 0.80087-1.9111 0.80087-4.662 0-1.7357-0.0968-3.1558-0.21504-3.1558-0.11826 0-0.47865 0.23857-0.80087 0.53017-0.5661 0.51232-0.58598 0.25069-0.5902-7.7684-3e-3 -4.5642-0.0913-8.623-0.19754-9.0194-0.31198-1.1641-1.285-0.87442-2.1516 0.6407-0.73259 1.2807-2.3082 9.4129-4.2362 21.864-0.54744 3.5354-0.58413 7.3909-0.08393 8.8257l0.37397 1.0727 1.8632-2.0661 1.8632-2.0661 9e-3 1.7619c0.011 2.2093 0.32467 4.1645 0.66805 4.1645 0.14417 0 0.62986-0.48212 1.0793-1.0714zm-3.3474-11.222c0-0.79322 1.6261-10.902 1.7781-11.054 0.0792-0.0792 0.14399 1.9873 0.14399 4.5922v4.7362l-0.96105 1.0946c-0.54723 0.62326-0.96105 0.8951-0.96105 0.63135zm-77.685-44.685c5.2811-5.238 6.6884-6.4617 8.0087-6.9631 1.5315-0.58167 3.101-0.61215 35.801-0.69545 18.81-0.0479 34.883 0.027 35.719 0.16644 1.2586 0.21004 1.5376 0.38224 1.6263 1.0036 0.086 0.60274-0.81043 1.6525-4.565 5.3461-5.0766 4.9941-6.5326 6.0273-9.7512 6.9198-1.9914 0.55219-4.1886 0.58612-37.68 0.58191l-35.566-4e-3zm40.524 3.6517c5.2105-0.79616 8.9698-2.5294 8.9698-4.1356 0-1.3269-5.3332-2.3513-10.404-1.9985l-2.8759 0.20008 0.7215-0.72246c0.6951-0.69603 0.98408-0.72832 7.899-0.88263 6.5343-0.14582 7.2544-0.21759 8.0346-0.80088 0.47136-0.35237 0.87785-0.78484 0.90331-0.96104 0.06678-0.46228-18.054-0.59117-20.212-0.14376-1.6461 0.3412-4.1852 1.8208-6.4907 3.7822-0.90084 0.76642-1.0427 1.0345-0.72176 1.3637 0.60302 0.61861 3.4787 0.82337 6.9456 0.49453 4.8174-0.45695 7.4592 0.39682 4.6749 1.5109-1.563 0.6254-7.4736 0.71413-10.813 0.16232-1.8912-0.31254-2.3908-0.28184-3.909 0.24025-3.0524 1.0497-2.3272 1.9054 2.0026 2.3629 3.4294 0.36236 11.433 0.11508 15.275-0.47194z",
  8: "m49.085 99.9c-0.4326-0.10463-1.4548-0.59407-2.2716-1.0876-0.81679-0.49357-3.3592-1.9723-5.6497-3.286-2.2906-1.3138-4.5622-2.6196-5.0481-2.902-0.48588-0.28233-4.9724-2.8683-9.97-5.7467-13.049-7.5154-15.619-9.0113-15.889-9.2473-0.13188-0.11538 17.752-0.20979 39.741-0.20979 24.319 0 39.887 0.0909 39.741 0.23203-0.13188 0.12762-3.1361 1.8991-6.6761 3.9366-3.54 2.0376-7.4585 4.2995-8.7079 5.0265s-4.3161 2.4944-6.8149 3.9274c-2.4988 1.4331-5.7359 3.3086-7.1935 4.168-5.4899 3.2364-8.985 5.1246-9.7176 5.2497-0.41647 0.0711-1.1112 0.0438-1.5438-0.0609zm9.4383-6.466c0.61184-0.42854 0.75239-1.5542 0.29969-2.4001-0.24422-0.45633-0.57384-0.48821-5.0481-0.48821-2.6327 0-4.7868-0.0511-4.7868-0.11349 0-0.0624 1.5901-2.1734 3.5337-4.6911 4.0957-5.3056 4.263-5.8113 2.2078-6.67-0.55545-0.23208-1.6891-0.3884-2.8168-0.3884h-1.8872l-0.9604 1.3704c-0.52822 0.75374-1.5283 2.1885-2.2224 3.1884-0.69411 0.9999-2.1991 3.1281-3.3444 4.7294-1.7229 2.4088-2.0823 3.0752-2.0823 3.8606 0 0.7248 0.15722 1.0729 0.66505 1.4723 0.6394 0.50295 0.95843 0.52312 8.2732 0.52312 6.4774 0 7.6915-0.0584 8.1691-0.39292zm-51.313-19.302c-0.16077-0.26014 0.05215-0.67208 2.54-4.9143 1.69-2.8817 9.2994-16.064 11.292-19.561 0.83037-1.4576 2.3053-4.0132 3.2775-5.6791 3.0162-5.1678 4.2906-7.3702 7.8875-13.63 3.341-5.8143 8.5876-14.905 11.363-19.688 0.72494-1.2494 2.4241-4.1792 3.7758-6.5107 1.3518-2.3315 2.5866-4.1979 2.744-4.1475 0.15747 0.0504 1.2958 1.8444 2.5296 3.9867 1.2338 2.1423 3.6909 6.3939 5.4603 9.448 1.7694 3.0541 5.799 10.039 8.9547 15.523 3.1557 5.4835 5.9547 10.311 6.2201 10.727 0.26535 0.41647 1.8793 3.1992 3.5866 6.1839 1.7073 2.9847 4.2228 7.3576 5.59 9.7176 8.9107 15.381 10.524 18.268 10.357 18.538-0.22781 0.36862-85.35 0.3745-85.578 6e-3zm46.761-11.709c2.9657-0.78952 5.2227-2.4927 6.194-4.6743 0.63914-1.4355 0.82693-3.7973 0.44732-5.6259-0.33969-1.6363-1.561-3.4655-3.0734-4.6031l-0.97331-0.73213 1.087-1.0415c1.6808-1.6104 2.307-3.1242 2.2981-5.5549-0.0061-1.6776-0.11951-2.2354-0.67001-3.2973-0.68892-1.3288-2.1702-2.8412-3.4113-3.483-2.1549-1.1143-6.7051-1.514-9.3175-0.81837-2.7706 0.7377-4.7318 2.2242-5.9552 4.5137-0.482 0.90204-0.56946 1.4534-0.56946 3.5898 0 2.8857 0.36568 3.8571 2.0955 5.5662l0.99186 0.98003-1.2155 1.0928c-0.68964 0.62004-1.5207 1.7155-1.9211 2.5322-0.59793 1.2196-0.70421 1.7476-0.69618 3.4586 0.01923 4.0933 2.3521 6.8837 6.7437 8.0664 1.7268 0.46505 6.2485 0.48255 7.9456 0.0308zm-6.1701-5.4367c-1.0505-0.64054-1.5898-1.7184-1.5898-3.1777 0-1.5533 0.6221-2.7936 1.7882-3.5654 1.9569-1.295 3.6443-0.94652 5.1825 1.0702 0.59514 0.78028 0.71914 1.1896 0.71914 2.3738 0 1.6394-0.46813 2.5434-1.709 3.3-1.094 0.66706-3.2964 0.66661-4.3911-1e-3zm0.22824-13.276c-1.2672-1.0847-1.718-2.3942-1.3258-3.8509 0.60188-2.2352 3.2591-3.1796 5.2591-1.8691 1.9924 1.3054 1.6601 4.7846-0.57711 6.0423-1.4161 0.79604-2.1298 0.72751-3.3563-0.32229zm-42.455 3.9674c0-21.357 0.01964-22.311 0.47795-23.209 0.63259-1.2395 0.98936-1.5339 3.8129-3.1472 3.8834-2.2189 8.7271-5.0088 12.242-7.0512 1.8047-1.0487 5.1554-2.9853 7.4459-4.3034 2.2906-1.3182 6.3795-3.6774 9.0865-5.2429s5.408-3.1263 6.0021-3.4686l1.0802-0.62241-2.2394 3.8775c-1.2317 2.1326-3.5791 6.206-5.2165 9.0518-1.6374 2.8459-3.742 6.4805-4.6768 8.0769-1.5244 2.6033-4.6978 8.1019-11.726 20.319-1.2779 2.2212-3.8367 6.6509-5.6864 9.8438-3.2764 5.656-5.3293 9.2177-8.5832 14.892-0.87569 1.527-1.6881 2.8843-1.8054 3.0162-0.11726 0.13188-0.21321-9.7827-0.21321-22.032zm13.756-14.17c5.4097-4.6229 5.7763-4.9941 6.4638-6.5443 0.83392-1.8804 0.87397-3.6254 0.14099-6.1436-0.35345-1.2143-0.71304-2.3217-0.79908-2.4609-0.56873-0.92022-2.5262 0.53112-3.2784 2.4307-0.37585 0.94918-0.37832 1.1762-0.02743 2.52 0.2121 0.81224 0.3043 1.5494 0.20489 1.6381-0.87046 0.77678-7.3601 6.4211-8.4783 7.3739-2.2251 1.8961-2.8868 3.6043-2.5639 6.6195l0.17602 1.6436 1.6828-1.4894c0.92556-0.81917 3.8409-3.3336 6.4785-5.5876zm68.664 25.412c-3.4647-5.9973-7.6818-13.289-9.3713-16.205-3.0761-5.3079-14.865-25.724-15.814-27.386-0.27733-0.48588-2.2513-3.9085-4.3866-7.6058-2.1353-3.6973-3.8823-6.7811-3.8823-6.8529 0-0.12093 8.5229 4.7667 25.871 14.836 3.887 2.2562 8.3735 4.8355 9.97 5.7319 2.5703 1.4431 2.9678 1.7586 3.4719 2.7555l0.56929 1.1258-0.0645 22.252-0.0644 22.252zm1.9933-17.185c0.44706-0.5986 0.53304-1.1462 0.61168-3.8964 0.10871-3.8012-0.21695-5.9272-1.3685-8.934-1.3829-3.611-3.8552-6.8498-6.001-7.8618-2.2367-1.0548-3.0728 0.14056-3.0658 4.3832l0.0048 2.9026-1.0775-1.162-1.0775-1.162v-3.7112c0-4.7389-0.24134-5.7146-1.7989-7.2721-2.07-2.07-2.0451-2.1348-1.9467 5.0472l0.0857 6.2531 0.80788 1.6345c1.0122 2.048 6.9244 8.3386 7.8281 8.3291 0.81066-8e-3 1.1655-0.86532 0.98462-2.3774-0.41454-3.465-0.46164-4.1946-0.30984-4.7995 0.2154-0.85824 0.89302-0.84223 1.719 0.0406 1.1321 1.21 1.5461 2.3335 1.6652 4.5194 0.11185 2.0518-0.0013 2.5289-0.9579 4.039-0.69358 1.0949 1.9796 5.1838 3.1394 4.8021 0.13038-0.0429 0.47113-0.39144 0.75722-0.77452z",
  10: "m29.505 80.775c-10.017-10.513-20.246-21.25-22.732-23.858l-4.5194-4.7431 1.3568-0.36067c0.74624-0.19835 4.8902-1.2674 9.2088-2.3756l7.852-2.015 3.3807 1.5508c1.8594 0.85295 7.9693 3.6898 13.577 6.3042l10.197 4.7534v19.932c0 10.963-0.02454 19.931-0.05453 19.93-0.02999-1e-3 -8.2501-8.6044-18.267-19.118zm5.3813-5.2948c1.6725-0.75936 2.1868-2.4185 1.4241-4.5938-0.41429-1.1817-0.43326-1.1994-1.2683-1.1837-0.46624 9e-3 -1.1124 0.083-1.4359 0.16483-0.57932 0.14661-0.58342 0.16021-0.27264 0.90401 0.40836 0.97734 0.39807 1.407-0.04545 1.8971-0.48098 0.53147-1.7372 0.51431-2.6399-0.0361-0.39989-0.24382-0.91932-0.86275-1.1878-1.4153-0.64515-1.3279-0.40039-2.0652 0.82727-2.4917l0.88312-0.30683-0.625-1.154-0.625-1.154-1.0464 0.12393c-1.4301 0.16938-2.5138-0.36714-3.3249-1.6461-1.1484-1.8108-0.70134-3.3 0.9902-3.2984 1.1127 1e-3 2.0987 0.58577 2.7415 1.6259 0.27167 0.43957 0.6169 0.75202 0.76718 0.69436 0.15029-0.0577 0.72868-0.17315 1.2853-0.25663 0.55664-0.0835 1.0598-0.22903 1.1182-0.32346 0.17377-0.28116-1.7748-2.7158-2.6663-3.3316-1.5176-1.0481-2.4185-1.3034-4.229-1.1986-2.8139 0.16288-4.0134 1.2136-4.0117 3.5141 0.0018 2.4322 1.8713 5.2416 4.1018 6.1642 0.94535 0.39101 0.94703 0.39369 0.63562 1.0179-0.90675 1.8176 1.4759 5.4031 4.2474 6.3917 1.2167 0.43399 3.2755 0.38304 4.3566-0.1078zm17.302 4.5504v-19.969l0.81792-0.3937c5.1954-2.5007 26.107-12.12 26.348-12.12 0.17575 0 4.4984 1.0449 9.6058 2.322l9.2863 2.322-1.8419 1.8767c-1.0131 1.0322-10.849 11.25-21.858 22.706-11.009 11.456-20.543 21.369-21.187 22.027l-1.1707 1.1972zm20.461-5.8012c0.45291-1.0704 0.58121-1.5942 0.40623-1.6588-0.14066-0.0519-1.8008-0.36982-3.6892-0.70653l-3.4334-0.61218 1.3613-1.2034c2.9889-2.6421 5.4478-5.4234 7.2619-8.2138 1.1377-1.75 2.2786-3.8571 2.2786-4.2082 0-0.17351-2.8169-0.80006-2.9448-0.65499-0.03139 0.0356-0.37593 0.70273-0.76563 1.4825-1.9081 3.8178-5.0852 7.8445-8.6338 10.942-1.9319 1.6866-2.2092 2.0227-2.6237 3.1804l-0.46344 1.2945 5.2619 0.97762c2.8941 0.5377 5.2754 0.97028 5.2919 0.96131 0.01649-9e-3 0.32788-0.72032 0.69197-1.5808zm-35.401-23.649c-6.9573-3.2382-12.728-5.9659-12.823-6.0615-0.16203-0.16202 25.324-44.519 25.579-44.519 0.26692 0 25.752 44.353 25.583 44.522-0.17776 0.17776-25.461 11.981-25.614 11.958-0.04098-6e-3 -5.7669-2.6609-12.724-5.8991zm15.66-5.9708c1.6923-0.80307 2.8372-2.7157 3.4304-5.7308 0.41991-2.1344 0.1723-7.863-0.41915-9.6974-0.60297-1.8701-1.5949-3.1642-2.9655-3.8688-0.95103-0.4889-1.3518-0.55695-3.2697-0.55529-2.5524 2e-3 -3.4816 0.3673-4.772 1.8748-1.4496 1.6935-2.2424 5.3432-2.0325 9.3561 0.25608 4.8958 1.351 7.4013 3.8012 8.6984 1.2854 0.68046 4.7204 0.63792 6.2272-0.0772zm-4.1649-2.8432c-0.512-0.22245-0.85643-0.6114-1.1996-1.3547-0.44567-0.96524-0.48141-1.3665-0.48141-5.4049 0-3.7078 0.05999-4.5178 0.39988-5.3987 0.48755-1.2636 1.0518-1.69 2.2366-1.69 1.8859 0 2.5777 1.3207 2.8275 5.3985 0.16484 2.6902-0.13482 5.8621-0.68334 7.233-0.276 0.6898-0.5704 1.0229-1.0995 1.244-0.88623 0.37028-1.0917 0.36749-2.0001-0.0272zm-48.248 6.3155c0-0.14198 12.001-12.966 12.134-12.966 0.04965 0-0.0725 0.24844-0.27146 0.55208-0.19896 0.30366-0.32391 0.58678-0.27767 0.62916 0.09114 0.0835 6.0619 0.78177 6.685 0.78177 0.22797 0 0.70674-0.52288 1.1972-1.3075 0.44952-0.71913 0.8173-1.3444 0.8173-1.3896 0-0.0451-0.61344-0.14904-1.3632-0.2309-2.3054-0.25171-2.9957-0.3908-2.8787-0.58004 0.06181-0.10003 1.4303-0.97486 3.0412-1.9441 3.447-2.0741 5.0476-3.464 6.4379-5.5901 1.6248-2.4848 1.9357-4.5047 0.82346-5.3491-0.46965-0.35654-0.4292-0.40802 4.198-5.3438 2.5697-2.7411 6.1869-6.6032 8.0381-8.5826 1.8512-1.9794 3.6109-3.8442 3.9105-4.1441l0.54468-0.54529-0.4292 0.7634c-0.41378 0.73596-22.805 40.185-22.873 40.297-0.04087 0.0678-19.341 5.0664-19.571 5.0686-0.08997 8.9e-4 -0.16358-0.0527-0.16358-0.11911zm89.063-2.346-9.6329-2.4293-11.4-20.072c-6.27-11.04-11.546-20.318-11.724-20.617-0.21986-0.3695-0.04179-0.26403 0.55238 0.32716 1.3846 1.3777 17.082 18.183 17.082 18.288 0 0.0518-0.34071 0.15798-0.75713 0.2361-1.4075 0.26405-1.8031 1.603-0.97757 3.3083 0.57523 1.1883 1.9618 2.7586 3.1694 3.5895 0.85366 0.58733 0.93777 0.72189 0.81987 1.3114-0.22213 1.1107 1.1595 3.5816 2.944 5.265 1.6933 1.5974 2.9936 2.312 4.5402 2.4952 1.8873 0.22352 3.3971-0.84019 3.0541-2.1518-0.05579-0.2135-0.03712-0.38046 0.04164-0.37104 0.07876 9e-3 2.0571 2.0762 4.3964 4.5927 2.3393 2.5166 5.12 5.5024 6.1794 6.6353 1.0594 1.1328 1.7956 2.0513 1.6358 2.041-0.15971-0.0103-4.6252-1.1119-9.9233-2.448zm-7.0527-10.993c-1.3492-0.53955-3.136-2.865-3.0146-3.9233 0.06426-0.56018 0.14353-0.60968 0.95323-0.5954 1.0641 0.0188 1.9641 0.62967 2.9497 2.0022 0.45953 0.63988 0.7101 1.2518 0.7249 1.7703 0.02087 0.73119-0.02789 0.79563-0.63173 0.83473-0.35989 0.0233-0.80157-0.0165-0.98151-0.0885zm-66.621-3.142c0.35287-0.43388 2.2611-2.5186 4.2404-4.6328 2.5884-2.7647 3.7366-3.8445 4.0896-3.846 1.153-5e-3 0.25405 2.4337-1.4984 4.0649-0.40547 0.37742-2.0132 1.4902-3.5727 2.4728-1.5595 0.9826-3.0751 1.9988-3.368 2.2583-0.42899 0.38005-0.40778 0.31839 0.10906-0.31711zm60.498-4.944c-1.2005-1.2005-1.5626-2.1464-0.98351-2.5698 0.82022-0.59976 2.8708 0.6999 3.5308 2.2379 0.41708 0.97182 0.2021 1.3754-0.73268 1.3754-0.63 0-0.96228-0.19107-1.8146-1.0434z",
  12: "m48.876 99.925c-0.45927-0.0786-6.554-2.0705-13.544-4.4265-6.9898-2.356-12.721-4.2837-12.735-4.2837-0.01444 0-0.12689-0.24294-0.24988-0.53985-0.28745-0.69397-0.30866-0.65609 2.5527-4.5588 1.2738-1.7374 2.8265-3.867 3.4503-4.7324 0.62383-0.86538 1.3574-1.8048 1.6303-2.0876l0.49602-0.51417h19.304c13.342 0 19.436 0.0614 19.73 0.19888 0.5578 0.26025 8.185 10.515 8.2705 11.12 0.03617 0.25562-0.04469 0.6134-0.17959 0.79508-0.28626 0.38548-25.735 8.9209-27.058 9.0751-0.45813 0.0534-1.2087 0.0329-1.668-0.0457zm6.2955-5.393c1.8169-0.56083 2.7971-1.4387 2.7971-2.505 0-0.90488-0.34901-1.4197-1.3539-1.9972-1.5298-0.87912-5.5089-1.2948-7.7851-0.81331-1.3971 0.29555-1.6485 0.10986-0.77815-0.57475 0.99949-0.78619 2.1874-1.0121 4.7065-0.8949 1.2839 0.0597 2.51 0.16119 2.7247 0.22547 0.5572 0.16688 1.4633-0.63288 1.3-1.1474-0.1637-0.51577-0.73041-0.74023-2.5352-1.0041-1.8834-0.27538-5.5235-0.13695-7.3199 0.27836-3.4869 0.80615-5.469 3.0996-4.7508 5.4968 0.4621 1.5423 2.2335 2.8145 4.5289 3.2525 2.0953 0.39981 6.7034 0.22753 8.4658-0.31649zm-6.4075-1.6204c-0.6989-0.32618-0.99057-0.74835-0.99888-1.4458-0.0035-0.29342 2.31-0.6716 3.1945-0.52218 0.96218 0.16256 1.7168 0.81134 1.5511 1.3335-0.25311 0.79747-2.5603 1.1882-3.7467 0.63446zm9.2364-9.0553c0.38522-0.34861 0.45468-1.359 0.11667-1.697-0.16625-0.16625-2.2336-0.22267-8.1583-0.22267-7.6558 0-7.9424 0.0126-8.1277 0.35893-0.2916 0.54486-0.23197 1.0128 0.18627 1.4617 0.37738 0.40505 0.39811 0.40611 8.011 0.40611 6.8419 0 7.6678-0.0318 7.972-0.30711zm-39.146 4.4359c-0.20502-0.1786-2.5663-3.3726-5.2473-7.0978s-6.2367-8.6519-7.9016-10.948c-1.6649-2.2964-3.1742-4.551-3.354-5.0102-0.29962-0.76526-0.33169-1.967-0.38375-14.381-0.03124-7.4504-0.0072-13.818 0.05349-14.151 0.06336-0.3472 0.29927-0.7283 0.55431-0.89541 0.42229-0.27669 0.75543-0.18617 6.8108 1.8507 5.4038 1.8177 6.4418 2.2248 6.8627 2.6915 0.35661 0.39542 0.84275 1.6354 1.7303 4.4135 0.67892 2.125 1.8887 5.9094 2.6884 8.4099 0.79968 2.5005 2.0943 6.5504 2.877 8.9998 0.78267 2.4494 1.9506 6.0818 2.5954 8.072 0.64482 1.9902 1.4016 4.3874 1.6818 5.3272 0.49778 1.6698 0.50179 1.7206 0.17552 2.2268-1.1347 1.7604-7.6029 10.481-7.8865 10.633-0.49654 0.26574-0.83351 0.22802-1.2567-0.14066zm-3.9045-14.271c0.53266-0.48205 0.41934-1.4275-0.34284-2.8604-0.3752-0.70536-0.64659-1.3115-0.60308-1.3469 0.04351-0.0355 1.2482-0.46438 2.677-0.95316 3.5109-1.201 3.5056-1.1972 3.3801-2.4135-0.09053-0.87718-0.91006-3.313-1.2362-3.6743-0.20076-0.2224-7.8457 2.455-8.2211 2.8792-0.72987 0.82475-0.27454 2.7225 1.3548 5.6466 1.5957 2.8638 2.2137 3.4262 2.9914 2.7225zm-3.6613-11.997c0.15556-0.62982 0.09886-0.85957-0.52157-2.1134-0.38286-0.77373-0.6284-1.4682-0.54566-1.5434 0.08274-0.0752 1.3308-0.52649 2.7735-1.0031 2.7091-0.89492 3.223-1.2104 3.2212-1.9779-0.0024-1.0637-1.1654-4.0678-1.5748-4.0678-0.54927 0-7.8187 2.6434-8.0271 2.9189-0.32401 0.42833-0.28911 1.8575 0.07118 2.9149 0.36759 1.0788 2.3499 4.6705 2.9044 5.2624 0.28089 0.29984 0.56613 0.40989 0.96184 0.37112 0.48114-0.0472 0.58778-0.15737 0.73706-0.76176zm68.43 26.268c-0.32931-0.28649-1.9739-2.4529-6.6838-8.8045-0.73392-0.98974-1.3344-1.9752-1.3344-2.1898 0-0.21467 0.53732-2.0352 1.194-4.0457 0.65673-2.0105 3.3353-10.252 5.9524-18.315 2.6171-8.0627 4.8563-14.754 4.9759-14.869 0.28774-0.2765 12.736-4.4152 13.181-4.3825 0.19002 0.0139 0.50316 0.16806 0.69586 0.34245 0.33767 0.30558 0.35021 0.82889 0.34628 14.438-4e-3 13.287-0.0242 14.164-0.34384 14.863-0.29545 0.64544-2.899 4.3941-5.0262 7.237-0.38185 0.5103-2.7648 3.8087-5.2954 7.3298-5.7041 7.9366-6.0523 8.4109-6.2971 8.5795-0.34552 0.23794-0.97912 0.15314-1.3652-0.18272zm9.7802-18.742c0.47485-0.44313 0.76847-1.2552 2.231-6.17 0.92632-3.1128 1.6836-5.8893 1.6829-6.17-2e-3 -0.73218-0.6169-1.2894-1.2567-1.1386-0.27911 0.0657-0.55984 0.17141-0.62383 0.23478-0.064 0.0633-0.59713 1.7435-1.1848 3.7337-0.58764 1.9902-1.0878 3.6421-1.1114 3.671-0.0508 0.0621-1.0252-1.5936-2.798-4.7545-0.70628-1.2593-1.4381-2.3728-1.6262-2.4745-0.68238-0.36877-1.1892-0.0255-1.7617 1.1934-0.29926 0.63715-0.64801 1.5772-0.77499 2.089l-0.23087 0.93051 0.86854 1.389c4.7971 7.6718 5.002 7.9575 5.7174 7.9706 0.177 3e-3 0.56787-0.22374 0.86861-0.5044zm-58.015 6.7589c-0.32908-0.11981-0.75846-0.38484-0.95417-0.58896-0.21698-0.22631-1.6368-4.3899-3.6386-10.67-1.8055-5.6643-3.9793-12.47-4.8306-15.123-2.6919-8.3902-3.0606-9.5811-3.0606-9.8857 0-0.61049 0.88608-1.5717 2.5656-2.7832 0.95182-0.68658 2.1364-1.5406 2.6323-1.8978 1.3041-0.9393 5.5779-4.0426 15.637-11.355 4.9426-3.5927 9.1514-6.5237 9.5101-6.6228 0.42184-0.11648 0.88268-0.11168 1.3376 0.0139 0.41704 0.11514 3.2868 2.0854 7.1906 4.9368 3.5731 2.6098 7.9996 5.8437 9.8367 7.1864 6.5371 4.7779 9.2998 6.7868 10.905 7.9296 1.6486 1.1737 2.3628 2.1036 2.3628 3.0764 0 0.22513-0.63242 2.349-1.4054 4.7197-1.8539 5.6859-3.2517 9.9841-6.1991 19.063-1.342 4.1334-2.6875 8.2745-2.9901 9.2023-0.57493 1.7629-1.0954 2.4747-2.0822 2.8475-0.77499 0.29282-36.008 0.24621-36.818-0.0487zm13.033-14.347c0.25269-0.097 0.27946-1.2588 0.23429-10.168l-0.05099-10.059-0.45543-0.6645c-0.5859-0.85485-1.2636-1.2467-2.3861-1.3797-0.80194-0.095-1.1425-1.9e-4 -3.1119 0.86558-1.2163 0.53473-2.4711 1.1663-2.7884 1.4034-1.4009 1.0469-1.5616 3.1149-0.35907 4.6186 0.28611 0.35777 0.30969 0.35599 1.8302-0.13917 0.84717-0.27589 1.6397-0.50162 1.7612-0.50162 0.16706 0 0.2209 1.7662 0.2209 7.2462 0 5.93 0.04834 7.3396 0.26611 7.7608 0.36375 0.70341 0.74519 0.98758 1.5529 1.1569 0.6995 0.14664 2.77 0.0589 3.2863-0.13919zm18.259-0.33582c0.28674-0.14828 0.62666-0.52385 0.75537-0.83461 0.26227-0.63317 0.17838-2.3992-0.15271-3.2149l-0.20908-0.51509-3.918 0.0173c-2.1549 0.01-3.9444-9e-3 -3.9767-0.0416-0.03228-0.0324 1.0708-1.0192 2.4513-2.1929 3.022-2.5693 4.0532-3.665 4.8158-5.1174 1.1969-2.2793 1.2821-4.414 0.259-6.4921-1.2365-2.5117-3.8027-3.7922-7.5999-3.7922-3.8533 0-6.0514 1.0612-6.4383 3.1082-0.1746 0.92389 0.07402 1.8448 0.6863 2.5422l0.5551 0.63222 1.1591-0.5424c0.63749-0.29832 1.657-0.6347 2.2656-0.74752 2.1922-0.40641 4.1683 0.51118 4.1683 1.9356 0 1.4824-0.64266 2.3039-4.6087 5.8915-3.3598 3.0393-3.8488 3.5516-4.2353 4.4376-0.61336 1.406-0.26294 3.729 0.72041 4.7757l0.39462 0.42005h6.1933c5.0528 0 6.2893-0.0496 6.7146-0.26959zm-52.758-26.155c-6.0718-2.0853-6.6054-2.3378-6.6054-3.1252 0-0.18969 1.0229-1.7743 2.2732-3.5213 1.2502-1.747 2.6072-3.6531 3.0154-4.2357 3.5772-5.1053 10.513-14.658 11-15.149 0.78405-0.79144 1.7133-1.2573 3.8152-1.9126 2.0542-0.64041 6.2535-1.9676 16.414-5.1875 6.5366-2.0715 7.7223-2.3965 8.072-2.2124 0.2255 0.11872 0.47134 0.30773 0.54632 0.42002 0.07498 0.11229 0.13761 3.3406 0.13917 7.1741l0.0028 6.9699-15.68 11.401c-12.357 8.9848-15.808 11.409-16.283 11.438-0.36538 0.0226-3.0082-0.78887-6.7086-2.0598zm16.126-10.677c2.9747-1.4109 6.8436-4.67 7.7839-6.5568 0.66686-1.3382 0.64331-2.4067-0.06873-3.1187-0.4683-0.46831-0.68217-0.54242-1.5652-0.54242-0.56254 0-1.2486 0.0859-1.5245 0.19076-0.27595 0.10492-0.53385 0.15863-0.57311 0.11937-0.03926-0.0393 0.13832-0.43825 0.39463-0.88662 1.2392-2.1679-0.16732-3.735-2.8196-3.1414-1.9317 0.4323-5.1019 2.3687-7.4161 4.5299-1.9286 1.8011-2.3633 2.7807-1.4885 3.3539 0.68244 0.44715 1.3168 0.18272 2.5751-1.0735 1.5975-1.5948 3.0848-2.5559 4.139-2.6747 0.85828-0.0967 0.94508-0.0255 0.84776 0.69569-0.0593 0.43946-0.90803 1.2482-2.4651 2.349-1.2001 0.84846-1.4381 1.1013-1.4381 1.5282 0 0.46844 0.43608 1.037 1.0723 1.3979 0.14461 0.0821 0.85003-0.30368 1.8064-0.98777 2.0322-1.4536 2.9827-1.9345 3.5447-1.7935 0.52825 0.13258 0.6068 0.90011 0.15774 1.5412-0.68527 0.97837-3.3985 2.7306-5.1067 3.298-0.78426 0.26049-1.002 0.4313-1.2225 0.95906-0.31819 0.76153-0.18556 1.3192 0.36747 1.545 0.5874 0.23991 1.3325 0.0579 2.9991-0.73257zm50.915 8.6737c-3.1006-2.265-6.7358-4.9162-8.078-5.8916-1.3423-0.97539-5.9141-4.306-10.16-7.4013l-7.7191-5.6278v-13.861l0.49307-0.38784c0.31429-0.24723 0.63388-0.34731 0.88143-0.27604 0.2136 0.0615 3.812 1.1966 7.9965 2.5225s9.8627 3.1208 12.618 3.9888c2.7556 0.86797 5.3442 1.7733 5.7525 2.0118 1.1143 0.65106 1.8067 1.4681 5.1114 6.0311 1.6631 2.2964 3.7037 5.0937 4.5348 6.2164 0.83102 1.1227 2.1112 2.8762 2.8449 3.8968 0.73366 1.0206 2.2106 3.0573 3.2821 4.526 2.0244 2.7748 2.2761 3.3883 1.6235 3.957-0.39427 0.34358-12.475 4.4136-13.101 4.4136-0.28492 0-2.4591-1.4724-6.081-4.1182zm0.91908-8.254c0.58677-0.37257 1.0168-1.4556 0.87598-2.2062-0.06203-0.33066-0.31223-0.97629-0.55598-1.4347l-0.4432-0.83354 0.70489 0.0946c0.91949 0.12332 1.9467-0.22628 2.4153-0.82202 0.9199-1.1694 0.13942-3.0727-2.1406-5.2201-4.0619-3.8256-9.1872-5.3096-10.379-3.0051-0.37728 0.72958-0.3546 1.4543 0.07168 2.2904l0.35317 0.69272-0.88929-0.11797c-1.0771-0.14289-2.0151 0.13632-2.6196 0.77976-1.3867 1.476 0.51403 4.7151 4.2806 7.2949 3.7913 2.5967 6.7579 3.483 8.3259 2.4874zm-5.8835-3.786c-1.3845-0.55421-2.4754-2.0021-2.0738-2.7524 0.28792-0.53799 1.0433-0.57151 2.3331-0.10353 1.201 0.43578 2.1613 2.2074 1.5357 2.833-0.26161 0.26161-1.1696 0.27321-1.7949 0.023zm2.2959-4.4181c-1.4563-0.67046-1.9064-2.6191-0.60497-2.6191 0.87543 0 2.739 1.4526 2.739 2.135 0 0.38404-0.53597 0.83453-0.98746 0.82998-0.22234-2e-3 -0.73828-0.15785-1.1465-0.3458z",
  20: "m49.355 99.528c-0.24708-0.25657-1.6214-1.7492-3.0541-3.317-2.3047-2.5219-3.516-3.8292-5.2938-5.7131-0.2773-0.29384-1.5251-1.6542-2.773-3.0229-2.3561-2.5844-5.1488-5.6429-7.9097-8.6624-0.88412-0.96693-2.926-3.1848-4.5376-4.9285-1.6116-1.7438-2.9553-3.2374-2.9861-3.3192-0.03234-0.0858 11.461-0.14867 27.183-0.14867 14.982 0 27.24 0.0489 27.24 0.10862 0 0.0597-0.35576 0.49459-0.79058 0.96634-0.43482 0.47174-1.5941 1.7274-2.5761 2.7904-2.0061 2.1714-6.6115 7.1835-16.129 17.553-7.9441 8.6552-7.4759 8.1604-7.7209 8.1604-0.11174 0-0.40531-0.20993-0.65239-0.46651zm-3.7748-13.817c0.39727-2e-3 0.81169-0.3825 3.5099-3.2228 2.3664-2.491 2.4207-2.5693 2.4207-3.4926 0-0.64199-0.08645-0.869-0.47136-1.2378-0.47061-0.45088-0.47552-0.4516-3.1091-0.4516h-2.6377v-0.58029c0-0.77677-0.29798-1.3867-0.73474-1.5039-0.66048-0.17724-2.2232-0.10269-2.5286 0.12063-0.23999 0.1755-0.29005 0.40128-0.24219 1.0925l0.06032 0.87127-0.72189-1e-4c-0.54246-8e-5 -0.82442 0.10243-1.1344 0.4124-0.46236 0.46236-0.49288 0.65126-0.22801 1.4111 0.17624 0.50555 0.22516 0.52926 1.0924 0.52926h0.90788l0.0018 2.0587c0.0024 2.6671 0.10714 3.2727 0.62472 3.6118 0.53088 0.34786 1.4868 0.54218 2.2304 0.45344 0.32351-0.0386 0.75546-0.071 0.95989-0.072zm-0.45571-4.4549v-1.597h2.7298l-0.8107 0.96633c-0.44588 0.53148-1.0601 1.2502-1.3649 1.597l-0.55419 0.6307zm12.321 4.2144c0.8131-0.22371 1.6667-0.53017 1.897-0.68103 0.80329-0.52633 0.85761-1.4792 0.12208-2.1415-0.29264-0.26347-0.39883-0.26725-1.2377-0.044-0.50468 0.1343-0.97433 0.24508-1.0437 0.24618-0.06933 1e-3 -0.12605-1.54-0.12605-3.4246 0-4.0332-0.0313-4.1238-1.4718-4.2622-0.4742-0.0456-1.1311-0.0324-1.4598 0.0293l-0.59765 0.11213v4.625c0 4.7022 0.05332 5.1523 0.65475 5.5273 0.78945 0.49217 1.5119 0.49514 3.2628 0.0134zm-15.934 10.222c-1.4789-0.86882-3.3696-1.9615-4.2015-2.4283-0.83189-0.46671-2.231-1.269-3.1091-1.783-0.87811-0.5139-2.1638-1.2552-2.857-1.6474-1.1159-0.63127-6.3995-3.7016-7.0585-4.1017-0.16478-0.10005 0.01413-0.12419 0.51658-0.0697 1.0579 0.11473 2.0979-0.40834 2.2576-1.1355 0.18747-0.85356-0.60997-2.1791-2.2134-3.6793-1.6671-1.5597-2.903-2.2412-3.9281-2.1659-0.87311 0.0642-1.0924 0.35849-0.9267 1.2436 0.09952 0.53145 0.40876 0.93983 1.6115 2.1282 0.85734 0.84704 1.3737 1.4705 1.2179 1.4705-0.53059 0-1.7144-0.8545-2.7635-1.9948-1.1112-1.2078-1.7484-1.5858-1.9198-1.139-0.14181 0.36954 0.20176 0.9087 1.326 2.0809l1.0049 1.0478-3.1753-1.8243c-7.5298-4.3261-9.5448-5.5157-9.5908-5.6619-0.0413-0.13126 11.913-5.2904 12.243-5.2835 0.06231 1e-3 2.5958 2.7035 5.63 6.0049 3.0342 3.3014 7.3653 8.0091 9.6247 10.462 2.2594 2.4525 4.8266 5.2532 5.7049 6.2237 0.87829 0.97054 2.0525 2.2373 2.6094 2.815 0.55691 0.57771 0.93912 1.043 0.84935 1.034-0.08977-9e-3 -1.3732-0.72718-2.8521-1.596zm-11.008-11.851c0-0.16876-3.1603-3.806-4.474-5.1492-0.56794-0.58069-1.1402-0.69509-1.6419-0.32824-0.27162 0.19861-0.11049 0.43344 1.8161 2.6469 1.1628 1.3359 2.3223 2.5609 2.5767 2.7222 0.51342 0.32542 1.7231 0.40145 1.7231 0.10829zm27.785 10.48c2.7071-2.9298 5.6036-6.0821 16.292-17.73 2.9473-3.212 5.4213-5.84 5.4977-5.84 0.1134 0 3.2765 1.3251 11.923 4.9947l0.57582 0.24439-0.49178 0.29554c-0.50069 0.30087-2.6666 1.5541-7.6343 4.4173-1.5251 0.87902-4.7393 2.7344-7.1425 4.123-2.4032 1.3886-6.5627 3.789-9.2432 5.3342-6.2842 3.6225-7.7929 4.4953-10.283 5.9487-1.1263 0.6575-2.0933 1.1954-2.1488 1.1954s1.1393-1.3424 2.6553-2.983zm15.411-11.055 0.6075-0.5932 1.5614 0.603c1.3194 0.50957 1.6385 0.57613 2.0591 0.42951 0.62617-0.21829 1.4067-0.85993 2.1111-1.7354l0.54619-0.67886v-2.4934c0-2.486-1e-3 -2.4942-0.42777-2.7736-0.78128-0.51191-1.4935-0.12225-3.4114 1.8664l-1.6992 1.7619-0.76243-0.1045c-0.74918-0.10269-0.77844-0.0885-1.6843 0.81741-0.50705 0.50706-0.92192 1.0017-0.92192 1.0991 0 0.0975 0.22688 0.25627 0.50418 0.35295 0.61346 0.21385 0.62719 0.3552 0.084 0.86547-0.40713 0.38248-0.53797 0.8345-0.3081 1.0644 0.31743 0.31743 1.1631 0.0838 1.7417-0.48117zm3.5547-2.4184c-0.3991-0.15832-0.70984-0.35845-0.69053-0.44474 0.0193-0.0863 0.3602-0.52851 0.75753-0.98272 0.69095-0.78986 0.72626-0.80816 0.81051-0.42015 0.17368 0.79996 0.18398 2.1705 0.0162 2.153-0.09239-0.01-0.4946-0.14706-0.8937-0.30538zm-53.622 1.7656c-0.59744-0.44078-1.1959-1.1577-1.1959-1.4326 0-0.30204 0.44464-0.38937 0.86918-0.17069 0.67218 0.34622 1.3156 1.0477 1.3156 1.4344 0 0.53897-0.39574 0.60657-0.98891 0.16895zm-17.324-9.1625c-0.11287-0.2109-0.17397-3.1085-0.17397-8.2498v-7.9247l0.50912 0.4284c1.0142 0.85342 2.3042 0.68805 3.5028-0.44905 1.2455-1.1815 1.6707-3.079 1.1375-5.0753-0.51715-1.936-1.3598-2.941-2.4657-2.941-0.51111 0-0.73028 0.11175-1.1446 0.5836-0.49742 0.56653-0.86402 1.4963-0.86593 2.1961-0.0018 0.67533 0.5256 2.3576 0.93316 2.9763 0.38976 0.59168 0.39529 0.63021 0.09039 0.63021-0.58952 0-0.86637-0.20134-1.2417-0.90303l-0.37097-0.69352-0.04109-11.764-0.04109-11.764 6.3853 19.067c3.5119 10.487 6.3853 19.115 6.3853 19.175 0 0.1797-11.598 5.0334-12.027 5.0334-0.22101 0-0.47476-0.14434-0.57149-0.32507zm4.0067-8.3049c0.32316-0.38938 0.2724-1.0265-0.13421-1.6844-0.3788-0.61291-0.38116-0.63946-0.07596-0.85607 0.17323-0.12294 0.9956-0.74527 1.8275-1.3829 1.2903-0.98907 1.5203-1.2395 1.5657-1.7046 0.07311-0.74938-0.44134-2.26-0.7317-2.1485-0.57858 0.22203-4.7593 3.5317-4.9276 3.9008-0.27481 0.60315 0.01779 1.7125 0.75989 2.881 0.33868 0.53331 0.69792 1.0252 0.79831 1.0931 0.28795 0.19479 0.71242 0.14927 0.91801-0.0985zm79.765 7.5155c-1.2016-0.5139-3.6973-1.5786-5.5459-2.366-1.8486-0.78738-3.3839-1.452-3.4117-1.477-0.0278-0.025 2.8281-8.6566 6.3464-19.182l6.397-19.136-0.06 10.84c-0.033 5.9619-0.12851 11.178-0.21227 11.592l-0.15227 0.75199-1.7414-1.6763c-0.95776-0.92197-1.8841-1.7306-2.0584-1.7968-0.38352-0.1458-0.70716 0.29355-0.98047 1.331l-0.18608 0.7063 1.3908 1.3237c0.76496 0.72806 1.9721 1.8471 2.6826 2.4868l1.2917 1.1631 0.0107 7.9147c0.0101 7.4619-7e-3 7.9306-0.29662 8.1928-0.49632 0.44916-1.1594 0.3216-3.474-0.66831zm1.6041-8.3049c1.0338-1.1067 1.5617-3.5073 1.1101-5.0482-0.34817-1.1879-0.9474-1.8341-1.7007-1.8341-0.54457 0-0.58106-0.0398-0.83396-0.90978-0.33762-1.1613-1.0873-1.8581-1.8377-1.708-0.70051 0.1401-1.0076 0.46438-1.5191 1.6042-1.0771 2.4001-0.96085 4.6927 0.2976 5.8683 0.3466 0.32377 0.55376 0.38448 1.0739 0.31473 0.63184-0.0848 0.64862-0.0729 0.85904 0.60719 0.48345 1.5625 1.6513 2.0687 2.5508 1.1057zm-1.2637-2.6725c-0.3569-0.69018-0.32033-1.1206 0.12173-1.4325 0.35419-0.2499 0.39775-0.24277 0.68804 0.11264 0.47659 0.58351 0.18698 1.8-0.43163 1.8131-0.067 1e-3 -0.23712-0.22055-0.37814-0.49325zm-2.3094-1.813c-0.42602-0.48504-0.49804-0.99099-0.23178-1.6282 0.29224-0.69943 0.65516-0.76742 1.0314-0.19324 0.6004 0.91632-0.13107 2.5826-0.79959 1.8215zm-65.842 8.4009c9.25e-4 -0.16654 1.2582-2.3568 13.868-24.158 1.9246-3.3276 4.2341-7.3358 5.1322-8.9071s1.7738-3.0986 1.946-3.3939c0.17212-0.2953 1.7499-3.0342 3.5061-6.0865 1.7562-3.0523 3.2309-5.5499 3.2771-5.5504 0.04622-5e-4 0.72189 1.1125 1.5015 2.4732 0.77961 1.3607 2.072 3.6084 2.872 4.9949 0.8 1.3865 2.3457 4.0712 3.435 5.9661 1.0892 1.8948 2.2297 3.8611 2.5343 4.3695 0.30461 0.50839 2.9918 5.1594 5.9715 10.336 2.9797 5.1762 6.7672 11.743 8.4165 14.593 1.6494 2.8498 2.9989 5.251 2.9989 5.3359 0 0.0931-10.996 0.15436-27.73 0.15436-15.251 0-27.729-0.0567-27.729-0.12605zm37.606-8.4356c2.4648-1.3188 3.6068-3.7111 3.6144-7.572 0.0045-2.2651-0.29676-3.6156-1.1483-5.1478-0.6781-1.2201-1.4817-1.9684-2.7557-2.5659-0.80918-0.37954-1.1534-0.43714-2.6126-0.43714-1.495 0-1.785 0.0513-2.6258 0.46421-1.0411 0.51129-2.2839 1.7306-2.805 2.7521-0.73197 1.4348-0.94808 2.5596-0.94808 4.9345 0 3.1865 0.50517 4.7607 2.0617 6.4248 1.3064 1.3966 2.4489 1.8284 4.6533 1.7587 1.3454-0.0426 1.6289-0.11012 2.566-0.61148zm-3.9838-3.2286c-0.72061-0.67135-1.0689-1.7672-1.1531-3.6285-0.12287-2.7142 0.44092-4.7874 1.4237-5.2352 1.1673-0.53187 2.1977 0.0116 2.7626 1.4571 0.31808 0.81391 0.37614 1.2867 0.37614 3.0632 0 1.7765-0.05805 2.2493-0.37616 3.0632-0.20689 0.52938-0.57063 1.1155-0.80832 1.3024-0.5968 0.46945-1.7089 0.4583-2.2248-0.0223zm-7.8519 3.3688c0.76638-0.3492 1.0157-1.6194 0.54091-2.7557l-0.2418-0.57869-5.587-0.0922 1.9373-1.6493c2.1184-1.8035 2.7247-2.4823 3.3773-3.7816 1.2918-2.572 0.24707-5.451-2.4002-6.6139-1.7596-0.77292-5.36-0.53586-6.3971 0.4212-1.0543 0.97293-1.1503 2.2908-0.24282 3.3331 0.22626 0.25984 0.32044 0.24441 1.2809-0.20995 2.2631-1.0706 4.5125-0.29409 4.0847 1.4102-0.18523 0.73803-1.1046 1.7742-3.528 3.9764-1.4466 1.3146-2.5495 2.4567-2.7208 2.8177-0.33213 0.69991-0.36926 2.1791-0.06928 2.7601 0.11165 0.2162 0.35798 0.56327 0.5474 0.77125 0.34015 0.37345 0.39804 0.37813 4.6767 0.37813 2.8171 0 4.4756-0.0653 4.7418-0.18659zm-27.525 6.5688c-0.13758-0.37024-8.3083-24.636-11.307-33.58-2.1982-6.5563-2.5743-7.8215-2.3794-8.0036 0.13592-0.12697 1.9313-0.43792 4.3489-0.75321 2.2646-0.29532 4.9115-0.64726 5.8821-0.78208 5.8415-0.81144 30.822-4.0903 30.861-4.0508 0.02619 0.0262-0.27791 0.61163-0.67577 1.301-0.39786 0.68936-1.6153 2.8037-2.7055 4.6986-1.0901 1.8949-2.7 4.693-3.5774 6.2182-0.87745 1.5251-1.7177 2.9778-1.8672 3.2281-0.37435 0.62667-6.1822 10.663-7.6631 13.242-0.66341 1.1554-1.775 3.0839-2.4701 4.2855-0.69517 1.2016-2.7223 4.7182-4.5047 7.8147-4.0974 7.1182-3.8295 6.6845-3.9418 6.3822zm6.3119-25.215c1.5533-0.79245 3.4705-3.2576 4.1865-5.3831 0.45858-1.3613 0.43758-2.8954-0.05144-3.7588-0.81309-1.4355-2.4884-2.0759-3.9872-1.5241-1.1979 0.44108-1.2065 0.43729-1.4233-0.62702-0.31339-1.5388-1.4533-2.5163-2.9344-2.5163-1.0921 0-1.8935 0.39035-3.0329 1.4772-1.7199 1.6405-2.7727 3.7723-2.7754 5.6201-0.0019 1.323 0.38702 2.189 1.3162 2.9302 0.56334 0.4494 0.77734 0.51484 1.6806 0.51389 0.56928-6.7e-4 1.2325-0.0629 1.4739-0.13841 0.42633-0.13342 0.44219-0.11228 0.55521 0.73971 0.06399 0.48237 0.2578 1.1543 0.43068 1.4932 0.28181 0.55239 1.1741 1.3144 1.8524 1.5819 0.48186 0.19003 1.9782-0.0356 2.7091-0.40844zm-1.2994-3.3412c-0.54897-0.23164-1.0737-1.0079-1.0726-1.5869 2e-3 -1.1103 0.31406-1.7664 1.0088-2.1208 1.1097-0.56611 2.2445-0.31639 2.6548 0.58422 0.28411 0.62356 0.25096 1.0554-0.14359 1.8704-0.5158 1.0655-1.5893 1.6152-2.4474 1.2531zm-4.8971-3.4612c-0.62581-0.26313-0.88216-0.69558-0.88216-1.4881 0-0.45709 0.14742-0.74715 0.64621-1.2715 0.66086-0.69471 1.0266-0.80174 1.7716-0.51848 0.98922 0.37611 1.2372 2.3857 0.36495 2.9572-0.6811 0.44628-1.3384 0.55724-1.9007 0.32085zm55.728 27.013c-4.2797-7.4421-9.6077-16.68-10.633-18.435-0.48578-0.83188-2.0813-3.5922-3.5456-6.1341-1.4643-2.5419-4.17-7.2307-6.0128-10.42-4.3995-7.6135-4.1825-7.2265-4.052-7.2265 0.06271 0 3.7527 0.48721 8.1999 1.0827 4.4473 0.59547 13.569 1.8106 20.27 2.7004 9.8763 1.3113 12.241 1.6732 12.484 1.9107 0.28709 0.28062 0.17877 0.65513-2.5609 8.8536-1.5734 4.7083-3.2113 9.5816-3.6398 10.829-0.42849 1.2478-2.2501 6.6551-4.0481 12.016-1.7979 5.3611-3.32 9.8-3.3824 9.8643-0.0624 0.0643-1.4483-2.2045-3.08-5.0418zm-0.6831-18.782c0.20596-0.14426 0.48383-0.47375 0.61748-0.73222 0.23687-0.45804 0.21139-0.51585-1.0084-2.2875-0.68827-0.99968-1.2226-1.8464-1.1875-1.8815 0.0352-0.0352 0.77211 0.2368 1.6376 0.60438 2.3724 1.0075 3.8182 1.1734 4.9388 0.56652 0.60712-0.32878 1.2251-1.1247 1.4069-1.812 0.68407-2.586-2.5419-7.8037-4.827-7.8072-0.77149-1e-3 -1.5433 0.77246-1.5371 1.5408 4e-3 0.47233 0.1116 0.62433 0.69441 0.97926 0.7699 0.46887 1.8899 1.8608 2.0524 2.5507 0.0986 0.41846-0.21118 0.98219-0.53653 0.9765-0.38385-7e-3 -2.112-0.5896-4.1721-1.4072-1.3076-0.51898-2.5946-0.94359-2.86-0.94359-0.76381 0-1.6638 0.71293-1.856 1.4703-0.0906 0.35691-0.10447 0.81181-0.03083 1.0109 0.1587 0.429 4.4627 6.7054 4.8939 7.1365 0.36801 0.36802 1.2732 0.38611 1.7738 0.0355zm-66.841 11.332c-0.18989-0.31146-0.34554-0.75745-0.34588-0.99108-7.48e-4 -0.50612 0.4285-1.1718 0.75564-1.1718 0.36936 0 0.75626 0.69198 0.75626 1.3526 0 0.42478-0.12251 0.72064-0.41038 0.99108l-0.41038 0.38553zm6.1237-34.604c6.481-3.7574 12.198-7.0611 21.932-12.674 5.6139-3.2373 7.522-4.3435 10.197-5.9112 0.84788-0.49697 1.6231-0.90359 1.7226-0.90359 0.12692 0 0.181 2.5498 0.181 8.5332v8.5332l-18.781 2.4947c-10.329 1.3721-19.045 2.531-19.369 2.5754-0.42039 0.0577 0.75433-0.69769 4.1174-2.6474zm17.554-2.361c0.46671-0.1001 0.84856-0.25079 0.84856-0.33488 0-0.0841 0.75626-1.7156 1.6806-3.6255 0.92432-1.9099 1.6806-3.6418 1.6806-3.8486 0-0.71758-0.8024-0.65481-2.6991 0.21112-1.1814 0.53938-1.8385 1.1957-1.8385 1.8364 0 0.46471 0.22903 0.4953 1.0719 0.14314 0.3348-0.13989 0.60873-0.22338 0.60873-0.18554 0 0.0378-0.52777 1.1347-1.1728 2.4375-1.2266 2.4773-1.4521 3.0759-1.2699 3.3707 0.13362 0.21621 0.06014 0.2165 1.09-4e-3zm7.1297-1.2433c2.0115-1.0177 4.2078-4.0854 4.4197-6.1731 0.07545-0.74333 0.03038-0.96402-0.27579-1.3507-0.32344-0.40845-0.47861-0.46216-1.3353-0.46216-0.74049 0-1.2072 0.11886-1.977 0.50353-2.2007 1.0997-4.3741 4.1083-4.5499 6.2983-0.07471 0.93071-0.04058 1.0984 0.29119 1.4301 0.53978 0.53978 2.0946 0.42818 3.4271-0.246zm-1.4509-1.4737c-0.21502-0.63193 1.1111-3.3774 2.0145-4.1706 0.76453-0.67127 1.4482-0.63661 1.5297 0.0776 0.07592 0.66519-1.01 2.8208-1.8383 3.649-0.66814 0.66814-1.5514 0.89804-1.7059 0.44401zm31.975 5.2273c-10.306-1.3797-18.833-2.5412-18.949-2.5812-0.16433-0.0568-0.21007-1.9218-0.21007-8.5648 0-5.1598 0.0617-8.4922 0.15724-8.4922 0.08648 0 2.3364 1.2583 4.9997 2.7962 2.6634 1.5379 5.8635 3.3807 7.1113 4.0951 3.0313 1.7356 13.647 7.8684 15.545 8.9805 0.83189 0.48743 3.5922 2.0802 6.1341 3.5396 2.5419 1.4594 4.6531 2.6802 4.6916 2.7129 0.15612 0.13263-1.4784-0.076-19.481-2.486zm0.12998-2.6748c0.02739-0.14224-0.12571-0.51951-0.34023-0.83836-0.37147-0.55214-0.47575-0.59568-2.1906-0.91456-0.99032-0.18414-1.8005-0.37321-1.8003-0.42014 1.65e-4 -0.0469 0.34043-0.30021 0.75615-0.56285 1.456-0.91986 1.7099-1.6077 1.0764-2.9163-0.82295-1.7-3.8199-3.2142-6.0343-3.0488-0.67445 0.0504-0.76181 0.1043-0.8075 0.49854-0.03275 0.28256 0.09793 0.61548 0.36216 0.92267 0.38128 0.44326 0.49163 0.47673 1.4203 0.4307 1.1795-0.0585 2.0663 0.25334 2.4691 0.8682 0.37256 0.56859 0.1918 0.87015-1.1721 1.9554-1.3514 1.0753-1.431 1.5086-0.46535 2.5323 0.62072 0.65803 0.67202 0.67671 3.4032 1.239 3.0193 0.62167 3.2489 0.63923 3.3231 0.25419zm-8.0287-1.0942c0-0.053-0.6824-1.6978-1.5164-3.6553-1.6304-3.8264-1.969-4.3228-3.1697-4.6461-0.37368-0.10063-1.0956-0.13107-1.6452-0.0694-1.5473 0.17368-1.7417 0.5029-0.87785 1.4868 0.45977 0.52365 0.61631 0.59405 1.3209 0.59405h0.79929l1.1389 2.6469c0.6264 1.4558 1.2678 2.784 1.4254 2.9516 0.47308 0.50325 2.5247 1.0651 2.5247 0.69137z",
};

export function DieIcon({ sides, size = 24, active = false, color }) {
  const fill = active && color ? color : 'rgba(139,105,20,0.72)';

  // d100 has no icon in the source set — use a custom concentric-circles design
  if (sides === 100) {
    const strokeColor = active && color ? color : '#8b6914';
    const bg          = active && color ? `${color}33` : 'rgba(139,105,20,0.10)';
    return (
      <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: 'block', flexShrink: 0 }}>
        <circle cx="50" cy="50" r="45" fill={bg} stroke={strokeColor} strokeWidth="5" />
        <circle cx="50" cy="50" r="25" fill="none" stroke={strokeColor} strokeWidth="4" strokeOpacity="0.55" />
        <line x1="62" y1="32" x2="38" y2="68" stroke={strokeColor} strokeWidth="4.5" strokeOpacity="0.5" strokeLinecap="round" />
        <circle cx="38" cy="35" r="7" fill="none" stroke={strokeColor} strokeWidth="4" strokeOpacity="0.55" />
        <circle cx="62" cy="65" r="7" fill="none" stroke={strokeColor} strokeWidth="4" strokeOpacity="0.55" />
      </svg>
    );
  }

  const path = DIE_PATHS[sides];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ display: 'block', flexShrink: 0 }}>
      {path && <path d={path} fill={fill} fillRule="evenodd" />}
    </svg>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildLabel(counts, mod) {
  const parts = DICE_TYPES.filter(s => counts[s] > 0).map(s => `${counts[s]}d${s}`);
  if (mod !== 0) parts.push(mod > 0 ? `+${mod}` : `${mod}`);
  return parts.join(' + ') || '—';
}

function parseNotation(notation) {
  const diceMap = {};
  let modifier  = 0;
  const parts   = notation.replace(/\s/g, '').match(/[+-]?[^+-]+/g) || [];
  for (const part of parts) {
    const m = part.match(/^([+]?)(\d*)d(\d+)$/i);
    if (m) {
      const qty   = parseInt(m[2] || '1');
      const sides = parseInt(m[3]);
      diceMap[sides] = (diceMap[sides] || 0) + qty;
    } else {
      modifier += parseInt(part) || 0;
    }
  }
  return {
    dice: Object.entries(diceMap).map(([sides, qty]) => ({ qty, sides: parseInt(sides) })),
    modifier,
  };
}

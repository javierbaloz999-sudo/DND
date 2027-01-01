import { useState, useRef, useEffect } from 'react';
import { rollDice } from '../../utils/dice.js';
import { getCheckModifierDetails } from '../../constants/dndChecks.js';
import { getCreatureInitiativeDetails } from '../../hooks/useCombatLogic.js';
import { formatEffectSummary } from '../modules/CheckConsequencesEditor.jsx';
import {
  evaluateHaggleRoll,
  formatCopperReadable,
  formatMod,
  formatTiersSummary,
  getPersuasionDetails,
} from '../../utils/haggleUtils.js';

const QUICK_DICE = [
  { label: 'd4',   formula: '1d4'   },
  { label: 'd6',   formula: '1d6'   },
  { label: 'd8',   formula: '1d8'   },
  { label: 'd10',  formula: '1d10'  },
  { label: 'd12',  formula: '1d12'  },
  { label: 'd20',  formula: '1d20'  },
  { label: 'd100', formula: '1d100' },
];

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function scrubPlayerSecrets(raw, isPlayer) {
  const s = String(raw ?? '');
  if (!isPlayer || !s) return s;
  return s.replace(/\s+vs\s+(?:CA|PP)\s+\d+/gi, '');
}

function renderFormattedText(raw, strongClass, isPlayer = false) {
  const s = scrubPlayerSecrets(raw, isPlayer);
  if (!s.includes('**')) return s;
  const parts = s.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className={strongClass}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function getDieCritState(entry) {
  const isD20 = Number(entry?.dieSides) === 20
    || /\bd20\b/i.test(String(entry?.formula || entry?.label || ''));
  if (!isD20) return { isD20: false, isNat20: false, isNat1: false };

  let natVal = null;
  if (typeof entry?.keptRoll === 'number') {
    natVal = entry.keptRoll;
  } else if (Array.isArray(entry?.rolls) && entry.rolls.length === 1) {
    natVal = Number(entry.rolls[0]);
  } else if (Array.isArray(entry?.rolls) && entry.rolls.length === 2) {
    const a = Number(entry.rolls[0]);
    const b = Number(entry.rolls[1]);
    if (a === 20 && b === 20) natVal = 20;
    else if (a === 1 && b === 1) natVal = 1;
  }

  return {
    isD20: true,
    isNat20: natVal === 20,
    isNat1: natVal === 1,
  };
}

function getLogEventAccent(entry, { isPlayer, isPrivate, isAnyWhisper, isNat20, isNat1 }) {
  if (isPrivate) {
    return {
      borderLeftClass: 'border-l-[#ef4444]',
      tintClass: 'bg-gradient-to-r from-[#dc2626]/12 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }
  if (isAnyWhisper) {
    return {
      borderLeftClass: 'border-l-[#a855f7]',
      tintClass: 'bg-gradient-to-r from-[#a855f7]/12 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }

  const hay = `${entry?.label || ''} ${entry?.text || ''}`;

  if (isNat20 || /cr[ií]tico|nat\s*20/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#f5d07a]',
      tintClass: isPlayer
        ? 'bg-gradient-to-r from-[#d4a84b]/18 via-transparent to-transparent'
        : 'bg-gradient-to-r from-[#f5d07a]/14 via-transparent to-transparent',
      tagText: isNat20 ? 'NAT 20' : '',
      tagClass: 'text-[#fde68a]',
    };
  }
  if (isNat1 || /pifia|nat\s*1/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#ef4444]',
      tintClass: 'bg-gradient-to-r from-[#dc2626]/14 via-transparent to-transparent',
      tagText: isNat1 ? 'NAT 1' : '',
      tagClass: 'text-[#fca5a5]',
    };
  }
  if (/cur[ao]|san[ao]|poci[oó]n|ayud|reanim|estabiliz|\+\d+\s*p[vg]|💚|🧪/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#22c55e]',
      tintClass: 'bg-gradient-to-r from-[#22c55e]/10 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }
  if (/conjuro|hechizo|caste|contrahechizo|reacci[oó]n|concentraci[oó]n|escudo|absorber|rayo|proyectil|bola de fuego|bendici|✨|🛡/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#a855f7]',
      tintClass: 'bg-gradient-to-r from-[#a855f7]/10 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }
  if (/atac|impact|da[ñn]o|espada|arco|hacha|daga|golpe|fall[oa]|empuj|derrib|oportunidad|-\d+\s*p[vg]|⚔|💥|🗡/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#dc2626]',
      tintClass: 'bg-gradient-to-r from-[#dc2626]/10 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }
  if (/sigilo|escond|salt[oa]|turno|ronda|portal|correr|destrab|iniciativa|👁|🥾/i.test(hay)) {
    return {
      borderLeftClass: 'border-l-[#38bdf8]',
      tintClass: 'bg-gradient-to-r from-[#38bdf8]/10 via-transparent to-transparent',
      tagText: '',
      tagClass: '',
    };
  }
  return {
    borderLeftClass: 'border-l-[#b8862b]/70',
    tintClass: '',
    tagText: '',
    tagClass: '',
  };
}

function D20ResultSeal({ total, isPlayer, isD20, isNat20, isNat1 }) {
  const display = (typeof total === 'number' || typeof total === 'string') ? String(total) : '';
  const fontSize = display.length >= 3 ? 13 : display.length === 2 ? 16 : 18;

  const stroke = isNat20
    ? '#f5d07a'
    : isNat1
    ? '#ef4444'
    : isPlayer
    ? '#8b6914'
    : '#d4a84b';

  const fill = isNat20
    ? (isPlayer ? '#fef3c7' : '#2a1d06')
    : isNat1
    ? (isPlayer ? '#fee2e2' : '#2a0a0a')
    : isPlayer
    ? '#f0e6cc'
    : '#140d07';

  const textColor = isNat20
    ? (isPlayer ? '#78350f' : '#fef08a')
    : isNat1
    ? (isPlayer ? '#991b1b' : '#fecaca')
    : isPlayer
    ? '#2c1a0e'
    : '#f2d08b';

  const filter = isNat20
    ? 'drop-shadow(0 0 6px rgba(245,208,122,0.65))'
    : isNat1
    ? 'drop-shadow(0 0 6px rgba(239,68,68,0.55))'
    : 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))';

  const facetOpacity = isD20 ? 0.32 : 0.16;

  return (
    <div className="flex flex-col items-center flex-shrink-0">
      <div className="relative w-11 h-11 flex items-center justify-center" style={{ filter }}>
        <svg viewBox="0 0 44 44" className="w-11 h-11" aria-hidden="true">
          <polygon
            points="22,2 40,12 40,32 22,42 4,32 4,12"
            fill={fill}
            stroke={stroke}
            strokeWidth={isNat20 || isNat1 ? 2.2 : 1.6}
            strokeLinejoin="round"
          />
          <polygon
            points="22,7 35,14.5 35,29.5 22,37 9,29.5 9,14.5"
            fill="none"
            stroke={stroke}
            strokeWidth="0.9"
            strokeOpacity={facetOpacity}
          />
          <line x1="22" y1="2" x2="22" y2="7" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
          <line x1="40" y1="12" x2="35" y2="14.5" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
          <line x1="40" y1="32" x2="35" y2="29.5" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
          <line x1="22" y1="42" x2="22" y2="37" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
          <line x1="4" y1="32" x2="9" y2="29.5" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
          <line x1="4" y1="12" x2="9" y2="14.5" stroke={stroke} strokeWidth="0.9" strokeOpacity={facetOpacity} />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center font-cinzel font-black tabular-nums leading-none select-none"
          style={{ color: textColor, fontSize }}
        >
          {display}
        </span>
      </div>
      {isNat20 && (
        <span className="text-[8px] font-black tracking-wider leading-none mt-0.5 text-[#fde68a]">
          NAT 20
        </span>
      )}
      {isNat1 && (
        <span className="text-[8px] font-black tracking-wider leading-none mt-0.5 text-[#fca5a5]">
          NAT 1
        </span>
      )}
    </div>
  );
}

export default function VttGameLogTab({
  entries = [],
  senderName = 'DM',
  isPlayer = false,
  currentCreature = null,
  recipients = [],
  creatures = [],
  onSendEntry,
  onExecuteCheckEffect = null,
  onResolvePlayerAction = null,
  autoAppliedResultIds = null,
  onClear = null,
}) {
  const [text, setText] = useState('');
  // Recipient mode: 'all' | 'dm' | 'players' (when selectedIds.length > 0)
  const [dmOnly, setDmOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [rollingReqId, setRollingReqId] = useState(null);
  const [reqRollModes, setReqRollModes] = useState({}); // { [requestId]: 'normal' | 'advantage' | 'disadvantage' }
  const [appliedEffects, setAppliedEffects] = useState({});
  const bottomRef = useRef(null);

  const getReqMode = (reqId) => reqRollModes[reqId] || 'normal';
  const setReqMode = (reqId, mode) => setReqRollModes(prev => ({ ...prev, [reqId]: mode }));

  const SAVE_TYPE_TO_CHECK_NAME = {
    str: 'Salvación de Fuerza',
    dex: 'Salvación de Destreza',
    con: 'Salvación de Constitución',
    int: 'Salvación de Inteligencia',
    wis: 'Salvación de Sabiduría',
    cha: 'Salvación de Carisma',
    concentration: 'Salvación de Constitución',
  };

  const renderRollModeSelector = (reqId) => {
    const cur = getReqMode(reqId);
    return (
      <div className="inline-flex rounded-lg bg-black/25 border border-white/15 p-0.5 text-[9.5px] font-bold">
        {[
          { id: 'normal', label: 'Normal' },
          { id: 'advantage', label: 'Vent.' },
          { id: 'disadvantage', label: 'Desv.' },
        ].map(opt => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setReqMode(reqId, opt.id)}
            className={`px-2 py-0.5 rounded transition-colors ${
              cur === opt.id
                ? (opt.id === 'advantage'
                    ? 'bg-[#16a34a] text-white'
                    : opt.id === 'disadvantage'
                      ? 'bg-[#b91c1c] text-white'
                      : 'bg-[#d4a84b] text-[#1a0e05]')
                : (isPlayer ? 'text-[#5c4328] hover:text-[#1c120a]' : 'text-[#c9a96e] hover:text-white')
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
  };

  const toggleRecipient = (id) => {
    setDmOnly(false);
    setSelectedIds(prev => (
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    ));
  };

  const selectAllRecipients = () => {
    setDmOnly(false);
    setSelectedIds([]);
  };

  const selectDmOnly = () => {
    setSelectedIds([]);
    setDmOnly(true);
  };

  const buildAudienceFields = () => {
    if (dmOnly) {
      return isPlayer
        ? { toDmOnly: true, senderCreatureId: currentCreature?.id || null, targetNames: ['DM'] }
        : { dmOnly: true, secret: true };
    }
    if (selectedIds.length > 0) {
      const validRecipients = recipients.filter(r => selectedIds.includes(r.id));
      if (validRecipients.length > 0) {
        return {
          dmOnly: false,
          toDmOnly: false,
          senderCreatureId: isPlayer ? (currentCreature?.id || null) : null,
          targetCreatureIds: validRecipients.map(r => r.id),
          targetNames: validRecipients.map(r => r.name),
        };
      }
    }
    return {
      dmOnly: false,
      toDmOnly: false,
      senderCreatureId: isPlayer ? (currentCreature?.id || null) : null,
    };
  };

  const handlePlayerHaggleRoll = (entry) => {
    if (!currentCreature || !onSendEntry || rollingReqId === entry.requestId) return;
    setRollingReqId(entry.requestId);

    const stats = getPersuasionDetails(currentCreature);
    const mod = stats.totalMod;
    const notation = mod === 0 ? '1d20' : `1d20${mod > 0 ? `+${mod}` : mod}`;

    let resolved = false;
    let fallbackTimer = null;

    const finishRoll = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      const d20Val = Array.isArray(rolls) && rolls.length > 0
        ? Number(rolls[0]?.value ?? rolls[0] ?? (total - mod))
        : (total - mod);

      const { discountPct, explanation } = evaluateHaggleRoll(total, entry.tiers, entry.merchantNote);
      const baseCp = Number(entry.baseCp) || 0;
      const oldPriceStr = entry.basePriceStr || formatCopperReadable(baseCp);
      const nextCp = baseCp > 0
        ? Math.max(1, Math.round(baseCp * (1 - discountPct / 100)))
        : 0;
      const newPriceStr = formatCopperReadable(nextCp);
      const merchantSuffix = entry.merchantName ? ` con ${entry.merchantName}` : '';
      const priceNote = baseCp > 0
        ? (discountPct > 0 ? ` Precio: ${oldPriceStr} -> ${newPriceStr}.` : ` Precio sin cambios (${oldPriceStr}).`)
        : '';

      onSendEntry({
        id: `hres_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'haggle_result',
        requestId: entry.requestId,
        name: currentCreature.name,
        playerName: currentCreature.name,
        itemName: entry.itemName || 'Objeto',
        d20: d20Val,
        totalMod: mod,
        total,
        discountPct,
        oldPriceStr,
        newPriceStr,
        newCp: nextCp,
        explanation,
        label: `Regateo (Persuasión) · ${entry.itemName || 'Objeto'}`,
        text: `${currentCreature.name} tiró Regateo (Carisma / Persuasión) por ${entry.itemName || 'Objeto'}${merchantSuffix}: d20(${d20Val}) ${formatMod(mod)} = ${total}. ${explanation}${priceNote}`,
        ts: Date.now(),
      });
      setRollingReqId(null);
    };

    try {
      rollDice(notation, `Regateo (${currentCreature.name})`, (total, rolls) => {
        finishRoll(total, rolls);
      }, null, { force: true, skipLog: true });
    } catch {
      const d20 = Math.floor(Math.random() * 20) + 1;
      finishRoll(d20 + mod, [d20]);
    }

    fallbackTimer = setTimeout(() => {
      if (!resolved) {
        const d20 = Math.floor(Math.random() * 20) + 1;
        finishRoll(d20 + mod, [d20]);
      }
    }, 6000);
  };

  const handlePlayerCheckRoll = (entry) => {
    if (!isPlayer || !currentCreature || !onSendEntry || rollingReqId) return;
    const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
    if (allowed.length > 0 && !allowed.includes(currentCreature.id)) return;

    const alreadyRolled = entries.some(
      x => x?.kind === 'check_result'
        && x.requestId === entry.requestId
        && x.playerCreatureId === currentCreature.id
    );
    if (alreadyRolled) return;

    const details = getCheckModifierDetails(currentCreature, entry.skill);
    const mod = details.totalMod;
    const rollMode = getReqMode(entry.requestId);
    const diceExpr = rollMode === 'normal' ? '1d20' : '2d20';
    const notation = mod === 0 ? diceExpr : `${diceExpr}${mod > 0 ? '+' : ''}${mod}`;
    setRollingReqId(entry.requestId);

    let resolved = false;
    let fallbackTimer = null;

    const finishRoll = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      const arr = Array.isArray(rolls) ? rolls.map(r => Number(r?.value ?? r)) : [];
      let d20Val;
      let d20Alt = null;
      if (rollMode === 'advantage' && arr.length >= 2) {
        d20Val = Math.max(arr[0], arr[1]);
        d20Alt = Math.min(arr[0], arr[1]);
      } else if (rollMode === 'disadvantage' && arr.length >= 2) {
        d20Val = Math.min(arr[0], arr[1]);
        d20Alt = Math.max(arr[0], arr[1]);
      } else {
        d20Val = arr.length > 0 ? arr[0] : (total - mod);
      }
      const finalTotal = d20Val + mod;
      const modeNote = rollMode === 'advantage'
        ? `Ventaja 2d20 [${d20Val}, ${d20Alt}] -> ${d20Val}`
        : rollMode === 'disadvantage'
          ? `Desventaja 2d20 [${d20Alt}, ${d20Val}] -> ${d20Val}`
          : `d20(${d20Val})`;

      onSendEntry({
        id: `cres_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'check_result',
        requestId: entry.requestId,
        name: `${currentCreature.name} · ${entry.skill}`,
        playerCreatureId: currentCreature.id,
        playerName: currentCreature.name,
        senderCreatureId: currentCreature.id,
        skill: entry.skill,
        d20: d20Val,
        d20Alt,
        rollMode,
        totalMod: mod,
        total: finalTotal,
        breakdown: details.breakdown,
        dc: Number(entry.dc) || 0,
        dmEffects: entry.dmEffects || null,
        autoExecute: entry.autoExecute !== false,
        zoneId: entry.zoneId || null,
        checkId: entry.checkId || null,
        pinId: entry.pinId || null,
        mapId: entry.mapId || null,
        isPrivate: Boolean(entry.isPrivate),
        ...(entry.isPrivate ? { toDmOnly: true, toLabel: 'DM' } : {}),
        label: `Prueba de ${entry.skill} (${currentCreature.name})`,
        text: `${currentCreature.name} tiró ${entry.skill}: ${modeNote} ${formatMod(mod)} = ${finalTotal} (${details.breakdown}).`,
        ts: Date.now(),
      });
      setRollingReqId(null);
    };

    try {
      rollDice(notation, `${entry.skill} (${currentCreature.name})`, (total, rolls) => {
        finishRoll(total, rolls);
      }, null, { force: true, skipLog: true });
    } catch {
      const r1 = Math.floor(Math.random() * 20) + 1;
      const r2 = Math.floor(Math.random() * 20) + 1;
      finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
    }

    fallbackTimer = setTimeout(() => {
      if (!resolved) {
        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = Math.floor(Math.random() * 20) + 1;
        finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
      }
    }, 6000);
  };

  const handlePlayerSaveRoll = (entry) => {
    if (!isPlayer || !currentCreature || !onSendEntry || rollingReqId) return;
    const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
    if (allowed.length > 0 && !allowed.includes(currentCreature.id)) return;

    const alreadyRolled = entries.some(
      x => x?.kind === 'save_result'
        && x.requestId === entry.requestId
        && x.playerCreatureId === currentCreature.id
    );
    if (alreadyRolled) return;

    const isDeath = entry.saveType === 'death';
    const checkName = SAVE_TYPE_TO_CHECK_NAME[entry.saveType] || 'Salvación de Constitución';
    const details = isDeath
      ? { totalMod: 0, breakdown: 'Salvación de Muerte (CD 10)' }
      : getCheckModifierDetails(currentCreature, checkName);
    const mod = isDeath ? 0 : details.totalMod;
    const rollMode = getReqMode(entry.requestId);
    const diceExpr = rollMode === 'normal' ? '1d20' : '2d20';
    const notation = mod === 0 ? diceExpr : `${diceExpr}${mod > 0 ? '+' : ''}${mod}`;
    setRollingReqId(entry.requestId);

    let resolved = false;
    let fallbackTimer = null;

    const finishRoll = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      const arr = Array.isArray(rolls) ? rolls.map(r => Number(r?.value ?? r)) : [];
      let d20Val;
      let d20Alt = null;
      if (rollMode === 'advantage' && arr.length >= 2) {
        d20Val = Math.max(arr[0], arr[1]);
        d20Alt = Math.min(arr[0], arr[1]);
      } else if (rollMode === 'disadvantage' && arr.length >= 2) {
        d20Val = Math.min(arr[0], arr[1]);
        d20Alt = Math.max(arr[0], arr[1]);
      } else {
        d20Val = arr.length > 0 ? arr[0] : (total - mod);
      }
      const finalTotal = d20Val + mod;
      const modeNote = rollMode === 'advantage'
        ? `Ventaja 2d20 [${d20Val}, ${d20Alt}] -> ${d20Val}`
        : rollMode === 'disadvantage'
          ? `Desventaja 2d20 [${d20Alt}, ${d20Val}] -> ${d20Val}`
          : `d20(${d20Val})`;
      const saveLabel = isDeath
        ? 'Salvación de Muerte'
        : entry.saveType === 'concentration'
          ? 'Salvación de Concentración (CON)'
          : (entry.abilityLabel ? `Salvación de ${entry.abilityLabel}` : checkName);

      onSendEntry({
        id: `sres_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'save_result',
        requestId: entry.requestId,
        saveType: entry.saveType || 'con',
        sourceTitle: entry.sourceTitle || '',
        name: `${currentCreature.name} · ${saveLabel}`,
        playerCreatureId: currentCreature.id,
        playerName: currentCreature.name,
        senderCreatureId: currentCreature.id,
        d20: d20Val,
        d20Alt,
        rollMode,
        totalMod: mod,
        total: finalTotal,
        breakdown: details.breakdown,
        dc: isDeath ? 10 : (Number(entry.dc) || 0),
        isNat20: isDeath && d20Val === 20,
        isNat1: isDeath && d20Val === 1,
        passed: isDeath ? d20Val >= 10 : undefined,
        label: saveLabel,
        isPrivate: Boolean(entry.isPrivate),
        ...(entry.isPrivate ? { toDmOnly: true, toLabel: 'DM' } : {}),
        text: isDeath
          ? `💀 ${currentCreature.name} tiró Salvación de Muerte: ${modeNote} = ${finalTotal}.`
          : `🛡️ ${currentCreature.name} tiró ${saveLabel}: ${modeNote} ${formatMod(mod)} = ${finalTotal} (${details.breakdown}).`,
        ts: Date.now(),
      });
      setRollingReqId(null);
    };

    try {
      rollDice(notation, `${isDeath ? 'Salvación de Muerte' : checkName} (${currentCreature.name})`, (total, rolls) => {
        finishRoll(total, rolls);
      }, null, { force: true, skipLog: true });
    } catch {
      const r1 = Math.floor(Math.random() * 20) + 1;
      const r2 = Math.floor(Math.random() * 20) + 1;
      finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
    }

    fallbackTimer = setTimeout(() => {
      if (!resolved) {
        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = Math.floor(Math.random() * 20) + 1;
        finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
      }
    }, 6000);
  };

  const handlePlayerInitiativeRoll = (entry) => {
    if (!isPlayer || !currentCreature || !onSendEntry || rollingReqId) return;
    const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
    if (allowed.length > 0 && !allowed.includes(currentCreature.id)) return;

    const alreadyRolled = entries.some(
      x => x?.kind === 'initiative_result'
        && x.requestId === entry.requestId
        && x.playerCreatureId === currentCreature.id
    );
    if (alreadyRolled) return;

    const details = getCreatureInitiativeDetails(currentCreature);
    const mod = details.totalMod;
    const rollMode = details.rollMode || 'normal';
    const diceExpr = rollMode === 'normal' ? '1d20' : '2d20';
    const notation = mod === 0 ? diceExpr : `${diceExpr}${mod > 0 ? '+' : ''}${mod}`;
    setRollingReqId(entry.requestId);

    let resolved = false;
    let fallbackTimer = null;

    const finishRoll = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      const arr = Array.isArray(rolls) ? rolls.map(r => Number(r?.value ?? r)) : [];
      let d20Val;
      let d20Alt = null;
      if (rollMode === 'advantage' && arr.length >= 2) {
        d20Val = Math.max(arr[0], arr[1]);
        d20Alt = Math.min(arr[0], arr[1]);
      } else if (rollMode === 'disadvantage' && arr.length >= 2) {
        d20Val = Math.min(arr[0], arr[1]);
        d20Alt = Math.max(arr[0], arr[1]);
      } else {
        d20Val = arr.length > 0 ? arr[0] : (total - mod);
      }
      const finalTotal = d20Val + mod;
      const modeNote = rollMode === 'advantage'
        ? `Ventaja (${details.advReasons.join(', ')}) 2d20 [${d20Val}, ${d20Alt}] -> **${d20Val}**`
        : rollMode === 'disadvantage'
          ? `Desventaja (${details.disadvReasons.join(', ')}) 2d20 [${d20Alt}, ${d20Val}] -> **${d20Val}**`
          : `d20 (**${d20Val}**)`;

      onSendEntry({
        id: `ires_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'initiative_result',
        requestId: entry.requestId,
        round: entry.round || 1,
        name: `${currentCreature.name} · Iniciativa`,
        playerCreatureId: currentCreature.id,
        playerName: currentCreature.name,
        senderCreatureId: currentCreature.id,
        d20: d20Val,
        d20Alt,
        rollMode,
        totalMod: mod,
        total: finalTotal,
        breakdown: details.breakdown,
        text: `🎲 **${currentCreature.name}** tira Iniciativa: ${modeNote} ${formatMod(mod)} = **${finalTotal}** (${details.breakdown}).`,
        ts: Date.now(),
      });
      setRollingReqId(null);
    };

    try {
      rollDice(notation, `Iniciativa (${currentCreature.name})`, (total, rolls) => {
        finishRoll(total, rolls);
      }, null, { force: true, skipLog: true });
    } catch {
      const r1 = Math.floor(Math.random() * 20) + 1;
      const r2 = Math.floor(Math.random() * 20) + 1;
      finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
    }

    fallbackTimer = setTimeout(() => {
      if (!resolved) {
        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = Math.floor(Math.random() * 20) + 1;
        finishRoll(r1 + mod, rollMode === 'normal' ? [r1] : [r1, r2]);
      }
    }, 6000);
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length]);

  const emitRoll = (formula, label = '') => {
    const clean = String(formula || '').trim().replace(/^\/r(?:oll)?\s+/i, '');
    const normalized = /^d\d+/i.test(clean) ? `1${clean}` : clean;
    if (!/^\d*d\d+(?:[+-]\d+)?$/i.test(normalized.replace(/\s+/g, ''))) return false;
    const compact = normalized.replace(/\s+/g, '');
    const match = compact.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    const count = Math.max(1, parseInt(match?.[1] || '1', 10) || 1);
    const sides = Math.max(2, parseInt(match?.[2] || '20', 10) || 20);
    const mod = parseInt(match?.[3] || '0', 10) || 0;

    let resolved = false;
    let fallbackTimer = null;
    const finish = (total, rolls) => {
      if (resolved) return;
      resolved = true;
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      onSendEntry?.({
        kind: 'roll',
        name: senderName,
        total,
        rolls: Array.isArray(rolls) ? rolls.map(r => r?.value ?? r) : [],
        mod,
        label: label || compact,
        ...buildAudienceFields(),
        ts: Date.now(),
      });
    };

    try {
      rollDice(compact, label || compact, (total, rolls) => finish(total, rolls), null, { force: true, skipLog: true });
    } catch {
      const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
      finish(rolls.reduce((s, v) => s + v, 0) + mod, rolls);
    }

    fallbackTimer = setTimeout(() => {
      if (!resolved) {
        const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
        finish(rolls.reduce((s, v) => s + v, 0) + mod, rolls);
      }
    }, 6000);

    return true;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    // Support /r 1d20+4 or /roll 2d6+3
    if (/^\/r(?:oll)?\s+/i.test(trimmed)) {
      const ok = emitRoll(trimmed);
      if (ok) {
        setText('');
        return;
      }
    }

    onSendEntry?.({
      kind: 'chat',
      name: senderName,
      text: trimmed,
      ...buildAudienceFields(),
      ts: Date.now(),
    });
    setText('');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-chat-circle-text text-[#d4a84b] text-sm"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6]">Game Log</span>
          <span className="text-[10px] text-[#a08060]">({entries.length})</span>
        </div>
        {!isPlayer && onClear && entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#7a1c1c] text-[#c9a96e] hover:text-white border border-[#8b6914]/40 transition-colors"
            title="Limpiar registro"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {entries.length === 0 ? (
          <div className="py-10 text-center px-3">
            <i className="ph-bold ph-dice-five text-2xl text-[#8b6914]/50 mb-1.5 block"></i>
            <p className="text-xs text-[#c9a96e]">Sin actividad todavía.</p>
            <p className="text-[10px] text-[#8b6914] mt-1">
              Las tiradas de dados, ataques y mensajes de chat aparecerán aquí en tiempo real.
            </p>
          </div>
        ) : (
          entries.map((entry, idx) => {
            const isHaggleRequest = entry.kind === 'haggle_request';
            const isHaggleResult = entry.kind === 'haggle_result';
            const isCheckRequest = entry.kind === 'check_request';
            const isCheckResult = entry.kind === 'check_result';
            const isSaveRequest = entry.kind === 'save_request';
            const isSaveResult = entry.kind === 'save_result';
            const isInitRequest = entry.kind === 'initiative_request';
            const isInitResult = entry.kind === 'initiative_result';
            const isPortalUse = entry.kind === 'portal_use';
            const isChat = !isHaggleRequest && !isHaggleResult && !isCheckRequest && !isCheckResult && !isSaveRequest && !isSaveResult && !isInitRequest && !isInitResult && !isPortalUse && (entry.kind === 'chat' || (entry.text && entry.total == null));
            const displayName = entry.name || entry.sender || 'Jugador';
            const isDmSender = String(displayName).toUpperCase().startsWith('DM');
            const isPrivate = Boolean(entry.dmOnly || entry.secret);

            if (isPortalUse) {
              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border p-2.5 text-xs flex items-center gap-2 ${
                    isPlayer
                      ? 'bg-[#e0f2fe] border-[#0284c7]/45 text-[#082f49]'
                      : 'bg-[#0c2d42]/80 border-[#38bdf8]/45 text-[#e0f2fe]'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-[#0284c7] text-white flex items-center justify-center flex-shrink-0">
                    <i className="ph-bold ph-door-open text-xs"></i>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[11px] truncate">
                      {entry.playerName || entry.name} · {entry.pinLabel || 'Portal'}
                    </div>
                    <div className="text-[10px] opacity-85 truncate">
                      Destino: <strong>{entry.targetMapTitle || 'Otra escena'}</strong>
                    </div>
                  </div>
                  <span className="text-[9px] opacity-70 flex-shrink-0">
                    {formatTime(entry.ts)}
                  </span>
                </div>
              );
            }

            if (isInitRequest) {
              const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
              const canRoll = isPlayer && currentCreature?.id && (allowed.length === 0 || allowed.includes(currentCreature.id));
              const myResult = canRoll
                ? entries.find(x => x?.kind === 'initiative_result' && x.requestId === entry.requestId && x.playerCreatureId === currentCreature.id)
                : null;
              const allResults = entries.filter(x => x?.kind === 'initiative_result' && x.requestId === entry.requestId);
              const myInitDetails = canRoll ? getCreatureInitiativeDetails(currentCreature) : null;
              const isRollingThis = rollingReqId === entry.requestId;

              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border-2 p-2.5 text-xs space-y-2 ${
                    isPlayer
                      ? 'bg-[#faf4e8] border-[#d4a84b] text-[#2c1a0e] shadow-sm'
                      : 'bg-[#2a1512] border-[#d4a84b]/75 text-[#f2e0b6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#991b1b] text-[#fde68a] flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        <i className="ph-bold ph-swords"></i>
                      </span>
                      <span className="font-cinzel font-bold text-[11px] truncate">
                        Iniciativa · Ronda {entry.round || 1}
                      </span>
                    </div>
                    <span className={`text-[9px] flex-shrink-0 ${isPlayer ? 'text-[#6b4c2a]' : 'text-[#c9a96e]'}`}>
                      {formatTime(entry.ts)}
                    </span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isPlayer ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]'}`}>
                    {entry.text || 'El DM solicita tirar iniciativa para ordenar el combate.'}
                  </p>

                  {myResult ? (
                    <div className="px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 bg-[#1a5c2a]/20 text-[#1a5c2a] border border-[#1a5c2a]/40">
                      <i className="ph-bold ph-check-circle"></i>
                      <span>
                        Iniciativa enviada: {myResult.total} (d20: {myResult.d20} {formatMod(myResult.totalMod)})
                      </span>
                    </div>
                  ) : canRoll ? (
                    <button
                      type="button"
                      onClick={() => handlePlayerInitiativeRoll(entry)}
                      disabled={isRollingThis}
                      className="w-full py-2 px-3 rounded-lg bg-[#991b1b] hover:bg-[#b91c1c] disabled:opacity-50 text-[#fef3c7] border border-[#f5d07a]/65 font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-colors"
                    >
                      <i className="ph-bold ph-dice-twenty text-sm text-[#fde68a]"></i>
                      <span>
                        {isRollingThis
                          ? 'Tirando iniciativa...'
                          : myInitDetails?.rollMode === 'advantage'
                            ? `Tirar Iniciativa (2d20 Vent. ${formatMod(myInitDetails?.totalMod || 0)})`
                            : myInitDetails?.rollMode === 'disadvantage'
                              ? `Tirar Iniciativa (2d20 Desv. ${formatMod(myInitDetails?.totalMod || 0)})`
                              : `Tirar Iniciativa (1d20 ${formatMod(myInitDetails?.totalMod || 0)})`}
                      </span>
                    </button>
                  ) : null}

                  {allResults.length > 0 && (
                    <div className={`text-[10px] flex items-center gap-1 flex-wrap ${isPlayer ? 'text-[#6b4c2a]' : 'text-[#fde68a]/90'}`}>
                      <i className="ph-bold ph-check text-[10px]"></i>
                      <span>
                        Recibidas: {allResults.map(r => `${r.playerName} (${r.total})`).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (isInitResult) {
              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                    isPlayer
                      ? 'bg-[#faf4e8] border-[#d4a84b]/60 text-[#2c1a0e]'
                      : 'bg-[#2a1a0e]/95 border-[#d4a84b]/55 text-[#f2e0b6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#991b1b] text-[#fde68a] flex items-center justify-center text-[9px] font-bold flex-shrink-0">
                        <i className="ph-bold ph-dice-twenty text-xs"></i>
                      </span>
                      <span className="font-bold text-[11px] truncate">
                        {entry.playerName || entry.name} · Iniciativa
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg font-mono font-black text-sm bg-[#991b1b] text-[#fef3c7] border border-[#f5d07a]/60 flex-shrink-0">
                      {entry.total}
                    </span>
                  </div>
                  <div className={`text-[10px] ${isPlayer ? 'text-[#5c4328]' : 'text-[#e5d5b5]'}`}>
                    d20 ({entry.d20}) {formatMod(entry.totalMod || 0)} = <strong className={isPlayer ? 'vtt-log-strong font-bold text-[#1c120a]' : 'font-bold text-[#f5d07a]'}>{entry.total}</strong>
                    {entry.breakdown ? ` (${entry.breakdown})` : ''}
                  </div>
                </div>
              );
            }

            if (isCheckRequest) {
              const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
              const canRoll = isPlayer && currentCreature?.id && (allowed.length === 0 || allowed.includes(currentCreature.id));
              const myResult = canRoll
                ? entries.find(x => x?.kind === 'check_result' && x.requestId === entry.requestId && x.playerCreatureId === currentCreature.id)
                : null;
              const allResults = entries.filter(x => x?.kind === 'check_result' && x.requestId === entry.requestId);
              const myCheckDetails = canRoll ? getCheckModifierDetails(currentCreature, entry.skill) : null;
              const isRollingThis = rollingReqId === entry.requestId;

              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border-2 p-2.5 text-xs space-y-2 ${
                    isPlayer
                      ? 'bg-[#faf4e8] border-[#38bdf8] text-[#2c1a0e] shadow-sm'
                      : 'bg-[#0c2436] border-[#38bdf8]/70 text-[#e0f2fe]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#0284c7] text-white flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        <i className="ph-bold ph-dice-twenty"></i>
                      </span>
                      <span className="font-cinzel font-bold text-[11px] truncate">
                        Prueba: {entry.skill}
                      </span>
                      {entry.isPrivate && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#6b21a8]/80 text-[#f3e8ff] flex-shrink-0">
                          Privada
                        </span>
                      )}
                      {!isPlayer && Number(entry.dc) > 0 && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#38bdf8]/20 text-[#7dd3fc] border border-[#38bdf8]/40 flex-shrink-0">
                          CD {entry.dc}
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] text-[#a08060] flex-shrink-0">
                      {formatTime(entry.ts)}
                    </span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isPlayer ? 'text-[#2c1a0e]' : 'text-[#e0f2fe]'}`}>
                    {entry.text}
                  </p>
                  {isPlayer && entry.isPrivate && (
                    <div className="text-[10px] font-semibold text-[#6b21a8] flex items-center gap-1">
                      <i className="ph-bold ph-lock-simple text-[10px]"></i>
                      <span>Tu tirada se enviará en privado solo al DM.</span>
                    </div>
                  )}

                  {myResult ? (
                    <div className="px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 bg-[#1a5c2a]/20 text-[#1a5c2a] border border-[#1a5c2a]/40">
                      <i className="ph-bold ph-check-circle"></i>
                      <span>
                        Tirada enviada: {myResult.total} (d20: {myResult.d20} {formatMod(myResult.totalMod)})
                      </span>
                    </div>
                  ) : canRoll ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[9.5px] font-bold uppercase ${isPlayer ? 'text-[#5c4328]' : 'text-[#7dd3fc]/85'}`}>
                          Dado:
                        </span>
                        {renderRollModeSelector(entry.requestId)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePlayerCheckRoll(entry)}
                        disabled={isRollingThis}
                        className="w-full py-2 px-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-colors"
                      >
                        <i className="ph-bold ph-dice-twenty text-sm"></i>
                        <span>
                          {isRollingThis
                            ? 'Tirando dado...'
                            : getReqMode(entry.requestId) === 'advantage'
                              ? `Tirar ${entry.skill} (2d20 Vent. ${formatMod(myCheckDetails?.totalMod || 0)})`
                              : getReqMode(entry.requestId) === 'disadvantage'
                                ? `Tirar ${entry.skill} (2d20 Desv. ${formatMod(myCheckDetails?.totalMod || 0)})`
                                : `Tirar ${entry.skill} (1d20 ${formatMod(myCheckDetails?.totalMod || 0)})`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className={`text-[10px] italic flex items-center gap-1 ${isPlayer ? 'text-[#6b4c2a]' : 'text-[#7dd3fc]/80'}`}>
                      <i className="ph-bold ph-hourglass-medium"></i>
                      <span>
                        {allResults.length > 0
                          ? `Tiradas recibidas: ${allResults.map(r => `${r.playerName} (${r.total})`).join(', ')}`
                          : (allowed.length > 0
                              ? `Solo ${(entry.allowedCreatureNames || []).join(', ') || 'los jugadores elegidos'} pueden tirar...`
                              : 'Esperando tiradas de los jugadores...')}
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (isCheckResult) {
              const dcNum = Number(entry.dc) || 0;
              const passed = dcNum > 0 && Number(entry.total) >= dcNum;
              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                    !isPlayer && dcNum > 0
                      ? (passed
                          ? 'bg-[#112418] border-[#2e6b3e]/60 text-[#dcfce7]'
                          : 'bg-[#2a1212]/90 border-[#9b1c1c]/55 text-[#fecaca]')
                      : (isPlayer ? 'bg-[#faf4e8] border-[#38bdf8]/45 text-[#2c1a0e]' : 'bg-[#0c2436]/80 border-[#38bdf8]/45 text-[#e0f2fe]')
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#0284c7] text-white flex items-center justify-center text-[9px] font-bold flex-shrink-0">
                        {String(entry.playerName || entry.name || '?').slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-bold text-[11px] truncate">
                        {entry.playerName || entry.name} · {entry.skill}
                      </span>
                      {entry.isPrivate && (
                        <span className="text-[8.5px] font-bold px-1.5 py-0.2 rounded bg-[#6b21a8]/80 text-[#f3e8ff] flex-shrink-0">
                          Privada
                        </span>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg font-mono font-black text-sm flex-shrink-0 ${
                      !isPlayer && dcNum > 0
                        ? (passed ? 'bg-[#1a5c2a] text-white' : 'bg-[#7a1c1c] text-white')
                        : 'bg-[#0284c7] text-white'
                    }`}>
                      {entry.total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-90">
                    <span>
                      d20 ({entry.d20}) {formatMod(entry.totalMod || 0)} = <strong>{entry.total}</strong>
                      {entry.breakdown ? ` (${entry.breakdown})` : ''}
                    </span>
                    {!isPlayer && dcNum > 0 && (
                      <span className={`font-bold flex-shrink-0 ${passed ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>
                        {passed ? `✓ Supera CD ${dcNum}` : `✗ Falla CD ${dcNum}`}
                      </span>
                    )}
                  </div>

                  {/* DM-only 1-click prepared consequences for Success or Failure */}
                  {!isPlayer && onExecuteCheckEffect && (() => {
                    const effSrc = entry.dmEffects
                      || entries.find(x => x?.kind === 'check_request' && x.requestId === entry.requestId)?.dmEffects
                      || null;
                    const branchEffects = dcNum > 0
                      ? (passed ? (effSrc?.onSuccess || []) : (effSrc?.onFailure || []))
                      : [...(effSrc?.onSuccess || []), ...(effSrc?.onFailure || [])];
                    if (branchEffects.length === 0) return null;
                    const wasAutoApplied = Boolean(
                      autoAppliedResultIds
                      && (autoAppliedResultIds instanceof Set
                        ? autoAppliedResultIds.has(entry.id)
                        : autoAppliedResultIds[entry.id])
                    );
                    return (
                      <div className="pt-1.5 mt-1 border-t border-white/15 space-y-1">
                        <div className="text-[9px] uppercase font-bold tracking-wider opacity-80 flex items-center gap-1">
                          <i className="ph-bold ph-sparkle text-[#fde68a]"></i>
                          <span>
                            {passed
                              ? (wasAutoApplied ? 'Consecuencias de Éxito (ejecutadas automáticamente):' : 'Consecuencias de Éxito (1 clic):')
                              : (wasAutoApplied ? 'Consecuencias de Fallo (ejecutadas automáticamente):' : 'Consecuencias de Fallo (1 clic):')}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {branchEffects.map(ef => {
                            const efKey = `${entry.id || idx}_${ef.id}`;
                            const isApplied = Boolean(appliedEffects[efKey] || wasAutoApplied);
                            return (
                              <button
                                key={ef.id}
                                type="button"
                                onClick={() => {
                                  onExecuteCheckEffect(ef, entry);
                                  setAppliedEffects(prev => ({ ...prev, [efKey]: true }));
                                }}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border inline-flex items-center gap-1 transition-colors ${
                                  isApplied
                                    ? 'bg-[#14532d]/80 border-[#4ade80]/60 text-[#dcfce7]'
                                    : passed
                                      ? 'bg-[#1a5c2a] hover:bg-[#134520] border-[#4ade80]/45 text-white'
                                      : 'bg-[#7a1c1c] hover:bg-[#9b1c1c] border-[#f87171]/45 text-white'
                                }`}
                                title={`Ejecutar sobre ${entry.playerName || 'el jugador'}`}
                              >
                                <i className={`ph-bold ${isApplied ? 'ph-check-circle text-[#4ade80]' : 'ph-lightning'} text-[11px]`}></i>
                                <span>{isApplied ? `Aplicado: ${formatEffectSummary(ef)}` : formatEffectSummary(ef)}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            }

            if (isSaveRequest) {
              const allowed = Array.isArray(entry.allowedCreatureIds) ? entry.allowedCreatureIds : [];
              const canRoll = isPlayer && currentCreature?.id && (allowed.length === 0 || allowed.includes(currentCreature.id));
              const myResult = canRoll
                ? entries.find(x => x?.kind === 'save_result' && x.requestId === entry.requestId && x.playerCreatureId === currentCreature.id)
                : null;
              const allResults = entries.filter(x => x?.kind === 'save_result' && x.requestId === entry.requestId);
              const isDeath = entry.saveType === 'death';
              const isConc = entry.saveType === 'concentration';
              const checkName = SAVE_TYPE_TO_CHECK_NAME[entry.saveType] || 'Salvación de Constitución';
              const mySaveDetails = canRoll && !isDeath ? getCheckModifierDetails(currentCreature, checkName) : null;
              const isRollingThis = rollingReqId === entry.requestId;
              const saveTitle = isDeath
                ? 'Salvación de Muerte'
                : isConc
                  ? 'Salvación de Concentración'
                  : (entry.abilityLabel ? `Salvación de ${entry.abilityLabel}` : checkName);
              const mode = getReqMode(entry.requestId);

              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border-2 p-2.5 text-xs space-y-2 ${
                    isPlayer
                      ? 'bg-[#faf4e8] border-[#f59e0b] text-[#2c1a0e] shadow-sm'
                      : isDeath
                        ? 'bg-[#2a1212] border-[#ef4444]/75 text-[#fecaca]'
                        : 'bg-[#2a1c0c] border-[#f59e0b]/75 text-[#fef3c7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-5 h-5 rounded-full text-white flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${isDeath ? 'bg-[#991b1b]' : 'bg-[#b45309]'}`}>
                        <i className={`ph-bold ${isDeath ? 'ph-skull' : 'ph-shield-check'}`}></i>
                      </span>
                      <span className="font-cinzel font-bold text-[11px] truncate">
                        {saveTitle}
                      </span>
                      {(!isPlayer || isDeath) && Number(entry.dc) > 0 && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-black/30 text-[#fde68a] border border-[#f59e0b]/45 flex-shrink-0">
                          CD {entry.dc}
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] opacity-75 flex-shrink-0">
                      {formatTime(entry.ts)}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed">
                    {entry.text}
                  </p>

                  {myResult ? (
                    <div className="px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 bg-[#1a5c2a]/20 text-[#1a5c2a] border border-[#1a5c2a]/40">
                      <i className="ph-bold ph-check-circle"></i>
                      <span>
                        Salvación enviada: {myResult.total} (d20: {myResult.d20}{isDeath ? '' : ` ${formatMod(myResult.totalMod || 0)}`})
                      </span>
                    </div>
                  ) : canRoll ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[9.5px] font-bold uppercase ${isPlayer ? 'text-[#5c4328]' : 'text-[#fde68a]'}`}>
                          Dado:
                        </span>
                        {renderRollModeSelector(entry.requestId)}
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePlayerSaveRoll(entry)}
                        disabled={isRollingThis}
                        className={`w-full py-2 px-3 rounded-lg disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-colors ${isDeath ? 'bg-[#991b1b] hover:bg-[#b91c1c]' : 'bg-[#b45309] hover:bg-[#d97706]'}`}
                      >
                        <i className={`ph-bold ${isDeath ? 'ph-skull' : 'ph-shield-check'} text-sm`}></i>
                        <span>
                          {isRollingThis
                            ? 'Tirando dado...'
                            : mode === 'advantage'
                              ? `Tirar ${isDeath ? 'Muerte' : 'Salvación'} (2d20 Vent.${isDeath ? '' : ` ${formatMod(mySaveDetails?.totalMod || 0)}`})`
                              : mode === 'disadvantage'
                                ? `Tirar ${isDeath ? 'Muerte' : 'Salvación'} (2d20 Desv.${isDeath ? '' : ` ${formatMod(mySaveDetails?.totalMod || 0)}`})`
                                : `Tirar ${isDeath ? 'Muerte' : 'Salvación'} (1d20${isDeath ? '' : ` ${formatMod(mySaveDetails?.totalMod || 0)}`})`}
                        </span>
                      </button>
                    </div>
                  ) : null}

                  {allResults.length > 0 && (
                    <div className={`text-[10px] flex items-center gap-1 flex-wrap ${isPlayer ? 'text-[#6b4c2a]' : 'text-[#fde68a]/90'}`}>
                      <i className="ph-bold ph-check text-[10px]"></i>
                      <span>
                        Recibidas: {allResults.map(r => `${r.playerName} (${r.total})`).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              );
            }

            if (isSaveResult) {
              const isDeath = entry.saveType === 'death';
              const dcNum = isDeath ? 10 : (Number(entry.dc) || 0);
              const passed = dcNum > 0 && Number(entry.total) >= dcNum;
              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                    (!isPlayer || isDeath) && dcNum > 0
                      ? (passed
                          ? 'bg-[#112418] border-[#2e6b3e]/60 text-[#dcfce7]'
                          : 'bg-[#2a1212]/90 border-[#9b1c1c]/55 text-[#fecaca]')
                      : (isPlayer ? 'bg-[#faf4e8] border-[#f59e0b]/45 text-[#2c1a0e]' : 'bg-[#2a1c0c]/85 border-[#f59e0b]/45 text-[#fef3c7]')
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`w-5 h-5 rounded-full text-white flex items-center justify-center text-[9px] font-bold flex-shrink-0 ${isDeath ? 'bg-[#991b1b]' : 'bg-[#b45309]'}`}>
                        {String(entry.playerName || entry.name || '?').slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-bold text-[11px] truncate">
                        {entry.playerName || entry.name} · {entry.label || 'Salvación'}
                      </span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg font-mono font-black text-sm flex-shrink-0 ${
                      (!isPlayer || isDeath) && dcNum > 0
                        ? (passed ? 'bg-[#1a5c2a] text-white' : 'bg-[#7a1c1c] text-white')
                        : 'bg-[#b45309] text-white'
                    }`}>
                      {entry.total}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-90">
                    <span>
                      d20 ({entry.d20}){isDeath ? '' : ` ${formatMod(entry.totalMod || 0)}`} = <strong>{entry.total}</strong>
                      {entry.breakdown ? ` (${entry.breakdown})` : ''}
                    </span>
                    {(!isPlayer || isDeath) && dcNum > 0 && (
                      <span className={`font-bold flex-shrink-0 ${passed ? 'text-[#86efac]' : 'text-[#fca5a5]'}`}>
                        {isDeath && entry.isNat20
                          ? '✦ 20 NAT (+1 PG)'
                          : isDeath && entry.isNat1
                            ? '✦ 1 NAT (2 fallos)'
                            : (passed ? `✓ Supera CD ${dcNum}` : `✗ Falla CD ${dcNum}`)}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            if (isHaggleRequest) {
              const resolvedResult = entries.find(
                x => x?.kind === 'haggle_result' && x.requestId === entry.requestId
              );
              const isTargetPlayer = isPlayer && currentCreature?.id && currentCreature.id === entry.targetCreatureId;
              const myStats = isTargetPlayer ? getPersuasionDetails(currentCreature) : null;
              const isRollingThis = rollingReqId === entry.requestId;

              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border-2 p-2.5 text-xs space-y-2 ${
                    resolvedResult
                      ? (isPlayer ? 'bg-[#f0e6cc] border-[#8b6914]/40 text-[#2c1a0e]' : 'bg-[#1c140c] border-[#8b6914]/35 text-[#f2e0b6]')
                      : (isPlayer ? 'bg-[#faf4e8] border-[#d4a84b] text-[#2c1a0e] shadow-sm' : 'bg-[#2a1d0c] border-[#d4a84b]/70 text-[#f2e0b6]')
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#d4a84b] text-[#1a0e05] flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                        <i className="ph-bold ph-handshake"></i>
                      </span>
                      <span className="font-cinzel font-bold text-[11px] truncate">
                        Solicitud de Regateo
                      </span>
                    </div>
                    <span className="text-[9px] text-[#a08060] flex-shrink-0">
                      {formatTime(entry.ts)}
                    </span>
                  </div>

                  <p className={`text-xs leading-relaxed ${isPlayer ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]'}`}>
                    {entry.text}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    {entry.basePriceStr && (
                      <span className={`px-1.5 py-0.5 rounded font-bold ${isPlayer ? 'bg-[#e8d4a8]/60 text-[#3d2512]' : 'bg-[#140d07] text-[#d4a84b]'}`}>
                        Base: {entry.basePriceStr}
                      </span>
                    )}
                    {Array.isArray(entry.tiers) && entry.tiers.length > 0 && (
                      <span className="text-[#8b6914]">
                        {formatTiersSummary(entry.tiers)}
                      </span>
                    )}
                  </div>

                  {resolvedResult ? (
                    <div className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 ${
                      resolvedResult.discountPct > 0
                        ? 'bg-[#2e6b3e]/20 text-[#2e6b3e] border border-[#2e6b3e]/35'
                        : 'bg-[#8b6914]/15 text-[#8b6914] border border-[#8b6914]/30'
                    }`}>
                      <i className="ph-bold ph-check-circle"></i>
                      <span>
                        Tirada completada: {resolvedResult.total} ({resolvedResult.discountPct > 0 ? `-${resolvedResult.discountPct}%` : 'sin rebaja'})
                      </span>
                    </div>
                  ) : isTargetPlayer ? (
                    <button
                      type="button"
                      onClick={() => handlePlayerHaggleRoll(entry)}
                      disabled={isRollingThis}
                      className="w-full py-2 px-3 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-50 text-[#1a0e05] font-bold text-xs flex items-center justify-center gap-1.5 shadow transition-colors"
                    >
                      <i className="ph-bold ph-dice-five text-sm"></i>
                      <span>
                        {isRollingThis
                          ? 'Tirando dado...'
                          : `Tirar Carisma (1d20 ${formatMod(myStats?.totalMod || 0)})`}
                      </span>
                    </button>
                  ) : (
                    <div className="text-[10px] italic text-[#a08060] flex items-center gap-1">
                      <i className="ph-bold ph-hourglass-medium"></i>
                      <span>Solo {entry.playerName || 'el jugador elegido'} puede pulsar para tirar su dado...</span>
                    </div>
                  )}
                </div>
              );
            }

            if (isHaggleResult) {
              const hasDiscount = Number(entry.discountPct) > 0;
              return (
                <div
                  key={`${entry.id || entry.ts || idx}_${idx}`}
                  className={`rounded-xl border p-2.5 text-xs space-y-1.5 ${
                    hasDiscount
                      ? (isPlayer ? 'bg-[#2e6b3e]/15 border-[#2e6b3e]/55 text-[#2c1a0e]' : 'bg-[#112418] border-[#2e6b3e]/60 text-[#dcfce7]')
                      : (isPlayer ? 'bg-[#7a1c1c]/15 border-[#9b1c1c]/50 text-[#2c1a0e]' : 'bg-[#2a1212]/90 border-[#9b1c1c]/55 text-[#fecaca]')
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-[#1a3a6b] text-[#e0f2fe] flex items-center justify-center text-[9px] font-bold flex-shrink-0">
                        {String(entry.playerName || entry.name || '?').slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-bold text-[11px] truncate">
                        {entry.playerName || entry.name} · Regateo
                      </span>
                    </div>
                    <span className={`font-cinzel font-black tabular-nums text-sm px-2 py-0.5 rounded border ${
                      hasDiscount
                        ? 'bg-[#2e6b3e] text-white border-[#4ade80]/40'
                        : 'bg-[#7a1c1c] text-white border-[#fca5a5]/40'
                    }`}>
                      {entry.total}
                    </span>
                  </div>
                  <div className="text-[10.5px] tabular-nums opacity-90 pl-6 space-y-0.5">
                    <div>
                      d20 (<strong>{entry.d20}</strong>) {formatMod(entry.totalMod || 0)} = <strong>{entry.total}</strong>
                      {hasDiscount ? ` · -${entry.discountPct}%` : ' · Sin rebaja'}
                    </div>
                    {entry.explanation && <div>{entry.explanation}</div>}
                    {entry.oldPriceStr && entry.newPriceStr && (
                      <div className="font-bold">
                        {hasDiscount
                          ? `Precio: ${entry.oldPriceStr} -> ${entry.newPriceStr}`
                          : `Precio sin cambios: ${entry.oldPriceStr}`}
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            const isWhisperToPlayers = Array.isArray(entry.targetCreatureIds) && entry.targetCreatureIds.length > 0;
            const isWhisperToDm = Boolean(entry.toDmOnly);
            const isAnyWhisper = isWhisperToPlayers || isWhisperToDm;
            const critState = getDieCritState(entry);
            const accent = getLogEventAccent(entry, {
              isPlayer,
              isPrivate,
              isAnyWhisper,
              isNat20: critState.isNat20,
              isNat1: critState.isNat1,
            });

            return (
              <div
                key={`${entry.ts || idx}_${idx}`}
                className={`rounded-xl border border-l-[3px] ${accent.borderLeftClass} ${accent.tintClass} p-2.5 text-xs ${
                  isPrivate
                    ? 'bg-[#2a1212]/90 border-[#7a1c1c]/60'
                    : isAnyWhisper
                    ? (isPlayer ? 'bg-[#f0e6cc] border-[#6b21a8]/55 text-[#2c1a0e]' : 'bg-[#23142c]/90 border-[#a855f7]/55 text-[#f2e0b6]')
                    : isPlayer
                    ? 'bg-[#faf4e8] border-[#8b6914]/30 text-[#2c1a0e]'
                    : 'bg-[#22160c]/95 border-[#8b6914]/35 text-[#f2e0b6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0 ${
                        isDmSender
                          ? 'bg-[#8b6914] text-[#1a0e05]'
                          : 'bg-[#1a3a6b] text-[#e0f2fe]'
                      }`}
                    >
                      {isDmSender ? 'DM' : String(displayName || '?').slice(0, 2).toUpperCase()}
                    </span>
                    <span className={`font-bold truncate text-[11px] ${isPlayer && !isPrivate ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]'}`}>
                      {displayName}
                    </span>
                    {isPrivate && (
                      <span className="text-[8px] font-bold uppercase px-1.5 py-0.2 rounded bg-[#7a1c1c] text-[#fecaca] flex-shrink-0">
                        Solo DM
                      </span>
                    )}
                    {isWhisperToDm && (
                      <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#4a1c6b] text-[#f3e8ff] flex-shrink-0 inline-flex items-center gap-0.5">
                        <i className="ph-bold ph-lock-simple text-[8px]"></i>
                        Privado → DM
                      </span>
                    )}
                    {isWhisperToPlayers && (
                      <span className="text-[8px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#4a1c6b] text-[#f3e8ff] flex-shrink-0 inline-flex items-center gap-0.5">
                        <i className="ph-bold ph-lock-simple text-[8px]"></i>
                        Para: {Array.isArray(entry.targetNames) && entry.targetNames.length > 0 ? entry.targetNames.join(', ') : (entry.toLabel || 'Privado')}
                      </span>
                    )}
                  </div>
                  <span className={`text-[9.5px] tabular-nums flex-shrink-0 ${isPlayer && !isPrivate ? 'text-[#6e5233]' : 'text-[#c2a882]'}`}>
                    {formatTime(entry.ts)}
                  </span>
                </div>

                {isChat ? (
                  <div className="space-y-1.5">
                    <p className={`text-xs leading-relaxed whitespace-pre-wrap pl-6 ${isPlayer && !isPrivate ? 'text-[#2c1a0e]' : 'text-[#f2e0b6]/95'}`}>
                      {renderFormattedText(
                        entry.text,
                        isPlayer && !isPrivate ? 'vtt-log-strong font-bold text-[#1c120a]' : 'font-bold text-[#f5d07a]',
                        isPlayer && !isPrivate
                      )}
                    </p>
                    {!isPlayer && onResolvePlayerAction && entry.kind === 'player_combat_action' && (() => {
                      const targetObj = entry.targetId ? (creatures || []).find(c => c.id === entry.targetId) : null;
                      if (entry.actionKind === 'weapon' && Number(entry.damageTotal) > 0 && entry.targetId) {
                        const targetAc = Number(targetObj?.ac) || 0;
                        const atkTot = Number(entry.attackTotal) || 0;
                        const hitCheck = targetAc > 0 ? (entry.isCrit || (!entry.isFumble && atkTot >= targetAc)) : null;
                        const fullKey = `${entry.id || idx}_full`;
                        const halfKey = `${entry.id || idx}_half`;
                        const dmgFull = Number(entry.damageTotal) || 0;
                        const dmgHalf = Math.floor(dmgFull / 2);
                        const doneFull = Boolean(appliedEffects[fullKey]);
                        const doneHalf = Boolean(appliedEffects[halfKey]);
                        return (
                          <div className="pl-6 pt-1 flex items-center flex-wrap gap-1.5">
                            {hitCheck !== null && (
                              <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${
                                hitCheck
                                  ? 'bg-[#14532d]/80 text-[#bbf7d0] border-[#4ade80]/50'
                                  : 'bg-[#7f1d1d]/75 text-[#fecaca] border-[#f87171]/50'
                              }`}>
                                vs CA {targetAc} · {hitCheck ? 'Impacto' : 'Fallo'}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={doneFull || doneHalf}
                              onClick={() => {
                                onResolvePlayerAction('apply_damage', entry);
                                setAppliedEffects(prev => ({ ...prev, [fullKey]: true }));
                              }}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                doneFull
                                  ? 'bg-[#14532d]/80 border-[#4ade80]/60 text-[#dcfce7]'
                                  : 'bg-[#991b1b] hover:bg-[#b91c1c] border-[#f87171]/55 text-white disabled:opacity-45'
                              }`}
                            >
                              {doneFull ? `Aplicado −${dmgFull} PG` : `Aplicar −${dmgFull} PG`}
                            </button>
                            {dmgHalf > 0 && (
                              <button
                                type="button"
                                disabled={doneFull || doneHalf}
                                onClick={() => {
                                  onResolvePlayerAction('apply_half', entry);
                                  setAppliedEffects(prev => ({ ...prev, [halfKey]: true }));
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition-colors ${
                                  doneHalf
                                    ? 'bg-[#14532d]/80 border-[#4ade80]/60 text-[#dcfce7]'
                                    : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#d4a84b]/50 text-[#f2d08b] disabled:opacity-45'
                                }`}
                              >
                                {doneHalf ? `Aplicado ½ (−${dmgHalf})` : `Mitad (−${dmgHalf})`}
                              </button>
                            )}
                          </div>
                        );
                      }
                      if (entry.actionKind === 'shove' && entry.targetId) {
                        return (
                          <div className="pl-6 pt-1">
                            <button
                              type="button"
                              onClick={() => onResolvePlayerAction('open_shove', entry)}
                              className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#b45309] hover:bg-[#d97706] border border-[#fbbf24]/55 text-white inline-flex items-center gap-1"
                            >
                              <i className="ph-bold ph-hand-palm text-[10px]"></i>
                              <span>Resolver Empujón / Presa</span>
                            </button>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 pl-6">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#d4a84b] truncate">
                        {String(entry.label || 'Tirada')}
                      </div>
                      <div className={`text-[10.5px] tabular-nums flex flex-wrap gap-x-2 gap-y-0.5 ${isPlayer && !isPrivate ? 'text-[#5c4328]' : 'text-[#c2a882]'}`}>
                        {Array.isArray(entry.breakdown) && entry.breakdown.length > 0 ? (
                          entry.breakdown.map((b, bi) => (
                            <span key={`${b?.type || bi}_${bi}`}>
                              {b?.type ? `${b.type}: ` : ''}
                              <strong className={isPlayer && !isPrivate ? 'vtt-log-strong font-bold text-[#7a4a00]' : 'font-bold text-[#f2d08b]'}>{b?.total ?? ''}</strong>
                            </span>
                          ))
                        ) : typeof entry.breakdown === 'string' && entry.breakdown ? (
                          <span>{entry.breakdown}</span>
                        ) : Array.isArray(entry.rolls) && entry.rolls.length > 0 ? (
                          <span>
                            [{entry.rolls.join(', ')}]
                            {entry.mod ? (entry.mod > 0 ? ` + ${entry.mod}` : ` - ${Math.abs(entry.mod)}`) : ''}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <D20ResultSeal
                      total={entry.total}
                      isPlayer={isPlayer && !isPrivate}
                      isD20={critState.isD20}
                      isNat20={critState.isNat20}
                      isNat1={critState.isNat1}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Chat input + recipient selector (replaces redundant quick dice bar) */}
      <div className={`p-2 border-t flex-shrink-0 space-y-1.5 ${isPlayer ? 'border-[#8b6914]/25 bg-[#f0e6cc]/70' : 'border-[#8b6914]/35 bg-[#160f09]'}`}>
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={text}
            onChange={e => setText(e.target.value)}
            placeholder={
              dmOnly
                ? (isPlayer ? 'Mensaje privado solo para el DM...' : 'Nota privada (Solo DM)...')
                : selectedIds.length > 0
                ? `Susurro a ${recipients.filter(r => selectedIds.includes(r.id)).map(r => r.name).join(', ')}...`
                : 'Escribir en el chat o /r 1d20+4...'
            }
            className={`flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none ${
              isPlayer
                ? 'bg-white/80 border border-[#8b6914]/35 text-[#2c1a0e] focus:border-[#1a3a6b]'
                : 'bg-[#22160c] border border-[#8b6914]/45 text-[#f2e0b6] placeholder-[#8b6914] focus:border-[#d4a84b]'
            }`}
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="px-2.5 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] disabled:opacity-40 text-[#1a0e05] text-xs font-bold transition-colors flex-shrink-0"
            title="Enviar mensaje"
          >
            <i className="ph-bold ph-paper-plane-right"></i>
          </button>
        </form>

        {/* Recipient chips: Todos | Solo DM / DM | Active PJs */}
        <div className="flex items-center gap-1 flex-wrap">
          <span className={`text-[9px] font-bold uppercase tracking-wider mr-0.5 ${isPlayer ? 'text-[#6b4c2a]' : 'text-[#a08060]'}`}>
            Para:
          </span>
          <button
            type="button"
            onClick={selectAllRecipients}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors inline-flex items-center gap-1 ${
              !dmOnly && selectedIds.length === 0
                ? 'bg-[#1a3a6b] text-[#e0f2fe] border-[#3b82f6]/50'
                : isPlayer
                ? 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/30'
                : 'bg-[#22160c] hover:bg-[#3d2512] text-[#a08060] border-[#8b6914]/35'
            }`}
            title="Enviar a todos en la mesa"
          >
            <i className="ph-bold ph-users text-[9.5px]"></i>
            <span>Todos</span>
          </button>

          <button
            type="button"
            onClick={selectDmOnly}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors inline-flex items-center gap-1 ${
              dmOnly
                ? 'bg-[#7a1c1c] text-[#fecaca] border-[#ef4444]/50'
                : isPlayer
                ? 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/30'
                : 'bg-[#22160c] hover:bg-[#3d2512] text-[#a08060] border-[#8b6914]/35'
            }`}
            title={isPlayer ? 'Enviar mensaje privado solo al DM' : 'Nota privada (Solo DM)'}
          >
            <i className="ph-bold ph-lock-simple text-[9.5px]"></i>
            <span>{isPlayer ? 'Solo DM' : 'Solo DM'}</span>
          </button>

          {recipients.map(r => {
            const active = !dmOnly && selectedIds.includes(r.id);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => toggleRecipient(r.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors inline-flex items-center gap-1 ${
                  active
                    ? 'bg-[#4a1c6b] text-[#f3e8ff] border-[#a855f7]/60'
                    : isPlayer
                    ? 'bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border-[#8b6914]/30'
                    : 'bg-[#22160c] hover:bg-[#3d2512] text-[#c9a96e] border-[#8b6914]/35'
                }`}
                title={`Enviar mensaje privado a ${r.name} (puedes elegir varios)`}
              >
                <i className={`ph-bold ${active ? 'ph-check' : 'ph-user'} text-[9px]`}></i>
                <span className="truncate max-w-[88px]">{r.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

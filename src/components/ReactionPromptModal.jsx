import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { WARLOCK_SLOTS } from '../constants/index.js';
import { getSpellcastingProfile } from '../utils/spellMath.js';
import { hasConfiguredSpellSlots } from '../utils/vttWeaponAttack.js';
import { computeConSaveMod, getExhaustionPenalty } from '../utils/combatHelpers.js';
import { rollDice } from '../utils/dice.js';

export function getCounterspellSlots(creature) {
  if (!creature) return [];
  const choices = [];
  if (creature.classResources && typeof creature.classResources === 'object') {
    for (let lv = 3; lv <= 9; lv++) {
      const k = `slot${lv}`;
      const r = creature.classResources[k];
      if (r && r.max > 0 && r.current > 0) {
        choices.push({ key: k, slotLevel: lv, current: r.current, max: r.max, label: `Nv.${lv}` });
      }
    }
    const pact = creature.classResources.pactSlots;
    if (pact && pact.max > 0 && pact.current > 0) {
      const charLv = Number(creature.characterLevel) || 1;
      const pactLv = WARLOCK_SLOTS[Math.max(0, Math.min(19, charLv - 1))]?.[1] ?? 1;
      if (pactLv >= 3) {
        choices.push({ key: 'pactSlots', slotLevel: pactLv, current: pact.current, max: pact.max, label: `Pacto Nv.${pactLv}` });
      }
    }
  }
  if (choices.length === 0 && creature.type !== 'player' && !hasConfiguredSpellSlots(creature)) {
    choices.push({ key: '__npc_free__', slotLevel: 3, current: 1, max: 1, label: 'Nv.3', freeNpc: true });
  }
  return choices;
}

/**
 * Baldur's Gate 3-style Reaction Prompt Modal:
 *  - kind === 'opportunity_attack': Mover left melee reach of 1+ hostile creatures with Reaction available.
 *  - kind === 'counterspell': Hostile caster within 60 ft is casting a spell and 1+ creatures have Counterspell + Nv.3+ slot + Reaction.
 *    Supports D&D 2024 rules (default: target CON save vs reactor Spell Save DC) and 2014 classic rules (slot compare / ability check).
 */
export default function ReactionPromptModal({
  prompt,
  rollLog = [],
  onTriggerOpportunityAttack, // (watcherCreature, weapon, moverCreature) => void
  onUpdateClassResource = null,
  onSpendReaction = null,
  onSendLogEntry = null,
  onClose,
}) {
  const [selectedSlotByReactor, setSelectedSlotByReactor] = useState(() => {
    const init = {};
    if (prompt?.kind === 'counterspell') {
      (prompt.candidates || []).forEach(cand => {
        if (cand.slots?.[0]) init[cand.creature.id] = cand.slots[0].key;
      });
    }
    return init;
  });
  const [csRuleset, setCsRuleset] = useState('2024'); // '2024' | '2014'
  const [advMode, setAdvMode] = useState('normal'); // 'dis' | 'normal' | 'adv'
  const [pendingCsReq, setPendingCsReq] = useState(null); // { requestId, dc, reactorName, slotLabel }
  const [rollingId, setRollingId] = useState(null);
  const [rollFeedback, setRollFeedback] = useState(null); // { text, countered }

  useEffect(() => {
    if (!pendingCsReq || !Array.isArray(rollLog)) return;
    const match = rollLog.find(
      e => e?.kind === 'save_result' && e.requestId === pendingCsReq.requestId
    );
    if (!match) return;
    const total = Number(match.total) || 0;
    const countered = total < pendingCsReq.dc;
    setPendingCsReq(null);
    if (countered && prompt?.caster?.id) {
      emitVttVfx({ kind: 'shield', targetId: prompt.caster.id, color: '#c084fc' });
    }
    setRollFeedback({
      countered,
      text: countered
        ? `¡Anulado! ${prompt?.caster?.name || 'Lanzador'} falló la salvación de CON (${total} vs CD ${pendingCsReq.dc}). ${prompt?.spellName} se disipa (conserva su ranura).`
        : `Resistido. ${prompt?.caster?.name || 'Lanzador'} superó la salvación de CON (${total} vs CD ${pendingCsReq.dc}). ${prompt?.spellName} continúa.`,
    });
  }, [rollLog, pendingCsReq, prompt]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (prompt?.kind === 'counterspell' && !rollFeedback && !pendingCsReq) {
          prompt.onAllowSpell?.();
        }
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prompt, rollFeedback, pendingCsReq, onClose]);

  if (!prompt) return null;

  const isOa = prompt.kind === 'opportunity_attack';
  const isCs = prompt.kind === 'counterspell';
  const casterConInfo = isCs ? computeConSaveMod(prompt.caster) : null;
  const casterConMod = casterConInfo?.total ?? 0;
  const casterConStr = casterConMod >= 0 ? `+${casterConMod}` : `${casterConMod}`;

  const spendReactorResources = (cand) => {
    const chosenKey = selectedSlotByReactor[cand.creature.id] || cand.slots?.[0]?.key;
    const slot = cand.slots?.find(s => s.key === chosenKey) || cand.slots?.[0];
    if (!slot) return null;
    if (!slot.freeNpc) {
      onUpdateClassResource?.(cand.creature.id, slot.key, Math.max(0, slot.current - 1));
    }
    onSpendReaction?.(cand.creature.id);
    return slot;
  };

  const handleCastCounterspell2024 = (cand) => {
    const slot = spendReactorResources(cand);
    if (!slot) return;
    const dc = Number(getSpellcastingProfile(cand.creature).dc) || 13;
    const diceExpr = advMode === 'normal' ? '1d20' : '2d20';
    const modeTag = advMode === 'adv' ? ' (Ventaja)' : advMode === 'dis' ? ' (Desventaja)' : '';
    setRollingId(cand.creature.id);

    rollDice(
      diceExpr,
      `Salv. CON vs Contrahechizo (CD ${dc})${modeTag}: ${prompt.caster?.name || 'Lanzador'}`,
      (_tot, rawRolls) => {
        const arr = Array.isArray(rawRolls) ? rawRolls.filter(n => typeof n === 'number') : [];
        let picked;
        let rollText;
        if (advMode === 'adv') {
          const r1 = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          const r2 = arr[1] ?? (Math.floor(Math.random() * 20) + 1);
          picked = Math.max(r1, r2);
          rollText = `2d20 [${r1}, ${r2}]`;
        } else if (advMode === 'dis') {
          const r1 = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          const r2 = arr[1] ?? (Math.floor(Math.random() * 20) + 1);
          picked = Math.min(r1, r2);
          rollText = `2d20 [${r1}, ${r2}]`;
        } else {
          picked = arr[0] ?? (Math.floor(Math.random() * 20) + 1);
          rollText = `${picked}`;
        }
        const total = picked + casterConMod;
        const countered = total < dc;
        setRollingId(null);

        if (countered && prompt.caster?.id) {
          emitVttVfx({ kind: 'shield', targetId: prompt.caster.id, color: '#c084fc' });
        }

        onSendLogEntry?.({
          id: `cs24_${Date.now()}`,
          kind: 'chat',
          name: cand.creature.name || 'DM',
          text: `🛡️ **Contrahechizo 2024 (${slot.label})**: ${cand.creature.name} fuerza salvación de CON (CD ${dc}) a ${prompt.caster?.name || 'lanzador'}: ${rollText}${casterConStr} = **${total}** → ${countered ? `**¡ANULA ${prompt.spellName}!** (conserva ranura).` : `**RESISTIDO** (${prompt.spellName} se lanza).`}`,
          ts: Date.now(),
        });

        setRollFeedback({
          countered,
          text: countered
            ? `¡Éxito! Salv. CON ${rollText}${casterConStr} = ${total} vs CD ${dc}. ${prompt.spellName} se disipa (el lanzador conserva su ranura).`
            : `Resistido. Salv. CON ${rollText}${casterConStr} = ${total} vs CD ${dc}. ${prompt.spellName} continúa.`,
        });
      },
      null,
      { force: true, skipLog: true }
    );
  };

  const handleRequestCounterspellSave2024 = (cand) => {
    if (!onSendLogEntry || !prompt.caster?.id) return;
    const slot = spendReactorResources(cand);
    if (!slot) return;
    const dc = Number(getSpellcastingProfile(cand.creature).dc) || 13;
    const requestId = `cs_req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const modeNote = advMode === 'adv' ? ' (con Ventaja)' : advMode === 'dis' ? ' (con Desventaja)' : '';

    onSendLogEntry({
      id: requestId,
      requestId,
      kind: 'save_request',
      name: 'DM',
      saveType: 'con',
      ability: 'con',
      abilityLabel: 'CON (Contrahechizo)',
      sourceTitle: `Contrahechizo de ${cand.creature.name} vs ${prompt.spellName}`,
      dc,
      advMode,
      allowedCreatureIds: [prompt.caster.id],
      allowedCreatureNames: [prompt.caster.name],
      text: `🛡️ **Contrahechizo 2024**: ${cand.creature.name} intenta anular **${prompt.spellName}**. ${prompt.caster.name}, realiza una **Salvación de CON**${modeNote}.`,
      ts: Date.now(),
    });
    setPendingCsReq({
      requestId,
      dc,
      reactorName: cand.creature.name,
      slotLabel: slot.label,
    });
  };

  const handleCastCounterspell2014 = (cand) => {
    const slot = spendReactorResources(cand);
    if (!slot) return;

    const incomingLv = Math.max(0, Number(prompt.spellLevel) || 0);
    if (slot.slotLevel >= incomingLv) {
      onSendLogEntry?.({
        id: `cs_ok_${Date.now()}`,
        kind: 'chat',
        name: cand.creature.name || 'DM',
        text: `🛡️ **Contrahechizo 2014 (${slot.label})**: ${cand.creature.name} anula **${prompt.spellName}** de ${prompt.caster?.name || 'lanzador'} automáticamente.`,
        ts: Date.now(),
      });
      if (prompt.caster?.id) {
        emitVttVfx({ kind: 'shield', targetId: prompt.caster.id, color: '#c084fc' });
        window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
          detail: { creatureId: prompt.caster.id, text: 'CONTRAHECHIZADO', tone: 'reaction' },
        }));
      }
      prompt.onCountered?.();
      onClose?.();
      return;
    }

    const dc = 10 + incomingLv;
    const prof = getSpellcastingProfile(cand.creature);
    const exhPen = getExhaustionPenalty(cand.creature);
    const mod = (Number(prof.mod) || 0) - exhPen;
    const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
    setRollingId(cand.creature.id);

    rollDice(
      '1d20',
      `Contrahechizo 2014: ${cand.creature.name} (CD ${dc})`,
      (_total, rolls) => {
        const d20 = Array.isArray(rolls) && typeof rolls[0] === 'number'
          ? rolls[0]
          : (Math.floor(Math.random() * 20) + 1);
        const total = d20 + mod;
        const ok = total >= dc;
        setRollingId(null);

        onSendLogEntry?.({
          id: `cs_chk_${Date.now()}`,
          kind: 'chat',
          name: cand.creature.name || 'DM',
          text: `🛡️ **Contrahechizo 2014 (${slot.label})**: ${cand.creature.name} tira ${d20}${modStr}=${total} vs CD ${dc} → ${ok ? `**¡ANULA ${prompt.spellName}!**` : `**FALLO** (${prompt.spellName} se lanza).`}`,
          ts: Date.now(),
        });

        setRollFeedback({
          countered: ok,
          text: ok
            ? `¡Éxito (${d20}${modStr} = ${total} vs CD ${dc})! ${prompt.spellName} ha sido anulado.`
            : `Fallo (${d20}${modStr} = ${total} vs CD ${dc}). ${prompt.spellName} continúa.`,
        });
      },
      null,
      { force: true, skipLog: true }
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Reacción disponible"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#181009] border-2 border-[#c084fc]/80 shadow-[0_0_32px_rgba(192,132,252,0.35)] flex flex-col overflow-hidden text-[#f2e0b6]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#3b1259] via-[#261233] to-[#1f130a] border-b border-[#c084fc]/45 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-fill ph-sparkle text-lg text-[#e879f9] animate-pulse flex-shrink-0"></i>
            <div className="min-w-0">
              <div className="text-[9.5px] uppercase tracking-widest font-extrabold text-[#e9d5ff]">
                Reacción Disponible
              </div>
              <h2 className="font-cinzel font-bold text-sm text-[#f5d07a] truncate">
                {isOa ? 'Ataque de Oportunidad' : 'Contrahechizo (Counterspell)'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isCs && !rollFeedback) prompt.onAllowSpell?.();
              onClose?.();
            }}
            className="w-7 h-7 rounded-lg bg-[#2a1d13] hover:bg-[#3d2a1b] border border-[#8b6914]/45 text-[#e8d4a8] flex items-center justify-center"
            title="Ignorar (Esc)"
          >
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 space-y-2.5">
          <div className="text-xs text-[#e8d4a8] bg-[#120b07] border border-[#8b6914]/35 rounded-xl px-3 py-2 leading-relaxed">
            {isOa ? (
              <>
                <strong className="text-[#f5d07a]">{prompt.mover?.name}</strong> está saliendo del alcance cuerpo a cuerpo sin <em>Destrabarse</em>. ¿Deseas usar una <strong>Reacción</strong>?
              </>
            ) : (
              <>
                <strong className="text-[#f5d07a]">{prompt.caster?.name || 'Un lanzador'}</strong> está conjurando{' '}
                <strong className="text-[#e9d5ff]">{prompt.spellName}</strong>
                {Number(prompt.spellLevel) > 0 ? ` (Nv.${prompt.spellLevel})` : ' (Truco)'}. ¿Usar <strong>Contrahechizo</strong>?
              </>
            )}
          </div>

          {isCs && !rollFeedback && !pendingCsReq && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex rounded-lg bg-[#120b07] border border-[#c084fc]/35 p-0.5">
                  <button
                    type="button"
                    onClick={() => setCsRuleset('2024')}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                      csRuleset === '2024'
                        ? 'bg-[#9333ea] text-white'
                        : 'text-[#d8b4fe] hover:text-white'
                    }`}
                  >
                    D&amp;D 2024 (Salv. CON)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCsRuleset('2014')}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                      csRuleset === '2014'
                        ? 'bg-[#8b6914] text-[#f2e0b6]'
                        : 'text-[#c9a96e] hover:text-white'
                    }`}
                  >
                    2014 (Clásico)
                  </button>
                </div>

                {csRuleset === '2024' && (
                  <div className="inline-flex rounded-lg bg-[#120b07] border border-[#8b6914]/40 p-0.5">
                    {[
                      { id: 'dis', label: 'Desv.' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'adv', label: 'Ventaja' },
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAdvMode(opt.id)}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold transition-colors ${
                          advMode === opt.id
                            ? opt.id === 'adv'
                              ? 'bg-[#15803d] text-white'
                              : opt.id === 'dis'
                                ? 'bg-[#7f1d1d] text-white'
                                : 'bg-[#d4a84b] text-[#1a0e05]'
                            : 'text-[#c9a96e]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {csRuleset === '2024' && (
                <div className="text-[10.5px] text-[#d8b4fe] bg-[#2a143a]/60 border border-[#c084fc]/30 rounded-lg px-2.5 py-1.5 leading-snug">
                  El lanzador objetivo hace una Salvación de CON ({casterConStr}
                  {casterConInfo?.exhaustionPenalty > 0 ? `, incluye -${casterConInfo.exhaustionPenalty} Agot.` : ''}) contra la CD de conjuros del reaccionante. Si falla, el conjuro se disipa (y el lanzador conserva su ranura).
                </div>
              )}
            </div>
          )}

          {pendingCsReq && !rollFeedback ? (
            <div className="rounded-xl p-3 text-center text-xs font-bold border bg-[#1e1b4b]/80 border-[#818cf8]/60 text-[#e0e7ff] flex items-center justify-center gap-2">
              <i className="ph-bold ph-spinner animate-spin text-sm"></i>
              <span>Esperando Salvación de CON de {prompt.caster?.name || 'PJ'} (CD {pendingCsReq.dc})...</span>
            </div>
          ) : rollFeedback ? (
            <div
              className={`rounded-xl p-3 text-center text-xs font-extrabold border ${
                rollFeedback.countered
                  ? 'bg-[#14532d]/75 border-[#4ade80]/65 text-[#dcfce7]'
                  : 'bg-[#7f1d1d]/75 border-[#f87171]/65 text-[#fecaca]'
              }`}
            >
              {rollFeedback.text}
            </div>
          ) : (
            <div className="space-y-2">
              {(prompt.candidates || []).map(cand => {
                const c = cand.creature;
                const reactorDc = Number(getSpellcastingProfile(c).dc) || 13;
                return (
                  <div
                    key={c.id}
                    className="rounded-xl border border-[#c084fc]/45 bg-[#22142b]/80 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {c.token ? (
                          <TokenAvatar
                            token={c.token}
                            tokenFrame={c.tokenFrame}
                            tokenMode={c.tokenMode}
                            creatureType={c.type}
                            name={c.name}
                            size="sm"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-[#3b1259] border border-[#c084fc]/60 flex items-center justify-center text-[10px] font-bold text-[#f3e8ff]">
                            {(c.name || '?').slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{c.name}</div>
                          {isOa && (
                            <div className="text-[10px] text-[#c9a96e] truncate">
                              Arma: {cand.weapon?.name || 'Ataque cuerpo a cuerpo'}
                            </div>
                          )}
                          {isCs && csRuleset === '2024' && (
                            <div className="text-[10px] text-[#d8b4fe] font-mono">
                              CD de conjuros: {reactorDc}
                            </div>
                          )}
                        </div>
                      </div>

                      {isOa && (
                        <button
                          type="button"
                          onClick={() => {
                            onSpendReaction?.(c.id);
                            onTriggerOpportunityAttack?.(c, cand.weapon, prompt.mover);
                            onClose?.();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#7a1c1c] to-[#b91c1c] hover:brightness-110 border border-[#f87171]/60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow flex-shrink-0"
                        >
                          <i className="ph-bold ph-sword text-xs"></i>
                          <span>Atacar</span>
                        </button>
                      )}

                      {isCs && (
                        <button
                          type="button"
                          disabled={rollingId !== null}
                          onClick={() => (csRuleset === '2024' ? handleCastCounterspell2024(cand) : handleCastCounterspell2014(cand))}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#6b21a8] to-[#9333ea] hover:brightness-110 disabled:opacity-45 border border-[#e879f9]/60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow flex-shrink-0"
                        >
                          <i className={`ph-bold ${rollingId === c.id ? 'ph-spinner animate-spin' : 'ph-shield-slash'} text-xs`}></i>
                          <span>{csRuleset === '2024' ? `Anular (CD ${reactorDc})` : 'Anular'}</span>
                        </button>
                      )}
                    </div>

                    {isCs && csRuleset === '2024' && prompt.caster?.type === 'player' && onSendLogEntry && (
                      <div className="pl-9">
                        <button
                          type="button"
                          disabled={rollingId !== null}
                          onClick={() => handleRequestCounterspellSave2024(cand)}
                          className="px-2.5 py-1 rounded-lg bg-[#b45309] hover:bg-[#d97706] disabled:opacity-45 border border-[#fbbf24]/55 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
                          <span>Pedir Salv. CON al PJ</span>
                        </button>
                      </div>
                    )}

                    {isCs && Array.isArray(cand.slots) && cand.slots.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap pl-9">
                        <span className="text-[9.5px] text-[#c9a96e] mr-1">Ranura:</span>
                        {cand.slots.map(sl => {
                          const active = (selectedSlotByReactor[c.id] || cand.slots[0].key) === sl.key;
                          const autoOk = csRuleset === '2014' && sl.slotLevel >= (Number(prompt.spellLevel) || 0);
                          return (
                            <button
                              key={sl.key}
                              type="button"
                              onClick={() => setSelectedSlotByReactor(prev => ({ ...prev, [c.id]: sl.key }))}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border transition-colors ${
                                active
                                  ? 'bg-[#c084fc] text-[#1a0826] border-[#f3e8ff]'
                                  : 'bg-[#140d07] text-[#e9d5ff] border-[#c084fc]/40 hover:border-[#c084fc]'
                              }`}
                            >
                              {sl.label} ({sl.current}/{sl.max}){autoOk ? ' ✓' : ''}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-end gap-2">
          {rollFeedback ? (
            <button
              type="button"
              onClick={() => {
                if (rollFeedback.countered) {
                  if (prompt.caster?.id) {
                    window.dispatchEvent(new CustomEvent('dnd-vtt-float-text', {
                      detail: { creatureId: prompt.caster.id, text: 'CONTRAHECHIZADO', tone: 'reaction' },
                    }));
                  }
                  prompt.onCountered?.();
                } else prompt.onAllowSpell?.();
                onClose?.();
              }}
              className="px-4 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5be62] text-[#1a0e05] text-xs font-extrabold"
            >
              Continuar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isCs) prompt.onAllowSpell?.();
                onClose?.();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#2a1c10] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#d8c39e] text-xs font-bold"
            >
              {isOa ? 'Ignorar (No usar)' : 'Dejar pasar'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

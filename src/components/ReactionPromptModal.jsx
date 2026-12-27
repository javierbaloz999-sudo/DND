import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { emitVttVfx } from './vtt/VttEffectsOverlay.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { WARLOCK_SLOTS } from '../constants/index.js';
import { getSpellcastingProfile } from '../utils/spellMath.js';
import { hasConfiguredSpellSlots } from '../utils/vttWeaponAttack.js';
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
 */
export default function ReactionPromptModal({
  prompt,
  // Opportunity Attack: { kind: 'opportunity_attack', mover, candidates: [{ creature, weapon }] }
  // Counterspell: { kind: 'counterspell', caster, spellName, spellLevel, candidates: [{ creature, slots }], onAllowSpell, onCountered }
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
  const [rollingId, setRollingId] = useState(null);
  const [rollFeedback, setRollFeedback] = useState(null); // { text, countered }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (prompt?.kind === 'counterspell' && !rollFeedback) {
          prompt.onAllowSpell?.();
        }
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prompt, rollFeedback, onClose]);

  if (!prompt) return null;

  const isOa = prompt.kind === 'opportunity_attack';
  const isCs = prompt.kind === 'counterspell';

  const handleCastCounterspell = (cand) => {
    const chosenKey = selectedSlotByReactor[cand.creature.id] || cand.slots?.[0]?.key;
    const slot = cand.slots?.find(s => s.key === chosenKey) || cand.slots?.[0];
    if (!slot) return;

    // Spend Counterspell slot + Reaction
    if (!slot.freeNpc) {
      onUpdateClassResource?.(cand.creature.id, slot.key, Math.max(0, slot.current - 1));
    }
    onSpendReaction?.(cand.creature.id);

    const incomingLv = Math.max(0, Number(prompt.spellLevel) || 0);
    if (slot.slotLevel >= incomingLv) {
      // Automatic counter!
      onSendLogEntry?.({
        id: `cs_ok_${Date.now()}`,
        kind: 'chat',
        name: cand.creature.name || 'DM',
        text: `🛡️ **Contrahechizo (${slot.label})**: ${cand.creature.name} anula **${prompt.spellName}** de ${prompt.caster?.name || 'lanzador'} automáticamente.`,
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

    // Higher-level incoming spell: roll ability check (1d20 + spellMod) vs DC (10 + spellLevel)
    const dc = 10 + incomingLv;
    const prof = getSpellcastingProfile(cand.creature);
    const mod = Number(prof.mod) || 0;
    const modStr = mod >= 0 ? `+${mod}` : `${mod}`;
    setRollingId(cand.creature.id);

    rollDice(
      '1d20',
      `Contrahechizo · ${cand.creature.name} (CD ${dc})`,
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
          text: `🛡️ **Contrahechizo (${slot.label})**: ${cand.creature.name} tira ${d20}${modStr}=${total} vs CD ${dc} → ${ok ? `**¡ANULA ${prompt.spellName}!**` : `**FALLO** (${prompt.spellName} se lanza).`}`,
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

          {rollFeedback ? (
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
                          onClick={() => handleCastCounterspell(cand)}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#6b21a8] to-[#9333ea] hover:brightness-110 disabled:opacity-45 border border-[#e879f9]/60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow flex-shrink-0"
                        >
                          <i className={`ph-bold ${rollingId === c.id ? 'ph-spinner animate-spin' : 'ph-shield-slash'} text-xs`}></i>
                          <span>Anular</span>
                        </button>
                      )}
                    </div>

                    {isCs && Array.isArray(cand.slots) && cand.slots.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap pl-9">
                        <span className="text-[9.5px] text-[#c9a96e] mr-1">Ranura:</span>
                        {cand.slots.map(sl => {
                          const active = (selectedSlotByReactor[c.id] || cand.slots[0].key) === sl.key;
                          const autoOk = sl.slotLevel >= (Number(prompt.spellLevel) || 0);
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

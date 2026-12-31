import { useState } from 'react';

/**
 * Displays the active scene's structured Tactical Encounter Plan created from
 * Taller de Encuentros Tacticos (combat type like Ambush, clocks, Initiative 20
 * hazards, tactical themes, and 1-click live map actions).
 */
export default function TacticalPlanBanner({
  plan,
  ambushStats = null, // { totalEnemies, hiddenEnemies }
  unplacedEnemyCount = 0,
  hasMap = false,
  onPlaceHiddenEnemies = null,
  onToggleHideEnemies = null,
  onRevealAllEnemies = null,
  onUpdatePlan = null,
  onClearPlan = null,
  onOpenWorkshop = null,
  onSendLogEntry = null,
}) {
  const [expanded, setExpanded] = useState(false);

  if (!plan || (!plan.combatType && !(plan.clocks || []).length && !(plan.init20Events || []).length && !(plan.themes || []).length)) {
    return null;
  }

  const ct = plan.combatType || null;
  const clocks = Array.isArray(plan.clocks) ? plan.clocks : [];
  const init20Events = Array.isArray(plan.init20Events) ? plan.init20Events : [];
  const themes = Array.isArray(plan.themes) ? plan.themes : [];
  const scaling = plan.scaling || null;
  const isAmbush = ct?.id === 'ambush';

  const handleStepClock = (clockId, targetValue) => {
    if (!onUpdatePlan) return;
    const nextClocks = clocks.map(clk => {
      if (clk.id !== clockId) return clk;
      const nextVal = clk.value === targetValue ? targetValue - 1 : targetValue;
      return { ...clk, value: Math.max(0, Math.min(clk.max || 4, nextVal)) };
    });
    onUpdatePlan({ ...plan, clocks: nextClocks });
  };

  return (
    <div className="rounded-xl border-2 border-[#d4a84b]/65 bg-[#1c130b] text-[#f2e0b6] shadow-md overflow-hidden">
      {/* Compact Header */}
      <div className="px-3 py-2 bg-[#2a1c10] border-b border-[#8b6914]/40 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="text-[#f2d08b] hover:text-white flex items-center gap-1.5 font-cinzel font-bold text-xs"
          >
            <i className={`ph-bold ${expanded ? 'ph-caret-down' : 'ph-caret-right'} text-[11px]`} />
            {ct ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold border"
                style={{
                  borderColor: `${ct.color || '#d4a84b'}80`,
                  backgroundColor: `${ct.color || '#d4a84b'}22`,
                  color: '#fef3c7',
                }}
              >
                <i className={`ph-bold ${ct.icon || 'ph-lightning'}`} style={{ color: ct.color || '#d4a84b' }} />
                {ct.label}
              </span>
            ) : (
              <span>Plan Táctico</span>
            )}
          </button>

          {scaling && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#140e08] border border-[#8b6914]/40 text-[#c9a96e]">
              Niv. {plan.partyLevel || 3} · CD {scaling.dc} · {scaling.hit} · {scaling.medium}
            </span>
          )}

          {clocks.length > 0 && (
            <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#3d2512] text-[#fde68a] font-bold">
              {clocks.length} reloj{clocks.length === 1 ? '' : 'es'}
            </span>
          )}
          {init20Events.length > 0 && (
            <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#7a1c1c]/60 text-[#fecaca] font-bold">
              {init20Events.length} Inic. 20
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {onOpenWorkshop && (
            <button
              type="button"
              onClick={onOpenWorkshop}
              className="px-2 py-1 rounded-md text-[10px] font-bold bg-[#3d2512] hover:bg-[#523218] text-[#f2d08b] border border-[#d4a84b]/50 inline-flex items-center gap-1"
            >
              <i className="ph-bold ph-lightning text-[10px]" />
              Editar Taller
            </button>
          )}
          {onClearPlan && (
            <button
              type="button"
              onClick={onClearPlan}
              className="p-1 rounded-md text-[#a68c64] hover:text-[#fca5a5] hover:bg-[#7a1c1c]/30"
              title="Quitar plan táctico de este bloque"
            >
              <i className="ph-bold ph-x text-xs" />
            </button>
          )}
        </div>
      </div>

      {/* Live Ambush Bar (always visible when combat type is Emboscada) */}
      {isAmbush && (
        <div className="px-3 py-2 bg-[#0c2438]/90 border-b border-[#38bdf8]/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-[#e0f2fe]">
            <i className="ph-bold ph-eye-slash text-[#38bdf8] text-sm flex-shrink-0" />
            <span>
              <strong>Emboscada activa:</strong>{' '}
              {hasMap && ambushStats ? (
                <>
                  <strong>{ambushStats.hiddenEnemies}</strong>/{ambushStats.totalEnemies} enemigos ocultos en mapa
                </>
              ) : (
                'Asigna un plano y ubica enemigos para ocultarlos automaticamente.'
              )}
            </span>
          </div>
          {hasMap && ((ambushStats && ambushStats.totalEnemies > 0) || unplacedEnemyCount > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {unplacedEnemyCount > 0 && onPlaceHiddenEnemies && (
                <button
                  type="button"
                  onClick={onPlaceHiddenEnemies}
                  className="px-2 py-1 rounded-md text-[10px] font-bold bg-[#0c4a6e] hover:bg-[#075985] text-[#e0f2fe] border border-[#38bdf8]/65 inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-map-pin-plus" />
                  Ubicar ocultos ({unplacedEnemyCount})
                </button>
              )}
              {onToggleHideEnemies && ambushStats && ambushStats.totalEnemies > 0 && (
                <button
                  type="button"
                  onClick={onToggleHideEnemies}
                  className="px-2 py-1 rounded-md text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#1e4a8a] text-[#e0f2fe] border border-[#38bdf8]/60 inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-eye-slash" />
                  Ocultar enemigos
                </button>
              )}
              {onRevealAllEnemies && ambushStats && ambushStats.hiddenEnemies > 0 && (
                <button
                  type="button"
                  onClick={onRevealAllEnemies}
                  className="px-2 py-1 rounded-md text-[10px] font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#dcfce7] border border-[#4ade80]/55 inline-flex items-center gap-1"
                >
                  <i className="ph-bold ph-eye" />
                  Revelar todos
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {expanded && (
        <div className="p-3 space-y-2.5 text-xs">
          {/* Combat Type Objective & Tip */}
          {ct && (ct.objective || ct.tacticTip) && (
            <div className="rounded-lg bg-[#140e08] border border-[#8b6914]/35 p-2.5 space-y-1">
              {ct.objective && (
                <div className="text-[11px] text-[#f3e5c0]">
                  <strong className="text-[#fde68a]">Objetivo:</strong> {ct.objective}
                </div>
              )}
              {ct.tacticTip && (
                <div className="text-[10.5px] text-[#c9a96e]">
                  <strong className="text-[#d4a84b]">Consejo DM:</strong> {ct.tacticTip}
                </div>
              )}
            </div>
          )}

          {/* Interactive Clocks / Phases */}
          {clocks.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#fbbf24] flex items-center gap-1">
                <i className="ph-bold ph-timer" />
                Relojes y Fases
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {clocks.map(clk => {
                  const max = Math.max(1, Number(clk.max) || 4);
                  const val = Math.max(0, Math.min(max, Number(clk.value) || 0));
                  const done = val >= max;
                  return (
                    <div
                      key={clk.id}
                      className={`rounded-lg p-2 border flex flex-col gap-1.5 ${
                        done
                          ? 'bg-[#450a0a]/65 border-[#ef4444]/70'
                          : 'bg-[#140e08] border-[#8b6914]/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold text-[#f2e0b6] truncate">
                          {clk.label}
                        </span>
                        <span className={`text-[10px] font-mono font-bold ${done ? 'text-[#fca5a5]' : 'text-[#fde68a]'}`}>
                          {val}/{max}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: max }, (_, idx) => {
                          const seg = idx + 1;
                          const filled = seg <= val;
                          return (
                            <button
                              key={seg}
                              type="button"
                              onClick={() => handleStepClock(clk.id, seg)}
                              className={`flex-1 h-2.5 rounded-sm border transition-colors ${
                                filled
                                  ? done
                                    ? 'bg-[#ef4444] border-[#fca5a5]'
                                    : 'bg-[#d4a84b] border-[#fde68a]'
                                  : 'bg-[#2a1c10] border-[#8b6914]/40 hover:border-[#d4a84b]'
                              }`}
                              title={`Marcar ${seg}/${max}`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Initiative 20 Events */}
          {init20Events.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#fca5a5] flex items-center gap-1">
                <i className="ph-bold ph-warning-octagon" />
                Eventos en Iniciativa 20
              </div>
              <div className="space-y-1.5">
                {init20Events.map(ev => (
                  <div
                    key={ev.id}
                    className="rounded-lg bg-[#231210] border border-[#9b1c1c]/45 p-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] font-bold text-[#fecaca] flex items-center gap-1.5">
                        <i className={`ph-bold ${ev.icon || 'ph-fire'}`} style={{ color: ev.color || '#ef4444' }} />
                        <span className="truncate">{ev.label}</span>
                      </div>
                      {ev.rule && <p className="text-[10.5px] text-[#e8d9be] leading-snug">{ev.rule}</p>}
                      {ev.escalation && <p className="text-[10px] text-[#fca5a5]/85 italic">{ev.escalation}</p>}
                    </div>
                    {onSendLogEntry && (
                      <button
                        type="button"
                        onClick={() => {
                          onSendLogEntry({
                            id: `init20_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                            kind: 'chat',
                            name: 'DM',
                            text: `[Iniciativa 20] **${ev.label}**: ${ev.rule || ''}`,
                            ts: Date.now(),
                          });
                        }}
                        className="px-2 py-1 rounded bg-[#7a1c1c] hover:bg-[#991b1b] text-[#fee2e2] text-[9.5px] font-bold flex-shrink-0"
                        title="Publicar este evento en el Game Log"
                      >
                        Al Log
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tactical Themes */}
          {themes.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9.5px] uppercase tracking-wider font-bold text-[#93c5fd] flex items-center gap-1">
                <i className="ph-bold ph-strategy" />
                Temas Tácticos ({themes.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {themes.map(th => (
                  <div
                    key={th.id}
                    className="rounded-lg bg-[#140e08] border border-[#8b6914]/30 p-2 space-y-0.5"
                  >
                    <div className="text-[10.5px] font-bold flex items-center gap-1.5" style={{ color: th.color || '#fde68a' }}>
                      <i className={`ph-bold ${th.icon || 'ph-sparkle'}`} />
                      <span className="truncate">{th.label}</span>
                    </div>
                    {th.howToRun && <p className="text-[10px] text-[#e8d9be] leading-snug">{th.howToRun}</p>}
                    {th.counterplay && (
                      <p className="text-[9.5px] text-[#86efac] leading-snug">
                        <strong>Contrajuego:</strong> {th.counterplay}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

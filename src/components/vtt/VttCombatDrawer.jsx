import { CONDITIONS, PROF_BONUS } from '../../constants/index.js';
import { formatDistances } from '../../utils/distanceUnits.js';
import { ConditionIcon } from '../RpgStatusIcons.jsx';
import ExpandableDetails from '../ExpandableDetails.jsx';
import HealthOrb from '../HealthOrb.jsx';
import TokenAvatar from '../TokenAvatar.jsx';

export default function VttCombatDrawer({
  drawerCreature,
  combatActions,
  creatures,
  activeCreatureId,
  activeGroupId,
  distanceUnit,
  drawerHpInput,
  setDrawerHpInput,
  applyDrawerHp,
  drawerTab,
  setDrawerTab,
  drawerTabs,
  saveStats,
  rollDice,
  playerPreview,
  previewPlayerId,
  playerCreatures,
  typeRing,
  getInitials,
  onClose,
}) {
  if (!drawerCreature || !combatActions) return null;

  const isDrawerTurn = drawerCreature.id === activeCreatureId || (Boolean(activeGroupId) && drawerCreature.groupId === activeGroupId);
  const isDrawerDead = (drawerCreature.currentHp ?? 1) <= 0;
  const cardClass = isDrawerTurn
    ? `card-active-${drawerCreature.type || 'neutral'}`
    : `card-${drawerCreature.type || 'neutral'}`;
  const drawerPb = drawerCreature.profBonus !== undefined && drawerCreature.profBonus !== ''
    ? (parseInt(drawerCreature.profBonus, 10) || 2)
    : (PROF_BONUS[Math.max(1, Math.min(20, parseInt(drawerCreature.characterLevel, 10) || 1)) - 1] ?? 2);
  const wisScore = parseInt(drawerCreature.stats?.wis, 10);
  const wisMod = Number.isNaN(wisScore) ? null : Math.floor((wisScore - 10) / 2);
  const percProf = drawerCreature.skillProfs?.percepcion ?? drawerCreature.skillProfs?.perception;
  const passivePerc = wisMod === null
    ? null
    : 10 + wisMod + (percProf === 'expertise' ? drawerPb * 2 : percProf ? drawerPb : 0);
  const speedText = formatDistances(`${drawerCreature.speed ?? 30} ft`, distanceUnit);
  const hpPct = Math.max(0, Math.min(100, ((drawerCreature.currentHp || 0) / Math.max(drawerCreature.maxHp || 1, 1)) * 100));
  const hpBarCls = hpPct > 60 ? 'hp-high' : hpPct > 30 ? 'hp-mid' : hpPct > 10 ? 'hp-low' : 'hp-crit';

  return (
    <aside
      data-vtt-no-zoom="true"
      onPointerDown={e => e.stopPropagation()}
      className="vtt-combat-drawer w-[390px] max-w-[94vw] flex-shrink-0 bg-[#f2e8d5] text-[#2c1a0e] border-r-2 border-[#8b6914]/60 flex flex-col overflow-hidden shadow-2xl z-30 select-text"
    >
      {/* Rich Drawer Header with card-{type} gradient, HealthOrb, chips, saves & conditions */}
      <div className={`vtt-drawer-header ${cardClass} p-3 border-b border-[#8b6914]/45 space-y-2.5`}>
        {/* Row 1: TokenAvatar + Name/Class + HealthOrb + Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {drawerCreature.token ? (
              <TokenAvatar
                token={drawerCreature.token}
                tokenFrame={drawerCreature.tokenFrame || 'auto'}
                tokenMode={drawerCreature.tokenMode || 'circle'}
                creatureType={drawerCreature.type}
                name={drawerCreature.name}
                size="sm"
                isDead={isDrawerDead}
              />
            ) : (() => {
              const st = typeRing[drawerCreature.type] || typeRing.neutral;
              return (
                <div
                  className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center flex-shrink-0 shadow"
                  style={{ border: `2px solid ${st.border}`, backgroundColor: st.bg }}
                >
                  <span className="text-[10px] font-cinzel font-black" style={{ color: st.text }}>
                    {getInitials(drawerCreature.name)}
                  </span>
                </div>
              );
            })()}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-cinzel font-bold text-sm text-[#2c1a0e] truncate leading-tight">
                  {drawerCreature.name}
                </span>
                {isDrawerTurn && (
                  <span className="text-[8.5px] font-black px-1.5 py-px rounded bg-[#d4a84b] text-[#1a0e05] flex-shrink-0">
                    TURNO
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#6b4c2a] truncate">
                {drawerCreature.characterClass
                  ? `${drawerCreature.characterClass}${drawerCreature.characterLevel ? ` Nv.${drawerCreature.characterLevel}` : ''}`
                  : (typeRing[drawerCreature.type]?.label || 'Criatura')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <div className="flex items-center gap-1.5">
              <HealthOrb
                currentHp={drawerCreature.currentHp ?? 0}
                maxHp={drawerCreature.maxHp ?? 0}
                tempHp={drawerCreature.tempHp || 0}
                size="md"
                isTurn={isDrawerTurn}
              />
              <div className="leading-none">
                <div className="font-mono font-black text-xs text-[#2c1a0e]">
                  {drawerCreature.currentHp ?? 0}
                  <span className="text-[10px] font-bold text-[#8a6d50]">/{drawerCreature.maxHp ?? 0}</span>
                </div>
                {(drawerCreature.tempHp || 0) > 0 && (
                  <div className="font-mono text-[9.5px] font-bold text-[#1a3a6b]">
                    +{drawerCreature.tempHp} temp
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              title="Cerrar panel de combate (Esc)"
              className="p-1 rounded-lg text-[#5c3317] hover:bg-[#d8c290] transition-colors"
            >
              <i className="ph-bold ph-x text-sm"></i>
            </button>
          </div>
        </div>

        {/* Slim HP Bar with visible empty track */}
        <div className="vtt-drawer-hp-track h-2 w-full rounded-full bg-[#2c1a0e]/20 overflow-hidden">
          <div className={`hp-bar-fill ${hpBarCls} h-full rounded-full transition-all duration-300`} style={{ width: `${hpPct}%` }} />
        </div>

        {/* Row 2: Tactical chips (CA, Speed, PP) + Quick Damage / Heal */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Clase de Armadura">
            <i className="ph-bold ph-shield text-xs text-[#6b4c2a]"></i>
            <span className="font-mono">{drawerCreature.ac || '—'}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Velocidad de movimiento">
            <i className="ph-bold ph-person-simple-run text-xs text-[#6b4c2a]"></i>
            <span className="font-mono">{speedText}</span>
          </span>
          {passivePerc !== null && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-[#faf4e8]/90 text-[#5c3317] px-2 py-0.5 rounded-lg border border-[#8b6914]/35" title="Percepción Pasiva">
              <i className="ph-bold ph-eye text-xs text-[#8b6914]"></i>
              <span className="font-mono">{passivePerc}</span>
            </span>
          )}
          <div className="flex items-center gap-1 ml-auto">
            <input
              type="number"
              min="1"
              placeholder="PG"
              value={drawerHpInput}
              onChange={e => setDrawerHpInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') applyDrawerHp(true); }}
              className="w-14 text-center bg-white border border-[#8b6914]/45 rounded-lg px-1.5 py-0.5 text-xs font-mono font-bold text-[#2c1a0e] focus:outline-none focus:border-[#7a1c1c]"
            />
            <button
              type="button"
              onClick={() => applyDrawerHp(true)}
              disabled={!drawerHpInput}
              title="Aplicar daño"
              className="inline-flex items-center gap-0.5 py-0.5 px-2 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
            >
              <i className="ph-bold ph-sword text-[11px]"></i>
              <span>−</span>
            </button>
            <button
              type="button"
              onClick={() => applyDrawerHp(false)}
              disabled={!drawerHpInput}
              title="Aplicar curación"
              className="inline-flex items-center gap-0.5 py-0.5 px-2 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] text-white text-[10.5px] font-bold disabled:opacity-35 transition-colors"
            >
              <i className="ph-bold ph-heart text-[11px]"></i>
              <span>+</span>
            </button>
          </div>
        </div>

        {/* Row 3: Ultra-compact 1-line Saving Throws strip (1-click d20 save roll!) */}
        <div className="grid grid-cols-6 gap-1">
          {saveStats.map(({ key, label }) => {
            const score = parseInt(drawerCreature.stats?.[key], 10);
            const hasScore = !Number.isNaN(score);
            const mod = hasScore ? Math.floor((score - 10) / 2) : null;
            const isProf = Boolean(drawerCreature.savingThrowProfs?.[key]);
            const saveVal = mod !== null ? (isProf ? mod + drawerPb : mod) : null;
            const saveStr = saveVal === null ? '—' : (saveVal >= 0 ? `+${saveVal}` : `${saveVal}`);
            return (
              <button
                key={key}
                type="button"
                disabled={saveVal === null}
                onClick={() => {
                  if (saveVal === null) return;
                  const notation = saveVal >= 0 ? `1d20+${saveVal}` : `1d20${saveVal}`;
                  rollDice(notation, `Salvación ${label} — ${drawerCreature.name}`);
                }}
                title={
                  hasScore
                    ? `Tirar Salvación de ${label} (${saveStr}) · ${label} ${score}${isProf ? ` · Competente (+${drawerPb})` : ''}`
                    : `${label} sin puntuar`
                }
                className={`py-0.5 px-1 rounded border text-center leading-tight transition-colors active:scale-95 disabled:opacity-45 ${
                  isProf
                    ? 'bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 border-[#1a3a6b]/45 text-[#1a3a6b]'
                    : 'bg-[#faf4e8]/80 hover:bg-[#e8d4a8] border-[#8b6914]/30 text-[#5c3317]'
                }`}
              >
                <div className="text-[8px] font-bold uppercase tracking-tight opacity-80">{label}</div>
                <div className="text-[10.5px] font-mono font-black">{saveStr}</div>
              </button>
            );
          })}
        </div>

        {/* Row 4: Full Conditions strip (with timers, Exhaustion level & Concentration spell) */}
        <div className="flex items-center gap-1 flex-wrap">
          {(drawerCreature.conditions || []).filter(c => c !== 'Concentración').map(cond => {
            const dur = drawerCreature.conditionDurations?.[cond] || 0;
            const isExh = cond === 'Agotado';
            const exhLv = Math.max(1, Math.min(6, Number(drawerCreature.exhaustionLevel) || 1));
            return (
              <div
                key={cond}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#7a3c10]/12 text-[#7a3c10] border border-[#7a3c10]/35"
              >
                <ConditionIcon condition={cond} size={11} />
                <span>{cond}</span>
                {isExh && (
                  <button
                    type="button"
                    onClick={() => combatActions.onUpdate?.(drawerCreature.id, { exhaustionLevel: exhLv >= 6 ? 1 : exhLv + 1 })}
                    title={`Agotado Nivel ${exhLv} — clic para subir nivel`}
                    className="px-1 rounded bg-[#7a1c1c]/15 hover:bg-[#7a1c1c]/30 text-[#7a1c1c] font-mono text-[9.5px]"
                  >
                    Nv.{exhLv}
                  </button>
                )}
                {combatActions.onSetConditionDuration && (
                  <button
                    type="button"
                    onClick={() => combatActions.onSetConditionDuration(drawerCreature.id, cond, dur >= 10 ? 0 : dur + 1)}
                    onContextMenu={e => { e.preventDefault(); combatActions.onSetConditionDuration(drawerCreature.id, cond, 0); }}
                    title={dur > 0 ? `Expira en ${dur} turno(s) (clic: +1 · clic der.: quitar)` : 'Añadir duración en turnos'}
                    className={`px-1 rounded font-mono text-[9.5px] transition-colors ${
                      dur > 0 ? 'bg-[#3d2512] text-[#f2e0b6]' : 'text-[#8b6914] hover:bg-[#8b6914]/20'
                    }`}
                  >
                    {dur > 0 ? `${dur}t` : <i className="ph-bold ph-timer text-[9.5px]"></i>}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => combatActions.onToggleCondition?.(drawerCreature.id, cond)}
                  title={`Quitar ${cond}`}
                  className="opacity-65 hover:opacity-100 hover:text-[#7a1c1c]"
                >
                  <i className="ph-bold ph-x text-[9px]"></i>
                </button>
              </div>
            );
          })}
          {(drawerCreature.conditions || []).includes('Concentración') && (
            <button
              type="button"
              onClick={() => combatActions.onUpdate?.(drawerCreature.id, {
                conditions: (drawerCreature.conditions || []).filter(c => c !== 'Concentración'),
                concentrationSpell: '',
              })}
              title="Clic para terminar Concentración"
              className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#4a1c6b]/15 hover:bg-[#7a1c1c]/20 text-[#4a1c6b] border border-[#4a1c6b]/40 max-w-[180px]"
            >
              <i className="ph-bold ph-brain text-[10px] flex-shrink-0"></i>
              <span className="truncate">
                {drawerCreature.concentrationSpell ? `Conc.: ${drawerCreature.concentrationSpell}` : 'Concentración'}
              </span>
              <i className="ph-bold ph-x text-[8px] opacity-60 flex-shrink-0"></i>
            </button>
          )}
          {!playerPreview && (
            <select
              value=""
              onChange={e => {
                if (e.target.value) combatActions.onToggleCondition?.(drawerCreature.id, e.target.value);
              }}
              className="bg-[#faf4e8] text-[#6b4c2a] text-[10px] font-bold uppercase rounded border border-[#8b6914]/40 px-1.5 py-0.5 cursor-pointer focus:outline-none"
            >
              <option value="">+ Estado</option>
              {CONDITIONS.filter(c => !(drawerCreature.conditions || []).includes(c)).map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}

          {/* Quick Purse & Backpack buttons right next to + Estado */}
          <div className="flex items-center gap-1 ml-auto">
            {drawerCreature.type === 'player' ? (
              <>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', { detail: { creatureId: drawerCreature.id, tab: 'purse', isPlayerView: playerPreview } }))}
                  title="Abrir Monedero"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/55 text-[#f5d07a] text-[10px] font-bold transition-colors"
                >
                  <i className="ph-fill ph-coins text-[11px]"></i>
                  <span>Monedero</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('dnd-open-vtt-inventory', { detail: { creatureId: drawerCreature.id, tab: 'bag', isPlayerView: playerPreview } }))}
                  title="Abrir Mochila"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/50 text-[#f2e0b6] text-[10px] font-bold transition-colors"
                >
                  <i className="ph-fill ph-backpack text-[11px] text-[#d4a84b]"></i>
                  <span>Mochila</span>
                  {(drawerCreature.items || []).length > 0 && (
                    <span className="text-[9px] text-[#f5d07a]">({(drawerCreature.items || []).length})</span>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const simPlayerId = playerPreview ? (previewPlayerId || playerCreatures[0]?.id || null) : null;
                  window.dispatchEvent(new CustomEvent('dnd-open-merchant-shop', { detail: { creatureId: drawerCreature.id, asPlayerId: simPlayerId } }));
                }}
                title="Ver mochila / comprar objetos de este PNJ"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#c9a227]/55 text-[#f5d07a] text-[10px] font-bold transition-colors"
              >
                <i className={`ph-fill ${drawerCreature.isMerchant ? 'ph-storefront' : 'ph-backpack'} text-[11px]`}></i>
                <span>{drawerCreature.isMerchant ? 'Tienda / Mochila' : 'Mochila'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 5: Drawer tabs (General / Combate / Magia / Clase / Perfil / Diario) */}
        <div className="vtt-drawer-tabs grid grid-cols-3 gap-1 p-1 rounded-xl">
          {drawerTabs.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDrawerTab(t.id)}
              title={t.label}
              className={`vtt-drawer-tab inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[10px] font-cinzel font-bold transition-all ${
                drawerTab === t.id
                  ? 'is-active bg-[#3d2512] text-[#f2e0b6] shadow-sm'
                  : 'bg-[#faf4e8]/75 text-[#5c3317] hover:bg-[#faf4e8]'
              }`}
            >
              <i className={`ph-bold ${t.icon} text-[11px]`}></i>
              <span className="truncate">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Drawer Body: Full ExpandableDetails */}
      <div className="vtt-drawer-body flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3">
        <ExpandableDetails
          inInspector
          narrow
          isPlayerView={playerPreview}
          creature={drawerCreature}
          allCreatures={creatures}
          activeTab={drawerTab}
          onUpdate={combatActions.onUpdate}
          onToggleResistance={combatActions.onToggleResistance}
          onToggleImmunity={combatActions.onToggleImmunity}
          onToggleVulnerability={combatActions.onToggleVulnerability}
          onToggleArmorProf={combatActions.onToggleArmorProf}
          onToggleWeaponProf={combatActions.onToggleWeaponProf}
          onUpdateWeapon={combatActions.onUpdateWeapon}
          onAddWeapon={combatActions.onAddWeapon}
          onRemoveWeapon={combatActions.onRemoveWeapon}
          onAddSpell={combatActions.onAddSpell}
          onAddSpells={combatActions.onAddSpells}
          onRemoveSpell={combatActions.onRemoveSpell}
          onSetCharacterClass={combatActions.onSetCharacterClass}
          onSetCreatureLevel={combatActions.onSetCreatureLevel}
          onUpdateClassResource={combatActions.onUpdateClassResource}
          onUpdateClassResourceMax={combatActions.onUpdateClassResourceMax}
          onSyncClassResources={combatActions.onSyncClassResources}
          onCleanEmptyWeapons={combatActions.onCleanEmptyWeapons}
          onApplyRest={combatActions.onApplyRest}
          onAddItem={combatActions.onAddItem}
          onRemoveItem={combatActions.onRemoveItem}
          onUpdateItem={combatActions.onUpdateItem}
          onAddNote={combatActions.onAddNote}
          onRemoveNote={combatActions.onRemoveNote}
          onUpdateNote={combatActions.onUpdateNote}
        />
      </div>
    </aside>
  );
}

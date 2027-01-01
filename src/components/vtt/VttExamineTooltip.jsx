import { ConditionIcon } from '../RpgStatusIcons.jsx';
import { CONDITION_DESCRIPTIONS } from '../../constants/index.js';

const TIER_STYLES = {
  'Caído':      { label: 'Caído',      color: '#94a3b8', bg: 'rgba(51,65,85,0.85)' },
  'Ileso':      { label: 'Ileso',      color: '#4ade80', bg: 'rgba(20,83,45,0.85)' },
  'Magullado':  { label: 'Magullado',  color: '#86efac', bg: 'rgba(20,83,45,0.75)' },
  'Herido':     { label: 'Herido',     color: '#fde047', bg: 'rgba(113,63,18,0.85)' },
  'Malherido':  { label: 'Malherido',  color: '#fb923c', bg: 'rgba(124,45,18,0.85)' },
  'Agonizando': { label: 'Agonizando', color: '#f87171', bg: 'rgba(127,29,29,0.9)' },
};

function getNarrativeHealth(cur, max) {
  const m = Math.max(1, Number(max) || 1);
  const c = Number(cur) || 0;
  const pct = c / m;
  if (c <= 0) return TIER_STYLES['Caído'];
  if (pct >= 1) return TIER_STYLES['Ileso'];
  if (pct >= 0.75) return TIER_STYLES['Magullado'];
  if (pct >= 0.5) return TIER_STYLES['Herido'];
  if (pct >= 0.25) return TIER_STYLES['Malherido'];
  return TIER_STYLES['Agonizando'];
}

/**
 * BG3-style compact "Examinar" floating card shown when hovering a placed VTT token.
 * - DM mode: exact HP, AC, conditions, concentration, resistances/immunities/vulnerabilities.
 * - Vista PJ: narrative health state for non-PJs (no exact HP spoofing) + visible conditions.
 */
export default function VttExamineTooltip({
  creature,
  faction = null,
  pos, // { x, y } normalized 0..1
  tokenDiameter = 44,
  isPlayerView = false,
  shieldActive = false,
}) {
  if (!creature || !pos) return null;

  const hasHpNums = creature.currentHp !== undefined && creature.currentHp !== null;
  const curHp = Number(creature.currentHp ?? 0);
  const maxHp = Math.max(1, Number(creature.maxHp ?? 1));
  const tempHp = Number(creature.tempHp ?? 0);
  const hpPct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
  const showExact = (!isPlayerView || creature.type === 'player') && hasHpNums;
  const narrative = !hasHpNums && creature.healthTier
    ? (TIER_STYLES[creature.healthTier] || TIER_STYLES['Ileso'])
    : getNarrativeHealth(curHp, maxHp);

  const conds = Array.isArray(creature.conditions) ? creature.conditions.filter(Boolean) : [];
  const res = Array.isArray(creature.resistances) ? creature.resistances.filter(Boolean) : [];
  const imm = Array.isArray(creature.immunities) ? creature.immunities.filter(Boolean) : [];
  const vul = Array.isArray(creature.vulnerabilities) ? creature.vulnerabilities.filter(Boolean) : [];
  const concSpellName = (typeof creature.concentrationSpell === 'string' && creature.concentrationSpell)
    || (typeof creature.concentration === 'string' && creature.concentration)
    || '';
  const hasConc = Boolean(concSpellName || creature.concentration || conds.some(c => /concentraci/i.test(c)));

  const baseAc = Number(creature.ac) || 10;
  const effAc = baseAc + (shieldActive ? 5 : 0);

  // Flip tooltip left if token is near the right edge of the map
  const placeLeft = pos.x > 0.72;
  const offsetPx = Math.round(tokenDiameter / 2 + 12);

  return (
    <div
      className="vtt-pop-in pointer-events-none select-none absolute w-[225px] rounded-xl bg-[#130b06]/95 border border-[#d4a84b]/60 shadow-[0_14px_34px_rgba(0,0,0,0.88)] backdrop-blur-md p-2.5 text-[#f2e0b6] space-y-1.5"
      style={{
        left: `${pos.x * 100}%`,
        top: `${pos.y * 100}%`,
        transform: placeLeft
          ? `translate(calc(-100% - ${offsetPx}px), -50%)`
          : `translate(${offsetPx}px, -50%)`,
        zIndex: 64,
      }}
    >
      {/* Name + Faction + AC */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-cinzel font-bold text-xs text-[#f5d07a] truncate leading-tight">
            {creature.name}
          </div>
          <div className="flex items-center gap-1.5 text-[9.5px] text-[#a08060] mt-0.5 flex-wrap">
            {faction && (
              <span className="inline-flex items-center gap-1 font-bold text-[#d8c4a0]">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: faction.color }} />
                {faction.name}
              </span>
            )}
            {!faction && (
              <span>
                {creature.type === 'player'
                  ? (creature.characterClass || 'PJ')
                  : creature.type === 'boss'
                    ? 'Jefe'
                    : creature.type === 'neutral'
                      ? 'PNJ'
                      : 'Enemigo'}
              </span>
            )}
          </div>
        </div>

        {showExact && (
          <div
            className={`px-1.5 py-0.5 rounded-md border font-mono font-black text-[10px] flex-shrink-0 ${
              shieldActive
                ? 'bg-[#0c4a6e]/80 border-[#38bdf8] text-[#bae6fd]'
                : 'bg-[#22150a] border-[#8b6914]/55 text-[#f5d07a]'
            }`}
          >
            CA {effAc}{shieldActive ? ' ★' : ''}
          </div>
        )}
      </div>

      {/* Health (Exact for DM / Allied PJs, Narrative for enemies in Vista PJ) */}
      {showExact ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-[#c9a96e] font-bold">PV</span>
            <span className="font-black text-[#f2e0b6]">
              {curHp}/{maxHp}
              {tempHp > 0 && <span className="text-[#38bdf8] ml-1">+{tempHp}</span>}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/70 overflow-hidden">
            <div
              className="h-full transition-all"
              style={{
                width: `${hpPct}%`,
                backgroundColor:
                  hpPct <= 0 ? '#52525b' : hpPct <= 25 ? '#ef4444' : hpPct <= 50 ? '#f59e0b' : '#22c55e',
              }}
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-[#a08060] font-bold">Estado</span>
          <span
            className="px-2 py-0.5 rounded-full font-bold text-[10px] border"
            style={{
              backgroundColor: narrative.bg,
              color: narrative.color,
              borderColor: `${narrative.color}66`,
            }}
          >
            {narrative.label}
          </span>
        </div>
      )}

      {/* Concentration */}
      {hasConc && (
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#451a03]/85 border border-[#f59e0b]/55 text-[#fde68a] text-[9.5px] font-bold">
          <i className="ph-bold ph-sparkle text-[10px]"></i>
          <span className="truncate">
            Concentración{concSpellName && (!isPlayerView || creature.type === 'player') ? `: ${concSpellName}` : ''}
          </span>
        </div>
      )}

      {/* Active Conditions with compact mechanical summaries */}
      {conds.length > 0 && (
        <div className="space-y-1 pt-0.5">
          <div className="flex flex-wrap gap-1">
            {conds.slice(0, 6).map(cond => (
              <span
                key={cond}
                title={CONDITION_DESCRIPTIONS[cond] || cond}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2c1a0e] border border-[#f59e0b]/40 text-[9px] font-bold text-[#fde68a]"
              >
                <ConditionIcon condition={cond} size={11} useThemeColor />
                <span>{cond}</span>
              </span>
            ))}
          </div>
          {conds.slice(0, 2).map(cond => CONDITION_DESCRIPTIONS[cond] ? (
            <div key={`desc-${cond}`} className="text-[8.5px] leading-snug text-[#cbb187]/90 px-1">
              <strong className="text-[#fde68a]">{cond}:</strong>{' '}
              {CONDITION_DESCRIPTIONS[cond].length > 95
                ? `${CONDITION_DESCRIPTIONS[cond].slice(0, 92)}…`
                : CONDITION_DESCRIPTIONS[cond]}
            </div>
          ) : null)}
        </div>
      )}

      {/* DM-only Resistances / Immunities / Vulnerabilities */}
      {!isPlayerView && (res.length > 0 || imm.length > 0 || vul.length > 0) && (
        <div className="pt-1 border-t border-[#8b6914]/30 space-y-0.5 text-[9px]">
          {imm.length > 0 && (
            <div className="text-[#fde68a] truncate">
              <strong className="text-[#f59e0b]">Inm:</strong> {imm.join(', ')}
            </div>
          )}
          {res.length > 0 && (
            <div className="text-[#bae6fd] truncate">
              <strong className="text-[#38bdf8]">Res:</strong> {res.join(', ')}
            </div>
          )}
          {vul.length > 0 && (
            <div className="text-[#fecaca] truncate">
              <strong className="text-[#f87171]">Vuln:</strong> {vul.join(', ')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
